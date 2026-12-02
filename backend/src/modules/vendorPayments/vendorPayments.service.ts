import { Prisma, VendorPaymentStatus } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/apiError';
import { PaginationParams } from '../../utils/pagination';
import { assertProjectAccess, projectScopeWhere } from '../../middleware/project.middleware';
import { recordAuditLog } from '../auditLogs/auditLog.service';
import { RequestMeta } from '../../utils/requestMeta';
import { syncAutoTransaction, voidAutoTransaction } from '../bankTransactions/bankTransactions.service';

const billInclude = {
  project: { select: { id: true, projectName: true, projectNumber: true } },
  vendor: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
} satisfies Prisma.VendorBillInclude;

const paymentInclude = {
  createdBy: { select: { id: true, name: true } },
  updatedBy: { select: { id: true, name: true } },
  bankAccount: { select: { id: true, bankName: true, accountType: true, accountNumber: true } },
} satisfies Prisma.VendorPaymentTransactionInclude;

const billWithPaymentsInclude = {
  ...billInclude,
  payments: { include: paymentInclude, orderBy: { paymentDate: 'asc' as const } },
} satisfies Prisma.VendorBillInclude;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/// FY start year (2026 = FY2026-27) — same April-to-March convention used
/// across GST/TDS; kept local rather than imported from tdsManagement since
/// this is an independent Vendor Bill/Payment tracker, not part of that
/// module (the future TDS Payable sync only ever reads VendorBill rows).
function fyStartYearFromDate(date: Date): number {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  return month >= 4 ? year : year - 1;
}

export type VendorBillPaymentStatus = 'PENDING' | 'PARTIALLY_PAID' | 'PAID';

export interface ComputedVendorBillFields {
  totalPaidAmount: number;
  totalProcessedAmount: number;
  totalPaidTdsAmount: number;
  outstandingAmount: number;
  paymentStatus: VendorBillPaymentStatus;
}

type PaymentLike = {
  amountProcessed: Prisma.Decimal | number;
  tdsAmountDeducted: Prisma.Decimal | number;
  status: VendorPaymentStatus;
};

/// Only PAID entries settle the bill — req: "automatically adjust against
/// the respective party's outstanding payable balance", worked example:
/// Invoice 1,00,000, TDS (2%) 2,000, Actual Payment 98,000 -> Outstanding 0.
/// netPayableAmount already has TDS subtracted once (bill level), so a
/// PAID payment of the net amount alone fully settles the bill — TDS is
/// never subtracted a second time here.
function computeVendorBillFields(bill: { netPayableAmount: Prisma.Decimal | number; payments: PaymentLike[] }): ComputedVendorBillFields {
  const netPayableAmount = Number(bill.netPayableAmount);

  const paid = bill.payments.filter((p) => p.status === 'PAID');
  const totalPaidAmount = round2(paid.reduce((sum, p) => sum + Number(p.amountProcessed), 0));
  const totalPaidTdsAmount = round2(paid.reduce((sum, p) => sum + Number(p.tdsAmountDeducted), 0));
  const totalProcessedAmount = round2(bill.payments.reduce((sum, p) => sum + Number(p.amountProcessed), 0));

  const outstandingAmount = round2(netPayableAmount - totalPaidAmount);

  let paymentStatus: VendorBillPaymentStatus;
  if (totalPaidAmount <= 0) paymentStatus = 'PENDING';
  else if (totalPaidAmount >= netPayableAmount) paymentStatus = 'PAID';
  else paymentStatus = 'PARTIALLY_PAID';

  return { totalPaidAmount, totalProcessedAmount, totalPaidTdsAmount, outstandingAmount, paymentStatus };
}

export interface VendorBillInput {
  projectId: string;
  vendorId: string;
  invoiceNumber: string;
  invoiceDate: Date;
  invoiceAmount: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsAmount?: number;
  tdsCalculationMode?: 'AUTO' | 'MANUAL';
  remarks?: string;
}

