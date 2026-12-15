import React from 'react';
import {
  ArrowLeftRight,
  Boxes,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Package,
  Truck,
  UserPlus,
} from 'lucide-react';
import type { AppTab, AuthUser, Workspace } from '../types/inventory';

interface AppShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  user: AuthUser;
  workspace: Workspace;
  onLogout: () => void;
  onOpenUserModal: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'stock', label: 'Stock', icon: ArrowLeftRight },
  { id: 'suppliers', label: 'Suppliers', icon: Truck },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
];

const TAB_TITLES: Record<AppTab, string> = {
  dashboard: 'Inventory Overview',
  products: 'Product Catalog',
  stock: 'Stock Operations & History',
  suppliers: 'Supplier Directory',
  reports: 'Inventory Reports & CSV',
};

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  user,
  workspace,
  onLogout,
  onOpenUserModal,
  children,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200">
          <div className="w-9 h-9 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
          <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap truncate">
            Inventory System
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="px-1">
            <p className="text-sm font-semibold text-slate-900 truncate">{workspace.name}</p>
            <p className="text-xs text-slate-500 truncate">
              {user.fullName} · {user.role === 'ADMIN' ? 'Admin' : 'Staff'}
            </p>
          </div>
          {user.role === 'ADMIN' && (
            <button
              type="button"
              onClick={onOpenUserModal}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Team & Invites</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 h-12 lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-7 h-7 rounded-lg bg-blue-700 text-white flex items-center justify-center shrink-0">
              <Boxes className="w-4 h-4" />
            </div>
            <h2 className="text-sm lg:text-lg font-semibold text-slate-900 truncate">
              {TAB_TITLES[activeTab]}
            </h2>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-500 whitespace-nowrap">
              {workspace.name} · {user.role === 'ADMIN' ? 'Admin' : 'Staff'}
            </span>
            {user.role === 'ADMIN' && (
              <button
                type="button"
                onClick={onOpenUserModal}
                aria-label="Team and Invites"
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              >
                <UserPlus className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign Out"
              className="lg:hidden min-h-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-20 lg:pb-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 h-13">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
