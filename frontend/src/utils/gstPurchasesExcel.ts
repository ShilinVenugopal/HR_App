/// `exceljs` is dynamically imported, same rule as assetsExcel.ts.
import type ExcelJS from 'exceljs';
import { APP_NAME } from '../config/branding';
import { GstPurchaseTransaction } from '../api/modules';

export const GST_PURCHASE_FIELDS = [
  { key: 'project', label: 'Project' },
  { key: 'costCode', label: 'Cost Code' },
  { key: 'purchaseCategory', label: 'Purchase Category' },
  { key: 'supplierName', label: 'Supplier Name' },
  { key: 'supplierGstin', label: 'Supplier GSTIN' },
  { key: 'supplierInvoiceNumber', label: 'Supplier Invoice Number' },
  { key: 'supplierInvoiceDate', label: 'Supplier Invoice Date' },
  { key: 'taxableAmount', label: 'Taxable Amount' },
  { key: 'cgstAmount', label: 'CGST Amount' },
  { key: 'sgstAmount', label: 'SGST Amount' },
  { key: 'igstAmount', label: 'IGST Amount' },
  { key: 'itcEligibility', label: 'ITC Eligibility' },
  { key: 'rcmApplicable', label: 'RCM Applicable' },
  { key: 'remarks', label: 'Remarks' },
] as const;

export type GstPurchaseFieldKey = (typeof GST_PURCHASE_FIELDS)[number]['key'];

export const PURCHASE_CATEGORY_OPTIONS = ['MATERIAL', 'SERVICE', 'SUBCONTRACTOR', 'OTHER'] as const;
export const ITC_ELIGIBILITY_OPTIONS = ['ELIGIBLE', 'INELIGIBLE', 'PARTIALLY_ELIGIBLE', 'PENDING_VERIFICATION'] as const;

const SAMPLE_ROW: Record<GstPurchaseFieldKey, string> = {
  project: 'RIL Jamnagar',
  costCode: '',
  purchaseCategory: 'MATERIAL',
  supplierName: 'ABC Steel Traders',
  supplierGstin: '24AAACB1234F1Z5',
  supplierInvoiceNumber: 'SUP-INV-001',
  supplierInvoiceDate: '2026-06-05',
  taxableAmount: '10000',
  cgstAmount: '0',
  sgstAmount: '0',
  igstAmount: '1800',
  itcEligibility: 'PENDING_VERIFICATION',
  rcmApplicable: 'FALSE',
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

export async function downloadGstPurchaseTemplate() {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('Input GST - Purchases');
  sheet.columns = GST_PURCHASE_FIELDS.map((f) => ({ header: f.label, key: f.key, width: 22 }));
  sheet.getRow(1).font = { bold: true };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  sheet.addRow(SAMPLE_ROW);

  const dropdownFor = (key: GstPurchaseFieldKey, values: readonly string[]) => {
    const colNumber = GST_PURCHASE_FIELDS.findIndex((f) => f.key === key) + 1;
    const formula = `"${values.join(',')}"`;
    for (let row = 2; row <= 501; row += 1) {
      sheet.getCell(row, colNumber).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [formula],
        showErrorMessage: true,
        errorTitle: 'Invalid value',
        error: 'Please choose one of the values from the dropdown for this column.',
      };
    }
  };
  dropdownFor('purchaseCategory', PURCHASE_CATEGORY_OPTIONS);
  dropdownFor('itcEligibility', ITC_ELIGIBILITY_OPTIONS);
  dropdownFor('rcmApplicable', ['TRUE', 'FALSE']);

  await downloadWorkbook(workbook, 'GST_Purchase_Template.xlsx');
}

export interface RawGstPurchaseRow {
  rowNumber: number;
  values: Record<GstPurchaseFieldKey, string>;
}

