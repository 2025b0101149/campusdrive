import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderOpen,
  Share2,
  Users,
  Activity,
  HardDrive,
  Settings,
  Upload,
  LogOut,
  Menu,
  X,
  Building2,
  Plus,
  KeyRound,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import Modal from '../common/Modal';
import Badge from '../common/Badge';
import UploadModal from '../files/UploadModal';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/files', label: 'My Files', icon: FolderOpen },
  { to: '/shared', label: 'Shared Files', icon: Share2 },
  { to: '/members', label: 'Team Members', icon: Users },
  { to: '/activity', label: 'Activity Logs', icon: Activity },
  { to: '/storage', label: 'Storage Usage', icon: HardDrive },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout({ children, onOpenUpload, title, subtitle, actions }) {
  const { user, tenants, activeTenant, selectTenant, logout, refreshProfile } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [fallbackUploadOpen, setFallbackUploadOpen] = useState(false);
  const [workspaceModalMode, setWorkspaceModalMode] = useState(null); // 'create' | 'join' | null
  const [wsName, setWsName] = useState('');
  const [wsDept, setWsDept] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleCreateTenant = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/api/tenants', {
        name: wsName,
        departmentOrClub: wsDept || wsName,
      });
      await refreshProfile();
      selectTenant(res.data.data.tenant.id);
      toast.success(`Workspace "${res.data.data.tenant.name}" created (15 MB isolated vault)!`);
      setWorkspaceModalMode(null);
      setWsName('');
      setWsDept('');
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinTenant = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.post('/api/tenants/join', { inviteCode });
      await refreshProfile();
      selectTenant(res.data.data.tenant.id);
      toast.success(`Joined workspace "${res.data.data.tenant.name}"!`);
      setWorkspaceModalMode(null);
      setInviteCode('');
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-68 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/30">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 text-base tracking-tight block leading-none">
                CampusDrive
              </span>
              <span className="text-[11px] font-medium text-blue-600">ABES Cloud Vault</span>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tenant Switcher */}
        <div className="p-4 border-b border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Workspace
            </span>
            {activeTenant && <Badge variant={activeTenant.role}>{activeTenant.role}</Badge>}
          </div>

          {tenants.length > 0 ? (
            <div className="relative">
              <Building2 className="w-4 h-4 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={activeTenant?.id || ''}
                onChange={(e) => selectTenant(e.target.value)}
                className="w-full appearance-none bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.role})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          ) : (
            <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
              No workspace yet. Create or join one below.
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setWorkspaceModalMode('create')}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              New Club
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceModalMode('join')}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Join Code
            </button>
          </div>
        </div>

        {/* Upload CTA */}
        {activeTenant && (
          <div className="px-4 pt-4">
            <button
              type="button"
              onClick={() => (onOpenUpload ? onOpenUpload() : setFallbackUploadOpen(true))}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 transition-all"
            >
              <Upload className="w-4 h-4" />
              Upload File
            </button>
          </div>
        )}

        {/* Nav Links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* User Footer */}
        <div className="p-4 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">{user?.fullName}</p>
            <p className="text-xs text-slate-500 truncate">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">{actions}</div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {!activeTenant ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center max-w-xl mx-auto mt-6">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-4">
                <Building2 className="w-7 h-7" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                Create or Join an ABES Workspace
              </h2>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Each ABES club or department gets a strictly isolated 15 MB cloud vault with
                version history, expiring share links, and activity auditing.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center mt-6">
                <button
                  onClick={() => setWorkspaceModalMode('create')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
                >
                  <Plus className="w-4 h-4" />
                  Create Workspace
                </button>
                <button
                  onClick={() => setWorkspaceModalMode('join')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold hover:bg-slate-200"
                >
                  <KeyRound className="w-4 h-4" />
                  Join with Invite Code
                </button>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Create Workspace Modal */}
      <Modal
        isOpen={workspaceModalMode === 'create'}
        onClose={() => setWorkspaceModalMode(null)}
        title="Create New Tenant Workspace"
        subtitle="Provisions an isolated 15 MB vault and assigns you as Owner."
      >
        <form onSubmit={handleCreateTenant} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Club / Department Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              placeholder="e.g., ABES ACM Student Chapter"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Category / Department (Optional)
            </label>
            <input
              type="text"
              value={wsDept}
              onChange={(e) => setWsDept(e.target.value)}
              placeholder="e.g., Computer Science & Engineering"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setWorkspaceModalMode(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Creating...' : 'Create Workspace'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Join Workspace Modal */}
      <Modal
        isOpen={workspaceModalMode === 'join'}
        onClose={() => setWorkspaceModalMode(null)}
        title="Join Workspace via Invite Code"
        subtitle="Enter the unique invite code shared by your club or department owner."
      >
        <form onSubmit={handleJoinTenant} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Invite Code</label>
            <input
              type="text"
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="ABES-XXXX-XXXX"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setWorkspaceModalMode(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Joining...' : 'Join Workspace'}
            </button>
          </div>
        </form>
      </Modal>

      {!onOpenUpload && (
        <UploadModal
          isOpen={fallbackUploadOpen}
          onClose={() => setFallbackUploadOpen(false)}
          onUploaded={() => navigate('/files')}
        />
      )}
    </div>
  );
}
