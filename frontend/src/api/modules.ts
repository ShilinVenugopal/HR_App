import { createResourceApi } from './resource';
import { apiClient } from './client';

export interface Project {
  id: string;
  projectName: string;
  clientName: string;
  location?: string | null;
  projectNumber?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}
export const projectsApi = createResourceApi<Project>('/projects');

export interface MasterItem {
  id: string;
  code?: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
}
export const departmentsApi = createResourceApi<MasterItem>('/departments');
export const designationsApi = createResourceApi<MasterItem>('/designations');

export interface CostCode {
  id: string;
  code: string;
  name: string;
  itemsToConsider?: string | null;
  remarks?: string | null;
  responsiblePerson?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt?: string;
  updatedAt?: string;
}
export const costCodesApi = createResourceApi<CostCode>('/cost-codes');

export interface AppUser {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: string;
  status: 'ACTIVE' | 'DISABLED';
  lastLoginAt?: string | null;
  createdAt: string;
  projects: { id: string; projectName: string }[];
  permissions?: Record<string, any>;
}
export const usersApi = {
  ...createResourceApi<AppUser>('/users'),
  disable: (id: string) => apiClient.patch(`/users/${id}/disable`).then((r) => r.data),
  enable: (id: string) => apiClient.patch(`/users/${id}/enable`).then((r) => r.data),
  resetPassword: (id: string, newPassword: string) =>
    apiClient.post(`/users/${id}/reset-password`, { newPassword }).then((r) => r.data),
};

export interface Candidate {
  id: string;
  candidateName: string;
  contactNumber: string;
  dateOfBirth?: string | null;
  qualification?: string | null;
  experience?: string | null;
  designationId?: string | null;
  designation?: { id: string; name: string } | null;
  email?: string | null;
  projectId?: string | null;
  project?: { id: string; projectName: string } | null;
  resumeUrl?: string | null;
  foraysInterviewStatus: string;
  clientInterviewStatus: string;
  remarks?: string | null;
  status: string;
  costCode?: string | null;
  createdAt: string;
  employee?: { id: string } | null;
}
export const recruitmentApi = createResourceApi<Candidate>('/recruitment');

export interface BulkCandidateRowInput {
  rowNumber: number;
  candidateName: string;
  contactNumber: string;
  dateOfBirth?: string | null;
  qualification?: string | null;
  experience?: string | null;
  designationId?: string | null;
  email?: string | null;
  projectId?: string | null;
  resumeUrl?: string | null;
  foraysInterviewStatus: string;
  clientInterviewStatus: string;
  status: string;
  remarks?: string | null;
  costCode?: string | null;
}
export interface DuplicateMatch {
  id: string;
  contactNumber: string;
  candidateName: string;
}
export interface BulkImportFailure {
  rowNumber: number;
  candidateName: string;
  contactNumber: string;
  reason: string;
}
export interface BulkImportResult {
  total: number;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  failures: BulkImportFailure[];
}
export const recruitmentBulkApi = {
  checkDuplicates: (contactNumbers: string[]) =>
    apiClient.post('/recruitment/bulk/check-duplicates', { contactNumbers }).then((r) => r.data.data as DuplicateMatch[]),
  import: (rows: BulkCandidateRowInput[], duplicateStrategy: 'skip' | 'update') =>
    apiClient.post('/recruitment/bulk/import', { rows, duplicateStrategy }).then((r) => r.data.data as BulkImportResult),
};

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  fatherName?: string | null;
  contactNumber: string;
  email?: string | null;
  dateOfBirth?: string | null;
  departmentId?: string | null;
  department?: { id: string; name: string } | null;
  designationId?: string | null;
  designation?: { id: string; name: string } | null;
  projectId: string;
  project?: { id: string; projectName: string } | null;
  joiningDate?: string | null;
  reportingManagerId?: string | null;
  reportingManager?: { id: string; name: string; employeeCode: string } | null;
  panNumber?: string | null;
  aadhaarNumber?: string | null;
  passportNumber?: string | null;
  pfNumber?: string | null;
  uanNumber?: string | null;
  esicNumber?: string | null;
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  bankName?: string | null;
  bankAccountName?: string | null;
  address?: string | null;
  status: string;
  costCode?: string | null;
  createdAt: string;
}

export interface EmployeeDuplicateMatch {
  id: string;
  employeeCode: string;
  aadhaarNumber: string | null;
  name: string;
}

export interface EmployeeBulkImportFailure {
  rowNumber: number;
  employeeCode: string;
  name: string;
  reason: string;
}

export interface EmployeeBulkImportResult {
  total: number;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  failures: EmployeeBulkImportFailure[];
}

export const employeesApi = {
  ...createResourceApi<Employee>('/employees'),
  convertCandidate: (candidateId: string) =>
    apiClient.post(`/employees/from-candidate/${candidateId}`).then((r) => r.data),
  checkDuplicates: (employeeCodes: string[], aadhaarNumbers: string[]) =>
    apiClient.post('/employees/bulk/check-duplicates', { employeeCodes, aadhaarNumbers }).then((r) => r.data.data as EmployeeDuplicateMatch[]),
  bulkImport: (rows: unknown[], duplicateStrategy: 'skip' | 'update') =>
    apiClient.post('/employees/bulk/import', { rows, duplicateStrategy }).then((r) => r.data.data as EmployeeBulkImportResult),
};

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employee?: { id: string; name: string; employeeCode: string };
  projectId: string;
  project?: { id: string; projectName: string };
  /// Nullable only for attendance rows marked before Unit existed —
  /// mandatory on every new Mark Attendance save (enforced both here and
  /// on the backend).
  unitId?: string | null;
  unit?: { id: string; name: string } | null;
  date: string;
  shift: string;
  inTime?: string | null;
  outTime?: string | null;
  status: string;
  overtimeHours: number;
  approvalStatus: string;
  isLocked: boolean;
  remarks?: string | null;
}
export const attendanceApi = {
  ...createResourceApi<AttendanceRecord>('/attendance'),
  approve: (id: string) => apiClient.patch(`/attendance/${id}/approve`).then((r) => r.data),
  reject: (id: string) => apiClient.patch(`/attendance/${id}/reject`).then((r) => r.data),
  lock: (id: string) => apiClient.patch(`/attendance/${id}/lock`).then((r) => r.data),
  unlock: (id: string) => apiClient.patch(`/attendance/${id}/unlock`).then((r) => r.data),
};

// ─────────────────────────────────────────────────────────────────────────
// ATTENDANCE — Project Units (Mark Attendance's mandatory Unit field)
// ─────────────────────────────────────────────────────────────────────────

export interface ProjectUnit {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string };
  name: string;
  description?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt?: string;
  updatedAt?: string;
}
export const projectUnitsApi = {
  ...createResourceApi<ProjectUnit>('/project-units'),
  listByProject: (projectId: string, status?: string) =>
    apiClient.get('/project-units', { params: { projectId, status } }).then((r) => r.data.data as ProjectUnit[]),
};

// ─────────────────────────────────────────────────────────────────────────
// ATTENDANCE — Project-wise Manpower Summary
// ─────────────────────────────────────────────────────────────────────────

export interface ManpowerSummaryUnit {
  unitId: string | null;
  unitName: string;
  manpower: number;
  attendanceDays: number;
}
export interface ManpowerSummary {
  projectId: string;
  month: number;
  year: number;
  totalUniqueManpower: number;
  totalUnits: number;
  totalAttendanceDays: number;
  units: ManpowerSummaryUnit[];
}
export interface ManpowerSummaryEmployee {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  unitId: string | null;
  unitName: string;
  attendanceDays: number;
}
export const manpowerSummaryApi = {
  get: (projectId: string, month: number, year: number) =>
    apiClient.get('/attendance/manpower-summary', { params: { projectId, month, year } }).then((r) => r.data.data as ManpowerSummary),
  employees: (projectId: string, month: number, year: number, unitId?: string) =>
    apiClient
      .get('/attendance/manpower-summary/employees', { params: { projectId, month, year, unitId } })
      .then((r) => r.data.data as ManpowerSummaryEmployee[]),
};

export interface WageRecord {
  id: string;
  employeeId: string;
  employee?: { id: string; name: string; employeeCode: string };
  projectId: string;
  project?: { id: string; projectName: string };
  month: number;
  year: number;
  presentDays: number;
  overtimeHours: number;
  basicWage: number;
  allowances: number;
  overtimeAmount: number;
  grossWage: number;
  pfDeduction: number;
  esicDeduction: number;
  advanceRecovery: number;
  otherDeductions: number;
  netWage: number;
  status: string;
  bankAccountId?: string | null;
  bankAccount?: { id: string; bankName: string; accountType: string; accountNumber: string } | null;
}
export const wagesApi = {
  ...createResourceApi<WageRecord>('/wages'),
  approve: (id: string) => apiClient.patch(`/wages/${id}/approve`).then((r) => r.data),
  markPaid: (id: string, bankAccountId?: string) => apiClient.patch(`/wages/${id}/mark-paid`, { bankAccountId }).then((r) => r.data),
};

// ─────────────────────────────────────────────────────────────────────────
// MANUAL WAGES / STATUTORIES — a separate, independent section of the
// Wages page; never touches WageRecord or its approve/mark-paid workflow.
// ─────────────────────────────────────────────────────────────────────────

export interface ManualWageEntry {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null };
  month: number;
  year: number;
  costCode: string;
  basicSalary: number;
  netSalary: number;
  grossSalary: number;
  pt: number;
  pfEmployee: number;
  pfEmployer: number;
  esicEmployee: number;
  esicEmployer: number;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ManualWageEntryInput {
  projectId: string;
  month: number;
  year: number;
  costCode: string;
  basicSalary: number;
  netSalary: number;
  grossSalary: number;
  pt?: number;
  pfEmployee?: number;
  pfEmployer?: number;
  esicEmployee?: number;
  esicEmployer?: number;
}

export type ManualWageEntryUpdateInput = Partial<Omit<ManualWageEntryInput, 'projectId' | 'month' | 'year' | 'costCode'>>;

export interface ManualWageEntryFilters {
  projectId?: string;
  month?: number;
  year?: number;
  costCode?: string;
  page?: number;
  pageSize?: number;
}

export interface ManualWageEntryTotals {
  totalRecords: number;
  totalBasicSalary: number;
  totalNetSalary: number;
  totalGrossSalary: number;
  totalPt: number;
  totalPfEmployee: number;
  totalPfEmployer: number;
  totalEsicEmployee: number;
  totalEsicEmployer: number;
}

