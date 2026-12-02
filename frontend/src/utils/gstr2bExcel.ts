/// `exceljs` is dynamically imported here, same rule as assetsExcel.ts /
/// inventoryExcel.ts — keeps the (large) library out of the main bundle.
import type ExcelJS from 'exceljs';
import { APP_NAME } from '../config/branding';

export const GSTR2B_FIELDS = [
  { key: 'supplierGstin', label: 'Supplier GSTIN' },
  { key: 'invoiceNumber', label: 'Invoice Number' },
  { key: 'invoiceDate', label: 'Invoice Date' },
  { key: 'taxableAmount', label: 'Taxable Amount' },
  { key: 'cgstAmount', label: 'CGST Amount' },
  { key: 'sgstAmount', label: 'SGST Amount' },
  { key: 'igstAmount', label: 'IGST Amount' },
] as const;

export type Gstr2bFieldKey = (typeof GSTR2B_FIELDS)[number]['key'];

const SAMPLE_ROW: Record<Gstr2bFieldKey, string> = {
  supplierGstin: '24AAACB1234F1Z5',
  invoiceNumber: 'INV-2026-001',
  invoiceDate: '2026-06-05',
  taxableAmount: '10000',
  cgstAmount: '0',
  sgstAmount: '0',
  igstAmount: '1800',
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

export async function downloadGstr2bTemplate() {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('GSTR-2B');
  sheet.columns = GSTR2B_FIELDS.map((f) => ({ header: f.label, key: f.key, width: 22 }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  sheet.addRow(SAMPLE_ROW);

  await downloadWorkbook(workbook, 'GSTR2B_Reconciliation_Template.xlsx');
}

export interface RawGstr2bRow {
  rowNumber: number;
  values: Record<Gstr2bFieldKey, string>;
}

/// Minimal RFC-4180-ish CSV line splitter — handles quoted fields with
/// embedded commas/quotes, which is all GSTR-2B exports need. exceljs has no
/// browser-safe CSV reader (its csv.read expects a Node Buffer/stream), so
/// CSV is parsed by hand instead of pulling in a second parsing library.
function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

async function parseCsvRows(file: File): Promise<RawGstr2bRow[]> {
  const text = await file.text();
  const lines = text.split(/\r\n|\r|\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) throw new Error('The uploaded file is blank.');

  const headerCells = parseCsvLine(lines[0]).map((h) => normalize(h));
  const columnIndexByKey = new Map<Gstr2bFieldKey, number>();
  headerCells.forEach((text, idx) => {
    const match = GSTR2B_FIELDS.find((f) => normalize(f.label) === text);
    if (match) columnIndexByKey.set(match.key, idx);
  });

  if (columnIndexByKey.size === 0) {
    throw new Error('The file headers do not match the GSTR-2B Template. Please download the template and use it as-is.');
  }

  const rows: RawGstr2bRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = parseCsvLine(lines[i]);
    const values = {} as Record<Gstr2bFieldKey, string>;
    let hasAnyValue = false;
    for (const field of GSTR2B_FIELDS) {
      const idx = columnIndexByKey.get(field.key);
      const text = idx !== undefined ? (cells[idx] ?? '').trim() : '';
      values[field.key] = text;
      if (text) hasAnyValue = true;
    }
    if (hasAnyValue) rows.push({ rowNumber: i + 1, values });
  }

  if (!rows.length) throw new Error('No data rows were found below the header row.');
  return rows;
}

async function parseXlsxRows(file: File): Promise<RawGstr2bRow[]> {
  const ExcelJS = (await import('exceljs')).default;
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new Error('This file could not be read. It may be corrupted or not a valid Excel file.');
  }

  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 1) {
    throw new Error('The uploaded file is blank.');
  }

  const headerRow = sheet.getRow(1);
  const columnIndexByKey = new Map<Gstr2bFieldKey, number>();
  headerRow.eachCell((cell, colNumber) => {
    const text = normalize(String(cell.value ?? ''));
    const match = GSTR2B_FIELDS.find((f) => normalize(f.label) === text);
    if (match) columnIndexByKey.set(match.key, colNumber);
  });

  if (columnIndexByKey.size === 0) {
    throw new Error('The file headers do not match the GSTR-2B Template. Please download the template and use it as-is.');
  }

  const rows: RawGstr2bRow[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    if (row.cellCount === 0 || row.values == null) continue;

    const values = {} as Record<Gstr2bFieldKey, string>;
    let hasAnyValue = false;
    for (const field of GSTR2B_FIELDS) {
      const idx = columnIndexByKey.get(field.key);
      const cell = idx ? row.getCell(idx) : undefined;
      let text = '';
      if (cell?.value != null) {
        if (cell.value instanceof Date) {
          text = cell.value.toISOString().slice(0, 10);
        } else if (typeof cell.value === 'object' && 'text' in (cell.value as never)) {
          text = String((cell.value as never as { text: unknown }).text ?? '');
        } else if (typeof cell.value === 'object' && 'result' in (cell.value as never)) {
          text = String((cell.value as never as { result: unknown }).result ?? '');
        } else {
          text = String(cell.value).trim();
        }
      }
      values[field.key] = text;
      if (text) hasAnyValue = true;
    }

    if (hasAnyValue) rows.push({ rowNumber, values });
  }

  if (!rows.length) {
    throw new Error('No data rows were found below the header row.');
  }

  return rows;
}

export async function parseGstr2bWorkbook(file: File): Promise<RawGstr2bRow[]> {
  return file.name.toLowerCase().endsWith('.csv') ? parseCsvRows(file) : parseXlsxRows(file);
}

export interface ValidatedGstr2bRow {
  rowNumber: number;
  supplierGstin: string;
  invoiceNumber: string;
  invoiceDate: string | null;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  errors: string[];
  isValid: boolean;
}

export function validateGstr2bRows(rawRows: RawGstr2bRow[]): ValidatedGstr2bRow[] {
  return rawRows.map((row) => {
    const errors: string[] = [];
    const v = row.values;

    const supplierGstin = v.supplierGstin.trim();
    if (!supplierGstin) errors.push('Supplier GSTIN is required');

    const invoiceNumber = v.invoiceNumber.trim();
    if (!invoiceNumber) errors.push('Invoice Number is required');

    let invoiceDate: string | null = null;
    if (v.invoiceDate) {
      const parsed = new Date(v.invoiceDate);
      if (Number.isNaN(parsed.getTime())) errors.push('Invoice Date is not a valid date');
      else invoiceDate = parsed.toISOString().slice(0, 10);
    }

    const taxableAmount = Number(v.taxableAmount) || 0;
    const cgstAmount = Number(v.cgstAmount) || 0;
    const sgstAmount = Number(v.sgstAmount) || 0;
    const igstAmount = Number(v.igstAmount) || 0;

    return {
      rowNumber: row.rowNumber,
      supplierGstin,
      invoiceNumber,
      invoiceDate,
      taxableAmount,
      cgstAmount,
      sgstAmount,
      igstAmount,
      errors,
      isValid: errors.length === 0,
    };
  });
}