export async function parseGstPurchaseWorkbook(file: File): Promise<RawGstPurchaseRow[]> {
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
  const columnIndexByKey = new Map<GstPurchaseFieldKey, number>();
  headerRow.eachCell((cell, colNumber) => {
    const text = normalize(String(cell.value ?? ''));
    const match = GST_PURCHASE_FIELDS.find((f) => normalize(f.label) === text);
    if (match) columnIndexByKey.set(match.key, colNumber);
  });

  if (columnIndexByKey.size === 0) {
    throw new Error('The file headers do not match the GST Purchase Template. Please download the template and use it as-is.');
  }

  const rows: RawGstPurchaseRow[] = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    if (row.cellCount === 0 || row.values == null) continue;

    const values = {} as Record<GstPurchaseFieldKey, string>;
    let hasAnyValue = false;
    for (const field of GST_PURCHASE_FIELDS) {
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

export interface ValidatedGstPurchaseRow {
  rowNumber: number;
  projectId: string | null;
  projectLabel: string;
  costCodeId: string | null;
  purchaseCategory: (typeof PURCHASE_CATEGORY_OPTIONS)[number];
  supplierName: string;
  supplierGstin: string | null;
  supplierInvoiceNumber: string | null;
  supplierInvoiceDate: string | null;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  itcEligibility: (typeof ITC_ELIGIBILITY_OPTIONS)[number];
  rcmApplicable: boolean;
  remarks: string | null;
  errors: string[];
  isValid: boolean;
}

export function validateGstPurchaseRows(
  rawRows: RawGstPurchaseRow[],
  lookups: { projects: LookupOption[]; costCodes: CostCodeOption[] }
): ValidatedGstPurchaseRow[] {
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

    let purchaseCategory: (typeof PURCHASE_CATEGORY_OPTIONS)[number] = 'OTHER';
    if (v.purchaseCategory) {
      const match = PURCHASE_CATEGORY_OPTIONS.find((o) => normalize(o) === normalize(v.purchaseCategory));
      if (!match) errors.push(`Purchase Category "${v.purchaseCategory}" is not valid`);
      else purchaseCategory = match;
    }

    const supplierName = v.supplierName.trim();
    if (!supplierName) errors.push('Supplier Name is required');

    let supplierInvoiceDate: string | null = null;
    if (v.supplierInvoiceDate) {
      const parsed = new Date(v.supplierInvoiceDate);
      if (Number.isNaN(parsed.getTime())) errors.push('Supplier Invoice Date is not a valid date');
      else supplierInvoiceDate = parsed.toISOString().slice(0, 10);
    }

    let itcEligibility: (typeof ITC_ELIGIBILITY_OPTIONS)[number] = 'PENDING_VERIFICATION';
    if (v.itcEligibility) {
      const match = ITC_ELIGIBILITY_OPTIONS.find((o) => normalize(o) === normalize(v.itcEligibility));
      if (!match) errors.push(`ITC Eligibility "${v.itcEligibility}" is not valid`);
      else itcEligibility = match;
    }

    const rcmApplicable = normalize(v.rcmApplicable) === 'TRUE';

    const taxableAmount = Number(v.taxableAmount) || 0;
    const cgstAmount = Number(v.cgstAmount) || 0;
    const sgstAmount = Number(v.sgstAmount) || 0;
    const igstAmount = Number(v.igstAmount) || 0;

    return {
      rowNumber: row.rowNumber,
      projectId,
      projectLabel: v.project,
      costCodeId,
      purchaseCategory,
      supplierName,
      supplierGstin: v.supplierGstin.trim() || null,
      supplierInvoiceNumber: v.supplierInvoiceNumber.trim() || null,
      supplierInvoiceDate,
      taxableAmount,
      cgstAmount,
      sgstAmount,
      igstAmount,
      itcEligibility,
      rcmApplicable,
      remarks: v.remarks.trim() || null,
      errors,
      isValid: errors.length === 0,
    };
  });
}

export async function exportGstPurchaseRegister(rows: GstPurchaseTransaction[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = APP_NAME;

  const sheet = workbook.addWorksheet('Input GST - Purchases');
  sheet.columns = [
    { header: 'Supplier', key: 'supplierName', width: 26 },
    { header: 'Supplier GSTIN', key: 'supplierGstin', width: 20 },
    { header: 'Invoice No.', key: 'supplierInvoiceNumber', width: 20 },
    { header: 'Invoice Date', key: 'supplierInvoiceDate', width: 14 },
    { header: 'Project', key: 'project', width: 22 },
    { header: 'Cost Code', key: 'costCode', width: 14 },
    { header: 'Category', key: 'purchaseCategory', width: 16 },
    { header: 'Taxable Amount', key: 'taxableAmount', width: 16 },
    { header: 'CGST', key: 'cgstAmount', width: 14 },
    { header: 'SGST', key: 'sgstAmount', width: 14 },
    { header: 'IGST', key: 'igstAmount', width: 14 },
    { header: 'Total GST', key: 'totalGstAmount', width: 14 },
    { header: 'Invoice Total', key: 'invoiceTotal', width: 16 },
    { header: 'ITC Eligibility', key: 'itcEligibility', width: 18 },
    { header: 'Source', key: 'sourceType', width: 16 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(
    rows.map((r) => ({
      supplierName: r.supplierName ?? '',
      supplierGstin: r.supplierGstin ?? '',
      supplierInvoiceNumber: r.supplierInvoiceNumber ?? '',
      supplierInvoiceDate: r.supplierInvoiceDate ? new Date(r.supplierInvoiceDate).toISOString().slice(0, 10) : '',
      project: r.project?.projectName ?? '',
      costCode: r.costCode?.code ?? '',
      purchaseCategory: r.purchaseCategory,
      taxableAmount: Number(r.taxableAmount),
      cgstAmount: Number(r.cgstAmount),
      sgstAmount: Number(r.sgstAmount),
      igstAmount: Number(r.igstAmount),
      totalGstAmount: Number(r.totalGstAmount),
      invoiceTotal: Number(r.invoiceTotal),
      itcEligibility: r.itcEligibility,
      sourceType: r.sourceType,
    }))
  );

  await downloadWorkbook(workbook, 'GST_Purchase_Register.xlsx');
}

export interface GstPurchaseImportFailureRow {
  rowNumber: number;
  supplierName: string;
  reason: string;
}

export async function downloadGstPurchaseImportReport(failures: GstPurchaseImportFailureRow[]) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Failed Rows');
  sheet.columns = [
    { header: 'Row #', key: 'rowNumber', width: 10 },
    { header: 'Supplier Name', key: 'supplierName', width: 26 },
    { header: 'Reason', key: 'reason', width: 60 },
  ];
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(failures);

  await downloadWorkbook(workbook, 'GST_Purchase_Import_Report.xlsx');
}