/// netPayableAmount is always server-computed, never trusted from the
/// client — same rule every other invoice total in this codebase follows.
/// tdsAmount follows the Subcontractor Bill precedent: AUTO mode derives it
/// from invoiceAmount * tdsPercentage / 100, MANUAL mode keeps the caller's
/// own figure as-is.
function computeAmounts(input: { invoiceAmount: number; tdsPercentage?: number; tdsAmount: number; tdsCalculationMode: 'AUTO' | 'MANUAL' }) {
  const tdsAmount =
    input.tdsCalculationMode === 'AUTO' && input.tdsPercentage
      ? round2((input.invoiceAmount * input.tdsPercentage) / 100)
      : round2(input.tdsAmount);
  const netPayableAmount = round2(input.invoiceAmount - tdsAmount);
  return { tdsAmount, netPayableAmount };
}

async function assertNoDuplicateInvoice(vendorId: string, invoiceNumber: string, excludeBillId?: string) {
  const duplicate = await prisma.vendorBill.findFirst({
    where: { vendorId, invoiceNumber, ...(excludeBillId ? { id: { not: excludeBillId } } : {}) },
  });
  if (duplicate) {
    throw ApiError.conflict('This vendor already has a bill recorded against this Invoice Number');
  }
}

export async function createVendorBill(req: Request, input: VendorBillInput, meta?: RequestMeta) {
  assertProjectAccess(req, input.projectId);
  await assertNoDuplicateInvoice(input.vendorId, input.invoiceNumber);

  const tdsCalculationMode = input.tdsCalculationMode ?? 'AUTO';
  const { tdsAmount, netPayableAmount } = computeAmounts({
    invoiceAmount: input.invoiceAmount,
    tdsPercentage: input.tdsPercentage,
    tdsAmount: input.tdsAmount ?? 0,
    tdsCalculationMode,
  });

  const bill = await prisma.vendorBill.create({
    data: {
      projectId: input.projectId,
      vendorId: input.vendorId,
      invoiceNumber: input.invoiceNumber,
      invoiceDate: input.invoiceDate,
      invoiceAmount: input.invoiceAmount,
      tdsSection: input.tdsSection || null,
      tdsPercentage: input.tdsPercentage ?? null,
      tdsAmount,
      tdsCalculationMode,
      netPayableAmount,
      financialYear: fyStartYearFromDate(input.invoiceDate),
      remarks: input.remarks || null,
      createdById: req.user!.sub,
    },
    include: billWithPaymentsInclude,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'TDS_PAYABLE',
    projectId: bill.projectId,
    status: 'SUCCESS',
    meta,
    details: { billId: bill.id, vendorId: bill.vendorId, invoiceNumber: bill.invoiceNumber, netPayableAmount },
  });

  return { ...bill, ...computeVendorBillFields(bill) };
}

async function loadBillAndAuthorize(req: Request, id: string) {
  const bill = await prisma.vendorBill.findUnique({ where: { id }, include: billWithPaymentsInclude });
  if (!bill) throw ApiError.notFound('Vendor bill not found');
  assertProjectAccess(req, bill.projectId);
  return bill;
}

export async function getVendorBill(req: Request, id: string) {
  const bill = await loadBillAndAuthorize(req, id);
  return { ...bill, ...computeVendorBillFields(bill) };
}

export type UpdateVendorBillInput = Partial<VendorBillInput>;

export async function updateVendorBill(req: Request, id: string, input: UpdateVendorBillInput, meta?: RequestMeta) {
  const existing = await loadBillAndAuthorize(req, id);

  if (input.invoiceNumber && input.invoiceNumber !== existing.invoiceNumber) {
    await assertNoDuplicateInvoice(existing.vendorId, input.invoiceNumber, id);
  }

  const invoiceAmount = input.invoiceAmount ?? Number(existing.invoiceAmount);
  const tdsPercentage = input.tdsPercentage !== undefined ? input.tdsPercentage ?? undefined : existing.tdsPercentage ? Number(existing.tdsPercentage) : undefined;
  const tdsCalculationMode = input.tdsCalculationMode ?? existing.tdsCalculationMode;
  const { tdsAmount, netPayableAmount } = computeAmounts({
    invoiceAmount,
    tdsPercentage,
    tdsAmount: input.tdsAmount ?? Number(existing.tdsAmount),
    tdsCalculationMode,
  });

  // Same safety rule as Subcontractor Bill: an edit must never silently
  // push netPayableAmount below what Paid payments have already settled.
  const paid = existing.payments.filter((p) => p.status === 'PAID');
  const paidAmount = round2(paid.reduce((sum, p) => sum + Number(p.amountProcessed), 0));
  if (netPayableAmount < paidAmount) {
    throw ApiError.badRequest(`Net Payable Amount (₹${netPayableAmount}) cannot be reduced below the ₹${paidAmount} already paid against this bill`);
  }

  const invoiceDate = input.invoiceDate ?? existing.invoiceDate;
  const bill = await prisma.vendorBill.update({
    where: { id },
    data: {
      projectId: input.projectId,
      vendorId: input.vendorId,
      invoiceNumber: input.invoiceNumber,
      invoiceDate: input.invoiceDate,
      invoiceAmount: input.invoiceAmount,
      tdsSection: input.tdsSection !== undefined ? input.tdsSection || null : undefined,
      tdsPercentage: input.tdsPercentage !== undefined ? input.tdsPercentage : undefined,
      tdsAmount,
      tdsCalculationMode,
      netPayableAmount,
      financialYear: fyStartYearFromDate(invoiceDate),
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      updatedById: req.user!.sub,
    },
    include: billWithPaymentsInclude,
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'TDS_PAYABLE',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { billId: id, changes: input },
  });

  return { ...bill, ...computeVendorBillFields(bill) };
}

