import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, History, RotateCcw, Download, CheckCircle2, Info } from 'lucide-react';
import DashboardLayout from '../components/layout/DashboardLayout';
import ConfirmDialog from '../components/common/ConfirmDialog';
import Badge from '../components/common/Badge';
import { TableSkeleton } from '../components/common/Skeleton';
import api, { formatDateTime } from '../services/api';
import { SYSTEM_CONFIG } from '../config/systemConfig';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function VersionHistoryPage() {
  const { id } = useParams();
  const { activeTenant } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const toast = useToast();

  const loadVersions = useCallback(async () => {
    if (!activeTenant?.id || !id) return;
    setLoading(true);
    try {
      const res = await api.get(`/api/files/${id}/versions`);
      setData(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, id, toast]);

  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  const handleDownloadVersion = async (version) => {
    try {
      const res = await api.get(`/api/files/${id}/download`, {
        params: { versionId: version.id },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `v${version.versionNumber}-${data.file.originalName}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded v${version.versionNumber}`);
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const handleRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const res = await api.post(`/api/files/${id}/versions/${restoreTarget.id}/restore`);
      const v = res.data.data.restoredVersion;
      toast.success(
        `Restored v${v.restoredFromVersion} as new active version v${v.versionNumber}!`
      );
      setRestoreTarget(null);
      loadVersions();
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <DashboardLayout
      title="File Version History"
      subtitle={
        data?.file
          ? `${data.file.originalName} • Latest ${SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE} versions retained`
          : 'Loading versions...'
      }
    >
      <div className="mb-4 flex items-center justify-between">
        <Link
          to="/files"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to My Files
        </Link>
        {data?.file && (
          <Link
            to={`/files/${data.file.id}/preview`}
            className="text-sm font-semibold text-blue-600 hover:text-blue-700"
          >
            Preview Current Version →
          </Link>
        )}
      </div>

      <div className="mb-6 flex items-start gap-3 p-4 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          CampusDrive automatically retains up to{' '}
          <strong>{SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE} latest versions</strong> per file. Older
          versions beyond 3 are automatically purged from PostgreSQL and Supabase Storage. Every
          retained version is counted in your 15 MB tenant quota.
        </p>
      </div>

      {loading ? (
        <TableSkeleton rows={3} />
      ) : !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
          File version history could not be loaded.
        </div>
      ) : (
        <div className="space-y-3">
          {data.versions.map((ver) => (
            <div
              key={ver.id}
              className={`bg-white rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                ver.isCurrent ? 'border-blue-300 ring-1 ring-blue-100' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start gap-4">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    ver.isCurrent ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-slate-900">
                      Version v{ver.versionNumber}
                    </span>
                    {ver.isCurrent && (
                      <Badge variant="active">
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        Current Active
                      </Badge>
                    )}
                    {ver.isRestored && (
                      <Badge variant="DOCX">Restored from v{ver.restoredFromVersion}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {ver.sizeFormatted} • Uploaded by <strong>{ver.uploaderName}</strong> on{' '}
                    {formatDateTime(ver.createdAt)}
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 mt-1">
                    SHA-256: {ver.sha256Hash.slice(0, 24)}...
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadVersion(ver)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                {!ver.isCurrent && (
                  <button
                    type="button"
                    onClick={() => setRestoreTarget(ver)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        onConfirm={handleRestore}
        loading={restoring}
        variant="primary"
        title="Restore Previous Version?"
        message={
          restoreTarget
            ? `Restoring v${restoreTarget.versionNumber} will create a new active version with its contents (and prune the oldest version if 3 versions already exist).`
            : ''
        }
        confirmText="Restore Version"
      />
    </DashboardLayout>
  );
}
