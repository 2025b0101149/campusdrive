import { useCallback, useEffect, useState } from 'react';
import { Share2, Copy, Ban, Clock, ExternalLink } from 'lucide-react';
import DashboardLayout from '../components/layout/DashboardLayout';
import Badge from '../components/common/Badge';
import EmptyState from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/Skeleton';
import ConfirmDialog from '../components/common/ConfirmDialog';
import api, { API_BASE_URL, formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function SharedFilesPage() {
  const { activeTenant } = useAuth();
  const [links, setLinks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const toast = useToast();

  const loadLinks = useCallback(async () => {
    if (!activeTenant?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get('/api/shares');
      setLinks(res.data.data.shareLinks || []);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, toast]);

  useEffect(() => {
    loadLinks();
  }, [loadLinks]);

  const handleCopy = async (token) => {
    const url = `${API_BASE_URL}/s/${token}`;
    await navigator.clipboard.writeText(url);
    toast.success('Copied direct /s/:token share URL');
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await api.delete(`/api/shares/${revokeTarget.id}`);
      toast.success('Share link revoked immediately.');
      setRevokeTarget(null);
      loadLinks();
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setRevoking(false);
    }
  };

  return (
    <DashboardLayout
      title="Shared Files"
      subtitle="Manage 10-minute expiring share links in this workspace"
    >
      <div className="mb-6 flex items-center gap-3 p-4 rounded-2xl bg-slate-100 border border-slate-200 text-xs text-slate-700">
        <Clock className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          Every share link expires automatically after <strong>10 minutes</strong>. Expired links
          return <strong>HTTP 410 Gone</strong> and never expose Supabase Storage URLs.
        </span>
      </div>

      {loading ? (
        <TableSkeleton rows={5} />
      ) : links.length === 0 ? (
        <EmptyState
          icon={Share2}
          title="No share links created yet"
          description="Open My Files and click the Share icon on any document to generate a 10-minute expiring download link."
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Shared File</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Downloads</th>
                  <th className="py-3.5 px-4">Created By</th>
                  <th className="py-3.5 px-4">Expires At</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {links.map((link) => (
                  <tr key={link.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-2">
                        <Badge variant={link.fileType}>{link.fileType}</Badge>
                        <span className="font-semibold text-slate-900">{link.fileName}</span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-400 mt-1">
                        /s/{link.token.slice(0, 18)}...
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={link.status}>{link.status.toUpperCase()}</Badge>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700">
                      {link.downloadCount}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">{link.createdByName}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {formatDateTime(link.expiresAt)}
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-1.5">
                        {link.status === 'active' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCopy(link.token)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copy
                            </button>
                            <a
                              href={`/share/${link.token}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100"
                              title="Open Share Page"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                            <button
                              type="button"
                              onClick={() => setRevokeTarget(link)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                              title="Revoke Link"
                            >
                              <Ban className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={handleRevoke}
        loading={revoking}
        title="Revoke Share Link?"
        message={
          revokeTarget
            ? `Anyone attempting to download "${revokeTarget.fileName}" with this link will receive HTTP 403 Forbidden.`
            : ''
        }
        confirmText="Revoke Link"
      />
    </DashboardLayout>
  );
}
