import { GstPurchaseSourceType, GstSalesSourceType, Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { projectScopeWhere } from '../../middleware/project.middleware';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface GstDashboardFilters {
  registrationId?: string;
  projectId?: string;
  costCodeId?: string;
  gstMonth?: number;
  gstYear?: number;
  salesSourceType?: GstSalesSourceType;
  purchaseSourceType?: GstPurchaseSourceType;
}

/// RETURN_STATUS_LABEL maps the set-off calculation's own workflow status
/// (built in Phase 4) onto a GST-return-filing-friendly label for the
/// dashboard, without inventing a second, separate "filed" flag.
const RETURN_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Not Yet Submitted',
  SUBMITTED: 'Pending Verification',
  APPROVED: 'Approved — Not Yet Filed',
  LOCKED: 'Filed',
};

export async function getGstDashboardSummary(req: Request, filters: GstDashboardFilters) {
  const now = new Date();
  const gstMonth = filters.gstMonth ?? now.getMonth() + 1;
  const gstYear = filters.gstYear ?? now.getFullYear();

  const scope = projectScopeWhere(req);

  const salesWhere: Prisma.GstSalesTransactionWhereInput = {
    ...scope,
    status: 'ACTIVE',
    gstMonth,
    gstYear,
    ...(filters.registrationId ? { registrationId: filters.registrationId } : {}),
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.costCodeId ? { costCodeId: filters.costCodeId } : {}),
    ...(filters.salesSourceType ? { sourceType: filters.salesSourceType } : {}),
  };
  const purchaseWhere: Prisma.GstPurchaseTransactionWhereInput = {
    ...scope,
    status: 'ACTIVE',
    gstMonth,
    gstYear,
    ...(filters.registrationId ? { registrationId: filters.registrationId } : {}),
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
    ...(filters.costCodeId ? { costCodeId: filters.costCodeId } : {}),
    ...(filters.purchaseSourceType ? { sourceType: filters.purchaseSourceType } : {}),
  };

  const [salesAgg, purchaseAgg, purchaseByItc] = await Promise.all([
    prisma.gstSalesTransaction.aggregate({ where: salesWhere, _sum: { cgstAmount: true, sgstAmount: true, igstAmount: true, totalGstAmount: true, taxableAmount: true } }),
    prisma.gstPurchaseTransaction.aggregate({
      where: purchaseWhere,
      _sum: { cgstAmount: true, sgstAmount: true, igstAmount: true, totalGstAmount: true, taxableAmount: true },
    }),
    prisma.gstPurchaseTransaction.groupBy({ by: ['itcEligibility'], where: purchaseWhere, _sum: { totalGstAmount: true } }),
  ]);

  const output = {
    cgst: round2(Number(salesAgg._sum.cgstAmount ?? 0)),
    sgst: round2(Number(salesAgg._sum.sgstAmount ?? 0)),
    igst: round2(Number(salesAgg._sum.igstAmount ?? 0)),
    taxableAmount: round2(Number(salesAgg._sum.taxableAmount ?? 0)),
    total: round2(Number(salesAgg._sum.totalGstAmount ?? 0)),
  };
  const input = {
    cgst: round2(Number(purchaseAgg._sum.cgstAmount ?? 0)),
    sgst: round2(Number(purchaseAgg._sum.sgstAmount ?? 0)),
    igst: round2(Number(purchaseAgg._sum.igstAmount ?? 0)),
    taxableAmount: round2(Number(purchaseAgg._sum.taxableAmount ?? 0)),
    total: round2(Number(purchaseAgg._sum.totalGstAmount ?? 0)),
  };

  const itcByEligibility: Record<string, number> = { ELIGIBLE: 0, INELIGIBLE: 0, PARTIALLY_ELIGIBLE: 0, PENDING_VERIFICATION: 0 };
  for (const row of purchaseByItc) {
    itcByEligibility[row.itcEligibility] = round2(Number(row._sum.totalGstAmount ?? 0));
  }

  // The set-off calculation (Phase 4) and payment register (Phase 5) are
  // registration-wide concepts, not project/cost-code-scoped — only
  // meaningful once a single registration is selected with no project/cost
  // code drill-down. Otherwise these sections are omitted rather than
  // showing a number that doesn't mean anything at that granularity.
  let setoff: Awaited<ReturnType<typeof loadSetoff>> | null = null;
  let paymentsSummary: Awaited<ReturnType<typeof loadPayments>> | null = null;
  if (filters.registrationId && !filters.projectId && !filters.costCodeId) {
    [setoff, paymentsSummary] = await Promise.all([
      loadSetoff(filters.registrationId, gstMonth, gstYear),
      loadPayments(filters.registrationId, gstMonth, gstYear),
    ]);
  }

  const balancePayableTotal = setoff ? setoff.balancePayable.cgst + setoff.balancePayable.sgst + setoff.balancePayable.igst : null;
  const paidTotal = paymentsSummary ? paymentsSummary.cgstPaid + paymentsSummary.sgstPaid + paymentsSummary.igstPaid : null;
  let paymentStatus: 'FULLY_PAID' | 'PARTIALLY_PAID' | 'UNPAID' | 'NOT_APPLICABLE' = 'NOT_APPLICABLE';
  if (balancePayableTotal !== null && paidTotal !== null) {
    if (balancePayableTotal <= 0) paymentStatus = 'FULLY_PAID';
    else if (paidTotal <= 0) paymentStatus = 'UNPAID';
    else if (paidTotal >= balancePayableTotal) paymentStatus = 'FULLY_PAID';
    else paymentStatus = 'PARTIALLY_PAID';
  }

  return {
    filters: { registrationId: filters.registrationId ?? null, projectId: filters.projectId ?? null, costCodeId: filters.costCodeId ?? null, gstMonth, gstYear },
    output,
    input,
    itcByEligibility,
    totalGstLiability: output.total,
    setoff,
    payments: paymentsSummary,
    paymentStatus,
    returnFilingStatus: setoff ? RETURN_STATUS_LABEL[setoff.status] ?? setoff.status : 'Not Started',
  };
}

