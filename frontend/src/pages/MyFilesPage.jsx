import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Upload,
  Download,
  Trash2,
  Share2,
  Eye,
  History,
  FolderOpen,
  ArrowUpDown,
} from 'lucide-react';
import DashboardLayout from '../components/layout/DashboardLayout';
import UploadModal from '../components/files/UploadModal';
import ShareModal from '../components/files/ShareModal';
import ConfirmDialog from '../components/common/ConfirmDialog';
import EmptyState from '../components/common/EmptyState';
import { TableSkeleton } from '../components/common/Skeleton';
import Badge from '../components/common/Badge';
import api, { formatDateTime } from '../services/api';
import { SYSTEM_CONFIG } from '../config/systemConfig';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function MyFilesPage() {
  const { activeTenant } = useAuth();
  const [files, setFiles] = useState([]);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [shareTarget, setShareTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();

  const loadData = useCallback(async () => {
    if (!activeTenant?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [filesRes, usageRes] = await Promise.all([
        api.get('/api/files', {
          params: { search, type: typeFilter, sortBy, sortOrder },
        }),
        api.get(`/api/tenants/${activeTenant.id}/usage`),
      ]);
      setFiles(filesRes.data.data.files || []);
      setUsage(usageRes.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, search, typeFilter, sortBy, sortOrder, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDownload = async (file) => {
    try {
      const res = await api.get(`/api/files/${file.id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded "${file.originalName}"`);
    } catch (err) {
      toast.error(err.userMessage || 'Download failed.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/api/files/${deleteTarget.id}`);
      toast.success(`Deleted "${deleteTarget.originalName}" and released storage quota.`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardLayout
      title="My Files"
      subtitle={
        usage
          ? `${usage.totalFiles} files • ${usage.usedFormatted} of ${usage.quotaFormatted} used`
          : 'Tenant file vault'
      }
      onOpenUpload={() => setUploadOpen(true)}
      actions={
        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
        >
          <Upload className="w-4 h-4" />
          <span className="hidden sm:inline">Upload File</span>
        </button>
      }
    >
      {/* Search / Filter / Sort Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search files by name..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            {['ALL', ...SYSTEM_CONFIG.ALLOWED_FORMATS].map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setTypeFilter(fmt)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  typeFilter === fmt
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="date">Sort by Date</option>
              <option value="name">Sort by Name</option>
              <option value="size">Sort by Size</option>
            </select>

            <button
              type="button"
              onClick={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              title="Toggle sort direction"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {sortOrder === 'desc' ? 'Desc' : 'Asc'}
            </button>
          </div>
        </div>
      </div>

      {/* File List */}
      {loading ? (
        <TableSkeleton rows={6} />
      ) : files.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title={search || typeFilter !== 'ALL' ? 'No matching files found' : 'Your vault is empty'}
          description={
            search || typeFilter !== 'ALL'
              ? 'Try clearing your search query or selecting ALL file formats.'
              : 'Upload PDF, PNG, JPG, or DOCX files. Uploading the same filename creates a new version.'
          }
          action={
            <button
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
            >
              <Upload className="w-4 h-4" />
              Upload File
            </button>
          }
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">File Name</th>
                  <th className="py-3.5 px-4">Format</th>
                  <th className="py-3.5 px-4">Version</th>
                  <th className="py-3.5 px-4">Size</th>
                  <th className="py-3.5 px-4">Updated</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {files.map((file) => (
                  <tr key={file.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <Link
                        to={`/files/${file.id}/preview`}
                        className="font-semibold text-slate-900 hover:text-blue-600 block truncate max-w-xs"
                      >
                        {file.originalName}
                      </Link>
                      {file.aiTags?.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {file.aiTags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={file.fileType}>{file.fileType}</Badge>
                    </td>
                    <td className="py-3.5 px-4">
                      <Link
                        to={`/files/${file.id}/versions`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg hover:bg-blue-100"
                      >
                        v{file.currentVersionNumber} ({file.versionCount}/3)
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 font-medium">{file.sizeFormatted}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-500">
                      <div>{formatDateTime(file.updatedAt)}</div>
                      <div className="text-slate-400">by {file.uploaderName}</div>
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/files/${file.id}/preview`}
                          className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="Preview"
                        >
                          <Eye className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDownload(file)}
                          className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                          title="Download"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setShareTarget(file)}
                          className="p-2 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50"
                          title="Create 10-min Share Link"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <Link
                          to={`/files/${file.id}/versions`}
                          className="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                          title="Version History"
                        >
                          <History className="w-4 h-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(file)}
                          className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                          title="Delete File"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <UploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onUploaded={loadData}
        usage={usage}
      />

      <ShareModal
        isOpen={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        file={shareTarget}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete File & All Versions?"
        message={
          deleteTarget
            ? `Deleting "${deleteTarget.originalName}" will permanently remove all retained versions from Supabase Storage and release its occupied quota.`
            : ''
        }
        confirmText="Delete Permanently"
      />
    </DashboardLayout>
  );
}
