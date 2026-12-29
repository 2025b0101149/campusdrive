import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  History,
  Share2,
  FileText,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import DashboardLayout from '../components/layout/DashboardLayout';
import ShareModal from '../components/files/ShareModal';
import Badge from '../components/common/Badge';
import { TableSkeleton } from '../components/common/Skeleton';
import api, { formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function FilePreviewPage() {
  const { id } = useParams();
  const { activeTenant } = useAuth();
  const [file, setFile] = useState(null);
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [shareOpen, setShareOpen] = useState(false);
  const toast = useToast();

  const loadPreview = useCallback(async () => {
    if (!activeTenant?.id || !id) return;
    setLoading(true);
    let createdUrl = null;
    try {
      const metaRes = await api.get(`/api/files/${id}`);
      const fileData = metaRes.data.data.file;
      setFile(fileData);

      if (['PDF', 'PNG', 'JPG'].includes(fileData.fileType)) {
        const contentRes = await api.get(`/api/files/${id}/download`, {
          params: { preview: '1' },
          responseType: 'blob',
        });
        createdUrl = window.URL.createObjectURL(
          new Blob([contentRes.data], { type: fileData.mimeType })
        );
        setBlobUrl(createdUrl);
      } else {
        setBlobUrl(null);
      }
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }

    return () => {
      if (createdUrl) window.URL.revokeObjectURL(createdUrl);
    };
  }, [activeTenant?.id, id, toast]);

  useEffect(() => {
    let cleanupFn;
    loadPreview().then((fn) => {
      cleanupFn = fn;
    });
    return () => {
      if (typeof cleanupFn === 'function') cleanupFn();
    };
  }, [loadPreview]);

  const handleDownload = async () => {
    if (!file) return;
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
      toast.error(err.userMessage);
    }
  };

  return (
    <DashboardLayout
      title={file ? file.originalName : 'File Preview'}
      subtitle={file ? `Version v${file.currentVersionNumber} • ${file.sizeFormatted}` : 'Loading...'}
      actions={
        file && (
          <div className="flex items-center gap-2">
            <Link
              to={`/files/${file.id}/versions`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              <History className="w-4 h-4" />
              Versions
            </Link>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              <Download className="w-4 h-4" />
              Download
            </button>
          </div>
        )
      }
    >
      <div className="mb-4">
        <Link
          to="/files"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to My Files
        </Link>
      </div>

      {loading ? (
        <TableSkeleton rows={4} />
      ) : !file ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-600">
          File not found or you do not have access.
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Viewer */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col min-h-[520px]">
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <Badge variant={file.fileType}>{file.fileType}</Badge>
                <span className="text-xs font-medium text-slate-600">{file.mimeType}</span>
              </div>
              <span className="text-xs text-slate-500">v{file.currentVersionNumber}</span>
            </div>

            <div className="flex-1 flex items-center justify-center bg-slate-100/70 p-4">
              {['PNG', 'JPG'].includes(file.fileType) && blobUrl && (
                <img
                  src={blobUrl}
                  alt={file.originalName}
                  className="max-h-[600px] max-w-full rounded-xl shadow-sm object-contain bg-white"
                />
              )}

              {file.fileType === 'PDF' && blobUrl && (
                <iframe
                  src={blobUrl}
                  title={file.originalName}
                  className="w-full h-[600px] rounded-xl border border-slate-200 bg-white"
                />
              )}

              {file.fileType === 'DOCX' && (
                <div className="text-center max-w-md p-8 bg-white rounded-2xl border border-slate-200 shadow-xs">
                  <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4">
                    <FileText className="w-7 h-7" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{file.originalName}</h3>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    Browser inline rendering is supported natively for PDF, PNG, and JPG files.
                    Click Download to open this DOCX document locally.
                  </p>
                  <button
                    onClick={handleDownload}
                    className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
                  >
                    <Download className="w-4 h-4" />
                    Download DOCX ({file.sizeFormatted})
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Metadata & AI Insights Sidebar */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                File Security &amp; Metadata
              </h3>
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Size</dt>
                  <dd className="font-semibold text-slate-900">{file.sizeFormatted}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Current Version</dt>
                  <dd className="font-semibold text-slate-900">v{file.currentVersionNumber}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Uploaded By</dt>
                  <dd className="font-semibold text-slate-900">{file.uploaderName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Last Updated</dt>
                  <dd className="font-semibold text-slate-900">{formatDateTime(file.updatedAt)}</dd>
                </div>
                <div className="pt-2 border-t border-slate-100">
                  <dt className="text-slate-500 mb-1">SHA-256 Content Hash</dt>
                  <dd className="font-mono text-[11px] bg-slate-50 p-2 rounded-lg border border-slate-200 break-all text-slate-700">
                    {file.sha256Hash}
                  </dd>
                </div>
              </dl>
            </div>

            {(file.aiSummary || (file.aiTags && file.aiTags.length > 0)) && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  Document Insights &amp; Tags
                </h3>
                {file.aiSummary && (
                  <p className="text-xs text-slate-600 leading-relaxed">{file.aiSummary}</p>
                )}
                {file.aiTags?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {file.aiTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <ShareModal isOpen={shareOpen} onClose={() => setShareOpen(false)} file={file} />
    </DashboardLayout>
  );
}
