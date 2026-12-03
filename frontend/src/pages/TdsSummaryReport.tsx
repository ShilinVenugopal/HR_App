import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Download, FileText, Receipt, HandCoins, Users, HardHat } from 'lucide-react';
import { tdsReportsApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import { useProjectOptions } from '../hooks/useLookups';
import { apiErrorMessage } from '../api/client';
import { exportTdsSummaryReportExcel } from '../utils/tdsReportsExcel';

function fmtMoney(value: number | null | undefined) {
  return `₹${Number(value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function currentFyStartYear() {
  const now = new Date();
  return now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
}

export default function TdsSummaryReportPage() {
  const projectOptions = useProjectOptions();
  const [projectId, setProjectId] = useState('');
  const [fyStartYear, setFyStartYear] = useState(currentFyStartYear());
  const [exportingPdf, setExportingPdf] = useState(false);

  const { data: report, isLoading } = useQuery({
    queryKey: ['tds-summary-report', projectId, fyStartYear],
    queryFn: () => tdsReportsApi.summary(fyStartYear, projectId || undefined),
  });

  const handleExportExcel = async () => {
    if (!report) return;
    try {
      await exportTdsSummaryReportExcel(report);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Export failed'));
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const { downloadPurchaseOrderPdf } = await import('../utils/purchaseOrderPdf');
      await downloadPurchaseOrderPdf('tds-summary-report', `TDS_Summary_Report_${fyStartYear}.pdf`);
    } catch (err) {
      toast.error(apiErrorMessage(err, 'PDF export failed'));
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="TDS Summary & Reports"
        description="Month-wise, party-wise and section-wise TDS Receivable and Payable figures for a financial year"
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
        <select className="input w-auto" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">All Projects</option>
          {projectOptions.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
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

      {isLoading && <div className="card p-8 text-center text-sm text-slate-500">Loading...</div>}

      {report && (
        <div id="tds-summary-report">
          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Total TDS Receivable" value={fmtMoney(report.totals.totalReceivable)} icon={Receipt} accent="brand" />
            <StatCard label="Total from Vendors" value={fmtMoney(report.totals.totalVendor)} icon={Users} accent="amber" />
            <StatCard label="Total from Subcontractors" value={fmtMoney(report.totals.totalSubcontractor)} icon={HardHat} accent="amber" />
            <StatCard label="Grand Total TDS" value={fmtMoney(report.totals.grandTotal)} icon={HandCoins} accent="red" />
          </div>

          <div className="card mb-6 overflow-hidden">
            <div className="bg-slate-100 px-4 py-3 dark:bg-slate-800">
              <p className="text-sm font-semibold">Month-wise Summary — {report.fyLabel} (Assessment Year {report.assessmentYear}-{String(report.assessmentYear + 1).slice(-2)})</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Month</th>
                    <th className="px-3 py-2.5">TDS Receivable</th>
                    <th className="px-3 py-2.5">TDS from Vendors</th>
                    <th className="px-3 py-2.5">TDS from Subcontractors</th>
                    <th className="px-3 py-2.5">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.monthWise.map((m) => (
                    <tr key={`${m.month}-${m.year}`}>
                      <td className="px-3 py-2.5 font-medium">{m.label}</td>
                      <td className="px-3 py-2.5">{fmtMoney(m.receivableTds)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(m.vendorTds)}</td>
                      <td className="px-3 py-2.5">{fmtMoney(m.subcontractorTds)}</td>
                      <td className="px-3 py-2.5 font-semibold">{fmtMoney(m.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-semibold dark:bg-slate-900">
                    <td className="px-3 py-2.5">Total</td>
                    <td className="px-3 py-2.5">{fmtMoney(report.totals.totalReceivable)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(report.totals.totalVendor)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(report.totals.totalSubcontractor)}</td>
                    <td className="px-3 py-2.5">{fmtMoney(report.totals.grandTotal)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="card overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">Party-wise Details</div>
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2">Party</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Total TDS</th>
                      <th className="px-3 py-2">Records</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.partyWise.map((p) => (
                      <tr key={`${p.partyType}-${p.partyName}`}>
                        <td className="px-3 py-2">{p.partyName}</td>
                        <td className="px-3 py-2 text-xs text-slate-500">{p.partyType}</td>
                        <td className="px-3 py-2">{fmtMoney(p.totalTds)}</td>
                        <td className="px-3 py-2">{p.recordCount}</td>
                      </tr>
                    ))}
                    {report.partyWise.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-4 text-center text-slate-400">
                          No records for this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">Section-wise Summary</div>
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2">Section</th>
                      <th className="px-3 py-2">Total TDS</th>
                      <th className="px-3 py-2">Records</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.sectionWise.map((s) => (
                      <tr key={s.section}>
                        <td className="px-3 py-2">{s.section}</td>
                        <td className="px-3 py-2">{fmtMoney(s.totalTds)}</td>
                        <td className="px-3 py-2">{s.recordCount}</td>
                      </tr>
                    ))}
                    {report.sectionWise.length === 0 && (
                      <tr>
                        <td colSpan={3} className="px-3 py-4 text-center text-slate-400">
                          No records for this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">Reconciliation Status</div>
            <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3">
              {(['NOT_RECONCILED', 'PARTIALLY_RECONCILED', 'RECONCILED'] as const).map((key) => (
                <div key={key} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
                  <p className="text-xs text-slate-400">{key.replace(/_/g, ' ')}</p>
                  <p className="mt-1 text-sm">
                    Receivable: <span className="font-semibold">{report.reconciliation.receivable[key] ?? 0}</span>
                  </p>
                  <p className="text-sm">
                    Payable: <span className="font-semibold">{report.reconciliation.payable[key] ?? 0}</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
