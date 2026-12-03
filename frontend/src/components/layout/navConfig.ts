import {
  LayoutDashboard,
  UserPlus,
  Users,
  CalendarCheck,
  Wallet,
  ShieldCheck,
  HandCoins,
  BarChart3,
  Settings,
  UserCog,
  ScrollText,
  Boxes,
  FileSpreadsheet,
  ClipboardList,
  PackageCheck,
  Receipt,
  BookOpenText,
  Tags,
  Store,
  PieChart,
  LayoutGrid,
  Banknote,
  Ticket,
  ListTodo,
  UserCheck2,
  PlusCircle,
  ListChecks,
  Archive,
  UsersRound,
  ShoppingCart,
  HardHat,
  AlertTriangle,
  Landmark,
  ArrowLeftRight,
  Scale,
  Percent,
  SlidersHorizontal,
  LucideIcon,
} from 'lucide-react';
import { ModuleName } from '../../types';

export interface NavItem {
  /// Omit only when `alwaysVisible` is set — every other item is gated by
  /// `can(module, requiredAction ?? 'view')`.
  module?: ModuleName;
  label: string;
  path: string;
  icon: LucideIcon;
  superAdminOnly?: boolean;
  /// Shown to every authenticated user regardless of the permission
  /// matrix — for reference data like Cost Code Master, where mutations
  /// are Super-Admin-gated directly rather than through a per-user
  /// permission a Super Admin would otherwise have to remember to grant
  /// just so people can view it.
  alwaysVisible?: boolean;
  /// Overrides the default 'view' gate — e.g. "All Tickets" needs the
  /// elevated TICKETS canApprove flag (org-wide visibility), not just base
  /// module access, while every other Tickets nav entry stays gated by
  /// plain 'view'. Super Admin always bypasses regardless of this.
  requiredAction?: 'view' | 'add' | 'edit' | 'delete' | 'approve';
}

/// A collapsible sidebar section (e.g. "Employee Management", "Procurement",
/// "Tickets") — purely a UI grouping, not a permission concept. Each child
/// keeps its own independent module/requiredAction gate exactly as if it
/// were still a top-level item; the group itself is shown whenever at
/// least one of its children is visible, and only its visible children are
/// rendered under it.
export interface NavGroup {
  label: string;
  icon: LucideIcon;
  children: NavItem[];
}

export type NavEntry = NavItem | NavGroup;

export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return 'children' in entry;
}

