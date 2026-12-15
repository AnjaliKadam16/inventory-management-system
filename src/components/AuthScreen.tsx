import React, { useState } from 'react';
import { Boxes, Building2, KeyRound, Lock, User, UserPlus } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import type { AuthUser, Workspace, WorkspaceType } from '../types/inventory';

interface AuthScreenProps {
  onAuthenticated: (user: AuthUser, workspace: Workspace, token: string) => void;
}

type AuthTab = 'login' | 'register' | 'join';

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<AuthTab>('login');
  const [accountType, setAccountType] = useState<WorkspaceType>('PERSONAL');
  const [businessName, setBusinessName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await api.login({ username, password });
        onAuthenticated(res.user, res.workspace, res.token);
      } else if (mode === 'register') {
        const res = await api.register({
          username,
          fullName: fullName || username,
          password,
          accountType,
          businessName: accountType === 'BUSINESS' ? businessName : undefined,
        });
        onAuthenticated(res.user, res.workspace, res.token);
      } else {
        const res = await api.register({
          username,
          fullName: fullName || username,
          password,
          inviteCode,
        });
        onAuthenticated(res.user, res.workspace, res.token);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to reach server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-md mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-11 h-11 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Inventory Management System
            </h1>
            <p className="text-sm text-slate-600">
              Private personal inventory and isolated business workspaces
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl mb-6">
            {(
              [
                { id: 'login', label: 'Sign In' },
                { id: 'register', label: 'Create Account' },
                { id: 'join', label: 'Join Business' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setError(null);
                }}
                className={`min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  mode === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <span className="block text-sm font-medium text-slate-700 mb-1.5">
                  Workspace Type
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAccountType('PERSONAL')}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                      accountType === 'PERSONAL'
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <User className="w-4 h-4 shrink-0" />
                    <span>Personal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountType('BUSINESS')}
                    className={`min-h-[44px] px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                      accountType === 'BUSINESS'
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Building2 className="w-4 h-4 shrink-0" />
                    <span>Business</span>
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  {accountType === 'PERSONAL'
                    ? 'Starts empty with private inventory accessible only to you.'
                    : 'Creates an isolated business workspace where you can invite employees.'}
                </p>
              </div>
            )}

            {mode === 'register' && accountType === 'BUSINESS' && (
              <div>
                <label
                  htmlFor="auth-business"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Business Name
                </label>
                <input
                  id="auth-business"
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Kadam Supply Co."
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
            )}

            {mode === 'join' && (
              <div>
                <label
                  htmlFor="auth-invite"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Business Invite Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-invite"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="e.g. A1B2C3D4"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-username" className="block text-sm font-medium text-slate-700 mb-1.5">
                Username
              </label>
              <input
                id="auth-username"
                type="text"
                required
                minLength={3}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. anjali_store"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            {mode !== 'login' && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Anjali Kadam"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] mt-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] whitespace-nowrap"
            >
              {mode === 'login' ? <Lock className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              <span>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                  ? 'Sign In to Workspace'
                  : mode === 'join'
                  ? 'Join Business Workspace'
                  : accountType === 'BUSINESS'
                  ? 'Create Business Workspace'
                  : 'Create Personal Account'}
              </span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
