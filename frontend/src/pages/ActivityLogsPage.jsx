import { useCallback, useEffect, useState } from 'react';
import { Activity, Search } from 'lucide-react';
import DashboardLayout from '../components/layout/DashboardLayout';
import EmptyState from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/Skeleton';
import api, { formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const ACTION_OPTIONS = [
  'ALL',
  'UPLOAD',
  'VERSION_UPLOAD',
  'DOWNLOAD',
  'SHARE_CREATE',
  'SHARE_DOWNLOAD',
  'SHARE_REVOKE',
  'RESTORE',
  'DELETE',
  'MEMBER_JOIN',
  'INVITE_CREATE',
  'SETTINGS_UPDATE',
];

const ACTION_STYLES = {
  UPLOAD: 'bg-blue-50 text-blue-700 border-blue-200',
  VERSION_UPLOAD: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  DOWNLOAD: 'bg-slate-100 text-slate-700 border-slate-200',
  SHARE_CREATE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  SHARE_DOWNLOAD: 'bg-teal-50 text-teal-700 border-teal-200',
  SHARE_REVOKE: 'bg-amber-50 text-amber-700 border-amber-200',
  RESTORE: 'bg-violet-50 text-violet-700 border-violet-200',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function ActivityLogsPage() {
  const { activeTenant } = useAuth();
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const toast = useToast();

  const loadLogs = useCallback(async () => {
    if (!activeTenant?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get('/api/activity', {
        params: { action: actionFilter, search, limit: 100 },
      });
      setActivities(res.data.data.activities || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, actionFilter, search, toast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <DashboardLayout
      title="Activity Logs"
      subtitle={`Tenant-isolated audit trail for ${activeTenant?.name || 'workspace'}`}
    >
      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 flex flex-col sm:flex-row gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by file name, actor, or action..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {ACTION_OPTIONS.map((act) => (
            <option key={act} value={act}>
              {act === 'ALL' ? 'All Actions' : act}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <TableSkeleton rows={6} />
      ) : activities.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No activity logs found"
          description="File uploads, downloads, shares, restorations, and deletions in this workspace appear here."
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Action</th>
                  <th className="py-3.5 px-4">Actor</th>
                  <th className="py-3.5 px-4">File Reference</th>
                  <th className="py-3.5 px-4">Details</th>
                  <th className="py-3.5 px-5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {activities.map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          ACTION_STYLES[act.action] || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {act.action}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900 text-xs">{act.actorName}</p>
                      {act.actorEmail && (
                        <p className="text-[11px] text-slate-400">{act.actorEmail}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-800">
                      {act.fileName || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 font-mono">
                      {act.details?.versionNumber ? `v${act.details.versionNumber} ` : ''}
                      {act.details?.restoredFromVersion
                        ? `from v${act.details.restoredFromVersion} `
                        : ''}
                      {act.details?.deduplicated ? '• deduplicated ' : ''}
                      {act.details?.inviteCode ? `code: ${act.details.inviteCode}` : ''}
                    </td>
                    <td className="py-3.5 px-5 text-right text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(act.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
