/// `exceljs` is dynamically imported, same rule as assetsExcel.ts.
import type ExcelJS from 'exceljs';
import { APP_NAME } from '../config/branding';
import { GstSalesTransaction } from '../api/modules';

export const GST_SALES_FIELDS = [
  { key: 'project', label: 'Project' },
  { key: 'costCode', label: 'Cost Code' },
  { key: 'invoiceNumber', label: 'Invoice Number' },
  { key: 'invoiceDate', label: 'Invoice Date' },
  { key: 'customerName', label: 'Customer Name' },
  { key: 'customerGstin', label: 'Customer GSTIN' },
  { key: 'placeOfSupply', label: 'Place of Supply' },
  { key: 'taxableAmount', label: 'Taxable Amount' },
  { key: 'cgstAmount', label: 'CGST Amount' },
  { key: 'sgstAmount', label: 'SGST Amount' },
  { key: 'igstAmount', label: 'IGST Amount' },
  { key: 'remarks', label: 'Remarks' },
] as const;

export type GstSalesFieldKey = (typeof GST_SALES_FIELDS)[number]['key'];

const SAMPLE_ROW: Record<GstSalesFieldKey, string> = {
  project: 'RIL Jamnagar',
  costCode: '',
  invoiceNumber: 'INV-2026-001',
  invoiceDate: '2026-06-10',
  customerName: 'Reliance Industries Ltd',
  customerGstin: '24AAACR1234F1Z5',
  placeOfSupply: 'Gujarat',
  taxableAmount: '10000',
  cgstAmount: '0',
  sgstAmount: '0',
  igstAmount: '1800',
  remarks: '',
};

function normalize(value: string): string {
  return value.trim().toUpperCase().replace(/[\s-]+/g, '_');
}

interface LookupOption {
  id: string;
  name: string;
}
interface CostCodeOption {
  id: string;
  code: string;
  name: string;
}

function findByName(list: LookupOption[], name: string): LookupOption | undefined {
  const target = name.trim().toLowerCase();
  return list.find((o) => o.name.trim().toLowerCase() === target);
}

