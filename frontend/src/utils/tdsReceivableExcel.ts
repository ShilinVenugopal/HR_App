/// `exceljs` is dynamically imported, same rule as every other export util.
import type ExcelJS from 'exceljs';
import { APP_NAME } from '../config/branding';
import { TdsReceivable } from '../api/modules';

export const TDS_RECEIVABLE_FIELDS = [
  { key: 'project', label: 'Project' },
  { key: 'customerName', label: 'Customer Name' },
  { key: 'invoiceNumber', label: 'Invoice Number' },
  { key: 'invoiceDate', label: 'Invoice Date' },
  { key: 'invoiceAmount', label: 'Invoice Amount' },
  { key: 'paymentReceived', label: 'Payment Received' },
  { key: 'tdsSection', label: 'TDS Section' },
  { key: 'tdsPercentage', label: 'TDS Percentage' },
  { key: 'tdsDeductedAmount', label: 'TDS Deducted Amount' },
  { key: 'paymentDate', label: 'Payment Date' },
  { key: 'remarks', label: 'Remarks' },
] as const;

export type TdsReceivableFieldKey = (typeof TDS_RECEIVABLE_FIELDS)[number]['key'];

const SAMPLE_ROW: Record<TdsReceivableFieldKey, string> = {
  project: 'RIL Jamnagar',
  customerName: 'Reliance Industries Ltd',
  invoiceNumber: 'INV-2026-001',
  invoiceDate: '2026-06-10',
  invoiceAmount: '100000',
  paymentReceived: '98000',
  tdsSection: '194C',
  tdsPercentage: '2',
  tdsDeductedAmount: '2000',
  paymentDate: '2026-06-15',
  remarks: '',
};

