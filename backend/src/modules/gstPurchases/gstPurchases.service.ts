import { GstItcEligibility, GstPurchaseCategory, GstPurchaseSourceType, GstTransactionStatus, Prisma } from '@prisma/client';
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
} satisfies Prisma.GstPurchaseTransactionInclude;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function monthYearFrom(date: Date) {
  return { gstMonth: date.getMonth() + 1, gstYear: date.getFullYear() };
}

export interface GstPurchaseFilters {
  registrationId?: string;
  projectId?: string;
  costCodeId?: string;
  gstMonth?: number;
  gstYear?: number;
  sourceType?: GstPurchaseSourceType;
  purchaseCategory?: GstPurchaseCategory;
  itcEligibility?: GstItcEligibility;
  status?: GstTransactionStatus;
}

export async function listGstPurchaseTransactions(req: Request, pagination: PaginationParams, filters: GstPurchaseFilters) {
  const where: Prisma.GstPurchaseTransactionWhereInput = {
    ...projectScopeWhere(req),
    ...(filters.registrationId ? { registrationId: filters.registrationId } : {}),
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.costCodeId ? { costCodeId: filters.costCodeId } : {}),
    ...(filters.gstMonth ? { gstMonth: filters.gstMonth } : {}),
    ...(filters.gstYear ? { gstYear: filters.gstYear } : {}),
    ...(filters.sourceType ? { sourceType: filters.sourceType } : {}),
    ...(filters.purchaseCategory ? { purchaseCategory: filters.purchaseCategory } : {}),
    ...(filters.itcEligibility ? { itcEligibility: filters.itcEligibility } : {}),
    ...(filters.status ? { status: filters.status } : { status: { not: 'CANCELLED_AT_SOURCE' } }),
    ...(pagination.search ? { supplierName: { contains: pagination.search, mode: 'insensitive' } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.gstPurchaseTransaction.findMany({
      where,
      include,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { [pagination.sortBy ?? 'createdAt']: pagination.sortOrder },
    }),
    prisma.gstPurchaseTransaction.count({ where }),
  ]);

  return { rows, total };
}

async function loadAndAuthorize(req: Request, id: string) {
  const record = await prisma.gstPurchaseTransaction.findUnique({ where: { id }, include });
  if (!record) throw ApiError.notFound('GST purchase transaction not found');
  assertProjectAccess(req, record.projectId);
  return record;
}

export async function getGstPurchaseTransaction(req: Request, id: string) {
  return loadAndAuthorize(req, id);
}

export interface GstPurchaseInput {
  registrationId: string;
  projectId: string;
  costCodeId?: string;
  purchaseCategory: GstPurchaseCategory;
  supplierName: string;
  supplierGstin?: string;
  supplierInvoiceNumber?: string;
  supplierInvoiceDate?: Date;
  description?: string;
  taxableAmount: number;
  gstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  tdsAmount?: number;
  itcEligibility?: GstItcEligibility;
  rcmApplicable?: boolean;
  remarks?: string;
  supportingDocUrl?: string;
}

function computeTotals(input: { taxableAmount: number; cgstAmount?: number; sgstAmount?: number; igstAmount?: number }) {
  const cgstAmount = round2(input.cgstAmount ?? 0);
  const sgstAmount = round2(input.sgstAmount ?? 0);
  const igstAmount = round2(input.igstAmount ?? 0);
  const totalGstAmount = round2(cgstAmount + sgstAmount + igstAmount);
  const invoiceTotal = round2(input.taxableAmount + totalGstAmount);
  return { cgstAmount, sgstAmount, igstAmount, totalGstAmount, invoiceTotal };
}

function gstDetailsStatusFor(input: {
  supplierInvoiceNumber?: string | null;
  supplierInvoiceDate?: Date | null;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
}): 'COMPLETE' | 'PENDING' {
  const hasInvoice = Boolean(input.supplierInvoiceNumber && input.supplierInvoiceDate);
  const hasSplit = Boolean((input.cgstAmount ?? 0) > 0 || (input.sgstAmount ?? 0) > 0 || (input.igstAmount ?? 0) > 0);
  return hasInvoice && hasSplit ? 'COMPLETE' : 'PENDING';
}

