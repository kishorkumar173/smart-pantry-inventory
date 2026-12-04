'use client';

import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Plus } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { apiFetch, getActiveHouseholdId, getToken } from '@/lib/api';

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="text-[11px] text-slate-400">1 point</span>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .slice()
    .reverse()
    .map((v, i, arr) => {
      const x = (i / (arr.length - 1)) * 72;
      const y = 20 - ((v - min) / span) * 16;
      return `${x},${y}`;
    })
    .join(' ');
  return (
    <svg width="76" height="24" className="overflow-visible">
      <polyline fill="none" stroke="#059669" strokeWidth="2" points={pts} />
    </svg>
  );
}

export default function PricesPage() {
  const [authed, setAuthed] = useState(true);
  const [rows, setRows] = useState<any[]>([]);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [price, setPrice] = useState('');
  const [store, setStore] = useState('DMart');

  async function load() {
    if (!getToken()) {
      setAuthed(false);
      return;
    }
    setAuthed(true);
    const hh = getActiveHouseholdId();
    const res = await apiFetch<any[]>(`/prices/overview${hh ? `?householdId=${hh}` : ''}`, {
      cacheKey: `prices:${hh || 'default'}`,
    });
    setRows(res);
    if (!selectedItemId && res[0]) setSelectedItemId(res[0].itemId);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  async function recordPrice(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedItemId || !price) return;
    await apiFetch('/prices', {
      method: 'POST',
      body: JSON.stringify({
        itemId: selectedItemId,
        price: Number(price),
        store,
      }),
    });
    setPrice('');
    load();
  }

  if (!authed) return <AuthGate onSuccess={load} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Price Tracker &amp; Store History</h1>
        <p className="text-sm text-slate-500">
          Compare historical prices across DMart, BigBasket, Zepto, and local stores to spot inflation or deals.
        </p>
      </div>

      <form
        onSubmit={recordPrice}
        className="bg-white border border-slate-200 rounded-2xl p-4 grid sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-5">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Item</label>
          <select
            value={selectedItemId}
            onChange={(e) => setSelectedItemId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            {rows.map((r) => (
              <option key={r.itemId} value={r.itemId}>
                {r.itemName}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Store</label>
          <input
            value={store}
            onChange={(e) => setStore(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Price (₹)</label>
          <input
            type="number"
            step="0.5"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="64.00"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
          >
            <Plus className="w-4 h-4" /> Log Price
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
              <th className="py-3 px-4">Item</th>
              <th className="py-3 px-4">Latest</th>
              <th className="py-3 px-4">Trend</th>
              <th className="py-3 px-4">Best Historical</th>
              <th className="py-3 px-4">Last 5 Sparkline</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.itemId} className="hover:bg-slate-50/50">
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-900">{r.itemName}</div>
                  <div className="text-xs text-slate-400">per {r.unit}</div>
                </td>
                <td className="py-3 px-4">
                  {r.latestPrice !== null ? (
                    <div>
                      <span className="font-bold text-slate-900">₹{r.latestPrice}</span>
                      <div className="text-xs text-slate-500">{r.latestStore}</div>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">No data</span>
                  )}
                </td>
                <td className="py-3 px-4">
                  {r.trend === 'up' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600">
                      <ArrowUpRight className="w-4 h-4" /> +₹{r.delta}
                    </span>
                  )}
                  {r.trend === 'down' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                      <ArrowDownRight className="w-4 h-4" /> -₹{Math.abs(r.delta)}
                    </span>
                  )}
                  {r.trend === 'flat' && (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <ArrowRight className="w-3.5 h-3.5" /> Stable
                    </span>
                  )}
                </td>
                <td className="py-3 px-4">
                  {r.bestPrice !== null ? (
                    <span className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold">
                      ₹{r.bestPrice} ({r.bestStore})
                    </span>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="py-3 px-4">
                  <Sparkline values={(r.history || []).map((h: any) => h.price)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
