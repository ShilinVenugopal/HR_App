import { Prisma, TdsPartyType, TdsReconciliationStatus, TdsSourceType, TdsTransactionStatus } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { assertProjectAccess, projectScopeWhere } from '../../middleware/project.middleware';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';
import { fyStartYearFromDate } from './tdsReceivable.service';

const include = {
  project: { select: { id: true, projectName: true, projectNumber: true } },
} satisfies Prisma.TdsPayableInclude;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface TdsPayableFilters {
  projectId?: string;
  partyType?: TdsPartyType;
  financialYear?: number;
  reconciliationStatus?: TdsReconciliationStatus;
  sourceType?: TdsSourceType;
  status?: TdsTransactionStatus;
}

export async function listTdsPayable(req: Request, pagination: PaginationParams, filters: TdsPayableFilters) {
  const where: Prisma.TdsPayableWhereInput = {
    ...projectScopeWhere(req),
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.partyType ? { partyType: filters.partyType } : {}),
    ...(filters.financialYear ? { financialYear: filters.financialYear } : {}),
    ...(filters.reconciliationStatus ? { reconciliationStatus: filters.reconciliationStatus } : {}),
    ...(filters.sourceType ? { sourceType: filters.sourceType } : {}),
    ...(filters.status ? { status: filters.status } : { status: { not: 'CANCELLED_AT_SOURCE' } }),
    ...(pagination.search ? { partyName: { contains: pagination.search, mode: 'insensitive' } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.tdsPayable.findMany({
      where,
      include,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { [pagination.sortBy ?? 'createdAt']: pagination.sortOrder },
    }),
    prisma.tdsPayable.count({ where }),
  ]);

  return { rows, total };
}

async function loadAndAuthorize(req: Request, id: string) {
  const record = await prisma.tdsPayable.findUnique({ where: { id }, include });
  if (!record) throw ApiError.notFound('TDS Payable record not found');
  assertProjectAccess(req, record.projectId);
  return record;
}

export async function getTdsPayable(req: Request, id: string) {
  return loadAndAuthorize(req, id);
}

export interface TdsPayableInput {
  projectId: string;
  partyType: 'VENDOR' | 'SUBCONTRACTOR';
  partyName: string;
  invoiceNumber?: string;
  invoiceDate?: Date;
  invoiceAmount?: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsDeductedAmount?: number;
  actualNetPaymentAmount?: number;
  paymentDate?: Date;
  remarks?: string;
}

export async function createManualTdsPayable(req: Request, input: TdsPayableInput, meta?: RequestMeta) {
  assertProjectAccess(req, input.projectId);
  const financialYear = fyStartYearFromDate(input.paymentDate ?? input.invoiceDate ?? new Date());

  const record = await prisma.tdsPayable.create({
    data: {
      projectId: input.projectId,
      partyType: input.partyType,
      partyName: input.partyName,
      sourceType: 'MANUAL',
      status: 'ACTIVE',
      invoiceNumber: input.invoiceNumber || null,
      invoiceDate: input.invoiceDate || null,
      invoiceAmount: round2(input.invoiceAmount ?? 0),
      tdsSection: input.tdsSection || null,
      tdsPercentage: input.tdsPercentage ?? null,
      tdsDeductedAmount: round2(input.tdsDeductedAmount ?? 0),
      actualNetPaymentAmount: round2(input.actualNetPaymentAmount ?? 0),
      paymentDate: input.paymentDate || null,
      financialYear,
      remarks: input.remarks || null,
      createdById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'TDS_PAYABLE',
    projectId: record.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: record.id, sourceType: 'MANUAL', partyType: record.partyType, partyName: record.partyName },
  });

  return record;
}

