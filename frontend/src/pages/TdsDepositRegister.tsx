import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, Wallet, CheckCircle2, AlertTriangle, Paperclip } from 'lucide-react';
import { TdsDepositInput, TdsDepositRecord, tdsDepositsApi, uploadsApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { StatCard } from '../components/common/StatCard';
import { useAuth } from '../context/AuthContext';
import { apiErrorMessage } from '../api/client';

const QUARTERS = [
  { value: 1, label: 'Q1 (Apr - Jun)' },
  { value: 2, label: 'Q2 (Jul - Sep)' },
  { value: 3, label: 'Q3 (Oct - Dec)' },
  { value: 4, label: 'Q4 (Jan - Mar)' },
];

function fmtMoney(value: string | number | null | undefined) {
  return `₹${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function currentFyStartYear() {
  const now = new Date();
  return now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
}

function currentQuarter() {
  const month = new Date().getMonth() + 1;
  if (month >= 4 && month <= 6) return 1;
  if (month >= 7 && month <= 9) return 2;
  if (month >= 10 && month <= 12) return 3;
  return 4;
}

const emptyForm = {
  financialYear: String(currentFyStartYear()),
  quarter: String(currentQuarter()),
  paymentDate: '',
  challanNumber: '',
  bsrCode: '',
  amountDeposited: '',
  interest: '',
  lateFees: '',
  proofUrl: '',
  proofFileName: '',
  remarks: '',
};

export default function TdsDepositRegisterPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [financialYear, setFinancialYear] = useState(String(currentFyStartYear()));
  const [quarter, setQuarter] = useState(String(currentQuarter()));

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TdsDepositRecord | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [deleteRow, setDeleteRow] = useState<TdsDepositRecord | null>(null);

  const listParams = {
    page,
    pageSize,
    financialYear: financialYear ? Number(financialYear) : undefined,
    quarter: quarter ? Number(quarter) : undefined,
  };

  const { data, isLoading } = useQuery({ queryKey: ['tds-deposits', listParams], queryFn: () => tdsDepositsApi.list(listParams) });

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['tds-deposit-summary', financialYear, quarter],
    queryFn: () => tdsDepositsApi.summary(Number(financialYear), Number(quarter)),
    enabled: Boolean(financialYear && quarter),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tds-deposits'] });
    queryClient.invalidateQueries({ queryKey: ['tds-deposit-summary'] });
    queryClient.invalidateQueries({ queryKey: ['tds-dashboard'] });
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, financialYear, quarter });
    setModalOpen(true);
  };

  const openEdit = (row: TdsDepositRecord) => {
    setEditing(row);
    setForm({
      financialYear: String(row.financialYear),
      quarter: String(row.quarter),
      paymentDate: row.paymentDate ? row.paymentDate.slice(0, 10) : '',
      challanNumber: row.challanNumber ?? '',
      bsrCode: row.bsrCode ?? '',
      amountDeposited: String(row.amountDeposited),
      interest: String(row.interest),
      lateFees: String(row.lateFees),
      proofUrl: row.proofUrl ?? '',
      proofFileName: '',
      remarks: row.remarks ?? '',
    });
    setModalOpen(true);
  };

  const handleProofFileChange = async (file: File) => {
    setUploading(true);
    try {
      const { url, originalName } = await uploadsApi.upload(file);
      setForm((f) => ({ ...f, proofUrl: url, proofFileName: originalName }));
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: TdsDepositInput = {
        financialYear: Number(form.financialYear),
        quarter: Number(form.quarter),
        paymentDate: form.paymentDate,
        challanNumber: form.challanNumber.trim() || undefined,
        bsrCode: form.bsrCode.trim() || undefined,
        amountDeposited: Number(form.amountDeposited) || 0,
        interest: Number(form.interest) || 0,
        lateFees: Number(form.lateFees) || 0,
        proofUrl: form.proofUrl || undefined,
        remarks: form.remarks.trim() || undefined,
      };
      return editing ? tdsDepositsApi.update(editing.id, payload) : tdsDepositsApi.create(payload);
    },
    onSuccess: () => {
      toast.success('TDS deposit saved');
      setModalOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tdsDepositsApi.remove(id),
    onSuccess: () => {
      toast.success('Deposit record deleted');
      setDeleteRow(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const validateAndSave = () => {
    if (!form.financialYear || !form.quarter) {
      toast.error('Financial Year and Quarter are mandatory.');
      return;
    }
    if (!form.paymentDate) {
      toast.error('Payment Date is mandatory.');
      return;
    }
    saveMutation.mutate();
  };

  const columns: Column<TdsDepositRecord>[] = [
    { key: 'quarter', header: 'Quarter', render: (r) => `${QUARTERS.find((q) => q.value === r.quarter)?.label ?? `Q${r.quarter}`} FY${r.financialYear}` },
    { key: 'paymentDate', header: 'Payment Date', render: (r) => (r.paymentDate ? new Date(r.paymentDate).toLocaleDateString() : '—') },
    { key: 'challanNumber', header: 'Challan No.', render: (r) => r.challanNumber ?? '—' },
    { key: 'bsrCode', header: 'BSR Code', render: (r) => r.bsrCode ?? '—' },
    { key: 'amountDeposited', header: 'Amount Deposited', render: (r) => <span className="font-medium">{fmtMoney(r.amountDeposited)}</span> },
    { key: 'interest', header: 'Interest', render: (r) => fmtMoney(r.interest) },
    { key: 'lateFees', header: 'Late Fees', render: (r) => fmtMoney(r.lateFees) },
    {
      key: 'proofUrl',
      header: 'Proof',
      render: (r) =>
        r.proofUrl ? (
          <a href={r.proofUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:underline">
            <Paperclip size={14} /> View
          </a>
        ) : (
          '—'
        ),
    },
    { key: 'remarks', header: 'Remarks', render: (r) => r.remarks ?? '—' },
  ];

  return (
    <div>
      <PageHeader
        title="TDS Deposit Register"
        description="Record TDS deposited with the Income Tax Department against each quarter, and track outstanding deposit liability"
        actions={can('TDS_DEPOSITS', 'add') ? (
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} /> Record Deposit
          </button>
        ) : undefined}
      />

      <div className="card mb-6 flex flex-wrap items-center gap-3 p-4">
        <select className="input w-auto" value={financialYear} onChange={(e) => setFinancialYear(e.target.value)}>
          {Array.from({ length: 6 }, (_, i) => currentFyStartYear() - i).map((y) => (
            <option key={y} value={y}>
              FY {y}-{String(y + 1).slice(-2)}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={quarter} onChange={(e) => setQuarter(e.target.value)}>
          {QUARTERS.map((q) => (
            <option key={q.value} value={q.value}>
              {q.label}
            </option>
          ))}
        </select>
      </div>

      {summary && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="TDS Liability (This Quarter)" value={fmtMoney(summary.liability)} icon={Wallet} loading={summaryLoading} accent="brand" />
          <StatCard label="Total Deposited" value={fmtMoney(summary.deposited)} icon={CheckCircle2} loading={summaryLoading} accent="emerald" />
          <StatCard
            label="Outstanding"
            value={fmtMoney(summary.outstanding)}
            icon={AlertTriangle}
            loading={summaryLoading}
            accent={summary.outstanding > 0 ? 'red' : 'emerald'}
          />
        </div>
      )}

      <DataTable<TdsDepositRecord>
        columns={columns}
        rows={data?.data ?? []}
        loading={isLoading}
        meta={data?.meta}
        onPageChange={setPage}
        pageSize={pageSize}
        onPageSizeChange={(s) => {
          setPageSize(s);
          setPage(1);
        }}
        rowActions={(row) =>
          can('TDS_DEPOSITS', 'edit') || can('TDS_DEPOSITS', 'delete') ? (
            <div className="flex justify-end gap-1">
              {can('TDS_DEPOSITS', 'edit') && (
                <button className="btn-ghost p-1.5" onClick={() => openEdit(row)} title="Edit">
                  <Pencil size={15} />
                </button>
              )}
              {can('TDS_DEPOSITS', 'delete') && (
                <button className="btn-ghost p-1.5 text-red-500" onClick={() => setDeleteRow(row)} title="Delete">
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ) : null
        }
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit TDS Deposit' : 'Record TDS Deposit'}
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
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="label">Financial Year *</label>
              <select className="input" value={form.financialYear} onChange={(e) => setForm((f) => ({ ...f, financialYear: e.target.value }))}>
                {Array.from({ length: 6 }, (_, i) => currentFyStartYear() - i).map((y) => (
                  <option key={y} value={y}>
                    FY {y}-{String(y + 1).slice(-2)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Quarter *</label>
              <select className="input" value={form.quarter} onChange={(e) => setForm((f) => ({ ...f, quarter: e.target.value }))}>
                {QUARTERS.map((q) => (
                  <option key={q.value} value={q.value}>
                    {q.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Payment Date *</label>
              <input type="date" className="input" value={form.paymentDate} onChange={(e) => setForm((f) => ({ ...f, paymentDate: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Challan Number</label>
              <input className="input" value={form.challanNumber} onChange={(e) => setForm((f) => ({ ...f, challanNumber: e.target.value }))} />
            </div>
            <div>
              <label className="label">BSR Code</label>
              <input className="input" value={form.bsrCode} onChange={(e) => setForm((f) => ({ ...f, bsrCode: e.target.value }))} />
            </div>
          </div>
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Amount Deposited</p>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="label">Amount Deposited</label>
                <input type="number" min="0" step="0.01" className="input" value={form.amountDeposited} onChange={(e) => setForm((f) => ({ ...f, amountDeposited: e.target.value }))} />
              </div>
              <div>
                <label className="label">Interest</label>
                <input type="number" min="0" step="0.01" className="input" value={form.interest} onChange={(e) => setForm((f) => ({ ...f, interest: e.target.value }))} />
              </div>
              <div>
                <label className="label">Late Fees</label>
                <input type="number" min="0" step="0.01" className="input" value={form.lateFees} onChange={(e) => setForm((f) => ({ ...f, lateFees: e.target.value }))} />
              </div>
            </div>
          </div>
          <div>
            <label className="label">Proof of Deposit (Challan Receipt)</label>
            <input type="file" className="input" disabled={uploading} onChange={(e) => e.target.files?.[0] && handleProofFileChange(e.target.files[0])} />
            {form.proofUrl && <p className="mt-1 text-xs text-emerald-600">{form.proofFileName || 'File attached'}</p>}
          </div>
          <div>
            <label className="label">Remarks</label>
            <input className="input" value={form.remarks} onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))} />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteRow !== null}
        title="Delete TDS Deposit Record"
        message={`Delete the deposit record for ${deleteRow ? `${QUARTERS.find((q) => q.value === deleteRow.quarter)?.label} FY${deleteRow.financialYear}` : ''}? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        confirmDisabled={deleteMutation.isPending}
        onCancel={() => setDeleteRow(null)}
        onConfirm={() => deleteRow && deleteMutation.mutate(deleteRow.id)}
      />
    </div>
  );
}
