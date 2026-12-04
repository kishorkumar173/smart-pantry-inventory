'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Layers, Plus, ShoppingBag, Sparkles, Trash2 } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { apiFetch, getActiveHouseholdId, getToken, UNITS } from '@/lib/api';

export default function ListPage() {
  const [authed, setAuthed] = useState(true);
  const [list, setList] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [groupByAisle, setGroupByAisle] = useState(true);
  const [selectedItemId, setSelectedItemId] = useState('');
  const [customText, setCustomText] = useState('');
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState('PIECE');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  async function load() {
    if (!getToken()) {
      setAuthed(false);
      return;
    }
    setAuthed(true);
    const hh = getActiveHouseholdId();
    const q = hh ? `?householdId=${hh}` : '';
    const [listData, itemsData] = await Promise.all([
      apiFetch<any>(`/list/current${q}`, { cacheKey: `list:${hh || 'default'}` }),
      apiFetch<any[]>(`/inventory/items${q}`, { cacheKey: `items:${hh || 'default'}` }),
    ]);
    setList(listData);
    setItems(itemsData);
  }

  useEffect(() => {
    load().catch((e) => setStatusMsg(e.message));
  }, []);

  async function addEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!list) return;
    if (!selectedItemId && !customText.trim()) return;

    const payload = {
      itemId: selectedItemId || undefined,
      customText: selectedItemId ? undefined : customText.trim(),
      qty: Number(qty) || 1,
      unit,
      source: 'manual',
    };

    const res = await apiFetch(`/list/${list.id}/add`, {
      method: 'POST',
      body: JSON.stringify(payload),
      queueIfOffline: true,
    });

    if (res.queuedOffline) {
      setStatusMsg('Saved offline — will sync automatically when connection returns.');
      setList((prev: any) => ({
        ...prev,
        entries: [
          ...(prev?.entries || []),
          {
            id: `temp-${Date.now()}`,
            customText: payload.customText || items.find((i) => i.id === selectedItemId)?.name,
            qty: payload.qty,
            unit: payload.unit,
            checked: false,
            source: 'offline-queued',
          },
        ],
      }));
    } else {
      await load();
    }

    setCustomText('');
    setSelectedItemId('');
    setQty('1');
  }

  async function toggleEntry(id: string, checked: boolean) {
    setList((prev: any) => ({
      ...prev,
      entries: prev.entries.map((en: any) => (en.id === id ? { ...en, checked } : en)),
    }));
    const res = await apiFetch(`/list/entry/${id}/check`, {
      method: 'PATCH',
      body: JSON.stringify({ checked }),
      queueIfOffline: true,
    });
    if (res.queuedOffline) {
      setStatusMsg('Check state queued offline.');
    }
  }

  async function removeEntry(id: string) {
    await apiFetch(`/list/entry/${id}`, { method: 'DELETE' });
    load();
  }

  async function checkoutChecked() {
    if (!list) return;
    const res = await apiFetch<any>(`/list/${list.id}/checkout-checked`, { method: 'POST' });
    setStatusMsg(`Stocked ${res.stockedLots} checked item(s) directly into Pantry!`);
    load();
  }

  async function suggestLowStock() {
    const hh = getActiveHouseholdId();
    const res = await apiFetch<any>('/suggestions/apply', {
      method: 'POST',
      body: JSON.stringify({ householdId: hh, listId: list?.id }),
    });
    setStatusMsg(`Added ${res.addedCount} smart low-stock suggestion(s).`);
    load();
  }

  const groupedEntries = useMemo(() => {
    const entries: any[] = list?.entries || [];
    if (!groupByAisle) return [['All Items', entries]] as [string, any[]][];

    const map = new Map<string, any[]>();
    for (const entry of entries) {
      const aisle = entry.item?.preferredAisle || 'Aisle 7 - General';
      if (!map.has(aisle)) map.set(aisle, []);
      map.get(aisle)!.push(entry);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [list, groupByAisle]);

  if (!authed) return <AuthGate onSuccess={load} />;

  const checkedCount = (list?.entries || []).filter((e: any) => e.checked).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{list?.title || 'Grocery List'}</h1>
          <p className="text-sm text-slate-500">
            Shared household list ordered by store aisle with offline check-off sync.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setGroupByAisle(!groupByAisle)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            <Layers className="w-3.5 h-3.5" />
            {groupByAisle ? 'Grouped by Aisle' : 'Flat View'}
          </button>
          <button
            onClick={suggestLowStock}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold"
          >
            <Sparkles className="w-3.5 h-3.5" /> Smart Restock
          </button>
          {checkedCount > 0 && (
            <button
              onClick={checkoutChecked}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <ShoppingBag className="w-3.5 h-3.5" /> Checkout {checkedCount} &rarr; Pantry
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="font-semibold">
            Close
          </button>
        </div>
      )}

      {/* Quick Add Form */}
      <form
        onSubmit={addEntry}
        className="bg-white border border-slate-200 rounded-2xl p-4 grid sm:grid-cols-12 gap-3 items-end"
      >
        <div className="sm:col-span-4">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Catalog Item (optional)</label>
          <select
            value={selectedItemId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedItemId(id);
              const found = items.find((it) => it.id === id);
              if (found) setUnit(found.defaultUnit);
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-slate-50"
          >
            <option value="">-- Custom item --</option>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.name} ({it.preferredAisle || 'General'})
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-4">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Item Name</label>
          <input
            disabled={!!selectedItemId}
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            placeholder={selectedItemId ? 'Using selected catalog item' : 'e.g. Coriander Leaves'}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-100"
          />
        </div>

        <div className="sm:col-span-1">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Qty</label>
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Unit</label>
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-1">
          <button
            type="submit"
            className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center"
            title="Add to list"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      </form>

      {/* Entries Grouped by Aisle */}
      <div className="space-y-4">
        {groupedEntries.map(([aisle, entries]) => (
          <div key={aisle} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {aisle}
              </span>
              <span className="text-xs text-slate-400">{entries.length} item(s)</span>
            </div>
            <ul className="divide-y divide-slate-100">
              {entries.map((entry: any) => {
                const latestPrice = entry.item?.prices?.[0]?.price;
                return (
                  <li key={entry.id} className="px-4 py-3 flex items-center gap-3 hover:bg-slate-50/60">
                    <button
                      onClick={() => toggleEntry(entry.id, !entry.checked)}
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition ${
                        entry.checked
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {entry.checked && <Check className="w-3.5 h-3.5" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div
                        className={`font-medium text-sm ${
                          entry.checked ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {entry.item?.name || entry.customText}
                      </div>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                        <span>
                          {entry.qty || 1} {entry.unit || entry.item?.defaultUnit || ''}
                        </span>
                        {entry.source && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium uppercase">
                            {entry.source}
                          </span>
                        )}
                        {latestPrice && (
                          <span className="text-emerald-700 font-medium">
                            ~₹{latestPrice}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => removeEntry(entry.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                      title="Delete entry"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        {(list?.entries || []).length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            Your grocery list is empty. Add items above or click Smart Restock!
          </div>
        )}
      </div>
    </div>
  );
}