/// Single source of truth for the sidebar. Every leaf entry is gated by
/// `can(module, 'view')` at render time (unless `alwaysVisible` or
/// `superAdminOnly`) — this list defines what's *possible* to see,
/// permissions decide what's *actually* shown.
export const NAV_ITEMS: NavEntry[] = [
  { module: 'DASHBOARD', label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { module: 'RECRUITMENT', label: 'Recruitment', path: '/recruitment', icon: UserPlus },
  {
    label: 'Employee Management',
    icon: UsersRound,
    children: [
      { module: 'EMPLOYEES', label: 'Employees', path: '/employees', icon: Users },
      { module: 'ATTENDANCE', label: 'Attendance', path: '/attendance', icon: CalendarCheck },
      { module: 'ATTENDANCE', label: 'Manpower Summary', path: '/manpower-summary', icon: PieChart },
      { module: 'ATTENDANCE', label: 'Unit Management', path: '/unit-management', icon: LayoutGrid },
      { module: 'WAGES', label: 'Wages', path: '/wages', icon: Wallet },
      { module: 'COMPLIANCE', label: 'Compliance', path: '/compliance', icon: ShieldCheck },
      { module: 'ADVANCES', label: 'Advances', path: '/advances', icon: HandCoins },
    ],
  },
  // Same EXPENSE module/route as before — only the displayed label changed.
  { module: 'EXPENSE', label: 'Site Expenses', path: '/expense', icon: Banknote },
  {
    label: 'Procurement',
    icon: ShoppingCart,
    children: [
      { module: 'INVENTORY', label: 'Inventory', path: '/inventory', icon: Boxes },
      { module: 'ASSETS', label: 'Assets', path: '/assets', icon: Archive },
      { module: 'PURCHASE_REQUISITION', label: 'Purchase Requisition', path: '/purchase-requisitions', icon: FileSpreadsheet },
      { module: 'PURCHASE_ORDER', label: 'Purchase Order', path: '/purchase-orders', icon: ClipboardList },
      { module: 'PURCHASE_ORDER', label: 'Vendor Management', path: '/vendors', icon: Store },
      { module: 'GRN', label: 'Goods Received Note', path: '/grns', icon: PackageCheck },
      { module: 'PROCUREMENT_DASHBOARD', label: 'Procurement Dashboard', path: '/procurement-dashboard', icon: LayoutDashboard },
    ],
  },
  { module: 'BILLING_STATUS', label: 'Billing Status', path: '/billing-status', icon: Receipt },
  {
    label: 'Subcontractors',
    icon: HardHat,
    children: [
      { module: 'SUBCONTRACTORS', label: 'Subcontractor Management', path: '/subcontractors', icon: HardHat },
      { module: 'SUBCONTRACTORS', label: 'Subcontractor Payments', path: '/subcontractor-payments', icon: Receipt },
      { module: 'SUBCONTRACTORS', label: 'Payment Due', path: '/subcontractor-payment-due', icon: AlertTriangle },
    ],
  },
  { module: 'SITE_ACCOUNTS', label: 'Site Accounts', path: '/site-accounts', icon: BookOpenText },
  {
    label: 'Bank Accounts',
    icon: Landmark,
    children: [
      { module: 'BANK_ACCOUNTS', label: 'Bank Account Management', path: '/bank-accounts', icon: Landmark },
      { module: 'BANK_ACCOUNTS', label: 'Receipts & Payments', path: '/bank-transactions', icon: ArrowLeftRight },
      { module: 'BANK_ACCOUNTS', label: 'Bank Reconciliation', path: '/bank-reconciliation', icon: Scale },
    ],
  },
  // GST Management is being delivered phase by phase (schema/settings first,
  // then registers/dashboard/set-off/reconciliation/payments) — each nav
  // child is added here only once its page actually exists, so the sidebar
  // never links to a route that isn't built yet.
  {
    label: 'GST Management',
    icon: Percent,
    children: [
      { module: 'GST_DASHBOARD', label: 'GST Dashboard', path: '/gst/dashboard', icon: LayoutDashboard },
      { module: 'GST_SALES', label: 'Output GST (Sales)', path: '/gst/sales', icon: Receipt },
      { module: 'GST_PURCHASES', label: 'Input GST (Purchases)', path: '/gst/purchases', icon: PackageCheck },
      { module: 'GST_SETOFF', label: 'GST Set-off Calculation', path: '/gst/setoff', icon: Scale },
      { module: 'GST_RECONCILIATION', label: 'GST Reconciliation', path: '/gst/reconciliation', icon: ListChecks },
      { module: 'GST_PAYMENTS', label: 'GST Payment Register', path: '/gst/payments', icon: Banknote },
      { module: 'GST_DASHBOARD', label: 'Monthly GST Summary', path: '/gst/reports/monthly-summary', icon: FileSpreadsheet },
      { module: 'GST_SETTINGS', label: 'GST Settings', path: '/gst/settings', icon: SlidersHorizontal },
    ],
  },
  // TDS Management is being delivered phase by phase, same discipline as
  // GST Management above — each nav child is added here only once its page
  // actually exists.
  {
    label: 'TDS Management',
    icon: HandCoins,
    children: [
      { module: 'TDS_DASHBOARD', label: 'TDS Dashboard', path: '/tds/dashboard', icon: LayoutDashboard },
      { module: 'TDS_RECEIVABLE', label: 'TDS on Sales (Receivable)', path: '/tds/receivable', icon: Receipt },
      { module: 'TDS_PAYABLE', label: 'Vendor Bills & Payments', path: '/tds/vendor-bills', icon: Store },
      { module: 'TDS_PAYABLE', label: 'TDS on Payables', path: '/tds/payable', icon: HandCoins },
      { module: 'TDS_DEPOSITS', label: 'TDS Deposit Register', path: '/tds/deposits', icon: Banknote },
      { module: 'TDS_RECONCILIATION', label: 'TDS Reconciliation', path: '/tds/reconciliation', icon: ListChecks },
      { module: 'TDS_DASHBOARD', label: 'TDS Summary & Reports', path: '/tds/reports', icon: FileSpreadsheet },
    ],
  },
  { label: 'Cost Code Master', path: '/cost-code-master', icon: Tags, alwaysVisible: true },
  {
    label: 'Tickets',
    icon: Ticket,
    children: [
      { module: 'TICKETS', label: 'My Tickets', path: '/tickets/my', icon: ListTodo },
      { module: 'TICKETS', label: 'Assigned to Me', path: '/tickets/assigned', icon: UserCheck2 },
      { module: 'TICKETS', label: 'Raise New Ticket', path: '/tickets/new', icon: PlusCircle, requiredAction: 'add' },
      { module: 'TICKETS', label: 'All Tickets', path: '/tickets/all', icon: ListChecks, requiredAction: 'approve' },
    ],
  },
  { module: 'REPORTS', label: 'Reports', path: '/reports', icon: BarChart3 },
  { module: 'SETTINGS', label: 'Settings', path: '/settings', icon: Settings },
  { module: 'USER_MANAGEMENT', label: 'User Management', path: '/user-management', icon: UserCog, superAdminOnly: true },
  { module: 'USER_MANAGEMENT', label: 'Audit Logs', path: '/audit-logs', icon: ScrollText, superAdminOnly: true },
];