export async function updateTdsPayable(req: Request, id: string, input: Partial<TdsPayableInput>, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);

  if (existing.sourceType !== 'MANUAL' && existing.sourceType !== 'EXCEL_IMPORT') {
    throw ApiError.badRequest(
      'This record was auto-synced from a Vendor/Subcontractor Bill. Correct it at the source bill, or use the review action here for Section/Percentage/Remarks.'
    );
  }

  const invoiceDate = input.invoiceDate ?? existing.invoiceDate ?? undefined;
  const paymentDate = input.paymentDate ?? existing.paymentDate ?? undefined;
  const financialYear = paymentDate || invoiceDate ? fyStartYearFromDate(paymentDate ?? invoiceDate!) : undefined;

  const record = await prisma.tdsPayable.update({
    where: { id },
    data: {
      partyType: input.partyType ?? undefined,
      partyName: input.partyName ?? undefined,
      invoiceNumber: input.invoiceNumber !== undefined ? input.invoiceNumber || null : undefined,
      invoiceDate: input.invoiceDate ?? undefined,
      invoiceAmount: input.invoiceAmount !== undefined ? round2(input.invoiceAmount) : undefined,
      tdsSection: input.tdsSection !== undefined ? input.tdsSection || null : undefined,
      tdsPercentage: input.tdsPercentage !== undefined ? input.tdsPercentage ?? null : undefined,
      tdsDeductedAmount: input.tdsDeductedAmount !== undefined ? round2(input.tdsDeductedAmount) : undefined,
      actualNetPaymentAmount: input.actualNetPaymentAmount !== undefined ? round2(input.actualNetPaymentAmount) : undefined,
      paymentDate: input.paymentDate ?? undefined,
      financialYear,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      updatedById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'TDS_PAYABLE',
    projectId: record.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: id, changes: input },
  });

  return record;
}

/// Allowed on ANY payable record, including auto-synced ones — same
/// annotation-only affordance as TDS Receivable's review action.
export async function updateTdsPayableReview(
  req: Request,
  id: string,
  input: { tdsSection?: string; tdsPercentage?: number; remarks?: string },
  meta?: RequestMeta
) {
  const existing = await loadAndAuthorize(req, id);

  const record = await prisma.tdsPayable.update({
    where: { id },
    data: {
      tdsSection: input.tdsSection !== undefined ? input.tdsSection || null : undefined,
      tdsPercentage: input.tdsPercentage !== undefined ? input.tdsPercentage ?? null : undefined,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      updatedById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'TDS_PAYABLE',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: id, reviewOnlyChange: true, changes: input },
  });

  return record;
}

export async function updateTdsPayableReconciliationStatus(
  req: Request,
  id: string,
  input: { reconciliationStatus: TdsReconciliationStatus; remarks?: string },
  meta?: RequestMeta
) {
  const existing = await loadAndAuthorize(req, id);

  const record = await prisma.tdsPayable.update({
    where: { id },
    data: {
      reconciliationStatus: input.reconciliationStatus,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      updatedById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'TDS_PAYABLE',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: id, previousStatus: existing.reconciliationStatus, newStatus: input.reconciliationStatus },
  });

  return record;
}

export async function deleteTdsPayable(req: Request, id: string, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);
  if (existing.sourceType !== 'MANUAL' && existing.sourceType !== 'EXCEL_IMPORT') {
    throw ApiError.badRequest('Auto-synced records cannot be deleted directly — remove or edit the source Vendor/Subcontractor Bill instead.');
  }

  await prisma.tdsPayable.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'TDS_PAYABLE',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: id, partyName: existing.partyName },
  });
}

