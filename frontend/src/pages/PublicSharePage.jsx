import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ShieldCheck, Download, Clock, AlertTriangle, FileText } from 'lucide-react';
import api, { API_BASE_URL } from '../services/api';
import Badge from '../components/common/Badge';

export default function PublicSharePage() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/api/shares/public/${token}`)
      .then((res) => {
        if (!active) return;
        setInfo(res.data.data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError({
          status: err.response?.status || 404,
          message: err.userMessage,
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!info?.expiresAt) return undefined;
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(info.expiresAt).getTime() - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [info]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <Link to="/" className="inline-flex items-center gap-2 mb-6">
        <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <span className="text-xl font-bold text-slate-900">CampusDrive</span>
      </Link>

      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        {loading ? (
          <div className="py-8 text-center text-sm text-slate-500">
            Validating secure share link...
          </div>
        ) : error || (info && secondsLeft === 0) ? (
          <div className="text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">
              {error?.status === 410 || secondsLeft === 0
                ? 'Share Link Expired'
                : 'Share Link Unavailable'}
            </h1>
            <p className="text-sm text-slate-600">
              {error?.message ||
                'This 10-minute share link has expired. Ask the workspace member for a new link.'}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Shared by {info.workspaceName}
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                <Clock className="w-3.5 h-3.5" />
                {mins}:{secs}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 truncate">{info.fileName}</p>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant={info.fileType}>{info.fileType}</Badge>
                  <span className="text-xs text-slate-500">{info.sizeFormatted}</span>
                </div>
              </div>
            </div>

            <a
              href={`${API_BASE_URL}/s/${token}`}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
            >
              <Download className="w-4 h-4" />
              Download File Now
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