export async function createManualGstPurchase(req: Request, input: GstPurchaseInput, meta?: RequestMeta) {
  assertProjectAccess(req, input.projectId);
  const totals = computeTotals(input);
  const invoiceDate = input.supplierInvoiceDate ?? new Date();
  const { gstMonth, gstYear } = monthYearFrom(invoiceDate);

  const record = await prisma.gstPurchaseTransaction.create({
    data: {
      registrationId: input.registrationId,
      projectId: input.projectId,
      costCodeId: input.costCodeId || null,
      gstMonth,
      gstYear,
      sourceType: 'MANUAL',
      status: 'ACTIVE',
      purchaseCategory: input.purchaseCategory,
      supplierName: input.supplierName,
      supplierGstin: input.supplierGstin || null,
      supplierInvoiceNumber: input.supplierInvoiceNumber || null,
      supplierInvoiceDate: input.supplierInvoiceDate || null,
      description: input.description || null,
      taxableAmount: input.taxableAmount,
      gstRate: input.gstRate ?? null,
      ...totals,
      tdsAmount: input.tdsAmount ?? null,
      itcEligibility: input.itcEligibility ?? 'PENDING_VERIFICATION',
      rcmApplicable: input.rcmApplicable ?? false,
      gstDetailsStatus: gstDetailsStatusFor({ ...input, ...totals }),
      remarks: input.remarks || null,
      supportingDocUrl: input.supportingDocUrl || null,
      createdById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'GST_PURCHASES',
    projectId: record.projectId,
    status: 'SUCCESS',
    meta,
    details: { transactionId: record.id, sourceType: 'MANUAL', supplierName: record.supplierName },
  });

  return record;
}

export async function updateGstPurchaseTransaction(req: Request, id: string, input: Partial<GstPurchaseInput>, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);

  if (existing.sourceType !== 'MANUAL' && existing.sourceType !== 'EXCEL_IMPORT') {
    throw ApiError.badRequest(
      'This transaction was auto-synced from GRN/Subcontractor Invoice. Correct it at the source, or update only ITC Eligibility/RCM/Remarks here.'
    );
  }

  const taxableAmount = input.taxableAmount ?? Number(existing.taxableAmount);
  const totals = computeTotals({
    taxableAmount,
    cgstAmount: input.cgstAmount ?? Number(existing.cgstAmount),
    sgstAmount: input.sgstAmount ?? Number(existing.sgstAmount),
    igstAmount: input.igstAmount ?? Number(existing.igstAmount),
  });
  const supplierInvoiceDate = input.supplierInvoiceDate ?? existing.supplierInvoiceDate ?? undefined;
  const monthYear = supplierInvoiceDate ? monthYearFrom(supplierInvoiceDate) : {};
  const supplierInvoiceNumber = input.supplierInvoiceNumber !== undefined ? input.supplierInvoiceNumber : existing.supplierInvoiceNumber;

  const record = await prisma.gstPurchaseTransaction.update({
    where: { id },
    data: {
      costCodeId: input.costCodeId !== undefined ? input.costCodeId || null : undefined,
      purchaseCategory: input.purchaseCategory ?? undefined,
      supplierName: input.supplierName ?? undefined,
      supplierGstin: input.supplierGstin !== undefined ? input.supplierGstin || null : undefined,
      supplierInvoiceNumber: input.supplierInvoiceNumber !== undefined ? input.supplierInvoiceNumber || null : undefined,
      supplierInvoiceDate: input.supplierInvoiceDate !== undefined ? input.supplierInvoiceDate || null : undefined,
      ...monthYear,
      description: input.description !== undefined ? input.description || null : undefined,
      taxableAmount: input.taxableAmount ?? undefined,
      gstRate: input.gstRate !== undefined ? input.gstRate ?? null : undefined,
      ...totals,
      tdsAmount: input.tdsAmount !== undefined ? input.tdsAmount ?? null : undefined,
      itcEligibility: input.itcEligibility ?? undefined,
      rcmApplicable: input.rcmApplicable ?? undefined,
      gstDetailsStatus: gstDetailsStatusFor({ supplierInvoiceNumber, supplierInvoiceDate, ...totals }),
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      supportingDocUrl: input.supportingDocUrl !== undefined ? input.supportingDocUrl || null : undefined,
      updatedById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_PURCHASES',
    projectId: record.projectId,
    status: 'SUCCESS',
    meta,
    details: { transactionId: id, changes: input },
  });

  return record;
}

/// Allowed on ANY purchase transaction, including auto-synced ones — ITC
/// eligibility/RCM are GST-module-only judgment calls the source module has
/// no concept of (req. §5C / §8: "Allow authorised users to update the ITC
/// eligibility status after verification").
export async function updateGstPurchaseReview(
  req: Request,
  id: string,
  input: { itcEligibility?: GstItcEligibility; rcmApplicable?: boolean; remarks?: string; supportingDocUrl?: string },
  meta?: RequestMeta
) {
  const existing = await loadAndAuthorize(req, id);

  const record = await prisma.gstPurchaseTransaction.update({
    where: { id },
    data: {
      itcEligibility: input.itcEligibility ?? undefined,
      rcmApplicable: input.rcmApplicable ?? undefined,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      supportingDocUrl: input.supportingDocUrl !== undefined ? input.supportingDocUrl || null : undefined,
      updatedById: req.user!.sub,
    },
    include,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_PURCHASES',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { transactionId: id, reviewOnlyChange: true, changes: input },
  });

  return record;
}

export async function deleteGstPurchaseTransaction(req: Request, id: string, meta?: RequestMeta) {
  const existing = await loadAndAuthorize(req, id);
  if (existing.sourceType !== 'MANUAL' && existing.sourceType !== 'EXCEL_IMPORT') {
    throw ApiError.badRequest('Auto-synced transactions cannot be deleted directly — remove or edit the source record instead.');
  }

  await prisma.gstPurchaseTransaction.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'GST_PURCHASES',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { transactionId: id, supplierName: existing.supplierName },
  });
}

