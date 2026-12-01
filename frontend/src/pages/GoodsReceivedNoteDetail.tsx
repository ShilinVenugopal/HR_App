import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Boxes, FileDown, Printer, Send, Trash2, Unlock as UnlockIcon, Upload, X } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { Badge } from '../components/common/Badge';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { GrnItemInput, InventoryUnit, grnsApi, purchaseOrdersApi, uploadsApi } from '../api/modules';
import { apiErrorMessage } from '../api/client';
import { unitLabel } from '../utils/inventoryExcel';
import { exportGrnExcel } from '../utils/grnExcel';
import { SubmitForApprovalModal } from '../components/procurement/SubmitForApprovalModal';
import { DecisionModal, DecisionAction } from '../components/procurement/DecisionModal';

interface DraftItem {
  key: string;
  costCodeId: string;
  /// Display-only — the cost code is inherited from the source PO item and
  /// is never editable here, so we only need its label, not a lookup list.
  costCodeLabel: string;
  description: string;
  unit: InventoryUnit;
  qtyAsPerChallan: string;
  actualQtyReceived: string;
  acceptedQty: string;
  /// '' means "not yet selected" for gstPercent (dropdown: 5/18/40) — kept
  /// distinct from '0' so an unselected row doesn't look like a chosen 0%.
  unitRate: string;
  gstPercent: string;
  remarks: string;
}

let keyCounter = 0;
function newKey() {
  keyCounter += 1;
  return `grn-row-${keyCounter}`;
}

