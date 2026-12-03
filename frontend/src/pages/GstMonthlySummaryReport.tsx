import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Download, FileText } from 'lucide-react';
import { gstReportsApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { Badge } from '../components/common/Badge';
import { useGstRegistrationOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';
import { exportGstMonthlySummaryExcel } from '../utils/gstReportsExcel';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function fmtMoney(value: number | null | undefined) {
  return `₹${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function currentFyStartYear() {
  const now = new Date();
  const year = now.getFullYear();
  return now.getMonth() + 1 >= 4 ? year : year - 1;
}

export default function GstMonthlySummaryReportPage() {
  const registrationOptions = useGstRegistrationOptions();
  const [registrationId, setRegistrationId] = useState('');
  const [fyStartYear, setFyStartYear] = useState(currentFyStartYear());
  const [exportingPdf, setExportingPdf] = useState(false);

  const { data: report, isLoading } = useQuery({
    queryKey: ['gst-monthly-summary', registrationId, fyStartYear],
    queryFn: () => gstReportsApi.monthlySummary(registrationId, fyStartYear),
    enabled: Boolean(registrationId),
  });

  const registrationLabel = registrationOptions.find((r) => r.value === registrationId)?.label ?? '';

  const handleExportExcel = async () => {
    if (!report) return;
    try {
      await exportGstMonthlySummaryExcel(report, registrationLabel);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Export failed'));
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const { downloadPurchaseOrderPdf } = await import('../utils/purchaseOrderPdf');
      await downloadPurchaseOrderPdf('gst-monthly-summary-report', `GST_Monthly_Summary_${fyStartYear}.pdf`);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'PDF export failed'));
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Monthly GST Summary Report"
        description="Full output/input GST, liability, and payment figures for every month of a financial year"
        actions={
          report ? (
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-secondary" onClick={handleExportExcel}>
                <Download size={16} /> Export Excel
              </button>
              <button className="btn-secondary" disabled={exportingPdf} onClick={handleExportPdf}>
                <FileText size={16} /> {exportingPdf ? 'Generating...' : 'Export PDF'}
              </button>
            </div>
          ) : undefined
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
        <select className="input w-auto" value={fyStartYear} onChange={(e) => setFyStartYear(Number(e.target.value))}>
          {Array.from({ length: 6 }, (_, i) => currentFyStartYear() - i).map((y) => (
            <option key={y} value={y}>
              FY {y}-{String(y + 1).slice(-2)}
            </option>
          ))}
        </select>
      </div>

      {!registrationId && <div className="card p-8 text-center text-sm text-slate-500 dark:text-slate-400">Select a GST Registration and Financial Year to view the report.</div>}
      {registrationId && isLoading && <div className="card p-8 text-center text-sm text-slate-500">Loading...</div>}

      {report && (
        <div id="gst-monthly-summary-report" className="card overflow-hidden">
          <div className="bg-slate-100 px-4 py-3 dark:bg-slate-800">
            <p className="text-sm font-semibold">{registrationLabel}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{report.fyLabel}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2.5">Month</th>
                  <th className="px-3 py-2.5">Output CGST</th>
                  <th className="px-3 py-2.5">Output SGST</th>
                  <th className="px-3 py-2.5">Output IGST</th>
                  <th className="px-3 py-2.5">Input CGST</th>
                  <th className="px-3 py-2.5">Input SGST</th>
                  <th className="px-3 py-2.5">Input IGST</th>
                  <th className="px-3 py-2.5">Total GST Liability</th>
                  <th className="px-3 py-2.5">Balance Payable</th>
                  <th className="px-3 py-2.5">Paid</th>
                  <th className="px-3 py-2.5">Payment Status</th>
                  <th className="px-3 py-2.5">Return Filing Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.months.map((m) => {
                  const balancePayable = m.setoff ? m.setoff.balancePayable.cgst + m.setoff.balancePayable.sgst + m.setoff.balancePayable.igst : 0;
                  const paid = m.payments ? m.payments.cgstPaid + m.payments.sgstPaid + m.payments.igstPaid : 0;
                  return (
                    <tr key={`${m.filters.gstMonth}-${m.filters.gstYear}`}>
                      <td className="px-3 py-2.5 font-medium">
                        {MONTH_NAMES[m.filters.gstMonth - 1]} {m.filters.gstYear}
                      </td>
                      <td className="px-3 py-2.5">{fmtMoney(m.output.cgst)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(m.output.sgst)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(m.output.igst)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(m.input.cgst)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(m.input.sgst)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(m.input.igst)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(m.totalGstLiability)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(balancePayable)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(paid)}</td>
                      <td className="px-3 py-2.5">{m.paymentStatus !== 'NOT_APPLICABLE' ? <Badge value={m.paymentStatus} /> : '—'}</td>
                      <td className="px-3 py-2.5">{m.returnFilingStatus}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 font-semibold dark:bg-slate-900">
                  <td className="px-3 py-2.5">Total</td>
                  <td className="px-3 py-2.5">{fmtMoney(report.totals.outputCgst)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(report.totals.outputSgst)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(report.totals.outputIgst)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(report.totals.inputCgst)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(report.totals.inputSgst)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(report.totals.inputIgst)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(report.totals.totalGstLiability)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(report.totals.balancePayable)}</td>
                  <td className="px-3 py-2.5">{fmtMoney(report.totals.paid)}</td>
                  <td className="px-3 py-2.5" colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
