'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  ChefHat,
  Package,
  QrCode,
  ShoppingCart,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { apiFetch, getActiveHouseholdId, getToken } from '@/lib/api';

export default function DashboardPage() {
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [lots, setLots] = useState<any[]>([]);
  const [list, setList] = useState<any>(null);
  const [suggestions, setSuggestions] = useState<any>({
    lowStock: [],
    expiringSoon: [],
    usageForecast: [],
  });
  const [banner, setBanner] = useState<string | null>(null);

  async function loadDashboard() {
    const token = getToken();
    if (!token) {
      setAuthed(false);
      setLoading(false);
      return;
    }
    setAuthed(true);
    setLoading(true);
    try {
      const hh = getActiveHouseholdId();
      const q = hh ? `?householdId=${hh}` : '';
      const [overviewRes, listRes, suggRes] = await Promise.all([
        apiFetch<any[]>(`/inventory/overview${q}`, { cacheKey: `overview:${hh || 'default'}` }),
        apiFetch<any>(`/list/current${q}`, { cacheKey: `list:${hh || 'default'}` }),
        apiFetch<any>(`/suggestions${q}`, { cacheKey: `suggestions:${hh || 'default'}` }),
      ]);
      setLots(overviewRes);
      setList(listRes);
      setSuggestions(suggRes);
    } catch (err) {
      setBanner((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function applyLowStock() {
    const hh = getActiveHouseholdId();
    const res = await apiFetch<any>('/suggestions/apply', {
      method: 'POST',
      body: JSON.stringify({ householdId: hh, listId: list?.id }),
    });
    setBanner(`Added ${res.addedCount} low-stock item(s) to your grocery list.`);
    loadDashboard();
  }

  async function runDigest() {
    const hh = getActiveHouseholdId();
    const res = await apiFetch<any>('/notifications/run-digest', {
      method: 'POST',
      body: JSON.stringify({ householdId: hh }),
    });
    setBanner(`Digest generated (${res.mode}): ${res.notification?.title}`);
  }

  if (!authed && !loading) {
    return <AuthGate onSuccess={loadDashboard} />;
  }

  const activeLots = lots.filter((l) => l.qty > 0);
  const expiringCount = suggestions.expiringSoon?.length ?? 0;
  const lowStockCount = suggestions.lowStock?.length ?? 0;
  const pendingListCount = (list?.entries || []).filter((e: any) => !e.checked).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pantry Command Center</h1>
          <p className="text-sm text-slate-500">
            Real-time stock health, expiry alerts, usage velocity, and smart restocks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/scan"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
          >
            <QrCode className="w-4 h-4" /> Scan / Receipt OCR
          </Link>
          <button
            onClick={runDigest}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium"
          >
            <BellRing className="w-4 h-4 text-emerald-600" /> Run Daily Digest
          </button>
        </div>
      </div>

      {banner && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between">
          <span>{banner}</span>
          <button onClick={() => setBanner(null)} className="text-xs font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white border border-slate-200 rounded-2xl">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Active Pantry Lots</span>
            <Package className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{activeLots.length}</div>
          <Link href="/pantry" className="mt-2 inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
            Inspect lots <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Expiring / Expired</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600">{expiringCount}</div>
          <Link href="/pantry" className="mt-2 inline-flex items-center gap-1 text-xs text-amber-700 font-medium">
            Review heat map <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>Low-Stock Alerts</span>
            <TrendingDown className="w-4 h-4 text-rose-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-600">{lowStockCount}</div>
          <button
            onClick={applyLowStock}
            className="mt-2 inline-flex items-center gap-1 text-xs text-rose-700 font-medium hover:underline"
          >
            Auto-add to list <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="p-4 bg-white border border-slate-200 rounded-2xl">
          <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
            <span>To Buy (List)</span>
            <ShoppingCart className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{pendingListCount}</div>
          <Link href="/list" className="mt-2 inline-flex items-center gap-1 text-xs text-teal-700 font-medium">
            Open aisle list <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Smart Suggestions Grid */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <h2 className="font-semibold text-slate-900">Restock &amp; Usage Predictions</h2>
            </div>
            {lowStockCount > 0 && (
              <button
                onClick={applyLowStock}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold"
              >
                + Push All to List
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {[...(suggestions.lowStock || []), ...(suggestions.usageForecast || [])].length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                Pantry stock levels look healthy!
              </div>
            ) : (
              [...(suggestions.lowStock || []), ...(suggestions.usageForecast || [])].map((s: any, idx: number) => (
                <div
                  key={`${s.itemId}-${idx}`}
                  className="p-3 rounded-xl border border-slate-100 bg-slate-50 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-medium text-sm text-slate-900">{s.itemName}</div>
                    <div className="text-xs text-slate-500">{s.message}</div>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold uppercase ${
                      s.reason === 'lowstock'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    {s.reason}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <h2 className="font-semibold text-slate-900">Expiry Watchlist (&le; 3 Days)</h2>
            </div>
            <Link href="/recipes" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <ChefHat className="w-3.5 h-3.5" /> Cook with these
            </Link>
          </div>

          <div className="space-y-2.5">
            {(suggestions.expiringSoon || []).length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No imminent expiries in the next 3 days.
              </div>
            ) : (
              suggestions.expiringSoon.map((s: any, idx: number) => (
                <div
                  key={`${s.itemId}-exp-${idx}`}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                    s.daysLeft < 0
                      ? 'bg-red-50 border-red-200'
                      : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <div>
                    <div className="font-medium text-sm text-slate-900">{s.itemName}</div>
                    <div className="text-xs text-slate-600">{s.message}</div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${
                      s.daysLeft < 0 ? 'bg-red-600 text-white' : 'bg-amber-400 text-slate-900'
                    }`}
                  >
                    {s.daysLeft < 0 ? `${Math.abs(s.daysLeft)}d ago` : `${s.daysLeft}d left`}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
