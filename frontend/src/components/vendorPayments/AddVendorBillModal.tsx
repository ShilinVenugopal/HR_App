import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Modal } from '../common/Modal';
import { apiErrorMessage } from '../../api/client';
import { TDS_PERCENTAGE_OPTIONS, TdsCalculationMode, vendorPaymentsApi } from '../../api/modules';
import { useProjectOptions, useVendorOptions } from '../../hooks/useLookups';
import { computeAutoTds, formatRupees } from '../../utils/subcontractorCalc';

const emptyForm = {
  projectId: '',
  vendorId: '',
  invoiceNumber: '',
  invoiceDate: '',
  invoiceAmount: '',
  tdsSection: '',
  tdsPercentage: '',
  tdsAmount: '0',
  remarks: '',
};

export function AddVendorBillModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const projectOptions = useProjectOptions();
  const vendorOptions = useVendorOptions();

  const [form, setForm] = useState(emptyForm);
  const [tdsMode, setTdsMode] = useState<TdsCalculationMode>('AUTO');

  const reset = () => {
    setForm(emptyForm);
    setTdsMode('AUTO');
  };

  const invoiceAmount = Number(form.invoiceAmount) || 0;
  const tdsAmount = Number(form.tdsAmount) || 0;
  const netPayableAmount = Math.round((invoiceAmount - tdsAmount) * 100) / 100;

  const handleInvoiceAmountChange = (value: string) => {
    setForm((f) => {
      const next = { ...f, invoiceAmount: value };
      if (tdsMode === 'AUTO' && f.tdsPercentage) {
        next.tdsAmount = String(computeAutoTds(Number(value) || 0, Number(f.tdsPercentage)));
      }
      return next;
    });
  };

  const handlePercentageChange = (value: string) => {
    setTdsMode('AUTO');
    setForm((f) => ({ ...f, tdsPercentage: value, tdsAmount: value ? String(computeAutoTds(Number(f.invoiceAmount) || 0, Number(value))) : '0' }));
  };

  const handleManualTdsAmount = (value: string) => {
    setTdsMode('MANUAL');
    setForm((f) => ({ ...f, tdsAmount: value }));
  };

  const resetToAuto = () => {
    setTdsMode('AUTO');
    setForm((f) => ({ ...f, tdsAmount: f.tdsPercentage ? String(computeAutoTds(Number(f.invoiceAmount) || 0, Number(f.tdsPercentage))) : '0' }));
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!form.projectId) throw new Error('Project is required');
      if (!form.vendorId) throw new Error('Vendor is required');
      if (!form.invoiceNumber.trim()) throw new Error('Invoice Number is required');
      if (!form.invoiceDate) throw new Error('Invoice Date is required');
      if (!(invoiceAmount >= 0) || form.invoiceAmount === '') throw new Error('Invoice Amount is required');

      return vendorPaymentsApi.create({
        projectId: form.projectId,
        vendorId: form.vendorId,
        invoiceNumber: form.invoiceNumber.trim(),
        invoiceDate: form.invoiceDate,
        invoiceAmount,
        tdsSection: form.tdsSection.trim() || undefined,
        tdsPercentage: form.tdsPercentage ? Number(form.tdsPercentage) : undefined,
        tdsAmount,
        tdsCalculationMode: tdsMode,
        remarks: form.remarks.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Vendor bill saved successfully');
      queryClient.invalidateQueries({ queryKey: ['vendor-bills'] });
      queryClient.invalidateQueries({ queryKey: ['vendor-bill-totals'] });
      reset();
      onClose();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  return (
    <Modal
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Add New Vendor Bill"
      size="lg"
      footer={
        <>
          <button
            className="btn-secondary"
            onClick={() => {
              reset();
              onClose();
            }}
          >
            Cancel
          </button>
          <button className="btn-primary" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            Save
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Project *</label>
            <select className="input" value={form.projectId} onChange={(e) => setForm((f) => ({ ...f, projectId: e.target.value }))}>
              <option value="">Select Project</option>
              {projectOptions.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Vendor Name *</label>
            <select className="input" value={form.vendorId} onChange={(e) => setForm((f) => ({ ...f, vendorId: e.target.value }))}>
              <option value="">Select Vendor</option>
              {vendorOptions.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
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

        <div>
          <label className="label">Invoice Amount *</label>
          <input type="number" min="0" step="0.01" className="input" value={form.invoiceAmount} onChange={(e) => handleInvoiceAmountChange(e.target.value)} />
        </div>

        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="label">TDS Section</label>
              <input className="input" placeholder="e.g. 194C" value={form.tdsSection} onChange={(e) => setForm((f) => ({ ...f, tdsSection: e.target.value }))} />
            </div>
            <div>
              <label className="label">TDS Percentage</label>
              <select className="input" value={form.tdsPercentage} onChange={(e) => handlePercentageChange(e.target.value)}>
                <option value="">No TDS</option>
                {TDS_PERCENTAGE_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}%
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">TDS Amount</label>
              <input type="number" min="0" step="0.01" className="input" value={form.tdsAmount} onChange={(e) => handleManualTdsAmount(e.target.value)} />
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs">
            <span className={tdsMode === 'AUTO' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
              {tdsMode === 'AUTO' ? 'Auto Calculated' : 'Manually Entered'}
            </span>
            {tdsMode === 'MANUAL' && (
              <button type="button" className="text-brand-600 underline" onClick={resetToAuto}>
                Reset to Auto Calculation
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="label">Remarks</label>
          <textarea className="input" rows={2} value={form.remarks} onChange={(e) => setForm((f) => ({ ...f, remarks: e.target.value }))} />
        </div>

        <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
          <p className="text-xs text-slate-400">Net Payable Amount (Invoice Amount − TDS Amount)</p>
          <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{formatRupees(netPayableAmount)}</p>
        </div>
      </div>
    </Modal>
  );
}
