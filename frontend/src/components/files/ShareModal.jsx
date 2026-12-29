import { useEffect, useState } from 'react';
import { Copy, Check, Clock, Link2, ExternalLink } from 'lucide-react';
import Modal from '../common/Modal';
import api, { API_BASE_URL } from '../../services/api';
import { SYSTEM_CONFIG } from '../../config/systemConfig';
import { useToast } from '../../context/ToastContext';

export default function ShareModal({ isOpen, onClose, file }) {
  const [shareData, setShareData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const toast = useToast();

  useEffect(() => {
    if (!isOpen) {
      setShareData(null);
      setCopied(false);
      setSecondsLeft(0);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!shareData?.expiresAt) return undefined;
    const update = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(shareData.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [shareData]);

  const handleGenerate = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const res = await api.post(`/api/files/${file.id}/share`);
      setShareData(res.data.data.shareLink);
      toast.success(`10-minute expiring share link generated for "${file.originalName}"`);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  };

  const directDownloadUrl = shareData ? `${API_BASE_URL}${shareData.sharePath}` : '';
  const uiShareUrl = shareData ? `${window.location.origin}/share/${shareData.token}` : '';

  const copyLink = async (text) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    toast.info('Share link copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Expiring Share Link"
      subtitle={file ? `Sharing "${file.originalName}"` : ''}
    >
      {!shareData ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-sm text-blue-900 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold">
              <Clock className="w-4 h-4 text-blue-600" />
              Strict {SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES}-Minute Security Expiration
            </div>
            <p className="text-xs text-blue-700 leading-relaxed">
              Generates a 256-bit cryptographically random link. Private Supabase Storage URLs are
              never exposed. Anyone with the link can download until it expires in 10 minutes.
            </p>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            >
              <Link2 className="w-4 h-4" />
              {loading ? 'Generating...' : 'Generate 10-Min Link'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <span className="text-xs font-semibold text-emerald-800">
              {secondsLeft > 0 ? 'Link Active' : 'Link Expired'}
            </span>
            <span className="text-sm font-mono font-bold text-emerald-700">
              {secondsLeft > 0 ? `${mins}:${secs} left` : 'Expired'}
            </span>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider">
              Direct API Download Link (/s/:token)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={directDownloadUrl}
                className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700"
              />
              <button
                type="button"
                onClick={() => copyLink(directDownloadUrl)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider">
              Web Share Page Link
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={uiShareUrl}
                className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700"
              />
              <a
                href={uiShareUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
              >
                <ExternalLink className="w-4 h-4" />
                Open
              </a>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
