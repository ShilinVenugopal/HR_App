/// `exceljs` is dynamically imported, same rule as every other export util.
import { APP_NAME } from '../config/branding';
import { TdsSummaryReport } from '../api/modules';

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

export async function exportTdsSummaryReportExcel(report: TdsSummaryReport) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const monthSheet = workbook.addWorksheet('Month-wise Summary');
  monthSheet.columns = [
    { header: 'Month', key: 'label', width: 18 },
    { header: 'TDS Receivable', key: 'receivableTds', width: 16 },
    { header: 'TDS from Vendors', key: 'vendorTds', width: 16 },
    { header: 'TDS from Subcontractors', key: 'subcontractorTds', width: 20 },
    { header: 'Total', key: 'total', width: 16 },
  ];
  monthSheet.insertRow(1, [report.fyLabel]);
  monthSheet.mergeCells(1, 1, 1, 5);
  monthSheet.getRow(1).font = { bold: true, size: 13 };
  monthSheet.getRow(2).font = { bold: true };
  monthSheet.getRow(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  report.monthWise.forEach((m) => monthSheet.addRow(m));
  const totalsRow = monthSheet.addRow({ label: 'Total', receivableTds: report.totals.totalReceivable, vendorTds: report.totals.totalVendor, subcontractorTds: report.totals.totalSubcontractor, total: report.totals.grandTotal });
  totalsRow.font = { bold: true };

  const partySheet = workbook.addWorksheet('Party-wise Details');
  partySheet.columns = [
    { header: 'Party Name', key: 'partyName', width: 28 },
    { header: 'Party Type', key: 'partyType', width: 16 },
    { header: 'Total TDS', key: 'totalTds', width: 16 },
    { header: 'Record Count', key: 'recordCount', width: 14 },
  ];
  partySheet.getRow(1).font = { bold: true };
  partySheet.addRows(report.partyWise);

  const sectionSheet = workbook.addWorksheet('Section-wise Summary');
  sectionSheet.columns = [
    { header: 'TDS Section', key: 'section', width: 18 },
    { header: 'Total TDS', key: 'totalTds', width: 16 },
    { header: 'Record Count', key: 'recordCount', width: 14 },
  ];
  sectionSheet.getRow(1).font = { bold: true };
  sectionSheet.addRows(report.sectionWise);

  await downloadWorkbook(workbook, `TDS_Summary_Report_${report.fyStartYear}.xlsx`);
}
