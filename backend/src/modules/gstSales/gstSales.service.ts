import { GstSalesSourceType, GstTransactionStatus, Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { assertProjectAccess, projectScopeWhere } from '../../middleware/project.middleware';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';

const include = {
  registration: { select: { id: true, gstin: true, legalName: true } },
  project: { select: { id: true, projectName: true, projectNumber: true } },
  costCode: { select: { id: true, code: true, name: true } },
} satisfies Prisma.GstSalesTransactionInclude;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function monthYearFrom(date: Date) {
  return { gstMonth: date.getMonth() + 1, gstYear: date.getFullYear() };
}

export interface GstSalesFilters {
  registrationId?: string;
  projectId?: string;
  costCodeId?: string;
  gstMonth?: number;
  gstYear?: number;
  sourceType?: GstSalesSourceType;
  status?: GstTransactionStatus;
}

export async function listGstSalesTransactions(req: Request, pagination: PaginationParams, filters: GstSalesFilters) {
  const where: Prisma.GstSalesTransactionWhereInput = {
    ...projectScopeWhere(req),
    ...(filters.registrationId ? { registrationId: filters.registrationId } : {}),
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.costCodeId ? { costCodeId: filters.costCodeId } : {}),
    ...(filters.gstMonth ? { gstMonth: filters.gstMonth } : {}),
    ...(filters.gstYear ? { gstYear: filters.gstYear } : {}),
    ...(filters.sourceType ? { sourceType: filters.sourceType } : {}),
    ...(filters.status ? { status: filters.status } : { status: { not: 'CANCELLED_AT_SOURCE' } }),
    ...(pagination.search ? { invoiceNumber: { contains: pagination.search, mode: 'insensitive' } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.gstSalesTransaction.findMany({
      where,
      include,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { [pagination.sortBy ?? 'invoiceDate']: pagination.sortOrder },
    }),
    prisma.gstSalesTransaction.count({ where }),
  ]);

  return { rows, total };
}

async function loadAndAuthorize(req: Request, id: string) {
  const record = await prisma.gstSalesTransaction.findUnique({ where: { id }, include });
  if (!record) throw ApiError.notFound('GST sales transaction not found');
  assertProjectAccess(req, record.projectId);
  return record;
}

export async function getGstSalesTransaction(req: Request, id: string) {
  return loadAndAuthorize(req, id);
}

export interface GstSalesInput {
  registrationId: string;
  projectId: string;
  costCodeId?: string;
  invoiceNumber: string;
  invoiceDate: Date;
  customerName?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  description?: string;
  taxableAmount: number;
  gstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  remarks?: string;
  supportingDocUrl?: string;
}

/// totalGstAmount/invoiceTotal are always server-computed — never trust a
/// client-submitted total, same rule every other document in this app
/// follows (PR/PO/GRN/Billing).
function computeTotals(input: { taxableAmount: number; cgstAmount?: number; sgstAmount?: number; igstAmount?: number }) {
  const cgstAmount = round2(input.cgstAmount ?? 0);
  const sgstAmount = round2(input.sgstAmount ?? 0);
  const igstAmount = round2(input.igstAmount ?? 0);
  const totalGstAmount = round2(cgstAmount + sgstAmount + igstAmount);
  const invoiceTotal = round2(input.taxableAmount + totalGstAmount);
  return { cgstAmount, sgstAmount, igstAmount, totalGstAmount, invoiceTotal };
}

export async function createManualGstSales(req: Request, input: GstSalesInput, meta?: RequestMeta) {
  assertProjectAccess(req, input.projectId);
  const { gstMonth, gstYear } = monthYearFrom(input.invoiceDate);
  const totals = computeTotals(input);

  const record = await prisma.gstSalesTransaction.create({
    data: {
      registrationId: input.registrationId,
      projectId: input.projectId,
      costCodeId: input.costCodeId || null,
      gstMonth,
      gstYear,
      sourceType: 'MANUAL',
      invoiceNumber: input.invoiceNumber,
      invoiceDate: input.invoiceDate,
      customerName: input.customerName || null,
      customerGstin: input.customerGstin || null,
      placeOfSupply: input.placeOfSupply || null,
      description: input.description || null,
      taxableAmount: input.taxableAmount,
      gstRate: input.gstRate ?? null,
      ...totals,
      remarks: input.remarks || null,
      supportingDocUrl: input.supportingDocUrl || null,
      createdById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'GST_SALES',
    projectId: record.projectId,
    status: 'SUCCESS',
    meta,
    details: { transactionId: record.id, sourceType: 'MANUAL', invoiceNumber: record.invoiceNumber },
  });

  return record;
}

export async function updateGstSalesTransaction(req: Request, id: string, input: Partial<GstSalesInput>, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);

  if (existing.sourceType !== 'MANUAL' && existing.sourceType !== 'EXCEL_IMPORT') {
    throw ApiError.badRequest(
      'This transaction was auto-synced from Billing. Correct it at the source Billing item, or update only Remarks/Supporting Document here.'
    );
  }

  const invoiceDate = input.invoiceDate ?? existing.invoiceDate ?? undefined;
  const taxableAmount = input.taxableAmount ?? Number(existing.taxableAmount);
  const totals = computeTotals({
    taxableAmount,
    cgstAmount: input.cgstAmount ?? Number(existing.cgstAmount),
    sgstAmount: input.sgstAmount ?? Number(existing.sgstAmount),
    igstAmount: input.igstAmount ?? Number(existing.igstAmount),
  });
  const monthYear = invoiceDate ? monthYearFrom(invoiceDate) : {};

  const record = await prisma.gstSalesTransaction.update({
    where: { id },
    data: {
      costCodeId: input.costCodeId !== undefined ? input.costCodeId || null : undefined,
      invoiceNumber: input.invoiceNumber ?? undefined,
      invoiceDate: input.invoiceDate ?? undefined,
      ...monthYear,
      customerName: input.customerName !== undefined ? input.customerName || null : undefined,
      customerGstin: input.customerGstin !== undefined ? input.customerGstin || null : undefined,
      placeOfSupply: input.placeOfSupply !== undefined ? input.placeOfSupply || null : undefined,
      description: input.description !== undefined ? input.description || null : undefined,
      taxableAmount: input.taxableAmount ?? undefined,
      gstRate: input.gstRate !== undefined ? input.gstRate ?? null : undefined,
      ...totals,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      supportingDocUrl: input.supportingDocUrl !== undefined ? input.supportingDocUrl || null : undefined,
      updatedById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_SALES',
    projectId: record.projectId,
    status: 'SUCCESS',
    meta,
    details: { transactionId: id, changes: input },
  });

  return record;
}

/// Allowed on ANY sales transaction, including auto-synced ones — these are
/// GST-module-only annotations that the source Billing item has no concept
/// of at all.
export async function updateGstSalesReview(req: Request, id: string, input: { remarks?: string; supportingDocUrl?: string }, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);

  const record = await prisma.gstSalesTransaction.update({
    where: { id },
    data: {
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      supportingDocUrl: input.supportingDocUrl !== undefined ? input.supportingDocUrl || null : undefined,
      updatedById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_SALES',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { transactionId: id, reviewOnlyChange: true, changes: input },
  });

  return record;
}

export async function deleteGstSalesTransaction(req: Request, id: string, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);
  if (existing.sourceType !== 'MANUAL' && existing.sourceType !== 'EXCEL_IMPORT') {
    throw ApiError.badRequest('Auto-synced transactions cannot be deleted directly — remove or edit the source Billing item instead.');
  }

  await prisma.gstSalesTransaction.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'GST_SALES',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { transactionId: id, invoiceNumber: existing.invoiceNumber },
  });
}

