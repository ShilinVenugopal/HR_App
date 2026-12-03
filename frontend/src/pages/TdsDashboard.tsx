import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Receipt, HandCoins, Landmark, AlertTriangle, Users, HardHat } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import { tdsDashboardApi } from '../api/modules';
import { useProjectOptions } from '../hooks/useLookups';

function fmtMoney(value: number | null | undefined) {
  if (value === null || value === undefined) return '—';
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function currentFyStartYear() {
  const now = new Date();
  return now.getMonth() + 1 >= 4 ? now.getFullYear() : now.getFullYear() - 1;
}

const RECON_LABELS: Record<string, string> = {
  NOT_RECONCILED: 'Not Reconciled',
  PARTIALLY_RECONCILED: 'Partially Reconciled',
  RECONCILED: 'Reconciled',
};

export default function TdsDashboard() {
  const projectOptions = useProjectOptions();
  const [projectId, setProjectId] = useState('');
  const [financialYear, setFinancialYear] = useState(String(currentFyStartYear()));

  const filters = { projectId: projectId || undefined, financialYear: Number(financialYear) };
  const { data, isLoading } = useQuery({ queryKey: ['tds-dashboard', filters], queryFn: () => tdsDashboardApi.get(filters) });

  return (
    <div>
      <PageHeader title="TDS Dashboard" description="Consolidated TDS Receivable, TDS Payable and deposit position for the selected financial year" />

      <div className="card mb-6 flex flex-wrap items-center gap-3 p-4">
        <select className="input w-auto" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">All Projects</option>
          {projectOptions.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={financialYear} onChange={(e) => setFinancialYear(e.target.value)}>
          {Array.from({ length: 6 }, (_, i) => currentFyStartYear() - i).map((y) => (
            <option key={y} value={y}>
              FY {y}-{String(y + 1).slice(-2)}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total TDS Receivable" value={fmtMoney(data?.receivable.totalTdsDeducted)} icon={Receipt} loading={isLoading} accent="brand" />
        <StatCard label="TDS Deducted from Vendors" value={fmtMoney(data?.payable.totalDeductedFromVendors)} icon={Users} loading={isLoading} accent="amber" />
        <StatCard label="TDS Deducted from Subcontractors" value={fmtMoney(data?.payable.totalDeductedFromSubcontractors)} icon={HardHat} loading={isLoading} accent="amber" />
        <StatCard label="Total Payable to IT Dept" value={fmtMoney(data?.payable.totalPayableToItDept)} icon={HandCoins} loading={isLoading} accent="red" />
        <StatCard label="Total Deposited" value={fmtMoney(data?.deposits.totalDeposited)} icon={Landmark} loading={isLoading} accent="emerald" />
        <StatCard label="Pending Deposits" value={fmtMoney(data?.deposits.pendingDeposits)} icon={AlertTriangle} loading={isLoading} accent="red" />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">TDS Receivable — Reconciliation Status</div>
          <div className="grid grid-cols-3 gap-4 p-4">
            {Object.entries(RECON_LABELS).map(([key, label]) => (
              <div key={key} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
                <p className="text-xs text-slate-400">{label}</p>
                <p className="mt-1 text-lg font-bold">{data?.receivable.reconciliation[key] ?? 0}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4 border-t border-slate-200 p-4 text-sm dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-400">Total Invoice Amount</p>
              <p className="font-semibold">{fmtMoney(data?.receivable.totalInvoiceAmount)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Total Payment Received</p>
              <p className="font-semibold">{fmtMoney(data?.receivable.totalPaymentReceived)}</p>
            </div>
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">TDS Payable — Reconciliation Status</div>
          <div className="grid grid-cols-3 gap-4 p-4">
            {Object.entries(RECON_LABELS).map(([key, label]) => (
              <div key={key} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
                <p className="text-xs text-slate-400">{label}</p>
                <p className="mt-1 text-lg font-bold">{data?.payable.reconciliation[key] ?? 0}</p>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4 border-t border-slate-200 p-4 text-sm dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-400">Vendor Records</p>
              <p className="font-semibold">{data?.payable.vendorRecordCount ?? 0}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Subcontractor Records</p>
              <p className="font-semibold">{data?.payable.subcontractorRecordCount ?? 0}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">TDS Deposit Position (IT Department)</div>
        <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-400">Total Payable to IT Dept</p>
            <p className="text-lg font-bold">{fmtMoney(data?.payable.totalPayableToItDept)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Total Deposited</p>
            <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{fmtMoney(data?.deposits.totalDeposited)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Pending Deposits</p>
            <p className={`text-lg font-bold ${(data?.deposits.pendingDeposits ?? 0) > 0 ? 'text-red-600 dark:text-red-400' : ''}`}>{fmtMoney(data?.deposits.pendingDeposits)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Interest + Late Fees</p>
            <p className="text-lg font-bold">{fmtMoney((data?.deposits.interest ?? 0) + (data?.deposits.lateFees ?? 0))}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
