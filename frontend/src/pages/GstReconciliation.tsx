import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Upload, Download, CheckCircle2 } from 'lucide-react';
import { GstItcEligibility, GstReconciliationRecord, gstReconciliationApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useGstRegistrationOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';
import { downloadGstr2bTemplate } from '../utils/gstr2bExcel';
import { Gstr2bImportModal } from '../components/gst/Gstr2bImportModal';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const STATUS_OPTIONS: { value: string; label: string }[] = [
  { value: 'MATCHED', label: 'Matched' },
  { value: 'MISSING_IN_GSTR2B', label: 'Missing in GSTR-2B' },
  { value: 'MISSING_IN_HR_APP', label: 'Missing in HR App' },
  { value: 'AMOUNT_MISMATCH', label: 'GST Amount Mismatch' },
  { value: 'INVOICE_NUMBER_MISMATCH', label: 'Invoice Number Mismatch' },
  { value: 'DUPLICATE_INVOICE', label: 'Duplicate Invoice' },
  { value: 'PENDING_VERIFICATION', label: 'Pending Verification' },
];

function fmtMoney(value: string | number | null | undefined) {
  if (value === null || value === undefined) return '—';
  return `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function GstReconciliationPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const registrationOptions = useGstRegistrationOptions();

  const now = new Date();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [registrationId, setRegistrationId] = useState('');
  const [gstMonth, setGstMonth] = useState(String(now.getMonth() + 1));
  const [gstYear, setGstYear] = useState(String(now.getFullYear()));
  const [matchStatus, setMatchStatus] = useState('');

  const [importOpen, setImportOpen] = useState(false);
  const [verifyRow, setVerifyRow] = useState<GstReconciliationRecord | null>(null);
  const [verifyEligibility, setVerifyEligibility] = useState<GstItcEligibility | ''>('');
  const [verifyRemarks, setVerifyRemarks] = useState('');

  const listParams = {
    page,
    pageSize,
    registrationId: registrationId || undefined,
    gstMonth: gstMonth ? Number(gstMonth) : undefined,
    gstYear: gstYear ? Number(gstYear) : undefined,
    matchStatus: (matchStatus || undefined) as GstReconciliationRecord['matchStatus'] | undefined,
  };

  const { data, isLoading } = useQuery({ queryKey: ['gst-reconciliation', listParams], queryFn: () => gstReconciliationApi.list(listParams) });

  const { data: summary } = useQuery({
    queryKey: ['gst-reconciliation-summary', registrationId, gstMonth, gstYear],
    queryFn: () => gstReconciliationApi.summary(registrationId, Number(gstMonth), Number(gstYear)),
    enabled: Boolean(registrationId && gstMonth && gstYear),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['gst-reconciliation'] });
    queryClient.invalidateQueries({ queryKey: ['gst-reconciliation-summary'] });
  };

  const openVerify = (row: GstReconciliationRecord) => {
    setVerifyRow(row);
    setVerifyEligibility((row.purchaseTransaction?.itcEligibility as GstItcEligibility) ?? '');
    setVerifyRemarks(row.remarks ?? '');
  };

  const verifyMutation = useMutation({
    mutationFn: () => {
      if (!verifyRow) throw new Error('No record selected');
      return gstReconciliationApi.verify(verifyRow.id, {
        itcEligibility: verifyEligibility || undefined,
        remarks: verifyRemarks.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Reconciliation record verified');
      setVerifyRow(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const columns: Column<GstReconciliationRecord>[] = [
    {
      key: 'supplier',
      header: 'Supplier',
      render: (r) => r.purchaseTransaction?.supplierName ?? '—',
    },
    {
      key: 'gstin',
      header: 'GSTIN',
      render: (r) => r.gstr2bSupplierGstin ?? r.purchaseTransaction?.supplierGstin ?? '—',
    },
    {
      key: 'gstr2bInvoice',
      header: 'GSTR-2B Invoice',
      render: (r) => (
        <div>
          <div>{r.gstr2bInvoiceNumber ?? '—'}</div>
          {r.gstr2bInvoiceDate && <div className="text-xs text-slate-400">{new Date(r.gstr2bInvoiceDate).toLocaleDateString()}</div>}
        </div>
      ),
    },
    {
      key: 'hrAppInvoice',
      header: 'HR App Invoice',
      render: (r) => (
        <div>
          <div>{r.purchaseTransaction?.supplierInvoiceNumber ?? '—'}</div>
          {r.purchaseTransaction?.supplierInvoiceDate && (
            <div className="text-xs text-slate-400">{new Date(r.purchaseTransaction.supplierInvoiceDate).toLocaleDateString()}</div>
          )}
        </div>
      ),
    },
    { key: 'gstr2bTaxable', header: 'GSTR-2B Taxable', render: (r) => fmtMoney(r.gstr2bTaxableAmount) },
    { key: 'hrAppTaxable', header: 'HR App Taxable', render: (r) => fmtMoney(r.purchaseTransaction?.taxableAmount) },
    { key: 'itcEligibility', header: 'ITC Eligibility', render: (r) => (r.purchaseTransaction ? <Badge value={r.purchaseTransaction.itcEligibility} /> : '—') },
    { key: 'matchStatus', header: 'Status', render: (r) => <Badge value={r.matchStatus} /> },
    { key: 'verified', header: 'Verified', render: (r) => (r.verifiedById ? <CheckCircle2 size={15} className="text-emerald-500" /> : '—') },
  ];

  return (
    <div>
      <PageHeader
        title="GST Reconciliation — GSTR-2B"
        description="Upload the GSTR-2B export and reconcile it against the Purchase GST Register"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-secondary" onClick={() => downloadGstr2bTemplate()}>
              <Download size={16} /> Download Template
            </button>
            {can('GST_RECONCILIATION', 'edit') && (
              <button className="btn-primary" disabled={!registrationId} onClick={() => setImportOpen(true)}>
                <Upload size={16} /> Upload GSTR-2B
              </button>
            )}
          </div>
        }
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
        <select className="input w-auto" value={gstMonth} onChange={(e) => setGstMonth(e.target.value)}>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
        <input type="number" className="input w-28" value={gstYear} onChange={(e) => setGstYear(e.target.value)} />
      </div>

      {registrationId && summary && (
        <div className="mb-6 flex flex-wrap gap-3">
          {STATUS_OPTIONS.map((s) => (
            <button
              key={s.value}
              className={`card flex items-center gap-2 px-3 py-2 text-sm ${matchStatus === s.value ? 'ring-2 ring-brand-500' : ''}`}
              onClick={() => {
                setMatchStatus(matchStatus === s.value ? '' : s.value);
                setPage(1);
              }}
            >
              <Badge value={s.value} />
              <span className="font-semibold">{summary[s.value] ?? 0}</span>
            </button>
          ))}
        </div>
      )}

      <DataTable<GstReconciliationRecord>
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
          can('GST_RECONCILIATION', 'edit') ? (
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => openVerify(row)}>
              Verify
            </button>
          ) : null
        }
      />

      {registrationId && (
        <Gstr2bImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          registrationId={registrationId}
          gstMonth={Number(gstMonth)}
          gstYear={Number(gstYear)}
          onImported={invalidate}
        />
      )}

      <Modal
        open={verifyRow !== null}
        onClose={() => setVerifyRow(null)}
        title="Verify Reconciliation Record"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setVerifyRow(null)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={verifyMutation.isPending} onClick={() => verifyMutation.mutate()}>
              Save Verification
            </button>
          </>
        }
      >
        {verifyRow && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800">
              <div className="flex justify-between">
                <span className="text-slate-500">Current Status</span>
                <Badge value={verifyRow.matchStatus} />
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-slate-500">GSTR-2B Invoice</span>
                <span>{verifyRow.gstr2bInvoiceNumber ?? '—'}</span>
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-slate-500">HR App Invoice</span>
                <span>{verifyRow.purchaseTransaction?.supplierInvoiceNumber ?? '—'}</span>
              </div>
            </div>

            {verifyRow.purchaseTransaction && (
              <div>
                <label className="label">ITC Eligibility</label>
                <select className="input" value={verifyEligibility} onChange={(e) => setVerifyEligibility(e.target.value as GstItcEligibility)}>
                  <option value="">Leave unchanged ({verifyRow.purchaseTransaction.itcEligibility})</option>
                  <option value="ELIGIBLE">Eligible</option>
                  <option value="INELIGIBLE">Ineligible</option>
                  <option value="PARTIALLY_ELIGIBLE">Partially Eligible</option>
                  <option value="PENDING_VERIFICATION">Pending Verification</option>
                </select>
              </div>
            )}
            <div>
              <label className="label">Remarks</label>
              <textarea className="input" rows={3} value={verifyRemarks} onChange={(e) => setVerifyRemarks(e.target.value)} />
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
