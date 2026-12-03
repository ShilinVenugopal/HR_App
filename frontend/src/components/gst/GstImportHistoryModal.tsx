import { useQuery } from '@tanstack/react-query';
import { Modal } from '../common/Modal';
import { Badge } from '../common/Badge';
import { GstImportBatchRecord } from '../../api/modules';

export function GstImportHistoryModal({
  open,
  onClose,
  registrationId,
  fetchHistory,
}: {
  open: boolean;
  onClose: () => void;
  registrationId: string;
  fetchHistory: (registrationId: string) => Promise<GstImportBatchRecord[]>;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ['gst-import-history', registrationId],
    queryFn: () => fetchHistory(registrationId),
    enabled: open && Boolean(registrationId),
  });

  return (
    <Modal open={open} onClose={onClose} title="Import / Sync History" size="lg">
      {isLoading && <p className="py-8 text-center text-sm text-slate-500">Loading...</p>}
      {!isLoading && (!data || data.length === 0) && <p className="py-8 text-center text-sm text-slate-500">No imports or syncs recorded yet.</p>}
      {!isLoading && data && data.length > 0 && (
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 font-semibold">File / Source</th>
                <th className="px-3 py-2 font-semibold">Total</th>
                <th className="px-3 py-2 font-semibold">Imported</th>
                <th className="px-3 py-2 font-semibold">Updated</th>
                <th className="px-3 py-2 font-semibold">Skipped</th>
                <th className="px-3 py-2 font-semibold">Failed</th>
                <th className="px-3 py-2 font-semibold">By</th>
                <th className="px-3 py-2 font-semibold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.map((b) => (
                <tr key={b.id}>
                  <td className="px-3 py-2">
                    {b.fileName.startsWith('AUTO_SYNC') ? <Badge value="AUTO_BILLING" label="Auto-Sync" /> : b.fileName}
                  </td>
                  <td className="px-3 py-2">{b.totalRows}</td>
                  <td className="px-3 py-2 text-emerald-600">{b.imported}</td>
                  <td className="px-3 py-2 text-blue-600">{b.updated}</td>
                  <td className="px-3 py-2 text-amber-600">{b.skipped}</td>
                  <td className="px-3 py-2 text-red-600">{b.failed}</td>
                  <td className="px-3 py-2">{b.importedBy?.name ?? '—'}</td>
                  <td className="px-3 py-2">{new Date(b.importedAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
