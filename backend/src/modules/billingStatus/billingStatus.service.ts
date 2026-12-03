import { Prisma, BillingItemStatus } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { assertProjectAccess, projectScopeWhere } from '../../middleware/project.middleware';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';
import { syncAutoTransaction, voidAutoTransaction } from '../bankTransactions/bankTransactions.service';

const recordInclude = {
  project: { select: { id: true, projectName: true, projectNumber: true } },
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
} satisfies Prisma.BillingRecordInclude;

const paymentInclude = {
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
  bankAccount: { select: { id: true, bankName: true, accountType: true, accountNumber: true } },
} satisfies Prisma.BillingPaymentInclude;

const itemInclude = {
  billingRecord: { include: recordInclude },
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
  payments: { include: paymentInclude, orderBy: { paymentDate: 'asc' as const } },
  costCode: { select: { id: true, code: true, name: true } },
} satisfies Prisma.BillingItemInclude;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export type PaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'FULLY_PAID' | 'OVERPAID';
export type NotificationStatus = 'NOT_DUE' | 'DUE' | 'OVERDUE' | 'FULLY_PAID' | null;

export interface ComputedBillingFields {
  totalReceived: number;
  outstandingAmount: number;
  paymentStatus: PaymentStatus;
  dueDate: Date | null;
  notificationStatus: NotificationStatus;
}

/// Outstanding/received/status/dueDate are always derived here from
/// totalAmount + the payment rows + the current notification settings —
/// never stored — so they can never drift out of sync with their inputs
/// (req. #8), and changing the Super Admin's dueDays setting instantly
/// "recalculates" every invoice's due date on the next read (req. #6).
/// Sum of all three payment components for one payment row — Abstract
/// Amount Received, GST Amount Received and TDS Amount Deducted all count
/// toward the invoice's outstanding balance (req. #3).
function paymentTotal(p: { amountReceived: Prisma.Decimal | number; gstAmountReceived: Prisma.Decimal | number; tdsAmountDeducted: Prisma.Decimal | number }): number {
  return Number(p.amountReceived) + Number(p.gstAmountReceived) + Number(p.tdsAmountDeducted);
}

function computeBillingFields(
  item: {
    invoiceDate: Date | null;
    totalAmount: Prisma.Decimal | number;
    payments: { amountReceived: Prisma.Decimal | number; gstAmountReceived: Prisma.Decimal | number; tdsAmountDeducted: Prisma.Decimal | number }[];
  },
  dueDays: number
): ComputedBillingFields {
  const totalAmount = Number(item.totalAmount);
  const totalReceived = round2(item.payments.reduce((sum, p) => sum + paymentTotal(p), 0));
  const outstandingAmount = round2(totalAmount - totalReceived);

  let paymentStatus: PaymentStatus;
  if (totalReceived > totalAmount) paymentStatus = 'OVERPAID';
  else if (totalAmount > 0 && totalReceived === totalAmount) paymentStatus = 'FULLY_PAID';
  else if (totalReceived > 0) paymentStatus = 'PARTIALLY_PAID';
  else paymentStatus = 'UNPAID';

  const dueDate = item.invoiceDate ? addDays(item.invoiceDate, dueDays) : null;

  let notificationStatus: NotificationStatus = null;
  if (dueDate) {
    if (paymentStatus === 'FULLY_PAID' || paymentStatus === 'OVERPAID') {
      notificationStatus = 'FULLY_PAID';
    } else {
      const today = startOfDay(new Date()).getTime();
      const due = startOfDay(dueDate).getTime();
      notificationStatus = today < due ? 'NOT_DUE' : today === due ? 'DUE' : 'OVERDUE';
    }
  }

  return { totalReceived, outstandingAmount, paymentStatus, dueDate, notificationStatus };
}

/// Lazily creates the single settings row on first read — avoids needing a
/// seed-time migration step for a brand-new, always-one-row config table.
async function getOrCreateSettings() {
  const existing = await prisma.billingNotificationSettings.findFirst();
  if (existing) return existing;
  return prisma.billingNotificationSettings.create({ data: {} });
}

