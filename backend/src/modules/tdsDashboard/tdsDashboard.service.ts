import { Prisma } from '@prisma/client';
import { Request } from 'express';
import { prisma } from '../../config/database';
import { projectScopeWhere } from '../../middleware/project.middleware';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/// Same April-March convention as every other TDS/GST module.
function fyStartYearFromDate(date: Date): number {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  return month >= 4 ? year : year - 1;
}

export interface TdsDashboardFilters {
  projectId?: string;
  financialYear?: number;
}

function reconciliationCounts(rows: { reconciliationStatus: string; _count: { _all: number } }[]) {
  const out: Record<string, number> = { NOT_RECONCILED: 0, PARTIALLY_RECONCILED: 0, RECONCILED: 0 };
  for (const r of rows) out[r.reconciliationStatus] = r._count._all;
  return out;
}

/// Consolidated TDS dashboard — Receivable (customer-deducted TDS on our
/// sales) vs Payable (TDS we deduct from Vendors/Subcontractors), plus how
/// much of that payable has actually been deposited with the IT Department
/// (TdsDepositRegister, read-only here — Phase 6 adds the entry screen for
/// it). All figures are scoped to the caller's assigned projects and to one
/// financial year at a time, mirroring the GST Dashboard's shape.
export async function getTdsDashboardSummary(req: Request, filters: TdsDashboardFilters) {
  const financialYear = filters.financialYear ?? fyStartYearFromDate(new Date());
  const scope = projectScopeWhere(req);

  const receivableWhere: Prisma.TdsReceivableWhereInput = {
    ...scope,
    financialYear,
    status: 'ACTIVE',
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
  };
  const payableWhere: Prisma.TdsPayableWhereInput = {
    ...scope,
    financialYear,
    status: 'ACTIVE',
    ...(filters.projectId ? { projectId: filters.projectId } : {}),
  };

  const [receivableAgg, payableByParty, receivableByRecon, payableByRecon, depositAgg] = await Promise.all([
    prisma.tdsReceivable.aggregate({
      where: receivableWhere,
      _sum: { tdsDeductedAmount: true, invoiceAmount: true, paymentReceived: true },
      _count: { _all: true },
    }),
    prisma.tdsPayable.groupBy({
      by: ['partyType'],
      where: payableWhere,
      _sum: { tdsDeductedAmount: true, invoiceAmount: true, actualNetPaymentAmount: true },
      _count: { _all: true },
    }),
    prisma.tdsReceivable.groupBy({ by: ['reconciliationStatus'], where: receivableWhere, _count: { _all: true } }),
    prisma.tdsPayable.groupBy({ by: ['reconciliationStatus'], where: payableWhere, _count: { _all: true } }),
    // The deposit register has no project dimension (deposits are made
    // registration-wide with the IT Department, not per project) — scoped
    // only by financial year, same as GST's payment register at the
    // registration level.
    prisma.tdsDepositRegister.aggregate({ where: { financialYear }, _sum: { amountDeposited: true, interest: true, lateFees: true } }),
  ]);

  const vendorRow = payableByParty.find((r) => r.partyType === 'VENDOR');
  const subcontractorRow = payableByParty.find((r) => r.partyType === 'SUBCONTRACTOR');
  const totalDeductedFromVendors = round2(Number(vendorRow?._sum.tdsDeductedAmount ?? 0));
  const totalDeductedFromSubcontractors = round2(Number(subcontractorRow?._sum.tdsDeductedAmount ?? 0));
  const totalPayableToItDept = round2(totalDeductedFromVendors + totalDeductedFromSubcontractors);
  const totalDeposited = round2(Number(depositAgg._sum.amountDeposited ?? 0));
  const pendingDeposits = round2(totalPayableToItDept - totalDeposited);

  return {
    financialYear,
    receivable: {
      totalTdsDeducted: round2(Number(receivableAgg._sum.tdsDeductedAmount ?? 0)),
      totalInvoiceAmount: round2(Number(receivableAgg._sum.invoiceAmount ?? 0)),
      totalPaymentReceived: round2(Number(receivableAgg._sum.paymentReceived ?? 0)),
      recordCount: receivableAgg._count._all,
      reconciliation: reconciliationCounts(receivableByRecon),
    },
    payable: {
      totalDeductedFromVendors,
      totalDeductedFromSubcontractors,
      totalPayableToItDept,
      vendorRecordCount: vendorRow?._count._all ?? 0,
      subcontractorRecordCount: subcontractorRow?._count._all ?? 0,
      reconciliation: reconciliationCounts(payableByRecon),
    },
    deposits: {
      totalDeposited,
      pendingDeposits,
      interest: round2(Number(depositAgg._sum.interest ?? 0)),
      lateFees: round2(Number(depositAgg._sum.lateFees ?? 0)),
    },
  };
}
