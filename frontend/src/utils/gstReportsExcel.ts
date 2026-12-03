/// `exceljs` is dynamically imported, same rule as every other export util.
import { APP_NAME } from '../config/branding';
import { GstMonthlySummaryReport } from '../api/modules';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

async function downloadWorkbook(workbook: import('exceljs').Workbook, filename: string) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportGstMonthlySummaryExcel(report: GstMonthlySummaryReport, registrationLabel: string) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('Monthly GST Summary');
  sheet.columns = [
    { header: 'Month', key: 'month', width: 16 },
    { header: 'Output CGST', key: 'outputCgst', width: 14 },
    { header: 'Output SGST', key: 'outputSgst', width: 14 },
    { header: 'Output IGST', key: 'outputIgst', width: 14 },
    { header: 'Input CGST (Eligible)', key: 'inputCgst', width: 16 },
    { header: 'Input SGST (Eligible)', key: 'inputSgst', width: 16 },
    { header: 'Input IGST (Eligible)', key: 'inputIgst', width: 16 },
    { header: 'Total GST Liability', key: 'totalGstLiability', width: 16 },
    { header: 'Balance Payable in Cash', key: 'balancePayable', width: 18 },
    { header: 'Paid', key: 'paid', width: 14 },
    { header: 'Payment Status', key: 'paymentStatus', width: 16 },
    { header: 'Return Filing Status', key: 'returnFilingStatus', width: 20 },
  ];

  sheet.insertRow(1, [`${registrationLabel} — ${report.fyLabel}`]);
  sheet.mergeCells(1, 1, 1, 12);
  sheet.getRow(1).font = { bold: true, size: 13 };
  sheet.getRow(2).font = { bold: true };
  sheet.getRow(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };

  report.months.forEach((m) => {
    const balancePayable = m.setoff ? m.setoff.balancePayable.cgst + m.setoff.balancePayable.sgst + m.setoff.balancePayable.igst : 0;
    const paid = m.payments ? m.payments.cgstPaid + m.payments.sgstPaid + m.payments.igstPaid : 0;
    sheet.addRow({
      month: `${MONTH_NAMES[m.filters.gstMonth - 1]} ${m.filters.gstYear}`,
      outputCgst: m.output.cgst,
      outputSgst: m.output.sgst,
      outputIgst: m.output.igst,
      inputCgst: m.input.cgst,
      inputSgst: m.input.sgst,
      inputIgst: m.input.igst,
      totalGstLiability: m.totalGstLiability,
      balancePayable,
      paid,
      paymentStatus: m.paymentStatus,
      returnFilingStatus: m.returnFilingStatus,
    });
  });

  const totalsRow = sheet.addRow({
    month: 'Total',
    outputCgst: report.totals.outputCgst,
    outputSgst: report.totals.outputSgst,
    outputIgst: report.totals.outputIgst,
    inputCgst: report.totals.inputCgst,
    inputSgst: report.totals.inputSgst,
    inputIgst: report.totals.inputIgst,
    totalGstLiability: report.totals.totalGstLiability,
    balancePayable: report.totals.balancePayable,
    paid: report.totals.paid,
  });
  totalsRow.font = { bold: true };

  await downloadWorkbook(workbook, `GST_Monthly_Summary_${report.fyStartYear}.xlsx`);
}
