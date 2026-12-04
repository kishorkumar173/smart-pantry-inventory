'use client';

import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { apiFetch, getActiveHouseholdId, getToken, UNITS } from '@/lib/api';

export default function PantryPage() {
  const [authed, setAuthed] = useState(true);
  const [lots, setLots] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [filter, setFilter] = useState<'all' | 'expiring' | 'expired'>('all');
  const [showAddLot, setShowAddLot] = useState(false);
  const [showAddItem, setShowAddItem] = useState(false);

  // Add lot form
  const [lotItemId, setLotItemId] = useState('');
  const [lotQty, setLotQty] = useState('1');
  const [lotExpiry, setLotExpiry] = useState('');
  const [lotNotes, setLotNotes] = useState('');

  // Add catalog item form
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('KG');
  const [newMinQty, setNewMinQty] = useState('1');
  const [newAisle, setNewAisle] = useState('Aisle 3 - Staples & Flour');
  const [newCategory, setNewCategory] = useState('Grains & Staples');

  async function load() {
    if (!getToken()) {
      setAuthed(false);
      return;
    }
    setAuthed(true);
    const hh = getActiveHouseholdId();
    const q = hh ? `?householdId=${hh}` : '';
    const [overviewRes, itemsRes] = await Promise.all([
      apiFetch<any[]>(`/inventory/overview${q}`, { cacheKey: `overview:${hh || 'default'}` }),
      apiFetch<any[]>(`/inventory/items${q}`, { cacheKey: `items:${hh || 'default'}` }),
    ]);
    setLots(overviewRes);
    setItems(itemsRes);
    if (!lotItemId && itemsRes[0]) setLotItemId(itemsRes[0].id);
  }

  useEffect(() => {
    load().catch(() => undefined);
  }, []);

  async function consume(lotId: string, amount: number) {
    await apiFetch('/inventory/consume', {
      method: 'POST',
      body: JSON.stringify({ lotId, qty: amount }),
    });
    load();
  }

  async function deleteLot(lotId: string) {
    await apiFetch(`/inventory/lots/${lotId}`, { method: 'DELETE' });
    load();
  }

  async function createLot(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/inventory/lots', {
      method: 'POST',
      body: JSON.stringify({
        itemId: lotItemId,
        qty: Number(lotQty) || 1,
        expiryAt: lotExpiry || undefined,
        notes: lotNotes || undefined,
      }),
    });
    setShowAddLot(false);
    setLotQty('1');
    setLotExpiry('');
    setLotNotes('');
    load();
  }

  async function createItem(e: React.FormEvent) {
    e.preventDefault();
    const hh = getActiveHouseholdId();
    const created = await apiFetch<any>('/inventory/items', {
      method: 'POST',
      body: JSON.stringify({
        householdId: hh,
        name: newName,
        defaultUnit: newUnit,
        minQty: Number(newMinQty) || 1,
        preferredAisle: newAisle,
        category: newCategory,
      }),
    });
    setShowAddItem(false);
    setNewName('');
    setLotItemId(created.id);
    load();
  }

  if (!authed) return <AuthGate onSuccess={load} />;

  const filteredLots = lots.filter((l) => {
    if (l.qty <= 0) return false;
    if (filter === 'expiring') return l.daysLeft !== null && l.daysLeft >= 0 && l.daysLeft <= 3;
    if (filter === 'expired') return l.daysLeft !== null && l.daysLeft < 0;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pantry &amp; Expiry Heatmap</h1>
          <p className="text-sm text-slate-500">
            Per-lot freshness tracking. Consume stock as you cook to power restock predictions.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowAddItem(!showAddItem)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            + Catalog Item
          </button>
          <button
            onClick={() => setShowAddLot(!showAddLot)}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Add Stock Lot
          </button>
        </div>
      </div>

      {showAddItem && (
        <form onSubmit={createItem} className="bg-white border border-slate-200 rounded-2xl p-4 grid sm:grid-cols-5 gap-3">
          <input
            required
            placeholder="Item Name (e.g. Basmati Rice)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm sm:col-span-2"
          />
          <select
            value={newUnit}
            onChange={(e) => setNewUnit(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
          <input
            type="number"
            step="0.5"
            placeholder="Min Qty"
            value={newMinQty}
            onChange={(e) => setNewMinQty(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <button type="submit" className="py-2 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold">
            Save Item
          </button>
          <input
            placeholder="Category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm sm:col-span-2"
          />
          <input
            placeholder="Preferred Aisle"
            value={newAisle}
            onChange={(e) => setNewAisle(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm sm:col-span-3"
          />
        </form>
      )}

      {showAddLot && (
        <form onSubmit={createLot} className="bg-white border border-emerald-200 rounded-2xl p-4 grid sm:grid-cols-5 gap-3">
          <select
            value={lotItemId}
            onChange={(e) => setLotItemId(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white sm:col-span-2"
          >
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.name} ({it.defaultUnit})
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={lotQty}
            onChange={(e) => setLotQty(e.target.value)}
            placeholder="Quantity"
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <input
            type="date"
            value={lotExpiry}
            onChange={(e) => setLotExpiry(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
          <button type="submit" className="py-2 px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
            Stock Lot
          </button>
          <input
            placeholder="Notes (optional, e.g. DMart bulk pack)"
            value={lotNotes}
            onChange={(e) => setLotNotes(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm sm:col-span-5"
          />
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex gap-2">
        {(['all', 'expiring', 'expired'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium capitalize transition ${
              filter === tab
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab === 'all' ? 'All Active Lots' : tab === 'expiring' ? 'Expiring <= 3d' : 'Expired'}
          </button>
        ))}
      </div>

      {/* Lots Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredLots.map((x) => {
          const dl = x.daysLeft;
          const badge =
            dl === null
              ? 'bg-slate-100 text-slate-700'
              : dl < 0
              ? 'bg-red-600 text-white'
              : dl <= 3
              ? 'bg-amber-400 text-slate-900'
              : 'bg-emerald-100 text-emerald-800';

          return (
            <div key={x.lotId} className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{x.itemName}</div>
                    <div className="text-xs text-slate-400">{x.category || 'Pantry'}</div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${badge}`}>
                    {dl === null ? 'No expiry' : dl < 0 ? `Expired ${Math.abs(dl)}d ago` : `${dl}d left`}
                  </span>
                </div>

                <div className="mt-3 text-xl font-bold text-slate-800">
                  {x.qty} <span className="text-sm font-medium text-slate-500">{x.unit}</span>
                </div>
                {x.notes && <div className="mt-1 text-xs text-slate-500">{x.notes}</div>}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => consume(x.lotId, 0.5)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium flex items-center gap-1"
                  >
                    <Minus className="w-3 h-3" /> 0.5
                  </button>
                  <button
                    onClick={() => consume(x.lotId, 1)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium flex items-center gap-1"
                  >
                    <Minus className="w-3 h-3" /> 1
                  </button>
                </div>
                <button
                  onClick={() => deleteLot(x.lotId)}
                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                  title="Remove lot"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredLots.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          No matching pantry lots found.
        </div>
      )}
    </div>
  );
}
