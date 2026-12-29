import { useEffect, useState } from 'react';
import { Settings as SettingsIcon, Shield, Sparkles, Save } from 'lucide-react';
import DashboardLayout from '../components/layout/DashboardLayout';
import Badge from '../components/common/Badge';
import api from '../services/api';
import { SYSTEM_CONFIG } from '../config/systemConfig';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function SettingsPage() {
  const { user, activeTenant, refreshProfile } = useAuth();
  const [name, setName] = useState('');
  const [departmentOrClub, setDepartmentOrClub] = useState('');
  const [description, setDescription] = useState('');
  const [deduplicationEnabled, setDeduplicationEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const isOwner = activeTenant?.role === 'owner';

  useEffect(() => {
    if (activeTenant) {
      setName(activeTenant.name || '');
      setDepartmentOrClub(activeTenant.departmentOrClub || '');
      setDescription(activeTenant.description || '');
      setDeduplicationEnabled(Boolean(activeTenant.deduplicationEnabled));
    }
  }, [activeTenant]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!activeTenant?.id || !isOwner) return;
    setSaving(true);
    try {
      await api.patch(`/api/tenants/${activeTenant.id}/settings`, {
        name,
        departmentOrClub,
        description,
        deduplicationEnabled,
      });
      await refreshProfile();
      toast.success('Workspace settings saved!');
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title="Workspace Settings"
      subtitle="Manage tenant configuration, SHA-256 deduplication, and system constraints"
    >
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Workspace Profile */}
          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SettingsIcon className="w-4 h-4 text-blue-600" />
                <h2 className="text-base font-bold text-slate-900">Workspace Configuration</h2>
              </div>
              <Badge variant={activeTenant?.role}>{activeTenant?.role}</Badge>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Workspace Name
              </label>
              <input
                type="text"
                disabled={!isOwner}
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Department / Club Category
              </label>
              <input
                type="text"
                disabled={!isOwner}
                value={departmentOrClub}
                onChange={(e) => setDepartmentOrClub(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={3}
                disabled={!isOwner}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe this club or department workspace..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Bonus Feature #1 Toggle */}
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  SHA-256 Content Deduplication
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  When enabled, identical SHA-256 file contents uploaded within this workspace
                  are stored once in Supabase Storage and counted once against your 15 MB quota,
                  while keeping full tenant isolation.
                </p>
              </div>
              <input
                type="checkbox"
                disabled={!isOwner}
                checked={deduplicationEnabled}
                onChange={(e) => setDeduplicationEnabled(e.target.checked)}
                className="w-5 h-5 mt-1 accent-blue-600 cursor-pointer disabled:cursor-not-allowed"
              />
            </div>

            {isOwner ? (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Settings'}
                </button>
              </div>
            ) : (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                Only workspace Owners can modify workspace settings.
              </p>
            )}
          </form>
        </div>

        {/* Account & Mandatory System Policy */}
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Signed-in Account</h3>
            <div className="text-xs space-y-2">
              <div>
                <span className="text-slate-500 block">Name</span>
                <span className="font-semibold text-slate-900">{user?.fullName}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Email</span>
                <span className="font-semibold text-slate-900">{user?.email}</span>
              </div>
              {user?.rollNumber && (
                <div>
                  <span className="text-slate-500 block">Roll Number</span>
                  <span className="font-mono font-semibold text-slate-900">{user.rollNumber}</span>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Shield className="w-4 h-4 text-blue-600" />
              Mandatory Hackathon Policy
            </h3>
            <ul className="text-xs text-slate-600 space-y-2">
              <li className="flex justify-between">
                <span>Tenant Storage Quota</span>
                <strong className="text-slate-900">{SYSTEM_CONFIG.TENANT_QUOTA_MB} MB</strong>
              </li>
              <li className="flex justify-between">
                <span>Share Link Expiry</span>
                <strong className="text-slate-900">
                  {SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES} minutes
                </strong>
              </li>
              <li className="flex justify-between">
                <span>Max File Versions</span>
                <strong className="text-slate-900">{SYSTEM_CONFIG.MAX_VERSIONS_PER_FILE}</strong>
              </li>
              <li className="flex justify-between">
                <span>Allowed Formats</span>
                <strong className="text-slate-900">
                  {SYSTEM_CONFIG.ALLOWED_FORMATS.join(', ')}
                </strong>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