function normalizeInvoiceNumber(v?: string | null): string {
  return (v ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

export interface GstSalesBulkRow {
  rowNumber: number;
  projectId: string;
  costCodeId?: string;
  invoiceNumber: string;
  invoiceDate: Date;
  customerName?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  description?: string;
  taxableAmount: number;
  gstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  remarks?: string;
}

export interface GstBulkImportFailure {
  rowNumber: number;
  reason: string;
}

export interface GstBulkImportResult {
  batchId: string;
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  failures: GstBulkImportFailure[];
}

/// Excel import never duplicates a record already in the register — whether
/// it got there via Billing auto-sync, manual entry, or an earlier import —
/// by checking the invoice number against every ACTIVE sales row already on
/// file for this registration, not just other EXCEL_IMPORT rows.
export async function bulkImportGstSales(
  req: Request,
  registrationId: string,
  fileName: string,
  rows: GstSalesBulkRow[],
  meta?: RequestMeta
): Promise<GstBulkImportResult> {
  const registration = await prisma.gstRegistration.findUnique({ where: { id: registrationId } });
  if (!registration) throw ApiError.notFound('GST registration not found');

  const existing = await prisma.gstSalesTransaction.findMany({
    where: { registrationId, status: 'ACTIVE' },
    select: { invoiceNumber: true },
  });
  const existingKeys = new Set(existing.map((e) => normalizeInvoiceNumber(e.invoiceNumber)).filter(Boolean));
  const seenInFile = new Set<string>();

  const batch = await prisma.gstImportBatch.create({
    data: { module: 'SALES', fileName, registrationId, totalRows: rows.length, importedById: req.user!.sub },
  });

  let imported = 0;
  let skipped = 0;
  let failed = 0;
  const failures: GstBulkImportFailure[] = [];

  for (const row of rows) {
    try {
      assertProjectAccess(req, row.projectId);

      const key = normalizeInvoiceNumber(row.invoiceNumber);
      if (key && (existingKeys.has(key) || seenInFile.has(key))) {
        skipped += 1;
        continue;
      }
      if (key) seenInFile.add(key);

      const { gstMonth, gstYear } = monthYearFrom(row.invoiceDate);
      const totals = computeTotals(row);

      await prisma.gstSalesTransaction.create({
        data: {
          registrationId,
          projectId: row.projectId,
          costCodeId: row.costCodeId || null,
          gstMonth,
          gstYear,
          sourceType: 'EXCEL_IMPORT',
          status: 'ACTIVE',
          invoiceNumber: row.invoiceNumber,
          invoiceDate: row.invoiceDate,
          customerName: row.customerName || null,
          customerGstin: row.customerGstin || null,
          placeOfSupply: row.placeOfSupply || null,
          description: row.description || null,
          taxableAmount: row.taxableAmount,
          gstRate: row.gstRate ?? null,
          ...totals,
          createdById: req.user!.sub,
        },
      });
      imported += 1;
    } catch (err) {
      failed += 1;
      failures.push({ rowNumber: row.rowNumber, reason: err instanceof ApiError ? err.message : 'You do not have access to this project, or the row is invalid' });
    }
  }

  await prisma.gstImportBatch.update({ where: { id: batch.id }, data: { imported, skipped, failed } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'GST_SALES',
    status: 'SUCCESS',
    meta,
    details: { bulkImport: true, registrationId, batchId: batch.id, total: rows.length, imported, skipped, failed },
  });

  return { batchId: batch.id, total: rows.length, imported, skipped, failed, failures };
}

export async function listGstSalesImportHistory(registrationId?: string) {
  return prisma.gstImportBatch.findMany({
    where: { module: 'SALES', ...(registrationId ? { registrationId } : {}) },
    include: { importedBy: { select: { id: true, name: true } } },
    orderBy: { importedAt: 'desc' },
    take: 50,
  });
}

/// Pulls every BillingItem with an invoice date into the Output GST
/// register, keyed by sourceBillingItemId so re-running this is always
/// idempotent (update-in-place, never a duplicate row). Items without an
/// invoice date are skipped — there is no reliable GST return period to
/// place them in. If a previously-synced BillingItem has since been
/// deleted, its GstSalesTransaction is flipped to CANCELLED_AT_SOURCE
/// rather than removed, preserving audit history.
export async function syncGstSalesFromBilling(req: Request, registrationId: string, meta?: RequestMeta) {
  const registration = await prisma.gstRegistration.findUnique({ where: { id: registrationId } });
  if (!registration) throw ApiError.notFound('GST registration not found');

  const accessibleProjectIds = projectScopeWhere(req).projectId as { in: string[] } | undefined;

  const items = await prisma.billingItem.findMany({
    where: { invoiceDate: { not: null }, ...(accessibleProjectIds ? { billingRecord: { projectId: accessibleProjectIds } } : {}) },
    include: { billingRecord: { include: { project: { select: { id: true, projectName: true, clientName: true } } } } },
  });

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  for (const item of items) {
    try {
      const invoiceDate = item.invoiceDate!;
      const { gstMonth, gstYear } = monthYearFrom(invoiceDate);
      const totals = computeTotals({
        taxableAmount: Number(item.abstractAmount),
        cgstAmount: Number(item.cgstAmount),
        sgstAmount: Number(item.sgstAmount),
        igstAmount: Number(item.igstAmount),
      });
      const data = {
        registrationId,
        projectId: item.billingRecord.projectId,
        costCodeId: item.costCodeId,
        gstMonth,
        gstYear,
        sourceType: 'AUTO_BILLING' as const,
        status: 'ACTIVE' as const,
        invoiceNumber: item.invoiceNo || `BILL-${item.srNo}`,
        invoiceDate,
        customerName: item.billingRecord.project.clientName,
        customerGstin: item.customerGstin,
        placeOfSupply: item.placeOfSupply,
        description: item.plantUnit,
        taxableAmount: Number(item.abstractAmount),
        gstRate: item.gstRate !== null ? Number(item.gstRate) : null,
        ...totals,
      };

      const existing = await prisma.gstSalesTransaction.findUnique({ where: { sourceBillingItemId: item.id } });
      if (!existing) {
        await prisma.gstSalesTransaction.create({ data: { ...data, sourceBillingItemId: item.id, createdById: req.user!.sub } });
        imported += 1;
      } else {
        await prisma.gstSalesTransaction.update({ where: { id: existing.id }, data: { ...data, updatedById: req.user!.sub } });
        updated += 1;
      }
    } catch {
      failed += 1;
    }
  }

  // Reflect source deletions without destroying history.
  const syncedIds = new Set(items.map((i) => i.id));
  const previouslySynced = await prisma.gstSalesTransaction.findMany({
    where: { sourceType: 'AUTO_BILLING', status: 'ACTIVE', sourceBillingItemId: { not: null } },
    select: { id: true, sourceBillingItemId: true },
  });
  const nowMissing = previouslySynced.filter((p) => p.sourceBillingItemId && !syncedIds.has(p.sourceBillingItemId));
  if (nowMissing.length) {
    await prisma.gstSalesTransaction.updateMany({ where: { id: { in: nowMissing.map((m) => m.id) } }, data: { status: 'CANCELLED_AT_SOURCE' } });
  }

  const batch = await prisma.gstImportBatch.create({
    data: {
      module: 'SALES',
      fileName: 'AUTO_SYNC_BILLING',
      registrationId,
      totalRows: items.length,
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
    module: 'GST_SALES',
    status: 'SUCCESS',
    meta,
    details: { sync: 'billing', registrationId, imported, updated, skipped, failed, cancelledAtSource: nowMissing.length },
  });

  return { batchId: batch.id, total: items.length, imported, updated, skipped, failed, cancelledAtSource: nowMissing.length };
}
