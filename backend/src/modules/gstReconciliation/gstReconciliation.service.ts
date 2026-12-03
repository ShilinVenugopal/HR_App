import { GstItcEligibility, GstMatchStatus, Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';

const include = {
  registration: { select: { id: true, gstin: true, legalName: true } },
  purchaseTransaction: {
    select: {
      id: true,
      supplierName: true,
      supplierGstin: true,
      supplierInvoiceNumber: true,
      supplierInvoiceDate: true,
      taxableAmount: true,
      cgstAmount: true,
      sgstAmount: true,
      igstAmount: true,
      itcEligibility: true,
      project: { select: { id: true, projectName: true } },
    },
  },
  verifiedBy: { select: { id: true, name: true } },
} satisfies Prisma.GstReconciliationRecordInclude;

const AMOUNT_TOLERANCE = 1; // ₹1 rounding tolerance between GSTR-2B and HR App figures

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeGstin(v?: string | null): string {
  return (v ?? '').trim().toUpperCase();
}

function normalizeInvoiceNumber(v?: string | null): string {
  return (v ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

function amountsClose(a: number, b: number): boolean {
  return Math.abs(a - b) <= AMOUNT_TOLERANCE;
}

export interface Gstr2bRow {
  supplierGstin?: string;
  invoiceNumber?: string;
  invoiceDate?: Date;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
}

export interface GstReconciliationFilters {
  registrationId?: string;
  gstMonth?: number;
  gstYear?: number;
  matchStatus?: GstMatchStatus;
}

export async function listGstReconciliation(pagination: PaginationParams, filters: GstReconciliationFilters) {
  const where: Prisma.GstReconciliationRecordWhereInput = {
    ...(filters.registrationId ? { registrationId: filters.registrationId } : {}),
    ...(filters.gstMonth ? { gstMonth: filters.gstMonth } : {}),
    ...(filters.gstYear ? { gstYear: filters.gstYear } : {}),
    ...(filters.matchStatus ? { matchStatus: filters.matchStatus } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.gstReconciliationRecord.findMany({
      where,
      include,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { [pagination.sortBy ?? 'createdAt']: pagination.sortOrder },
    }),
    prisma.gstReconciliationRecord.count({ where }),
  ]);

  return { rows, total };
}

export async function getGstReconciliationSummary(registrationId: string, gstMonth: number, gstYear: number) {
  const grouped = await prisma.gstReconciliationRecord.groupBy({
    by: ['matchStatus'],
    where: { registrationId, gstMonth, gstYear },
    _count: { _all: true },
  });
  const counts: Record<string, number> = {};
  for (const g of grouped) counts[g.matchStatus] = g._count._all;
  return counts;
}

/// Re-running the import for the same period is idempotent in spirit but not
/// destructive of verified work: unverified records from a prior import are
/// cleared and rebuilt from the new file, but any record a human has already
/// verified (verifiedById set) is left untouched, and its purchase
/// transaction is excluded from being re-flagged as MISSING_IN_GSTR2B.
export async function importGstr2bReconciliation(
  req: Request,
  input: { registrationId: string; gstMonth: number; gstYear: number; fileName: string; rows: Gstr2bRow[] },
  meta?: RequestMeta
) {
  const registration = await prisma.gstRegistration.findUnique({ where: { id: input.registrationId } });
  if (!registration) throw ApiError.notFound('GST registration not found');

  const [purchases, verifiedRecords] = await Promise.all([
    prisma.gstPurchaseTransaction.findMany({
      where: { registrationId: input.registrationId, gstMonth: input.gstMonth, gstYear: input.gstYear, status: 'ACTIVE' },
    }),
    prisma.gstReconciliationRecord.findMany({
      where: { registrationId: input.registrationId, gstMonth: input.gstMonth, gstYear: input.gstYear, verifiedById: { not: null } },
      select: { purchaseTransactionId: true },
    }),
  ]);

  await prisma.gstReconciliationRecord.deleteMany({
    where: { registrationId: input.registrationId, gstMonth: input.gstMonth, gstYear: input.gstYear, verifiedById: null },
  });

  const alreadyVerifiedPurchaseIds = new Set(verifiedRecords.map((r) => r.purchaseTransactionId).filter((id): id is string => Boolean(id)));

  const exactIndex = new Map<string, (typeof purchases)[number]>();
  const byGstin = new Map<string, (typeof purchases)[number][]>();
  for (const p of purchases) {
    const gstin = normalizeGstin(p.supplierGstin);
    const inv = normalizeInvoiceNumber(p.supplierInvoiceNumber);
    if (gstin && inv) exactIndex.set(`${gstin}|${inv}`, p);
    if (gstin) {
      const list = byGstin.get(gstin) ?? [];
      list.push(p);
      byGstin.set(gstin, list);
    }
  }

  const matchedPurchaseIds = new Set<string>();
  const seenFileKeys = new Set<string>();
  const batch = await prisma.gstImportBatch.create({
    data: {
      module: 'GSTR2B',
      fileName: input.fileName,
      registrationId: input.registrationId,
      gstMonth: input.gstMonth,
      gstYear: input.gstYear,
      totalRows: input.rows.length,
      importedById: req.user!.sub,
    },
  });

  let matched = 0;
  let amountMismatch = 0;
  let invoiceMismatch = 0;
  let missingInHrApp = 0;
  let duplicate = 0;

  const recordsToCreate: Prisma.GstReconciliationRecordCreateManyInput[] = [];

  for (const row of input.rows) {
    const gstin = normalizeGstin(row.supplierGstin);
    const inv = normalizeInvoiceNumber(row.invoiceNumber);
    const key = `${gstin}|${inv}`;
    const base = {
      registrationId: input.registrationId,
      gstMonth: input.gstMonth,
      gstYear: input.gstYear,
      gstr2bSupplierGstin: row.supplierGstin || null,
      gstr2bInvoiceNumber: row.invoiceNumber || null,
      gstr2bInvoiceDate: row.invoiceDate || null,
      gstr2bTaxableAmount: round2(row.taxableAmount),
      gstr2bCgstAmount: round2(row.cgstAmount),
      gstr2bSgstAmount: round2(row.sgstAmount),
      gstr2bIgstAmount: round2(row.igstAmount),
      importBatchId: batch.id,
    };

    if (gstin && inv && seenFileKeys.has(key)) {
      duplicate += 1;
      recordsToCreate.push({ ...base, matchStatus: 'DUPLICATE_INVOICE' });
      continue;
    }
    if (gstin && inv) seenFileKeys.add(key);

    const exact = gstin && inv ? exactIndex.get(key) : undefined;
    if (exact) {
      matchedPurchaseIds.add(exact.id);
      const isAmountMatch =
        amountsClose(Number(exact.taxableAmount), row.taxableAmount) &&
        amountsClose(Number(exact.cgstAmount), row.cgstAmount) &&
        amountsClose(Number(exact.sgstAmount), row.sgstAmount) &&
        amountsClose(Number(exact.igstAmount), row.igstAmount);
      if (isAmountMatch) {
        matched += 1;
        recordsToCreate.push({ ...base, purchaseTransactionId: exact.id, matchStatus: 'MATCHED' });
      } else {
        amountMismatch += 1;
        recordsToCreate.push({ ...base, purchaseTransactionId: exact.id, matchStatus: 'AMOUNT_MISMATCH' });
      }
      continue;
    }

    const candidates = gstin ? (byGstin.get(gstin) ?? []).filter((p) => !matchedPurchaseIds.has(p.id)) : [];
    const invoiceMismatchCandidate = candidates.find((p) => amountsClose(Number(p.taxableAmount), row.taxableAmount));
    if (invoiceMismatchCandidate) {
      matchedPurchaseIds.add(invoiceMismatchCandidate.id);
      invoiceMismatch += 1;
      recordsToCreate.push({ ...base, purchaseTransactionId: invoiceMismatchCandidate.id, matchStatus: 'INVOICE_NUMBER_MISMATCH' });
      continue;
    }

    missingInHrApp += 1;
    recordsToCreate.push({ ...base, matchStatus: 'MISSING_IN_HR_APP' });
  }

  let missingInGstr2b = 0;
  for (const p of purchases) {
    if (matchedPurchaseIds.has(p.id) || alreadyVerifiedPurchaseIds.has(p.id)) continue;
    missingInGstr2b += 1;
    recordsToCreate.push({
      registrationId: input.registrationId,
      gstMonth: input.gstMonth,
      gstYear: input.gstYear,
      purchaseTransactionId: p.id,
      matchStatus: 'MISSING_IN_GSTR2B',
      importBatchId: batch.id,
    });
  }

  await prisma.gstReconciliationRecord.createMany({ data: recordsToCreate });
  await prisma.gstImportBatch.update({
    where: { id: batch.id },
    data: { imported: matched, updated: amountMismatch + invoiceMismatch, skipped: duplicate, failed: 0 },
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'GST_RECONCILIATION',
    status: 'SUCCESS',
    meta,
    details: {
      registrationId: input.registrationId,
      gstMonth: input.gstMonth,
      gstYear: input.gstYear,
      batchId: batch.id,
      matched,
      amountMismatch,
      invoiceMismatch,
      missingInHrApp,
      missingInGstr2b,
      duplicate,
    },
  });

  return { batchId: batch.id, totalRows: input.rows.length, matched, amountMismatch, invoiceMismatch, missingInHrApp, missingInGstr2b, duplicate };
}

export interface VerifyInput {
  matchStatus?: GstMatchStatus;
  itcEligibility?: GstItcEligibility;
  remarks?: string;
}

/// Verifying records the reviewer and lets them correct the auto-computed
/// match status, and — only now, after a human has actually looked at the
/// evidence — optionally update the linked purchase's ITC eligibility.
/// Nothing in the import path ever sets eligibility itself.
export async function verifyGstReconciliation(req: Request, id: string, input: VerifyInput, meta?: RequestMeta) {
  const existing = await prisma.gstReconciliationRecord.findUnique({ where: { id } });
  if (!existing) throw ApiError.notFound('Reconciliation record not found');

  const record = await prisma.$transaction(async (tx) => {
    const updated = await tx.gstReconciliationRecord.update({
      where: { id },
      data: {
        matchStatus: input.matchStatus ?? undefined,
        remarks: input.remarks !== undefined ? input.remarks || null : undefined,
        verifiedById: req.user!.sub,
        verifiedAt: new Date(),
      },
      include,
    });

    if (input.itcEligibility && updated.purchaseTransactionId) {
      await tx.gstPurchaseTransaction.update({
        where: { id: updated.purchaseTransactionId },
        data: { itcEligibility: input.itcEligibility, updatedById: req.user!.sub },
      });
    }

    return updated;
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_RECONCILIATION',
    status: 'SUCCESS',
    meta,
    details: { reconciliationId: id, previousStatus: existing.matchStatus, changes: input },
  });

  return record;
}