function normalize(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

interface LookupOption {
  id: string;
  name: string;
}

function findByName(list: LookupOption[], name: string): LookupOption | undefined {
  const target = name.trim().toLowerCase();
  return list.find((o) => o.name.trim().toLowerCase() === target);
}

async function downloadWorkbook(workbook: ExcelJS.Workbook, filename: string) {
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

export async function downloadTdsReceivableTemplate() {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('TDS Receivable');
  sheet.columns = TDS_RECEIVABLE_FIELDS.map((f) => ({ header: f.label, key: f.key, width: 22 }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  sheet.addRow(SAMPLE_ROW);

  await downloadWorkbook(workbook, 'TDS_Receivable_Template.xlsx');
}

export interface RawTdsReceivableRow {
  rowNumber: number;
  values: Record<TdsReceivableFieldKey, string>;
}

export async function parseTdsReceivableWorkbook(file: File): Promise<RawTdsReceivableRow[]> {
  const ExcelJS = (await import('exceljs')).default;
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new Error('This file could not be read. It may be corrupted or not a valid Excel file.');
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 1) throw new Error('The uploaded file is blank.');

  const headerRow = sheet.getRow(1);
  const columnIndexByKey = new Map<TdsReceivableFieldKey, number>();
  headerRow.eachCell((cell, colNumber) => {
    const text = normalize(String(cell.value ?? ''));
    const match = TDS_RECEIVABLE_FIELDS.find((f) => normalize(f.label) === text);
    if (match) columnIndexByKey.set(match.key, colNumber);
  });

  if (columnIndexByKey.size === 0) {
    throw new Error('The file headers do not match the TDS Receivable Template. Please download the template and use it as-is.');
  }

  const rows: RawTdsReceivableRow[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    if (row.cellCount === 0 || row.values == null) continue;

    const values = {} as Record<TdsReceivableFieldKey, string>;
    let hasAnyValue = false;
    for (const field of TDS_RECEIVABLE_FIELDS) {
      const idx = columnIndexByKey.get(field.key);
      const cell = idx ? row.getCell(idx) : undefined;
      let text = '';
      if (cell?.value != null) {
        if (cell.value instanceof Date) text = cell.value.toISOString().slice(0, 10);
        else if (typeof cell.value === 'object' && 'text' in (cell.value as never)) text = String((cell.value as never as { text: unknown }).text ?? '');
        else if (typeof cell.value === 'object' && 'result' in (cell.value as never)) text = String((cell.value as never as { result: unknown }).result ?? '');
        else text = String(cell.value).trim();
      }
      values[field.key] = text;
      if (text) hasAnyValue = true;
    }
    if (hasAnyValue) rows.push({ rowNumber, values });
  }

  if (!rows.length) throw new Error('No data rows were found below the header row.');
  return rows;
}

export interface ValidatedTdsReceivableRow {
  rowNumber: number;
  projectId: string | null;
  projectLabel: string;
  customerName: string;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  invoiceAmount: number;
  paymentReceived: number;
  tdsSection: string | null;
  tdsPercentage: number | null;
  tdsDeductedAmount: number;
  paymentDate: string | null;
  remarks: string | null;
  errors: string[];
  isValid: boolean;
}

export function validateTdsReceivableRows(rawRows: RawTdsReceivableRow[], lookups: { projects: LookupOption[] }): ValidatedTdsReceivableRow[] {
  return rawRows.map((row) => {
    const errors: string[] = [];
    const v = row.values;

    let projectId: string | null = null;
    if (!v.project.trim()) errors.push('Project is required');
    else {
      const found = findByName(lookups.projects, v.project);
      if (!found) errors.push(`Project "${v.project}" was not found or is not one of your assigned projects`);
      else projectId = found.id;
    }

    const customerName = v.customerName.trim();
    if (!customerName) errors.push('Customer Name is required');

    let invoiceDate: string | null = null;
    if (v.invoiceDate) {
      const parsed = new Date(v.invoiceDate);
      if (Number.isNaN(parsed.getTime())) errors.push('Invoice Date is not a valid date');
      else invoiceDate = parsed.toISOString().slice(0, 10);
    }

    let paymentDate: string | null = null;
    if (v.paymentDate) {
      const parsed = new Date(v.paymentDate);
      if (Number.isNaN(parsed.getTime())) errors.push('Payment Date is not a valid date');
      else paymentDate = parsed.toISOString().slice(0, 10);
    }

    return {
      rowNumber: row.rowNumber,
      projectId,
      projectLabel: v.project,
      customerName,
      invoiceNumber: v.invoiceNumber.trim() || null,
      invoiceDate,
      invoiceAmount: Number(v.invoiceAmount) || 0,
      paymentReceived: Number(v.paymentReceived) || 0,
      tdsSection: v.tdsSection.trim() || null,
      tdsPercentage: v.tdsPercentage ? Number(v.tdsPercentage) : null,
      tdsDeductedAmount: Number(v.tdsDeductedAmount) || 0,
      paymentDate,
      remarks: v.remarks.trim() || null,
      errors,
      isValid: errors.length === 0,
    };
  });
}

export async function exportTdsReceivableRegister(rows: TdsReceivable[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('TDS Receivable');
  sheet.columns = [
    { header: 'Customer', key: 'customerName', width: 26 },
    { header: 'Invoice No.', key: 'invoiceNumber', width: 20 },
    { header: 'Invoice Date', key: 'invoiceDate', width: 14 },
    { header: 'Invoice Amount', key: 'invoiceAmount', width: 16 },
    { header: 'Payment Received', key: 'paymentReceived', width: 16 },
    { header: 'TDS Section', key: 'tdsSection', width: 14 },
    { header: 'TDS %', key: 'tdsPercentage', width: 10 },
    { header: 'TDS Deducted', key: 'tdsDeductedAmount', width: 16 },
    { header: 'Payment Date', key: 'paymentDate', width: 14 },
    { header: 'Financial Year', key: 'financialYear', width: 14 },
    { header: 'Source', key: 'sourceType', width: 20 },
    { header: 'Reconciliation Status', key: 'reconciliationStatus', width: 18 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(
    rows.map((r) => ({
      customerName: r.customerName,
      invoiceNumber: r.invoiceNumber ?? '',
      invoiceDate: r.invoiceDate ? new Date(r.invoiceDate).toISOString().slice(0, 10) : '',
      invoiceAmount: Number(r.invoiceAmount),
      paymentReceived: Number(r.paymentReceived),
      tdsSection: r.tdsSection ?? '',
      tdsPercentage: r.tdsPercentage !== null && r.tdsPercentage !== undefined ? Number(r.tdsPercentage) : '',
      tdsDeductedAmount: Number(r.tdsDeductedAmount),
      paymentDate: r.paymentDate ? new Date(r.paymentDate).toISOString().slice(0, 10) : '',
      financialYear: `FY ${r.financialYear}-${String(r.financialYear + 1).slice(-2)}`,
      sourceType: r.sourceType,
      reconciliationStatus: r.reconciliationStatus,
    }))
  );

  await downloadWorkbook(workbook, 'TDS_Receivable_Register.xlsx');
}

export interface TdsReceivableImportFailureRow {
  rowNumber: number;
  customerName: string;
  reason: string;
}

export async function downloadTdsReceivableImportReport(failures: TdsReceivableImportFailureRow[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Failed Rows');
  sheet.columns = [
    { header: 'Row #', key: 'rowNumber', width: 10 },
    { header: 'Customer Name', key: 'customerName', width: 26 },
    { header: 'Reason', key: 'reason', width: 60 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(failures);

  await downloadWorkbook(workbook, 'TDS_Receivable_Import_Report.xlsx');
}
