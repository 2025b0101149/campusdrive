import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Files,
  HardDrive,
  Database,
  Percent,
  Upload,
  Eye,
  Clock,
  ArrowUpRight,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from 'recharts';
import DashboardLayout from '../components/layout/DashboardLayout';
import UploadModal from '../components/files/UploadModal';
import { CardSkeleton, TableSkeleton } from '../components/common/Skeleton';
import EmptyState from '../components/common/EmptyState';
import Badge from '../components/common/Badge';
import api, { formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const CHART_COLORS = ['#2563eb', '#4f46e5', '#f59e0b', '#e11d48'];

export default function DashboardPage() {
  const { activeTenant } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploadOpen, setUploadOpen] = useState(false);
  const toast = useToast();

  const fetchStats = useCallback(async () => {
    if (!activeTenant?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get('/api/dashboard/stats');
      setStats(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, toast]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const usage = stats?.usage;
  const distributionData = (usage?.breakdownByType || []).map((item) => ({
    name: item.fileType,
    value: item.bytes,
    fileCount: item.fileCount,
    formatted: item.formatted,
  }));

  return (
    <DashboardLayout
      title="Workspace Overview"
      subtitle={activeTenant ? `${activeTenant.name} • Isolated 15 MB Vault` : 'Select a workspace'}
      onOpenUpload={() => setUploadOpen(true)}
      actions={
        activeTenant && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span className="hidden sm:inline">Upload File</span>
          </button>
        )
      }
    >
      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <TableSkeleton rows={4} />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Total Files
                </span>
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Files className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-3">{usage?.totalFiles ?? 0}</p>
              <p className="text-xs text-slate-500 mt-1">
                {usage?.totalVersions ?? 0} total retained versions
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Storage Used
                </span>
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <HardDrive className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-3">
                {usage?.usedFormatted ?? '0 B'}
              </p>
              <p className="text-xs text-slate-500 mt-1">of {usage?.quotaFormatted ?? '15 MB'} quota</p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Remaining Storage
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Database className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-3">
                {usage?.remainingFormatted ?? '15 MB'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {usage?.deduplicationEnabled ? 'SHA-256 Deduplication ON' : 'Per-version accounting'}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Usage Percentage
                </span>
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Percent className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-3">
                {usage?.usagePercentage ?? 0}%
              </p>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2.5">
                <div
                  className={`h-full transition-all ${
                    (usage?.usagePercentage ?? 0) > 85 ? 'bg-rose-600' : 'bg-blue-600'
                  }`}
                  style={{ width: `${Math.min(100, usage?.usagePercentage ?? 0)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Middle Grid: File Type Distribution + Recent Uploads */}
          <div className="grid lg:grid-cols-3 gap-6">
            {/* File Type Distribution Chart */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">File Type Distribution</h2>
                  <p className="text-xs text-slate-500">Storage breakdown by format</p>
                </div>
                <Link
                  to="/storage"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                >
                  Details
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {distributionData.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-10 text-center text-xs text-slate-500">
                  Upload PDF, PNG, JPG, or DOCX files to view storage distribution.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={distributionData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={80}
                        paddingAngle={4}
                      >
                        {distributionData.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(_val, _name, props) => [
                          `${props.payload.formatted} (${props.payload.fileCount} files)`,
                          props.payload.name,
                        ]}
                      />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Recently Uploaded Files */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Recently Uploaded Files</h2>
                  <p className="text-xs text-slate-500">Latest documents in {activeTenant?.name}</p>
                </div>
                <Link
                  to="/files"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                >
                  View all files
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {(stats?.recentFiles || []).length === 0 ? (
                <EmptyState
                  icon={Files}
                  title="No files uploaded yet"
                  description="Upload your first PDF, PNG, JPG, or DOCX file to your isolated cloud vault."
                  action={
                    <button
                      onClick={() => setUploadOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
                    >
                      <Upload className="w-4 h-4" />
                      Upload First File
                    </button>
                  }
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {stats.recentFiles.map((file) => (
                    <div
                      key={file.id}
                      className="py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 rounded-xl px-2 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Badge variant={file.fileType}>{file.fileType}</Badge>
                          <Link
                            to={`/files/${file.id}/preview`}
                            className="text-sm font-semibold text-slate-900 hover:text-blue-600 truncate"
                          >
                            {file.originalName}
                          </Link>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          v{file.currentVersionNumber} • {file.sizeFormatted} • Uploaded by{' '}
                          {file.uploaderName} • {formatDateTime(file.updatedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Link
                          to={`/files/${file.id}/preview`}
                          className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="Preview"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <Link
                          to={`/files/${file.id}/versions`}
                          className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="Version History"
                        >
                          <Clock className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Recent Workspace Activity</h2>
                <p className="text-xs text-slate-500">Live tenant-isolated audit trail</p>
              </div>
              <Link
                to="/activity"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
              >
                Full audit log
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {(stats?.recentActivity || []).length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <Activity className="w-5 h-5 text-slate-400" />
                No workspace activity recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {stats.recentActivity.map((act) => (
                  <div
                    key={act.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700">
                        {act.action}
                      </span>
                      <span className="text-slate-700">
                        <strong className="text-slate-900">{act.actorName}</strong>
                        {act.fileName ? ` • ${act.fileName}` : ''}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">{formatDateTime(act.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <UploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={fetchStats}
        usage={usage}
      />
    </DashboardLayout>
  );
}
