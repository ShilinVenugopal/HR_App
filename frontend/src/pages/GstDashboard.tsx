import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Receipt, PackageCheck, ShieldCheck, ShieldAlert, Scale, Wallet, Landmark, FileCheck2 } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import { Badge } from '../components/common/Badge';
import { gstDashboardApi } from '../api/modules';
import { useCostCodeOptions, useGstRegistrationOptions, useProjectOptions } from '../hooks/useLookups';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function fmtMoney(value: number | null | undefined) {
  if (value === null || value === undefined) return '—';
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function GstDashboard() {
  const registrationOptions = useGstRegistrationOptions();
  const projectOptions = useProjectOptions();
  const costCodeOptions = useCostCodeOptions();

  const now = new Date();
  const [registrationId, setRegistrationId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [costCodeId, setCostCodeId] = useState('');
  const [gstMonth, setGstMonth] = useState(String(now.getMonth() + 1));
  const [gstYear, setGstYear] = useState(String(now.getFullYear()));

  const filters = {
    registrationId: registrationId || undefined,
    projectId: projectId || undefined,
    costCodeId: costCodeId || undefined,
    gstMonth: Number(gstMonth),
    gstYear: Number(gstYear),
  };

  const { data, isLoading } = useQuery({ queryKey: ['gst-dashboard', filters], queryFn: () => gstDashboardApi.get(filters) });

  const registrationLevel = Boolean(registrationId) && !projectId && !costCodeId;

  return (
    <div>
      <PageHeader title="GST Dashboard" description="Consolidated Output/Input GST, ITC, set-off and payment position for the selected period" />

      <div className="card mb-6 flex flex-wrap items-center gap-3 p-4">
        <select className="input w-auto" value={registrationId} onChange={(e) => setRegistrationId(e.target.value)}>
          <option value="">All Registrations</option>
          {registrationOptions.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">All Projects</option>
          {projectOptions.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={costCodeId} onChange={(e) => setCostCodeId(e.target.value)}>
          <option value="">All Cost Codes</option>
          {costCodeOptions.map((c) => (
            <option key={c.value} value={c.value}>
              {c.code} — {c.name}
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
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Output GST (Sales)" value={fmtMoney(data?.output.total)} icon={Receipt} loading={isLoading} accent="brand" />
        <StatCard label="Total Input GST (Purchases)" value={fmtMoney(data?.input.total)} icon={PackageCheck} loading={isLoading} accent="brand" />
        <StatCard label="Eligible Input Tax Credit (ITC)" value={fmtMoney(data?.itcByEligibility.ELIGIBLE)} icon={ShieldCheck} loading={isLoading} accent="emerald" />
        <StatCard label="Ineligible Input GST" value={fmtMoney(data?.itcByEligibility.INELIGIBLE)} icon={ShieldAlert} loading={isLoading} accent="red" />
        <StatCard label="Total GST Liability" value={fmtMoney(data?.totalGstLiability)} icon={Scale} loading={isLoading} accent="amber" />
        <StatCard
          label="ITC Utilised"
          value={registrationLevel && data?.setoff ? fmtMoney(data.setoff.itcUtilised.cgst + data.setoff.itcUtilised.sgst + data.setoff.itcUtilised.igst) : 'Not Yet Calculated'}
          icon={Wallet}
          loading={isLoading}
          accent="brand"
        />
        <StatCard
          label="Balance GST Payable in Cash"
          value={registrationLevel && data?.setoff ? fmtMoney(data.setoff.balancePayable.cgst + data.setoff.balancePayable.sgst + data.setoff.balancePayable.igst) : 'Not Yet Calculated'}
          icon={Landmark}
          loading={isLoading}
          accent="red"
        />
        <StatCard
          label="Closing ITC Balance"
          value={registrationLevel && data?.setoff ? fmtMoney(data.setoff.closingItc.cgst + data.setoff.closingItc.sgst + data.setoff.closingItc.igst) : 'Not Yet Calculated'}
          icon={ShieldCheck}
          loading={isLoading}
          accent="emerald"
        />
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="card p-5">
          <p className="mb-1 text-sm font-medium text-slate-500 dark:text-slate-400">GST Payment Status</p>
          {registrationLevel ? <Badge value={data?.paymentStatus ?? 'NOT_APPLICABLE'} /> : <p className="text-xs text-slate-400">Select a single GST Registration (no Project/Cost Code filter) to see payment status.</p>}
        </div>
        <div className="card p-5">
          <p className="mb-1 text-sm font-medium text-slate-500 dark:text-slate-400">GST Return Filing Status</p>
          {registrationLevel ? (
            <p className="text-lg font-semibold">{data?.returnFilingStatus ?? 'Not Started'}</p>
          ) : (
            <p className="text-xs text-slate-400">Select a single GST Registration (no Project/Cost Code filter) to see filing status.</p>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">CGST / SGST / IGST Breakdown</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5">CGST</th>
                <th className="px-4 py-2.5">SGST</th>
                <th className="px-4 py-2.5">IGST</th>
                <th className="px-4 py-2.5">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              <tr>
                <td className="px-4 py-2.5 font-medium">Output GST (Sales)</td>
                <td className="px-4 py-2.5">{fmtMoney(data?.output.cgst)}</td>
                <td className="px-4 py-2.5">{fmtMoney(data?.output.sgst)}</td>
                <td className="px-4 py-2.5">{fmtMoney(data?.output.igst)}</td>
                <td className="px-4 py-2.5 font-semibold">{fmtMoney(data?.output.total)}</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">Input GST (Purchases)</td>
                <td className="px-4 py-2.5">{fmtMoney(data?.input.cgst)}</td>
                <td className="px-4 py-2.5">{fmtMoney(data?.input.sgst)}</td>
                <td className="px-4 py-2.5">{fmtMoney(data?.input.igst)}</td>
                <td className="px-4 py-2.5 font-semibold">{fmtMoney(data?.input.total)}</td>
              </tr>
              {registrationLevel && data?.setoff && (
                <>
                  <tr>
                    <td className="px-4 py-2.5 font-medium">ITC Utilised</td>
                    <td className="px-4 py-2.5">{fmtMoney(data.setoff.itcUtilised.cgst)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(data.setoff.itcUtilised.sgst)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(data.setoff.itcUtilised.igst)}</td>
                    <td className="px-4 py-2.5 font-semibold">{fmtMoney(data.setoff.itcUtilised.cgst + data.setoff.itcUtilised.sgst + data.setoff.itcUtilised.igst)}</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-medium">Balance Payable in Cash</td>
                    <td className="px-4 py-2.5">{fmtMoney(data.setoff.balancePayable.cgst)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(data.setoff.balancePayable.sgst)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(data.setoff.balancePayable.igst)}</td>
                    <td className="px-4 py-2.5 font-semibold">
                      {fmtMoney(data.setoff.balancePayable.cgst + data.setoff.balancePayable.sgst + data.setoff.balancePayable.igst)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-medium">Closing ITC Balance</td>
                    <td className="px-4 py-2.5">{fmtMoney(data.setoff.closingItc.cgst)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(data.setoff.closingItc.sgst)}</td>
                    <td className="px-4 py-2.5">{fmtMoney(data.setoff.closingItc.igst)}</td>
                    <td className="px-4 py-2.5 font-semibold">{fmtMoney(data.setoff.closingItc.cgst + data.setoff.closingItc.sgst + data.setoff.closingItc.igst)}</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-6 card overflow-hidden">
        <div className="bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">Input GST by ITC Eligibility</div>
        <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
          {(['ELIGIBLE', 'INELIGIBLE', 'PARTIALLY_ELIGIBLE', 'PENDING_VERIFICATION'] as const).map((key) => (
            <div key={key} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
              <Badge value={key} />
              <p className="mt-1.5 text-lg font-bold">{fmtMoney(data?.itcByEligibility[key])}</p>
            </div>
          ))}
        </div>
      </div>

      {registrationLevel && data?.payments && (
        <div className="mt-6 card overflow-hidden">
          <div className="flex items-center gap-2 bg-slate-100 px-4 py-2.5 text-sm font-semibold dark:bg-slate-800">
            <FileCheck2 size={16} /> GST Payments Recorded This Period
          </div>
          <div className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-slate-400">CGST Paid</p>
              <p className="text-lg font-bold">{fmtMoney(data.payments.cgstPaid)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">SGST Paid</p>
              <p className="text-lg font-bold">{fmtMoney(data.payments.sgstPaid)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">IGST Paid</p>
              <p className="text-lg font-bold">{fmtMoney(data.payments.igstPaid)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Interest</p>
              <p className="text-lg font-bold">{fmtMoney(data.payments.interest)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Late Fees</p>
              <p className="text-lg font-bold">{fmtMoney(data.payments.lateFees)}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Other</p>
              <p className="text-lg font-bold">{fmtMoney(data.payments.otherAmount)}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
