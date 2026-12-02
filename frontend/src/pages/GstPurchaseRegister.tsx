import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Plus, Pencil, RefreshCw, Trash2, ShieldCheck, Upload, Download, History } from 'lucide-react';
import { GstItcEligibility, GstPurchaseCategory, GstPurchaseInput, GstPurchaseTransaction, gstPurchasesApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useCostCodeOptions, useGstRegistrationOptions, useProjectOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';
import { downloadGstPurchaseTemplate, exportGstPurchaseRegister } from '../utils/gstPurchasesExcel';
import { GstPurchaseImportModal } from '../components/gst/GstPurchaseImportModal';
import { GstImportHistoryModal } from '../components/gst/GstImportHistoryModal';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PURCHASE_CATEGORIES: GstPurchaseCategory[] = ['MATERIAL', 'SERVICE', 'SUBCONTRACTOR', 'OTHER'];
const ITC_OPTIONS: GstItcEligibility[] = ['ELIGIBLE', 'INELIGIBLE', 'PARTIALLY_ELIGIBLE', 'PENDING_VERIFICATION'];

function fmtMoney(value: string | number | null | undefined) {
  return `₹${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const emptyForm = {
  registrationId: '',
  projectId: '',
  costCodeId: '',
  purchaseCategory: 'OTHER' as GstPurchaseCategory,
  supplierName: '',
  supplierGstin: '',
  supplierInvoiceNumber: '',
  supplierInvoiceDate: '',
  description: '',
  taxableAmount: '',
  gstType: 'INTRA' as 'INTRA' | 'INTER',
  cgstAmount: '',
  sgstAmount: '',
  igstAmount: '',
  tdsAmount: '',
  itcEligibility: 'PENDING_VERIFICATION' as GstItcEligibility,
  rcmApplicable: false,
  remarks: '',
};

export default function GstPurchaseRegister() {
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
  const [itcEligibility, setItcEligibility] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GstPurchaseTransaction | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteRow, setDeleteRow] = useState<GstPurchaseTransaction | null>(null);
  const [reviewRow, setReviewRow] = useState<GstPurchaseTransaction | null>(null);
  const [reviewItc, setReviewItc] = useState<GstItcEligibility>('PENDING_VERIFICATION');
  const [reviewRcm, setReviewRcm] = useState(false);
  const [reviewRemarks, setReviewRemarks] = useState('');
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
    sourceType: (sourceType || undefined) as GstPurchaseTransaction['sourceType'] | undefined,
    itcEligibility: (itcEligibility || undefined) as GstItcEligibility | undefined,
    search: search || undefined,
  };

  const { data, isLoading } = useQuery({ queryKey: ['gst-purchases', queryParams], queryFn: () => gstPurchasesApi.list(queryParams) });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['gst-purchases'] });

  const syncMutation = useMutation({
    mutationFn: () => {
      if (!registrationId) throw new Error('Select a GST Registration to sync');
      return gstPurchasesApi.sync(registrationId);
    },
    onSuccess: (result) => {
      toast.success(
        `Synced — GRN: ${result.grn.imported} new/${result.grn.updated} updated; Subcontractor: ${result.subcontractor.imported} new/${result.subcontractor.updated} updated`
      );
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ ...emptyForm, registrationId: registrationId || registrationOptions.find((r) => r.isDefault)?.value || '' });
    setModalOpen(true);
  };

  const openEdit = (row: GstPurchaseTransaction) => {
    setEditing(row);
    const isInter = Number(row.igstAmount) > 0;
    setForm({
      registrationId: row.registrationId,
      projectId: row.projectId,
      costCodeId: row.costCodeId ?? '',
      purchaseCategory: row.purchaseCategory,
      supplierName: row.supplierName ?? '',
      supplierGstin: row.supplierGstin ?? '',
      supplierInvoiceNumber: row.supplierInvoiceNumber ?? '',
      supplierInvoiceDate: row.supplierInvoiceDate ? row.supplierInvoiceDate.slice(0, 10) : '',
      description: row.description ?? '',
      taxableAmount: String(row.taxableAmount),
      gstType: isInter ? 'INTER' : 'INTRA',
      cgstAmount: String(row.cgstAmount),
      sgstAmount: String(row.sgstAmount),
      igstAmount: String(row.igstAmount),
      tdsAmount: row.tdsAmount ? String(row.tdsAmount) : '',
      itcEligibility: row.itcEligibility,
      rcmApplicable: row.rcmApplicable,
      remarks: row.remarks ?? '',
    });
    setModalOpen(true);
  };

  const openReview = (row: GstPurchaseTransaction) => {
    setReviewRow(row);
    setReviewItc(row.itcEligibility);
    setReviewRcm(row.rcmApplicable);
    setReviewRemarks(row.remarks ?? '');
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const taxableAmount = Number(form.taxableAmount) || 0;
      const payload: GstPurchaseInput = {
        registrationId: form.registrationId,
        projectId: form.projectId,
        costCodeId: form.costCodeId || undefined,
        purchaseCategory: form.purchaseCategory,
        supplierName: form.supplierName.trim(),
        supplierGstin: form.supplierGstin.trim() || undefined,
        supplierInvoiceNumber: form.supplierInvoiceNumber.trim() || undefined,
        supplierInvoiceDate: form.supplierInvoiceDate || undefined,
        description: form.description.trim() || undefined,
        taxableAmount,
        cgstAmount: form.gstType === 'INTRA' ? Number(form.cgstAmount) || 0 : 0,
        sgstAmount: form.gstType === 'INTRA' ? Number(form.sgstAmount) || 0 : 0,
        igstAmount: form.gstType === 'INTER' ? Number(form.igstAmount) || 0 : 0,
        tdsAmount: form.tdsAmount ? Number(form.tdsAmount) : undefined,
        itcEligibility: form.itcEligibility,
        rcmApplicable: form.rcmApplicable,
        remarks: form.remarks.trim() || undefined,
      };
      return editing ? gstPurchasesApi.update(editing.id, payload) : gstPurchasesApi.create(payload);
    },
    onSuccess: () => {
      toast.success('Input GST transaction saved');
      setModalOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const reviewMutation = useMutation({
    mutationFn: () => {
      if (!reviewRow) throw new Error('No transaction selected');
      return gstPurchasesApi.updateReview(reviewRow.id, { itcEligibility: reviewItc, rcmApplicable: reviewRcm, remarks: reviewRemarks.trim() || undefined });
    },
    onSuccess: () => {
      toast.success('ITC eligibility updated');
      setReviewRow(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => gstPurchasesApi.remove(id),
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
    if (!form.supplierName.trim()) {
      toast.error('Supplier/Subcontractor Name is mandatory.');
      return;
    }
    saveMutation.mutate();
  };

  const canFullEdit = (row: GstPurchaseTransaction) => row.sourceType === 'MANUAL' || row.sourceType === 'EXCEL_IMPORT';

  const handleExport = async () => {
    setExporting(true);
    try {
      const full = await gstPurchasesApi.list({ ...queryParams, page: 1, pageSize: 5000 });
      await exportGstPurchaseRegister(full.data);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<GstPurchaseTransaction>[] = [
    { key: 'supplierName', header: 'Supplier/Subcontractor', render: (r) => r.supplierName ?? '—' },
    { key: 'supplierGstin', header: 'GSTIN', render: (r) => r.supplierGstin ?? '—' },
    { key: 'supplierInvoiceNumber', header: 'Invoice No.', render: (r) => r.supplierInvoiceNumber ?? '—' },
    { key: 'supplierInvoiceDate', header: 'Invoice Date', render: (r) => (r.supplierInvoiceDate ? new Date(r.supplierInvoiceDate).toLocaleDateString() : '—') },
    { key: 'purchaseCategory', header: 'Category', render: (r) => r.purchaseCategory },
    { key: 'project', header: 'Project', render: (r) => r.project?.projectName ?? '—' },
    { key: 'costCode', header: 'Cost Code', render: (r) => r.costCode?.code ?? '—' },
    { key: 'taxableAmount', header: 'Taxable Amount', render: (r) => fmtMoney(r.taxableAmount) },
    { key: 'cgstAmount', header: 'CGST', render: (r) => fmtMoney(r.cgstAmount) },
    { key: 'sgstAmount', header: 'SGST', render: (r) => fmtMoney(r.sgstAmount) },
    { key: 'igstAmount', header: 'IGST', render: (r) => fmtMoney(r.igstAmount) },
    { key: 'totalGstAmount', header: 'Total GST', render: (r) => fmtMoney(r.totalGstAmount) },
    { key: 'invoiceTotal', header: 'Invoice Total', render: (r) => <span className="font-medium">{fmtMoney(r.invoiceTotal)}</span> },
    { key: 'tdsAmount', header: 'TDS', render: (r) => (r.tdsAmount ? fmtMoney(r.tdsAmount) : '—') },
    { key: 'itcEligibility', header: 'ITC Eligibility', render: (r) => <Badge value={r.itcEligibility} /> },
    { key: 'rcmApplicable', header: 'RCM', render: (r) => (r.rcmApplicable ? 'Yes' : 'No') },
    { key: 'gstDetailsStatus', header: 'GST Details', render: (r) => <Badge value={r.gstDetailsStatus} label={r.gstDetailsStatus === 'PENDING' ? 'GST Details Pending' : 'Complete'} /> },
    { key: 'sourceType', header: 'Source', render: (r) => <Badge value={r.sourceType} /> },
  ];

  return (
    <div>
      <PageHeader
        title="Input GST — Purchases Register"
        description="Material purchase GST synced from GRN, subcontractor invoice GST synced from Subcontractor Bills, plus manually entered transactions"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-secondary" onClick={() => downloadGstPurchaseTemplate()}>
              <Download size={16} /> Template
            </button>
            <button className="btn-secondary" disabled={exporting} onClick={handleExport}>
              <Download size={16} /> {exporting ? 'Exporting...' : 'Export'}
            </button>
            <button className="btn-secondary" onClick={() => setHistoryOpen(true)}>
              <History size={16} /> Import History
            </button>
            {can('GST_PURCHASES', 'edit') && (
              <button className="btn-secondary" disabled={syncMutation.isPending} onClick={() => syncMutation.mutate()}>
                <RefreshCw size={16} className={syncMutation.isPending ? 'animate-spin' : ''} /> Sync from GRN/Subcontractor
              </button>
            )}
            {can('GST_PURCHASES', 'add') && (
              <button className="btn-secondary" disabled={!registrationId} onClick={() => setImportOpen(true)}>
                <Upload size={16} /> Import from Excel
              </button>
            )}
            {can('GST_PURCHASES', 'add') && (
              <button className="btn-primary" onClick={openCreate}>
                <Plus size={16} /> Add Manual Purchase GST
              </button>
            )}
          </div>
        }
      />

      <DataTable<GstPurchaseTransaction>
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
        searchPlaceholder="Search supplier name..."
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
              <option value="AUTO_GRN">Synced from GRN</option>
              <option value="AUTO_SUBCONTRACTOR">Synced from Subcontractor</option>
              <option value="MANUAL">Manual</option>
              <option value="EXCEL_IMPORT">Excel Imported</option>
            </select>
            <select className="input w-auto" value={itcEligibility} onChange={(e) => { setItcEligibility(e.target.value); setPage(1); }}>
              <option value="">All ITC Status</option>
              {ITC_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </>
        }
        rowActions={(row) => (
          <div className="flex justify-end gap-1">
            {can('GST_PURCHASES', 'edit') && (
              <button className="btn-ghost p-1.5" onClick={() => openReview(row)} title="Update ITC Eligibility / RCM">
                <ShieldCheck size={15} />
              </button>
            )}
            {canFullEdit(row) && can('GST_PURCHASES', 'edit') && (
              <button className="btn-ghost p-1.5" onClick={() => openEdit(row)} title="Edit">
                <Pencil size={15} />
              </button>
            )}
            {canFullEdit(row) && can('GST_PURCHASES', 'delete') && (
              <button className="btn-ghost p-1.5 text-red-500" onClick={() => setDeleteRow(row)} title="Delete">
                <Trash2 size={15} />
              </button>
            )}
          </div>
        )}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Purchase GST Transaction' : 'Add Manual Purchase GST'}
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
              <label className="label">Purchase Category *</label>
              <select className="input" value={form.purchaseCategory} onChange={(e) => setForm((f) => ({ ...f, purchaseCategory: e.target.value as GstPurchaseCategory }))}>
                {PURCHASE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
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
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Supplier/Subcontractor Name *</label>
              <input className="input" value={form.supplierName} onChange={(e) => setForm((f) => ({ ...f, supplierName: e.target.value }))} />
            </div>
            <div>
              <label className="label">GSTIN</label>
              <input className="input" value={form.supplierGstin} onChange={(e) => setForm((f) => ({ ...f, supplierGstin: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Invoice Number</label>
              <input className="input" value={form.supplierInvoiceNumber} onChange={(e) => setForm((f) => ({ ...f, supplierInvoiceNumber: e.target.value }))} />
            </div>
            <div>
              <label className="label">Invoice Date</label>
              <input type="date" className="input" value={form.supplierInvoiceDate} onChange={(e) => setForm((f) => ({ ...f, supplierInvoiceDate: e.target.value }))} />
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
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="label">TDS Amount (if any)</label>
              <input type="number" min="0" step="0.01" className="input" value={form.tdsAmount} onChange={(e) => setForm((f) => ({ ...f, tdsAmount: e.target.value }))} />
            </div>
            <div>
              <label className="label">ITC Eligibility</label>
              <select className="input" value={form.itcEligibility} onChange={(e) => setForm((f) => ({ ...f, itcEligibility: e.target.value as GstItcEligibility }))}>
                {ITC_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end pb-2.5">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.rcmApplicable} onChange={(e) => setForm((f) => ({ ...f, rcmApplicable: e.target.checked }))} />
                RCM Applicable
              </label>
            </div>
          </div>
          <div>
            <label className="label">Remarks</label>
            <input className="input" value={form.remarks} onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))} />
          </div>
        </div>
      </Modal>

      <Modal
        open={reviewRow !== null}
        onClose={() => setReviewRow(null)}
        title="Update ITC Eligibility / RCM"
        size="sm"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setReviewRow(null)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={reviewMutation.isPending} onClick={() => reviewMutation.mutate()}>
              Save
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            {reviewRow?.supplierName} — {reviewRow?.supplierInvoiceNumber ?? 'No invoice number'}
          </p>
          <div>
            <label className="label">ITC Eligibility</label>
            <select className="input" value={reviewItc} onChange={(e) => setReviewItc(e.target.value as GstItcEligibility)}>
              {ITC_OPTIONS.map((o) => (
                <option key={o} value={o}>
                  {o.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={reviewRcm} onChange={(e) => setReviewRcm(e.target.checked)} />
            RCM Applicable
          </label>
          <div>
            <label className="label">Remarks</label>
            <input className="input" value={reviewRemarks} onChange={(e) => setReviewRemarks(e.target.value)} />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteRow !== null}
        title="Delete Purchase GST Transaction"
        message={`Delete the manual entry for supplier "${deleteRow?.supplierName}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
        confirmDisabled={deleteMutation.isPending}
        onCancel={() => setDeleteRow(null)}
        onConfirm={() => deleteRow && deleteMutation.mutate(deleteRow.id)}
      />

      {registrationId && (
        <GstPurchaseImportModal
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
        fetchHistory={gstPurchasesApi.importHistory}
      />
    </div>
  );
}