function findCostCode(list: CostCodeOption[], value: string): CostCodeOption | undefined {
  const raw = value.trim();
  const codeOnly = raw.split(/[—-]/)[0].trim().toLowerCase();
  return list.find((c) => c.code.toLowerCase() === codeOnly || c.code.toLowerCase() === raw.toLowerCase());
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

export async function downloadGstSalesTemplate() {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('Output GST - Sales');
  sheet.columns = GST_SALES_FIELDS.map((f) => ({ header: f.label, key: f.key, width: 22 }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  sheet.addRow(SAMPLE_ROW);

  await downloadWorkbook(workbook, 'GST_Sales_Template.xlsx');
}

export interface RawGstSalesRow {
  rowNumber: number;
  values: Record<GstSalesFieldKey, string>;
}

export async function parseGstSalesWorkbook(file: File): Promise<RawGstSalesRow[]> {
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
  const columnIndexByKey = new Map<GstSalesFieldKey, number>();
  headerRow.eachCell((cell, colNumber) => {
    const text = normalize(String(cell.value ?? ''));
    const match = GST_SALES_FIELDS.find((f) => normalize(f.label) === text);
    if (match) columnIndexByKey.set(match.key, colNumber);
  });

  if (columnIndexByKey.size === 0) {
    throw new Error('The file headers do not match the GST Sales Template. Please download the template and use it as-is.');
  }

  const rows: RawGstSalesRow[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    if (row.cellCount === 0 || row.values == null) continue;

    const values = {} as Record<GstSalesFieldKey, string>;
    let hasAnyValue = false;
    for (const field of GST_SALES_FIELDS) {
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

export interface ValidatedGstSalesRow {
  rowNumber: number;
  projectId: string | null;
  projectLabel: string;
  costCodeId: string | null;
  invoiceNumber: string;
  invoiceDate: string | null;
  customerName: string | null;
  customerGstin: string | null;
  placeOfSupply: string | null;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  remarks: string | null;
  errors: string[];
  isValid: boolean;
}

export function validateGstSalesRows(
  rawRows: RawGstSalesRow[],
  lookups: { projects: LookupOption[]; costCodes: CostCodeOption[] }
): ValidatedGstSalesRow[] {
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

    let costCodeId: string | null = null;
    if (v.costCode) {
      const found = findCostCode(lookups.costCodes, v.costCode);
      if (!found) errors.push(`Cost Code "${v.costCode}" was not found`);
      else costCodeId = found.id;
    }

    const invoiceNumber = v.invoiceNumber.trim();
    if (!invoiceNumber) errors.push('Invoice Number is required');

    let invoiceDate: string | null = null;
    if (!v.invoiceDate) errors.push('Invoice Date is required');
    else {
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
      projectId,
      projectLabel: v.project,
      costCodeId,
      invoiceNumber,
      invoiceDate,
      customerName: v.customerName.trim() || null,
      customerGstin: v.customerGstin.trim() || null,
      placeOfSupply: v.placeOfSupply.trim() || null,
      taxableAmount,
      cgstAmount,
      sgstAmount,
      igstAmount,
      remarks: v.remarks.trim() || null,
      errors,
      isValid: errors.length === 0,
    };
  });
}

export async function exportGstSalesRegister(rows: GstSalesTransaction[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('Output GST - Sales');
  sheet.columns = [
    { header: 'Invoice No.', key: 'invoiceNumber', width: 20 },
    { header: 'Invoice Date', key: 'invoiceDate', width: 14 },
    { header: 'Customer', key: 'customerName', width: 26 },
    { header: 'Customer GSTIN', key: 'customerGstin', width: 20 },
    { header: 'Place of Supply', key: 'placeOfSupply', width: 18 },
    { header: 'Project', key: 'project', width: 22 },
    { header: 'Cost Code', key: 'costCode', width: 14 },
    { header: 'Taxable Amount', key: 'taxableAmount', width: 16 },
    { header: 'CGST', key: 'cgstAmount', width: 14 },
    { header: 'SGST', key: 'sgstAmount', width: 14 },
    { header: 'IGST', key: 'igstAmount', width: 14 },
    { header: 'Total GST', key: 'totalGstAmount', width: 14 },
    { header: 'Invoice Total', key: 'invoiceTotal', width: 16 },
    { header: 'Source', key: 'sourceType', width: 16 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(
    rows.map((r) => ({
      invoiceNumber: r.invoiceNumber ?? '',
      invoiceDate: r.invoiceDate ? new Date(r.invoiceDate).toISOString().slice(0, 10) : '',
      customerName: r.customerName ?? '',
      customerGstin: r.customerGstin ?? '',
      placeOfSupply: r.placeOfSupply ?? '',
      project: r.project?.projectName ?? '',
      costCode: r.costCode?.code ?? '',
      taxableAmount: Number(r.taxableAmount),
      cgstAmount: Number(r.cgstAmount),
      sgstAmount: Number(r.sgstAmount),
      igstAmount: Number(r.igstAmount),
      totalGstAmount: Number(r.totalGstAmount),
      invoiceTotal: Number(r.invoiceTotal),
      sourceType: r.sourceType,
    }))
  );

  await downloadWorkbook(workbook, 'GST_Sales_Register.xlsx');
}

export interface GstSalesImportFailureRow {
  rowNumber: number;
  invoiceNumber: string;
  reason: string;
}

export async function downloadGstSalesImportReport(failures: GstSalesImportFailureRow[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Failed Rows');
  sheet.columns = [
    { header: 'Row #', key: 'rowNumber', width: 10 },
    { header: 'Invoice Number', key: 'invoiceNumber', width: 24 },
    { header: 'Reason', key: 'reason', width: 60 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(failures);

  await downloadWorkbook(workbook, 'GST_Sales_Import_Report.xlsx');
}
