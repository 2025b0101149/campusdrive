import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  HardDrive,
  History,
  Clock,
  Lock,
  Activity,
  ArrowRight,
  CheckCircle2,
  Layers,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SYSTEM_CONFIG } from '../config/systemConfig';

const FEATURES = [
  {
    icon: Lock,
    title: 'Strict Tenant Isolation',
    desc: 'Every ABES club and department operates in an isolated private workspace enforced at API, JWT, and PostgreSQL levels.',
  },
  {
    icon: HardDrive,
    title: `${SYSTEM_CONFIG.TENANT_QUOTA_MB} MB Enforced Quota`,
    desc: 'Transactional quota accounting counts every retained version and blocks over-limit uploads with exact byte feedback.',
  },
  {
    icon: History,
    title: `Smart ${SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE}-Version History`,
    desc: 'Re-uploading a filename creates a new version, automatically prunes versions beyond 3, and supports 1-click restoration.',
  },
  {
    icon: Clock,
    title: `${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES}-Minute Expiring Links`,
    desc: 'Cryptographically random 256-bit share links expire automatically in 10 minutes without exposing private Supabase URLs.',
  },
  {
    icon: Activity,
    title: 'Tenant Audit Trail',
    desc: 'Track uploads, downloads, shares, restorations, and deletions per workspace with actor attribution and timestamps.',
  },
  {
    icon: Sparkles,
    title: 'SHA-256 Dedup & AI Tags',
    desc: 'Optional per-tenant SHA-256 content deduplication and automatic document tagging/summarization at zero cost.',
  },
];

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Header */}
      <header className="border-b border-slate-100 bg-white/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-slate-900">CampusDrive</span>
              <span className="hidden sm:inline-block ml-2 text-xs font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                ABES Cloud Hackathon 2026
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors"
                >
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-blue-50/70 via-white to-white pt-16 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-6">
            <Layers className="w-3.5 h-3.5" />
            Problem Statement 3 • Multi-Tenant SaaS File Vault
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight max-w-4xl mx-auto leading-tight">
            Isolated Cloud Storage for{' '}
            <span className="text-blue-600">ABES Clubs &amp; Departments</span>
          </h1>

          <p className="mt-6 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
            One unified cloud deployment serving independent, strictly isolated workspaces with
            15 MB storage quotas, 3-version history, 10-minute expiring share links, and full
            audit logs.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <Link
              to={user ? '/dashboard' : '/register'}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 text-white text-sm font-semibold shadow-lg shadow-blue-600/20 hover:bg-blue-700 transition-all"
            >
              {user ? 'Go to Workspace' : 'Create Club Workspace'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-all"
            >
              Sign In with Invite Code
            </Link>
          </div>

          {/* Spec Bar */}
          <div className="mt-12 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto">
            {[
              { label: 'Tenant Quota', value: '15 MB' },
              { label: 'Share Link TTL', value: '10 Minutes' },
              { label: 'Version Retention', value: 'Latest 3' },
              { label: 'Allowed Formats', value: 'PDF, PNG, JPG, DOCX' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs"
              >
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                <p className="text-sm sm:text-base font-bold text-slate-900 mt-1">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-16 bg-slate-50/70 border-t border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Enterprise Cloud Vault Architecture
            </h2>
            <p className="text-sm text-slate-600 mt-2">
              Built on React, Express, Supabase PostgreSQL, and Supabase Object Storage with 100%
              free-tier Render &amp; Supabase infrastructure.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="bg-white rounded-2xl border border-slate-200 p-6 hover:shadow-md transition-shadow"
              >
                <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900">{title}</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>
              CampusDrive • Fundamental Cloud Computing (25VA302) • ABES Engineering College
            </span>
          </div>
          <span>Zero-Cost Cloud Stack: Render Static Site • Render Web Service • Supabase • GitHub</span>
        </div>
      </footer>
    </div>
  );
}