function normalizeGstin(v?: string | null): string {
  return (v ?? '').trim().toUpperCase();
}

function normalizeInvoiceNumber(v?: string | null): string {
  return (v ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

function invoiceKey(gstin?: string | null, invoiceNumber?: string | null): string | null {
  const g = normalizeGstin(gstin);
  const i = normalizeInvoiceNumber(invoiceNumber);
  return g && i ? `${g}|${i}` : null;
}

export interface GstPurchaseBulkRow {
  rowNumber: number;
  projectId: string;
  costCodeId?: string;
  purchaseCategory: GstPurchaseCategory;
  supplierName: string;
  supplierGstin?: string;
  supplierInvoiceNumber?: string;
  supplierInvoiceDate?: Date;
  description?: string;
  taxableAmount: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  itcEligibility?: GstItcEligibility;
  rcmApplicable?: boolean;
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

/// Excel import never duplicates a record that's already in the register —
/// whether that record got there via auto-sync, manual entry, or an earlier
/// import — by checking the (Supplier GSTIN, Invoice Number) pair against
/// every ACTIVE purchase already on file, not just other EXCEL_IMPORT rows.
/// A row missing either field can't be deduped this way and is imported as
/// a new row, same as a manual entry without those fields would be.
export async function bulkImportGstPurchases(
  req: Request,
  registrationId: string,
  fileName: string,
  rows: GstPurchaseBulkRow[],
  meta?: RequestMeta
): Promise<GstBulkImportResult> {
  const registration = await prisma.gstRegistration.findUnique({ where: { id: registrationId } });
  if (!registration) throw ApiError.notFound('GST registration not found');

  const existing = await prisma.gstPurchaseTransaction.findMany({
    where: { registrationId, status: 'ACTIVE' },
    select: { supplierGstin: true, supplierInvoiceNumber: true },
  });
  const existingKeys = new Set(existing.map((e) => invoiceKey(e.supplierGstin, e.supplierInvoiceNumber)).filter((k): k is string => Boolean(k)));
  const seenInFile = new Set<string>();

  const batch = await prisma.gstImportBatch.create({
    data: { module: 'PURCHASE', fileName, registrationId, totalRows: rows.length, importedById: req.user!.sub },
  });

  let imported = 0;
  let skipped = 0;
  let failed = 0;
  const failures: GstBulkImportFailure[] = [];

  for (const row of rows) {
    try {
      assertProjectAccess(req, row.projectId);

      const key = invoiceKey(row.supplierGstin, row.supplierInvoiceNumber);
      if (key && (existingKeys.has(key) || seenInFile.has(key))) {
        skipped += 1;
        continue;
      }
      if (key) seenInFile.add(key);

      const invoiceDate = row.supplierInvoiceDate ?? new Date();
      const { gstMonth, gstYear } = monthYearFrom(invoiceDate);
      const totals = computeTotals(row);

      await prisma.gstPurchaseTransaction.create({
        data: {
          registrationId,
          projectId: row.projectId,
          costCodeId: row.costCodeId || null,
          gstMonth,
          gstYear,
          sourceType: 'EXCEL_IMPORT',
          status: 'ACTIVE',
          purchaseCategory: row.purchaseCategory,
          supplierName: row.supplierName,
          supplierGstin: row.supplierGstin || null,
          supplierInvoiceNumber: row.supplierInvoiceNumber || null,
          supplierInvoiceDate: row.supplierInvoiceDate || null,
          description: row.description || null,
          taxableAmount: row.taxableAmount,
          ...totals,
          itcEligibility: row.itcEligibility ?? 'PENDING_VERIFICATION',
          rcmApplicable: row.rcmApplicable ?? false,
          gstDetailsStatus: gstDetailsStatusFor({ ...row, ...totals }),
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

  await prisma.gstImportBatch.update({ where: { id: batch.id }, data: { imported, skipped, failed } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'GST_PURCHASES',
    status: 'SUCCESS',
    meta,
    details: { bulkImport: true, registrationId, batchId: batch.id, total: rows.length, imported, skipped, failed },
  });

  return { batchId: batch.id, total: rows.length, imported, skipped, failed, failures };
}

export async function listGstPurchaseImportHistory(registrationId?: string) {
  return prisma.gstImportBatch.findMany({
    where: { module: 'PURCHASE', ...(registrationId ? { registrationId } : {}) },
    include: { importedBy: { select: { id: true, name: true } } },
    orderBy: { importedAt: 'desc' },
    take: 50,
  });
}

/// Pulls every item of every APPROVED GRN into the Input GST register,
/// keyed by sourceGrnItemId. The transaction month comes from the GRN's own
/// supplierInvoiceDate when captured, else falls back to grnDate (req.
/// §5A: "according to the relevant purchase invoice date/month ... wherever
/// the supplier invoice date is available"). A GRN without a complete
/// supplier invoice number/date or CGST/SGST/IGST split is flagged
/// gstDetailsStatus = PENDING, never silently treated as complete.
export async function syncGstPurchasesFromGrn(req: Request, registrationId: string, meta?: RequestMeta) {
  const registration = await prisma.gstRegistration.findUnique({ where: { id: registrationId } });
  if (!registration) throw ApiError.notFound('GST registration not found');

  const accessibleProjectIds = projectScopeWhere(req).projectId as { in: string[] } | undefined;

  const grns = await prisma.goodsReceivedNote.findMany({
    where: { status: 'APPROVED', ...(accessibleProjectIds ? { projectId: accessibleProjectIds } : {}) },
    include: { po: { include: { vendor: { select: { id: true, name: true, gstNumber: true } } } }, items: { include: { costCode: true } } },
  });

  let imported = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;
  const syncedItemIds = new Set<string>();

  for (const grn of grns) {
    const effectiveDate = grn.supplierInvoiceDate ?? grn.grnDate;
    const { gstMonth, gstYear } = monthYearFrom(effectiveDate);
    for (const item of grn.items) {
      try {
        syncedItemIds.add(item.id);
        const data = {
          registrationId,
          projectId: grn.projectId,
          costCodeId: item.costCodeId,
          gstMonth,
          gstYear,
          sourceType: 'AUTO_GRN' as const,
          status: 'ACTIVE' as const,
          purchaseCategory: 'MATERIAL' as const,
          supplierName: grn.supplierName || grn.po.vendor.name,
          supplierGstin: grn.po.vendor.gstNumber,
          supplierInvoiceNumber: grn.supplierInvoiceNumber,
          supplierInvoiceDate: grn.supplierInvoiceDate,
          description: item.description,
          taxableAmount: Number(item.amount),
          gstRate: Number(item.gstPercent),
          cgstAmount: Number(item.cgstAmount),
          sgstAmount: Number(item.sgstAmount),
          igstAmount: Number(item.igstAmount),
          totalGstAmount: Number(item.gstAmount),
          invoiceTotal: Number(item.totalAmount),
          gstDetailsStatus: gstDetailsStatusFor({
            supplierInvoiceNumber: grn.supplierInvoiceNumber,
            supplierInvoiceDate: grn.supplierInvoiceDate,
            cgstAmount: Number(item.cgstAmount),
            sgstAmount: Number(item.sgstAmount),
            igstAmount: Number(item.igstAmount),
          }),
        };

        const existing = await prisma.gstPurchaseTransaction.findUnique({ where: { sourceGrnItemId: item.id } });
        if (!existing) {
          await prisma.gstPurchaseTransaction.create({ data: { ...data, sourceGrnItemId: item.id, createdById: req.user!.sub } });
          imported += 1;
        } else {
          await prisma.gstPurchaseTransaction.update({ where: { id: existing.id }, data: { ...data, updatedById: req.user!.sub } });
          updated += 1;
        }
      } catch {
        failed += 1;
      }
    }
  }

  const previouslySynced = await prisma.gstPurchaseTransaction.findMany({
    where: { sourceType: 'AUTO_GRN', status: 'ACTIVE', sourceGrnItemId: { not: null } },
    select: { id: true, sourceGrnItemId: true },
  });
  const nowMissing = previouslySynced.filter((p) => p.sourceGrnItemId && !syncedItemIds.has(p.sourceGrnItemId));
  if (nowMissing.length) {
    await prisma.gstPurchaseTransaction.updateMany({ where: { id: { in: nowMissing.map((m) => m.id) } }, data: { status: 'CANCELLED_AT_SOURCE' } });
  }

  const totalRows = grns.reduce((sum, g) => sum + g.items.length, 0);
  const batch = await prisma.gstImportBatch.create({
    data: { module: 'PURCHASE', fileName: 'AUTO_SYNC_GRN', registrationId, totalRows, imported, updated, skipped, failed, importedById: req.user!.sub },
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_PURCHASES',
    status: 'SUCCESS',
    meta,
    details: { sync: 'grn', registrationId, imported, updated, skipped, failed, cancelledAtSource: nowMissing.length },
  });

  return { batchId: batch.id, total: totalRows, imported, updated, skipped, failed, cancelledAtSource: nowMissing.length };
}

/// Pulls every Subcontractor Bill into the Input GST register, keyed by
/// sourceSubcontractorBillId. SubcontractorBill has no GST-rate or
/// CGST/SGST/IGST split field (confirmed: only a lump gstAmount) — these
/// rows always land as gstDetailsStatus = PENDING until a user completes
/// the split directly in the Input GST register. TDS is tracked separately
/// and never folded into any GST figure (req. §5B).
export async function syncGstPurchasesFromSubcontractor(req: Request, registrationId: string, meta?: RequestMeta) {
  const registration = await prisma.gstRegistration.findUnique({ where: { id: registrationId } });
  if (!registration) throw ApiError.notFound('GST registration not found');

  const accessibleProjectIds = projectScopeWhere(req).projectId as { in: string[] } | undefined;

  const bills = await prisma.subcontractorBill.findMany({
    where: accessibleProjectIds ? { projectId: accessibleProjectIds } : {},
    include: { subcontractor: { select: { id: true, companyName: true, gstNumber: true } } },
  });

  let imported = 0;
  let updated = 0;
  let failed = 0;

  for (const bill of bills) {
    try {
      const { gstMonth, gstYear } = monthYearFrom(bill.invoiceDate);
      const taxableAmount = round2(Number(bill.basicAmount) + Number(bill.additionalAmount));
      const totalGstAmount = Number(bill.gstAmount);
      const data = {
        registrationId,
        projectId: bill.projectId,
        gstMonth,
        gstYear,
        sourceType: 'AUTO_SUBCONTRACTOR' as const,
        status: 'ACTIVE' as const,
        purchaseCategory: 'SUBCONTRACTOR' as const,
        supplierName: bill.subcontractor.companyName,
        supplierGstin: bill.subcontractor.gstNumber,
        supplierInvoiceNumber: bill.invoiceNumber,
        supplierInvoiceDate: bill.invoiceDate,
        description: bill.foraysWoNumber || null,
        taxableAmount,
        gstRate: null,
        // No split available at the source — left at 0, flagged PENDING.
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        totalGstAmount,
        invoiceTotal: Number(bill.grossBillAmount),
        tdsAmount: Number(bill.tdsAmount),
        gstDetailsStatus: 'PENDING' as const,
      };

      const existing = await prisma.gstPurchaseTransaction.findUnique({ where: { sourceSubcontractorBillId: bill.id } });
      if (!existing) {
        await prisma.gstPurchaseTransaction.create({ data: { ...data, sourceSubcontractorBillId: bill.id, createdById: req.user!.sub } });
        imported += 1;
      } else {
        // A user may already have completed the CGST/SGST/IGST split and
        // ITC eligibility manually — never clobber that on re-sync, only
        // refresh the fields that genuinely come from the source bill.
        await prisma.gstPurchaseTransaction.update({
          where: { id: existing.id },
          data: {
            supplierName: data.supplierName,
            supplierGstin: data.supplierGstin,
            supplierInvoiceNumber: data.supplierInvoiceNumber,
            supplierInvoiceDate: data.supplierInvoiceDate,
            gstMonth: data.gstMonth,
            gstYear: data.gstYear,
            taxableAmount: data.taxableAmount,
            totalGstAmount: data.totalGstAmount,
            invoiceTotal: data.invoiceTotal,
            tdsAmount: data.tdsAmount,
            updatedById: req.user!.sub,
          },
        });
        updated += 1;
      }
    } catch {
      failed += 1;
    }
  }

  const syncedBillIds = new Set(bills.map((b) => b.id));
  const previouslySynced = await prisma.gstPurchaseTransaction.findMany({
    where: { sourceType: 'AUTO_SUBCONTRACTOR', status: 'ACTIVE', sourceSubcontractorBillId: { not: null } },
    select: { id: true, sourceSubcontractorBillId: true },
  });
  const nowMissing = previouslySynced.filter((p) => p.sourceSubcontractorBillId && !syncedBillIds.has(p.sourceSubcontractorBillId));
  if (nowMissing.length) {
    await prisma.gstPurchaseTransaction.updateMany({ where: { id: { in: nowMissing.map((m) => m.id) } }, data: { status: 'CANCELLED_AT_SOURCE' } });
  }

  const batch = await prisma.gstImportBatch.create({
    data: {
      module: 'PURCHASE',
      fileName: 'AUTO_SYNC_SUBCONTRACTOR',
      registrationId,
      totalRows: bills.length,
      imported,
      updated,
      skipped: 0,
      failed,
      importedById: req.user!.sub,
    },
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'GST_PURCHASES',
    status: 'SUCCESS',
    meta,
    details: { sync: 'subcontractor', registrationId, imported, updated, failed, cancelledAtSource: nowMissing.length },
  });

  return { batchId: batch.id, total: bills.length, imported, updated, skipped: 0, failed, cancelledAtSource: nowMissing.length };
}

export async function syncGstPurchases(req: Request, registrationId: string, meta?: RequestMeta) {
  const [grnResult, subResult] = await Promise.all([
    syncGstPurchasesFromGrn(req, registrationId, meta),
    syncGstPurchasesFromSubcontractor(req, registrationId, meta),
  ]);
  return { grn: grnResult, subcontractor: subResult };
}