/// Hard delete of the bill and — via ON DELETE CASCADE — every payment
/// transaction under it, same convention as Subcontractor Bill delete.
export async function deleteVendorBill(req: Request, id: string, meta?: RequestMeta) {
  const existing = await loadBillAndAuthorize(req, id);

  await prisma.vendorBill.delete({ where: { id } });
  await Promise.all(existing.payments.map((p) => voidAutoTransaction('VENDOR_PAYMENTS', p.id)));

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'TDS_PAYABLE',
    projectId: existing.projectId,
    status: 'SUCCESS',
    meta,
    details: { billId: id, invoiceNumber: existing.invoiceNumber, paymentsDeleted: existing.payments.length },
  });
}

export interface VendorBillFilters {
  projectId?: string;
  vendorId?: string;
  financialYear?: number;
  invoiceNumber?: string;
  paymentStatus?: VendorBillPaymentStatus;
}

function buildBillWhere(req: Request, filters: VendorBillFilters, search?: string): Prisma.VendorBillWhereInput {
  return {
    ...projectScopeWhere(req),
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.vendorId ? { vendorId: filters.vendorId } : {}),
    ...(filters.financialYear ? { financialYear: filters.financialYear } : {}),
    ...(filters.invoiceNumber ? { invoiceNumber: { contains: filters.invoiceNumber, mode: 'insensitive' } } : {}),
    ...(search
      ? {
          OR: [{ invoiceNumber: { contains: search, mode: 'insensitive' } }, { vendor: { name: { contains: search, mode: 'insensitive' } } }],
        }
      : {}),
  };
}

export async function listVendorBills(req: Request, pagination: PaginationParams, filters: VendorBillFilters) {
  const where = buildBillWhere(req, filters, pagination.search);

  if (!filters.paymentStatus) {
    const sortableTopLevel = new Set(['invoiceNumber', 'invoiceDate', 'invoiceAmount', 'netPayableAmount', 'financialYear', 'createdAt']);
    const sortBy = pagination.sortBy && sortableTopLevel.has(pagination.sortBy) ? pagination.sortBy : undefined;

    const [rows, total] = await Promise.all([
      prisma.vendorBill.findMany({
        where,
        include: billWithPaymentsInclude,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: sortBy ? { [sortBy]: pagination.sortOrder } : [{ invoiceDate: 'desc' }],
      }),
      prisma.vendorBill.count({ where }),
    ]);

    return { rows: rows.map((r) => ({ ...r, ...computeVendorBillFields(r) })), total };
  }

  const all = await prisma.vendorBill.findMany({ where, include: billWithPaymentsInclude, orderBy: [{ invoiceDate: 'desc' }] });
  const enriched = all.map((r) => ({ ...r, ...computeVendorBillFields(r) })).filter((r) => r.paymentStatus === filters.paymentStatus);
  const total = enriched.length;
  const rows = enriched.slice(pagination.skip, pagination.skip + pagination.take);
  return { rows, total };
}

