import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, Pencil, RefreshCw, Trash2, Upload, Download, History } from 'lucide-react';
import { GstSalesInput, GstSalesTransaction, gstSalesApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useCostCodeOptions, useGstRegistrationOptions, useProjectOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';
import { downloadGstSalesTemplate, exportGstSalesRegister } from '../utils/gstSalesExcel';
import { GstSalesImportModal } from '../components/gst/GstSalesImportModal';
import { GstImportHistoryModal } from '../components/gst/GstImportHistoryModal';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function fmtMoney(value: string | number | null | undefined) {
  return `₹${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const emptyForm = {
  registrationId: '',
  projectId: '',
  costCodeId: '',
  invoiceNumber: '',
  invoiceDate: '',
  customerName: '',
  customerGstin: '',
  placeOfSupply: '',
  description: '',
  taxableAmount: '',
  gstType: 'INTRA' as 'INTRA' | 'INTER',
  cgstAmount: '',
  sgstAmount: '',
  igstAmount: '',
  remarks: '',
};

export default function GstSalesRegister() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const registrationOptions = useGstRegistrationOptions();
  const projectOptions = useProjectOptions();
  const costCodeOptions = useCostCodeOptions();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [registrationId, setRegistrationId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [gstMonth, setGstMonth] = useState('');
  const [gstYear, setGstYear] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GstSalesTransaction | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteRow, setDeleteRow] = useState<GstSalesTransaction | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const queryParams = {
    page,
    pageSize,
    registrationId: registrationId || undefined,
    projectId: projectId || undefined,
    gstMonth: gstMonth ? Number(gstMonth) : undefined,
    gstYear: gstYear ? Number(gstYear) : undefined,
    sourceType: (sourceType || undefined) as GstSalesTransaction['sourceType'] | undefined,
    search: search || undefined,
  };

  const { data, isLoading } = useQuery({ queryKey: ['gst-sales', queryParams], queryFn: () => gstSalesApi.list(queryParams) });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['gst-sales'] });

  const syncMutation = useMutation({
    mutationFn: () => {
      if (!registrationId) throw new Error('Select a GST Registration to sync');
      return gstSalesApi.sync(registrationId);
    },
    onSuccess: (result) => {
      toast.success(`Synced from Billing — ${result.imported} new, ${result.updated} updated, ${result.cancelledAtSource} cancelled`);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, registrationId: registrationId || registrationOptions.find((r) => r.isDefault)?.value || '' });
    setModalOpen(true);
  };

  const openEdit = (row: GstSalesTransaction) => {
    setEditing(row);
    const isInter = Number(row.igstAmount) > 0;
    setForm({
      registrationId: row.registrationId,
      projectId: row.projectId,
      costCodeId: row.costCodeId ?? '',
      invoiceNumber: row.invoiceNumber ?? '',
      invoiceDate: row.invoiceDate ? row.invoiceDate.slice(0, 10) : '',
      customerName: row.customerName ?? '',
      customerGstin: row.customerGstin ?? '',
      placeOfSupply: row.placeOfSupply ?? '',
      description: row.description ?? '',
      taxableAmount: String(row.taxableAmount),
      gstType: isInter ? 'INTER' : 'INTRA',
      cgstAmount: String(row.cgstAmount),
      sgstAmount: String(row.sgstAmount),
      igstAmount: String(row.igstAmount),
      remarks: row.remarks ?? '',
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const taxableAmount = Number(form.taxableAmount) || 0;
      const payload: GstSalesInput = {
        registrationId: form.registrationId,
        projectId: form.projectId,
        costCodeId: form.costCodeId || undefined,
        invoiceNumber: form.invoiceNumber.trim(),
        invoiceDate: form.invoiceDate,
        customerName: form.customerName.trim() || undefined,
        customerGstin: form.customerGstin.trim() || undefined,
        placeOfSupply: form.placeOfSupply.trim() || undefined,
        description: form.description.trim() || undefined,
        taxableAmount,
        cgstAmount: form.gstType === 'INTRA' ? Number(form.cgstAmount) || 0 : 0,
        sgstAmount: form.gstType === 'INTRA' ? Number(form.sgstAmount) || 0 : 0,
        igstAmount: form.gstType === 'INTER' ? Number(form.igstAmount) || 0 : 0,
        remarks: form.remarks.trim() || undefined,
      };
      return editing ? gstSalesApi.update(editing.id, payload) : gstSalesApi.create(payload);
    },
    onSuccess: () => {
      toast.success('Output GST transaction saved');
      setModalOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => gstSalesApi.remove(id),
    onSuccess: () => {
      toast.success('Transaction deleted');
      setDeleteRow(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const validateAndSave = () => {
    if (!form.registrationId || !form.projectId) {
      toast.error('GST Registration and Project are mandatory.');
      return;
    }
    if (!form.invoiceNumber.trim() || !form.invoiceDate) {
      toast.error('Invoice Number and Invoice Date are mandatory.');
      return;
    }
    saveMutation.mutate();
  };

  const canEdit = (row: GstSalesTransaction) => row.sourceType === 'MANUAL' || row.sourceType === 'EXCEL_IMPORT';

  const handleExport = async () => {
    setExporting(true);
    try {
      const full = await gstSalesApi.list({ ...queryParams, page: 1, pageSize: 5000 });
      await exportGstSalesRegister(full.data);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<GstSalesTransaction>[] = [
    { key: 'invoiceNumber', header: 'Invoice No.', render: (r) => r.invoiceNumber ?? '—' },
    { key: 'invoiceDate', header: 'Invoice Date', render: (r) => (r.invoiceDate ? new Date(r.invoiceDate).toLocaleDateString() : '—') },
    { key: 'customerName', header: 'Customer', render: (r) => r.customerName ?? '—' },
    { key: 'customerGstin', header: 'Customer GSTIN', render: (r) => r.customerGstin ?? '—' },
    { key: 'placeOfSupply', header: 'Place of Supply', render: (r) => r.placeOfSupply ?? '—' },
    { key: 'project', header: 'Project', render: (r) => r.project?.projectName ?? '—' },
    { key: 'costCode', header: 'Cost Code', render: (r) => r.costCode?.code ?? '—' },
    { key: 'taxableAmount', header: 'Taxable Amount', render: (r) => fmtMoney(r.taxableAmount) },
    { key: 'cgstAmount', header: 'CGST', render: (r) => fmtMoney(r.cgstAmount) },
    { key: 'sgstAmount', header: 'SGST', render: (r) => fmtMoney(r.sgstAmount) },
    { key: 'igstAmount', header: 'IGST', render: (r) => fmtMoney(r.igstAmount) },
    { key: 'totalGstAmount', header: 'Total GST', render: (r) => fmtMoney(r.totalGstAmount) },
    { key: 'invoiceTotal', header: 'Invoice Total', render: (r) => <span className="font-medium">{fmtMoney(r.invoiceTotal)}</span> },
    { key: 'sourceType', header: 'Source', render: (r) => <Badge value={r.sourceType} /> },
    { key: 'status', header: 'Status', render: (r) => (r.status === 'CANCELLED_AT_SOURCE' ? <Badge value={r.status} /> : null) },
  ];

  return (
    <div>
      <PageHeader
        title="Output GST — Sales Register"
        description="Sales invoice GST automatically retrieved from Billing, plus manually entered transactions"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-secondary" onClick={() => downloadGstSalesTemplate()}>
              <Download size={16} /> Template
            </button>
            <button className="btn-secondary" disabled={exporting} onClick={handleExport}>
              <Download size={16} /> {exporting ? 'Exporting...' : 'Export'}
            </button>
            <button className="btn-secondary" onClick={() => setHistoryOpen(true)}>
              <History size={16} /> Import History
            </button>
            {can('GST_SALES', 'edit') && (
              <button className="btn-secondary" disabled={syncMutation.isPending} onClick={() => syncMutation.mutate()}>
                <RefreshCw size={16} className={syncMutation.isPending ? 'animate-spin' : ''} /> Sync from Billing
              </button>
            )}
            {can('GST_SALES', 'add') && (
              <button className="btn-secondary" disabled={!registrationId} onClick={() => setImportOpen(true)}>
                <Upload size={16} /> Import from Excel
              </button>
            )}
            {can('GST_SALES', 'add') && (
              <button className="btn-primary" onClick={openCreate}>
                <Plus size={16} /> Add Manual Sales GST
              </button>
            )}
          </div>
        }
      />

      <DataTable<GstSalesTransaction>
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
        searchPlaceholder="Search invoice number..."
        filters={
          <>
            <select className="input w-auto" value={registrationId} onChange={(e) => { setRegistrationId(e.target.value); setPage(1); }}>
              <option value="">All Registrations</option>
              {registrationOptions.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <select className="input w-auto" value={projectId} onChange={(e) => { setProjectId(e.target.value); setPage(1); }}>
              <option value="">All Projects</option>
              {projectOptions.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <select className="input w-auto" value={gstMonth} onChange={(e) => { setGstMonth(e.target.value); setPage(1); }}>
              <option value="">All Months</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
            <input
              type="number"
              className="input w-24"
              placeholder="Year"
              value={gstYear}
              onChange={(e) => {
                setGstYear(e.target.value);
                setPage(1);
              }}
            />
            <select className="input w-auto" value={sourceType} onChange={(e) => { setSourceType(e.target.value); setPage(1); }}>
              <option value="">All Sources</option>
              <option value="AUTO_BILLING">Synced from Billing</option>
              <option value="MANUAL">Manual</option>
              <option value="EXCEL_IMPORT">Excel Imported</option>
            </select>
          </>
        }
        rowActions={(row) =>
          canEdit(row) && can('GST_SALES', 'edit') ? (
            <div className="flex justify-end gap-1">
              <button className="btn-ghost p-1.5" onClick={() => openEdit(row)} title="Edit">
                <Pencil size={15} />
              </button>
              {can('GST_SALES', 'delete') && (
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
        title={editing ? 'Edit Sales GST Transaction' : 'Add Manual Sales GST'}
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
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Invoice Number *</label>
              <input className="input" value={form.invoiceNumber} onChange={(e) => setForm((f) => ({ ...f, invoiceNumber: e.target.value }))} />
            </div>
            <div>
              <label className="label">Invoice Date *</label>
              <input type="date" className="input" value={form.invoiceDate} onChange={(e) => setForm((f) => ({ ...f, invoiceDate: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Customer Name</label>
              <input className="input" value={form.customerName} onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))} />
            </div>
            <div>
              <label className="label">Customer GSTIN</label>
              <input className="input" value={form.customerGstin} onChange={(e) => setForm((f) => ({ ...f, customerGstin: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">State / Place of Supply</label>
              <input className="input" value={form.placeOfSupply} onChange={(e) => setForm((f) => ({ ...f, placeOfSupply: e.target.value }))} />
            </div>
            <div>
              <label className="label">Cost Code</label>
              <select className="input" value={form.costCodeId} onChange={(e) => setForm((f) => ({ ...f, costCodeId: e.target.value }))}>
                <option value="">—</option>
                {costCodeOptions.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </div>
          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">GST Details</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Taxable Amount *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="input"
                  value={form.taxableAmount}
                  onChange={(e) => setForm((f) => ({ ...f, taxableAmount: e.target.value }))}
                />
              </div>
              <div>
                <label className="label">GST Type</label>
                <select className="input" value={form.gstType} onChange={(e) => setForm((f) => ({ ...f, gstType: e.target.value as 'INTRA' | 'INTER' }))}>
                  <option value="INTRA">Intra-State (CGST + SGST)</option>
                  <option value="INTER">Inter-State (IGST)</option>
                </select>
              </div>
            </div>
            {form.gstType === 'INTRA' ? (
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <label className="label">CGST Amount</label>
                  <input type="number" min="0" step="0.01" className="input" value={form.cgstAmount} onChange={(e) => setForm((f) => ({ ...f, cgstAmount: e.target.value }))} />
                </div>
                <div>
                  <label className="label">SGST Amount</label>
                  <input type="number" min="0" step="0.01" className="input" value={form.sgstAmount} onChange={(e) => setForm((f) => ({ ...f, sgstAmount: e.target.value }))} />
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <label className="label">IGST Amount</label>
                <input type="number" min="0" step="0.01" className="input" value={form.igstAmount} onChange={(e) => setForm((f) => ({ ...f, igstAmount: e.target.value }))} />
              </div>
            )}
          </div>
          <div>
            <label className="label">Remarks</label>
            <input className="input" value={form.remarks} onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))} />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteRow !== null}
        title="Delete Sales GST Transaction"
        message={`Delete the manual entry for invoice "${deleteRow?.invoiceNumber}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        confirmDisabled={deleteMutation.isPending}
        onCancel={() => setDeleteRow(null)}
        onConfirm={() => deleteRow && deleteMutation.mutate(deleteRow.id)}
      />

      {registrationId && (
        <GstSalesImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          registrationId={registrationId}
          projectOptions={projectOptions}
          costCodeOptions={costCodeOptions}
          onImported={invalidate}
        />
      )}

      <GstImportHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        registrationId={registrationId}
        fetchHistory={gstSalesApi.importHistory}
      />
    </div>
  );
}