/// Pulls every VendorBill and SubcontractorBill with tdsAmount > 0 into the
/// TDS Payable register — one row per source BILL, not per payment
/// instalment, since TDS is set once per invoice on both bill types. Keyed
/// by sourceVendorBillId/sourceSubcontractorBillId so re-running this is
/// always idempotent. A bill that's since been deleted or had its TDS
/// zeroed out flips its TdsPayable row to CANCELLED_AT_SOURCE rather than
/// deleting it, preserving audit history. Reads only — never touches
/// vendorPayments.service.ts or subcontractorPayments.service.ts.
export async function syncTdsPayable(req: Request, meta?: RequestMeta) {
  const accessibleProjectIds = projectScopeWhere(req).projectId as { in: string[] } | undefined;

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  // ── VENDOR side ──────────────────────────────────────────────────────────
  const vendorBills = await prisma.vendorBill.findMany({
    where: {
      tdsAmount: { gt: 0 },
      ...(accessibleProjectIds ? { projectId: accessibleProjectIds } : {}),
    },
    include: {
      vendor: { select: { name: true } },
      payments: { where: { status: 'PAID' }, orderBy: { paymentDate: 'desc' }, take: 1 },
    },
  });

  for (const bill of vendorBills) {
    try {
      const data = {
        projectId: bill.projectId,
        partyType: 'VENDOR' as const,
        partyName: bill.vendor.name,
        invoiceNumber: bill.invoiceNumber,
        invoiceDate: bill.invoiceDate,
        invoiceAmount: Number(bill.invoiceAmount),
        tdsSection: bill.tdsSection,
        tdsPercentage: bill.tdsPercentage !== null ? Number(bill.tdsPercentage) : null,
        tdsDeductedAmount: Number(bill.tdsAmount),
        actualNetPaymentAmount: Number(bill.netPayableAmount),
        paymentDate: bill.payments[0]?.paymentDate ?? null,
        financialYear: fyStartYearFromDate(bill.invoiceDate),
        sourceType: 'AUTO_VENDOR_PAYMENT' as const,
        status: 'ACTIVE' as const,
      };

      const existing = await prisma.tdsPayable.findUnique({ where: { sourceVendorBillId: bill.id } });
      if (!existing) {
        await prisma.tdsPayable.create({ data: { ...data, sourceVendorBillId: bill.id, createdById: req.user!.sub } });
        imported += 1;
      } else {
        await prisma.tdsPayable.update({ where: { id: existing.id }, data: { ...data, updatedById: req.user!.sub } });
        updated += 1;
      }
    } catch {
      failed += 1;
    }
  }

  const vendorSyncedIds = new Set(vendorBills.map((b) => b.id));
  const previouslySyncedVendor = await prisma.tdsPayable.findMany({
    where: { sourceType: 'AUTO_VENDOR_PAYMENT', status: 'ACTIVE', sourceVendorBillId: { not: null } },
    select: { id: true, sourceVendorBillId: true },
  });
  const nowMissingVendor = previouslySyncedVendor.filter((p) => p.sourceVendorBillId && !vendorSyncedIds.has(p.sourceVendorBillId));
  if (nowMissingVendor.length) {
    await prisma.tdsPayable.updateMany({ where: { id: { in: nowMissingVendor.map((m) => m.id) } }, data: { status: 'CANCELLED_AT_SOURCE' } });
  }

  // ── SUBCONTRACTOR side ───────────────────────────────────────────────────
  const subcontractorBills = await prisma.subcontractorBill.findMany({
    where: {
      tdsAmount: { gt: 0 },
      ...(accessibleProjectIds ? { projectId: accessibleProjectIds } : {}),
    },
    include: {
      subcontractor: { select: { companyName: true } },
      payments: { where: { status: 'PAID' }, orderBy: { paymentDate: 'desc' }, take: 1 },
    },
  });

  for (const bill of subcontractorBills) {
    try {
      const data = {
        projectId: bill.projectId,
        partyType: 'SUBCONTRACTOR' as const,
        partyName: bill.subcontractor.companyName,
        invoiceNumber: bill.invoiceNumber,
        invoiceDate: bill.invoiceDate,
        invoiceAmount: Number(bill.grossBillAmount),
        tdsSection: bill.tdsSection,
        tdsPercentage: bill.tdsPercentage !== null ? Number(bill.tdsPercentage) : null,
        tdsDeductedAmount: Number(bill.tdsAmount),
        actualNetPaymentAmount: Number(bill.netPayableAmount),
        paymentDate: bill.payments[0]?.paymentDate ?? null,
        financialYear: fyStartYearFromDate(bill.invoiceDate),
        sourceType: 'AUTO_SUBCONTRACTOR_PAYMENT' as const,
        status: 'ACTIVE' as const,
      };

      const existing = await prisma.tdsPayable.findUnique({ where: { sourceSubcontractorBillId: bill.id } });
      if (!existing) {
        await prisma.tdsPayable.create({ data: { ...data, sourceSubcontractorBillId: bill.id, createdById: req.user!.sub } });
        imported += 1;
      } else {
        await prisma.tdsPayable.update({ where: { id: existing.id }, data: { ...data, updatedById: req.user!.sub } });
        updated += 1;
      }
    } catch {
      failed += 1;
    }
  }

  const subcontractorSyncedIds = new Set(subcontractorBills.map((b) => b.id));
  const previouslySyncedSubcontractor = await prisma.tdsPayable.findMany({
    where: { sourceType: 'AUTO_SUBCONTRACTOR_PAYMENT', status: 'ACTIVE', sourceSubcontractorBillId: { not: null } },
    select: { id: true, sourceSubcontractorBillId: true },
  });
  const nowMissingSubcontractor = previouslySyncedSubcontractor.filter(
    (p) => p.sourceSubcontractorBillId && !subcontractorSyncedIds.has(p.sourceSubcontractorBillId)
  );
  if (nowMissingSubcontractor.length) {
    await prisma.tdsPayable.updateMany({ where: { id: { in: nowMissingSubcontractor.map((m) => m.id) } }, data: { status: 'CANCELLED_AT_SOURCE' } });
  }

  const totalRows = vendorBills.length + subcontractorBills.length;
  const cancelledAtSource = nowMissingVendor.length + nowMissingSubcontractor.length;

  const batch = await prisma.tdsImportBatch.create({
    data: {
      module: 'PAYABLE',
      fileName: 'AUTO_SYNC_VENDOR_SUBCONTRACTOR',
      totalRows,
      imported,
      updated,
      skipped,
      failed,
      importedById: req.user!.sub,
    },
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'TDS_PAYABLE',
    status: 'SUCCESS',
    meta,
    details: { sync: 'vendorAndSubcontractorBills', imported, updated, skipped, failed, cancelledAtSource },
  });

  return { batchId: batch.id, total: totalRows, imported, updated, skipped, failed, cancelledAtSource };
}

