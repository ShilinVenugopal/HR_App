import { Prisma, TdsReconciliationStatus, TdsSourceType, TdsTransactionStatus } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { assertProjectAccess, projectScopeWhere } from '../../middleware/project.middleware';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';

const include = {
  project: { select: { id: true, projectName: true, projectNumber: true } },
} satisfies Prisma.TdsReceivableInclude;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/// Indian financial year: April (month 4) through March of the next
/// calendar year. Stored as the start year (2026 = FY2026-27) — same
/// convention as the GST module's fyStartYear.
export function fyStartYearFromDate(date: Date): number {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  return month >= 4 ? year : year - 1;
}

export interface TdsReceivableFilters {
  projectId?: string;
  financialYear?: number;
  reconciliationStatus?: TdsReconciliationStatus;
  sourceType?: TdsSourceType;
  status?: TdsTransactionStatus;
}

export async function listTdsReceivable(req: Request, pagination: PaginationParams, filters: TdsReceivableFilters) {
  const where: Prisma.TdsReceivableWhereInput = {
    ...projectScopeWhere(req),
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.financialYear ? { financialYear: filters.financialYear } : {}),
    ...(filters.reconciliationStatus ? { reconciliationStatus: filters.reconciliationStatus } : {}),
    ...(filters.sourceType ? { sourceType: filters.sourceType } : {}),
    ...(filters.status ? { status: filters.status } : { status: { not: 'CANCELLED_AT_SOURCE' } }),
    ...(pagination.search ? { customerName: { contains: pagination.search, mode: 'insensitive' } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.tdsReceivable.findMany({
      where,
      include,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { [pagination.sortBy ?? 'createdAt']: pagination.sortOrder },
    }),
    prisma.tdsReceivable.count({ where }),
  ]);

  return { rows, total };
}

async function loadAndAuthorize(req: Request, id: string) {
  const record = await prisma.tdsReceivable.findUnique({ where: { id }, include });
  if (!record) throw ApiError.notFound('TDS Receivable record not found');
  assertProjectAccess(req, record.projectId);
  return record;
}

export async function getTdsReceivable(req: Request, id: string) {
  return loadAndAuthorize(req, id);
}

export interface TdsReceivableInput {
  projectId: string;
  customerName: string;
  invoiceNumber?: string;
  invoiceDate?: Date;
  invoiceAmount?: number;
  paymentReceived?: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsDeductedAmount?: number;
  paymentDate?: Date;
  remarks?: string;
}

export async function createManualTdsReceivable(req: Request, input: TdsReceivableInput, meta?: RequestMeta) {
  assertProjectAccess(req, input.projectId);
  const financialYear = fyStartYearFromDate(input.paymentDate ?? input.invoiceDate ?? new Date());

  const record = await prisma.tdsReceivable.create({
    data: {
      projectId: input.projectId,
      sourceType: 'MANUAL',
      status: 'ACTIVE',
      customerName: input.customerName,
      invoiceNumber: input.invoiceNumber || null,
      invoiceDate: input.invoiceDate || null,
      invoiceAmount: round2(input.invoiceAmount ?? 0),
      paymentReceived: round2(input.paymentReceived ?? 0),
      tdsSection: input.tdsSection || null,
      tdsPercentage: input.tdsPercentage ?? null,
      tdsDeductedAmount: round2(input.tdsDeductedAmount ?? 0),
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
    module: 'TDS_RECEIVABLE',
    projectId: record.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: record.id, sourceType: 'MANUAL', customerName: record.customerName },
  });

  return record;
}

export async function updateTdsReceivable(req: Request, id: string, input: Partial<TdsReceivableInput>, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);

  if (existing.sourceType !== 'MANUAL' && existing.sourceType !== 'EXCEL_IMPORT') {
    throw ApiError.badRequest(
      'This record was auto-synced from a Sales Payment. Correct it at the source Billing Payment entry, or use the review action here for Section/Percentage/Remarks.'
    );
  }

  const invoiceDate = input.invoiceDate ?? existing.invoiceDate ?? undefined;
  const paymentDate = input.paymentDate ?? existing.paymentDate ?? undefined;
  const financialYear = paymentDate || invoiceDate ? fyStartYearFromDate(paymentDate ?? invoiceDate!) : undefined;

  const record = await prisma.tdsReceivable.update({
    where: { id },
    data: {
      customerName: input.customerName ?? undefined,
      invoiceNumber: input.invoiceNumber !== undefined ? input.invoiceNumber || null : undefined,
      invoiceDate: input.invoiceDate ?? undefined,
      invoiceAmount: input.invoiceAmount !== undefined ? round2(input.invoiceAmount) : undefined,
      paymentReceived: input.paymentReceived !== undefined ? round2(input.paymentReceived) : undefined,
      tdsSection: input.tdsSection !== undefined ? input.tdsSection || null : undefined,
      tdsPercentage: input.tdsPercentage !== undefined ? input.tdsPercentage ?? null : undefined,
      tdsDeductedAmount: input.tdsDeductedAmount !== undefined ? round2(input.tdsDeductedAmount) : undefined,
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
    module: 'TDS_RECEIVABLE',
    projectId: record.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: id, changes: input },
  });

  return record;
}

