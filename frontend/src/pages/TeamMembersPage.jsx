import { useCallback, useEffect, useState } from 'react';
import { Users, KeyRound, Copy, Trash2, Shield, UserPlus } from 'lucide-react';
import DashboardLayout from '../components/layout/DashboardLayout';
import Badge from '../components/common/Badge';
import { TableSkeleton } from '../components/common/Skeleton';
import ConfirmDialog from '../components/common/ConfirmDialog';
import api, { formatDateTime } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function TeamMembersPage() {
  const { user, activeTenant, refreshProfile } = useAuth();
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const toast = useToast();

  const isOwner = activeTenant?.role === 'owner';

  const loadTeam = useCallback(async () => {
    if (!activeTenant?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const membersRes = await api.get(`/api/tenants/${activeTenant.id}/members`);
      setMembers(membersRes.data.data.members || []);

      if (isOwner) {
        const invRes = await api.get(`/api/tenants/${activeTenant.id}/invitations`);
        setInvitations(invRes.data.data.invitations || []);
      } else {
        setInvitations([]);
      }
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, isOwner, toast]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleGenerateInvite = async () => {
    if (!activeTenant?.id) return;
    setCreatingInvite(true);
    try {
      const res = await api.post(`/api/tenants/${activeTenant.id}/invitations`, {
        expiresInHours: 72,
      });
      toast.success(`Invite code ${res.data.data.invitation.code} generated!`);
      loadTeam();
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyInvite = async (code) => {
    await navigator.clipboard.writeText(code);
    toast.info(`Copied invite code: ${code}`);
  };

  const handleRevokeInvite = async (inviteId) => {
    try {
      await api.delete(`/api/tenants/${activeTenant.id}/invitations/${inviteId}`);
      toast.success('Invite code revoked');
      loadTeam();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const handleRoleChange = async (targetUserId, nextRole) => {
    try {
      await api.patch(`/api/tenants/${activeTenant.id}/members/${targetUserId}`, {
        role: nextRole,
      });
      toast.success('Member role updated');
      loadTeam();
    } catch (err) {
      toast.error(err.userMessage);
    }
  };

  const handleRemoveMember = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await api.delete(`/api/tenants/${activeTenant.id}/members/${removeTarget.userId}`);
      toast.success('Member removed from workspace');
      setRemoveTarget(null);
      if (removeTarget.userId === user?.id) {
        await refreshProfile();
      } else {
        loadTeam();
      }
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setRemoving(false);
    }
  };

  return (
    <DashboardLayout
      title="Team Members & Invites"
      subtitle={`${activeTenant?.name || 'Workspace'} • Role-Based Access Control`}
      actions={
        isOwner && (
          <button
            type="button"
            onClick={handleGenerateInvite}
            disabled={creatingInvite}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            {creatingInvite ? 'Generating...' : 'Generate Invite Code'}
          </button>
        )
      }
    >
      {loading ? (
        <TableSkeleton rows={4} />
      ) : (
        <div className="space-y-6">
          {/* Members Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Workspace Members ({members.length})
                </h2>
              </div>
              <Badge variant={activeTenant?.role}>Your role: {activeTenant?.role}</Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-5">Member</th>
                    <th className="py-3 px-4">Roll No</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Joined</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900">
                          {m.fullName} {m.userId === user?.id ? '(You)' : ''}
                        </p>
                        <p className="text-xs text-slate-500">{m.email}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 font-mono">
                        {m.rollNumber || '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={m.role}>{m.role}</Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500">
                        {formatDateTime(m.joinedAt)}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center justify-end gap-2">
                          {isOwner && m.userId !== user?.id && (
                            <button
                              type="button"
                              onClick={() =>
                                handleRoleChange(m.userId, m.role === 'owner' ? 'member' : 'owner')
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              {m.role === 'owner' ? 'Make Member' : 'Make Owner'}
                            </button>
                          )}
                          {(isOwner || m.userId === user?.id) && (
                            <button
                              type="button"
                              onClick={() => setRemoveTarget(m)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                              title={m.userId === user?.id ? 'Leave workspace' : 'Remove member'}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Invite Codes (Owner Only) */}
          {isOwner && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-blue-600" />
                  <h2 className="text-base font-bold text-slate-900">Invite Codes</h2>
                </div>
                <span className="text-xs text-slate-500">Share with ABES club members to join</span>
              </div>

              {invitations.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No invite codes generated yet. Click &ldquo;Generate Invite Code&rdquo; above.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {invitations.map((inv) => {
                    const isRevoked = Boolean(inv.revokedAt);
                    const isExpired = inv.expiresAt && new Date(inv.expiresAt) < new Date();
                    const status = isRevoked ? 'revoked' : isExpired ? 'expired' : 'active';

                    return (
                      <div
                        key={inv.id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-bold text-sm text-slate-900 bg-slate-100 px-3 py-1 rounded-lg">
                              {inv.code}
                            </span>
                            <Badge variant={status}>{status}</Badge>
                          </div>
                          <p className="text-xs text-slate-500 mt-1.5">
                            Uses: {inv.useCount}
                            {inv.maxUses ? ` / ${inv.maxUses}` : ' (unlimited)'} • Created by{' '}
                            {inv.createdByName}
                            {inv.expiresAt ? ` • Expires ${formatDateTime(inv.expiresAt)}` : ''}
                          </p>
                        </div>

                        {status === 'active' && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyInvite(inv.code)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copy Code
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRevokeInvite(inv.id)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100"
                            >
                              Revoke
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemoveMember}
        loading={removing}
        title={removeTarget?.userId === user?.id ? 'Leave Workspace?' : 'Remove Member?'}
        message={
          removeTarget
            ? `Are you sure you want to remove ${removeTarget.fullName} from ${activeTenant?.name}?`
            : ''
        }
        confirmText="Remove"
      />
    </DashboardLayout>
  );
}