export interface BillingItemInput {
  plantUnit: string;
  invoiceNo?: string;
  jmsNo?: string;
  invoiceDate?: Date;
  abstractAmount: number;
  taxAmount?: number;
  status?: BillingItemStatus;
  customerGstin?: string;
  placeOfSupply?: string;
  costCodeId?: string;
  gstType?: 'INTRA' | 'INTER';
}

export interface CreateBillingRecordInput {
  projectId: string;
  billingMonth: number;
  billingYear: number;
  periodFrom?: Date;
  periodTo?: Date;
  items: BillingItemInput[];
}

/// GST Management module split: cgst/sgst/igst are always server-derived
/// from taxAmount + gstType (never a client-submitted split amount) — same
/// never-trust-the-client convention as every other computed total in this
/// app. Intra-state splits taxAmount 50/50 into CGST+SGST; inter-state puts
/// it all under IGST. taxAmount/totalAmount themselves are untouched and
/// remain authoritative for Billing's own workflow.
function computeGstSplit(taxAmount: number, gstType?: 'INTRA' | 'INTER') {
  if (gstType === 'INTER') return { cgstAmount: 0, sgstAmount: 0, igstAmount: taxAmount };
  const half = round2(taxAmount / 2);
  return { cgstAmount: half, sgstAmount: round2(taxAmount - half), igstAmount: 0 };
}

function computeItemData(item: BillingItemInput, srNo: number, userId: string) {
  const taxAmount = item.taxAmount ?? 0;
  const totalAmount = round2(item.abstractAmount + taxAmount);
  const { cgstAmount, sgstAmount, igstAmount } = computeGstSplit(taxAmount, item.gstType);
  return {
    srNo,
    plantUnit: item.plantUnit,
    invoiceNo: item.invoiceNo || null,
    jmsNo: item.jmsNo || null,
    invoiceDate: item.invoiceDate || null,
    abstractAmount: item.abstractAmount,
    taxAmount,
    totalAmount,
    status: item.status ?? 'PENDING_CERTIFICATION',
    customerGstin: item.customerGstin || null,
    placeOfSupply: item.placeOfSupply || null,
    costCodeId: item.costCodeId || null,
    cgstAmount,
    sgstAmount,
    igstAmount,
    createdById: userId,
  };
}

/// Creates one BillingRecord header plus all of its BillingItem rows in a
/// single transaction — if any row fails, nothing is partially saved.
export async function createBillingRecord(req: Request, input: CreateBillingRecordInput, meta?: RequestMeta) {
  assertProjectAccess(req, input.projectId);

  const record = await prisma.$transaction(async (tx) => {
    const created = await tx.billingRecord.create({
      data: {
        projectId: input.projectId,
        billingMonth: input.billingMonth,
        billingYear: input.billingYear,
        periodFrom: input.periodFrom ?? null,
        periodTo: input.periodTo ?? null,
        createdById: req.user!.sub,
        items: {
          create: input.items.map((it, idx) => computeItemData(it, idx + 1, req.user!.sub)),
        },
      },
      include: recordInclude,
    });
    return created;
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'BILLING_STATUS',
    projectId: record.projectId,
    status: 'SUCCESS',
    meta,
    details: { billingRecordId: record.id, billingMonth: record.billingMonth, billingYear: record.billingYear, itemCount: input.items.length },
  });

  return getBillingRecord(req, record.id);
}

async function loadRecordAndAuthorize(req: Request, id: string) {
  const record = await prisma.billingRecord.findUnique({ where: { id }, include: recordInclude });
  if (!record) throw ApiError.notFound('Billing record not found');
  assertProjectAccess(req, record.projectId);
  return record;
}

