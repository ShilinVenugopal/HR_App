import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, Pencil, Trash2, Wallet, CheckCircle2, AlertTriangle, Paperclip } from 'lucide-react';
import { GstPaymentInput, GstPaymentRecord, gstPaymentsApi, uploadsApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { StatCard } from '../components/common/StatCard';
import { useAuth } from '../context/AuthContext';
import { useGstRegistrationOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function fmtMoney(value: string | number | null | undefined) {
  return `₹${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const emptyForm = {
  registrationId: '',
  gstReturnMonth: '',
  gstReturnYear: '',
  paymentDate: '',
  challanNumber: '',
  igstPaid: '',
  cgstPaid: '',
  sgstPaid: '',
  interest: '',
  lateFees: '',
  otherAmount: '',
  proofUrl: '',
  proofFileName: '',
  remarks: '',
};

export default function GstPaymentRegisterPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const registrationOptions = useGstRegistrationOptions();

  const now = new Date();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [registrationId, setRegistrationId] = useState('');
  const [gstReturnMonth, setGstReturnMonth] = useState(String(now.getMonth() + 1));
  const [gstReturnYear, setGstReturnYear] = useState(String(now.getFullYear()));

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GstPaymentRecord | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [deleteRow, setDeleteRow] = useState<GstPaymentRecord | null>(null);

  const listParams = {
    page,
    pageSize,
    registrationId: registrationId || undefined,
    gstReturnMonth: gstReturnMonth ? Number(gstReturnMonth) : undefined,
    gstReturnYear: gstReturnYear ? Number(gstReturnYear) : undefined,
  };

  const { data, isLoading } = useQuery({ queryKey: ['gst-payments', listParams], queryFn: () => gstPaymentsApi.list(listParams) });

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['gst-payment-summary', registrationId, gstReturnMonth, gstReturnYear],
    queryFn: () => gstPaymentsApi.summary(registrationId, Number(gstReturnMonth), Number(gstReturnYear)),
    enabled: Boolean(registrationId && gstReturnMonth && gstReturnYear),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['gst-payments'] });
    queryClient.invalidateQueries({ queryKey: ['gst-payment-summary'] });
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      registrationId: registrationId || registrationOptions.find((r) => r.isDefault)?.value || '',
      gstReturnMonth: gstReturnMonth || '',
      gstReturnYear: gstReturnYear || '',
    });
    setModalOpen(true);
  };

  const openEdit = (row: GstPaymentRecord) => {
    setEditing(row);
    setForm({
      registrationId: row.registrationId,
      gstReturnMonth: String(row.gstReturnMonth),
      gstReturnYear: String(row.gstReturnYear),
      paymentDate: row.paymentDate ? row.paymentDate.slice(0, 10) : '',
      challanNumber: row.challanNumber ?? '',
      igstPaid: String(row.igstPaid),
      cgstPaid: String(row.cgstPaid),
      sgstPaid: String(row.sgstPaid),
      interest: String(row.interest),
      lateFees: String(row.lateFees),
      otherAmount: String(row.otherAmount),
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
      const payload: GstPaymentInput = {
        registrationId: form.registrationId,
        gstReturnMonth: Number(form.gstReturnMonth),
        gstReturnYear: Number(form.gstReturnYear),
        paymentDate: form.paymentDate,
        challanNumber: form.challanNumber.trim() || undefined,
        igstPaid: Number(form.igstPaid) || 0,
        cgstPaid: Number(form.cgstPaid) || 0,
        sgstPaid: Number(form.sgstPaid) || 0,
        interest: Number(form.interest) || 0,
        lateFees: Number(form.lateFees) || 0,
        otherAmount: Number(form.otherAmount) || 0,
        proofUrl: form.proofUrl || undefined,
        remarks: form.remarks.trim() || undefined,
      };
      return editing ? gstPaymentsApi.update(editing.id, payload) : gstPaymentsApi.create(payload);
    },
    onSuccess: () => {
      toast.success('GST payment saved');
      setModalOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => gstPaymentsApi.remove(id),
    onSuccess: () => {
      toast.success('Payment record deleted');
      setDeleteRow(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const validateAndSave = () => {
    if (!form.registrationId || !form.gstReturnMonth || !form.gstReturnYear) {
      toast.error('GST Registration, Return Month and Year are mandatory.');
      return;
    }
    if (!form.paymentDate) {
      toast.error('Payment Date is mandatory.');
      return;
    }
    saveMutation.mutate();
  };

  const columns: Column<GstPaymentRecord>[] = [
    { key: 'gstReturnMonth', header: 'Return Period', render: (r) => `${MONTHS[r.gstReturnMonth - 1]} ${r.gstReturnYear}` },
    { key: 'paymentDate', header: 'Payment Date', render: (r) => (r.paymentDate ? new Date(r.paymentDate).toLocaleDateString() : '—') },
    { key: 'challanNumber', header: 'Challan No.', render: (r) => r.challanNumber ?? '—' },
    { key: 'igstPaid', header: 'IGST Paid', render: (r) => fmtMoney(r.igstPaid) },
    { key: 'cgstPaid', header: 'CGST Paid', render: (r) => fmtMoney(r.cgstPaid) },
    { key: 'sgstPaid', header: 'SGST Paid', render: (r) => fmtMoney(r.sgstPaid) },
    { key: 'interest', header: 'Interest', render: (r) => fmtMoney(r.interest) },
    { key: 'lateFees', header: 'Late Fees', render: (r) => fmtMoney(r.lateFees) },
    { key: 'otherAmount', header: 'Other', render: (r) => fmtMoney(r.otherAmount) },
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
        title="GST Payment Register"
        description="Record GST challan payments and track outstanding liability against the approved monthly set-off"
        actions={can('GST_PAYMENTS', 'add') ? (
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} /> Record Payment
          </button>
        ) : undefined}
      />

      <div className="card mb-6 flex flex-wrap items-center gap-3 p-4">
        <select className="input w-auto" value={registrationId} onChange={(e) => setRegistrationId(e.target.value)}>
          <option value="">Select GST Registration</option>
          {registrationOptions.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={gstReturnMonth} onChange={(e) => setGstReturnMonth(e.target.value)}>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
        <input type="number" className="input w-28" value={gstReturnYear} onChange={(e) => setGstReturnYear(e.target.value)} />
      </div>

      {registrationId && summary && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Cash Liability (Approved Set-off)" value={fmtMoney(summary.liability.total)} icon={Wallet} loading={summaryLoading} accent="brand" />
          <StatCard label="Actually Paid" value={fmtMoney(summary.paid.total)} icon={CheckCircle2} loading={summaryLoading} accent="emerald" />
          <StatCard
            label="Outstanding"
            value={fmtMoney(summary.outstanding.total)}
            icon={AlertTriangle}
            loading={summaryLoading}
            accent={summary.outstanding.total > 0 ? 'red' : 'emerald'}
          />
        </div>
      )}
      {registrationId && summary && !summary.setoffStatus && (
        <div className="card mb-6 border-amber-200 bg-amber-50 p-3 text-sm text-amber-700 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-400">
          No approved GST set-off calculation exists yet for this period — cash liability shows as ₹0.00 until one is approved.
        </div>
      )}

      <DataTable<GstPaymentRecord>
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
          can('GST_PAYMENTS', 'edit') || can('GST_PAYMENTS', 'delete') ? (
            <div className="flex justify-end gap-1">
              {can('GST_PAYMENTS', 'edit') && (
                <button className="btn-ghost p-1.5" onClick={() => openEdit(row)} title="Edit">
                  <Pencil size={15} />
                </button>
              )}
              {can('GST_PAYMENTS', 'delete') && (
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
        title={editing ? 'Edit GST Payment' : 'Record GST Payment'}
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
            <div className="col-span-1">
              <label className="label">GST Registration *</label>
              <select className="input" disabled={Boolean(editing)} value={form.registrationId} onChange={(e) => setForm((f) => ({ ...f, registrationId: e.target.value }))}>
                <option value="">Select Registration</option>
                {registrationOptions.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">GST Return Month *</label>
              <select className="input" value={form.gstReturnMonth} onChange={(e) => setForm((f) => ({ ...f, gstReturnMonth: e.target.value }))}>
                <option value="">Select Month</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">GST Return Year *</label>
              <input type="number" className="input" value={form.gstReturnYear} onChange={(e) => setForm((f) => ({ ...f, gstReturnYear: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Payment Date *</label>
              <input type="date" className="input" value={form.paymentDate} onChange={(e) => setForm((f) => ({ ...f, paymentDate: e.target.value }))} />
            </div>
            <div>
              <label className="label">Challan Number</label>
              <input className="input" value={form.challanNumber} onChange={(e) => setForm((f) => ({ ...f, challanNumber: e.target.value }))} />
            </div>
          </div>
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Amount Paid</p>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="label">IGST Paid</label>
                <input type="number" min="0" step="0.01" className="input" value={form.igstPaid} onChange={(e) => setForm((f) => ({ ...f, igstPaid: e.target.value }))} />
              </div>
              <div>
                <label className="label">CGST Paid</label>
                <input type="number" min="0" step="0.01" className="input" value={form.cgstPaid} onChange={(e) => setForm((f) => ({ ...f, cgstPaid: e.target.value }))} />
              </div>
              <div>
                <label className="label">SGST Paid</label>
                <input type="number" min="0" step="0.01" className="input" value={form.sgstPaid} onChange={(e) => setForm((f) => ({ ...f, sgstPaid: e.target.value }))} />
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-4">
              <div>
                <label className="label">Interest</label>
                <input type="number" min="0" step="0.01" className="input" value={form.interest} onChange={(e) => setForm((f) => ({ ...f, interest: e.target.value }))} />
              </div>
              <div>
                <label className="label">Late Fees</label>
                <input type="number" min="0" step="0.01" className="input" value={form.lateFees} onChange={(e) => setForm((f) => ({ ...f, lateFees: e.target.value }))} />
              </div>
              <div>
                <label className="label">Other</label>
                <input type="number" min="0" step="0.01" className="input" value={form.otherAmount} onChange={(e) => setForm((f) => ({ ...f, otherAmount: e.target.value }))} />
              </div>
            </div>
          </div>
          <div>
            <label className="label">Proof of Payment</label>
            <input
              type="file"
              className="input"
              disabled={uploading}
              onChange={(e) => e.target.files?.[0] && handleProofFileChange(e.target.files[0])}
            />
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
        title="Delete GST Payment Record"
        message={`Delete the payment record for ${deleteRow ? `${MONTHS[deleteRow.gstReturnMonth - 1]} ${deleteRow.gstReturnYear}` : ''}? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        confirmDisabled={deleteMutation.isPending}
        onCancel={() => setDeleteRow(null)}
        onConfirm={() => deleteRow && deleteMutation.mutate(deleteRow.id)}
      />
    </div>
  );
}