export const manualWagesApi = {
  list: (params?: ManualWageEntryFilters) =>
    apiClient
      .get('/manual-wages', { params })
      .then((r) => r.data as { data: ManualWageEntry[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  totals: (params?: ManualWageEntryFilters) => apiClient.get('/manual-wages/totals', { params }).then((r) => r.data.data as ManualWageEntryTotals),
  create: (payload: ManualWageEntryInput) => apiClient.post('/manual-wages', payload).then((r) => r.data.data as ManualWageEntry),
  update: (id: string, payload: ManualWageEntryUpdateInput) => apiClient.put(`/manual-wages/${id}`, payload).then((r) => r.data.data as ManualWageEntry),
  remove: (id: string) => apiClient.delete(`/manual-wages/${id}`).then(() => undefined),
};

// ── Project-wise Wages (template-driven) ──────────────────────────────

export type WageColumnType = 'text' | 'number' | 'date';

export type WageFormulaSpec =
  | { op: 'PRORATE'; base: string; workingDays: string; daysPaid: string }
  | { op: 'MULTIPLY'; a: string; b: string }
  | { op: 'PERCENT'; field: string; percent: number }
  | { op: 'SUM'; fields: string[] }
  | { op: 'CAP_SUM'; fields: string[]; max: number }
  | { op: 'SLAB2'; field: string; threshold: number; amountAbove: number }
  | { op: 'SUBTRACT'; from: string; fields: string[] };

export interface WageColumnDef {
  key: string;
  label: string;
  section: string;
  type: WageColumnType;
  formula?: WageFormulaSpec;
  required?: boolean;
  isEmployeeId?: boolean;
  isEmployeeName?: boolean;
  isGrossTotal?: boolean;
  isDeductionsTotal?: boolean;
  isNetTotal?: boolean;
  validator?: 'UAN12';
  isTextFormat?: boolean;
  width?: number;
}

export interface WageTemplateSummary {
  code: string;
  name: string;
  projectId: string;
  projectName: string;
}

export interface WageTemplateDetail extends WageTemplateSummary {
  columns: WageColumnDef[];
}

export interface WageEntry {
  id: string;
  templateId: string;
  projectId: string;
  uploadId: string | null;
  month: number;
  year: number;
  employeeCode: string;
  employeeName: string;
  data: Record<string, string | number | null>;
  grossSalary: number;
  totalDeductions: number;
  netSalary: number;
  createdAt: string;
  updatedAt: string;
}

export interface WageImportRowInput {
  rowNumber: number;
  values: Record<string, string | number | null>;
}

export interface WageImportError {
  row: number;
  message: string;
}

export interface WageImportResult {
  upload: { id: string; status: string; totalRows: number; importedRows: number; failedRows: number };
  imported: number;
  failed: number;
  total: number;
  errors: WageImportError[];
}

export interface WageMonthlySummary {
  totalEmployees: number;
  grossSalary: number;
  totalDeductions: number;
  netSalary: number;
}

export const projectWagesApi = {
  listTemplates: () => apiClient.get('/project-wages/templates').then((r) => r.data.data as WageTemplateSummary[]),
  getTemplate: (code: string) => apiClient.get(`/project-wages/${code}`).then((r) => r.data.data as WageTemplateDetail),
  listEntries: (code: string, month: number, year: number, search?: string) =>
    apiClient
      .get(`/project-wages/${code}/entries`, { params: { month, year, search } })
      .then((r) => r.data.data as { columns: WageColumnDef[]; entries: WageEntry[] }),
  getSummary: (code: string, month: number, year: number) =>
    apiClient.get(`/project-wages/${code}/summary`, { params: { month, year } }).then((r) => r.data.data as WageMonthlySummary),
  getHistory: (code: string, employeeCode: string) =>
    apiClient.get(`/project-wages/${code}/history/${employeeCode}`).then((r) => r.data.data as { columns: WageColumnDef[]; entries: WageEntry[] }),
  createEntry: (code: string, payload: { month: number; year: number; values: Record<string, string | number | null> }) =>
    apiClient.post(`/project-wages/${code}/entries`, payload).then((r) => r.data.data as WageEntry),
  updateEntry: (code: string, id: string, values: Record<string, string | number | null>) =>
    apiClient.put(`/project-wages/${code}/entries/${id}`, { values }).then((r) => r.data.data as WageEntry),
  deleteEntry: (code: string, id: string) => apiClient.delete(`/project-wages/${code}/entries/${id}`),
  import: (code: string, payload: { month: number; year: number; fileName: string; fileUrl: string; rows: WageImportRowInput[] }) =>
    apiClient.post(`/project-wages/${code}/import`, payload).then((r) => r.data.data as WageImportResult),
};

export interface ComplianceRecord {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string };
  employeeId?: string | null;
  employee?: { id: string; name: string } | null;
  type: string;
  referenceNumber?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
  status: string;
  remarks?: string | null;
}
export const complianceApi = {
  ...createResourceApi<ComplianceRecord>('/compliance'),
  expiringSoon: (days = 30) => apiClient.get('/compliance/expiring-soon', { params: { days } }).then((r) => r.data.data),
};

export interface Advance {
  id: string;
  employeeId: string;
  employee?: { id: string; name: string; employeeCode: string };
  projectId: string;
  project?: { id: string; projectName: string };
  type: string;
  amount: number;
  reason?: string | null;
  installments: number;
  recoveredAmount: number;
  status: string;
  bankAccountId?: string | null;
  bankAccount?: { id: string; bankName: string; accountType: string; accountNumber: string } | null;
  recoveries?: { id: string; month: number; year: number; amount: number }[];
}
export const advancesApi = {
  ...createResourceApi<Advance>('/advances'),
  approve: (id: string, bankAccountId?: string) => apiClient.patch(`/advances/${id}/approve`, { bankAccountId }).then((r) => r.data),
  reject: (id: string) => apiClient.patch(`/advances/${id}/reject`).then((r) => r.data),
  addRecovery: (id: string, payload: { month: number; year: number; amount: number }) =>
    apiClient.post(`/advances/${id}/recoveries`, payload).then((r) => r.data),
};

export const dashboardApi = {
  summary: () => apiClient.get('/dashboard/summary').then((r) => r.data.data),
};

export interface ProcurementDashboardSummary {
  cards: {
    pendingPrApprovals: number;
    pendingPoApprovals: number;
    pendingGrnApprovals: number;
    totalInventoryItems: number;
    totalWorkingQuantity: number;
    totalNonWorkingQuantity: number;
  };
  charts: {
    prStatus: { status: string; count: number }[];
    poStatus: { status: string; count: number }[];
    grnStatus: { status: string; count: number }[];
    spendTrend: { month: string; total: number }[];
    topVendors: { vendorId: string; vendorName: string; totalValue: number }[];
  };
}

export const procurementDashboardApi = {
  summary: (): Promise<ProcurementDashboardSummary> => apiClient.get('/procurement-dashboard/summary').then((r) => r.data.data),
};

export const reportsApi = {
  manpower: () => apiClient.get('/reports/manpower').then((r) => r.data.data),
  employees: () => apiClient.get('/reports/employees').then((r) => r.data.data),
  attendance: (params?: { dateFrom?: string; dateTo?: string }) =>
    apiClient.get('/reports/attendance', { params }).then((r) => r.data.data),
  recruitment: () => apiClient.get('/reports/recruitment').then((r) => r.data.data),
  payroll: (params?: { month?: number; year?: number }) => apiClient.get('/reports/payroll', { params }).then((r) => r.data.data),
  procurementSummary: () => apiClient.get('/reports/procurement-summary').then((r) => r.data.data),
  vendorSpend: () => apiClient.get('/reports/vendor-spend').then((r) => r.data.data),
};

export interface AuditLogRow {
  id: string;
  userId?: string | null;
  userEmail?: string | null;
  user?: { id: string; name: string; email: string } | null;
  action: string;
  module?: string | null;
  project?: { id: string; projectName: string } | null;
  ipAddress?: string | null;
  device?: string | null;
  browser?: string | null;
  status: string;
  details?: unknown;
  createdAt: string;
}
export const auditLogsApi = {
  list: (params?: Record<string, unknown>) => apiClient.get('/audit-logs', { params }).then((r) => r.data),
};

export const uploadsApi = {
  upload: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await apiClient.post('/uploads', form, { headers: { 'Content-Type': 'multipart/form-data' } });
    return data.data as { url: string; originalName: string };
  },
};

// ── Bulk Communication ──────────────────────────────────────────────────

export type CommChannel = 'EMAIL' | 'WHATSAPP';

export interface CommunicationTemplate {
  id: string;
  name: string;
  channel: CommChannel;
  category?: string | null;
  subject?: string | null;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunicationBatch {
  id: string;
  channel: CommChannel;
  templateId?: string | null;
  subject?: string | null;
  body: string;
  attachments?: { filename: string; url: string }[] | null;
  scheduledAt?: string | null;
  status: string;
  totalRecipients: number;
  sentCount: number;
  deliveredCount: number;
  openedCount: number;
  failedCount: number;
  bouncedCount: number;
  createdAt: string;
}

export interface CommunicationMessageLog {
  id: string;
  batchId: string;
  candidateId: string;
  channel: CommChannel;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  subject?: string | null;
  body: string;
  status: string;
  errorReason?: string | null;
  attempts: number;
  scheduledAt?: string | null;
  sentAt?: string | null;
  deliveredAt?: string | null;
  openedAt?: string | null;
  failedAt?: string | null;
  bouncedAt?: string | null;
  createdAt: string;
  deletedAt?: string | null;
  deletedById?: string | null;
  deletedBy?: { id: string; name: string } | null;
  candidate?: { id: string; candidateName: string; email?: string | null; contactNumber: string };
  project?: { id: string; projectName: string } | null;
  batch?: {
    id: string;
    template?: { id: string; name: string } | null;
    createdBy?: { id: string; name: string } | null;
    attachments?: { filename: string; url: string }[] | null;
  };
}

export interface CommunicationStats {
  emailsSentToday: number;
  whatsappSentToday: number;
  pendingScheduled: number;
  failedMessages: number;
  openRate: number;
  responseRate: number;
}

export interface CommunicationConfig {
  emailConfigured: boolean;
  whatsappConfigured: boolean;
}

export interface TestSendResult {
  success: boolean;
  providerMessageId?: string;
  errorReason?: string;
}

export interface BulkSendPayload {
  channel: CommChannel;
  candidateIds: string[];
  templateId?: string | null;
  subject?: string;
  body: string;
  attachments?: { filename: string; url: string }[];
  scheduledAt?: string | null;
  variables?: Record<string, string>;
}

export const communicationApi = {
  templates: {
    list: (channel?: CommChannel) =>
      apiClient.get('/communication/templates', { params: channel ? { channel } : {} }).then((r) => r.data.data as CommunicationTemplate[]),
    create: (payload: Partial<CommunicationTemplate>) =>
      apiClient.post('/communication/templates', payload).then((r) => r.data.data as CommunicationTemplate),
    update: (id: string, payload: Partial<CommunicationTemplate>) =>
      apiClient.put(`/communication/templates/${id}`, payload).then((r) => r.data.data as CommunicationTemplate),
    duplicate: (id: string) => apiClient.post(`/communication/templates/${id}/duplicate`).then((r) => r.data.data as CommunicationTemplate),
    remove: (id: string) => apiClient.delete(`/communication/templates/${id}`),
  },
  send: (payload: BulkSendPayload) => apiClient.post('/communication/send', payload).then((r) => r.data.data as CommunicationBatch),
  sendTest: (payload: { channel: CommChannel; subject?: string; body: string; testRecipient: string; variables?: Record<string, string> }) =>
    apiClient.post('/communication/send-test', payload).then((r) => r.data.data as TestSendResult),
  history: (params?: Record<string, unknown>) => apiClient.get('/communication/history', { params }).then((r) => r.data),
  resend: (id: string) => apiClient.patch(`/communication/history/${id}/resend`).then((r) => r.data.data as CommunicationMessageLog),
  deleteHistory: (id: string) => apiClient.delete(`/communication/history/${id}`),
  restoreHistory: (id: string) => apiClient.patch(`/communication/history/${id}/restore`).then((r) => r.data.data as CommunicationMessageLog),
  deletedHistory: (params?: Record<string, unknown>) => apiClient.get('/communication/history/deleted', { params }).then((r) => r.data),
  timeline: (candidateId: string) =>
    apiClient.get(`/communication/candidates/${candidateId}/timeline`).then((r) => r.data.data as CommunicationMessageLog[]),
  stats: () => apiClient.get('/communication/stats').then((r) => r.data.data as CommunicationStats),
  config: () => apiClient.get('/communication/config').then((r) => r.data.data as CommunicationConfig),
};

// ─────────────────────────────────────────────────────────────────────────
// PROCUREMENT — Inventory
// ─────────────────────────────────────────────────────────────────────────

export type InventoryUnit = 'NOS' | 'MTR' | 'LOT' | 'EA' | 'KG' | 'TON' | 'LITER' | 'PAIR' | 'PKT' | 'BOX';

export interface InventoryItem {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string } | null;
  costCodeId: string;
  costCode?: { id: string; code: string; name: string } | null;
  itemDescription: string;
  unit: InventoryUnit;
  /// In-stock Qty (formerly "Working Qty").
  inStockQuantity: string | number;
  /// Consumed Qty (formerly "Non Working Qty").
  consumedQuantity: string | number;
  remarks?: string | null;
  /// Last Date of Consumption Update — shown as "Date of Update" on the
  /// Inventory page. Optional: null until a consumption update happens.
  lastConsumptionUpdateAt?: string | null;
  createdById?: string | null;
  createdBy?: { id: string; name: string } | null;
  createdAt: string;
}

export interface BulkInventoryRowInput {
  rowNumber: number;
  projectId: string;
  costCodeId: string;
  itemDescription: string;
  unit: InventoryUnit;
  inStockQuantity: number;
  consumedQuantity: number;
  remarks?: string | null;
  lastConsumptionUpdateAt?: string | null;
}

export interface InventoryDuplicateMatch {
  id: string;
  projectId: string;
  costCodeId: string;
  itemDescription: string;
  project?: { id: string; projectName: string } | null;
  costCode?: { id: string; code: string; name: string } | null;
}

export interface InventoryBulkImportFailure {
  rowNumber: number;
  itemDescription: string;
  reason: string;
}

export interface InventoryBulkImportResult {
  total: number;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  failures: InventoryBulkImportFailure[];
}

export const inventoryApi = {
  ...createResourceApi<InventoryItem>('/inventory'),
  checkDuplicates: (items: { projectId: string; costCodeId: string; itemDescription: string }[]) =>
    apiClient.post('/inventory/bulk/check-duplicates', { items }).then((r) => r.data.data as InventoryDuplicateMatch[]),
  bulkImport: (rows: BulkInventoryRowInput[], duplicateStrategy: 'skip' | 'update') =>
    apiClient.post('/inventory/bulk/import', { rows, duplicateStrategy }).then((r) => r.data.data as InventoryBulkImportResult),
};

// ─────────────────────────────────────────────────────────────────────────
// Assets — project-wise Asset register
// ─────────────────────────────────────────────────────────────────────────

export interface Asset {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string } | null;
  costCodeId: string;
  costCode?: { id: string; code: string; name: string } | null;
  itemDescription: string;
  unit: InventoryUnit;
  workingQuantity: string | number;
  nonWorkingQuantity: string | number;
  remarks?: string | null;
  date: string;
  createdById?: string | null;
  createdBy?: { id: string; name: string } | null;
  createdAt: string;
}

export interface BulkAssetRowInput {
  rowNumber: number;
  projectId: string;
  costCodeId: string;
  itemDescription: string;
  unit: InventoryUnit;
  workingQuantity: number;
  nonWorkingQuantity: number;
  remarks?: string | null;
  date: string;
}

export interface AssetBulkImportFailure {
  rowNumber: number;
  itemDescription: string;
  reason: string;
}

export interface AssetBulkImportResult {
  total: number;
  imported: number;
  failed: number;
  failures: AssetBulkImportFailure[];
}

export const assetsApi = {
  ...createResourceApi<Asset>('/assets'),
  bulkImport: (rows: BulkAssetRowInput[]) =>
    apiClient.post('/assets/bulk/import', { rows }).then((r) => r.data.data as AssetBulkImportResult),
};

// ─────────────────────────────────────────────────────────────────────────
// PROCUREMENT — Purchase Requisition
// ─────────────────────────────────────────────────────────────────────────

export type PRStatus = 'DRAFT' | 'SUBMITTED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'RETURNED';

export interface PurchaseRequisitionItem {
  id: string;
  costCodeId: string;
  costCode?: { id: string; code: string; name: string } | null;
  materialName: string;
  unit: InventoryUnit;
  totalReqQty: string | number;
  make?: string | null;
  modelNo?: string | null;
  qtyAvailableAtSite: string | number;
  balQtyReq: string | number;
  remarks?: string | null;
  sortOrder: number;
}

export interface ApprovalRecord {
  id: string;
  action: 'SUBMIT' | 'APPROVE' | 'REJECT' | 'RETURN';
  actedById?: string | null;
  actedBy?: { id: string; name: string } | null;
  comments?: string | null;
  createdAt: string;
}

export interface PurchaseRequisition {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null } | null;
  requestNumber: string;
  prNumber?: string | null;
  requesterId: string;
  requester?: { id: string; name: string; email: string } | null;
  departmentId?: string | null;
  department?: { id: string; name: string } | null;
  siteInchargeName?: string | null;
  storeInchargeName?: string | null;
  status: PRStatus;
  currentApproverId?: string | null;
  currentApprover?: { id: string; name: string; email: string } | null;
  submittedAt?: string | null;
  decidedAt?: string | null;
  createdAt: string;
  items: PurchaseRequisitionItem[];
  approvalHistory?: ApprovalRecord[];
  /// Purchase Orders already raised against this PR — empty/absent means
  /// none yet. Drives the "Create PO" vs "PO Created" state in the Pending
  /// PO List; reflects real PurchaseOrder rows, so a deleted PO drops back
  /// out of this list on the next fetch.
  purchaseOrders?: { id: string; poNumber: string; status: POStatus }[];
}

export interface PrItemInput {
  costCodeId: string;
  materialName: string;
  unit: InventoryUnit;
  totalReqQty: number;
  make?: string;
  modelNo?: string;
  qtyAvailableAtSite?: number;
  remarks?: string;
}

export interface PrCreateInput {
  projectId: string;
  prNumber?: string;
  departmentId?: string;
  siteInchargeName?: string;
  storeInchargeName?: string;
  items: PrItemInput[];
}

export interface ApproverOption {
  id: string;
  name: string;
  email: string;
  role: string;
}

