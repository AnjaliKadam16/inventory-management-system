import React, { useCallback, useEffect, useState } from 'react';
import { Copy, KeyRound, Trash2, UserPlus, X } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import type { AuthUser, UserRole, Workspace, WorkspaceInvite } from '../types/inventory';

interface TeamUserModalProps {
  token: string;
  currentUser: AuthUser;
  workspace: Workspace;
  onClose: () => void;
}

export const TeamUserModal: React.FC<TeamUserModalProps> = ({
  token,
  currentUser,
  workspace,
  onClose,
}) => {
  const [members, setMembers] = useState<AuthUser[]>([]);
  const [invites, setInvites] = useState<WorkspaceInvite[]>([]);
  const [loading, setLoading] = useState(true);

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('STAFF');
  const [inviteRole, setInviteRole] = useState<UserRole>('STAFF');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isBusiness = workspace.type === 'BUSINESS';

  const loadWorkspaceDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getWorkspaceMembers(token);
      setMembers(data.members);
      setInvites(data.invites);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to load workspace members.',
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadWorkspaceDirectory();
  }, [loadWorkspaceDirectory]);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      const res = await api.createWorkspaceMember(token, {
        username,
        fullName,
        password,
        role,
      });
      setMessage({
        type: 'success',
        text: `Added @${res.user.username} (${res.user.role === 'ADMIN' ? 'Admin' : 'Staff'}) to ${workspace.name}.`,
      });
      setUsername('');
      setFullName('');
      setPassword('');
      await loadWorkspaceDirectory();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to add employee.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateInvite = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const invite = await api.createWorkspaceInvite(token, inviteRole);
      setMessage({
        type: 'success',
        text: `Generated single-use ${invite.role} invite code: ${invite.code}`,
      });
      await loadWorkspaceDirectory();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to generate invite code.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveMember = async (member: AuthUser) => {
    setMessage(null);
    try {
      await api.deleteWorkspaceMember(token, member.id);
      setMessage({ type: 'success', text: `Removed @${member.username} from workspace.` });
      await loadWorkspaceDirectory();
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to remove team member.',
      });
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setMessage({ type: 'success', text: `Copied invite code ${code} to clipboard.` });
    } catch {
      setMessage({ type: 'success', text: `Invite code: ${code}` });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Business Workspace Access"
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 max-h-[90vh] flex flex-col">
        <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mt-3 sm:hidden" />
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Workspace Team & Invites</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {workspace.name} · {isBusiness ? 'Business Workspace' : 'Personal Workspace'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">
          {message && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                message.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {message.text}
            </div>
          )}

          {/* Current Members */}
          <section className="space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-700">
              Authorized Members ({members.length})
            </h4>
            {loading ? (
              <p className="text-xs text-slate-500">Loading members...</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {members.map((m) => (
                  <div
                    key={m.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{m.fullName}</p>
                      <p className="text-xs text-slate-500 truncate">
                        @{m.username} · {m.role === 'ADMIN' ? 'Admin' : 'Staff'}
                      </p>
                    </div>
                    {m.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m)}
                        aria-label={`Remove ${m.username}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {!isBusiness ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              This is a private Personal Inventory account. To collaborate with employees, register a Business Workspace on sign-up.
            </div>
          ) : (
            <>
              {/* Invite Code Generator */}
              <section className="space-y-3 pt-2 border-t border-slate-200">
                <h4 className="text-xs font-semibold text-slate-700">
                  Invite Employee via Single-Use Code
                </h4>
                <div className="flex items-center gap-2">
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as UserRole)}
                    aria-label="Invite role"
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-xs flex-1"
                  >
                    <option value="STAFF">Staff (Stock & View Access)</option>
                    <option value="ADMIN">Admin (Full Business Access)</option>
                  </select>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleGenerateInvite}
                    className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Generate Code</span>
                  </button>
                </div>

                {invites.length > 0 && (
                  <div className="space-y-1.5">
                    {invites.map((inv) => (
                      <div
                        key={inv.id}
                        className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-semibold text-slate-900">{inv.code}</span>
                          <span className="text-slate-500 ml-2">
                            · {inv.role === 'ADMIN' ? 'Admin' : 'Staff'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(inv.code)}
                          className="px-2 py-1 rounded-lg text-slate-700 hover:bg-slate-200/70 flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Direct Employee Creation */}
              <form
                onSubmit={handleCreateEmployee}
                className="space-y-3 pt-4 border-t border-slate-200"
              >
                <h4 className="text-xs font-semibold text-slate-700">
                  Or Create Employee Account Directly
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="Username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Full Name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password (6+ chars)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
                  />
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="STAFF">Staff</option>
                    <option value="ADMIN">Admin</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full min-h-[44px] rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{saving ? 'Adding...' : 'Add Employee to Business'}</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
