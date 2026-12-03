export type Role =
  | 'SUPER_ADMIN'
  | 'SITE_ADMIN'
  | 'HR_EXECUTIVE'
  | 'PROJECT_MANAGER'
  | 'FINANCE'
  | 'NORMAL_USER'
  | 'PROCUREMENT_ADMIN'
  | 'PROJECT_ENGINEER'
  | 'STORE_INCHARGE'
  | 'PURCHASE_TEAM'
  | 'ACCOUNTS'
  | 'SITE_USER'
  | 'APPROVER';

export type ModuleName =
  | 'DASHBOARD'
  | 'RECRUITMENT'
  | 'EMPLOYEES'
  | 'ATTENDANCE'
  | 'WAGES'
  | 'COMPLIANCE'
  | 'ADVANCES'
  | 'REPORTS'
  | 'SETTINGS'
  | 'USER_MANAGEMENT'
  | 'INVENTORY'
  | 'PURCHASE_REQUISITION'
  | 'PURCHASE_ORDER'
  | 'GRN'
  | 'PROCUREMENT_DASHBOARD'
  | 'BILLING_STATUS'
  | 'SITE_ACCOUNTS'
  | 'EXPENSE'
  | 'TICKETS'
  | 'ASSETS'
  | 'SUBCONTRACTORS'
  | 'BANK_ACCOUNTS'
  | 'GST_DASHBOARD'
  | 'GST_SALES'
  | 'GST_PURCHASES'
  | 'GST_SETOFF'
  | 'GST_RECONCILIATION'
  | 'GST_PAYMENTS'
  | 'GST_HEADS'
  | 'GST_SETTINGS'
  | 'TDS_DASHBOARD'
  | 'TDS_RECEIVABLE'
  | 'TDS_PAYABLE'
  | 'TDS_RECONCILIATION'
  | 'TDS_DEPOSITS';

export const ALL_MODULES: ModuleName[] = [
  'DASHBOARD',
  'RECRUITMENT',
  'EMPLOYEES',
  'ATTENDANCE',
  'WAGES',
  'COMPLIANCE',
  'ADVANCES',
  'REPORTS',
  'SETTINGS',
  'USER_MANAGEMENT',
  'INVENTORY',
  'PURCHASE_REQUISITION',
  'PURCHASE_ORDER',
  'GRN',
  'PROCUREMENT_DASHBOARD',
  'BILLING_STATUS',
  'SITE_ACCOUNTS',
  'EXPENSE',
  'TICKETS',
  'ASSETS',
  'SUBCONTRACTORS',
  'BANK_ACCOUNTS',
  'GST_DASHBOARD',
  'GST_SALES',
  'GST_PURCHASES',
  'GST_SETOFF',
  'GST_RECONCILIATION',
  'GST_PAYMENTS',
  'GST_HEADS',
  'GST_SETTINGS',
  'TDS_DASHBOARD',
  'TDS_RECEIVABLE',
  'TDS_PAYABLE',
  'TDS_RECONCILIATION',
  'TDS_DEPOSITS',
];

export const MODULE_LABELS: Record<ModuleName, string> = {
  DASHBOARD: 'Dashboard',
  RECRUITMENT: 'Recruitment',
  EMPLOYEES: 'Employees',
  ATTENDANCE: 'Attendance',
  WAGES: 'Wages',
  COMPLIANCE: 'Compliance',
  ADVANCES: 'Advances',
  REPORTS: 'Reports',
  SETTINGS: 'Settings',
  USER_MANAGEMENT: 'User Management',
  INVENTORY: 'Inventory',
  PURCHASE_REQUISITION: 'Purchase Requisition',
  PURCHASE_ORDER: 'Purchase Order',
  GRN: 'Goods Received Note',
  PROCUREMENT_DASHBOARD: 'Procurement Dashboard',
  BILLING_STATUS: 'Billing Status',
  SITE_ACCOUNTS: 'Site Accounts',
  EXPENSE: 'Expense',
  TICKETS: 'Tickets',
  ASSETS: 'Assets',
  SUBCONTRACTORS: 'Subcontractors',
  BANK_ACCOUNTS: 'Bank Accounts',
  GST_DASHBOARD: 'GST Dashboard',
  GST_SALES: 'Output GST (Sales)',
  GST_PURCHASES: 'Input GST (Purchases)',
  GST_SETOFF: 'GST Set-off Calculation',
  GST_RECONCILIATION: 'GST Reconciliation',
  GST_PAYMENTS: 'GST Payment Register',
  GST_HEADS: 'GST Heads',
  GST_SETTINGS: 'GST Settings',
  TDS_DASHBOARD: 'TDS Dashboard',
  TDS_RECEIVABLE: 'TDS Receivable',
  TDS_PAYABLE: 'TDS Payable',
  TDS_RECONCILIATION: 'TDS Reconciliation',
  TDS_DEPOSITS: 'TDS Deposit Register',
};

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super Administrator',
  SITE_ADMIN: 'Site Administrator',
  HR_EXECUTIVE: 'HR Executive',
  PROJECT_MANAGER: 'Project Manager',
  FINANCE: 'Finance',
  NORMAL_USER: 'Normal User',
  PROCUREMENT_ADMIN: 'Procurement Admin',
  PROJECT_ENGINEER: 'Project Engineer',
  STORE_INCHARGE: 'Store Incharge',
  PURCHASE_TEAM: 'Purchase Team',
  ACCOUNTS: 'Accounts',
  SITE_USER: 'Site User',
  APPROVER: 'Approver',
};

export interface PermissionClaim {
  canView: boolean;
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
}

export type PermissionMatrix = Record<ModuleName, PermissionClaim>;

export function emptyPermissionMatrix(): PermissionMatrix {
  return Object.fromEntries(
    ALL_MODULES.map((m) => [m, { canView: false, canAdd: false, canEdit: false, canDelete: false, canApprove: false }])
  ) as PermissionMatrix;
}

export interface TokenProject {
  id: string;
  projectName: string;
}

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  mobile?: string;
  status?: 'ACTIVE' | 'DISABLED';
  mustResetPassword?: boolean;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: CurrentUser;
  projects: TokenProject[];
  permissions: PermissionMatrix;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiListResponse<T> {
  success: boolean;
  message: string;
  data: T[];
  meta?: PaginationMeta;
}

export interface ApiSingleResponse<T> {
  success: boolean;
  message: string;
  data: T;
}