async function loadSetoff(registrationId: string, gstMonth: number, gstYear: number) {
  const row = await prisma.gstSetoffCalculation.findFirst({
    where: { registrationId, gstMonth, gstYear, isCurrent: true },
    orderBy: { version: 'desc' },
  });
  if (!row) return null;

  // ITC utilised per head = everything that came in minus what's left —
  // the authoritative per-head working table (setoffMatrix) is produced by
  // the Phase 4 engine once a calculation has actually been run; until
  // then this identity gives a reasonable estimate from the stored totals.
  const utilisedFor = (opening: Prisma.Decimal, current: Prisma.Decimal, reversal: Prisma.Decimal, reclaim: Prisma.Decimal, closing: Prisma.Decimal) =>
    round2(Number(opening) + Number(current) - Number(reversal) + Number(reclaim) - Number(closing));

  return {
    id: row.id,
    version: row.version,
    status: row.status,
    output: { cgst: round2(Number(row.outputCgst)), sgst: round2(Number(row.outputSgst)), igst: round2(Number(row.outputIgst)) },
    itcUtilised: {
      cgst: utilisedFor(row.openingItcCgst, row.currentItcCgst, row.itcReversal, row.itcReclaim, row.closingItcCgst),
      sgst: utilisedFor(row.openingItcSgst, row.currentItcSgst, row.itcReversal, row.itcReclaim, row.closingItcSgst),
      igst: utilisedFor(row.openingItcIgst, row.currentItcIgst, row.itcReversal, row.itcReclaim, row.closingItcIgst),
    },
    balancePayable: {
      cgst: round2(Number(row.balancePayableCgst)),
      sgst: round2(Number(row.balancePayableSgst)),
      igst: round2(Number(row.balancePayableIgst)),
    },
    closingItc: {
      cgst: round2(Number(row.closingItcCgst)),
      sgst: round2(Number(row.closingItcSgst)),
      igst: round2(Number(row.closingItcIgst)),
    },
  };
}

async function loadPayments(registrationId: string, gstReturnMonth: number, gstReturnYear: number) {
  const agg = await prisma.gstPaymentRegister.aggregate({
    where: { registrationId, gstReturnMonth, gstReturnYear },
    _sum: { igstPaid: true, cgstPaid: true, sgstPaid: true, interest: true, lateFees: true, otherAmount: true },
  });
  return {
    igstPaid: round2(Number(agg._sum.igstPaid ?? 0)),
    cgstPaid: round2(Number(agg._sum.cgstPaid ?? 0)),
    sgstPaid: round2(Number(agg._sum.sgstPaid ?? 0)),
    interest: round2(Number(agg._sum.interest ?? 0)),
    lateFees: round2(Number(agg._sum.lateFees ?? 0)),
    otherAmount: round2(Number(agg._sum.otherAmount ?? 0)),
  };
}