export async function getVendorBillTotals(req: Request, filters: VendorBillFilters) {
  const where = buildBillWhere(req, filters);
  const rows = await prisma.vendorBill.findMany({ where, include: billWithPaymentsInclude });
  const enriched = rows.map((r) => ({ ...r, ...computeVendorBillFields(r) })).filter((r) => !filters.paymentStatus || r.paymentStatus === filters.paymentStatus);

  const sum = (fn: (r: (typeof enriched)[number]) => number) => round2(enriched.reduce((s, r) => s + fn(r), 0));

  return {
    totalBills: enriched.length,
    totalInvoiceAmount: sum((r) => Number(r.invoiceAmount)),
    totalTdsAmount: sum((r) => Number(r.tdsAmount)),
    totalNetPayableAmount: sum((r) => Number(r.netPayableAmount)),
    totalAmountPaid: sum((r) => r.totalPaidAmount),
    totalOutstandingAmount: sum((r) => r.outstandingAmount),
  };
}

// ─────────────────────────────────────────────────────────────────────────
// PAYMENT PROCESSING TRANSACTIONS
// ─────────────────────────────────────────────────────────────────────────

export interface PaymentTransactionInput {
  paymentDate: Date;
  amountProcessed?: number;
  tdsAmountDeducted?: number;
  paymentReference?: string;
  remarks?: string;
  status?: VendorPaymentStatus;
  bankAccountId?: string;
}

function vendorPaymentDescription(bill: { invoiceNumber: string; vendor: { name: string } }): string {
  return `${bill.vendor.name} – Vendor Payment – Invoice No. ${bill.invoiceNumber}`;
}

/// PROCESSED-only instalments haven't actually moved money, so they never
/// reach the bank ledger — only PAID ones do, same convention as
/// Subcontractor Payments.
async function syncVendorPaymentBankTransaction(
  bill: { projectId: string; invoiceNumber: string; vendor: { name: string } },
  payment: { id: string; paymentDate: Date; bankAccountId: string | null; status: VendorPaymentStatus; amountProcessed: number },
  userId: string
) {
  if (payment.status !== 'PAID') {
    await voidAutoTransaction('VENDOR_PAYMENTS', payment.id);
    return;
  }
  await syncAutoTransaction({
    sourceModule: 'VENDOR_PAYMENTS',
    sourceRecordId: payment.id,
    bankAccountId: payment.bankAccountId,
    transactionType: 'PAYMENT',
    transactionDate: payment.paymentDate,
    projectId: bill.projectId,
    description: vendorPaymentDescription(bill),
    amount: round2(payment.amountProcessed),
    userId,
  });
}

async function loadPaymentAndAuthorize(req: Request, paymentId: string) {
  const payment = await prisma.vendorPaymentTransaction.findUnique({
    where: { id: paymentId },
    include: { bill: { include: billWithPaymentsInclude } },
  });
  if (!payment) throw ApiError.notFound('Payment processing entry not found');
  assertProjectAccess(req, payment.bill.projectId);
  return payment;
}

async function getBillWithComputed(req: Request, billId: string) {
  const bill = await loadBillAndAuthorize(req, billId);
  return { ...bill, ...computeVendorBillFields(bill) };
}

/// Each of the 2 tracked components is capped against its own bill-level
/// figure independently (amountProcessed vs netPayableAmount,
/// tdsAmountDeducted vs tdsAmount), summed across every transaction
/// regardless of PROCESSED/PAID status — same bound-checking shape as
/// Subcontractor Payments' assertWithinBillBalances.
function assertWithinBillBalances(
  bill: { netPayableAmount: Prisma.Decimal | number; tdsAmount: Prisma.Decimal | number },
  others: PaymentLike[],
  candidate: { amountProcessed: number; tdsAmountDeducted: number }
) {
  const netPayableAmount = Number(bill.netPayableAmount);
  const tdsAmount = Number(bill.tdsAmount);

  const otherAmount = round2(others.reduce((s, p) => s + Number(p.amountProcessed), 0));
  const otherTds = round2(others.reduce((s, p) => s + Number(p.tdsAmountDeducted), 0));

  const combinedAmount = round2(otherAmount + candidate.amountProcessed);
  const combinedTds = round2(otherTds + candidate.tdsAmountDeducted);

  if (combinedAmount > netPayableAmount) {
    throw ApiError.badRequest(`Amount Processed (₹${combinedAmount} cumulative) would exceed the bill's Net Payable Amount (₹${netPayableAmount}). At most ₹${Math.max(0, round2(netPayableAmount - otherAmount))} remains available.`);
  }
  if (combinedTds > tdsAmount) {
    throw ApiError.badRequest(`TDS Amount Deducted (₹${combinedTds} cumulative) would exceed the bill's TDS Amount (₹${tdsAmount}). At most ₹${Math.max(0, round2(tdsAmount - otherTds))} remains available.`);
  }
}

