import { Request } from 'express';
import { getGstDashboardSummary } from '../gstDashboard/gstDashboard.service';

/// Indian financial year: April (month 4) of fyStartYear through March
/// (month 3) of fyStartYear + 1.
function monthsOfFinancialYear(fyStartYear: number): { gstMonth: number; gstYear: number }[] {
  const months: { gstMonth: number; gstYear: number }[] = [];
  for (let i = 0; i < 12; i += 1) {
    const monthIndex = (3 + i) % 12; // 0-based: 3 = April
    const gstMonth = monthIndex + 1;
    const gstYear = monthIndex < 3 ? fyStartYear + 1 : fyStartYear; // Jan/Feb/Mar fall in the following calendar year
    months.push({ gstMonth, gstYear });
  }
  return months;
}

/// One row per month of the financial year, reusing the same aggregation
/// the live GST Dashboard (Phase 3) uses for a single month — registration-
/// wide only (no project/cost-code drill-down), since set-off and payment
/// figures are registration-wide concepts.
export async function getMonthlyGstSummaryReport(req: Request, registrationId: string, fyStartYear: number) {
  const months = monthsOfFinancialYear(fyStartYear);
  const rows = await Promise.all(months.map((m) => getGstDashboardSummary(req, { registrationId, gstMonth: m.gstMonth, gstYear: m.gstYear })));

  const totals = rows.reduce(
    (acc, r) => ({
      outputCgst: acc.outputCgst + r.output.cgst,
      outputSgst: acc.outputSgst + r.output.sgst,
      outputIgst: acc.outputIgst + r.output.igst,
      inputCgst: acc.inputCgst + r.input.cgst,
      inputSgst: acc.inputSgst + r.input.sgst,
      inputIgst: acc.inputIgst + r.input.igst,
      totalGstLiability: acc.totalGstLiability + r.totalGstLiability,
      balancePayable: acc.balancePayable + (r.setoff ? r.setoff.balancePayable.cgst + r.setoff.balancePayable.sgst + r.setoff.balancePayable.igst : 0),
      paid: acc.paid + (r.payments ? r.payments.cgstPaid + r.payments.sgstPaid + r.payments.igstPaid : 0),
    }),
    { outputCgst: 0, outputSgst: 0, outputIgst: 0, inputCgst: 0, inputSgst: 0, inputIgst: 0, totalGstLiability: 0, balancePayable: 0, paid: 0 }
  );

  return {
    fyStartYear,
    fyLabel: `FY ${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`,
    months: rows,
    totals,
  };
}