export async function getBillingRecord(req: Request, id: string) {
  const record = await loadRecordAndAuthorize(req, id);
  const [items, settings] = await Promise.all([
    prisma.billingItem.findMany({
      where: { billingRecordId: id },
      include: {
        createdBy: { select: { id: true, name: true } },
        updatedBy: { select: { id: true, name: true } },
        payments: { include: paymentInclude, orderBy: { paymentDate: 'asc' } },
        costCode: { select: { id: true, code: true, name: true } },
      },
      orderBy: { srNo: 'asc' },
    }),
    getOrCreateSettings(),
  ]);
  const enrichedItems = items.map((it) => ({ ...it, ...computeBillingFields(it, settings.dueDays) }));
  return { ...record, items: enrichedItems };
}

export interface UpdateBillingRecordInput {
  periodFrom?: Date | null;
  periodTo?: Date | null;
}

export async function updateBillingRecord(req: Request, id: string, input: UpdateBillingRecordInput, meta?: RequestMeta) {
  const existing = await loadRecordAndAuthorize(req, id);

  const record = await prisma.billingRecord.update({
    where: { id },
    data: {
      periodFrom: input.periodFrom !== undefined ? input.periodFrom : undefined,
      periodTo: input.periodTo !== undefined ? input.periodTo : undefined,
      updatedById: req.user!.sub,
    },
    include: recordInclude,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'BILLING_STATUS',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { billingRecordId: id, changes: input },
  });

  return record;
}

/// Deletes the header and — via ON DELETE CASCADE — every item under it.
/// Hard delete, same convention every other module in this app follows
/// (no soft-delete precedent exists anywhere in the schema); guarded by the
/// route's requirePermission('BILLING_STATUS','delete') and a frontend
/// confirmation dialog.
export async function deleteBillingRecord(req: Request, id: string, meta?: RequestMeta) {
  const existing = await loadRecordAndAuthorize(req, id);
  const itemCount = await prisma.billingItem.count({ where: { billingRecordId: id } });

  await prisma.billingRecord.delete({ where: { id } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'BILLING_STATUS',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { billingRecordId: id, itemsDeleted: itemCount },
  });
}

export interface BillingItemFilters {
  projectId?: string;
  billingMonth?: number;
  billingYear?: number;
  periodFrom?: Date;
  periodTo?: Date;
  plantUnit?: string;
  status?: BillingItemStatus;
  invoiceNo?: string;
  jmsNo?: string;
}

