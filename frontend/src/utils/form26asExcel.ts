/// `exceljs` is dynamically imported, same rule as every other export util.
import type ExcelJS from 'exceljs';
import { APP_NAME } from '../config/branding';
import { TdsReconciliationRecord } from '../api/modules';

export const FORM_26AS_FIELDS = [
  { key: 'partyName', label: 'Party Name' },
  { key: 'section', label: 'TDS Section' },
  { key: 'amount', label: 'TDS Amount' },
  { key: 'date', label: 'Date' },
] as const;

export type Form26asFieldKey = (typeof FORM_26AS_FIELDS)[number]['key'];

const SAMPLE_ROW: Record<Form26asFieldKey, string> = {
  partyName: 'Reliance Industries Ltd',
  section: '194C',
  amount: '2000',
  date: '2026-06-15',
};

function normalize(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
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

export async function downloadForm26asTemplate() {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('Form 26AS-AIS');
  sheet.columns = FORM_26AS_FIELDS.map((f) => ({ header: f.label, key: f.key, width: 22 }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  sheet.addRow(SAMPLE_ROW);

  await downloadWorkbook(workbook, 'Form26AS_AIS_Reconciliation_Template.xlsx');
}

export interface RawForm26asRow {
  rowNumber: number;
  values: Record<Form26asFieldKey, string>;
}

export async function parseForm26asWorkbook(file: File): Promise<RawForm26asRow[]> {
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
  const columnIndexByKey = new Map<Form26asFieldKey, number>();
  headerRow.eachCell((cell, colNumber) => {
    const text = normalize(String(cell.value ?? ''));
    const match = FORM_26AS_FIELDS.find((f) => normalize(f.label) === text);
    if (match) columnIndexByKey.set(match.key, colNumber);
  });

  if (columnIndexByKey.size === 0) {
    throw new Error('The file headers do not match the Form 26AS/AIS Template. Please download the template and use it as-is.');
  }

  const rows: RawForm26asRow[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    if (row.cellCount === 0 || row.values == null) continue;

    const values = {} as Record<Form26asFieldKey, string>;
    let hasAnyValue = false;
    for (const field of FORM_26AS_FIELDS) {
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

export interface ValidatedForm26asRow {
  rowNumber: number;
  partyName: string;
  section: string | null;
  amount: number;
  date: string | null;
  errors: string[];
  isValid: boolean;
}

export function validateForm26asRows(rawRows: RawForm26asRow[]): ValidatedForm26asRow[] {
  return rawRows.map((row) => {
    const errors: string[] = [];
    const v = row.values;

    const partyName = v.partyName.trim();
    if (!partyName) errors.push('Party Name is required');

    let date: string | null = null;
    if (v.date) {
      const parsed = new Date(v.date);
      if (Number.isNaN(parsed.getTime())) errors.push('Date is not a valid date');
      else date = parsed.toISOString().slice(0, 10);
    }

    return {
      rowNumber: row.rowNumber,
      partyName,
      section: v.section.trim() || null,
      amount: Number(v.amount) || 0,
      date,
      errors,
      isValid: errors.length === 0,
    };
  });
}

export async function exportTdsReconciliationRegister(rows: TdsReconciliationRecord[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('TDS Reconciliation');
  sheet.columns = [
    { header: 'Side', key: 'side', width: 16 },
    { header: 'Books Party', key: 'booksParty', width: 26 },
    { header: 'Books TDS Amount', key: 'booksAmount', width: 16 },
    { header: 'Statement Party', key: 'statementParty', width: 26 },
    { header: 'Statement Section', key: 'statementSection', width: 16 },
    { header: 'Statement Amount', key: 'statementAmount', width: 16 },
    { header: 'Statement Date', key: 'statementDate', width: 14 },
    { header: 'Match Status', key: 'matchStatus', width: 20 },
    { header: 'Verified', key: 'verified', width: 20 },
    { header: 'Remarks', key: 'remarks', width: 30 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(
    rows.map((r) => ({
      side: r.side,
      booksParty: r.receivable?.customerName ?? r.payable?.partyName ?? '',
      booksAmount: Number(r.receivable?.tdsDeductedAmount ?? r.payable?.tdsDeductedAmount ?? 0),
      statementParty: r.statementPartyName ?? '',
      statementSection: r.statementSection ?? '',
      statementAmount: r.statementAmount !== null && r.statementAmount !== undefined ? Number(r.statementAmount) : '',
      statementDate: r.statementDate ? new Date(r.statementDate).toISOString().slice(0, 10) : '',
      matchStatus: r.matchStatus,
      verified: r.verifiedBy?.name ?? '',
      remarks: r.remarks ?? '',
    }))
  );

  await downloadWorkbook(workbook, 'TDS_Reconciliation_Register.xlsx');
}
