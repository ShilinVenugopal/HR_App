import { Request } from 'express';
import { prisma } from '../../config/database';
import { projectScopeWhere } from '../../middleware/project.middleware';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/// Indian financial year: April (month 4) of fyStartYear through March
/// (month 3) of fyStartYear + 1 — same shape as GST's monthsOfFinancialYear.
function monthsOfFinancialYear(fyStartYear: number): { month: number; year: number; label: string }[] {
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const months: { month: number; year: number; label: string }[] = [];
  for (let i = 0; i < 12; i += 1) {
    const monthIndex = (3 + i) % 12; // 0-based: 3 = April
    const month = monthIndex + 1;
    const year = monthIndex < 3 ? fyStartYear + 1 : fyStartYear; // Jan/Feb/Mar fall in the following calendar year
    months.push({ month, year, label: `${MONTH_NAMES[monthIndex]} ${year}` });
  }
  return months;
}

/// A TDS record's "month" for this report is its paymentDate when known,
/// falling back to invoiceDate — mirroring how financialYear itself is
/// computed at creation time (tdsReceivable.service.ts /
/// tdsPayable.service.ts both prefer paymentDate over invoiceDate).
function monthKeyOf(row: { paymentDate: Date | null; invoiceDate: Date | null }): string | null {
  const d = row.paymentDate ?? row.invoiceDate;
  if (!d) return null;
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`;
}

export interface TdsSummaryReportFilters {
  projectId?: string;
}

/// Consolidated TDS Summary & Reports (spec §4): month-wise and FY-wise
/// totals, party-wise details, section-wise summary and reconciliation
/// status breakdown — all derived read-only from TdsReceivable/TdsPayable,
/// no new tables. Assessment Year (fyStartYear + 1) is computed, never
/// stored, same convention as every other TDS financial-year field.
export async function getTdsSummaryReport(req: Request, fyStartYear: number, filters: TdsSummaryReportFilters) {
  const scope = projectScopeWhere(req);

  const [receivables, payables] = await Promise.all([
    prisma.tdsReceivable.findMany({
      where: { ...scope, financialYear: fyStartYear, status: 'ACTIVE', ...(filters.projectId ? { projectId: filters.projectId } : {}) },
    }),
    prisma.tdsPayable.findMany({
      where: { ...scope, financialYear: fyStartYear, status: 'ACTIVE', ...(filters.projectId ? { projectId: filters.projectId } : {}) },
    }),
  ]);

  // ── Month-wise summary ────────────────────────────────────────────────
  const months = monthsOfFinancialYear(fyStartYear);
  const monthWise = months.map((m) => {
    const key = `${m.year}-${m.month}`;
    const receivableTds = round2(receivables.filter((r) => monthKeyOf(r) === key).reduce((s, r) => s + Number(r.tdsDeductedAmount), 0));
    const vendorTds = round2(payables.filter((p) => p.partyType === 'VENDOR' && monthKeyOf(p) === key).reduce((s, p) => s + Number(p.tdsDeductedAmount), 0));
    const subcontractorTds = round2(payables.filter((p) => p.partyType === 'SUBCONTRACTOR' && monthKeyOf(p) === key).reduce((s, p) => s + Number(p.tdsDeductedAmount), 0));
    return { month: m.month, year: m.year, label: m.label, receivableTds, vendorTds, subcontractorTds, total: round2(receivableTds + vendorTds + subcontractorTds) };
  });

  // ── Party-wise details ────────────────────────────────────────────────
  const partyMap = new Map<string, { partyName: string; partyType: 'CUSTOMER' | 'VENDOR' | 'SUBCONTRACTOR'; totalTds: number; recordCount: number }>();
  for (const r of receivables) {
    const key = `CUSTOMER|${r.customerName}`;
    const entry = partyMap.get(key) ?? { partyName: r.customerName, partyType: 'CUSTOMER' as const, totalTds: 0, recordCount: 0 };
    entry.totalTds = round2(entry.totalTds + Number(r.tdsDeductedAmount));
    entry.recordCount += 1;
    partyMap.set(key, entry);
  }
  for (const p of payables) {
    const key = `${p.partyType}|${p.partyName}`;
    const entry = partyMap.get(key) ?? { partyName: p.partyName, partyType: p.partyType as 'VENDOR' | 'SUBCONTRACTOR', totalTds: 0, recordCount: 0 };
    entry.totalTds = round2(entry.totalTds + Number(p.tdsDeductedAmount));
    entry.recordCount += 1;
    partyMap.set(key, entry);
  }
  const partyWise = Array.from(partyMap.values()).sort((a, b) => b.totalTds - a.totalTds);

  // ── Section-wise summary ──────────────────────────────────────────────
  const sectionMap = new Map<string, { section: string; totalTds: number; recordCount: number }>();
  for (const row of [...receivables, ...payables]) {
    const section = row.tdsSection?.trim() || 'Not Specified';
    const entry = sectionMap.get(section) ?? { section, totalTds: 0, recordCount: 0 };
    entry.totalTds = round2(entry.totalTds + Number(row.tdsDeductedAmount));
    entry.recordCount += 1;
    sectionMap.set(section, entry);
  }
  const sectionWise = Array.from(sectionMap.values()).sort((a, b) => b.totalTds - a.totalTds);

  // ── Reconciliation status breakdown ───────────────────────────────────
  const reconciliationCounts = (rows: { reconciliationStatus: string }[]) => {
    const out: Record<string, number> = { NOT_RECONCILED: 0, PARTIALLY_RECONCILED: 0, RECONCILED: 0 };
    for (const r of rows) out[r.reconciliationStatus] = (out[r.reconciliationStatus] ?? 0) + 1;
    return out;
  };

  const totalReceivable = round2(receivables.reduce((s, r) => s + Number(r.tdsDeductedAmount), 0));
  const totalVendor = round2(payables.filter((p) => p.partyType === 'VENDOR').reduce((s, p) => s + Number(p.tdsDeductedAmount), 0));
  const totalSubcontractor = round2(payables.filter((p) => p.partyType === 'SUBCONTRACTOR').reduce((s, p) => s + Number(p.tdsDeductedAmount), 0));

  return {
    fyStartYear,
    fyLabel: `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`,
    assessmentYear: fyStartYear + 1,
    totals: {
      totalReceivable,
      totalVendor,
      totalSubcontractor,
      totalPayable: round2(totalVendor + totalSubcontractor),
      grandTotal: round2(totalReceivable + totalVendor + totalSubcontractor),
    },
    monthWise,
    partyWise,
    sectionWise,
    reconciliation: {
      receivable: reconciliationCounts(receivables),
      payable: reconciliationCounts(payables),
    },
  };
}
