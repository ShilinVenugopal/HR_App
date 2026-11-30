import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus, Check, Banknote, FileSpreadsheet, ArrowRight, Pencil, Trash2, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { ManualWageEntry, ManualWageEntryInput, WageRecord, wagesApi, projectWagesApi, manualWagesApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Badge } from '../components/common/Badge';
import { Skeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useBankAccountOptions, useEmployeeOptions, useProjectOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';
import { EMPLOYEE_COST_CODE_OPTIONS, employeeCostCodeLabel } from '../utils/employeeCostCode';

/// Project-wise wages picker — every template returned here (currently just
/// Nayara AMC) is a fully independent wages page with its own sheet
/// format. Adding a new project's template server-side makes a new card
/// appear automatically; no frontend change is needed. Every other project
/// keeps using the general wages table below, unchanged.
function ProjectWagesPicker() {
  const navigate = useNavigate();
  const { data: templates, isLoading } = useQuery({ queryKey: ['wage-templates'], queryFn: projectWagesApi.listTemplates });

  if (!isLoading && !templates?.length) return null;

  return (
    <div className="mb-8">
      <h2 className="mb-1 text-lg font-semibold">Project-Specific Wage Sheets</h2>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Each project below has its own wage sheet format, upload template, and salary calculations.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {isLoading && [1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)}
        {templates?.map((t) => (
          <button
            key={t.code}
            onClick={() => navigate(`/wages/${t.code}`)}
            className="card flex items-center justify-between gap-3 p-5 text-left transition hover:border-brand-400 hover:shadow-md"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300">
                <FileSpreadsheet size={22} />
              </div>
              <div>
                <p className="font-semibold">{t.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.projectName}</p>
              </div>
            </div>
            <ArrowRight size={18} className="shrink-0 text-slate-400" />
          </button>
        ))}
      </div>
    </div>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function fmtMoney(value: number) {
  return `₹${(value || 0).toLocaleString('en-IN')}`;
}

const emptyManualForm = {
  projectId: '',
  month: new Date().getMonth() + 1,
  year: new Date().getFullYear(),
  costCode: '',
  basicSalary: '',
  netSalary: '',
  grossSalary: '',
  pt: '',
  pfEmployee: '',
  pfEmployer: '',
  esicEmployee: '',
  esicEmployer: '',
};

/// A second, independent section of the Wages page — manually entered
/// project/month/year/cost-code level wage & statutory totals. Entirely
/// separate from WageRecord (General Wages above): its own table, its own
/// API, its own permission checks (still gated by the existing WAGES
/// permission matrix, same as every other mutation on this page) — nothing
/// here can affect General Wages' records or calculations.
function ManualWagesSection() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const projectOptions = useProjectOptions();

  const [filters, setFilters] = useState({ projectId: '', month: '', year: '', costCode: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ManualWageEntry | null>(null);
  const [form, setForm] = useState(emptyManualForm);
  const [deleteTarget, setDeleteTarget] = useState<ManualWageEntry | null>(null);

  const queryParams = {
    projectId: filters.projectId || undefined,
    month: filters.month ? Number(filters.month) : undefined,
    year: filters.year ? Number(filters.year) : undefined,
    costCode: filters.costCode || undefined,
  };

  const { data, isLoading } = useQuery({
    queryKey: ['manual-wages', queryParams],
    queryFn: () => manualWagesApi.list({ pageSize: 200, ...queryParams }),
  });

  const { data: totals } = useQuery({
    queryKey: ['manual-wages-totals', queryParams],
    queryFn: () => manualWagesApi.totals(queryParams),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['manual-wages'] });
    queryClient.invalidateQueries({ queryKey: ['manual-wages-totals'] });
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyManualForm);
    setModalOpen(true);
  };
  const openEdit = (row: ManualWageEntry) => {
    setEditing(row);
    setForm({
      projectId: row.projectId,
      month: row.month,
      year: row.year,
      costCode: row.costCode,
      basicSalary: String(row.basicSalary),
      netSalary: String(row.netSalary),
      grossSalary: String(row.grossSalary),
      pt: String(row.pt),
      pfEmployee: String(row.pfEmployee),
      pfEmployer: String(row.pfEmployer),
      esicEmployee: String(row.esicEmployee),
      esicEmployer: String(row.esicEmployer),
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: ManualWageEntryInput = {
        projectId: form.projectId,
        month: Number(form.month),
        year: Number(form.year),
        costCode: form.costCode,
        basicSalary: Number(form.basicSalary) || 0,
        netSalary: Number(form.netSalary) || 0,
        grossSalary: Number(form.grossSalary) || 0,
        pt: Number(form.pt) || 0,
        pfEmployee: Number(form.pfEmployee) || 0,
        pfEmployer: Number(form.pfEmployer) || 0,
        esicEmployee: Number(form.esicEmployee) || 0,
        esicEmployer: Number(form.esicEmployer) || 0,
      };
      return editing
        ? manualWagesApi.update(editing.id, {
            basicSalary: payload.basicSalary,
            netSalary: payload.netSalary,
            grossSalary: payload.grossSalary,
            pt: payload.pt,
            pfEmployee: payload.pfEmployee,
            pfEmployer: payload.pfEmployer,
            esicEmployee: payload.esicEmployee,
            esicEmployer: payload.esicEmployer,
          })
        : manualWagesApi.create(payload);
    },
    onSuccess: () => {
      toast.success('Wages/Statutories entry saved');
      setModalOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => manualWagesApi.remove(id),
    onSuccess: () => {
      toast.success('Entry deleted');
      setDeleteTarget(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const validateAndSave = () => {
    if (!form.projectId) return toast.error('Project is required.');
    if (!form.costCode) return toast.error('Cost Code is required.');
    if (form.basicSalary === '' || form.netSalary === '' || form.grossSalary === '') {
      return toast.error('Basic Salary, Net Salary and Gross Salary are required.');
    }
    saveMutation.mutate();
  };

  const rows = data?.data ?? [];

  return (
    <div className="mt-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="mb-1 text-lg font-semibold">Manual Wages / Statutories</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Project/month/cost-code level wage and statutory totals entered manually — independent of General Wages above.
          </p>
        </div>
        {can('WAGES', 'add') && (
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add Wages/Statutories
          </button>
        )}
      </div>

      <div className="card mb-4 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label">Project</label>
            <select className="input" value={filters.projectId} onChange={(e) => setFilters((f) => ({ ...f, projectId: e.target.value }))}>
              <option value="">All Projects</option>
              {projectOptions.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Month</label>
            <select className="input" value={filters.month} onChange={(e) => setFilters((f) => ({ ...f, month: e.target.value }))}>
              <option value="">All Months</option>
              {FULL_MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Year</label>
            <input type="number" className="input" placeholder="e.g. 2026" value={filters.year} onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value }))} />
          </div>
          <div>
            <label className="label">Cost Code</label>
            <select className="input" value={filters.costCode} onChange={(e) => setFilters((f) => ({ ...f, costCode: e.target.value }))}>
              <option value="">All Cost Codes</option>
              {EMPLOYEE_COST_CODE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.value} — {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {(filters.projectId || filters.month || filters.year || filters.costCode) && (
          <button className="btn-secondary mt-3" onClick={() => setFilters({ projectId: '', month: '', year: '', costCode: '' })}>
            <RotateCcw size={14} /> Clear Filters
          </button>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5">Project</th>
                <th className="px-3 py-2.5">Period</th>
                <th className="px-3 py-2.5">Cost Code</th>
                <th className="px-3 py-2.5">Basic Salary</th>
                <th className="px-3 py-2.5">Net Salary</th>
                <th className="px-3 py-2.5">Gross Salary</th>
                <th className="px-3 py-2.5">PT</th>
                <th className="px-3 py-2.5">PF (Emp.)</th>
                <th className="px-3 py-2.5">PF (Empr.)</th>
                <th className="px-3 py-2.5">ESIC (Emp.)</th>
                <th className="px-3 py-2.5">ESIC (Empr.)</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={12} className="px-3 py-6 text-center text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-3 py-6 text-center text-slate-400">
                    No manually entered wages/statutories yet.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2.5">{row.project?.projectName ?? '—'}</td>
                    <td className="px-3 py-2.5">{FULL_MONTHS[row.month - 1]} {row.year}</td>
                    <td className="px-3 py-2.5">
                      <Badge value={row.costCode} label={`${row.costCode} — ${employeeCostCodeLabel(row.costCode)}`} />
                    </td>
                    <td className="px-3 py-2.5">{fmtMoney(row.basicSalary)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(row.netSalary)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(row.grossSalary)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(row.pt)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(row.pfEmployee)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(row.pfEmployer)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(row.esicEmployee)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(row.esicEmployer)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        {can('WAGES', 'edit') && (
                          <button className="btn-ghost p-1.5" title="Edit" onClick={() => openEdit(row)}>
                            <Pencil size={14} />
                          </button>
                        )}
                        {can('WAGES', 'delete') && (
                          <button className="btn-ghost p-1.5 text-red-500" title="Delete" onClick={() => setDeleteTarget(row)}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot className="border-t-2 border-slate-200 bg-slate-50 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900">
                <tr>
                  <td className="px-3 py-2.5" colSpan={3}>
                    Total ({totals?.totalRecords ?? rows.length} record{(totals?.totalRecords ?? rows.length) === 1 ? '' : 's'})
                  </td>
                  <td className="px-3 py-2.5">{fmtMoney(totals?.totalBasicSalary ?? 0)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(totals?.totalNetSalary ?? 0)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(totals?.totalGrossSalary ?? 0)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(totals?.totalPt ?? 0)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(totals?.totalPfEmployee ?? 0)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(totals?.totalPfEmployer ?? 0)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(totals?.totalEsicEmployee ?? 0)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(totals?.totalEsicEmployer ?? 0)}</td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Wages/Statutories' : 'Add Wages/Statutories'}
        size="lg"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={saveMutation.isPending} onClick={validateAndSave}>
              Save
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Project *</label>
              <select className="input" disabled={Boolean(editing)} value={form.projectId} onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}>
                <option value="">Select Project</option>
                {projectOptions.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Cost Code *</label>
              <select className="input" disabled={Boolean(editing)} value={form.costCode} onChange={(e) => setForm((f) => ({ ...f, costCode: e.target.value }))}>
                <option value="">Select Cost Code</option>
                {EMPLOYEE_COST_CODE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value} — {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Month *</label>
              <select
                className="input"
                disabled={Boolean(editing)}
                value={form.month}
                onChange={(e) => setForm((f) => ({ ...f, month: Number(e.target.value) }))}
              >
                {FULL_MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Year *</label>
              <input
                type="number"
                className="input"
                disabled={Boolean(editing)}
                value={form.year}
                onChange={(e) => setForm((f) => ({ ...f, year: Number(e.target.value) }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="label">Basic Salary *</label>
              <input type="number" min="0" step="0.01" className="input" value={form.basicSalary} onChange={(e) => setForm((f) => ({ ...f, basicSalary: e.target.value }))} />
            </div>
            <div>
              <label className="label">Net Salary *</label>
              <input type="number" min="0" step="0.01" className="input" value={form.netSalary} onChange={(e) => setForm((f) => ({ ...f, netSalary: e.target.value }))} />
            </div>
            <div>
              <label className="label">Gross Salary *</label>
              <input type="number" min="0" step="0.01" className="input" value={form.grossSalary} onChange={(e) => setForm((f) => ({ ...f, grossSalary: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="label">PT</label>
              <input type="number" min="0" step="0.01" className="input" value={form.pt} onChange={(e) => setForm((f) => ({ ...f, pt: e.target.value }))} />
            </div>
            <div>
              <label className="label">PF (Employee)</label>
              <input type="number" min="0" step="0.01" className="input" value={form.pfEmployee} onChange={(e) => setForm((f) => ({ ...f, pfEmployee: e.target.value }))} />
            </div>
            <div>
              <label className="label">PF (Employer)</label>
              <input type="number" min="0" step="0.01" className="input" value={form.pfEmployer} onChange={(e) => setForm((f) => ({ ...f, pfEmployer: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="label">ESIC (Employee)</label>
              <input type="number" min="0" step="0.01" className="input" value={form.esicEmployee} onChange={(e) => setForm((f) => ({ ...f, esicEmployee: e.target.value }))} />
            </div>
            <div>
              <label className="label">ESIC (Employer)</label>
              <input type="number" min="0" step="0.01" className="input" value={form.esicEmployer} onChange={(e) => setForm((f) => ({ ...f, esicEmployer: e.target.value }))} />
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Manual Wages/Statutories Entry"
        message={`Delete the entry for ${deleteTarget?.project?.projectName ?? ''} — ${deleteTarget ? FULL_MONTHS[deleteTarget.month - 1] : ''} ${deleteTarget?.year ?? ''} (${deleteTarget?.costCode ?? ''})? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}

const emptyForm = {
  employeeId: '',
  month: new Date().getMonth() + 1,
  year: new Date().getFullYear(),
  presentDays: 26,
  overtimeHours: 0,
  basicWage: 0,
  allowances: 0,
  overtimeAmount: 0,
  pfDeduction: 0,
  esicDeduction: 0,
  advanceRecovery: 0,
  otherDeductions: 0,
};

export default function Wages() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const projectOptions = useProjectOptions();
  const employeeOptions = useEmployeeOptions();
  const bankAccountOptions = useBankAccountOptions();

  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ projectId: '', status: '', month: '', year: '' });
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [payTarget, setPayTarget] = useState<WageRecord | null>(null);
  const [payBankAccountId, setPayBankAccountId] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['wages', page, filters],
    queryFn: () => wagesApi.list({ page, pageSize: 10, ...filters }),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['wages'] });

  const createMutation = useMutation({
    mutationFn: () => wagesApi.create(form as any),
    onSuccess: () => {
      toast.success('Wage record generated');
      setModalOpen(false);
      setForm(emptyForm);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => wagesApi.approve(id),
    onSuccess: () => {
      toast.success('Wage record approved');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const payMutation = useMutation({
    mutationFn: () => wagesApi.markPaid(payTarget!.id, payBankAccountId || undefined),
    onSuccess: () => {
      toast.success('Marked as paid');
      setPayTarget(null);
      setPayBankAccountId('');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const grossPreview = form.basicWage + form.allowances + form.overtimeAmount;
  const netPreview = grossPreview - form.pfDeduction - form.esicDeduction - form.advanceRecovery - form.otherDeductions;

  const columns: Column<WageRecord>[] = [
    { key: 'employee', header: 'Employee', render: (r) => r.employee?.name ?? '—' },
    { key: 'project', header: 'Project', render: (r) => r.project?.projectName ?? '—' },
    { key: 'period', header: 'Period', render: (r) => `${MONTHS[r.month - 1]} ${r.year}` },
    { key: 'gross', header: 'Gross', render: (r) => Number(r.grossWage).toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }) },
    { key: 'net', header: 'Net Salary', render: (r) => Number(r.netWage).toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }) },
    { key: 'status', header: 'Approval Status', render: (r) => <Badge value={r.status} /> },
  ];

  return (
    <div>
      <PageHeader title="Wages" description="Monthly payroll — overtime, allowances, deductions, net salary" />

      <ProjectWagesPicker />

      <h2 className="mb-1 text-lg font-semibold">General Wages</h2>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">For all other projects, using the standard payroll form.</p>

      <DataTable
        columns={columns}
        rows={data?.data ?? []}
        loading={isLoading}
        meta={data?.meta}
        onPageChange={setPage}
        headerActions={
          can('WAGES', 'add') && (
            <button className="btn-primary" onClick={() => setModalOpen(true)}>
              <Plus size={16} /> Generate Payroll
            </button>
          )
        }
        filters={
          <div className="flex flex-wrap gap-2">
            <select className="input w-auto" value={filters.projectId} onChange={(e) => setFilters((f) => ({ ...f, projectId: e.target.value }))}>
              <option value="">All Projects</option>
              {projectOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <select className="input w-auto" value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
              <option value="">All Status</option>
              <option value="DRAFT">Draft</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved</option>
              <option value="PAID">Paid</option>
            </select>
          </div>
        }
        rowActions={(row) => (
          <div className="flex justify-end gap-1">
            {can('WAGES', 'approve') && row.status === 'PENDING_APPROVAL' && (
              <button className="btn-ghost p-1.5 text-emerald-600" title="Approve" onClick={() => approveMutation.mutate(row.id)}>
                <Check size={15} />
              </button>
            )}
            {can('WAGES', 'approve') && row.status === 'APPROVED' && (
              <button className="btn-ghost p-1.5 text-brand-600" title="Mark Paid" onClick={() => setPayTarget(row)}>
                <Banknote size={15} />
              </button>
            )}
          </div>
        )}
      />

      <ManualWagesSection />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Generate Payroll"
        size="lg"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={createMutation.isPending} onClick={() => createMutation.mutate()}>
              Generate
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <label className="label">Employee *</label>
            <select className="input" value={form.employeeId} onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}>
              <option value="">Select employee</option>
              {employeeOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Month</label>
            <select className="input" value={form.month} onChange={(e) => setForm((f) => ({ ...f, month: Number(e.target.value) }))}>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Year</label>
            <input type="number" className="input" value={form.year} onChange={(e) => setForm((f) => ({ ...f, year: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">Present Days</label>
            <input type="number" className="input" value={form.presentDays} onChange={(e) => setForm((f) => ({ ...f, presentDays: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">Basic Wage</label>
            <input type="number" className="input" value={form.basicWage} onChange={(e) => setForm((f) => ({ ...f, basicWage: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">Allowances</label>
            <input type="number" className="input" value={form.allowances} onChange={(e) => setForm((f) => ({ ...f, allowances: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">Overtime Hours</label>
            <input type="number" className="input" value={form.overtimeHours} onChange={(e) => setForm((f) => ({ ...f, overtimeHours: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">Overtime Amount</label>
            <input type="number" className="input" value={form.overtimeAmount} onChange={(e) => setForm((f) => ({ ...f, overtimeAmount: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">PF Deduction</label>
            <input type="number" className="input" value={form.pfDeduction} onChange={(e) => setForm((f) => ({ ...f, pfDeduction: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">ESIC Deduction</label>
            <input type="number" className="input" value={form.esicDeduction} onChange={(e) => setForm((f) => ({ ...f, esicDeduction: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">Advance Recovery</label>
            <input type="number" className="input" value={form.advanceRecovery} onChange={(e) => setForm((f) => ({ ...f, advanceRecovery: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="label">Other Deductions</label>
            <input type="number" className="input" value={form.otherDeductions} onChange={(e) => setForm((f) => ({ ...f, otherDeductions: Number(e.target.value) }))} />
          </div>
        </div>

        <div className="mt-4 flex justify-between rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800/50">
          <span>
            Gross Wage: <strong>₹{grossPreview.toLocaleString('en-IN')}</strong>
          </span>
          <span>
            Net Salary: <strong>₹{netPreview.toLocaleString('en-IN')}</strong>
          </span>
        </div>
      </Modal>

      <Modal
        open={payTarget !== null}
        onClose={() => setPayTarget(null)}
        title={`Mark Paid — ${payTarget?.employee?.name ?? ''}`}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setPayTarget(null)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={payMutation.isPending} onClick={() => payMutation.mutate()}>
              Mark Paid
            </button>
          </>
        }
      >
        <div>
          <label className="label">Bank Account (optional)</label>
          <select className="input" value={payBankAccountId} onChange={(e) => setPayBankAccountId(e.target.value)}>
            <option value="">Not specified</option>
            {bankAccountOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-slate-400">When selected, this salary payment will appear in the Bank Accounts — Payments section.</p>
        </div>
      </Modal>
    </div>
  );
}
