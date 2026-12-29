import { useRef, useState } from 'react';
import { UploadCloud, FileText, AlertCircle, CheckCircle2, Sparkles } from 'lucide-react';
import Modal from '../common/Modal';
import api, { formatBytes } from '../../services/api';
import { SYSTEM_CONFIG } from '../../config/systemConfig';
import { useToast } from '../../context/ToastContext';

export default function UploadModal({ isOpen, onClose, onUploaded, usage }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);
  const toast = useToast();

  const reset = () => {
    setSelectedFile(null);
    setProgress(0);
    setErrorMsg('');
    setUploading(false);
  };

  const handleClose = () => {
    if (uploading) return;
    reset();
    onClose();
  };

  const handleFileSelect = (file) => {
    if (!file) return;
    setErrorMsg('');
    const ext = file.name.includes('.') ? `.${file.name.split('.').pop().toLowerCase()}` : '';
    if (!SYSTEM_CONFIG.ALLOWED_EXTENSIONS.includes(ext)) {
      setErrorMsg(
        `Unsupported file format "${ext || 'unknown'}". Allowed formats: ${SYSTEM_CONFIG.ALLOWED_FORMATS.join(', ')}.`
      );
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    setErrorMsg('');
    setProgress(0);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);

      const res = await api.post('/api/files', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });

      const data = res.data.data;
      const versionNote =
        data.file.currentVersionNumber > 1
          ? ` (Version v${data.file.currentVersionNumber}${
              data.prunedVersionsCount > 0 ? ', oldest version pruned' : ''
            })`
          : '';
      const dedupNote = data.deduplicated ? ' • Deduplicated via SHA-256' : '';

      toast.success(`Uploaded "${data.file.originalName}"${versionNote}${dedupNote}`);
      reset();
      onUploaded?.(data);
      onClose();
    } catch (err) {
      const d = err.errorData || {};
      if (d.code === 'STORAGE_QUOTA_EXCEEDED' && d.usedFormatted) {
        setErrorMsg(
          `Quota exceeded! Used: ${d.usedFormatted}, Requested: ${d.requestedFormatted}, Remaining: ${d.remainingFormatted} (Limit: ${d.quotaFormatted}).`
        );
      } else {
        setErrorMsg(err.userMessage);
      }
      toast.error(err.userMessage);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Upload File to Vault"
      subtitle={`Allowed: ${SYSTEM_CONFIG.ALLOWED_FORMATS.join(', ')} • Max ${SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE} versions per file`}
    >
      <form onSubmit={handleUpload} className="space-y-4">
        {usage && (
          <div className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
            <span className="text-slate-600 font-medium">
              Workspace Storage: <strong className="text-slate-900">{usage.usedFormatted}</strong> /{' '}
              {usage.quotaFormatted}
            </span>
            <span className="text-blue-600 font-semibold">{usage.remainingFormatted} remaining</span>
          </div>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFileSelect(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
            dragActive
              ? 'border-blue-500 bg-blue-50/70'
              : 'border-slate-300 hover:border-blue-400 hover:bg-slate-50/80'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept={SYSTEM_CONFIG.ACCEPT_ATTR}
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
            className="hidden"
          />
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
            <UploadCloud className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            Click to browse or drag and drop your file
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Uploading an existing filename automatically creates a new version (keeps latest 3)
          </p>
        </div>

        {selectedFile && (
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-blue-50/60 border border-blue-200">
            <FileText className="w-5 h-5 text-blue-600 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">{selectedFile.name}</p>
              <p className="text-xs text-slate-500">{formatBytes(selectedFile.size)}</p>
            </div>
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          </div>
        )}

        {uploading && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-medium text-slate-600">
              <span>Uploading securely to Supabase Storage...</span>
              <span>{progress}%</span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Sparkles className="w-3.5 h-3.5 text-blue-500" />
            Auto AI tagging &amp; SHA-256 verification
          </span>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={uploading}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className="px-5 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {uploading ? 'Uploading...' : 'Upload File'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