export const purchaseRequisitionsApi = {
  ...createResourceApi<PurchaseRequisition>('/purchase-requisitions'),
  // Overridden: the create/update payload shape (PrCreateInput, with plain
  // PrItemInput[] items) differs from PurchaseRequisition's own read shape
  // (items: PurchaseRequisitionItem[], with server-computed fields like
  // balQtyReq) — the generic createResourceApi<T> assumes both match.
  create: (payload: PrCreateInput) =>
    apiClient.post('/purchase-requisitions', payload).then((r) => r.data as { data: PurchaseRequisition }),
  update: (id: string, payload: Partial<PrCreateInput>) =>
    apiClient.put(`/purchase-requisitions/${id}`, payload).then((r) => r.data as { data: PurchaseRequisition }),
  approvers: (projectId: string) =>
    apiClient.get('/purchase-requisitions/approvers', { params: { projectId } }).then((r) => r.data.data as ApproverOption[]),
  submit: (id: string, approverId: string) =>
    apiClient.post(`/purchase-requisitions/${id}/submit`, { approverId }).then((r) => r.data.data as PurchaseRequisition),
  approve: (id: string, comments?: string) =>
    apiClient.post(`/purchase-requisitions/${id}/approve`, { comments }).then((r) => r.data.data as PurchaseRequisition),
  reject: (id: string, comments: string) =>
    apiClient.post(`/purchase-requisitions/${id}/reject`, { comments }).then((r) => r.data.data as PurchaseRequisition),
  returnToRequester: (id: string, comments: string) =>
    apiClient.post(`/purchase-requisitions/${id}/return`, { comments }).then((r) => r.data.data as PurchaseRequisition),
  unlock: (id: string) => apiClient.patch(`/purchase-requisitions/${id}/unlock`).then((r) => r.data.data as PurchaseRequisition),
};

// ─────────────────────────────────────────────────────────────────────────
// PROCUREMENT — Vendors
// ─────────────────────────────────────────────────────────────────────────

export interface Vendor {
  id: string;
  name: string;
  address?: string | null;
  productName?: string | null;
  gstNumber?: string | null;
  email?: string | null;
  phone?: string | null;
  contactPerson?: string | null;
  /// Redacted (always null) by the API for callers without PURCHASE_ORDER
  /// edit permission / Super Admin — see backend vendors.controller.ts.
  bankAccountNumber?: string | null;
  bankIfscCode?: string | null;
  active: boolean;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;
}
export const vendorsApi = {
  ...createResourceApi<Vendor>('/vendors'),
  checkDuplicate: (name: string, phone: string) =>
    apiClient.get('/vendors/check-duplicate', { params: { name, phone } }).then((r) => r.data.data as { id: string; name: string; phone: string } | null),
};

// ─────────────────────────────────────────────────────────────────────────
// PROCUREMENT — Purchase Order Terms & Conditions (global default template)
// ─────────────────────────────────────────────────────────────────────────

export interface PoTermItem {
  id: string;
  heading: string;
  body: string;
  sortOrder: number;
}
export interface PoTermSnapshot {
  id: string;
  heading: string;
  body: string;
}
export const poTermsApi = {
  list: () => apiClient.get('/po-terms').then((r) => r.data.data as PoTermItem[]),
  replace: (items: { heading: string; body: string }[]) => apiClient.put('/po-terms', { items }).then((r) => r.data.data as PoTermItem[]),
};

// ─────────────────────────────────────────────────────────────────────────
// PROCUREMENT — Purchase Order
// ─────────────────────────────────────────────────────────────────────────

export type POStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export interface PurchaseOrderItem {
  id: string;
  costCodeId?: string | null;
  costCode?: { id: string; code: string; name: string } | null;
  description: string;
  unit: InventoryUnit;
  qty: string | number;
  rate: string | number;
  amount: string | number;
  gstPercent: string | number;
  gstAmount: string | number;
  extendedPrice: string | number;
  remarks?: string | null;
  sortOrder: number;
}

export interface PurchaseOrder {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null } | null;
  prId?: string | null;
  pr?: { id: string; requestNumber: string; prNumber?: string | null } | null;
  poNumber: string;
  poDate: string;
  vendorId: string;
  vendor?: Vendor | null;
  enquiryNoDate?: string | null;
  quotationNo?: string | null;
  ref?: string | null;
  jobNo?: string | null;
  deliveryDate?: string | null;
  packingForwarding: string | number;
  transportationCharges: string | number;
  taxesAndDuties: string | number;
  subtotal: string | number;
  grandTotal: string | number;
  billingAddress?: string | null;
  billingGstNumber?: string | null;
  /// A snapshot taken at creation time from the (Super-Admin-editable)
  /// default template — see poTermsApi. Later edits to the template never
  /// change what an already-created PO displays here.
  termsAndConditions?: PoTermSnapshot[] | null;
  signatureImageUrl?: string | null;
  authorizedName?: string | null;
  authorizedDesignation?: string | null;
  status: POStatus;
  createdById: string;
  createdBy?: { id: string; name: string; email: string } | null;
  approvedById?: string | null;
  approvedBy?: { id: string; name: string; email: string } | null;
  approvedAt?: string | null;
  createdAt: string;
  items: PurchaseOrderItem[];
  approvalHistory?: ApprovalRecord[];
  /// Populated from the actual GoodsReceivedNote records against this PO —
  /// not frontend-only state. Empty/absent means no GRN has been created yet.
  grns?: { id: string; grnNumber: string; status: GRNStatus }[];
}

export interface PoItemInput {
  costCodeId?: string;
  description: string;
  unit: InventoryUnit;
  qty: number;
  rate: number;
  gstPercent?: number;
  remarks?: string;
}

export interface PoCreateInput {
  projectId: string;
  prId?: string;
  poNumber: string;
  poDate?: string;
  vendorId: string;
  enquiryNoDate?: string;
  quotationNo?: string;
  ref?: string;
  jobNo?: string;
  deliveryDate?: string;
  packingForwarding?: number;
  transportationCharges?: number;
  taxesAndDuties?: number;
  items: PoItemInput[];
}

export interface PoSettingsInput {
  billingAddress?: string;
  billingGstNumber?: string;
  signatureImageUrl?: string;
  authorizedName?: string;
  authorizedDesignation?: string;
}

export const purchaseOrdersApi = {
  ...createResourceApi<PurchaseOrder>('/purchase-orders'),
  // Overridden for the same reason as purchaseRequisitionsApi: the
  // create/update payload shape differs from PurchaseOrder's read shape.
  create: (payload: PoCreateInput) => apiClient.post('/purchase-orders', payload).then((r) => r.data as { data: PurchaseOrder }),
  update: (id: string, payload: Partial<PoCreateInput>) =>
    apiClient.put(`/purchase-orders/${id}`, payload).then((r) => r.data as { data: PurchaseOrder }),
  approvers: (projectId: string) => apiClient.get('/purchase-orders/approvers', { params: { projectId } }).then((r) => r.data.data as ApproverOption[]),
  submit: (id: string, approverId: string) => apiClient.post(`/purchase-orders/${id}/submit`, { approverId }).then((r) => r.data.data as PurchaseOrder),
  approve: (id: string, comments?: string) => apiClient.post(`/purchase-orders/${id}/approve`, { comments }).then((r) => r.data.data as PurchaseOrder),
  reject: (id: string, comments: string) => apiClient.post(`/purchase-orders/${id}/reject`, { comments }).then((r) => r.data.data as PurchaseOrder),
  unlock: (id: string) => apiClient.patch(`/purchase-orders/${id}/unlock`).then((r) => r.data.data as PurchaseOrder),
  updateSettings: (id: string, payload: PoSettingsInput) =>
    apiClient.patch(`/purchase-orders/${id}/settings`, payload).then((r) => r.data.data as PurchaseOrder),
};

// ─────────────────────────────────────────────────────────────────────────
// PROCUREMENT — Goods Received Note (GRN)
// ─────────────────────────────────────────────────────────────────────────

export type GRNStatus = 'DRAFT' | 'SUBMITTED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'RETURNED';

export interface GoodsReceivedNoteItem {
  id: string;
  costCodeId?: string | null;
  costCode?: { id: string; code: string; name: string } | null;
  description: string;
  unit: InventoryUnit;
  qtyAsPerChallan: string | number;
  actualQtyReceived: string | number;
  acceptedQty: string | number;
  rejectedQty: string | number;
  unitRate: string | number;
  amount: string | number;
  gstPercent: string | number;
  gstAmount: string | number;
  totalAmount: string | number;
  cgstAmount: string | number;
  sgstAmount: string | number;
  igstAmount: string | number;
  remarks?: string | null;
  sortOrder: number;
}

export interface GoodsReceivedNote {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null } | null;
  poId: string;
  po?: { id: string; poNumber: string; poDate: string; vendor?: { id: string; name: string } | null } | null;
  grnNumber: string;
  grnDate: string;
  supplierName?: string | null;
  receiptDate?: string | null;
  challanNumber?: string | null;
  challanDate?: string | null;
  supplierInvoiceNumber?: string | null;
  supplierInvoiceDate?: string | null;
  lrNumber?: string | null;
  lrDate?: string | null;
  transporterName?: string | null;
  /// Manually typed name of the GRN creator — never auto-filled from the
  /// logged-in user.
  createdByName?: string | null;
  /// The actual logged-in user account that created this GRN (distinct
  /// from createdByName above) — used only to determine whether the
  /// current user may re-upload a replacement invoice on an otherwise
  /// locked GRN. Null for GRNs created before this field existed.
  createdById?: string | null;
  createdBy?: { id: string; name: string; email: string } | null;
  /// Optional supplier invoice (PDF/JPG/PNG) uploaded via the existing
  /// generic uploads endpoint.
  invoiceFileUrl?: string | null;
  invoiceFileName?: string | null;
  status: GRNStatus;
  submittedById?: string | null;
  submittedBy?: { id: string; name: string; email: string } | null;
  currentApproverId?: string | null;
  currentApprover?: { id: string; name: string; email: string } | null;
  submittedAt?: string | null;
  decidedAt?: string | null;
  inventoryUpdatedAt?: string | null;
  inventoryUpdatedBy?: { id: string; name: string } | null;
  createdAt: string;
  items: GoodsReceivedNoteItem[];
  approvalHistory?: ApprovalRecord[];
}

export interface GrnItemInput {
  costCodeId?: string;
  description: string;
  unit: InventoryUnit;
  qtyAsPerChallan: number;
  actualQtyReceived: number;
  acceptedQty: number;
  unitRate?: number;
  gstPercent?: number;
  gstType?: 'INTRA' | 'INTER';
  remarks?: string;
}

export interface GrnCreateInput {
  projectId: string;
  poId: string;
  supplierName?: string;
  receiptDate?: string;
  challanNumber?: string;
  challanDate?: string;
  supplierInvoiceNumber?: string;
  supplierInvoiceDate?: string;
  lrNumber?: string;
  lrDate?: string;
  transporterName?: string;
  createdByName?: string;
  invoiceFileUrl?: string;
  invoiceFileName?: string;
  items: GrnItemInput[];
}

export const grnsApi = {
  ...createResourceApi<GoodsReceivedNote>('/grns'),
  // Overridden for the same reason as purchaseRequisitionsApi/purchaseOrdersApi.
  create: (payload: GrnCreateInput) => apiClient.post('/grns', payload).then((r) => r.data as { data: GoodsReceivedNote }),
  update: (id: string, payload: Partial<GrnCreateInput>) =>
    apiClient.put(`/grns/${id}`, payload).then((r) => r.data as { data: GoodsReceivedNote }),
  approvers: (projectId: string) => apiClient.get('/grns/approvers', { params: { projectId } }).then((r) => r.data.data as ApproverOption[]),
  submit: (id: string, approverId: string) => apiClient.post(`/grns/${id}/submit`, { approverId }).then((r) => r.data.data as GoodsReceivedNote),
  approve: (id: string, comments?: string) => apiClient.post(`/grns/${id}/approve`, { comments }).then((r) => r.data.data as GoodsReceivedNote),
  reject: (id: string, comments: string) => apiClient.post(`/grns/${id}/reject`, { comments }).then((r) => r.data.data as GoodsReceivedNote),
  returnToSubmitter: (id: string, comments: string) => apiClient.post(`/grns/${id}/return`, { comments }).then((r) => r.data.data as GoodsReceivedNote),
  unlock: (id: string) => apiClient.patch(`/grns/${id}/unlock`).then((r) => r.data.data as GoodsReceivedNote),
  updateInventory: (id: string) => apiClient.post(`/grns/${id}/update-inventory`).then((r) => r.data.data as GoodsReceivedNote),
  // Super-Admin-only: deletes just the uploaded invoice, regardless of the
  // GRN's lock status, without deleting the GRN itself.
  removeInvoice: (id: string) => apiClient.delete(`/grns/${id}/invoice`).then((r) => r.data.data as GoodsReceivedNote),
};

// ─────────────────────────────────────────────────────────────────────────
// PROCUREMENT — Notifications
// ─────────────────────────────────────────────────────────────────────────

export type NotificationType =
  | 'PR_SUBMITTED'
  | 'PR_APPROVED'
  | 'PR_REJECTED'
  | 'PR_RETURNED'
  | 'PO_PENDING'
  | 'PO_APPROVED'
  | 'PO_REJECTED'
  | 'GRN_PENDING'
  | 'GRN_APPROVED'
  | 'GRN_REJECTED'
  | 'GRN_RETURNED'
  | 'INVENTORY_UPDATED';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  documentType?: 'PR' | 'PO' | 'GRN' | null;
  documentId?: string | null;
  isRead: boolean;
  createdAt: string;
}

export const notificationsApi = {
  list: (params?: { page?: number; pageSize?: number; unreadOnly?: boolean }) =>
    apiClient
      .get('/notifications', { params })
      .then((r) => r.data as { data: { rows: AppNotification[]; unreadCount: number }; meta: { total: number; page: number; pageSize: number } }),
  markRead: (id: string) => apiClient.patch(`/notifications/${id}/read`).then((r) => r.data.data as AppNotification),
  markAllRead: () => apiClient.patch('/notifications/read-all'),
};

// ─────────────────────────────────────────────────────────────────────────
// BILLING STATUS
// ─────────────────────────────────────────────────────────────────────────

export type BillingItemStatus = 'PENDING_CERTIFICATION' | 'A1_PENDING' | 'A2_PENDING' | 'ACCOUNTS_PENDING' | 'INVOICE_DONE';

export const BILLING_STATUS_OPTIONS: { value: BillingItemStatus; label: string }[] = [
  { value: 'PENDING_CERTIFICATION', label: 'Pending Certification' },
  { value: 'A1_PENDING', label: 'A1 Pending' },
  { value: 'A2_PENDING', label: 'A2 Pending' },
  { value: 'ACCOUNTS_PENDING', label: 'Accounts Pending' },
  { value: 'INVOICE_DONE', label: 'Invoice Done' },
];

export interface BillingRecordRef {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null } | null;
  billingMonth: number;
  billingYear: number;
  periodFrom?: string | null;
  periodTo?: string | null;
  createdAt: string;
}

export type BillingPaymentStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'FULLY_PAID' | 'OVERPAID';
export type BillingNotificationStatus = 'NOT_DUE' | 'DUE' | 'OVERDUE' | 'FULLY_PAID' | null;

export const BILLING_PAYMENT_STATUS_OPTIONS: { value: BillingPaymentStatus; label: string }[] = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
  { value: 'FULLY_PAID', label: 'Fully Paid' },
  { value: 'OVERPAID', label: 'Overpaid — Review' },
];

