import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, Pencil, RefreshCw, Trash2, Upload, Download, History } from 'lucide-react';
import {
  TDS_PAYABLE_PARTY_TYPE_OPTIONS,
  TdsPayable as TdsPayableType,
  TdsPayableInput,
  tdsPayableApi,
} from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useProjectOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';
import { downloadTdsPayableTemplate, exportTdsPayableRegister } from '../utils/tdsPayableExcel';
import { TdsPayableImportModal } from '../components/tdsManagement/TdsPayableImportModal';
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
  partyType: 'VENDOR' as 'VENDOR' | 'SUBCONTRACTOR',
  partyName: '',
  invoiceNumber: '',
  invoiceDate: '',
  invoiceAmount: '',
  tdsSection: '',
  tdsPercentage: '',
  tdsDeductedAmount: '',
  actualNetPaymentAmount: '',
  paymentDate: '',
  remarks: '',
};

export default function TdsPayablePage() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const projectOptions = useProjectOptions();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [projectId, setProjectId] = useState('');
  const [partyType, setPartyType] = useState('');
  const [financialYear, setFinancialYear] = useState('');
  const [reconciliationStatus, setReconciliationStatus] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TdsPayableType | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteRow, setDeleteRow] = useState<TdsPayableType | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const queryParams = {
    page,
    pageSize,
    projectId: projectId || undefined,
    partyType: (partyType || undefined) as TdsPayableType['partyType'] | undefined,
    financialYear: financialYear ? Number(financialYear) : undefined,
    reconciliationStatus: (reconciliationStatus || undefined) as TdsPayableType['reconciliationStatus'] | undefined,
    sourceType: (sourceType || undefined) as TdsPayableType['sourceType'] | undefined,
    search: search || undefined,
  };

  const { data, isLoading } = useQuery({ queryKey: ['tds-payable', queryParams], queryFn: () => tdsPayableApi.list(queryParams) });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['tds-payable'] });
    queryClient.invalidateQueries({ queryKey: ['tds-payable-import-history'] });
  };

  const syncMutation = useMutation({
    mutationFn: () => tdsPayableApi.sync(),
    onSuccess: (result) => {
      toast.success(`Synced from Vendor & Subcontractor Bills — ${result.imported} new, ${result.updated} updated, ${result.cancelledAtSource} cancelled`);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, projectId: projectId || '' });
    setModalOpen(true);
  };

  const openEdit = (row: TdsPayableType) => {
    setEditing(row);
    setForm({
      projectId: row.projectId,
      partyType: row.partyType === 'SUBCONTRACTOR' ? 'SUBCONTRACTOR' : 'VENDOR',
      partyName: row.partyName,
      invoiceNumber: row.invoiceNumber ?? '',
      invoiceDate: row.invoiceDate ? row.invoiceDate.slice(0, 10) : '',
      invoiceAmount: String(row.invoiceAmount),
      tdsSection: row.tdsSection ?? '',
      tdsPercentage: row.tdsPercentage !== null && row.tdsPercentage !== undefined ? String(row.tdsPercentage) : '',
      tdsDeductedAmount: String(row.tdsDeductedAmount),
      actualNetPaymentAmount: String(row.actualNetPaymentAmount),
      paymentDate: row.paymentDate ? row.paymentDate.slice(0, 10) : '',
      remarks: row.remarks ?? '',
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: TdsPayableInput = {
        projectId: form.projectId,
        partyType: form.partyType,
        partyName: form.partyName.trim(),
        invoiceNumber: form.invoiceNumber.trim() || undefined,
        invoiceDate: form.invoiceDate || undefined,
        invoiceAmount: Number(form.invoiceAmount) || 0,
        tdsSection: form.tdsSection.trim() || undefined,
        tdsPercentage: form.tdsPercentage ? Number(form.tdsPercentage) : undefined,
        tdsDeductedAmount: Number(form.tdsDeductedAmount) || 0,
        actualNetPaymentAmount: Number(form.actualNetPaymentAmount) || 0,
        paymentDate: form.paymentDate || undefined,
        remarks: form.remarks.trim() || undefined,
      };
      return editing ? tdsPayableApi.update(editing.id, payload) : tdsPayableApi.create(payload);
    },
    onSuccess: () => {
      toast.success('TDS Payable record saved');
      setModalOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => tdsPayableApi.remove(id),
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
    if (!form.partyName.trim()) {
      toast.error('Party Name is mandatory.');
      return;
    }
    saveMutation.mutate();
  };

  const canEdit = (row: TdsPayableType) => row.sourceType === 'MANUAL' || row.sourceType === 'EXCEL_IMPORT';

  const handleExport = async () => {
    setExporting(true);
    try {
      const full = await tdsPayableApi.list({ ...queryParams, page: 1, pageSize: 5000 });
      await exportTdsPayableRegister(full.data);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<TdsPayableType>[] = [
    { key: 'partyType', header: 'Party Type', render: (r) => <Badge value={r.partyType} /> },
    { key: 'partyName', header: 'Party Name', render: (r) => r.partyName },
    { key: 'invoiceNumber', header: 'Invoice No.', render: (r) => r.invoiceNumber ?? '—' },
    { key: 'invoiceDate', header: 'Invoice Date', render: (r) => (r.invoiceDate ? new Date(r.invoiceDate).toLocaleDateString() : '—') },
    { key: 'invoiceAmount', header: 'Invoice Amount', render: (r) => fmtMoney(r.invoiceAmount) },
    { key: 'tdsSection', header: 'TDS Section', render: (r) => r.tdsSection ?? '—' },
    { key: 'tdsPercentage', header: 'TDS %', render: (r) => (r.tdsPercentage !== null && r.tdsPercentage !== undefined ? `${r.tdsPercentage}%` : '—') },
    { key: 'tdsDeductedAmount', header: 'TDS Deducted', render: (r) => <span className="font-medium">{fmtMoney(r.tdsDeductedAmount)}</span> },
    { key: 'actualNetPaymentAmount', header: 'Actual Net Payment', render: (r) => fmtMoney(r.actualNetPaymentAmount) },
    { key: 'financialYear', header: 'FY', render: (r) => `${r.financialYear}-${String(r.financialYear + 1).slice(-2)}` },
    { key: 'sourceType', header: 'Source', render: (r) => <Badge value={r.sourceType} /> },
    { key: 'reconciliationStatus', header: 'Reconciliation', render: (r) => <Badge value={r.reconciliationStatus} /> },
    { key: 'status', header: 'Status', render: (r) => (r.status === 'CANCELLED_AT_SOURCE' ? <Badge value={r.status} /> : null) },
  ];

  return (
    <div>
      <PageHeader
        title="TDS on Payables (Vendors & Subcontractors)"
        description="TDS deducted from Vendor and Subcontractor invoices, automatically retrieved from their respective bills, plus manually entered transactions"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-secondary" onClick={() => downloadTdsPayableTemplate()}>
              <Download size={16} /> Template
            </button>
            <button className="btn-secondary" disabled={exporting} onClick={handleExport}>
              <Download size={16} /> {exporting ? 'Exporting...' : 'Export'}
            </button>
            <button className="btn-secondary" onClick={() => setHistoryOpen(true)}>
              <History size={16} /> Import History
            </button>
            {can('TDS_PAYABLE', 'edit') && (
              <button className="btn-secondary" disabled={syncMutation.isPending} onClick={() => syncMutation.mutate()}>
                <RefreshCw size={16} className={syncMutation.isPending ? 'animate-spin' : ''} /> Sync from Vendor/Subcontractor Bills
              </button>
            )}
            {can('TDS_PAYABLE', 'add') && (
              <button className="btn-secondary" onClick={() => setImportOpen(true)}>
                <Upload size={16} /> Import from Excel
              </button>
            )}
            {can('TDS_PAYABLE', 'add') && (
              <button className="btn-primary" onClick={openCreate}>
                <Plus size={16} /> Add Manual Entry
              </button>
            )}
          </div>
        }
      />

      <DataTable<TdsPayableType>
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
        searchPlaceholder="Search party name..."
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
            <select className="input w-auto" value={partyType} onChange={(e) => { setPartyType(e.target.value); setPage(1); }}>
              <option value="">All Parties</option>
              <option value="VENDOR">Vendor</option>
              <option value="SUBCONTRACTOR">Subcontractor</option>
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
              <option value="AUTO_VENDOR_PAYMENT">Synced from Vendor Bill</option>
              <option value="AUTO_SUBCONTRACTOR_PAYMENT">Synced from Subcontractor Bill</option>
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
          canEdit(row) && can('TDS_PAYABLE', 'edit') ? (
            <div className="flex justify-end gap-1">
              <button className="btn-ghost p-1.5" onClick={() => openEdit(row)} title="Edit">
                <Pencil size={15} />
              </button>
              {can('TDS_PAYABLE', 'delete') && (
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
        title={editing ? 'Edit TDS Payable Entry' : 'Add Manual TDS Payable Entry'}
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
              <label className="label">Party Type *</label>
              <select className="input" disabled={Boolean(editing)} value={form.partyType} onChange={(e) => setForm((f) => ({ ...f, partyType: e.target.value as 'VENDOR' | 'SUBCONTRACTOR' }))}>
                {TDS_PAYABLE_PARTY_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label">{form.partyType === 'SUBCONTRACTOR' ? 'Subcontractor Name' : 'Vendor Name'} *</label>
            <input className="input" value={form.partyName} onChange={(e) => setForm((f) => ({ ...f, partyName: e.target.value }))} />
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
              <label className="label">Actual Net Payment Amount</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="input"
                value={form.actualNetPaymentAmount}
                onChange={(e) => setForm((f) => ({ ...f, actualNetPaymentAmount: e.target.value }))}
              />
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
        title="Delete TDS Payable Entry"
        message={`Delete the manual entry for party "${deleteRow?.partyName}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        confirmDisabled={deleteMutation.isPending}
        onCancel={() => setDeleteRow(null)}
        onConfirm={() => deleteRow && deleteMutation.mutate(deleteRow.id)}
      />

      <TdsPayableImportModal open={importOpen} onClose={() => setImportOpen(false)} projectOptions={projectOptions} onImported={invalidate} />

      <TdsImportHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        queryKey="tds-payable-import-history"
        fetchHistory={tdsPayableApi.importHistory}
      />
    </div>
  );
}
