import { Prisma, TdsMatchStatus, TdsPartyType } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { projectScopeWhere } from '../../middleware/project.middleware';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';

const include = {
  receivable: { select: { id: true, customerName: true, invoiceNumber: true, invoiceDate: true, tdsDeductedAmount: true, financialYear: true, projectId: true } },
  payable: { select: { id: true, partyType: true, partyName: true, invoiceNumber: true, invoiceDate: true, tdsDeductedAmount: true, financialYear: true, projectId: true } },
  verifiedBy: { select: { id: true, name: true } },
} satisfies Prisma.TdsReconciliationRecordInclude;

const AMOUNT_TOLERANCE = 1; // ₹1 rounding tolerance between Form 26AS/AIS and HR App figures

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeName(v?: string | null): string {
  return (v ?? '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function amountsClose(a: number, b: number): boolean {
  return Math.abs(a - b) <= AMOUNT_TOLERANCE;
}

export interface Form26asRow {
  partyName: string;
  section?: string;
  amount: number;
  date?: Date;
}

export interface TdsReconciliationFilters {
  side?: TdsPartyType;
  financialYear?: number;
  matchStatus?: TdsMatchStatus;
}

export async function listTdsReconciliation(pagination: PaginationParams, filters: TdsReconciliationFilters) {
  const where: Prisma.TdsReconciliationRecordWhereInput = {
    ...(filters.side ? { side: filters.side } : {}),
    ...(filters.financialYear ? { financialYear: filters.financialYear } : {}),
    ...(filters.matchStatus ? { matchStatus: filters.matchStatus } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.tdsReconciliationRecord.findMany({
      where,
      include,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { [pagination.sortBy ?? 'createdAt']: pagination.sortOrder },
    }),
    prisma.tdsReconciliationRecord.count({ where }),
  ]);

  return { rows, total };
}

export async function getTdsReconciliationSummary(side: TdsPartyType, financialYear: number) {
  const grouped = await prisma.tdsReconciliationRecord.groupBy({
    by: ['matchStatus'],
    where: { side, financialYear },
    _count: { _all: true },
  });
  const counts: Record<string, number> = {};
  for (const g of grouped) counts[g.matchStatus] = g._count._all;
  return counts;
}

function countsOf(rows: { matchStatus: string; _count: { _all: number } }[]) {
  const out: Record<string, number> = {};
  for (const r of rows) out[r.matchStatus] = r._count._all;
  return out;
}

/// Section C of the spec — a consolidated view across both reconciliation
/// sides for a financial year: books total vs statement total and the
/// difference, plus match-status counts, for CUSTOMER (receivable side) and
/// VENDOR+SUBCONTRACTOR combined (payable side).
export async function getTdsReconciliationDashboard(financialYear: number) {
  const [receivableStatus, payableStatus, receivableStatementAgg, payableStatementAgg, receivableBooksAgg, payableBooksAgg] = await Promise.all([
    prisma.tdsReconciliationRecord.groupBy({ by: ['matchStatus'], where: { side: 'CUSTOMER', financialYear }, _count: { _all: true } }),
    prisma.tdsReconciliationRecord.groupBy({ by: ['matchStatus'], where: { side: { in: ['VENDOR', 'SUBCONTRACTOR'] }, financialYear }, _count: { _all: true } }),
    prisma.tdsReconciliationRecord.aggregate({ where: { side: 'CUSTOMER', financialYear }, _sum: { statementAmount: true } }),
    prisma.tdsReconciliationRecord.aggregate({ where: { side: { in: ['VENDOR', 'SUBCONTRACTOR'] }, financialYear }, _sum: { statementAmount: true } }),
    prisma.tdsReceivable.aggregate({ where: { financialYear, status: 'ACTIVE' }, _sum: { tdsDeductedAmount: true } }),
    prisma.tdsPayable.aggregate({ where: { financialYear, status: 'ACTIVE' }, _sum: { tdsDeductedAmount: true } }),
  ]);

  const receivableBooksTotal = round2(Number(receivableBooksAgg._sum.tdsDeductedAmount ?? 0));
  const receivableStatementTotal = round2(Number(receivableStatementAgg._sum.statementAmount ?? 0));
  const payableBooksTotal = round2(Number(payableBooksAgg._sum.tdsDeductedAmount ?? 0));
  const payableStatementTotal = round2(Number(payableStatementAgg._sum.statementAmount ?? 0));

  return {
    financialYear,
    receivable: {
      booksTotal: receivableBooksTotal,
      statementTotal: receivableStatementTotal,
      difference: round2(receivableBooksTotal - receivableStatementTotal),
      statusCounts: countsOf(receivableStatus),
    },
    payable: {
      booksTotal: payableBooksTotal,
      statementTotal: payableStatementTotal,
      difference: round2(payableBooksTotal - payableStatementTotal),
      statusCounts: countsOf(payableStatus),
    },
  };
}

interface BookRow {
  id: string;
  name: string;
  amount: number;
}

/// Shared matching core, fed a side-specific list of {id, name, amount}
/// rows — the caller (importForm26asReconciliation below) does the
/// side-specific Prisma query and field mapping, keeping this function
/// agnostic to whether it's matching against TdsReceivable or TdsPayable.
async function matchAgainstBooks(
  req: Request,
  input: { side: TdsPartyType; financialYear: number; fileName: string; rows: Form26asRow[] },
  books: BookRow[],
  linkField: 'receivableId' | 'payableId',
  meta?: RequestMeta
) {
  const verifiedRecords = await prisma.tdsReconciliationRecord.findMany({
    where: { side: input.side, financialYear: input.financialYear, verifiedById: { not: null } },
    select: { receivableId: true, payableId: true },
  });

  await prisma.tdsReconciliationRecord.deleteMany({
    where: { side: input.side, financialYear: input.financialYear, verifiedById: null },
  });

  const alreadyVerifiedBookIds = new Set(verifiedRecords.map((r) => (linkField === 'receivableId' ? r.receivableId : r.payableId)).filter((id): id is string => Boolean(id)));

  const byName = new Map<string, BookRow[]>();
  for (const b of books) {
    const list = byName.get(b.name) ?? [];
    list.push(b);
    byName.set(b.name, list);
  }

  const matchedBookIds = new Set<string>();
  const seenFileKeys = new Set<string>();
  const batch = await prisma.tdsImportBatch.create({
    data: { module: 'FORM_26AS', fileName: input.fileName, financialYear: input.financialYear, totalRows: input.rows.length, importedById: req.user!.sub },
  });

  let matched = 0;
  let amountMismatch = 0;
  let missingInBooks = 0;
  let duplicate = 0;

  const recordsToCreate: Prisma.TdsReconciliationRecordCreateManyInput[] = [];

  for (const row of input.rows) {
    const name = normalizeName(row.partyName);
    const amount = round2(row.amount);
    const key = `${name}|${amount.toFixed(2)}|${row.date ? row.date.toISOString().slice(0, 10) : ''}`;
    const base = {
      side: input.side,
      financialYear: input.financialYear,
      statementPartyName: row.partyName || null,
      statementSection: row.section || null,
      statementAmount: amount,
      statementDate: row.date || null,
      importBatchId: batch.id,
    };

    if (seenFileKeys.has(key)) {
      duplicate += 1;
      recordsToCreate.push({ ...base, matchStatus: 'DUPLICATE_ENTRY' });
      continue;
    }
    seenFileKeys.add(key);

    const candidates = (byName.get(name) ?? []).filter((b) => !matchedBookIds.has(b.id));
    const exactAmount = candidates.find((b) => amountsClose(b.amount, amount));
    if (exactAmount) {
      matchedBookIds.add(exactAmount.id);
      matched += 1;
      recordsToCreate.push({ ...base, [linkField]: exactAmount.id, matchStatus: 'MATCHED' });
      continue;
    }

    const nameOnlyCandidate = candidates[0];
    if (nameOnlyCandidate) {
      matchedBookIds.add(nameOnlyCandidate.id);
      amountMismatch += 1;
      recordsToCreate.push({ ...base, [linkField]: nameOnlyCandidate.id, matchStatus: 'AMOUNT_MISMATCH' });
      continue;
    }

    missingInBooks += 1;
    recordsToCreate.push({ ...base, matchStatus: 'MISSING_IN_BOOKS' });
  }

  let missingIn26as = 0;
  for (const b of books) {
    if (matchedBookIds.has(b.id) || alreadyVerifiedBookIds.has(b.id)) continue;
    missingIn26as += 1;
    recordsToCreate.push({
      side: input.side,
      financialYear: input.financialYear,
      [linkField]: b.id,
      matchStatus: 'MISSING_IN_26AS',
      importBatchId: batch.id,
    });
  }

  await prisma.tdsReconciliationRecord.createMany({ data: recordsToCreate });
  await prisma.tdsImportBatch.update({ where: { id: batch.id }, data: { imported: matched, updated: amountMismatch, skipped: duplicate, failed: 0 } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'TDS_RECONCILIATION',
    status: 'SUCCESS',
    meta,
    details: { side: input.side, financialYear: input.financialYear, batchId: batch.id, matched, amountMismatch, missingInBooks, missingIn26as, duplicate },
  });

  return { batchId: batch.id, totalRows: input.rows.length, matched, amountMismatch, missingInBooks, missingIn26as, duplicate };
}

/// side=CUSTOMER matches against TdsReceivable (TDS customers deducted from
/// our sales); side=VENDOR/SUBCONTRACTOR matches against TdsPayable (TDS we
/// deducted from them). Reads only — never touches tdsReceivable.service.ts
/// or tdsPayable.service.ts.
export async function importForm26asReconciliation(
  req: Request,
  input: { side: TdsPartyType; financialYear: number; fileName: string; rows: Form26asRow[] },
  meta?: RequestMeta
) {
  const accessibleProjectIds = projectScopeWhere(req).projectId as { in: string[] } | undefined;

  if (input.side === 'CUSTOMER') {
    const receivables = await prisma.tdsReceivable.findMany({
      where: { financialYear: input.financialYear, status: 'ACTIVE', ...(accessibleProjectIds ? { projectId: accessibleProjectIds } : {}) },
    });
    const books: BookRow[] = receivables.map((r) => ({ id: r.id, name: normalizeName(r.customerName), amount: Number(r.tdsDeductedAmount) }));
    return matchAgainstBooks(req, input, books, 'receivableId', meta);
  }

  const payables = await prisma.tdsPayable.findMany({
    where: { financialYear: input.financialYear, status: 'ACTIVE', partyType: input.side, ...(accessibleProjectIds ? { projectId: accessibleProjectIds } : {}) },
  });
  const books: BookRow[] = payables.map((p) => ({ id: p.id, name: normalizeName(p.partyName), amount: Number(p.tdsDeductedAmount) }));
  return matchAgainstBooks(req, input, books, 'payableId', meta);
}

export interface VerifyInput {
  matchStatus?: TdsMatchStatus;
  remarks?: string;
}

export async function verifyTdsReconciliation(req: Request, id: string, input: VerifyInput, meta?: RequestMeta) {
  const existing = await prisma.tdsReconciliationRecord.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Reconciliation record not found');

  const record = await prisma.tdsReconciliationRecord.update({
    where: { id },
    data: {
      matchStatus: input.matchStatus ?? undefined,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      verifiedById: req.user!.sub,
      verifiedAt: new Date(),
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'TDS_RECONCILIATION',
    status: 'SUCCESS',
    meta,
    details: { reconciliationId: id, previousStatus: existing.matchStatus, changes: input },
  });

  return record;
}

export async function listTdsReconciliationImportHistory() {
  return prisma.tdsImportBatch.findMany({
    where: { module: 'FORM_26AS' },
    include: { importedBy: { select: { id: true, name: true } } },
    orderBy: { importedAt: 'desc' },
    take: 50,
  });
}