export interface BillingPayment {
  id: string;
  billingItemId: string;
  /// "Abstract Amount Received" in the UI.
  amountReceived: string | number;
  gstAmountReceived: string | number;
  tdsAmountDeducted: string | number;
  tdsSection?: string | null;
  tdsPercentage?: string | number | null;
  paymentDate: string;
  remarks?: string | null;
  bankAccountId?: string | null;
  bankAccount?: { id: string; bankName: string; accountType: string; accountNumber: string } | null;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface BillingItem {
  id: string;
  billingRecordId: string;
  billingRecord?: BillingRecordRef;
  srNo: number;
  plantUnit: string;
  invoiceNo?: string | null;
  jmsNo?: string | null;
  /// Nullable only for rows created before this field existed — mandatory
  /// for every new entry (enforced by the create form + backend).
  invoiceDate?: string | null;
  abstractAmount: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
  status: BillingItemStatus;
  customerGstin?: string | null;
  placeOfSupply?: string | null;
  costCodeId?: string | null;
  costCode?: { id: string; code: string; name: string } | null;
  cgstAmount?: string | number;
  sgstAmount?: string | number;
  igstAmount?: string | number;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  payments?: BillingPayment[];
  /// Always server-computed from `payments` + the current notification
  /// settings — never edited directly.
  totalReceived?: number;
  outstandingAmount?: number;
  paymentStatus?: BillingPaymentStatus;
  dueDate?: string | null;
  notificationStatus?: BillingNotificationStatus;
}

export interface BillingRecord extends BillingRecordRef {
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  items: BillingItem[];
}

export interface BillingItemInput {
  plantUnit: string;
  invoiceNo?: string;
  jmsNo?: string;
  invoiceDate?: string;
  abstractAmount: number;
  taxAmount?: number;
  status?: BillingItemStatus;
  customerGstin?: string;
  placeOfSupply?: string;
  costCodeId?: string;
  gstType?: 'INTRA' | 'INTER';
}

export interface BillingRecordCreateInput {
  projectId: string;
  billingMonth: number;
  billingYear: number;
  periodFrom?: string;
  periodTo?: string;
  items: BillingItemInput[];
}

export interface BillingItemUpdateInput {
  plantUnit?: string;
  invoiceNo?: string;
  jmsNo?: string;
  invoiceDate?: string;
  abstractAmount?: number;
  taxAmount?: number;
  status?: BillingItemStatus;
  customerGstin?: string | null;
  placeOfSupply?: string | null;
  costCodeId?: string | null;
  gstType?: 'INTRA' | 'INTER';
}

export interface BillingPaymentInput {
  amountReceived: number;
  gstAmountReceived?: number;
  tdsAmountDeducted?: number;
  tdsSection?: string;
  tdsPercentage?: number;
  paymentDate: string;
  remarks?: string;
  bankAccountId?: string;
}

export interface BillingNotificationSettings {
  id: string;
  enabled: boolean;
  dueDays: number;
  visibleStatuses: string[];
  visibleFields: string[];
  updatedBy?: { id: string; name: string } | null;
  updatedAt: string;
}

export interface BillingNotificationSettingsInput {
  enabled?: boolean;
  dueDays?: number;
  visibleStatuses?: string[];
  visibleFields?: string[];
}

export interface BillingSummary {
  totalBills: number;
  totalAbstractAmount: number;
  totalTaxAmount: number;
  totalAmount: number;
  statusCounts: Record<BillingItemStatus, number>;
}

export interface BillingItemFilters {
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  projectId?: string;
  billingMonth?: number;
  billingYear?: number;
  periodFrom?: string;
  periodTo?: string;
  plantUnit?: string;
  status?: BillingItemStatus;
  invoiceNo?: string;
  jmsNo?: string;
}

export interface PaymentDueFilters {
  projectId?: string;
  dueDateFrom?: string;
  dueDateTo?: string;
}

export const billingStatusApi = {
  list: (params?: BillingItemFilters) =>
    apiClient.get('/billing-status', { params }).then((r) => r.data as { data: BillingItem[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  summary: (params?: BillingItemFilters) => apiClient.get('/billing-status/summary', { params }).then((r) => r.data.data as BillingSummary),
  get: (id: string) => apiClient.get(`/billing-status/${id}`).then((r) => r.data.data as BillingRecord),
  create: (payload: BillingRecordCreateInput) => apiClient.post('/billing-status', payload).then((r) => r.data.data as BillingRecord),
  updateRecord: (id: string, payload: { periodFrom?: string | null; periodTo?: string | null }) =>
    apiClient.patch(`/billing-status/${id}`, payload).then((r) => r.data.data as BillingRecord),
  removeRecord: (id: string) => apiClient.delete(`/billing-status/${id}`),
  updateItem: (itemId: string, payload: BillingItemUpdateInput) =>
    apiClient.patch(`/billing-status/items/${itemId}`, payload).then((r) => r.data.data as BillingItem),
  removeItem: (itemId: string) => apiClient.delete(`/billing-status/items/${itemId}`),
  addPayment: (itemId: string, payload: BillingPaymentInput) =>
    apiClient.post(`/billing-status/items/${itemId}/payments`, payload).then((r) => r.data.data as BillingItem),
  updatePayment: (paymentId: string, payload: Partial<BillingPaymentInput>) =>
    apiClient.patch(`/billing-status/payments/${paymentId}`, payload).then((r) => r.data.data as BillingItem),
  removePayment: (paymentId: string) => apiClient.delete(`/billing-status/payments/${paymentId}`).then((r) => r.data.data as BillingItem),
  paymentDueNotifications: (params?: PaymentDueFilters) =>
    apiClient
      .get('/billing-status/payment-due-notifications', { params })
      .then((r) => r.data.data as { items: BillingItem[]; settings: BillingNotificationSettings }),
  getNotificationSettings: () => apiClient.get('/billing-status/notification-settings').then((r) => r.data.data as BillingNotificationSettings),
  updateNotificationSettings: (payload: BillingNotificationSettingsInput) =>
    apiClient.patch('/billing-status/notification-settings', payload).then((r) => r.data.data as BillingNotificationSettings),
};

// ─────────────────────────────────────────────────────────────────────────
// SITE ACCOUNTS
// ─────────────────────────────────────────────────────────────────────────

export type SiteAccountStatementStatus = 'DRAFT' | 'SAVED';
export type SiteAccountEntryType = 'OTHER_RECEIPT' | 'EXPENSE';

export interface SiteAccountCostCode {
  id: string;
  code: string;
  description: string;
  parentCode?: string | null;
  displayOrder: number;
  hasSubtotal: boolean;
  active: boolean;
}

export interface SiteAccountEntryDateRef {
  id: string;
  date: string;
}

export interface SiteAccountEntry {
  id: string;
  statementId: string;
  entryType: SiteAccountEntryType;
  costCodeId?: string | null;
  costCode?: SiteAccountCostCode | null;
  voucherNo?: string | null;
  particulars?: string | null;
  dates: SiteAccountEntryDateRef[];
  receiptAmount: string | number;
  depositAdvanceAmount: string | number;
  paymentAmount: string | number;
  createdAt: string;
}

export interface SiteAccountTotals {
  totalReceipts: number;
  totalDepositsAdvances: number;
  totalPayments: number;
  balanceInHand: number;
}

export interface SiteAccountStatement {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null } | null;
  statementDate: string;
  periodFrom: string;
  periodTo: string;
  statementMonth: number;
  statementYear: number;
  openingBalance: string | number;
  siteFundReceived: string | number;
  status: SiteAccountStatementStatus;
  bankAccountId?: string | null;
  bankAccount?: { id: string; bankName: string; accountType: string; accountNumber: string } | null;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  entries: SiteAccountEntry[];
  totals: SiteAccountTotals;
  subtotals: Record<string, number>;
}

export interface SiteAccountEntryInput {
  entryType: SiteAccountEntryType;
  costCodeId?: string;
  voucherNo?: string;
  particulars?: string;
  dates?: string[];
  receiptAmount?: number;
  depositAdvanceAmount?: number;
  paymentAmount?: number;
}

export interface SiteAccountStatementCreateInput {
  projectId: string;
  statementDate: string;
  periodFrom: string;
  periodTo: string;
  openingBalance?: number;
  siteFundReceived?: number;
  entries?: SiteAccountEntryInput[];
  bankAccountId?: string;
}

export interface SiteAccountStatementFilters {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  projectId?: string;
  projectNumber?: string;
  periodFrom?: string;
  periodTo?: string;
  statementMonth?: number;
  statementYear?: number;
  status?: SiteAccountStatementStatus;
  voucherNo?: string;
  costCode?: string;
}

export const siteAccountsApi = {
  listCostCodes: () => apiClient.get('/site-accounts/cost-codes').then((r) => r.data.data as SiteAccountCostCode[]),
  list: (params?: SiteAccountStatementFilters) =>
    apiClient
      .get('/site-accounts', { params })
      .then((r) => r.data as { data: SiteAccountStatement[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  get: (id: string) => apiClient.get(`/site-accounts/${id}`).then((r) => r.data.data as SiteAccountStatement),
  create: (payload: SiteAccountStatementCreateInput) => apiClient.post('/site-accounts', payload).then((r) => r.data.data as SiteAccountStatement),
  update: (id: string, payload: Partial<Omit<SiteAccountStatementCreateInput, 'projectId'>>) =>
    apiClient.patch(`/site-accounts/${id}`, payload).then((r) => r.data.data as SiteAccountStatement),
  save: (id: string) => apiClient.post(`/site-accounts/${id}/save`).then((r) => r.data.data as SiteAccountStatement),
  remove: (id: string) => apiClient.delete(`/site-accounts/${id}`),
};

// ─────────────────────────────────────────────────────────────────────────
// EXPENSE — project-wise monthly expense sheet
// ─────────────────────────────────────────────────────────────────────────

export interface Expense {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null };
  year: number;
  month: number;
  uom?: InventoryUnit | null;
  manpower: string | number;
  basicSalary: string | number;
  totalManpowerNetSalary: string | number;
  leavePay: string | number;
  bonus: string | number;
  pf: string | number;
  esic: string | number;
  transportation: string | number;
  accommodation: string | number;
  operationalCost: string | number;
  labLicenseBgFund: string | number;
  ppe: string | number;
  coverall: string | number;
  medicalExpense: string | number;
  toolsAndMachinery: string | number;
  mobDemobCost: string | number;
  insurance: string | number;
  consumables: string | number;
  misc: string | number;
  /// Always server-computed — SUM(totalManpowerNetSalary..misc). Never
  /// send this back on create/update; the API ignores/rejects it.
  totalAmount: string | number;
  createdBy?: { id: string; name: string } | null;
  createdAt?: string;
  updatedBy?: { id: string; name: string } | null;
  updatedAt?: string;
}

export type ExpenseAmountInput = Omit<Expense, 'id' | 'project' | 'totalAmount' | 'createdBy' | 'createdAt' | 'updatedBy' | 'updatedAt'>;

export const expensesApi = {
  ...createResourceApi<Expense>('/expenses'),
  lookup: (projectId: string, year: number, month: number) =>
    apiClient.get('/expenses/lookup', { params: { projectId, year, month } }).then((r) => r.data.data as Expense | null),
};

// ── Ticket / Complaint Management ─────────────────────────────────────────

export interface TicketCategory {
  id: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface TicketUserSummary {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface TicketAssignee {
  id: string;
  userId: string;
  assignedAt: string;
  user: TicketUserSummary;
}

export interface TicketAttachment {
  id: string;
  ticketId: string;
  commentId?: string | null;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType?: string | null;
  createdAt: string;
  uploadedBy: TicketUserSummary;
}

export interface TicketComment {
  id: string;
  ticketId: string;
  userId: string;
  comment: string;
  createdAt: string;
  updatedAt: string;
  user: TicketUserSummary;
  attachments: TicketAttachment[];
}

export interface TicketActivity {
  id: string;
  ticketId: string;
  userId: string;
  action: string;
  oldValue?: string | null;
  newValue?: string | null;
  createdAt: string;
  user: TicketUserSummary;
}

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'WAITING_FOR_USER' | 'RESOLVED' | 'CLOSED';

export interface Ticket {
  id: string;
  ticketNo: string;
  raisedById: string;
  module?: string | null;
  categoryId: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  closedAt?: string | null;
  raisedBy: TicketUserSummary;
  category: TicketCategory;
  assignees: TicketAssignee[];
  comments?: TicketComment[];
  attachments?: TicketAttachment[];
  activity?: TicketActivity[];
}

export interface CreateTicketInput {
  module?: string | null;
  categoryId: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  assigneeIds: string[];
}

export interface TicketStatsBucket {
  total: number;
  open: number;
  inProgress: number;
  waiting: number;
  resolved: number;
  closed: number;
}

export interface TicketDashboardStats {
  mine: TicketStatsBucket & { raisedByMe: number };
  organization:
    | (TicketStatsBucket & {
        byCategory: { category: string; count: number }[];
        byPriority: { priority: string; count: number }[];
      })
    | null;
}

export const ticketCategoriesApi = createResourceApi<TicketCategory>('/ticket-categories');

export const ticketsApi = {
  ...createResourceApi<Ticket>('/tickets'),
  create: (payload: CreateTicketInput) => apiClient.post('/tickets', payload).then((r) => r.data as { data: Ticket; message: string }),
  dashboard: () => apiClient.get('/tickets/dashboard').then((r) => r.data.data as TicketDashboardStats),
  assignableUsers: () => apiClient.get('/tickets/assignable-users').then((r) => r.data.data as TicketUserSummary[]),
  addComment: (id: string, comment: string) => apiClient.post(`/tickets/${id}/comments`, { comment }).then((r) => r.data.data as Ticket),
  changeStatus: (id: string, status: TicketStatus) => apiClient.patch(`/tickets/${id}/status`, { status }).then((r) => r.data.data as Ticket),
  changePriority: (id: string, priority: TicketPriority) =>
    apiClient.patch(`/tickets/${id}/priority`, { priority }).then((r) => r.data.data as Ticket),
  manageAssignees: (id: string, assigneeIds: string[]) =>
    apiClient.patch(`/tickets/${id}/assignees`, { assigneeIds }).then((r) => r.data.data as Ticket),
  attachFile: (
    id: string,
    input: { commentId?: string | null; fileName: string; filePath: string; fileSize: number; mimeType?: string | null }
  ) => apiClient.post(`/tickets/${id}/attachments`, input).then((r) => r.data.data as Ticket),
};

// ─────────────────────────────────────────────────────────────────────────
// SUBCONTRACTORS
// ─────────────────────────────────────────────────────────────────────────

export type ContractingType = 'VEHICLE' | 'MANPOWER_SUPPLY' | 'SERVICE_PROVIDER' | 'OTHERS';
export const CONTRACTING_TYPE_OPTIONS: { value: ContractingType; label: string }[] = [
  { value: 'VEHICLE', label: 'Vehicle' },
  { value: 'MANPOWER_SUPPLY', label: 'Manpower Supply' },
  { value: 'SERVICE_PROVIDER', label: 'Service Provider' },
  { value: 'OTHERS', label: 'Others' },
];

export type MSMEType = 'MICRO' | 'SMALL' | 'MEDIUM' | 'OTHERS';
export const MSME_TYPE_OPTIONS: { value: MSMEType; label: string }[] = [
  { value: 'MICRO', label: 'Micro' },
  { value: 'SMALL', label: 'Small' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'OTHERS', label: 'Others' },
];

export type SubcontractorStatus = 'ACTIVE' | 'INACTIVE';

export interface Subcontractor {
  id: string;
  companyName: string;
  contactPerson?: string | null;
  address?: string | null;
  gstNumber?: string | null;
  panNumber?: string | null;
  msmeAvailable: boolean;
  msmeNumber?: string | null;
  msmeType?: MSMEType | null;
  contactNumber: string;
  email?: string | null;
  bankAccountNumber: string;
  bankName: string;
  ifscCode: string;
  contractingType: ContractingType;
  status: SubcontractorStatus;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;
}

export interface SubcontractorOption {
  id: string;
  companyName: string;
  contractingType: ContractingType;
}

export const subcontractorsApi = {
  ...createResourceApi<Subcontractor>('/subcontractors'),
  options: () => apiClient.get('/subcontractors/options').then((r) => r.data.data as SubcontractorOption[]),
};

export type AdditionalAmountType = 'OT' | 'EXTRA_HOURS' | 'EXTRA_KMS' | 'OTHERS';
export const ADDITIONAL_AMOUNT_TYPE_OPTIONS: { value: AdditionalAmountType; label: string }[] = [
  { value: 'OT', label: 'OT' },
  { value: 'EXTRA_HOURS', label: 'Extra Hours' },
  { value: 'EXTRA_KMS', label: 'Extra KMs' },
  { value: 'OTHERS', label: 'Others' },
];

export type TdsCalculationMode = 'AUTO' | 'MANUAL';

export const TDS_PERCENTAGE_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/// Transaction-level status — PROCESSED (in progress) vs PAID (settled);
/// distinct from SubcontractorBillPaymentStatus below, which is the
/// bill-level derived status.
export type SubcontractorTransactionStatus = 'PROCESSED' | 'PAID';
export const TRANSACTION_STATUS_OPTIONS: { value: SubcontractorTransactionStatus; label: string }[] = [
  { value: 'PROCESSED', label: 'Processed' },
  { value: 'PAID', label: 'Paid' },
];

export interface SubcontractorPaymentTransaction {
  id: string;
  billId: string;
  paymentDate: string;
  amountProcessed: number;
  gstAmountProcessed: number;
  tdsAmountDeducted: number;
  paymentReference?: string | null;
  remarks?: string | null;
  status: SubcontractorTransactionStatus;
  bankAccountId?: string | null;
  bankAccount?: { id: string; bankName: string; accountType: string; accountNumber: string } | null;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;
}

/// Bill-level derived payment status — PENDING (nothing paid), PARTIALLY_PAID
/// or PAID (cumulative Paid amount reaches the Net Payable Amount).
export type SubcontractorBillPaymentStatus = 'PENDING' | 'PARTIALLY_PAID' | 'PAID';
export const SUBCONTRACTOR_BILL_STATUS_OPTIONS: { value: SubcontractorBillPaymentStatus; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
  { value: 'PAID', label: 'Paid' },
];

export interface SubcontractorBill {
  id: string;
  projectId: string;
  subcontractorId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null };
  subcontractor?: { id: string; companyName: string; contractingType: ContractingType };
  billingMonth: number;
  billingYear: number;
  invoiceNumber: string;
  invoiceDate: string;
  foraysWoNumber?: string | null;
  basicAmount: number;
  additionalAmount: number;
  additionalAmountType?: AdditionalAmountType | null;
  gstAmount: number;
  tdsPercentage?: number | null;
  tdsSection?: string | null;
  tdsAmount: number;
  tdsCalculationMode: TdsCalculationMode;
  tollAmount: number;
  grossBillAmount: number;
  netPayableAmount: number;
  remarks?: string | null;
  payments?: SubcontractorPaymentTransaction[];
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;

  // Server-computed, derived fresh on every read — never stored.
  totalPaidAmount?: number;
  totalPaidGstAmount?: number;
  totalPaidTdsAmount?: number;
  totalProcessedAmount?: number;
  totalProcessedGstAmount?: number;
  totalProcessedTdsAmount?: number;
  outstandingAmount?: number;
  remainingGstBalance?: number;
  remainingTdsBalance?: number;
  paymentStatus?: SubcontractorBillPaymentStatus;
  dueDate?: string;
  isOverdue?: boolean;
}

export interface SubcontractorBillInput {
  projectId: string;
  subcontractorId: string;
  billingMonth: number;
  billingYear: number;
  invoiceNumber: string;
  invoiceDate: string;
  foraysWoNumber?: string;
  basicAmount: number;
  additionalAmount?: number;
  additionalAmountType?: AdditionalAmountType;
  gstAmount?: number;
  tdsPercentage?: number;
  tdsSection?: string;
  tdsAmount?: number;
  tdsCalculationMode?: TdsCalculationMode;
  tollAmount?: number;
  remarks?: string;
}

export type SubcontractorBillUpdateInput = Partial<SubcontractorBillInput>;

export interface PaymentTransactionInput {
  paymentDate: string;
  amountProcessed?: number;
  gstAmountProcessed?: number;
  tdsAmountDeducted?: number;
  paymentReference?: string;
  remarks?: string;
  status?: SubcontractorTransactionStatus;
  bankAccountId?: string;
}

export interface SubcontractorBillFilters {
  projectId?: string;
  subcontractorId?: string;
  billingMonth?: number;
  billingYear?: number;
  invoiceNumber?: string;
  paymentStatus?: SubcontractorBillPaymentStatus;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface SubcontractorBillTotals {
  totalBills: number;
  totalBasicAmount: number;
  totalAdditionalAmount: number;
  totalGstAmount: number;
  totalTollAmount: number;
  totalTdsAmount: number;
  totalGrossBillAmount: number;
  totalNetPayableAmount: number;
  totalAmountPaid: number;
  totalOutstandingAmount: number;
}

export interface SubcontractorPaymentDueFilters {
  projectId?: string;
  subcontractorId?: string;
  billingMonth?: number;
  billingYear?: number;
  page?: number;
  pageSize?: number;
}

export const subcontractorPaymentsApi = {
  list: (params?: SubcontractorBillFilters) =>
    apiClient
      .get('/subcontractor-payments', { params })
      .then((r) => r.data as { data: SubcontractorBill[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  totals: (params?: SubcontractorBillFilters) =>
    apiClient.get('/subcontractor-payments/totals', { params }).then((r) => r.data.data as SubcontractorBillTotals),
  get: (id: string) => apiClient.get(`/subcontractor-payments/${id}`).then((r) => r.data.data as SubcontractorBill),
  create: (payload: SubcontractorBillInput) => apiClient.post('/subcontractor-payments', payload).then((r) => r.data.data as SubcontractorBill),
  update: (id: string, payload: SubcontractorBillUpdateInput) =>
    apiClient.put(`/subcontractor-payments/${id}`, payload).then((r) => r.data.data as SubcontractorBill),
  remove: (id: string) => apiClient.delete(`/subcontractor-payments/${id}`).then(() => undefined),
  addPayment: (billId: string, payload: PaymentTransactionInput) =>
    apiClient.post(`/subcontractor-payments/${billId}/payments`, payload).then((r) => r.data.data as SubcontractorBill),
  updatePayment: (paymentId: string, payload: Partial<PaymentTransactionInput>) =>
    apiClient.patch(`/subcontractor-payments/payments/${paymentId}`, payload).then((r) => r.data.data as SubcontractorBill),
  removePayment: (paymentId: string) =>
    apiClient.delete(`/subcontractor-payments/payments/${paymentId}`).then((r) => r.data.data as SubcontractorBill),
  paymentDue: (params?: SubcontractorPaymentDueFilters) =>
    apiClient
      .get('/subcontractor-payments/payment-due', { params })
      .then((r) => r.data as { data: SubcontractorBill[]; meta: { total: number; page: number; pageSize: number; totalPages: number; totalOutstanding: number } }),
};

// ─────────────────────────────────────────────────────────────────────────
// BANK ACCOUNTS
// ─────────────────────────────────────────────────────────────────────────

export type BankAccountType = 'OD' | 'CURRENT' | 'CC';
export const BANK_ACCOUNT_TYPE_OPTIONS: { value: BankAccountType; label: string }[] = [
  { value: 'OD', label: 'OD' },
  { value: 'CURRENT', label: 'Current' },
  { value: 'CC', label: 'CC' },
];

export type BankAccountStatus = 'ACTIVE' | 'INACTIVE';

export interface BankAccount {
  id: string;
  bankName: string;
  accountHolderName: string;
  accountType: BankAccountType;
  accountNumber: string;
  branchName?: string | null;
  ifscCode?: string | null;
  openingBalance: number;
  openingBalanceDate: string;
  status: BankAccountStatus;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;
}

export interface BankAccountOption {
  id: string;
  bankName: string;
  accountType: BankAccountType;
  accountNumber: string;
}

export interface BankAccountInput {
  bankName: string;
  accountHolderName: string;
  accountType: BankAccountType;
  accountNumber: string;
  branchName?: string;
  ifscCode?: string;
  openingBalance?: number;
  openingBalanceDate: string;
  status?: BankAccountStatus;
}

export const bankAccountsApi = {
  list: (status?: BankAccountStatus) => apiClient.get('/bank-accounts', { params: { status } }).then((r) => r.data.data as BankAccount[]),
  options: () => apiClient.get('/bank-accounts/options').then((r) => r.data.data as BankAccountOption[]),
  get: (id: string) => apiClient.get(`/bank-accounts/${id}`).then((r) => r.data.data as BankAccount),
  create: (payload: BankAccountInput) => apiClient.post('/bank-accounts', payload).then((r) => r.data.data as BankAccount),
  update: (id: string, payload: Partial<BankAccountInput>) => apiClient.put(`/bank-accounts/${id}`, payload).then((r) => r.data.data as BankAccount),
};

export type BankTransactionType = 'RECEIPT' | 'PAYMENT' | 'TRANSFER';
export type BankEntryType = 'AUTOMATIC' | 'MANUAL';
export type BankTransactionStatus = 'ACTIVE' | 'VOIDED';
export type BankSourceModule = 'BILLING_STATUS' | 'SUBCONTRACTOR_PAYMENTS' | 'ADVANCES' | 'WAGES' | 'SITE_ACCOUNTS' | 'MANUAL' | 'TRANSFER';
export const SOURCE_MODULE_OPTIONS: { value: BankSourceModule; label: string }[] = [
  { value: 'BILLING_STATUS', label: 'Billing Status' },
  { value: 'SUBCONTRACTOR_PAYMENTS', label: 'Subcontractor Payments' },
  { value: 'ADVANCES', label: 'Advances' },
  { value: 'WAGES', label: 'Wages' },
  { value: 'SITE_ACCOUNTS', label: 'Site Accounts' },
  { value: 'MANUAL', label: 'Manual Entry' },
  { value: 'TRANSFER', label: 'Internal Transfer' },
];

export interface BankTransaction {
  id: string;
  transactionDate: string;
  bankAccountId: string;
  bankAccount?: { id: string; bankName: string; accountType: BankAccountType; accountNumber: string };
  transactionType: BankTransactionType;
  projectId?: string | null;
  project?: { id: string; projectName: string; projectNumber?: string | null } | null;
  description: string;
  remarks?: string | null;
  originalAmount: number;
  modifiedAmount?: number | null;
  effectiveAmount: number;
  sourceModule: BankSourceModule;
  sourceRecordId?: string | null;
  transferGroupId?: string | null;
  entryType: BankEntryType;
  status: BankTransactionStatus;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;
}

export interface BankTransactionFilters {
  month?: number;
  year?: number;
  projectId?: string;
  accountType?: BankAccountType;
  bankAccountId?: string;
  description?: string;
  sourceModule?: BankSourceModule;
  page?: number;
  pageSize?: number;
}

export interface UpdateTransactionInput {
  description?: string;
  remarks?: string;
  amount?: number;
  transactionDate?: string;
  bankAccountId?: string;
  projectId?: string | null;
}

export interface ManualTransactionInput {
  transactionDate: string;
  bankAccountId: string;
  transactionType: 'RECEIPT' | 'PAYMENT';
  projectId?: string;
  description: string;
  remarks?: string;
  amount: number;
}

export interface TransferInput {
  transactionDate: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  description?: string;
  remarks?: string;
}

type BankTxListResponse = { data: BankTransaction[]; meta: { total: number; page: number; pageSize: number; totalPages: number; totalAmount: number } };

export const bankTransactionsApi = {
  listReceipts: (params?: BankTransactionFilters) => apiClient.get('/bank-transactions/receipts', { params }).then((r) => r.data as BankTxListResponse),
  listPayments: (params?: BankTransactionFilters) => apiClient.get('/bank-transactions/payments', { params }).then((r) => r.data as BankTxListResponse),
  get: (id: string) => apiClient.get(`/bank-transactions/${id}`).then((r) => r.data.data as BankTransaction),
  update: (id: string, payload: UpdateTransactionInput) => apiClient.put(`/bank-transactions/${id}`, payload).then((r) => r.data.data as BankTransaction),
  createManual: (payload: ManualTransactionInput) => apiClient.post('/bank-transactions/manual', payload).then((r) => r.data.data as BankTransaction),
  removeManual: (id: string) => apiClient.delete(`/bank-transactions/${id}`).then(() => undefined),
  createTransfer: (payload: TransferInput) =>
    apiClient.post('/bank-transactions/transfer', payload).then((r) => r.data.data as { debit: BankTransaction; credit: BankTransaction }),
};

export type BankReconciliationStatus = 'RECONCILED' | 'RECONCILIATION_REQUIRED';

export interface GenerateReconciliationStatementInput {
  bankAccountId: string; // or 'BOTH'
  periodFrom: string;
  periodTo: string;
}

export interface ReconciliationAccountStatement {
  bankAccount: { id: string; bankName: string; accountType: BankAccountType; accountNumber: string };
  openingBalance: number;
  totalReceipts: number;
  totalPayments: number;
  netTransfers: number;
  closingBookBalance: number;
  receipts: BankTransaction[];
  payments: BankTransaction[];
}

export interface GeneratedReconciliationStatement extends ReconciliationAccountStatement {
  combined: boolean;
  accounts: ReconciliationAccountStatement[];
}

export interface SaveReconciliationInput {
  bankAccountId: string; // single account only, not 'BOTH'
  periodFrom: string;
  periodTo: string;
  bankStatementBalance: number;
  bankStatementDate?: string;
  bankStatementRemarks?: string;
  remarks?: string;
}

export interface BankReconciliation {
  id: string;
  bankAccountId: string;
  bankAccount?: { id: string; bankName: string; accountType: BankAccountType; accountNumber: string };
  periodFrom: string;
  periodTo: string;
  openingBalance: number;
  totalReceipts: number;
  totalPayments: number;
  closingBookBalance: number;
  bankStatementBalance: number;
  bankStatementDate?: string | null;
  bankStatementRemarks?: string | null;
  reconciliationDifference: number;
  reconciliationStatus: BankReconciliationStatus;
  remarks?: string | null;
  reconciledBy?: { id: string; name: string } | null;
  reconciledAt: string;
}

export const bankReconciliationApi = {
  generate: (payload: GenerateReconciliationStatementInput) =>
    apiClient.post('/bank-reconciliation/generate', payload).then((r) => r.data.data as GeneratedReconciliationStatement),
  save: (payload: SaveReconciliationInput) => apiClient.post('/bank-reconciliation/save', payload).then((r) => r.data.data as BankReconciliation),
  history: (params?: { bankAccountId?: string; page?: number; pageSize?: number }) =>
    apiClient
      .get('/bank-reconciliation/history', { params })
      .then((r) => r.data as { data: BankReconciliation[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
};

// ─────────────────────────────────────────────────────────────────────────
// GST MANAGEMENT — Settings (Registrations + Heads)
// ─────────────────────────────────────────────────────────────────────────

export type GstHeadCategory = 'INPUT' | 'OUTPUT';
export type GstTaxType = 'CGST' | 'SGST' | 'IGST' | 'CESS';

export interface GstRegistration {
  id: string;
  gstin: string;
  legalName: string;
  tradeName?: string | null;
  stateName: string;
  stateCode: string;
  isDefault: boolean;
  active: boolean;
  createdBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface GstRegistrationInput {
  gstin: string;
  legalName: string;
  tradeName?: string;
  stateName: string;
  stateCode: string;
  isDefault?: boolean;
  active?: boolean;
}

export interface GstHead {
  id: string;
  name: string;
  description?: string | null;
  category: GstHeadCategory;
  taxType: GstTaxType;
  active: boolean;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface GstHeadInput {
  name: string;
  description?: string;
  category: GstHeadCategory;
  taxType: GstTaxType;
}

export const gstSettingsApi = {
  listRegistrations: (activeOnly?: boolean) =>
    apiClient.get('/gst/registrations', { params: activeOnly ? { activeOnly: 'true' } : undefined }).then((r) => r.data.data as GstRegistration[]),
  getRegistration: (id: string) => apiClient.get(`/gst/registrations/${id}`).then((r) => r.data.data as GstRegistration),
  createRegistration: (payload: GstRegistrationInput) =>
    apiClient.post('/gst/registrations', payload).then((r) => r.data.data as GstRegistration),
  updateRegistration: (id: string, payload: Partial<GstRegistrationInput>) =>
    apiClient.put(`/gst/registrations/${id}`, payload).then((r) => r.data.data as GstRegistration),

  listHeads: (params?: { category?: GstHeadCategory; activeOnly?: boolean }) =>
    apiClient.get('/gst/heads', { params: { ...params, activeOnly: params?.activeOnly ? 'true' : undefined } }).then((r) => r.data.data as GstHead[]),
  getHead: (id: string) => apiClient.get(`/gst/heads/${id}`).then((r) => r.data.data as GstHead),
  createHead: (payload: GstHeadInput) => apiClient.post('/gst/heads', payload).then((r) => r.data.data as GstHead),
  updateHead: (id: string, payload: Partial<GstHeadInput>) => apiClient.put(`/gst/heads/${id}`, payload).then((r) => r.data.data as GstHead),
  deactivateHead: (id: string) => apiClient.patch(`/gst/heads/${id}/deactivate`).then((r) => r.data.data as GstHead),
  activateHead: (id: string) => apiClient.patch(`/gst/heads/${id}/activate`).then((r) => r.data.data as GstHead),
};

// ─────────────────────────────────────────────────────────────────────────
// GST MANAGEMENT — Output GST (Sales) register
// ─────────────────────────────────────────────────────────────────────────

export type GstSalesSourceType = 'AUTO_BILLING' | 'MANUAL' | 'EXCEL_IMPORT';
export type GstTransactionStatus = 'ACTIVE' | 'CANCELLED_AT_SOURCE';

export interface GstSalesTransaction {
  id: string;
  registrationId: string;
  registration?: { id: string; gstin: string; legalName: string };
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null };
  costCodeId?: string | null;
  costCode?: { id: string; code: string; name: string } | null;
  gstMonth: number;
  gstYear: number;
  sourceType: GstSalesSourceType;
  sourceBillingItemId?: string | null;
  status: GstTransactionStatus;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  customerName?: string | null;
  customerGstin?: string | null;
  placeOfSupply?: string | null;
  description?: string | null;
  taxableAmount: string | number;
  gstRate?: string | number | null;
  cgstAmount: string | number;
  sgstAmount: string | number;
  igstAmount: string | number;
  totalGstAmount: string | number;
  invoiceTotal: string | number;
  remarks?: string | null;
  supportingDocUrl?: string | null;
  createdAt: string;
}

export interface GstSalesInput {
  registrationId: string;
  projectId: string;
  costCodeId?: string;
  invoiceNumber: string;
  invoiceDate: string;
  customerName?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  description?: string;
  taxableAmount: number;
  gstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  remarks?: string;
  supportingDocUrl?: string;
}

export interface GstSalesFilters {
  registrationId?: string;
  projectId?: string;
  costCodeId?: string;
  gstMonth?: number;
  gstYear?: number;
  sourceType?: GstSalesSourceType;
  status?: GstTransactionStatus;
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface GstSyncResult {
  batchId: string;
  total: number;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  cancelledAtSource: number;
}

export const gstSalesApi = {
  list: (filters?: GstSalesFilters) =>
    apiClient.get('/gst/sales', { params: filters }).then((r) => r.data as { data: GstSalesTransaction[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  get: (id: string) => apiClient.get(`/gst/sales/${id}`).then((r) => r.data.data as GstSalesTransaction),
  create: (payload: GstSalesInput) => apiClient.post('/gst/sales', payload).then((r) => r.data.data as GstSalesTransaction),
  update: (id: string, payload: Partial<GstSalesInput>) => apiClient.put(`/gst/sales/${id}`, payload).then((r) => r.data.data as GstSalesTransaction),
  updateReview: (id: string, payload: { remarks?: string; supportingDocUrl?: string }) =>
    apiClient.patch(`/gst/sales/${id}/review`, payload).then((r) => r.data.data as GstSalesTransaction),
  remove: (id: string) => apiClient.delete(`/gst/sales/${id}`),
  sync: (registrationId: string) => apiClient.post('/gst/sales/sync', { registrationId }).then((r) => r.data.data as GstSyncResult),
  bulkImport: (payload: { registrationId: string; fileName: string; rows: GstBulkSalesRow[] }) =>
    apiClient.post('/gst/sales/bulk-import', payload).then((r) => r.data.data as GstBulkImportResult),
  importHistory: (registrationId?: string) =>
    apiClient.get('/gst/sales/import-history', { params: { registrationId } }).then((r) => r.data.data as GstImportBatchRecord[]),
};

export interface GstBulkSalesRow {
  rowNumber: number;
  projectId: string;
  costCodeId?: string;
  invoiceNumber: string;
  invoiceDate: string;
  customerName?: string;
  customerGstin?: string;
  placeOfSupply?: string;
  description?: string;
  taxableAmount: number;
  gstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  remarks?: string;
}

export interface GstBulkPurchaseRow {
  rowNumber: number;
  projectId: string;
  costCodeId?: string;
  purchaseCategory: string;
  supplierName: string;
  supplierGstin?: string;
  supplierInvoiceNumber?: string;
  supplierInvoiceDate?: string;
  description?: string;
  taxableAmount: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  itcEligibility?: string;
  rcmApplicable?: boolean;
  remarks?: string;
}

export interface GstBulkImportFailure {
  rowNumber: number;
  reason: string;
}

export interface GstBulkImportResult {
  batchId: string;
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  failures: GstBulkImportFailure[];
}

export interface GstImportBatchRecord {
  id: string;
  module: 'SALES' | 'PURCHASE' | 'GSTR2B';
  fileName: string;
  registrationId?: string | null;
  totalRows: number;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  importedBy?: { id: string; name: string };
  importedAt: string;
}

// ─────────────────────────────────────────────────────────────────────────
// GST MANAGEMENT — Input GST (Purchases) register
// ─────────────────────────────────────────────────────────────────────────

export type GstPurchaseSourceType = 'AUTO_GRN' | 'AUTO_SUBCONTRACTOR' | 'MANUAL' | 'EXCEL_IMPORT';
export type GstPurchaseCategory = 'MATERIAL' | 'SERVICE' | 'SUBCONTRACTOR' | 'OTHER';
export type GstItcEligibility = 'ELIGIBLE' | 'INELIGIBLE' | 'PARTIALLY_ELIGIBLE' | 'PENDING_VERIFICATION';
export type GstDetailsStatus = 'COMPLETE' | 'PENDING';

export interface GstPurchaseTransaction {
  id: string;
  registrationId: string;
  registration?: { id: string; gstin: string; legalName: string };
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null };
  costCodeId?: string | null;
  costCode?: { id: string; code: string; name: string } | null;
  gstMonth: number;
  gstYear: number;
  sourceType: GstPurchaseSourceType;
  sourceGrnItemId?: string | null;
  sourceSubcontractorBillId?: string | null;
  status: GstTransactionStatus;
  purchaseCategory: GstPurchaseCategory;
  supplierName?: string | null;
  supplierGstin?: string | null;
  supplierInvoiceNumber?: string | null;
  supplierInvoiceDate?: string | null;
  description?: string | null;
  taxableAmount: string | number;
  gstRate?: string | number | null;
  cgstAmount: string | number;
  sgstAmount: string | number;
  igstAmount: string | number;
  totalGstAmount: string | number;
  invoiceTotal: string | number;
  tdsAmount?: string | number | null;
  itcEligibility: GstItcEligibility;
  rcmApplicable: boolean;
  gstDetailsStatus: GstDetailsStatus;
  remarks?: string | null;
  supportingDocUrl?: string | null;
  createdAt: string;
}

export interface GstPurchaseInput {
  registrationId: string;
  projectId: string;
  costCodeId?: string;
  purchaseCategory: GstPurchaseCategory;
  supplierName: string;
  supplierGstin?: string;
  supplierInvoiceNumber?: string;
  supplierInvoiceDate?: string;
  description?: string;
  taxableAmount: number;
  gstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  tdsAmount?: number;
  itcEligibility?: GstItcEligibility;
  rcmApplicable?: boolean;
  remarks?: string;
  supportingDocUrl?: string;
}

export interface GstPurchaseFilters {
  registrationId?: string;
  projectId?: string;
  costCodeId?: string;
  gstMonth?: number;
  gstYear?: number;
  sourceType?: GstPurchaseSourceType;
  purchaseCategory?: GstPurchaseCategory;
  itcEligibility?: GstItcEligibility;
  status?: GstTransactionStatus;
  page?: number;
  pageSize?: number;
  search?: string;
}

export const gstPurchasesApi = {
  list: (filters?: GstPurchaseFilters) =>
    apiClient.get('/gst/purchases', { params: filters }).then((r) => r.data as { data: GstPurchaseTransaction[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  get: (id: string) => apiClient.get(`/gst/purchases/${id}`).then((r) => r.data.data as GstPurchaseTransaction),
  create: (payload: GstPurchaseInput) => apiClient.post('/gst/purchases', payload).then((r) => r.data.data as GstPurchaseTransaction),
  update: (id: string, payload: Partial<GstPurchaseInput>) =>
    apiClient.put(`/gst/purchases/${id}`, payload).then((r) => r.data.data as GstPurchaseTransaction),
  updateReview: (id: string, payload: { itcEligibility?: GstItcEligibility; rcmApplicable?: boolean; remarks?: string; supportingDocUrl?: string }) =>
    apiClient.patch(`/gst/purchases/${id}/review`, payload).then((r) => r.data.data as GstPurchaseTransaction),
  remove: (id: string) => apiClient.delete(`/gst/purchases/${id}`),
  sync: (registrationId: string) =>
    apiClient.post('/gst/purchases/sync', { registrationId }).then((r) => r.data.data as { grn: GstSyncResult; subcontractor: GstSyncResult }),
  bulkImport: (payload: { registrationId: string; fileName: string; rows: GstBulkPurchaseRow[] }) =>
    apiClient.post('/gst/purchases/bulk-import', payload).then((r) => r.data.data as GstBulkImportResult),
  importHistory: (registrationId?: string) =>
    apiClient.get('/gst/purchases/import-history', { params: { registrationId } }).then((r) => r.data.data as GstImportBatchRecord[]),
};

// ─────────────────────────────────────────────────────────────────────────
// GST MANAGEMENT — Dashboard
// ─────────────────────────────────────────────────────────────────────────

export interface GstTaxHeadAmounts {
  cgst: number;
  sgst: number;
  igst: number;
}

export interface GstDashboardSetoff {
  id: string;
  version: number;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'LOCKED';
  output: GstTaxHeadAmounts;
  itcUtilised: GstTaxHeadAmounts;
  balancePayable: GstTaxHeadAmounts;
  closingItc: GstTaxHeadAmounts;
}

export interface GstDashboardPayments {
  igstPaid: number;
  cgstPaid: number;
  sgstPaid: number;
  interest: number;
  lateFees: number;
  otherAmount: number;
}

export interface GstDashboardSummary {
  filters: { registrationId: string | null; projectId: string | null; costCodeId: string | null; gstMonth: number; gstYear: number };
  output: GstTaxHeadAmounts & { taxableAmount: number; total: number };
  input: GstTaxHeadAmounts & { taxableAmount: number; total: number };
  itcByEligibility: Record<GstItcEligibility, number>;
  totalGstLiability: number;
  setoff: GstDashboardSetoff | null;
  payments: GstDashboardPayments | null;
  paymentStatus: 'FULLY_PAID' | 'PARTIALLY_PAID' | 'UNPAID' | 'NOT_APPLICABLE';
  returnFilingStatus: string;
}

export interface GstDashboardFilters {
  registrationId?: string;
  projectId?: string;
  costCodeId?: string;
  gstMonth?: number;
  gstYear?: number;
}

export const gstDashboardApi = {
  get: (filters?: GstDashboardFilters) => apiClient.get('/gst/dashboard', { params: filters }).then((r) => r.data.data as GstDashboardSummary),
};

// ─────────────────────────────────────────────────────────────────────────
// GST MANAGEMENT — Monthly Summary Report
// ─────────────────────────────────────────────────────────────────────────

export interface GstMonthlySummaryReport {
  fyStartYear: number;
  fyLabel: string;
  months: GstDashboardSummary[];
  totals: {
    outputCgst: number;
    outputSgst: number;
    outputIgst: number;
    inputCgst: number;
    inputSgst: number;
    inputIgst: number;
    totalGstLiability: number;
    balancePayable: number;
    paid: number;
  };
}

export const gstReportsApi = {
  monthlySummary: (registrationId: string, fyStartYear: number) =>
    apiClient.get('/gst/reports/monthly-summary', { params: { registrationId, fyStartYear } }).then((r) => r.data.data as GstMonthlySummaryReport),
};

// ─────────────────────────────────────────────────────────────────────────
// GST MANAGEMENT — Set-off Calculation
// ─────────────────────────────────────────────────────────────────────────

export type GstSetoffStatusType = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'LOCKED';

export interface GstSetoffMatrixRow {
  description: string;
  igst: number;
  cgst: number;
  sgst: number;
}

export interface GstSetoffCalculation {
  id: string;
  registrationId: string;
  registration?: { id: string; gstin: string; legalName: string };
  gstMonth: number;
  gstYear: number;
  version: number;
  isCurrent: boolean;
  status: GstSetoffStatusType;
  outputCgst: string | number;
  outputSgst: string | number;
  outputIgst: string | number;
  openingItcCgst: string | number;
  openingItcSgst: string | number;
  openingItcIgst: string | number;
  currentItcCgst: string | number;
  currentItcSgst: string | number;
  currentItcIgst: string | number;
  ineligibleItc: string | number;
  itcReversal: string | number;
  itcReclaim: string | number;
  setoffMatrix?: GstSetoffMatrixRow[] | null;
  balancePayableCgst: string | number;
  balancePayableSgst: string | number;
  balancePayableIgst: string | number;
  closingItcCgst: string | number;
  closingItcSgst: string | number;
  closingItcIgst: string | number;
  currentApproverId?: string | null;
  currentApprover?: { id: string; name: string; email: string } | null;
  submittedById?: string | null;
  submittedBy?: { id: string; name: string; email: string } | null;
  submittedAt?: string | null;
  approvedById?: string | null;
  approvedBy?: { id: string; name: string; email: string } | null;
  approvedAt?: string | null;
  reopenedFromId?: string | null;
  reopenReason?: string | null;
  createdBy?: { id: string; name: string; email: string };
  createdAt: string;
  approvalHistory?: ApprovalRecord[];
}

export interface GstSetoffFilters {
  registrationId?: string;
  gstMonth?: number;
  gstYear?: number;
  status?: GstSetoffStatusType;
  page?: number;
  pageSize?: number;
}

export const gstSetoffApi = {
  list: (filters?: GstSetoffFilters) =>
    apiClient.get('/gst/setoff', { params: filters }).then((r) => r.data as { data: GstSetoffCalculation[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  get: (id: string) => apiClient.get(`/gst/setoff/${id}`).then((r) => r.data.data as GstSetoffCalculation),
  approvers: () => apiClient.get('/gst/setoff/approvers').then((r) => r.data.data as ApproverOption[]),
  calculate: (registrationId: string, gstMonth: number, gstYear: number) =>
    apiClient.post('/gst/setoff/calculate', { registrationId, gstMonth, gstYear }).then((r) => r.data.data as GstSetoffCalculation),
  saveDraft: (id: string, payload: { itcReversal?: number; itcReclaim?: number }) =>
    apiClient.put(`/gst/setoff/${id}`, payload).then((r) => r.data.data as GstSetoffCalculation),
  submit: (id: string, approverId: string) => apiClient.post(`/gst/setoff/${id}/submit`, { approverId }).then((r) => r.data.data as GstSetoffCalculation),
  approve: (id: string, comments?: string) => apiClient.post(`/gst/setoff/${id}/approve`, { comments }).then((r) => r.data.data as GstSetoffCalculation),
  returnToSubmitter: (id: string, comments: string) => apiClient.post(`/gst/setoff/${id}/return`, { comments }).then((r) => r.data.data as GstSetoffCalculation),
  lock: (id: string) => apiClient.patch(`/gst/setoff/${id}/lock`).then((r) => r.data.data as GstSetoffCalculation),
  reopen: (id: string, reason: string) => apiClient.post(`/gst/setoff/${id}/reopen`, { reason }).then((r) => r.data.data as GstSetoffCalculation),
};

export interface GstPaymentRecord {
  id: string;
  registrationId: string;
  registration?: { id: string; gstin: string; legalName: string };
  gstReturnMonth: number;
  gstReturnYear: number;
  paymentDate: string;
  challanNumber?: string | null;
  igstPaid: string | number;
  cgstPaid: string | number;
  sgstPaid: string | number;
  interest: string | number;
  lateFees: string | number;
  otherAmount: string | number;
  proofUrl?: string | null;
  remarks?: string | null;
  createdBy?: { id: string; name: string };
  createdAt: string;
}

export interface GstPaymentInput {
  registrationId: string;
  gstReturnMonth: number;
  gstReturnYear: number;
  paymentDate: string;
  challanNumber?: string;
  igstPaid?: number;
  cgstPaid?: number;
  sgstPaid?: number;
  interest?: number;
  lateFees?: number;
  otherAmount?: number;
  proofUrl?: string;
  remarks?: string;
}

export interface GstPaymentFilters {
  registrationId?: string;
  gstReturnMonth?: number;
  gstReturnYear?: number;
  page?: number;
  pageSize?: number;
}

export interface GstPaymentSummary {
  setoffStatus: GstSetoffStatusType | null;
  liability: { igst: number; cgst: number; sgst: number; total: number };
  paid: { igst: number; cgst: number; sgst: number; interest: number; lateFees: number; otherAmount: number; total: number };
  outstanding: { igst: number; cgst: number; sgst: number; total: number };
}

export const gstPaymentsApi = {
  ...createResourceApi<GstPaymentRecord>('/gst/payments'),
  list: (filters?: GstPaymentFilters) =>
    apiClient.get('/gst/payments', { params: filters }).then((r) => r.data as { data: GstPaymentRecord[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  summary: (registrationId: string, gstReturnMonth: number, gstReturnYear: number) =>
    apiClient.get('/gst/payments/summary', { params: { registrationId, gstReturnMonth, gstReturnYear } }).then((r) => r.data.data as GstPaymentSummary),
};

export type GstMatchStatusType =
  | 'MATCHED'
  | 'MISSING_IN_GSTR2B'
  | 'MISSING_IN_HR_APP'
  | 'AMOUNT_MISMATCH'
  | 'INVOICE_NUMBER_MISMATCH'
  | 'DUPLICATE_INVOICE'
  | 'PENDING_VERIFICATION';

export interface GstReconciliationRecord {
  id: string;
  registrationId: string;
  registration?: { id: string; gstin: string; legalName: string };
  gstMonth: number;
  gstYear: number;
  purchaseTransactionId?: string | null;
  purchaseTransaction?: {
    id: string;
    supplierName?: string | null;
    supplierGstin?: string | null;
    supplierInvoiceNumber?: string | null;
    supplierInvoiceDate?: string | null;
    taxableAmount: string | number;
    cgstAmount: string | number;
    sgstAmount: string | number;
    igstAmount: string | number;
    itcEligibility: string;
    project?: { id: string; projectName: string };
  } | null;
  gstr2bSupplierGstin?: string | null;
  gstr2bInvoiceNumber?: string | null;
  gstr2bInvoiceDate?: string | null;
  gstr2bTaxableAmount?: string | number | null;
  gstr2bCgstAmount?: string | number | null;
  gstr2bSgstAmount?: string | number | null;
  gstr2bIgstAmount?: string | number | null;
  matchStatus: GstMatchStatusType;
  importBatchId?: string | null;
  verifiedById?: string | null;
  verifiedBy?: { id: string; name: string } | null;
  verifiedAt?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface GstReconciliationFilters {
  registrationId?: string;
  gstMonth?: number;
  gstYear?: number;
  matchStatus?: GstMatchStatusType;
  page?: number;
  pageSize?: number;
}

export interface Gstr2bImportRow {
  supplierGstin?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
}

export interface GstReconciliationImportResult {
  batchId: string;
  totalRows: number;
  matched: number;
  amountMismatch: number;
  invoiceMismatch: number;
  missingInHrApp: number;
  missingInGstr2b: number;
  duplicate: number;
}

export const gstReconciliationApi = {
  list: (filters?: GstReconciliationFilters) =>
    apiClient
      .get('/gst/reconciliation', { params: filters })
      .then((r) => r.data as { data: GstReconciliationRecord[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  summary: (registrationId: string, gstMonth: number, gstYear: number) =>
    apiClient.get('/gst/reconciliation/summary', { params: { registrationId, gstMonth, gstYear } }).then((r) => r.data.data as Record<string, number>),
  import: (payload: { registrationId: string; gstMonth: number; gstYear: number; fileName: string; rows: Gstr2bImportRow[] }) =>
    apiClient.post('/gst/reconciliation/import', payload).then((r) => r.data.data as GstReconciliationImportResult),
  verify: (id: string, payload: { matchStatus?: GstMatchStatusType; itcEligibility?: string; remarks?: string }) =>
    apiClient.patch(`/gst/reconciliation/${id}/verify`, payload).then((r) => r.data.data as GstReconciliationRecord),
};

// ─────────────────────────────────────────────────────────────────────────
// TDS MANAGEMENT — TDS Receivable (TDS on Sales)
// ─────────────────────────────────────────────────────────────────────────

export type TdsSourceTypeValue = 'AUTO_BILLING_PAYMENT' | 'AUTO_VENDOR_PAYMENT' | 'AUTO_SUBCONTRACTOR_PAYMENT' | 'MANUAL' | 'EXCEL_IMPORT';
export type TdsTransactionStatusValue = 'ACTIVE' | 'CANCELLED_AT_SOURCE';
export type TdsReconciliationStatusValue = 'NOT_RECONCILED' | 'PARTIALLY_RECONCILED' | 'RECONCILED';

export interface TdsReceivable {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null };
  sourceType: TdsSourceTypeValue;
  sourceBillingPaymentId?: string | null;
  status: TdsTransactionStatusValue;
  customerName: string;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  invoiceAmount: string | number;
  paymentReceived: string | number;
  tdsSection?: string | null;
  tdsPercentage?: string | number | null;
  tdsDeductedAmount: string | number;
  paymentDate?: string | null;
  financialYear: number;
  reconciliationStatus: TdsReconciliationStatusValue;
  remarks?: string | null;
  createdAt: string;
}

export interface TdsReceivableInput {
  projectId: string;
  customerName: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  invoiceAmount?: number;
  paymentReceived?: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsDeductedAmount?: number;
  paymentDate?: string;
  remarks?: string;
}

export interface TdsReceivableFilters {
  projectId?: string;
  financialYear?: number;
  reconciliationStatus?: TdsReconciliationStatusValue;
  sourceType?: TdsSourceTypeValue;
  status?: TdsTransactionStatusValue;
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface TdsSyncResult {
  batchId: string;
  total: number;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  cancelledAtSource: number;
}

export interface TdsBulkImportRow {
  rowNumber: number;
  projectId: string;
  customerName: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  invoiceAmount?: number;
  paymentReceived?: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsDeductedAmount?: number;
  paymentDate?: string;
  remarks?: string;
}

export interface TdsBulkImportFailure {
  rowNumber: number;
  reason: string;
}

export interface TdsBulkImportResult {
  batchId: string;
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  failures: TdsBulkImportFailure[];
}

export interface TdsImportBatchRecord {
  id: string;
  module: 'RECEIVABLE' | 'PAYABLE' | 'FORM_26AS';
  fileName: string;
  financialYear?: number | null;
  totalRows: number;
  imported: number;
  updated: number;
  skipped: number;
  failed: number;
  importedBy?: { id: string; name: string };
  importedAt: string;
}

export const tdsReceivableApi = {
  list: (filters?: TdsReceivableFilters) =>
    apiClient
      .get('/tds/receivable', { params: filters })
      .then((r) => r.data as { data: TdsReceivable[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  get: (id: string) => apiClient.get(`/tds/receivable/${id}`).then((r) => r.data.data as TdsReceivable),
  create: (payload: TdsReceivableInput) => apiClient.post('/tds/receivable', payload).then((r) => r.data.data as TdsReceivable),
  update: (id: string, payload: Partial<TdsReceivableInput>) => apiClient.put(`/tds/receivable/${id}`, payload).then((r) => r.data.data as TdsReceivable),
  updateReview: (id: string, payload: { tdsSection?: string; tdsPercentage?: number; remarks?: string }) =>
    apiClient.patch(`/tds/receivable/${id}/review`, payload).then((r) => r.data.data as TdsReceivable),
  updateReconciliationStatus: (id: string, payload: { reconciliationStatus: TdsReconciliationStatusValue; remarks?: string }) =>
    apiClient.patch(`/tds/receivable/${id}/reconciliation-status`, payload).then((r) => r.data.data as TdsReceivable),
  remove: (id: string) => apiClient.delete(`/tds/receivable/${id}`),
  sync: () => apiClient.post('/tds/receivable/sync').then((r) => r.data.data as TdsSyncResult),
  bulkImport: (payload: { fileName: string; rows: TdsBulkImportRow[] }) =>
    apiClient.post('/tds/receivable/bulk-import', payload).then((r) => r.data.data as TdsBulkImportResult),
  importHistory: () => apiClient.get('/tds/receivable/import-history').then((r) => r.data.data as TdsImportBatchRecord[]),
};

// ─────────────────────────────────────────────────────────────────────────
// TDS MANAGEMENT — Vendor Bills & Payments (minimal invoice/payment tracker
// feeding TDS Payable's automatic outstanding-balance adjustment, since no
// Vendor Payment Entry feature existed before this module)
// ─────────────────────────────────────────────────────────────────────────

export type VendorPaymentStatusValue = 'PROCESSED' | 'PAID';
export const VENDOR_TRANSACTION_STATUS_OPTIONS: { value: VendorPaymentStatusValue; label: string }[] = [
  { value: 'PROCESSED', label: 'Processed' },
  { value: 'PAID', label: 'Paid' },
];

export type VendorBillPaymentStatus = 'PENDING' | 'PARTIALLY_PAID' | 'PAID';
export const VENDOR_BILL_STATUS_OPTIONS: { value: VendorBillPaymentStatus; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
  { value: 'PAID', label: 'Paid' },
];

export interface VendorPaymentTransaction {
  id: string;
  billId: string;
  paymentDate: string;
  amountProcessed: number;
  tdsAmountDeducted: number;
  paymentReference?: string | null;
  remarks?: string | null;
  status: VendorPaymentStatusValue;
  bankAccountId?: string | null;
  bankAccount?: { id: string; bankName: string; accountType: string; accountNumber: string } | null;
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;
}

export interface VendorBill {
  id: string;
  projectId: string;
  vendorId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null };
  vendor?: { id: string; name: string };
  invoiceNumber: string;
  invoiceDate: string;
  invoiceAmount: number;
  tdsSection?: string | null;
  tdsPercentage?: number | null;
  tdsAmount: number;
  tdsCalculationMode: TdsCalculationMode;
  netPayableAmount: number;
  financialYear: number;
  remarks?: string | null;
  payments?: VendorPaymentTransaction[];
  createdBy?: { id: string; name: string } | null;
  updatedBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;

  // Server-computed, derived fresh on every read — never stored. This is
  // what makes "TDS automatically reduces outstanding payable" hold by
  // construction: outstandingAmount = netPayableAmount (invoiceAmount minus
  // TDS already) - sum(PAID payments).
  totalPaidAmount?: number;
  totalProcessedAmount?: number;
  totalPaidTdsAmount?: number;
  outstandingAmount?: number;
  paymentStatus?: VendorBillPaymentStatus;
}

export interface VendorBillInput {
  projectId: string;
  vendorId: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceAmount: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsAmount?: number;
  tdsCalculationMode?: TdsCalculationMode;
  remarks?: string;
}

export type VendorBillUpdateInput = Partial<VendorBillInput>;

export interface VendorPaymentTransactionInput {
  paymentDate: string;
  amountProcessed?: number;
  tdsAmountDeducted?: number;
  paymentReference?: string;
  remarks?: string;
  status?: VendorPaymentStatusValue;
  bankAccountId?: string;
}

export interface VendorBillFilters {
  projectId?: string;
  vendorId?: string;
  financialYear?: number;
  invoiceNumber?: string;
  paymentStatus?: VendorBillPaymentStatus;
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface VendorBillTotals {
  totalBills: number;
  totalInvoiceAmount: number;
  totalTdsAmount: number;
  totalNetPayableAmount: number;
  totalAmountPaid: number;
  totalOutstandingAmount: number;
}

export const vendorPaymentsApi = {
  list: (params?: VendorBillFilters) =>
    apiClient
      .get('/tds/vendor-bills', { params })
      .then((r) => r.data as { data: VendorBill[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  totals: (params?: VendorBillFilters) => apiClient.get('/tds/vendor-bills/totals', { params }).then((r) => r.data.data as VendorBillTotals),
  get: (id: string) => apiClient.get(`/tds/vendor-bills/${id}`).then((r) => r.data.data as VendorBill),
  create: (payload: VendorBillInput) => apiClient.post('/tds/vendor-bills', payload).then((r) => r.data.data as VendorBill),
  update: (id: string, payload: VendorBillUpdateInput) => apiClient.put(`/tds/vendor-bills/${id}`, payload).then((r) => r.data.data as VendorBill),
  remove: (id: string) => apiClient.delete(`/tds/vendor-bills/${id}`).then(() => undefined),
  addPayment: (billId: string, payload: VendorPaymentTransactionInput) =>
    apiClient.post(`/tds/vendor-bills/${billId}/payments`, payload).then((r) => r.data.data as VendorBill),
  updatePayment: (paymentId: string, payload: Partial<VendorPaymentTransactionInput>) =>
    apiClient.patch(`/tds/vendor-bills/payments/${paymentId}`, payload).then((r) => r.data.data as VendorBill),
  removePayment: (paymentId: string) => apiClient.delete(`/tds/vendor-bills/payments/${paymentId}`).then((r) => r.data.data as VendorBill),
};

// ─────────────────────────────────────────────────────────────────────────
// TDS MANAGEMENT — TDS Payable (TDS deducted from Vendors & Subcontractors)
// ─────────────────────────────────────────────────────────────────────────

export type TdsPartyTypeValue = 'CUSTOMER' | 'VENDOR' | 'SUBCONTRACTOR';
export const TDS_PAYABLE_PARTY_TYPE_OPTIONS: { value: 'VENDOR' | 'SUBCONTRACTOR'; label: string }[] = [
  { value: 'VENDOR', label: 'Vendor' },
  { value: 'SUBCONTRACTOR', label: 'Subcontractor' },
];

export interface TdsPayable {
  id: string;
  projectId: string;
  project?: { id: string; projectName: string; projectNumber?: string | null };
  partyType: TdsPartyTypeValue;
  partyName: string;
  sourceType: TdsSourceTypeValue;
  sourceVendorBillId?: string | null;
  sourceSubcontractorBillId?: string | null;
  status: TdsTransactionStatusValue;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  invoiceAmount: string | number;
  tdsSection?: string | null;
  tdsPercentage?: string | number | null;
  tdsDeductedAmount: string | number;
  actualNetPaymentAmount: string | number;
  paymentDate?: string | null;
  financialYear: number;
  reconciliationStatus: TdsReconciliationStatusValue;
  remarks?: string | null;
  createdAt: string;
}

export interface TdsPayableInput {
  projectId: string;
  partyType: 'VENDOR' | 'SUBCONTRACTOR';
  partyName: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  invoiceAmount?: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsDeductedAmount?: number;
  actualNetPaymentAmount?: number;
  paymentDate?: string;
  remarks?: string;
}

export interface TdsPayableFilters {
  projectId?: string;
  partyType?: TdsPartyTypeValue;
  financialYear?: number;
  reconciliationStatus?: TdsReconciliationStatusValue;
  sourceType?: TdsSourceTypeValue;
  status?: TdsTransactionStatusValue;
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface TdsPayableBulkRow {
  rowNumber: number;
  projectId: string;
  partyType: 'VENDOR' | 'SUBCONTRACTOR';
  partyName: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  invoiceAmount?: number;
  tdsSection?: string;
  tdsPercentage?: number;
  tdsDeductedAmount?: number;
  actualNetPaymentAmount?: number;
  paymentDate?: string;
  remarks?: string;
}

export const tdsPayableApi = {
  list: (filters?: TdsPayableFilters) =>
    apiClient
      .get('/tds/payable', { params: filters })
      .then((r) => r.data as { data: TdsPayable[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  get: (id: string) => apiClient.get(`/tds/payable/${id}`).then((r) => r.data.data as TdsPayable),
  create: (payload: TdsPayableInput) => apiClient.post('/tds/payable', payload).then((r) => r.data.data as TdsPayable),
  update: (id: string, payload: Partial<TdsPayableInput>) => apiClient.put(`/tds/payable/${id}`, payload).then((r) => r.data.data as TdsPayable),
  updateReview: (id: string, payload: { tdsSection?: string; tdsPercentage?: number; remarks?: string }) =>
    apiClient.patch(`/tds/payable/${id}/review`, payload).then((r) => r.data.data as TdsPayable),
  updateReconciliationStatus: (id: string, payload: { reconciliationStatus: TdsReconciliationStatusValue; remarks?: string }) =>
    apiClient.patch(`/tds/payable/${id}/reconciliation-status`, payload).then((r) => r.data.data as TdsPayable),
  remove: (id: string) => apiClient.delete(`/tds/payable/${id}`),
  sync: () => apiClient.post('/tds/payable/sync').then((r) => r.data.data as TdsSyncResult),
  bulkImport: (payload: { fileName: string; rows: TdsPayableBulkRow[] }) =>
    apiClient.post('/tds/payable/bulk-import', payload).then((r) => r.data.data as TdsBulkImportResult),
  importHistory: () => apiClient.get('/tds/payable/import-history').then((r) => r.data.data as TdsImportBatchRecord[]),
};

// ─────────────────────────────────────────────────────────────────────────
// TDS MANAGEMENT — TDS Dashboard
// ─────────────────────────────────────────────────────────────────────────

export interface TdsDashboardFilters {
  projectId?: string;
  financialYear?: number;
}

export interface TdsDashboardSummary {
  financialYear: number;
  receivable: {
    totalTdsDeducted: number;
    totalInvoiceAmount: number;
    totalPaymentReceived: number;
    recordCount: number;
    reconciliation: Record<string, number>;
  };
  payable: {
    totalDeductedFromVendors: number;
    totalDeductedFromSubcontractors: number;
    totalPayableToItDept: number;
    vendorRecordCount: number;
    subcontractorRecordCount: number;
    reconciliation: Record<string, number>;
  };
  deposits: {
    totalDeposited: number;
    pendingDeposits: number;
    interest: number;
    lateFees: number;
  };
}

export const tdsDashboardApi = {
  get: (filters?: TdsDashboardFilters) => apiClient.get('/tds/dashboard', { params: filters }).then((r) => r.data.data as TdsDashboardSummary),
};

// ─────────────────────────────────────────────────────────────────────────
// TDS MANAGEMENT — TDS Deposit Register (challan-based quarterly deposits)
// ─────────────────────────────────────────────────────────────────────────

export interface TdsDepositRecord {
  id: string;
  financialYear: number;
  quarter: number;
  paymentDate: string;
  challanNumber?: string | null;
  bsrCode?: string | null;
  amountDeposited: string | number;
  interest: string | number;
  lateFees: string | number;
  proofUrl?: string | null;
  remarks?: string | null;
  createdBy?: { id: string; name: string } | null;
  createdAt: string;
}

export interface TdsDepositInput {
  financialYear: number;
  quarter: number;
  paymentDate: string;
  challanNumber?: string;
  bsrCode?: string;
  amountDeposited?: number;
  interest?: number;
  lateFees?: number;
  proofUrl?: string;
  remarks?: string;
}

export interface TdsDepositFilters {
  financialYear?: number;
  quarter?: number;
  page?: number;
  pageSize?: number;
}

export interface TdsDepositSummary {
  financialYear: number;
  quarter: number;
  liability: number;
  deposited: number;
  interest: number;
  lateFees: number;
  outstanding: number;
}

export const tdsDepositsApi = {
  list: (params?: TdsDepositFilters) =>
    apiClient
      .get('/tds/deposits', { params })
      .then((r) => r.data as { data: TdsDepositRecord[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  get: (id: string) => apiClient.get(`/tds/deposits/${id}`).then((r) => r.data.data as TdsDepositRecord),
  create: (payload: TdsDepositInput) => apiClient.post('/tds/deposits', payload).then((r) => r.data.data as TdsDepositRecord),
  update: (id: string, payload: Partial<TdsDepositInput>) => apiClient.put(`/tds/deposits/${id}`, payload).then((r) => r.data.data as TdsDepositRecord),
  remove: (id: string) => apiClient.delete(`/tds/deposits/${id}`),
  summary: (financialYear: number, quarter: number) =>
    apiClient.get('/tds/deposits/summary', { params: { financialYear, quarter } }).then((r) => r.data.data as TdsDepositSummary),
};

// ─────────────────────────────────────────────────────────────────────────
// TDS MANAGEMENT — TDS Reconciliation (Form 26AS/AIS)
// ─────────────────────────────────────────────────────────────────────────

export type TdsMatchStatusValue = 'MATCHED' | 'MISSING_IN_26AS' | 'MISSING_IN_BOOKS' | 'AMOUNT_MISMATCH' | 'DUPLICATE_ENTRY' | 'PENDING_VERIFICATION';

export interface TdsReconciliationRecord {
  id: string;
  side: TdsPartyTypeValue;
  financialYear: number;
  receivableId?: string | null;
  payableId?: string | null;
  receivable?: { id: string; customerName: string; invoiceNumber?: string | null; invoiceDate?: string | null; tdsDeductedAmount: string | number } | null;
  payable?: { id: string; partyType: TdsPartyTypeValue; partyName: string; invoiceNumber?: string | null; invoiceDate?: string | null; tdsDeductedAmount: string | number } | null;
  statementPartyName?: string | null;
  statementSection?: string | null;
  statementAmount?: string | number | null;
  statementDate?: string | null;
  matchStatus: TdsMatchStatusValue;
  verifiedBy?: { id: string; name: string } | null;
  verifiedAt?: string | null;
  remarks?: string | null;
  createdAt: string;
}

export interface TdsReconciliationFilters {
  side?: TdsPartyTypeValue;
  financialYear?: number;
  matchStatus?: TdsMatchStatusValue;
  page?: number;
  pageSize?: number;
}

export interface Form26asRow {
  partyName: string;
  section?: string;
  amount: number;
  date?: string;
}

export interface TdsReconciliationImportResult {
  batchId: string;
  totalRows: number;
  matched: number;
  amountMismatch: number;
  missingInBooks: number;
  missingIn26as: number;
  duplicate: number;
}

export interface TdsReconciliationDashboardSide {
  booksTotal: number;
  statementTotal: number;
  difference: number;
  statusCounts: Record<string, number>;
}

export interface TdsReconciliationDashboard {
  financialYear: number;
  receivable: TdsReconciliationDashboardSide;
  payable: TdsReconciliationDashboardSide;
}

export const tdsReconciliationApi = {
  list: (filters?: TdsReconciliationFilters) =>
    apiClient
      .get('/tds/reconciliation', { params: filters })
      .then((r) => r.data as { data: TdsReconciliationRecord[]; meta: { total: number; page: number; pageSize: number; totalPages: number } }),
  summary: (side: TdsPartyTypeValue, financialYear: number) =>
    apiClient.get('/tds/reconciliation/summary', { params: { side, financialYear } }).then((r) => r.data.data as Record<string, number>),
  dashboard: (financialYear: number) =>
    apiClient.get('/tds/reconciliation/dashboard', { params: { financialYear } }).then((r) => r.data.data as TdsReconciliationDashboard),
  import: (payload: { side: TdsPartyTypeValue; financialYear: number; fileName: string; rows: Form26asRow[] }) =>
    apiClient.post('/tds/reconciliation/import', payload).then((r) => r.data.data as TdsReconciliationImportResult),
  verify: (id: string, payload: { matchStatus?: TdsMatchStatusValue; remarks?: string }) =>
    apiClient.patch(`/tds/reconciliation/${id}/verify`, payload).then((r) => r.data.data as TdsReconciliationRecord),
  importHistory: () => apiClient.get('/tds/reconciliation/import-history').then((r) => r.data.data as TdsImportBatchRecord[]),
};

// ─────────────────────────────────────────────────────────────────────────
// TDS MANAGEMENT — TDS Summary & Reports
// ─────────────────────────────────────────────────────────────────────────

export interface TdsMonthWiseSummary {
  month: number;
  year: number;
  label: string;
  receivableTds: number;
  vendorTds: number;
  subcontractorTds: number;
  total: number;
}

export interface TdsPartyWiseSummary {
  partyName: string;
  partyType: TdsPartyTypeValue;
  totalTds: number;
  recordCount: number;
}

export interface TdsSectionWiseSummary {
  section: string;
  totalTds: number;
  recordCount: number;
}

export interface TdsSummaryReport {
  fyStartYear: number;
  fyLabel: string;
  assessmentYear: number;
  totals: {
    totalReceivable: number;
    totalVendor: number;
    totalSubcontractor: number;
    totalPayable: number;
    grandTotal: number;
  };
  monthWise: TdsMonthWiseSummary[];
  partyWise: TdsPartyWiseSummary[];
  sectionWise: TdsSectionWiseSummary[];
  reconciliation: {
    receivable: Record<string, number>;
    payable: Record<string, number>;
  };
}

export const tdsReportsApi = {
  summary: (fyStartYear: number, projectId?: string) =>
    apiClient.get('/tds/reports/summary', { params: { fyStartYear, projectId } }).then((r) => r.data.data as TdsSummaryReport),
};