export async function addPaymentTransaction(req: Request, billId: string, input: PaymentTransactionInput, meta?: RequestMeta) {
  const bill = await loadBillAndAuthorize(req, billId);
  const amountProcessed = input.amountProcessed ?? 0;
  const tdsAmountDeducted = input.tdsAmountDeducted ?? 0;

  assertWithinBillBalances(bill, bill.payments, { amountProcessed, tdsAmountDeducted });

  const payment = await prisma.vendorPaymentTransaction.create({
    data: {
      billId,
      paymentDate: input.paymentDate,
      amountProcessed,
      tdsAmountDeducted,
      paymentReference: input.paymentReference || null,
      remarks: input.remarks || null,
      status: input.status ?? 'PROCESSED',
      bankAccountId: input.bankAccountId || null,
      createdById: req.user!.sub,
    },
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'CREATE',
    module: 'TDS_PAYABLE',
    projectId: bill.projectId,
    status: 'SUCCESS',
    meta,
    details: { billId, paymentId: payment.id, amountProcessed, tdsAmountDeducted, paymentStatus: payment.status },
  });

  await syncVendorPaymentBankTransaction(bill, { ...payment, amountProcessed }, req.user!.sub);

  return getBillWithComputed(req, billId);
}

export type UpdatePaymentTransactionInput = Partial<PaymentTransactionInput>;

export async function updatePaymentTransaction(req: Request, paymentId: string, input: UpdatePaymentTransactionInput, meta?: RequestMeta) {
  const existing = await loadPaymentAndAuthorize(req, paymentId);

  const amountProcessed = input.amountProcessed ?? Number(existing.amountProcessed);
  const tdsAmountDeducted = input.tdsAmountDeducted ?? Number(existing.tdsAmountDeducted);

  const others = existing.bill.payments.filter((p) => p.id !== paymentId);
  assertWithinBillBalances(existing.bill, others, { amountProcessed, tdsAmountDeducted });

  const payment = await prisma.vendorPaymentTransaction.update({
    where: { id: paymentId },
    data: {
      paymentDate: input.paymentDate ?? undefined,
      amountProcessed: input.amountProcessed ?? undefined,
      tdsAmountDeducted: input.tdsAmountDeducted ?? undefined,
      paymentReference: input.paymentReference !== undefined ? input.paymentReference || null : undefined,
      remarks: input.remarks !== undefined ? input.remarks || null : undefined,
      status: input.status ?? undefined,
      bankAccountId: input.bankAccountId !== undefined ? input.bankAccountId || null : undefined,
      updatedById: req.user!.sub,
    },
  });

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'UPDATE',
    module: 'TDS_PAYABLE',
    projectId: existing.bill.projectId,
    status: 'SUCCESS',
    meta,
    details: { billId: existing.billId, paymentId, changes: input, oldStatus: existing.status, newStatus: payment.status },
  });

  await syncVendorPaymentBankTransaction(existing.bill, { ...payment, amountProcessed }, req.user!.sub);

  return getBillWithComputed(req, existing.billId);
}

export async function deletePaymentTransaction(req: Request, paymentId: string, meta?: RequestMeta) {
  const existing = await loadPaymentAndAuthorize(req, paymentId);

  await prisma.vendorPaymentTransaction.delete({ where: { id: paymentId } });
  await voidAutoTransaction('VENDOR_PAYMENTS', paymentId);

  await recordAuditLog({
    userId: req.user!.sub,
    action: 'DELETE',
    module: 'TDS_PAYABLE',
    projectId: existing.bill.projectId,
    status: 'SUCCESS',
    meta,
    details: { billId: existing.billId, paymentId, amountProcessed: Number(existing.amountProcessed) },
  });

  return getBillWithComputed(req, existing.billId);
}