/// Allowed on ANY receivable record, including auto-synced ones — these are
/// TDS-module-only annotations the source Billing Payment may not have
/// captured (tdsSection/tdsPercentage were only recently added there).
export async function updateTdsReceivableReview(
  req: Request,
  id: string,
  input: { tdsSection?: string; tdsPercentage?: number; remarks?: string },
  meta?: RequestMeta
) {
  const existing = await loadAndAuthorize(req, id);

  const record = await prisma.tdsReceivable.update({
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
    module: 'TDS_RECEIVABLE',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: id, reviewOnlyChange: true, changes: input },
  });

  return record;
}

export async function updateTdsReceivableReconciliationStatus(
  req: Request,
  id: string,
  input: { reconciliationStatus: TdsReconciliationStatus; remarks?: string },
  meta?: RequestMeta
) {
  const existing = await loadAndAuthorize(req, id);

  const record = await prisma.tdsReceivable.update({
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
    module: 'TDS_RECEIVABLE',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: id, previousStatus: existing.reconciliationStatus, newStatus: input.reconciliationStatus },
  });

  return record;
}

export async function deleteTdsReceivable(req: Request, id: string, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);
  if (existing.sourceType !== 'MANUAL' && existing.sourceType !== 'EXCEL_IMPORT') {
    throw ApiError.badRequest('Auto-synced records cannot be deleted directly — remove or edit the source Billing Payment instead.');
  }

  await prisma.tdsReceivable.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'TDS_RECEIVABLE',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { recordId: id, customerName: existing.customerName },
  });
}

/// Pulls every BillingPayment with tdsAmountDeducted > 0 into the TDS
/// Receivable register, keyed by sourceBillingPaymentId so re-running this
/// is always idempotent (update-in-place, never a duplicate row). If a
/// previously-synced payment has since been deleted or its TDS zeroed out,
/// its TdsReceivable row is flipped to CANCELLED_AT_SOURCE rather than
/// removed, preserving audit history. Reads only — never touches
/// billingStatus.service.ts or any Billing Payment data.
export async function syncTdsReceivableFromBillingPayments(req: Request, meta?: RequestMeta) {
  const accessibleProjectIds = projectScopeWhere(req).projectId as { in: string[] } | undefined;

  const payments = await prisma.billingPayment.findMany({
    where: {
      tdsAmountDeducted: { gt: 0 },
      ...(accessibleProjectIds ? { billingItem: { billingRecord: { projectId: accessibleProjectIds } } } : {}),
    },
    include: {
      billingItem: { include: { billingRecord: { include: { project: { select: { id: true, clientName: true } } } } } },
    },
  });

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const payment of payments) {
    try {
      const financialYear = fyStartYearFromDate(payment.paymentDate);
      const data = {
        projectId: payment.billingItem.billingRecord.projectId,
        customerName: payment.billingItem.billingRecord.project.clientName,
        invoiceNumber: payment.billingItem.invoiceNo,
        invoiceDate: payment.billingItem.invoiceDate,
        invoiceAmount: Number(payment.billingItem.totalAmount),
        paymentReceived: Number(payment.amountReceived),
        tdsSection: payment.tdsSection,
        tdsPercentage: payment.tdsPercentage !== null ? Number(payment.tdsPercentage) : null,
        tdsDeductedAmount: Number(payment.tdsAmountDeducted),
        paymentDate: payment.paymentDate,
        financialYear,
        sourceType: 'AUTO_BILLING_PAYMENT' as const,
        status: 'ACTIVE' as const,
      };

      const existing = await prisma.tdsReceivable.findUnique({ where: { sourceBillingPaymentId: payment.id } });
      if (!existing) {
        await prisma.tdsReceivable.create({ data: { ...data, sourceBillingPaymentId: payment.id, createdById: req.user!.sub } });
        imported += 1;
      } else {
        await prisma.tdsReceivable.update({ where: { id: existing.id }, data: { ...data, updatedById: req.user!.sub } });
        updated += 1;
      }
    } catch {
      failed += 1;
    }
  }

  const syncedIds = new Set(payments.map((p) => p.id));
  const previouslySynced = await prisma.tdsReceivable.findMany({
    where: { sourceType: 'AUTO_BILLING_PAYMENT', status: 'ACTIVE', sourceBillingPaymentId: { not: null } },
    select: { id: true, sourceBillingPaymentId: true },
  });
  const nowMissing = previouslySynced.filter((p) => p.sourceBillingPaymentId && !syncedIds.has(p.sourceBillingPaymentId));
  if (nowMissing.length) {
    await prisma.tdsReceivable.updateMany({ where: { id: { in: nowMissing.map((m) => m.id) } }, data: { status: 'CANCELLED_AT_SOURCE' } });
  }

  const batch = await prisma.tdsImportBatch.create({
    data: {
      module: 'RECEIVABLE',
      fileName: 'AUTO_SYNC_BILLING_PAYMENT',
      totalRows: payments.length,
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
    module: 'TDS_RECEIVABLE',
    status: 'SUCCESS',
    meta,
    details: { sync: 'billingPayment', imported, updated, skipped, failed, cancelledAtSource: nowMissing.length },
  });

  return { batchId: batch.id, total: payments.length, imported, updated, skipped, failed, cancelledAtSource: nowMissing.length };
}

