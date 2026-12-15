import React from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  PackageCheck,
  PackageX,
  Plus,
} from 'lucide-react';
import type { AppTab, AuthUser, Product, StockMovement } from '../types/inventory';

interface DashboardViewProps {
  products: Product[];
  movements: StockMovement[];
  user: AuthUser;
  onNavigate: (tab: AppTab) => void;
  onQuickStock: (mode: 'IN' | 'OUT') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  products,
  movements,
  user,
  onNavigate,
  onQuickStock,
}) => {
  const totalProducts = products.length;
  const totalUnits = products.reduce((sum, p) => sum + p.quantity, 0);
  const lowStockProducts = products.filter((p) => p.quantity > 0 && p.quantity <= p.reorderLevel);
  const outOfStockProducts = products.filter((p) => p.quantity === 0);
  const totalValue = products.reduce((sum, p) => sum + p.price * p.quantity, 0);
  const recentMovements = movements.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <section aria-label="Inventory Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Total Products</span>
            <Boxes className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {totalProducts}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            ${totalValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} inventory value
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Available Stock</span>
            <PackageCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {totalUnits.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-emerald-700 font-medium">Units across catalog</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Low Stock</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {lowStockProducts.length}
          </p>
          <p className="mt-1 text-xs text-amber-700 font-medium">
            {lowStockProducts.length > 0 ? 'Reorder recommended' : 'All thresholds met'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Out of Stock</span>
            <PackageX className="w-4 h-4 text-red-600" />
          </div>
          <p className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900">
            {outOfStockProducts.length}
          </p>
          <p className="mt-1 text-xs text-red-700 font-medium">
            {outOfStockProducts.length > 0 ? 'Action required' : 'Zero stockouts'}
          </p>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => onQuickStock('IN')}
          className="min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowDownLeft className="w-4 h-4" />
          <span>Stock In</span>
        </button>
        <button
          type="button"
          onClick={() => onQuickStock('OUT')}
          className="min-h-[44px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowUpRight className="w-4 h-4" />
          <span>Stock Out</span>
        </button>
        {user.role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="min-h-[44px] px-4 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-900 text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Manage Products</span>
          </button>
        )}
      </section>

      {/* Two-Column Content: Attention Needed + Recent Movements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h3 className="text-base font-semibold text-slate-900">Stock Alerts</h3>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              View Reports
            </button>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {outOfStockProducts.length === 0 && lowStockProducts.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                Every product is stocked above its reorder threshold.
              </div>
            ) : (
              [...outOfStockProducts, ...lowStockProducts].slice(0, 6).map((product) => {
                const isOut = product.quantity === 0;
                return (
                  <div
                    key={product.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{product.name}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {product.category} · {product.supplierName}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                        {product.quantity} units
                      </p>
                      <p
                        className={`text-xs font-medium ${
                          isOut ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {isOut ? 'Out of stock' : `Reorder at ${product.reorderLevel}`}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h3 className="text-base font-semibold text-slate-900">Recent Stock Movements</h3>
            <button
              type="button"
              onClick={() => onNavigate('stock')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Full History
            </button>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {recentMovements.length === 0 ? (
              <div className="p-6 text-sm text-slate-500">
                No stock movements recorded yet. Use Stock In or Stock Out to log activity.
              </div>
            ) : (
              recentMovements.map((m) => {
                const isIn = m.movementType === 'IN';
                return (
                  <div
                    key={m.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {m.productName}
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {m.note} · {m.performedBy}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-mono font-semibold tabular-nums flex items-center justify-end gap-1 ${
                          isIn ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {isIn ? (
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isIn ? '+' : '-'}
                          {m.quantity}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {new Date(m.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