function buildItemWhere(req: Request, filters: BillingItemFilters, search?: string): Prisma.BillingItemWhereInput {
  return {
    billingRecord: {
      ...projectScopeWhere(req),
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
      ...(filters.billingMonth ? { billingMonth: filters.billingMonth } : {}),
      ...(filters.billingYear ? { billingYear: filters.billingYear } : {}),
      ...(filters.periodFrom ? { periodFrom: { gte: filters.periodFrom } } : {}),
      ...(filters.periodTo ? { periodTo: { lte: filters.periodTo } } : {}),
    },
    ...(filters.plantUnit ? { plantUnit: { contains: filters.plantUnit, mode: 'insensitive' } } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.invoiceNo ? { invoiceNo: { contains: filters.invoiceNo, mode: 'insensitive' } } : {}),
    ...(filters.jmsNo ? { jmsNo: { contains: filters.jmsNo, mode: 'insensitive' } } : {}),
    ...(search
      ? {
          OR: [
            { plantUnit: { contains: search, mode: 'insensitive' } },
            { invoiceNo: { contains: search, mode: 'insensitive' } },
            { jmsNo: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };
}

/// Main list view — flattened BillingItem rows (one per plant/unit bill)
/// joined with their parent record's project/month/year/period, matching
/// the item-level table the Billing Status page displays.
export async function listBillingItems(req: Request, pagination: PaginationParams, filters: BillingItemFilters) {
  const where = buildItemWhere(req, filters, pagination.search);

  const sortableTopLevel = new Set(['plantUnit', 'invoiceNo', 'jmsNo', 'abstractAmount', 'taxAmount', 'totalAmount', 'status', 'createdAt', 'srNo']);
  const sortBy = pagination.sortBy && sortableTopLevel.has(pagination.sortBy) ? pagination.sortBy : 'createdAt';

  const [rows, total, settings] = await Promise.all([
    prisma.billingItem.findMany({
      where,
      include: itemInclude,
      skip: pagination.skip,
      take: pagination.take,
      orderBy: { [sortBy]: pagination.sortOrder },
    }),
    prisma.billingItem.count({ where }),
    getOrCreateSettings(),
  ]);

  const enrichedRows = rows.map((r) => ({ ...r, ...computeBillingFields(r, settings.dueDays) }));

  return { rows: enrichedRows, total };
}

export async function getBillingSummary(req: Request, filters: BillingItemFilters) {
  const where = buildItemWhere(req, filters);

  const [statusCounts, totals] = await Promise.all([
    prisma.billingItem.groupBy({ by: ['status'], where, _count: { _all: true } }),
    prisma.billingItem.aggregate({ where, _count: { _all: true }, _sum: { abstractAmount: true, taxAmount: true, totalAmount: true } }),
  ]);

  const statusMap: Record<BillingItemStatus, number> = {
    PENDING_CERTIFICATION: 0,
    A1_PENDING: 0,
    A2_PENDING: 0,
    ACCOUNTS_PENDING: 0,
    INVOICE_DONE: 0,
  };
  for (const row of statusCounts) statusMap[row.status] = row._count._all;

  return {
    totalBills: totals._count._all,
    totalAbstractAmount: Number(totals._sum.abstractAmount ?? 0),
    totalTaxAmount: Number(totals._sum.taxAmount ?? 0),
    totalAmount: Number(totals._sum.totalAmount ?? 0),
    statusCounts: statusMap,
  };
}

async function loadItemAndAuthorize(req: Request, itemId: string) {
  const item = await prisma.billingItem.findUnique({ where: { id: itemId }, include: itemInclude });
  if (!item) throw ApiError.notFound('Billing item not found');
  assertProjectAccess(req, item.billingRecord.projectId);
  return item;
}

export interface UpdateBillingItemInput {
  plantUnit?: string;
  invoiceNo?: string | null;
  jmsNo?: string | null;
  invoiceDate?: Date;
  abstractAmount?: number;
  taxAmount?: number;
  status?: BillingItemStatus;
  customerGstin?: string | null;
  placeOfSupply?: string | null;
  costCodeId?: string | null;
  gstType?: 'INTRA' | 'INTER';
}

/// The one function every status-progression update (Pending Certification
/// -> A1 Pending -> ... -> Invoice Done) goes through. Recomputes
/// totalAmount server-side whenever either amount changes — never trusts a
/// client-submitted total — and records the before/after status (and
/// amounts, when changed) on the audit log entry so the change is
/// traceable, per the app's existing "details is a flexible JSON bag"
/// audit convention (no bespoke diff table).
export async function updateBillingItem(req: Request, itemId: string, input: UpdateBillingItemInput, meta?: RequestMeta) {
  const existing = await loadItemAndAuthorize(req, itemId);

  const nextAbstractAmount = input.abstractAmount ?? Number(existing.abstractAmount);
  const nextTaxAmount = input.taxAmount ?? Number(existing.taxAmount);
  const totalAmount = round2(nextAbstractAmount + nextTaxAmount);
  // Re-derive the CGST/SGST/IGST split whenever gstType is given or
  // taxAmount changes; otherwise infer the existing split's type from the
  // stored amounts so an unrelated edit (e.g. status) doesn't silently
  // reset an inter-state invoice back to a 50/50 intra-state split.
  const inferredGstType: 'INTRA' | 'INTER' = Number(existing.igstAmount) > 0 ? 'INTER' : 'INTRA';
  const gstType = input.gstType ?? inferredGstType;
  const { cgstAmount, sgstAmount, igstAmount } = computeGstSplit(nextTaxAmount, gstType);

  const item = await prisma.billingItem.update({
    where: { id: itemId },
    data: {
      plantUnit: input.plantUnit ?? undefined,
      invoiceNo: input.invoiceNo !== undefined ? input.invoiceNo || null : undefined,
      jmsNo: input.jmsNo !== undefined ? input.jmsNo || null : undefined,
      invoiceDate: input.invoiceDate ?? undefined,
      abstractAmount: input.abstractAmount ?? undefined,
      taxAmount: input.taxAmount ?? undefined,
      totalAmount,
      status: input.status ?? undefined,
      customerGstin: input.customerGstin !== undefined ? input.customerGstin || null : undefined,
      placeOfSupply: input.placeOfSupply !== undefined ? input.placeOfSupply || null : undefined,
      costCodeId: input.costCodeId !== undefined ? input.costCodeId || null : undefined,
      cgstAmount,
      sgstAmount,
      igstAmount,
      updatedById: req.user!.sub,
    },
    include: itemInclude,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'BILLING_STATUS',
    projectId: existing.billingRecord.projectId,
    status: 'SUCCESS',
    meta,
    details: {
      billingItemId: itemId,
      billingRecordId: existing.billingRecordId,
      oldStatus: existing.status,
      newStatus: item.status,
      oldAbstractAmount: Number(existing.abstractAmount),
      newAbstractAmount: Number(item.abstractAmount),
      oldTaxAmount: Number(existing.taxAmount),
      newTaxAmount: Number(item.taxAmount),
    },
  });

  const settings = await getOrCreateSettings();
  return { ...item, ...computeBillingFields(item, settings.dueDays) };
}

/// Hard delete of a single line item — same reasoning as
/// deleteBillingRecord (no soft-delete precedent in this codebase).
export async function deleteBillingItem(req: Request, itemId: string, meta?: RequestMeta) {
  const existing = await loadItemAndAuthorize(req, itemId);

  await prisma.billingItem.delete({ where: { id: itemId } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'BILLING_STATUS',
    projectId: existing.billingRecord.projectId,
    status: 'SUCCESS',
    meta,
    details: { billingItemId: itemId, billingRecordId: existing.billingRecordId, plantUnit: existing.plantUnit },
  });
}

// ─────────────────────────────────────────────────────────────────────────
// PAYMENTS (Amount Received / partial-payment history)
// ─────────────────────────────────────────────────────────────────────────

export interface BillingPaymentInput {
  amountReceived: number;
  gstAmountReceived?: number;
  tdsAmountDeducted?: number;
  /// Section/rate cited for the TDS deduction above — informational, feeds
  /// the TDS Management module's auto-sync, never used in any settlement
  /// math here.
  tdsSection?: string;
  tdsPercentage?: number;
  paymentDate: Date;
  remarks?: string;
  /// Which registered company bank account this was received into —
  /// optional; when set, generates/updates a matching Bank Accounts
  /// Receipt entry (BankTransaction, sourceModule BILLING_STATUS).
  bankAccountId?: string;
}

/// Mirrors the Receipt Description example in the Bank Accounts spec
/// ("RIL Jamnagar – Invoice Payment – Invoice No. 125").
function billingPaymentDescription(item: { invoiceNo: string | null; billingRecord: { project: { projectName: string } } }): string {
  return `${item.billingRecord.project.projectName} – Invoice Payment${item.invoiceNo ? ` – Invoice No. ${item.invoiceNo}` : ''}`;
}

async function loadPaymentAndAuthorize(req: Request, paymentId: string) {
  const payment = await prisma.billingPayment.findUnique({
    where: { id: paymentId },
    include: { billingItem: { include: itemInclude } },
  });
  if (!payment) throw ApiError.notFound('Payment not found');
  assertProjectAccess(req, payment.billingItem.billingRecord.projectId);
  return payment;
}

async function getBillingItemWithComputed(req: Request, itemId: string) {
  const [item, settings] = await Promise.all([loadItemAndAuthorize(req, itemId), getOrCreateSettings()]);
  return { ...item, ...computeBillingFields(item, settings.dueDays) };
}

/// Req. #3.5: the combined Abstract/GST/TDS amounts across every payment
/// against an invoice must never exceed its Total Amount — there is no
/// "authorized adjustment" override in this app, so this is a hard stop.
/// `otherPaymentsTotal` excludes the payment being added/edited.
function assertWithinInvoiceTotal(totalAmount: number, otherPaymentsTotal: number, candidate: { amountReceived: number; gstAmountReceived: number; tdsAmountDeducted: number }) {
  const candidateTotal = candidate.amountReceived + candidate.gstAmountReceived + candidate.tdsAmountDeducted;
  const combined = round2(otherPaymentsTotal + candidateTotal);
  if (combined > totalAmount) {
    const available = Math.max(0, round2(totalAmount - otherPaymentsTotal));
    throw ApiError.badRequest(
      `Abstract Amount Received + GST Amount Received + TDS Amount Deducted (₹${combined}) would exceed the invoice's Total Amount (₹${totalAmount}). At most ₹${available} remains available across these three fields.`
    );
  }
}

/// Adds one payment row against an invoice — multiple rows accumulate for
/// partial payments (req. #2, #4); the three amount fields are never
/// stored as a combined total, only ever summed by computeBillingFields,
/// so outstanding/status recompute automatically on every read. Guards
/// against an accidental double-submit recording the same payment twice by
/// rejecting an exact duplicate (same three amounts + date) against the
/// same invoice.
export async function addBillingPayment(req: Request, itemId: string, input: BillingPaymentInput, meta?: RequestMeta) {
  const item = await loadItemAndAuthorize(req, itemId);
  const gstAmountReceived = input.gstAmountReceived ?? 0;
  const tdsAmountDeducted = input.tdsAmountDeducted ?? 0;

  const duplicate = await prisma.billingPayment.findFirst({
    where: {
      billingItemId: itemId,
      amountReceived: input.amountReceived,
      gstAmountReceived,
      tdsAmountDeducted,
      paymentDate: input.paymentDate,
    },
  });
  if (duplicate) {
    throw ApiError.conflict('A payment with this exact amount and date has already been recorded against this invoice');
  }

  const otherPaymentsTotal = round2(item.payments.reduce((sum, p) => sum + paymentTotal(p), 0));
  assertWithinInvoiceTotal(Number(item.totalAmount), otherPaymentsTotal, { amountReceived: input.amountReceived, gstAmountReceived, tdsAmountDeducted });

  const payment = await prisma.billingPayment.create({
    data: {
      billingItemId: itemId,
      amountReceived: input.amountReceived,
      gstAmountReceived,
      tdsAmountDeducted,
      tdsSection: input.tdsSection || null,
      tdsPercentage: input.tdsPercentage ?? null,
      paymentDate: input.paymentDate,
      remarks: input.remarks || null,
      bankAccountId: input.bankAccountId || null,
      createdById: req.user!.sub,
    },
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'BILLING_STATUS',
    projectId: item.billingRecord.projectId,
    status: 'SUCCESS',
    meta,
    details: { billingItemId: itemId, paymentId: payment.id, amountReceived: input.amountReceived, gstAmountReceived, tdsAmountDeducted, paymentDate: input.paymentDate },
  });

  await syncAutoTransaction({
    sourceModule: 'BILLING_STATUS',
    sourceRecordId: payment.id,
    bankAccountId: input.bankAccountId,
    transactionType: 'RECEIPT',
    transactionDate: input.paymentDate,
    projectId: item.billingRecord.projectId,
    description: billingPaymentDescription(item),
    amount: round2(input.amountReceived + gstAmountReceived + tdsAmountDeducted),
    userId: req.user!.sub,
  });

  return getBillingItemWithComputed(req, itemId);
}

export type UpdateBillingPaymentInput = Partial<BillingPaymentInput>;

/// Editing a payment recalculates the invoice's outstanding amount and
/// status for free, since both are derived at read time rather than stored
/// (req. #2, #7). Re-validates the invoice-total cap against every OTHER
/// payment plus this one's new values.
export async function updateBillingPayment(req: Request, paymentId: string, input: UpdateBillingPaymentInput, meta?: RequestMeta) {
  const existing = await loadPaymentAndAuthorize(req, paymentId);

  const nextAmountReceived = input.amountReceived ?? Number(existing.amountReceived);
  const nextGstAmountReceived = input.gstAmountReceived ?? Number(existing.gstAmountReceived);
  const nextTdsAmountDeducted = input.tdsAmountDeducted ?? Number(existing.tdsAmountDeducted);

  const otherPayments = existing.billingItem.payments.filter((p) => p.id !== paymentId);
  const otherPaymentsTotal = round2(otherPayments.reduce((sum, p) => sum + paymentTotal(p), 0));
  assertWithinInvoiceTotal(Number(existing.billingItem.totalAmount), otherPaymentsTotal, {
    amountReceived: nextAmountReceived,
    gstAmountReceived: nextGstAmountReceived,
    tdsAmountDeducted: nextTdsAmountDeducted,
  });

  const payment = await prisma.billingPayment.update({
    where: { id: paymentId },
    data: {
      amountReceived: input.amountReceived ?? undefined,
      gstAmountReceived: input.gstAmountReceived ?? undefined,
      tdsAmountDeducted: input.tdsAmountDeducted ?? undefined,
      tdsSection: input.tdsSection !== undefined ? input.tdsSection || null : undefined,
      tdsPercentage: input.tdsPercentage !== undefined ? input.tdsPercentage ?? null : undefined,
      paymentDate: input.paymentDate ?? undefined,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      bankAccountId: input.bankAccountId !== undefined ? input.bankAccountId || null : undefined,
      updatedById: req.user!.sub,
    },
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'BILLING_STATUS',
    projectId: existing.billingItem.billingRecord.projectId,
    status: 'SUCCESS',
    meta,
    details: {
      billingItemId: existing.billingItemId,
      paymentId,
      oldAmountReceived: Number(existing.amountReceived),
      newAmountReceived: Number(payment.amountReceived),
      oldGstAmountReceived: Number(existing.gstAmountReceived),
      newGstAmountReceived: Number(payment.gstAmountReceived),
      oldTdsAmountDeducted: Number(existing.tdsAmountDeducted),
      newTdsAmountDeducted: Number(payment.tdsAmountDeducted),
      oldPaymentDate: existing.paymentDate,
      newPaymentDate: payment.paymentDate,
    },
  });

  await syncAutoTransaction({
    sourceModule: 'BILLING_STATUS',
    sourceRecordId: payment.id,
    bankAccountId: payment.bankAccountId,
    transactionType: 'RECEIPT',
    transactionDate: payment.paymentDate,
    projectId: existing.billingItem.billingRecord.projectId,
    description: billingPaymentDescription(existing.billingItem),
    amount: round2(nextAmountReceived + nextGstAmountReceived + nextTdsAmountDeducted),
    userId: req.user!.sub,
  });

  return getBillingItemWithComputed(req, existing.billingItemId);
}

/// Hard delete, same convention as every other delete in this module — the
/// AuditLog entry written here (amount/date/who/when) is what preserves the
/// payment's history afterward, per req. #7's "wherever the existing
/// architecture supports audit records."
export async function deleteBillingPayment(req: Request, paymentId: string, meta?: RequestMeta) {
  const existing = await loadPaymentAndAuthorize(req, paymentId);

  await prisma.billingPayment.delete({ where: { id: paymentId } });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'BILLING_STATUS',
    projectId: existing.billingItem.billingRecord.projectId,
    status: 'SUCCESS',
    meta,
    details: {
      billingItemId: existing.billingItemId,
      paymentId,
      amountReceived: Number(existing.amountReceived),
      gstAmountReceived: Number(existing.gstAmountReceived),
      tdsAmountDeducted: Number(existing.tdsAmountDeducted),
      paymentDate: existing.paymentDate,
    },
  });

  await voidAutoTransaction('BILLING_STATUS', paymentId);

  return getBillingItemWithComputed(req, existing.billingItemId);
}

// ─────────────────────────────────────────────────────────────────────────
// PAYMENT DUE NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────────────

export interface PaymentDueFilters {
  projectId?: string;
  dueDateFrom?: Date;
  dueDateTo?: Date;
}

/// Invoices that have reached their payment due date and still carry an
/// outstanding balance (req. #4, #5, #9). Fully paid invoices, invoices
/// with no invoice date (can't compute a due date), and invoices not yet
/// due are never included. Disabled entirely (but never deleting any
/// invoice/payment data) when the Super Admin turns notifications off.
export async function getPaymentDueNotifications(req: Request, filters: PaymentDueFilters) {
  const settings = await getOrCreateSettings();
  if (!settings.enabled) {
    return { rows: [], settings };
  }

  const where: Prisma.BillingItemWhereInput = {
    billingRecord: {
      ...projectScopeWhere(req),
      ...(filters.projectId ? { projectId: filters.projectId } : {}),
    },
    invoiceDate: { not: null },
  };

  const items = await prisma.billingItem.findMany({
    where,
    include: itemInclude,
    orderBy: { invoiceDate: 'asc' },
  });

  const rows = items
    .map((it) => ({ ...it, ...computeBillingFields(it, settings.dueDays) }))
    .filter((it) => {
      if (it.notificationStatus !== 'DUE' && it.notificationStatus !== 'OVERDUE') return false;
      if (it.outstandingAmount <= 0) return false;
      // 'OVERDUE' takes priority over the underlying UNPAID/PARTIALLY_PAID
      // label for filtering purposes — matches the Super Admin's "unpaid /
      // partially paid / overdue" configuration options (req. #6).
      const displayStatus = it.notificationStatus === 'OVERDUE' ? 'OVERDUE' : it.paymentStatus;
      if (!settings.visibleStatuses.includes(displayStatus)) return false;
      if (filters.dueDateFrom && (!it.dueDate || it.dueDate < filters.dueDateFrom)) return false;
      if (filters.dueDateTo && (!it.dueDate || it.dueDate > filters.dueDateTo)) return false;
      return true;
    });

  return { rows, settings };
}

// ─────────────────────────────────────────────────────────────────────────
// SUPER ADMIN NOTIFICATION SETTINGS
// ─────────────────────────────────────────────────────────────────────────

export async function getNotificationSettings() {
  return getOrCreateSettings();
}

export interface NotificationSettingsInput {
  enabled?: boolean;
  dueDays?: number;
  visibleStatuses?: string[];
  visibleFields?: string[];
}

/// Route-gated to Super Admin only (requireSuperAdmin) — enforced in the
/// backend, not just hidden in the UI, per req. #6's "Enforce these
/// permissions in the backend as well as the frontend." Never touches any
/// BillingItem/BillingPayment row — only this one settings row — so
/// applying a new period or visibility rule can never affect existing
/// invoice or payment data (req. #6, #8).
export async function updateNotificationSettings(req: Request, input: NotificationSettingsInput, meta?: RequestMeta) {
  const existing = await getOrCreateSettings();

  const settings = await prisma.billingNotificationSettings.update({
    where: { id: existing.id },
    data: {
      enabled: input.enabled ?? undefined,
      dueDays: input.dueDays ?? undefined,
      visibleStatuses: input.visibleStatuses ?? undefined,
      visibleFields: input.visibleFields ?? undefined,
      updatedById: req.user!.sub,
    },
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'BILLING_STATUS',
    status: 'SUCCESS',
    meta,
    details: { settingsId: settings.id, changes: input },
  });

  return settings;
}