export interface TdsReceivableBulkRow {
  rowNumber: number;
  projectId: string;
  customerName: string;
  invoiceNumber?: string;
  invoiceDate?: Date;
  invoiceAmount?: number;
  paymentReceived?: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsDeductedAmount?: number;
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
/// invoice number — checking against every ACTIVE receivable already on
/// file, not just other EXCEL_IMPORT rows.
export async function bulkImportTdsReceivable(req: Request, fileName: string, rows: TdsReceivableBulkRow[], meta?: RequestMeta): Promise<TdsBulkImportResult> {
  const existing = await prisma.tdsReceivable.findMany({
    where: { status: 'ACTIVE', invoiceNumber: { not: null } },
    select: { invoiceNumber: true, customerName: true },
  });
  const existingKeys = new Set(existing.map((e) => `${e.customerName.trim().toUpperCase()}|${(e.invoiceNumber ?? '').trim().toUpperCase()}`));
  const seenInFile = new Set<string>();

  const batch = await prisma.tdsImportBatch.create({
    data: { module: 'RECEIVABLE', fileName, totalRows: rows.length, importedById: req.user!.sub },
  });

  let imported = 0;
  let skipped = 0;
  let failed = 0;
  const failures: TdsBulkImportFailure[] = [];

  for (const row of rows) {
    try {
      assertProjectAccess(req, row.projectId);

      const key = row.invoiceNumber ? `${row.customerName.trim().toUpperCase()}|${row.invoiceNumber.trim().toUpperCase()}` : null;
      if (key && (existingKeys.has(key) || seenInFile.has(key))) {
        skipped += 1;
        continue;
      }
      if (key) seenInFile.add(key);

      const financialYear = fyStartYearFromDate(row.paymentDate ?? row.invoiceDate ?? new Date());

      await prisma.tdsReceivable.create({
        data: {
          projectId: row.projectId,
          sourceType: 'EXCEL_IMPORT',
          status: 'ACTIVE',
          customerName: row.customerName,
          invoiceNumber: row.invoiceNumber || null,
          invoiceDate: row.invoiceDate || null,
          invoiceAmount: round2(row.invoiceAmount ?? 0),
          paymentReceived: round2(row.paymentReceived ?? 0),
          tdsSection: row.tdsSection || null,
          tdsPercentage: row.tdsPercentage ?? null,
          tdsDeductedAmount: round2(row.tdsDeductedAmount ?? 0),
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
    module: 'TDS_RECEIVABLE',
    status: 'SUCCESS',
    meta,
    details: { bulkImport: true, batchId: batch.id, total: rows.length, imported, skipped, failed },
  });

  return { batchId: batch.id, total: rows.length, imported, skipped, failed, failures };
}

export async function listTdsReceivableImportHistory() {
  return prisma.tdsImportBatch.findMany({
    where: { module: 'RECEIVABLE' },
    include: { importedBy: { select: { id: true, name: true } } },
    orderBy: { importedAt: 'desc' },
    take: 50,
  });
}
