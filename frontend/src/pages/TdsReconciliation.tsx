import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Upload, Download, History } from 'lucide-react';
import { TdsMatchStatusValue, TdsReconciliationRecord, tdsReconciliationApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { apiErrorMessage } from '../api/client';
import { downloadForm26asTemplate, exportTdsReconciliationRegister } from '../utils/form26asExcel';
import { Form26asImportModal } from '../components/tdsManagement/Form26asImportModal';
import { TdsImportHistoryModal } from '../components/tdsManagement/TdsImportHistoryModal';

const SIDE_OPTIONS: { value: 'CUSTOMER' | 'VENDOR' | 'SUBCONTRACTOR'; label: string }[] = [
  { value: 'CUSTOMER', label: 'Customers (Receivable)' },
  { value: 'VENDOR', label: 'Vendors (Payable)' },
  { value: 'SUBCONTRACTOR', label: 'Subcontractors (Payable)' },
];

const STATUS_OPTIONS: { value: TdsMatchStatusValue; label: string }[] = [
  { value: 'MATCHED', label: 'Matched' },
  { value: 'MISSING_IN_26AS', label: 'Missing in 26AS/AIS' },
  { value: 'MISSING_IN_BOOKS', label: 'Missing in HR App' },
  { value: 'AMOUNT_MISMATCH', label: 'Amount Mismatch' },
  { value: 'DUPLICATE_ENTRY', label: 'Duplicate Entry' },
  { value: 'PENDING_VERIFICATION', label: 'Pending Verification' },
];

function fmtMoney(value: string | number | null | undefined) {
  if (value === null || value === undefined) return '—';
  return `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function currentFyStartYear() {
  const now = new Date();
  return now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
}

export default function TdsReconciliationPage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [side, setSide] = useState<'CUSTOMER' | 'VENDOR' | 'SUBCONTRACTOR'>('CUSTOMER');
  const [financialYear, setFinancialYear] = useState(String(currentFyStartYear()));
  const [matchStatus, setMatchStatus] = useState('');
  const [exporting, setExporting] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [verifyRow, setVerifyRow] = useState<TdsReconciliationRecord | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<TdsMatchStatusValue | ''>('');
  const [verifyRemarks, setVerifyRemarks] = useState('');

  const listParams = {
    page,
    pageSize,
    side,
    financialYear: Number(financialYear),
    matchStatus: (matchStatus || undefined) as TdsMatchStatusValue | undefined,
  };

  const { data, isLoading } = useQuery({ queryKey: ['tds-reconciliation', listParams], queryFn: () => tdsReconciliationApi.list(listParams) });

  const { data: summary } = useQuery({
    queryKey: ['tds-reconciliation-summary', side, financialYear],
    queryFn: () => tdsReconciliationApi.summary(side, Number(financialYear)),
  });

  const { data: dashboard } = useQuery({
    queryKey: ['tds-reconciliation-dashboard', financialYear],
    queryFn: () => tdsReconciliationApi.dashboard(Number(financialYear)),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tds-reconciliation'] });
    queryClient.invalidateQueries({ queryKey: ['tds-reconciliation-summary'] });
    queryClient.invalidateQueries({ queryKey: ['tds-reconciliation-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['tds-reconciliation-import-history'] });
  };

  const openVerify = (row: TdsReconciliationRecord) => {
    setVerifyRow(row);
    setVerifyStatus('');
    setVerifyRemarks(row.remarks ?? '');
  };

  const verifyMutation = useMutation({
    mutationFn: () => {
      if (!verifyRow) throw new Error('No record selected');
      return tdsReconciliationApi.verify(verifyRow.id, {
        matchStatus: verifyStatus || undefined,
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

  const handleExport = async () => {
    setExporting(true);
    try {
      const full = await tdsReconciliationApi.list({ ...listParams, page: 1, pageSize: 5000 });
      await exportTdsReconciliationRegister(full.data);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<TdsReconciliationRecord>[] = [
    { key: 'booksParty', header: 'HR App Party', render: (r) => r.receivable?.customerName ?? r.payable?.partyName ?? '—' },
    { key: 'booksAmount', header: 'HR App TDS Amount', render: (r) => fmtMoney(r.receivable?.tdsDeductedAmount ?? r.payable?.tdsDeductedAmount) },
    { key: 'statementParty', header: '26AS/AIS Party', render: (r) => r.statementPartyName ?? '—' },
    { key: 'statementSection', header: 'Section', render: (r) => r.statementSection ?? '—' },
    { key: 'statementAmount', header: '26AS/AIS Amount', render: (r) => fmtMoney(r.statementAmount) },
    { key: 'statementDate', header: 'Date', render: (r) => (r.statementDate ? new Date(r.statementDate).toLocaleDateString() : '—') },
    { key: 'matchStatus', header: 'Status', render: (r) => <Badge value={r.matchStatus} /> },
    { key: 'verified', header: 'Verified', render: (r) => r.verifiedBy?.name ?? '—' },
  ];

  return (
    <div>
      <PageHeader
        title="TDS Reconciliation — Form 26AS/AIS"
        description="Upload Form 26AS/AIS and reconcile it against the TDS Receivable and Payable registers"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-secondary" onClick={() => downloadForm26asTemplate()}>
              <Download size={16} /> Template
            </button>
            <button className="btn-secondary" disabled={exporting} onClick={handleExport}>
              <Download size={16} /> {exporting ? 'Exporting...' : 'Export'}
            </button>
            <button className="btn-secondary" onClick={() => setHistoryOpen(true)}>
              <History size={16} /> Import History
            </button>
            {can('TDS_RECONCILIATION', 'edit') && (
              <button className="btn-primary" onClick={() => setImportOpen(true)}>
                <Upload size={16} /> Upload Form 26AS/AIS
              </button>
            )}
          </div>
        }
      />

      <div className="card mb-6 flex flex-wrap items-center gap-3 p-4">
        <select className="input w-auto" value={side} onChange={(e) => { setSide(e.target.value as typeof side); setPage(1); }}>
          {SIDE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={financialYear} onChange={(e) => { setFinancialYear(e.target.value); setPage(1); }}>
          {Array.from({ length: 6 }, (_, i) => currentFyStartYear() - i).map((y) => (
            <option key={y} value={y}>
              FY {y}-{String(y + 1).slice(-2)}
            </option>
          ))}
        </select>
      </div>

      {dashboard && (
        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="card overflow-hidden">
            <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">Receivable Reconciliation (Customers)</div>
            <div className="grid grid-cols-3 gap-4 p-4 text-sm">
              <div>
                <p className="text-xs text-slate-400">HR App Total</p>
                <p className="font-semibold">{fmtMoney(dashboard.receivable.booksTotal)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">26AS/AIS Total</p>
                <p className="font-semibold">{fmtMoney(dashboard.receivable.statementTotal)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Difference</p>
                <p className={`font-semibold ${dashboard.receivable.difference !== 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {fmtMoney(dashboard.receivable.difference)}
                </p>
              </div>
            </div>
          </div>
          <div className="card overflow-hidden">
            <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">Payable Reconciliation (Vendors + Subcontractors)</div>
            <div className="grid grid-cols-3 gap-4 p-4 text-sm">
              <div>
                <p className="text-xs text-slate-400">HR App Total</p>
                <p className="font-semibold">{fmtMoney(dashboard.payable.booksTotal)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">26AS/AIS Total</p>
                <p className="font-semibold">{fmtMoney(dashboard.payable.statementTotal)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Difference</p>
                <p className={`font-semibold ${dashboard.payable.difference !== 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {fmtMoney(dashboard.payable.difference)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {summary && (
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

      <DataTable<TdsReconciliationRecord>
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
          can('TDS_RECONCILIATION', 'edit') ? (
            <button className="btn-ghost px-2 py-1 text-xs" onClick={() => openVerify(row)}>
              Verify
            </button>
          ) : null
        }
      />

      <Form26asImportModal open={importOpen} onClose={() => setImportOpen(false)} side={side} financialYear={Number(financialYear)} onImported={invalidate} />

      <TdsImportHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        queryKey="tds-reconciliation-import-history"
        fetchHistory={tdsReconciliationApi.importHistory}
      />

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
                <span className="text-slate-500">HR App Party</span>
                <span>{verifyRow.receivable?.customerName ?? verifyRow.payable?.partyName ?? '—'}</span>
              </div>
              <div className="mt-2 flex justify-between">
                <span className="text-slate-500">26AS/AIS Party</span>
                <span>{verifyRow.statementPartyName ?? '—'}</span>
              </div>
            </div>

            <div>
              <label className="label">Match Status</label>
              <select className="input" value={verifyStatus} onChange={(e) => setVerifyStatus(e.target.value as TdsMatchStatusValue)}>
                <option value="">Leave unchanged ({verifyRow.matchStatus})</option>
                {STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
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