export interface TdsPayableBulkRow {
  rowNumber: number;
  projectId: string;
  partyType: 'VENDOR' | 'SUBCONTRACTOR';
  partyName: string;
  invoiceNumber?: string;
  invoiceDate?: Date;
  invoiceAmount?: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsDeductedAmount?: number;
  actualNetPaymentAmount?: number;
  paymentDate?: Date;
  remarks?: string;
}

export interface TdsBulkImportFailure {
  rowNumber: number;
  reason: string;
}

export interface TdsBulkImportResult {
  batchId: string;
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  failures: TdsBulkImportFailure[];
}

/// Excel import never duplicates a record already in the register — by
/// party name + invoice number — checking against every ACTIVE payable
/// already on file, not just other EXCEL_IMPORT rows.
export async function bulkImportTdsPayable(req: Request, fileName: string, rows: TdsPayableBulkRow[], meta?: RequestMeta): Promise<TdsBulkImportResult> {
  const existing = await prisma.tdsPayable.findMany({
    where: { status: 'ACTIVE', invoiceNumber: { not: null } },
    select: { invoiceNumber: true, partyName: true },
  });
  const existingKeys = new Set(existing.map((e) => `${e.partyName.trim().toUpperCase()}|${(e.invoiceNumber ?? '').trim().toUpperCase()}`));
  const seenInFile = new Set<string>();

  const batch = await prisma.tdsImportBatch.create({
    data: { module: 'PAYABLE', fileName, totalRows: rows.length, importedById: req.user!.sub },
  });

  let imported = 0;
  let skipped = 0;
  let failed = 0;
  const failures: TdsBulkImportFailure[] = [];

  for (const row of rows) {
    try {
      assertProjectAccess(req, row.projectId);

      const key = row.invoiceNumber ? `${row.partyName.trim().toUpperCase()}|${row.invoiceNumber.trim().toUpperCase()}` : null;
      if (key && (existingKeys.has(key) || seenInFile.has(key))) {
        skipped += 1;
        continue;
      }
      if (key) seenInFile.add(key);

      const financialYear = fyStartYearFromDate(row.paymentDate ?? row.invoiceDate ?? new Date());

      await prisma.tdsPayable.create({
        data: {
          projectId: row.projectId,
          partyType: row.partyType,
          partyName: row.partyName,
          sourceType: 'EXCEL_IMPORT',
          status: 'ACTIVE',
          invoiceNumber: row.invoiceNumber || null,
          invoiceDate: row.invoiceDate || null,
          invoiceAmount: round2(row.invoiceAmount ?? 0),
          tdsSection: row.tdsSection || null,
          tdsPercentage: row.tdsPercentage ?? null,
          tdsDeductedAmount: round2(row.tdsDeductedAmount ?? 0),
          actualNetPaymentAmount: round2(row.actualNetPaymentAmount ?? 0),
          paymentDate: row.paymentDate || null,
          financialYear,
          remarks: row.remarks || null,
          createdById: req.user!.sub,
        },
      });
      imported += 1;
    } catch (err) {
      failed += 1;
      failures.push({ rowNumber: row.rowNumber, reason: err instanceof ApiError ? err.message : 'You do not have access to this project, or the row is invalid' });
    }
  }

  await prisma.tdsImportBatch.update({ where: { id: batch.id }, data: { imported, skipped, failed } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'TDS_PAYABLE',
    status: 'SUCCESS',
    meta,
    details: { bulkImport: true, batchId: batch.id, total: rows.length, imported, skipped, failed },
  });

  return { batchId: batch.id, total: rows.length, imported, skipped, failed, failures };
}

export async function listTdsPayableImportHistory() {
  return prisma.tdsImportBatch.findMany({
    where: { module: 'PAYABLE' },
    include: { importedBy: { select: { id: true, name: true } } },
    orderBy: { importedAt: 'desc' },
    take: 50,
  });
}
