import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Calculator, Save, Send, CheckCircle2, RotateCcw, Lock, Unlock } from 'lucide-react';
import { GstSetoffCalculation, gstSetoffApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useGstRegistrationOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';
import { SubmitForApprovalModal } from '../components/procurement/SubmitForApprovalModal';
import { DecisionModal, DecisionAction } from '../components/procurement/DecisionModal';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function fmtMoney(value: string | number | null | undefined) {
  return `₹${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function GstSetoffCalculationPage() {
  const { can, isSuperAdmin, session } = useAuth();
  const queryClient = useQueryClient();
  const registrationOptions = useGstRegistrationOptions();

  const now = new Date();
  const [registrationId, setRegistrationId] = useState('');
  const [gstMonth, setGstMonth] = useState(String(now.getMonth() + 1));
  const [gstYear, setGstYear] = useState(String(now.getFullYear()));

  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [decisionAction, setDecisionAction] = useState<DecisionAction | null>(null);
  const [reopenModalOpen, setReopenModalOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [itcReversalInput, setItcReversalInput] = useState('');
  const [itcReclaimInput, setItcReclaimInput] = useState('');

  const filters = { registrationId: registrationId || undefined, gstMonth: Number(gstMonth), gstYear: Number(gstYear) };

  const { data: listData, isLoading } = useQuery({
    queryKey: ['gst-setoff-current', filters],
    queryFn: () => gstSetoffApi.list({ ...filters, pageSize: 1 }),
    enabled: Boolean(registrationId),
  });

  const current = listData?.data?.[0] ?? null;

  const { data: detail } = useQuery({
    queryKey: ['gst-setoff', current?.id],
    queryFn: () => gstSetoffApi.get(current!.id),
    enabled: Boolean(current?.id),
  });

  const record: GstSetoffCalculation | null = detail ?? current;

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['gst-setoff-current'] });
    queryClient.invalidateQueries({ queryKey: ['gst-setoff', record?.id] });
  };

  const calculateMutation = useMutation({
    mutationFn: () => {
      if (!registrationId) throw new Error('Select a GST Registration');
      return gstSetoffApi.calculate(registrationId, Number(gstMonth), Number(gstYear));
    },
    onSuccess: () => {
      toast.success('GST set-off calculated');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const saveDraftMutation = useMutation({
    mutationFn: () => {
      if (!record) throw new Error('No calculation to update');
      return gstSetoffApi.saveDraft(record.id, {
        itcReversal: itcReversalInput !== '' ? Number(itcReversalInput) : undefined,
        itcReclaim: itcReclaimInput !== '' ? Number(itcReclaimInput) : undefined,
      });
    },
    onSuccess: () => {
      toast.success('Draft saved and recalculated');
      setItcReversalInput('');
      setItcReclaimInput('');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const submitMutation = useMutation({
    mutationFn: (approverId: string) => gstSetoffApi.submit(record!.id, approverId),
    onSuccess: () => {
      toast.success('Submitted for verification');
      setSubmitModalOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const decisionMutation = useMutation({
    mutationFn: (vars: { action: DecisionAction; comments: string }) =>
      vars.action === 'APPROVE' ? gstSetoffApi.approve(record!.id, vars.comments || undefined) : gstSetoffApi.returnToSubmitter(record!.id, vars.comments),
    onSuccess: (_res, vars) => {
      toast.success(vars.action === 'APPROVE' ? 'Approved' : 'Returned to submitter');
      setDecisionAction(null);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const lockMutation = useMutation({
    mutationFn: () => gstSetoffApi.lock(record!.id),
    onSuccess: () => {
      toast.success('GST period locked');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const reopenMutation = useMutation({
    mutationFn: () => gstSetoffApi.reopen(record!.id, reopenReason.trim()),
    onSuccess: () => {
      toast.success('Period reopened as a new version');
      setReopenModalOpen(false);
      setReopenReason('');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const isDraft = record?.status === 'DRAFT';
  const canEdit = can('GST_SETOFF', 'edit');
  const canApprove = can('GST_SETOFF', 'approve');
  const isCurrentApprover = record?.currentApproverId === session?.user.id;

  return (
    <div>
      <PageHeader title="GST Set-off Calculation" description="Monthly Rule 88A utilisation of Input Tax Credit against Output GST liability" />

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
        {canEdit && (
          <button className="btn-primary" disabled={!registrationId || calculateMutation.isPending} onClick={() => calculateMutation.mutate()}>
            <Calculator size={16} /> {record ? 'Recalculate' : 'Calculate GST'}
          </button>
        )}
      </div>

      {!registrationId && <div className="card p-8 text-center text-sm text-slate-500 dark:text-slate-400">Select a GST Registration, Month and Year to view or calculate the set-off.</div>}

      {registrationId && !isLoading && !record && (
        <div className="card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No calculation exists yet for this period. Click <strong>Calculate GST</strong> to generate it from the Output/Input GST registers.
        </div>
      )}

      {record && (
        <>
          <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <Badge value={record.status} />
              <span className="text-sm text-slate-500">Version {record.version}</span>
              {record.reopenedFromId && <span className="text-xs text-amber-600">Reopened — {record.reopenReason}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isDraft && canEdit && (
                <button className="btn-primary" onClick={() => setSubmitModalOpen(true)}>
                  <Send size={16} /> Submit for Verification
                </button>
              )}
              {record.status === 'SUBMITTED' && canApprove && (isCurrentApprover || isSuperAdmin) && (
                <>
                  <button className="btn-primary" onClick={() => setDecisionAction('APPROVE')}>
                    <CheckCircle2 size={16} /> Approve
                  </button>
                  <button className="btn-secondary" onClick={() => setDecisionAction('RETURN')}>
                    <RotateCcw size={16} /> Return
                  </button>
                </>
              )}
              {record.status === 'APPROVED' && isSuperAdmin && (
                <button className="btn-primary" disabled={lockMutation.isPending} onClick={() => lockMutation.mutate()}>
                  <Lock size={16} /> Lock Monthly GST Period
                </button>
              )}
              {(record.status === 'APPROVED' || record.status === 'LOCKED') && isSuperAdmin && (
                <button className="btn-secondary" onClick={() => setReopenModalOpen(true)}>
                  <Unlock size={16} /> Reopen
                </button>
              )}
            </div>
          </div>

          <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="card p-4">
              <p className="text-xs text-slate-400">Total Output GST</p>
              <p className="text-xl font-bold">{fmtMoney(Number(record.outputCgst) + Number(record.outputSgst) + Number(record.outputIgst))}</p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-400">ITC Utilised</p>
              <p className="text-xl font-bold">
                {fmtMoney(
                  (Number(record.openingItcCgst) + Number(record.currentItcCgst) - Number(record.closingItcCgst)) +
                    (Number(record.openingItcSgst) + Number(record.currentItcSgst) - Number(record.closingItcSgst)) +
                    (Number(record.openingItcIgst) + Number(record.currentItcIgst) - Number(record.closingItcIgst))
                )}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-400">Balance Payable in Cash</p>
              <p className="text-xl font-bold text-red-600 dark:text-red-400">
                {fmtMoney(Number(record.balancePayableCgst) + Number(record.balancePayableSgst) + Number(record.balancePayableIgst))}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-xs text-slate-400">Closing ITC Balance</p>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                {fmtMoney(Number(record.closingItcCgst) + Number(record.closingItcSgst) + Number(record.closingItcIgst))}
              </p>
            </div>
          </div>

          <div className="card mb-6 overflow-hidden">
            <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">GST Set-off Working (Rule 88A)</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5">IGST</th>
                    <th className="px-4 py-2.5">CGST</th>
                    <th className="px-4 py-2.5">SGST</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(record.setoffMatrix ?? []).map((row) => (
                    <tr key={row.description}>
                      <td className="px-4 py-2.5 font-medium">{row.description}</td>
                      <td className="px-4 py-2.5">{fmtMoney(row.igst)}</td>
                      <td className="px-4 py-2.5">{fmtMoney(row.cgst)}</td>
                      <td className="px-4 py-2.5">{fmtMoney(row.sgst)}</td>
                    </tr>
                  ))}
                  {!record.setoffMatrix && (
                    <tr>
                      <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                        Not yet calculated.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {isDraft && canEdit && (
            <div className="card mb-6 p-4">
              <p className="mb-3 text-sm font-semibold">Manual Adjustments</p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="label">ITC Reversal</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input"
                    placeholder={String(record.itcReversal)}
                    value={itcReversalInput}
                    onChange={(e) => setItcReversalInput(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">ITC Reclaim</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="input"
                    placeholder={String(record.itcReclaim)}
                    value={itcReclaimInput}
                    onChange={(e) => setItcReclaimInput(e.target.value)}
                  />
                </div>
                <div>
                  <label className="label">Ineligible ITC (informational)</label>
                  <p className="font-medium">{fmtMoney(record.ineligibleItc)}</p>
                </div>
              </div>
              <button className="btn-secondary mt-4" disabled={saveDraftMutation.isPending} onClick={() => saveDraftMutation.mutate()}>
                <Save size={16} /> Save Draft
              </button>
            </div>
          )}

          {record.approvalHistory && record.approvalHistory.length > 0 && (
            <div className="card overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">Approval History</div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Action</th>
                      <th className="px-4 py-2.5">By</th>
                      <th className="px-4 py-2.5">Comments</th>
                      <th className="px-4 py-2.5">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {record.approvalHistory.map((h) => (
                      <tr key={h.id}>
                        <td className="px-4 py-2.5">{h.action}</td>
                        <td className="px-4 py-2.5">{h.actedBy?.name ?? '—'}</td>
                        <td className="px-4 py-2.5">{h.comments ?? '—'}</td>
                        <td className="px-4 py-2.5">{new Date(h.createdAt).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      <SubmitForApprovalModal
        open={submitModalOpen}
        projectId={registrationId}
        queryKey="gst-setoff-approvers"
        fetchApprovers={() => gstSetoffApi.approvers()}
        moduleLabel="GST Set-off Calculation"
        onClose={() => setSubmitModalOpen(false)}
        onConfirm={(approverId) => submitMutation.mutate(approverId)}
        submitting={submitMutation.isPending}
      />

      <DecisionModal
        open={decisionAction !== null}
        action={decisionAction ?? 'APPROVE'}
        documentLabel="GST Set-off Calculation"
        onClose={() => setDecisionAction(null)}
        onConfirm={(comments) => decisionAction && decisionMutation.mutate({ action: decisionAction, comments })}
        submitting={decisionMutation.isPending}
      />

      <Modal
        open={reopenModalOpen}
        onClose={() => setReopenModalOpen(false)}
        title="Reopen GST Period"
        size="sm"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setReopenModalOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={reopenMutation.isPending || !reopenReason.trim()} onClick={() => reopenMutation.mutate()}>
              Reopen
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-slate-500">
            This creates a new version (v{(record?.version ?? 1) + 1}) for correction — the current {record?.status.toLowerCase()} record is preserved
            exactly as-is for audit.
          </p>
          <div>
            <label className="label">Reason *</label>
            <textarea className="input" rows={3} value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
