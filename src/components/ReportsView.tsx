import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { downloadCsv } from '../lib/api';
import type { Product, StockMovement } from '../types/inventory';

interface ReportsViewProps {
  products: Product[];
  movements: StockMovement[];
}

type ReportType = 'total' | 'low' | 'out' | 'movements';

export const ReportsView: React.FC<ReportsViewProps> = ({ products, movements }) => {
  const [reportType, setReportType] = useState<ReportType>('total');

  const lowStockProducts = products.filter((p) => p.quantity > 0 && p.quantity <= p.reorderLevel);
  const outOfStockProducts = products.filter((p) => p.quantity === 0);

  const handleExportCsv = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (reportType === 'movements') {
      downloadCsv(
        `stock-movements-${dateStamp}.csv`,
        ['ID', 'Product', 'Type', 'Quantity', 'Previous Stock', 'New Stock', 'Note', 'Performed By', 'Date'],
        movements.map((m) => [
          m.id,
          m.productName,
          m.movementType,
          m.quantity,
          m.previousQuantity,
          m.newQuantity,
          m.note,
          m.performedBy,
          m.createdAt,
        ])
      );
      return;
    }

    const source =
      reportType === 'low'
        ? lowStockProducts
        : reportType === 'out'
        ? outOfStockProducts
        : products;

    const filePrefix =
      reportType === 'low'
        ? 'low-stock-report'
        : reportType === 'out'
        ? 'out-of-stock-report'
        : 'total-products-report';

    downloadCsv(
      `${filePrefix}-${dateStamp}.csv`,
      ['ID', 'SKU', 'Product Name', 'Category', 'Supplier', 'Unit Price', 'Quantity', 'Reorder Level', 'Created Date'],
      source.map((p) => [
        p.id,
        p.sku,
        p.name,
        p.category,
        p.supplierName,
        p.price.toFixed(2),
        p.quantity,
        p.reorderLevel,
        p.createdAt,
      ])
    );
  };

  const activeProducts =
    reportType === 'low'
      ? lowStockProducts
      : reportType === 'out'
      ? outOfStockProducts
      : products;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          {(
            [
              { id: 'total', label: `All Products (${products.length})` },
              { id: 'low', label: `Low Stock (${lowStockProducts.length})` },
              { id: 'out', label: `Out of Stock (${outOfStockProducts.length})` },
              { id: 'movements', label: `Stock Movements (${movements.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportType(tab.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                reportType === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Download CSV</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        {reportType === 'movements' ? (
          movements.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No stock movement records available to export.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Quantity</th>
                    <th className="py-3 px-4 text-right">Balance</th>
                    <th className="py-3 px-4">By</th>
                    <th className="py-3 px-4">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {movements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">{m.productName}</td>
                      <td
                        className={`py-3 px-4 text-xs font-medium ${
                          m.movementType === 'IN' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {m.movementType === 'IN' ? 'Stock In' : 'Stock Out'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {m.quantity}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {m.previousQuantity} → {m.newQuantity}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{m.performedBy}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500">
                        {new Date(m.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeProducts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No products match this report category.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">SKU</th>
                  <th className="py-3 px-4">Product</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-right">Price</th>
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4 text-right">Reorder At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {activeProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-500">{p.sku}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                    <td className="py-3 px-4 text-slate-700">{p.category}</td>
                    <td className="py-3 px-4 text-slate-700">{p.supplierName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      ${p.price.toFixed(2)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${
                        p.quantity === 0
                          ? 'text-red-700'
                          : p.quantity <= p.reorderLevel
                          ? 'text-amber-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {p.quantity}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500">
                      {p.reorderLevel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
