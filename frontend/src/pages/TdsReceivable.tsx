import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, Pencil, RefreshCw, Trash2, Upload, Download, History } from 'lucide-react';
import {
  TdsReceivable as TdsReceivableType,
  TdsReceivableInput,
  tdsReceivableApi,
} from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useProjectOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';
import { downloadTdsReceivableTemplate, exportTdsReceivableRegister } from '../utils/tdsReceivableExcel';
import { TdsReceivableImportModal } from '../components/tdsManagement/TdsReceivableImportModal';
import { TdsImportHistoryModal } from '../components/tdsManagement/TdsImportHistoryModal';

function fmtMoney(value: string | number | null | undefined) {
  return `₹${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function currentFyStartYear() {
  const now = new Date();
  return now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
}

const emptyForm = {
  projectId: '',
  customerName: '',
  invoiceNumber: '',
  invoiceDate: '',
  invoiceAmount: '',
  paymentReceived: '',
  tdsSection: '',
  tdsPercentage: '',
  tdsDeductedAmount: '',
  paymentDate: '',
  remarks: '',
};

export default function TdsReceivablePage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const projectOptions = useProjectOptions();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [projectId, setProjectId] = useState('');
  const [financialYear, setFinancialYear] = useState('');
  const [reconciliationStatus, setReconciliationStatus] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TdsReceivableType | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteRow, setDeleteRow] = useState<TdsReceivableType | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const queryParams = {
    page,
    pageSize,
    projectId: projectId || undefined,
    financialYear: financialYear ? Number(financialYear) : undefined,
    reconciliationStatus: (reconciliationStatus || undefined) as TdsReceivableType['reconciliationStatus'] | undefined,
    sourceType: (sourceType || undefined) as TdsReceivableType['sourceType'] | undefined,
    search: search || undefined,
  };

  const { data, isLoading } = useQuery({ queryKey: ['tds-receivable', queryParams], queryFn: () => tdsReceivableApi.list(queryParams) });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tds-receivable'] });
    queryClient.invalidateQueries({ queryKey: ['tds-receivable-import-history'] });
  };

  const syncMutation = useMutation({
    mutationFn: () => tdsReceivableApi.sync(),
    onSuccess: (result) => {
      toast.success(`Synced from Sales Payments — ${result.imported} new, ${result.updated} updated, ${result.cancelledAtSource} cancelled`);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, projectId: projectId || '' });
    setModalOpen(true);
  };

  const openEdit = (row: TdsReceivableType) => {
    setEditing(row);
    setForm({
      projectId: row.projectId,
      customerName: row.customerName,
      invoiceNumber: row.invoiceNumber ?? '',
      invoiceDate: row.invoiceDate ? row.invoiceDate.slice(0, 10) : '',
      invoiceAmount: String(row.invoiceAmount),
      paymentReceived: String(row.paymentReceived),
      tdsSection: row.tdsSection ?? '',
      tdsPercentage: row.tdsPercentage !== null && row.tdsPercentage !== undefined ? String(row.tdsPercentage) : '',
      tdsDeductedAmount: String(row.tdsDeductedAmount),
      paymentDate: row.paymentDate ? row.paymentDate.slice(0, 10) : '',
      remarks: row.remarks ?? '',
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: TdsReceivableInput = {
        projectId: form.projectId,
        customerName: form.customerName.trim(),
        invoiceNumber: form.invoiceNumber.trim() || undefined,
        invoiceDate: form.invoiceDate || undefined,
        invoiceAmount: Number(form.invoiceAmount) || 0,
        paymentReceived: Number(form.paymentReceived) || 0,
        tdsSection: form.tdsSection.trim() || undefined,
        tdsPercentage: form.tdsPercentage ? Number(form.tdsPercentage) : undefined,
        tdsDeductedAmount: Number(form.tdsDeductedAmount) || 0,
        paymentDate: form.paymentDate || undefined,
        remarks: form.remarks.trim() || undefined,
      };
      return editing ? tdsReceivableApi.update(editing.id, payload) : tdsReceivableApi.create(payload);
    },
    onSuccess: () => {
      toast.success('TDS Receivable record saved');
      setModalOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tdsReceivableApi.remove(id),
    onSuccess: () => {
      toast.success('Record deleted');
      setDeleteRow(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const validateAndSave = () => {
    if (!form.projectId) {
      toast.error('Project is mandatory.');
      return;
    }
    if (!form.customerName.trim()) {
      toast.error('Customer Name is mandatory.');
      return;
    }
    saveMutation.mutate();
  };

  const canEdit = (row: TdsReceivableType) => row.sourceType === 'MANUAL' || row.sourceType === 'EXCEL_IMPORT';

  const handleExport = async () => {
    setExporting(true);
    try {
      const full = await tdsReceivableApi.list({ ...queryParams, page: 1, pageSize: 5000 });
      await exportTdsReceivableRegister(full.data);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<TdsReceivableType>[] = [
    { key: 'customerName', header: 'Customer Name', render: (r) => r.customerName },
    { key: 'invoiceNumber', header: 'Invoice No.', render: (r) => r.invoiceNumber ?? '—' },
    { key: 'invoiceDate', header: 'Invoice Date', render: (r) => (r.invoiceDate ? new Date(r.invoiceDate).toLocaleDateString() : '—') },
    { key: 'invoiceAmount', header: 'Invoice Amount', render: (r) => fmtMoney(r.invoiceAmount) },
    { key: 'paymentReceived', header: 'Payment Received', render: (r) => fmtMoney(r.paymentReceived) },
    { key: 'tdsSection', header: 'TDS Section', render: (r) => r.tdsSection ?? '—' },
    { key: 'tdsPercentage', header: 'TDS %', render: (r) => (r.tdsPercentage !== null && r.tdsPercentage !== undefined ? `${r.tdsPercentage}%` : '—') },
    { key: 'tdsDeductedAmount', header: 'TDS Deducted', render: (r) => <span className="font-medium">{fmtMoney(r.tdsDeductedAmount)}</span> },
    { key: 'paymentDate', header: 'Payment Date', render: (r) => (r.paymentDate ? new Date(r.paymentDate).toLocaleDateString() : '—') },
    { key: 'financialYear', header: 'FY', render: (r) => `${r.financialYear}-${String(r.financialYear + 1).slice(-2)}` },
    { key: 'sourceType', header: 'Source', render: (r) => <Badge value={r.sourceType} /> },
    { key: 'reconciliationStatus', header: 'Reconciliation', render: (r) => <Badge value={r.reconciliationStatus} /> },
    { key: 'status', header: 'Status', render: (r) => (r.status === 'CANCELLED_AT_SOURCE' ? <Badge value={r.status} /> : null) },
  ];

  return (
    <div>
      <PageHeader
        title="TDS on Sales (Receivable)"
        description="TDS deducted by customers from our sales invoices and payments, automatically retrieved from Sales Payment entries, plus manually entered transactions"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-secondary" onClick={() => downloadTdsReceivableTemplate()}>
              <Download size={16} /> Template
            </button>
            <button className="btn-secondary" disabled={exporting} onClick={handleExport}>
              <Download size={16} /> {exporting ? 'Exporting...' : 'Export'}
            </button>
            <button className="btn-secondary" onClick={() => setHistoryOpen(true)}>
              <History size={16} /> Import History
            </button>
            {can('TDS_RECEIVABLE', 'edit') && (
              <button className="btn-secondary" disabled={syncMutation.isPending} onClick={() => syncMutation.mutate()}>
                <RefreshCw size={16} className={syncMutation.isPending ? 'animate-spin' : ''} /> Sync from Sales Payments
              </button>
            )}
            {can('TDS_RECEIVABLE', 'add') && (
              <button className="btn-secondary" onClick={() => setImportOpen(true)}>
                <Upload size={16} /> Import from Excel
              </button>
            )}
            {can('TDS_RECEIVABLE', 'add') && (
              <button className="btn-primary" onClick={openCreate}>
                <Plus size={16} /> Add Manual Entry
              </button>
            )}
          </div>
        }
      />

      <DataTable<TdsReceivableType>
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
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search customer name..."
        filters={
          <>
            <select className="input w-auto" value={projectId} onChange={(e) => { setProjectId(e.target.value); setPage(1); }}>
              <option value="">All Projects</option>
              {projectOptions.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <select className="input w-auto" value={financialYear} onChange={(e) => { setFinancialYear(e.target.value); setPage(1); }}>
              <option value="">All Financial Years</option>
              {Array.from({ length: 6 }, (_, i) => currentFyStartYear() - i).map((y) => (
                <option key={y} value={y}>
                  FY {y}-{String(y + 1).slice(-2)}
                </option>
              ))}
            </select>
            <select className="input w-auto" value={sourceType} onChange={(e) => { setSourceType(e.target.value); setPage(1); }}>
              <option value="">All Sources</option>
              <option value="AUTO_BILLING_PAYMENT">Synced from Sales Payment</option>
              <option value="MANUAL">Manual</option>
              <option value="EXCEL_IMPORT">Excel Imported</option>
            </select>
            <select className="input w-auto" value={reconciliationStatus} onChange={(e) => { setReconciliationStatus(e.target.value); setPage(1); }}>
              <option value="">All Reconciliation Status</option>
              <option value="NOT_RECONCILED">Not Reconciled</option>
              <option value="PARTIALLY_RECONCILED">Partially Reconciled</option>
              <option value="RECONCILED">Reconciled</option>
            </select>
          </>
        }
        rowActions={(row) =>
          canEdit(row) && can('TDS_RECEIVABLE', 'edit') ? (
            <div className="flex justify-end gap-1">
              <button className="btn-ghost p-1.5" onClick={() => openEdit(row)} title="Edit">
                <Pencil size={15} />
              </button>
              {can('TDS_RECEIVABLE', 'delete') && (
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
        title={editing ? 'Edit TDS Receivable Entry' : 'Add Manual TDS Receivable Entry'}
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
              <label className="label">Customer Name *</label>
              <input className="input" value={form.customerName} onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Invoice Number</label>
              <input className="input" value={form.invoiceNumber} onChange={(e) => setForm((f) => ({ ...f, invoiceNumber: e.target.value }))} />
            </div>
            <div>
              <label className="label">Invoice Date</label>
              <input type="date" className="input" value={form.invoiceDate} onChange={(e) => setForm((f) => ({ ...f, invoiceDate: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Invoice Amount</label>
              <input type="number" min="0" step="0.01" className="input" value={form.invoiceAmount} onChange={(e) => setForm((f) => ({ ...f, invoiceAmount: e.target.value }))} />
            </div>
            <div>
              <label className="label">Payment Received</label>
              <input type="number" min="0" step="0.01" className="input" value={form.paymentReceived} onChange={(e) => setForm((f) => ({ ...f, paymentReceived: e.target.value }))} />
            </div>
          </div>
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">TDS Details</p>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="label">TDS Section</label>
                <input className="input" placeholder="e.g. 194C" value={form.tdsSection} onChange={(e) => setForm((f) => ({ ...f, tdsSection: e.target.value }))} />
              </div>
              <div>
                <label className="label">TDS Percentage</label>
                <input type="number" min="0" step="0.01" className="input" value={form.tdsPercentage} onChange={(e) => setForm((f) => ({ ...f, tdsPercentage: e.target.value }))} />
              </div>
              <div>
                <label className="label">TDS Deducted Amount</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="input"
                  value={form.tdsDeductedAmount}
                  onChange={(e) => setForm((f) => ({ ...f, tdsDeductedAmount: e.target.value }))}
                />
              </div>
            </div>
          </div>
          <div>
            <label className="label">Payment Date</label>
            <input type="date" className="input" value={form.paymentDate} onChange={(e) => setForm((f) => ({ ...f, paymentDate: e.target.value }))} />
          </div>
          <div>
            <label className="label">Remarks</label>
            <input className="input" value={form.remarks} onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))} />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteRow !== null}
        title="Delete TDS Receivable Entry"
        message={`Delete the manual entry for customer "${deleteRow?.customerName}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        confirmDisabled={deleteMutation.isPending}
        onCancel={() => setDeleteRow(null)}
        onConfirm={() => deleteRow && deleteMutation.mutate(deleteRow.id)}
      />

      <TdsReceivableImportModal open={importOpen} onClose={() => setImportOpen(false)} projectOptions={projectOptions} onImported={invalidate} />

      <TdsImportHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        queryKey="tds-receivable-import-history"
        fetchHistory={tdsReceivableApi.importHistory}
      />
    </div>
  );
}
