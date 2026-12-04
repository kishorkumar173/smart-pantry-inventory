'use client';

import { useState } from 'react';
import { apiFetch, setAuthSession } from '@/lib/api';
import { Sparkles, ShoppingBasket, ShieldCheck, ArrowRight } from 'lucide-react';

export function AuthGate({ onSuccess }: { onSuccess: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('aarav@pantry.local');
  const [password, setPassword] = useState('Password123!');
  const [name, setName] = useState('');
  const [householdName, setHouseholdName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login' ? { email, password } : { email, password, name, householdName };
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthSession(res.accessToken, res.user, res.defaultHouseholdId);
      onSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function quickDemo(demoEmail: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: demoEmail, password: 'Password123!' }),
      });
      setAuthSession(res.accessToken, res.user, res.defaultHouseholdId);
      onSuccess();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[82vh] flex items-center justify-center p-4">
      <div className="max-w-4xl w-full grid md:grid-cols-2 gap-6 bg-white border border-slate-200 rounded-3xl shadow-xl overflow-hidden">
        <div className="bg-gradient-to-br from-emerald-700 via-emerald-600 to-teal-600 text-white p-8 flex flex-col justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-medium backdrop-blur">
              <Sparkles className="w-3.5 h-3.5" /> Offline-Ready PWA
            </div>
            <h1 className="mt-5 text-3xl font-bold tracking-tight">SmartPantry</h1>
            <p className="mt-2 text-emerald-50/90 text-sm leading-relaxed">
              Manage shared household, hostel mess, or café inventory. Monitor per-lot expiries,
              scan barcodes &amp; receipts, track store prices, and sync grocery lists offline.
            </p>
          </div>

          <div className="mt-8 space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <ShoppingBasket className="w-5 h-5 shrink-0 text-emerald-200 mt-0.5" />
              <span>Auto-builds aisle-sorted lists from low stock &amp; missing recipe ingredients</span>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 shrink-0 text-emerald-200 mt-0.5" />
              <span>Multi-member household access with JWT &amp; IndexedDB offline sync queue</span>
            </div>
          </div>
        </div>

        <div className="p-8">
          <div className="flex gap-2 bg-slate-100 p-1 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
                mode === 'login' ? 'bg-white shadow text-slate-900' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${
                mode === 'register' ? 'bg-white shadow text-slate-900' : 'text-slate-600'
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Full Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rohan Verma"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Household / Kitchen Name
                  </label>
                  <input
                    value={householdName}
                    onChange={(e) => setHouseholdName(e.target.value)}
                    placeholder="e.g. Hostel Block B Mess"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm"
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Household'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100">
            <p className="text-xs font-medium text-slate-500 mb-2.5">
              Instant Demo Household (Shared Family Sync):
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => quickDemo('aarav@pantry.local')}
                className="px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-medium transition"
              >
                Demo Owner (Aarav)
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => quickDemo('meera@pantry.local')}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-medium transition"
              >
                Demo Member (Meera)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
