/// `exceljs` is dynamically imported, same rule as every other export util.
import type ExcelJS from 'exceljs';
import { APP_NAME } from '../config/branding';
import { TdsPayable } from '../api/modules';

export const TDS_PAYABLE_FIELDS = [
  { key: 'project', label: 'Project' },
  { key: 'partyType', label: 'Party Type (Vendor/Subcontractor)' },
  { key: 'partyName', label: 'Party Name' },
  { key: 'invoiceNumber', label: 'Invoice Number' },
  { key: 'invoiceDate', label: 'Invoice Date' },
  { key: 'invoiceAmount', label: 'Invoice Amount' },
  { key: 'tdsSection', label: 'TDS Section' },
  { key: 'tdsPercentage', label: 'TDS Percentage' },
  { key: 'tdsDeductedAmount', label: 'TDS Deducted Amount' },
  { key: 'actualNetPaymentAmount', label: 'Actual Net Payment Amount' },
  { key: 'paymentDate', label: 'Payment Date' },
  { key: 'remarks', label: 'Remarks' },
] as const;

export type TdsPayableFieldKey = (typeof TDS_PAYABLE_FIELDS)[number]['key'];

const SAMPLE_ROW: Record<TdsPayableFieldKey, string> = {
  project: 'RIL Jamnagar',
  partyType: 'Vendor',
  partyName: 'ABC Suppliers Pvt Ltd',
  invoiceNumber: 'INV-2026-001',
  invoiceDate: '2026-06-10',
  invoiceAmount: '100000',
  tdsSection: '194C',
  tdsPercentage: '2',
  tdsDeductedAmount: '2000',
  actualNetPaymentAmount: '98000',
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

export async function downloadTdsPayableTemplate() {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('TDS Payable');
  sheet.columns = TDS_PAYABLE_FIELDS.map((f) => ({ header: f.label, key: f.key, width: 24 }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  sheet.addRow(SAMPLE_ROW);

  await downloadWorkbook(workbook, 'TDS_Payable_Template.xlsx');
}

export interface RawTdsPayableRow {
  rowNumber: number;
  values: Record<TdsPayableFieldKey, string>;
}

export async function parseTdsPayableWorkbook(file: File): Promise<RawTdsPayableRow[]> {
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
  const columnIndexByKey = new Map<TdsPayableFieldKey, number>();
  headerRow.eachCell((cell, colNumber) => {
    const text = normalize(String(cell.value ?? ''));
    const match = TDS_PAYABLE_FIELDS.find((f) => normalize(f.label) === text);
    if (match) columnIndexByKey.set(match.key, colNumber);
  });

  if (columnIndexByKey.size === 0) {
    throw new Error('The file headers do not match the TDS Payable Template. Please download the template and use it as-is.');
  }

  const rows: RawTdsPayableRow[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    if (row.cellCount === 0 || row.values == null) continue;

    const values = {} as Record<TdsPayableFieldKey, string>;
    let hasAnyValue = false;
    for (const field of TDS_PAYABLE_FIELDS) {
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

export interface ValidatedTdsPayableRow {
  rowNumber: number;
  projectId: string | null;
  projectLabel: string;
  partyType: 'VENDOR' | 'SUBCONTRACTOR' | null;
  partyName: string;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  invoiceAmount: number;
  tdsSection: string | null;
  tdsPercentage: number | null;
  tdsDeductedAmount: number;
  actualNetPaymentAmount: number;
  paymentDate: string | null;
  remarks: string | null;
  errors: string[];
  isValid: boolean;
}

function parsePartyType(raw: string): 'VENDOR' | 'SUBCONTRACTOR' | null {
  const t = raw.trim().toUpperCase();
  if (t === 'VENDOR') return 'VENDOR';
  if (t === 'SUBCONTRACTOR') return 'SUBCONTRACTOR';
  return null;
}

export function validateTdsPayableRows(rawRows: RawTdsPayableRow[], lookups: { projects: LookupOption[] }): ValidatedTdsPayableRow[] {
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

    const partyType = parsePartyType(v.partyType);
    if (!partyType) errors.push('Party Type must be "Vendor" or "Subcontractor"');

    const partyName = v.partyName.trim();
    if (!partyName) errors.push('Party Name is required');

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
      partyType,
      partyName,
      invoiceNumber: v.invoiceNumber.trim() || null,
      invoiceDate,
      invoiceAmount: Number(v.invoiceAmount) || 0,
      tdsSection: v.tdsSection.trim() || null,
      tdsPercentage: v.tdsPercentage ? Number(v.tdsPercentage) : null,
      tdsDeductedAmount: Number(v.tdsDeductedAmount) || 0,
      actualNetPaymentAmount: Number(v.actualNetPaymentAmount) || 0,
      paymentDate,
      remarks: v.remarks.trim() || null,
      errors,
      isValid: errors.length === 0,
    };
  });
}

export async function exportTdsPayableRegister(rows: TdsPayable[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('TDS Payable');
  sheet.columns = [
    { header: 'Party Type', key: 'partyType', width: 16 },
    { header: 'Party Name', key: 'partyName', width: 26 },
    { header: 'Invoice No.', key: 'invoiceNumber', width: 20 },
    { header: 'Invoice Date', key: 'invoiceDate', width: 14 },
    { header: 'Invoice Amount', key: 'invoiceAmount', width: 16 },
    { header: 'TDS Section', key: 'tdsSection', width: 14 },
    { header: 'TDS %', key: 'tdsPercentage', width: 10 },
    { header: 'TDS Deducted', key: 'tdsDeductedAmount', width: 16 },
    { header: 'Actual Net Payment', key: 'actualNetPaymentAmount', width: 18 },
    { header: 'Payment Date', key: 'paymentDate', width: 14 },
    { header: 'Financial Year', key: 'financialYear', width: 14 },
    { header: 'Source', key: 'sourceType', width: 20 },
    { header: 'Reconciliation Status', key: 'reconciliationStatus', width: 18 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(
    rows.map((r) => ({
      partyType: r.partyType,
      partyName: r.partyName,
      invoiceNumber: r.invoiceNumber ?? '',
      invoiceDate: r.invoiceDate ? new Date(r.invoiceDate).toISOString().slice(0, 10) : '',
      invoiceAmount: Number(r.invoiceAmount),
      tdsSection: r.tdsSection ?? '',
      tdsPercentage: r.tdsPercentage !== null && r.tdsPercentage !== undefined ? Number(r.tdsPercentage) : '',
      tdsDeductedAmount: Number(r.tdsDeductedAmount),
      actualNetPaymentAmount: Number(r.actualNetPaymentAmount),
      paymentDate: r.paymentDate ? new Date(r.paymentDate).toISOString().slice(0, 10) : '',
      financialYear: `FY ${r.financialYear}-${String(r.financialYear + 1).slice(-2)}`,
      sourceType: r.sourceType,
      reconciliationStatus: r.reconciliationStatus,
    }))
  );

  await downloadWorkbook(workbook, 'TDS_Payable_Register.xlsx');
}

export interface TdsPayableImportFailureRow {
  rowNumber: number;
  partyName: string;
  reason: string;
}

export async function downloadTdsPayableImportReport(failures: TdsPayableImportFailureRow[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Failed Rows');
  sheet.columns = [
    { header: 'Row #', key: 'rowNumber', width: 10 },
    { header: 'Party Name', key: 'partyName', width: 26 },
    { header: 'Reason', key: 'reason', width: 60 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(failures);

  await downloadWorkbook(workbook, 'TDS_Payable_Import_Report.xlsx');
}
