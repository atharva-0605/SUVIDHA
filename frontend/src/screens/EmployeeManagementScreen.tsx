import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Copy,
  Check,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  InvitationItem,
  MembershipItem,
  createInvitation,
  listInvitations,
  revokeInvitation,
  listMemberships,
  updateMembership,
} from '../utils/api';

function getInvitationStatus(inv: InvitationItem): { label: string; className: string } {
  if (inv.acceptedAt) {
    return { label: 'Accepted', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (inv.revokedAt) {
    return { label: 'Revoked', className: 'bg-slate-100 text-slate-600 border-slate-200' };
  }
  if (new Date(inv.expiresAt).getTime() <= Date.now()) {
    return { label: 'Expired', className: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  return { label: 'Pending', className: 'bg-amber-50 text-amber-800 border-amber-200' };
}

export const EmployeeManagementScreen: React.FC = () => {
  const { role, user: currentUser, factory } = useAuth();
  const [invitations, setInvitations] = useState<InvitationItem[]>([]);
  const [memberships, setMemberships] = useState<MembershipItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteHours, setInviteHours] = useState(48);
  const [creating, setCreating] = useState(false);
  const [latestToken, setLatestToken] = useState<{ email: string; token: string; link: string } | null>(null);
  const [copiedField, setCopiedField] = useState<'token' | 'link' | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [invRes, memRes] = await Promise.all([listInvitations(), listMemberships()]);
      setInvitations(invRes.invitations || []);
      setMemberships(memRes.memberships || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load employees and invitations.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (role === 'SENIOR') {
      void loadAll();
    } else {
      setLoading(false);
    }
  }, [role, loadAll]);

  if (role !== 'SENIOR') {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6 text-rose-600" />
        </div>
        <h2 className="text-lg font-extrabold text-gray-900">Senior Authorization Required</h2>
        <p className="text-xs text-slate-500">
          Only Senior factory administrators can invite Operators or manage factory memberships.
        </p>
      </div>
    );
  }

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const trimmed = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError('Please enter a valid Operator email address.');
      return;
    }

    setCreating(true);
    try {
      const res = await createInvitation({ email: trimmed, expiresInHours: inviteHours });
      const link = `${window.location.origin}/accept-invite?token=${encodeURIComponent(res.invitationToken)}`;
      setLatestToken({ email: trimmed, token: res.invitationToken, link });
      setInviteEmail('');
      setSuccess(`Single-use Operator invitation created for ${trimmed}. Copy and share it securely — the token is shown only once.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to create invitation.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (value: string, field: 'token' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      setError('Clipboard copy failed. Please select and copy manually.');
    }
  };

  const handleRevoke = async (id: string) => {
    if (!window.confirm('Revoke this pending Operator invitation? The token will stop working immediately.')) return;
    setBusyId(id);
    setError(null);
    setSuccess(null);
    try {
      await revokeInvitation(id);
      setSuccess('Invitation revoked.');
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to revoke invitation.');
    } finally {
      setBusyId(null);
    }
  };

  const activeSeniorCount = memberships.filter((m) => m.role === 'SENIOR' && m.isActive).length;

  const handleToggleActive = async (m: MembershipItem) => {
    if (m.role === 'SENIOR' && m.isActive && activeSeniorCount <= 1) {
      setError('Cannot deactivate the last active Senior account in the factory.');
      return;
    }
    const actionLabel = m.isActive ? 'deactivate' : 'reactivate';
    if (!window.confirm(`Are you sure you want to ${actionLabel} ${m.user.fullName}'s membership?`)) return;
    setBusyId(m.id);
    setError(null);
    setSuccess(null);
    try {
      await updateMembership(m.id, { isActive: !m.isActive });
      setSuccess(`${m.user.fullName}'s membership is now ${m.isActive ? 'inactive' : 'active'}.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to update membership.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-amber-700 font-mono text-xs uppercase tracking-wider font-bold">
            <Users className="w-4 h-4 text-amber-600" />
            <span>Team & Access Control</span>
          </div>
          <h2 className="text-2xl font-extrabold text-gray-900 mt-1">Employee Management</h2>
          <p className="text-xs text-slate-500 mt-1">
            Invite Operators to <strong>{factory?.name}</strong> and manage active factory memberships.
          </p>
        </div>

        <span className="px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-mono font-bold text-amber-900 self-start sm:self-center">
          {memberships.length} Member{memberships.length === 1 ? '' : 's'}
        </span>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Generate Operator Invitation */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] space-y-4">
        <div className="flex items-center space-x-2 text-sm font-bold text-slate-900">
          <UserPlus className="w-4 h-4 text-amber-600" />
          <span>Generate Operator Invitation</span>
        </div>

        <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-6 space-y-1">
            <label className="block text-xs font-bold text-slate-700">Operator Email</label>
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="operator@company.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none"
            />
          </div>

          <div className="sm:col-span-3 space-y-1">
            <label className="block text-xs font-bold text-slate-700">Expires In</label>
            <select
              value={inviteHours}
              onChange={(e) => setInviteHours(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-amber-500 text-sm outline-none"
            >
              <option value={24}>24 hours</option>
              <option value={48}>48 hours</option>
              <option value={72}>72 hours</option>
              <option value={168}>7 days</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={creating}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white font-bold text-xs shadow-sm shadow-amber-500/25 flex items-center justify-center space-x-1.5 cursor-pointer"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              <span>{creating ? 'Generating...' : 'Create Invite'}</span>
            </button>
          </div>
        </form>

        {latestToken && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
            <p className="text-xs font-bold text-amber-950">
              One-time invitation generated for {latestToken.email} (not shown again after leaving this page):
            </p>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={latestToken.link}
                  className="flex-1 px-3 py-2 rounded-lg border border-amber-300 bg-white text-[11px] font-mono text-slate-700"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(latestToken.link, 'link')}
                  className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center space-x-1 cursor-pointer shrink-0"
                >
                  {copiedField === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedField === 'link' ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={latestToken.token}
                  className="flex-1 px-3 py-2 rounded-lg border border-amber-300 bg-white text-[11px] font-mono text-slate-700"
                />
                <button
                  type="button"
                  onClick={() => handleCopy(latestToken.token, 'token')}
                  className="px-3 py-2 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-amber-900 text-xs font-bold flex items-center space-x-1 cursor-pointer shrink-0"
                >
                  {copiedField === 'token' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedField === 'token' ? 'Copied' : 'Copy Token'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Active Memberships */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Factory Memberships</h3>

        {loading ? (
          <div className="py-6 flex items-center justify-center text-xs text-slate-500 space-x-2">
            <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
            <span>Loading members...</span>
          </div>
        ) : memberships.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">No factory memberships found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] font-mono uppercase text-slate-400">
                  <th className="pb-2.5 pr-4">Employee</th>
                  <th className="pb-2.5 pr-4">Role</th>
                  <th className="pb-2.5 pr-4">Status</th>
                  <th className="pb-2.5 pr-4">Joined</th>
                  <th className="pb-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {memberships.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pr-4">
                      <div className="font-bold text-gray-900">
                        {m.user.fullName}
                        {m.user.id === currentUser?.id && (
                          <span className="ml-1.5 text-[10px] font-mono text-amber-700">(You)</span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">{m.user.email}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          m.role === 'SENIOR'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {m.role === 'SENIOR' ? <ShieldCheck className="w-3 h-3" /> : <UserIcon className="w-3 h-3" />}
                        <span>{m.role}</span>
                      </span>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          m.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {m.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-slate-500 font-mono text-[11px]">
                      {new Date(m.joinedAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-right">
                      {(() => {
                        const isLastActiveSenior = m.role === 'SENIOR' && m.isActive && activeSeniorCount <= 1;
                        return (
                          <button
                            type="button"
                            disabled={busyId === m.id || isLastActiveSenior}
                            onClick={() => handleToggleActive(m)}
                            title={isLastActiveSenior ? 'The last active Senior account cannot be deactivated.' : undefined}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isLastActiveSenior ? 'Last Senior' : m.isActive ? 'Deactivate' : 'Reactivate'}
                          </button>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Invitations History */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.04)] space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Operator Invitations</h3>

        {loading ? (
          <div className="py-6 flex items-center justify-center text-xs text-slate-500 space-x-2">
            <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
            <span>Loading invitations...</span>
          </div>
        ) : invitations.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500 space-y-1">
            <Clock className="w-6 h-6 text-slate-300 mx-auto" />
            <p>No invitations generated yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-[10px] font-mono uppercase text-slate-400">
                  <th className="pb-2.5 pr-4">Email</th>
                  <th className="pb-2.5 pr-4">Role</th>
                  <th className="pb-2.5 pr-4">Status</th>
                  <th className="pb-2.5 pr-4">Expires</th>
                  <th className="pb-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invitations.map((inv) => {
                  const status = getInvitationStatus(inv);
                  const canRevoke = status.label === 'Pending';
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 pr-4 font-medium text-gray-900">{inv.email}</td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-slate-600">{inv.role}</td>
                      <td className="py-3 pr-4">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${status.className}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-slate-500 font-mono text-[11px]">
                        {new Date(inv.expiresAt).toLocaleString()}
                      </td>
                      <td className="py-3 text-right">
                        {canRevoke ? (
                          <button
                            type="button"
                            disabled={busyId === inv.id}
                            onClick={() => handleRevoke(inv.id)}
                            className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Revoke</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
