/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import { AppShell } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { ProductsView } from './components/ProductsView';
import { ReportsView } from './components/ReportsView';
import { StockView } from './components/StockView';
import { SuppliersView } from './components/SuppliersView';
import { TeamUserModal } from './components/TeamUserModal';
import { api, ApiError } from './lib/api';
import type {
  AppTab,
  AuthUser,
  MovementType,
  Product,
  StockMovement,
  Supplier,
  Workspace,
} from './types/inventory';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [stockInitialMode, setStockInitialMode] = useState<MovementType>('IN');
  const [userModalOpen, setUserModalOpen] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchInventoryData = useCallback(async (authToken: string) => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const [productsRes, suppliersRes, movementsRes] = await Promise.all([
        api.getProducts(authToken),
        api.getSuppliers(authToken),
        api.getStockHistory(authToken),
      ]);
      setProducts(productsRes);
      setSuppliers(suppliersRes);
      setMovements(movementsRes);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setUser(null);
        setWorkspace(null);
        setToken(null);
      } else {
        setLoadError(err instanceof Error ? err.message : 'Failed to load inventory data.');
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  const handleAuthenticated = (
    authUser: AuthUser,
    activeWorkspace: Workspace,
    authToken: string
  ) => {
    setUser(authUser);
    setWorkspace(activeWorkspace);
    setToken(authToken);
    fetchInventoryData(authToken);
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await api.logout(token);
      } catch {
        // Clear local session state even if network logout fails
      }
    }
    setUser(null);
    setWorkspace(null);
    setToken(null);
    setProducts([]);
    setSuppliers([]);
    setMovements([]);
    setUserModalOpen(false);
    setActiveTab('dashboard');
  };

  const handleRefresh = async () => {
    if (!token) return;
    await fetchInventoryData(token);
  };

  const handleQuickStock = (mode: MovementType) => {
    setStockInitialMode(mode);
    setActiveTab('stock');
  };

  if (!user || !workspace || !token) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      user={user}
      workspace={workspace}
      onLogout={handleLogout}
      onOpenUserModal={() => setUserModalOpen(true)}
    >
      {loadError && (
        <div
          role="alert"
          className="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-900 flex items-center justify-between gap-4"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={handleRefresh}
            className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-medium text-red-800 hover:bg-red-100"
          >
            Retry
          </button>
        </div>
      )}

      {loadingData && products.length === 0 ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((slot) => (
            <div
              key={slot}
              className="h-28 rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between"
            >
              <div className="h-3 w-24 bg-slate-200 rounded" />
              <div className="h-7 w-16 bg-slate-200 rounded" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {activeTab === 'dashboard' && (
            <DashboardView
              products={products}
              movements={movements}
              user={user}
              onNavigate={setActiveTab}
              onQuickStock={handleQuickStock}
            />
          )}

          {activeTab === 'products' && (
            <ProductsView
              products={products}
              suppliers={suppliers}
              token={token}
              user={user}
              onRefresh={handleRefresh}
            />
          )}

          {activeTab === 'stock' && (
            <StockView
              key={stockInitialMode}
              products={products}
              movements={movements}
              token={token}
              initialMode={stockInitialMode}
              onRefresh={handleRefresh}
            />
          )}

          {activeTab === 'suppliers' && (
            <SuppliersView
              suppliers={suppliers}
              products={products}
              token={token}
              user={user}
              onRefresh={handleRefresh}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView products={products} movements={movements} />
          )}
        </>
      )}

      {userModalOpen && (
        <TeamUserModal
          token={token}
          currentUser={user}
          workspace={workspace}
          onClose={() => setUserModalOpen(false)}
        />
      )}
    </AppShell>
  );
}