export default function GoodsReceivedNoteDetail() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const fromPoId = searchParams.get('fromPo');
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const { can, session } = useAuth();
  const queryClient = useQueryClient();

  const [projectId, setProjectId] = useState('');
  const [poId, setPoId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [receiptDate, setReceiptDate] = useState('');
  const [challanNumber, setChallanNumber] = useState('');
  const [challanDate, setChallanDate] = useState('');
  // GST Management module — the supplier's actual tax invoice (distinct
  // from the delivery challan above) and whether this GRN is intra- or
  // inter-state, which drives the CGST/SGST/IGST split computed server-side
  // for every item (see grn.service.ts computeItemData).
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [supplierInvoiceDate, setSupplierInvoiceDate] = useState('');
  const [gstType, setGstType] = useState<'INTRA' | 'INTER'>('INTRA');
  const [lrNumber, setLrNumber] = useState('');
  const [lrDate, setLrDate] = useState('');
  const [transporterName, setTransporterName] = useState('');
  const [createdByName, setCreatedByName] = useState('');
  const [invoiceFileUrl, setInvoiceFileUrl] = useState('');
  const [invoiceFileName, setInvoiceFileName] = useState('');
  const [uploadingInvoice, setUploadingInvoice] = useState(false);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [decisionAction, setDecisionAction] = useState<DecisionAction | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteInvoiceConfirmOpen, setDeleteInvoiceConfirmOpen] = useState(false);

  const { data: existing, isLoading } = useQuery({
    queryKey: ['grn', id],
    queryFn: () => grnsApi.get(id!),
    enabled: !isNew,
  });

  const { data: sourcePo } = useQuery({
    queryKey: ['po', fromPoId],
    queryFn: () => purchaseOrdersApi.get(fromPoId!),
    enabled: isNew && Boolean(fromPoId),
  });

  const grn = existing?.data;

  useEffect(() => {
    if (!grn) return;
    setProjectId(grn.projectId);
    setPoId(grn.poId);
    setSupplierName(grn.supplierName ?? '');
    setReceiptDate(grn.receiptDate ? grn.receiptDate.slice(0, 10) : '');
    setChallanNumber(grn.challanNumber ?? '');
    setChallanDate(grn.challanDate ? grn.challanDate.slice(0, 10) : '');
    setSupplierInvoiceNumber(grn.supplierInvoiceNumber ?? '');
    setSupplierInvoiceDate(grn.supplierInvoiceDate ? grn.supplierInvoiceDate.slice(0, 10) : '');
    setGstType(grn.items.some((it) => Number(it.igstAmount) > 0) ? 'INTER' : 'INTRA');
    setLrNumber(grn.lrNumber ?? '');
    setLrDate(grn.lrDate ? grn.lrDate.slice(0, 10) : '');
    setTransporterName(grn.transporterName ?? '');
    setCreatedByName(grn.createdByName ?? '');
    setInvoiceFileUrl(grn.invoiceFileUrl ?? '');
    setInvoiceFileName(grn.invoiceFileName ?? '');
    setItems(
      grn.items.map((it) => ({
        key: newKey(),
        costCodeId: it.costCodeId ?? '',
        costCodeLabel: it.costCode?.code ?? '',
        description: it.description,
        unit: it.unit,
        qtyAsPerChallan: String(it.qtyAsPerChallan),
        actualQtyReceived: String(it.actualQtyReceived),
        acceptedQty: String(it.acceptedQty),
        unitRate: Number(it.unitRate) ? String(it.unitRate) : '',
        gstPercent: Number(it.gstPercent) ? String(Number(it.gstPercent)) : '',
        remarks: it.remarks ?? '',
      }))
    );
  }, [grn]);

  useEffect(() => {
    if (!isNew || !sourcePo?.data) return;
    const po = sourcePo.data;
    setProjectId(po.projectId);
    setPoId(po.id);
    setSupplierName(po.vendor?.name ?? '');
    setItems(
      po.items.map((it) => ({
        key: newKey(),
        costCodeId: it.costCodeId ?? '',
        costCodeLabel: it.costCode?.code ?? '',
        description: it.description,
        unit: it.unit,
        qtyAsPerChallan: String(it.qty),
        actualQtyReceived: '',
        acceptedQty: '',
        unitRate: '',
        gstPercent: '',
        remarks: it.remarks ?? '',
      }))
    );
  }, [isNew, sourcePo]);

  const isEditable = isNew || grn?.status === 'DRAFT' || grn?.status === 'RETURNED';
  const canDecide = grn?.status === 'PENDING_APPROVAL' && can('GRN', 'approve');
  const canUpdateInventory = grn?.status === 'APPROVED' && !grn.inventoryUpdatedAt && can('GRN', 'edit');

  // Narrow exception to the lock above: if a Super Admin has deleted the
  // invoice from an otherwise-locked GRN, the original creator (or a Super
  // Admin) may upload a replacement without the rest of the form becoming
  // editable — no other field here is affected by this flag. createdById is
  // the authoritative owner when present; GRNs from before that column
  // existed fall back to submittedById, which every locked (i.e. submitted)
  // GRN already has.
  const isOwner = grn?.createdById ? grn.createdById === session?.user.id : Boolean(grn?.submittedById) && grn?.submittedById === session?.user.id;
  const canReuploadInvoiceWhileLocked = !isNew && !isEditable && Boolean(grn) && !grn?.invoiceFileUrl && (session?.user.role === 'SUPER_ADMIN' || isOwner);

  const updateRow = (key: string, patch: Partial<DraftItem>) => setItems((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const rejectedQtyFor = (row: DraftItem) => {
    const actual = Number(row.actualQtyReceived) || 0;
    const accepted = Number(row.acceptedQty) || 0;
    return Math.max(0, actual - accepted);
  };

  /// Live, display-only mirror of the server's computeItemData in
  /// grn.service.ts — amount is based on Accepted Qty (not the challan/
  /// actual qty), since that's what a GRN is billed on. The server always
  /// recomputes these on save, so this never has to be authoritative.
  const amountsFor = (row: DraftItem) => {
    const accepted = Number(row.acceptedQty) || 0;
    const unitRate = Number(row.unitRate) || 0;
    const gstPercent = Number(row.gstPercent) || 0;
    const amount = accepted * unitRate;
    const gstAmount = (amount * gstPercent) / 100;
    const totalAmount = amount + gstAmount;
    return { amount, gstAmount, totalAmount };
  };

  const buildItemsPayload = (): GrnItemInput[] =>
    items
      .filter((r) => r.description.trim())
      .map((r) => ({
        costCodeId: r.costCodeId || undefined,
        description: r.description.trim(),
        unit: r.unit,
        qtyAsPerChallan: Number(r.qtyAsPerChallan) || 0,
        actualQtyReceived: Number(r.actualQtyReceived) || 0,
        acceptedQty: Number(r.acceptedQty) || 0,
        unitRate: Number(r.unitRate) || 0,
        gstPercent: Number(r.gstPercent) || 0,
        gstType,
        remarks: r.remarks.trim() || undefined,
      }));

  const saveMutation = useMutation({
    mutationFn: async () => {
      const itemsPayload = buildItemsPayload();
      if (!itemsPayload.length) throw new Error('Add at least one item before saving');
      if (!poId) throw new Error('A source Purchase Order is required');
      const payload = {
        projectId,
        poId,
        supplierName: supplierName || undefined,
        receiptDate: receiptDate || undefined,
        challanNumber: challanNumber || undefined,
        challanDate: challanDate || undefined,
        supplierInvoiceNumber: supplierInvoiceNumber || undefined,
        supplierInvoiceDate: supplierInvoiceDate || undefined,
        lrNumber: lrNumber || undefined,
        lrDate: lrDate || undefined,
        transporterName: transporterName || undefined,
        createdByName: createdByName || undefined,
        // Sent as plain strings (not `|| undefined`) so that clearing the
        // invoice locally (the "Remove" control below) actually reaches the
        // backend as an explicit clear on Save, rather than being dropped
        // from the payload and leaving the old invoice in place.
        invoiceFileUrl,
        invoiceFileName,
        items: itemsPayload,
      };
      return isNew ? grnsApi.create(payload) : grnsApi.update(id!, payload);
    },
    onSuccess: (res) => {
      toast.success('Saved as Draft');
      queryClient.invalidateQueries({ queryKey: ['grns'] });
      // The source PO's "Pending GRN List" entry should show "GRN Created"
      // immediately, without a manual refresh.
      queryClient.invalidateQueries({ queryKey: ['approved-pos-for-grn'] });
      if (isNew) navigate(`/grns/${res.data.id}`, { replace: true });
      else queryClient.invalidateQueries({ queryKey: ['grn', id] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const handleInvoiceFileChange = async (file: File) => {
    setUploadingInvoice(true);
    try {
      const { url, originalName } = await uploadsApi.upload(file);
      setInvoiceFileUrl(url);
      setInvoiceFileName(originalName);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Invoice upload failed'));
    } finally {
      setUploadingInvoice(false);
    }
  };

  // Clears the invoice locally so the user can then upload a corrected one
  // (or leave it blank) — takes effect once "Save Draft" is clicked, same
  // as every other field on this editable form.
  const handleRemoveInvoiceLocal = () => {
    setInvoiceFileUrl('');
    setInvoiceFileName('');
  };

  // Super-Admin-only: deletes the uploaded invoice immediately via its own
  // endpoint, regardless of the GRN's lock status — for fixing an
  // incorrect/duplicate invoice on a GRN that's already been submitted or
  // approved, where the regular edit form is locked.
  const deleteInvoiceMutation = useMutation({
    mutationFn: () => grnsApi.removeInvoice(id!),
    onSuccess: () => {
      toast.success('Invoice deleted');
      setInvoiceFileUrl('');
      setInvoiceFileName('');
      setDeleteInvoiceConfirmOpen(false);
      queryClient.invalidateQueries({ queryKey: ['grn', id] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const submitMutation = useMutation({
    mutationFn: (approverId: string) => grnsApi.submit(id!, approverId),
    onSuccess: () => {
      toast.success('Submitted for approval');
      setSubmitModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['grn', id] });
      queryClient.invalidateQueries({ queryKey: ['grns'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const decisionMutation = useMutation({
    mutationFn: (vars: { action: DecisionAction; comments: string }) => {
      if (vars.action === 'APPROVE') return grnsApi.approve(id!, vars.comments || undefined);
      if (vars.action === 'REJECT') return grnsApi.reject(id!, vars.comments);
      return grnsApi.returnToSubmitter(id!, vars.comments);
    },
    onSuccess: (_res, vars) => {
      toast.success(vars.action === 'APPROVE' ? 'Approved' : vars.action === 'REJECT' ? 'Rejected' : 'Returned to submitter');
      setDecisionAction(null);
      queryClient.invalidateQueries({ queryKey: ['grn', id] });
      queryClient.invalidateQueries({ queryKey: ['grns'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const unlockMutation = useMutation({
    mutationFn: () => grnsApi.unlock(id!),
    onSuccess: () => {
      toast.success('Unlocked — back to Draft');
      queryClient.invalidateQueries({ queryKey: ['grn', id] });
      queryClient.invalidateQueries({ queryKey: ['grns'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const updateInventoryMutation = useMutation({
    mutationFn: () => grnsApi.updateInventory(id!),
    onSuccess: () => {
      toast.success('Inventory updated');
      queryClient.invalidateQueries({ queryKey: ['grn', id] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: () => grnsApi.remove(id!),
    onSuccess: () => {
      toast.success('Deleted');
      queryClient.invalidateQueries({ queryKey: ['grns'] });
      // The source PO's "Pending GRN List" entry should show "Create GRN"
      // again immediately, without a manual refresh.
      queryClient.invalidateQueries({ queryKey: ['approved-pos-for-grn'] });
      navigate('/grns');
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  if (!isNew && isLoading) return <p className="text-sm text-slate-400">Loading...</p>;

  return (
    <div>
      <PageHeader
        title={isNew ? 'New Goods Received Note' : `GRN ${grn?.grnNumber ?? ''}`}
        description={grn?.po?.poNumber ? `Against PO: ${grn.po.poNumber}` : 'Select a source Purchase Order, add items, and save as Draft'}
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button className="btn-secondary" onClick={() => navigate('/grns')}>
              <ArrowLeft size={16} /> Back
            </button>
            {grn && <Badge value={grn.status} />}
            {!isNew && grn && (
              <>
                <button className="btn-secondary" onClick={() => window.print()}>
                  <Printer size={16} /> Print
                </button>
                <button className="btn-secondary" onClick={() => exportGrnExcel(grn)}>
                  <FileDown size={16} /> Export Excel
                </button>
              </>
            )}
            {(isEditable || (canReuploadInvoiceWhileLocked && invoiceFileUrl)) && can('GRN', isNew ? 'add' : 'edit') && (
              <button className="btn-primary" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                Save Draft
              </button>
            )}
            {!isNew && isEditable && can('GRN', 'edit') && (
              <button className="btn-primary" onClick={() => setSubmitModalOpen(true)}>
                <Send size={16} /> Proceed for Approval
              </button>
            )}
            {!isNew &&
              grn &&
              ((grn.status === 'DRAFT' && can('GRN', 'delete')) ||
                (session?.user.role === 'SUPER_ADMIN' && grn.status !== 'DRAFT' && !grn.inventoryUpdatedAt)) && (
                <button className="btn-secondary text-red-600" onClick={() => setDeleteConfirmOpen(true)}>
                  <Trash2 size={16} /> Delete
                </button>
              )}
            {canDecide && (
              <>
                <button className="btn-primary" onClick={() => setDecisionAction('APPROVE')}>
                  Approve
                </button>
                <button className="btn-danger" onClick={() => setDecisionAction('REJECT')}>
                  Reject
                </button>
                <button className="btn-secondary" onClick={() => setDecisionAction('RETURN')}>
                  Return
                </button>
              </>
            )}
            {canUpdateInventory && (
              <button className="btn-primary" disabled={updateInventoryMutation.isPending} onClick={() => updateInventoryMutation.mutate()}>
                <Boxes size={16} /> Update Inventory
              </button>
            )}
            {!isNew && grn?.status === 'APPROVED' && !grn.inventoryUpdatedAt && session?.user.role === 'SUPER_ADMIN' && (
              <button className="btn-secondary" onClick={() => unlockMutation.mutate()}>
                <UnlockIcon size={16} /> Unlock
              </button>
            )}
          </div>
        }
      />

      <div className="card p-6">
        <div className="mb-6 flex items-start justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <p className="text-lg font-bold">FORAYS INNOVATIONS PVT LTD</p>
            <p className="text-xs text-slate-500">Mankanthanam Building, Mukkoottuthara, Kanjirappally, Kottayam Dist., Kerala, India – 686 510</p>
            <p className="mt-1 text-xl font-bold">GOODS RECEIVED NOTE</p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-4">
          <div>
            <label className="label">Supplier Name</label>
            {isEditable ? (
              <input className="input" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} />
            ) : (
              <p className="font-medium">{grn?.supplierName ?? '—'}</p>
            )}
          </div>
          <div>
            <label className="label">GRN Number</label>
            <p className="font-mono text-sm">{grn?.grnNumber ?? '(auto-generated on save)'}</p>
          </div>
          <div>
            <label className="label">Project</label>
            <p className="font-medium">{grn?.project?.projectName ?? sourcePo?.data?.project?.projectName ?? '—'}</p>
          </div>
          <div>
            <label className="label">Project Number</label>
            <p className="font-medium">{grn?.project?.projectNumber ?? sourcePo?.data?.project?.projectNumber ?? '—'}</p>
          </div>
          <div>
            <label className="label">P.O. Number</label>
            <p className="font-mono text-sm">{grn?.po?.poNumber ?? sourcePo?.data?.poNumber ?? '—'}</p>
          </div>
          <div>
            <label className="label">Receipt Date</label>
            {isEditable ? (
              <input type="date" className="input" value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} />
            ) : (
              <p className="font-medium">{grn?.receiptDate ? new Date(grn.receiptDate).toLocaleDateString() : '—'}</p>
            )}
          </div>
          <div>
            <label className="label">Challan Number</label>
            {isEditable ? (
              <input className="input" value={challanNumber} onChange={(e) => setChallanNumber(e.target.value)} />
            ) : (
              <p className="font-medium">{grn?.challanNumber ?? '—'}</p>
            )}
          </div>
          <div>
            <label className="label">Challan Date</label>
            {isEditable ? (
              <input type="date" className="input" value={challanDate} onChange={(e) => setChallanDate(e.target.value)} />
            ) : (
              <p className="font-medium">{grn?.challanDate ? new Date(grn.challanDate).toLocaleDateString() : '—'}</p>
            )}
          </div>
          <div>
            <label className="label">Supplier Invoice Number</label>
            {isEditable ? (
              <input className="input" value={supplierInvoiceNumber} onChange={(e) => setSupplierInvoiceNumber(e.target.value)} />
            ) : (
              <p className="font-medium">{grn?.supplierInvoiceNumber ?? '—'}</p>
            )}
          </div>
          <div>
            <label className="label">Supplier Invoice Date</label>
            {isEditable ? (
              <input type="date" className="input" value={supplierInvoiceDate} onChange={(e) => setSupplierInvoiceDate(e.target.value)} />
            ) : (
              <p className="font-medium">{grn?.supplierInvoiceDate ? new Date(grn.supplierInvoiceDate).toLocaleDateString() : '—'}</p>
            )}
          </div>
          <div>
            <label className="label">GST Type</label>
            {isEditable ? (
              <select className="input" value={gstType} onChange={(e) => setGstType(e.target.value as 'INTRA' | 'INTER')}>
                <option value="INTRA">Intra-State (CGST + SGST)</option>
                <option value="INTER">Inter-State (IGST)</option>
              </select>
            ) : (
              <p className="font-medium">{gstType === 'INTER' ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}</p>
            )}
          </div>
          <div>
            <label className="label">LR Number</label>
            {isEditable ? (
              <input className="input" value={lrNumber} onChange={(e) => setLrNumber(e.target.value)} />
            ) : (
              <p className="font-medium">{grn?.lrNumber ?? '—'}</p>
            )}
          </div>
          <div>
            <label className="label">LR Date</label>
            {isEditable ? (
              <input type="date" className="input" value={lrDate} onChange={(e) => setLrDate(e.target.value)} />
            ) : (
              <p className="font-medium">{grn?.lrDate ? new Date(grn.lrDate).toLocaleDateString() : '—'}</p>
            )}
          </div>
          <div>
            <label className="label">Transporter Name</label>
            {isEditable ? (
              <input className="input" value={transporterName} onChange={(e) => setTransporterName(e.target.value)} />
            ) : (
              <p className="font-medium">{grn?.transporterName ?? '—'}</p>
            )}
          </div>
          <div>
            <label className="label">Created By</label>
            {isEditable ? (
              <input
                className="input"
                value={createdByName}
                onChange={(e) => setCreatedByName(e.target.value)}
                placeholder="Name of the person creating this GRN"
              />
            ) : (
              <p className="font-medium">{grn?.createdByName ?? '—'}</p>
            )}
          </div>
          <div>
            <label className="label">Upload Invoice (optional)</label>
            {isEditable || canReuploadInvoiceWhileLocked ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className="btn-secondary inline-flex cursor-pointer items-center gap-2 px-2 py-1 text-xs">
                  <Upload size={14} />
                  {uploadingInvoice ? 'Uploading...' : 'Choose File'}
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleInvoiceFileChange(file);
                    }}
                  />
                </label>
                {invoiceFileUrl && (
                  <>
                    <a href={invoiceFileUrl} target="_blank" rel="noreferrer" className="text-xs text-brand-600 underline">
                      {invoiceFileName || 'View Invoice'}
                    </a>
                    <button
                      type="button"
                      className="btn-ghost p-1 text-red-500"
                      title="Remove Invoice (replace or leave blank, then Save Draft)"
                      onClick={handleRemoveInvoiceLocal}
                    >
                      <X size={14} />
                    </button>
                  </>
                )}
                {canReuploadInvoiceWhileLocked && (
                  <p className="w-full text-xs text-slate-400">
                    The invoice was removed from this {grn?.status.toLowerCase().replace('_', ' ')} GRN — upload a replacement and click Save Draft.
                  </p>
                )}
              </div>
            ) : grn?.invoiceFileUrl ? (
              <a href={grn.invoiceFileUrl} target="_blank" rel="noreferrer" className="font-medium text-brand-600 underline">
                {grn.invoiceFileName || 'View Invoice'}
              </a>
            ) : (
              <p className="font-medium">—</p>
            )}
            {/* Super Admin only — deletes the uploaded invoice immediately,
                regardless of the GRN's lock status (unlike the "Remove"
                control above, which only clears it locally until Save). */}
            {!isNew && grn?.invoiceFileUrl && session?.user.role === 'SUPER_ADMIN' && (
              <button
                type="button"
                className="btn-ghost mt-1 block px-2 py-1 text-xs text-red-600"
                disabled={deleteInvoiceMutation.isPending}
                onClick={() => setDeleteInvoiceConfirmOpen(true)}
              >
                <Trash2 size={13} className="mr-1 inline" /> Delete Invoice (Super Admin)
              </button>
            )}
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between bg-slate-100 px-3 py-2 text-sm font-semibold dark:bg-slate-800">
            <span>Items</span>
          </div>
          {/* Horizontal scroll (not overflow-hidden) — with 13 columns now
              that the pricing/GST block is in, letting the browser's table
              auto-layout shrink every column to fit the card would crush
              Unit Rate/GST Amount/Total Amount down to an unreadable sliver
              instead of just scrolling. */}
          <div className="overflow-x-auto">
          <table className="w-full min-w-[1150px] text-left text-xs">
            <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-2 py-1.5">Cost Code</th>
                <th className="px-2 py-1.5">Description</th>
                <th className="px-2 py-1.5">Unit</th>
                <th className="px-2 py-1.5">Qty as per Challan</th>
                <th className="px-2 py-1.5">Actual Qty Received</th>
                <th className="px-2 py-1.5">Accepted Qty</th>
                <th className="px-2 py-1.5">Rejected Qty</th>
                <th className="px-2 py-1.5">Unit Rate</th>
                <th className="px-2 py-1.5">Amount</th>
                <th className="px-2 py-1.5">GST %</th>
                <th className="px-2 py-1.5">GST Amount</th>
                <th className="px-2 py-1.5">Total Amount</th>
                <th className="px-2 py-1.5">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isEditable
                ? items.map((row) => {
                    const { amount, gstAmount, totalAmount } = amountsFor(row);
                    return (
                      <tr key={row.key}>
                        <td className="px-2 py-1.5">{row.costCodeLabel || '—'}</td>
                        <td className="px-1 py-1">
                          <input
                            className="input py-1 text-xs"
                            value={row.description}
                            onChange={(e) => updateRow(row.key, { description: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-1.5">{unitLabel(row.unit)}</td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            min="0"
                            className="input py-1 text-xs"
                            value={row.qtyAsPerChallan}
                            onChange={(e) => updateRow(row.key, { qtyAsPerChallan: e.target.value })}
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            min="0"
                            className="input py-1 text-xs"
                            value={row.actualQtyReceived}
                            onChange={(e) => updateRow(row.key, { actualQtyReceived: e.target.value })}
                          />
                        </td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            min="0"
                            className="input py-1 text-xs"
                            value={row.acceptedQty}
                            onChange={(e) => updateRow(row.key, { acceptedQty: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-1.5 text-slate-400">{rejectedQtyFor(row)}</td>
                        <td className="px-1 py-1">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className="input py-1 text-xs"
                            value={row.unitRate}
                            onChange={(e) => updateRow(row.key, { unitRate: e.target.value })}
                          />
                        </td>
                        <td className="px-2 py-1.5 text-slate-400">₹{amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="px-1 py-1">
                          <select className="input py-1 text-xs" value={row.gstPercent} onChange={(e) => updateRow(row.key, { gstPercent: e.target.value })}>
                            <option value="">Select</option>
                            <option value="5">5%</option>
                            <option value="18">18%</option>
                            <option value="40">40%</option>
                          </select>
                        </td>
                        <td className="px-2 py-1.5 text-slate-400">
                          ₹{gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-2 py-1.5 font-medium">
                          ₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-1 py-1">
                          <input className="input py-1 text-xs" value={row.remarks} onChange={(e) => updateRow(row.key, { remarks: e.target.value })} />
                        </td>
                      </tr>
                    );
                  })
                : grn?.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-2 py-1.5">{item.costCode?.code ?? '—'}</td>
                      <td className="px-2 py-1.5">{item.description}</td>
                      <td className="px-2 py-1.5">{unitLabel(item.unit)}</td>
                      <td className="px-2 py-1.5">{Number(item.qtyAsPerChallan)}</td>
                      <td className="px-2 py-1.5">{Number(item.actualQtyReceived)}</td>
                      <td className="px-2 py-1.5">{Number(item.acceptedQty)}</td>
                      <td className="px-2 py-1.5">{Number(item.rejectedQty)}</td>
                      <td className="px-2 py-1.5">₹{Number(item.unitRate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-2 py-1.5">₹{Number(item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-2 py-1.5">{Number(item.gstPercent)}%</td>
                      <td className="px-2 py-1.5">₹{Number(item.gstAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-2 py-1.5 font-medium">
                        ₹{Number(item.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-2 py-1.5">{item.remarks ?? '—'}</td>
                    </tr>
                  ))}
              {isEditable && items.length === 0 && (
                <tr>
                  <td colSpan={13} className="px-2 py-2 text-center text-slate-400">
                    No items — create this GRN from an Approved Purchase Order.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </div>

        {grn?.inventoryUpdatedAt && (
          <p className="mt-4 text-xs text-emerald-600 dark:text-emerald-400">
            Inventory updated on {new Date(grn.inventoryUpdatedAt).toLocaleString()} by {grn.inventoryUpdatedBy?.name ?? '—'}.
          </p>
        )}

        {!isNew && grn?.approvalHistory && grn.approvalHistory.length > 0 && (
          <div className="mt-8 print:hidden">
            <h3 className="mb-2 text-sm font-semibold">Approval History</h3>
            <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">By</th>
                    <th className="px-3 py-2">Comments</th>
                    <th className="px-3 py-2">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {grn.approvalHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="px-3 py-2">{h.action}</td>
                      <td className="px-3 py-2">{h.actedBy?.name ?? '—'}</td>
                      <td className="px-3 py-2">{h.comments ?? '—'}</td>
                      <td className="px-3 py-2">{new Date(h.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <SubmitForApprovalModal
        open={submitModalOpen}
        projectId={projectId}
        queryKey="grn-approvers"
        fetchApprovers={grnsApi.approvers}
        moduleLabel="Goods Received Note"
        onClose={() => setSubmitModalOpen(false)}
        onConfirm={(approverId) => submitMutation.mutate(approverId)}
        submitting={submitMutation.isPending}
      />

      <DecisionModal
        open={decisionAction !== null}
        action={decisionAction ?? 'APPROVE'}
        documentLabel="Goods Received Note"
        onClose={() => setDecisionAction(null)}
        onConfirm={(comments) => decisionAction && decisionMutation.mutate({ action: decisionAction, comments })}
        submitting={decisionMutation.isPending}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete Goods Received Note"
        message={
          grn?.status === 'DRAFT'
            ? `Delete Draft "${grn?.grnNumber}"? This cannot be undone.`
            : `"${grn?.grnNumber}" is ${grn?.status?.toLowerCase().replace('_', ' ')}, not a Draft. As Super Admin you can still permanently delete it, but this cannot be undone and will remove its approval history. Continue?`
        }
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          setDeleteConfirmOpen(false);
          deleteMutation.mutate();
        }}
      />

      <ConfirmDialog
        open={deleteInvoiceConfirmOpen}
        title="Delete Uploaded Invoice"
        message={`Delete the invoice "${invoiceFileName || grn?.invoiceFileName || 'file'}" uploaded against "${grn?.grnNumber}"? The GRN itself is not affected. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        confirmDisabled={deleteInvoiceMutation.isPending}
        onCancel={() => setDeleteInvoiceConfirmOpen(false)}
        onConfirm={() => deleteInvoiceMutation.mutate()}
      />
    </div>
  );
}
