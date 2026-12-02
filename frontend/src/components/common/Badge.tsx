const COLOR_MAP: Record<string, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  APPROVED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  PRESENT: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  PAID: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  JOINED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  SELECTED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  CLOSED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  DISABLED: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  INACTIVE: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  RESIGNED: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  ON_LEAVE: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  BLACKLISTED: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  CANCELLED: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
  PENDING: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  PENDING_APPROVAL: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  DRAFT: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  RETURNED: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  SCREENING: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  INTERVIEW_SCHEDULED: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  PENDING_RENEWAL: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  ABSENT: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  REJECTED: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  EXPIRED: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  FAILURE: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  TERMINATED: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  BOUNCED: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  SENT: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  DELIVERED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  WHATSAPP: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  QUEUED: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  SENDING: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  EMAIL: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  OPENED: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  // Billing Status progression: Pending Certification -> A1 Pending ->
  // A2 Pending -> Accounts Pending -> Invoice Done.
  PENDING_CERTIFICATION: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  A1_PENDING: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  A2_PENDING: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  ACCOUNTS_PENDING: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  INVOICE_DONE: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  // Site Accounts: DRAFT (editable by the site team) -> SAVED (locked,
  // correction rights only).
  SAVED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  // Ticket workflow: Open -> In Progress -> Waiting for User <-> In
  // Progress -> Resolved -> Closed.
  OPEN: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  IN_PROGRESS: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  WAITING_FOR_USER: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  RESOLVED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  // Ticket priority — CRITICAL is deliberately the same red already used
  // for REJECTED/EXPIRED so it reads as urgent without a new color.
  LOW: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  MEDIUM: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  HIGH: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  CRITICAL: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  // GST Management: source/status/ITC-eligibility badges.
  AUTO_BILLING: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  AUTO_GRN: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  AUTO_SUBCONTRACTOR: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  MANUAL: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  EXCEL_IMPORT: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
  CANCELLED_AT_SOURCE: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  COMPLETE: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  ELIGIBLE: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  INELIGIBLE: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  PARTIALLY_ELIGIBLE: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  PENDING_VERIFICATION: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  MATCHED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  LOCKED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  // GSTR-2B reconciliation match statuses.
  MISSING_IN_GSTR2B: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  MISSING_IN_HR_APP: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
  AMOUNT_MISMATCH: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  INVOICE_NUMBER_MISMATCH: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  DUPLICATE_INVOICE: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
};

const BADGE_LABEL_OVERRIDES: Record<string, string> = {
  AUTO_BILLING: 'Synced',
  AUTO_GRN: 'Synced',
  AUTO_SUBCONTRACTOR: 'Synced',
  MANUAL: 'Manual',
  EXCEL_IMPORT: 'Excel Imported',
  CANCELLED_AT_SOURCE: 'Cancelled at Source',
  MISSING_IN_GSTR2B: 'Missing in GSTR-2B',
  MISSING_IN_HR_APP: 'Missing in HR App',
  AMOUNT_MISMATCH: 'GST Amount Mismatch',
  INVOICE_NUMBER_MISMATCH: 'Invoice Number Mismatch',
  DUPLICATE_INVOICE: 'Duplicate Invoice',
};

export function Badge({ value, label }: { value: string; label?: string }) {
  const classes = COLOR_MAP[value] ?? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  return <span className={`badge ${classes}`}>{label ?? BADGE_LABEL_OVERRIDES[value] ?? value.replace(/_/g, ' ')}</span>;
}
