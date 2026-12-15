import React, { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import type { MovementType, Product, StockMovement } from '../types/inventory';

interface StockViewProps {
  products: Product[];
  movements: StockMovement[];
  token: string;
  initialMode: MovementType;
  onRefresh: () => Promise<void>;
}

export const StockView: React.FC<StockViewProps> = ({
  products,
  movements,
  token,
  initialMode,
  onRefresh,
}) => {
  const [mode, setMode] = useState<MovementType>(initialMode);
  const [selectedProductId, setSelectedProductId] = useState<string>(
    products[0] ? String(products[0].id) : ''
  );
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'IN' | 'OUT'>('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const selectedProduct = products.find((p) => String(p.id) === selectedProductId) || products[0];
  const parsedQty = Number(quantity);
  const exceedsStock =
    mode === 'OUT' &&
    selectedProduct !== undefined &&
    Number.isInteger(parsedQty) &&
    parsedQty > selectedProduct.quantity;

  const filteredMovements = movements.filter(
    (m) => historyFilter === 'ALL' || m.movementType === historyFilter
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;

    setFeedback(null);
    setSubmitting(true);

    try {
      const payload = {
        productId: selectedProduct.id,
        quantity: Number(quantity),
        note: note.trim(),
      };

      const res =
        mode === 'IN'
          ? await api.stockIn(token, payload)
          : await api.stockOut(token, payload);

      setFeedback({
        type: 'success',
        message: `${mode === 'IN' ? 'Stock In' : 'Stock Out'} recorded for ${res.product.name}. New available stock: ${res.product.quantity}.`,
      });
      setQuantity('1');
      setNote('');
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiError ? err.message : 'Unable to process stock movement.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Stock Operation Form */}
      <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('IN');
              setFeedback(null);
            }}
            className={`min-h-[44px] rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              mode === 'IN'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
            <span>Stock In</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('OUT');
              setFeedback(null);
            }}
            className={`min-h-[44px] rounded-lg text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              mode === 'OUT'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowUpRight className="w-4 h-4 text-red-600" />
            <span>Stock Out</span>
          </button>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`mb-4 p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="stock-product" className="block text-xs font-medium text-slate-700 mb-1.5">
              Select Product
            </label>
            <select
              id="stock-product"
              required
              value={selectedProduct ? String(selectedProduct.id) : ''}
              onChange={(e) => {
                setSelectedProductId(e.target.value);
                setFeedback(null);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            >
              {products.length === 0 && <option value="">No products available</option>}
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.quantity} available)
                </option>
              ))}
            </select>
          </div>

          {selectedProduct && (
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <span className="text-slate-600">Current Available Quantity</span>
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {selectedProduct.quantity} units
              </span>
            </div>
          )}

          <div>
            <label htmlFor="stock-qty" className="block text-xs font-medium text-slate-700 mb-1.5">
              {mode === 'IN' ? 'Incoming Quantity' : 'Outgoing Quantity'}
            </label>
            <input
              id="stock-qty"
              type="number"
              min="1"
              step="1"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm font-mono"
            />
            {exceedsStock && selectedProduct && (
              <p className="mt-1.5 text-xs font-medium text-red-700">
                Insufficient stock. Available quantity: {selectedProduct.quantity}.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="stock-note" className="block text-xs font-medium text-slate-700 mb-1.5">
              Reference / Note
            </label>
            <input
              id="stock-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                mode === 'IN' ? 'e.g. Purchase Order PO-512' : 'e.g. Order #8841 fulfillment'
              }
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !selectedProduct}
            className="w-full min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-medium transition-colors"
          >
            {submitting
              ? 'Processing...'
              : mode === 'IN'
              ? 'Confirm Stock In'
              : 'Confirm Stock Out'}
          </button>
        </form>
      </section>

      {/* Stock Movement History */}
      <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-slate-900">Stock Movement History</h3>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'IN', 'OUT'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setHistoryFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  historyFilter === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'ALL' ? 'All' : tab === 'IN' ? 'Stock In' : 'Stock Out'}
              </button>
            ))}
          </div>
        </div>

        {filteredMovements.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No stock movements match the selected filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredMovements.map((m) => {
              const isIn = m.movementType === 'IN';
              return (
                <div
                  key={m.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{m.productName}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {isIn ? 'Stock In' : 'Stock Out'} · {m.note} · {m.performedBy}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-mono font-semibold tabular-nums ${
                        isIn ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {m.quantity} ({m.previousQuantity} → {m.newQuantity})
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {new Date(m.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
