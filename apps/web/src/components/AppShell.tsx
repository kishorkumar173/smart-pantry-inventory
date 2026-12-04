'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Bell,
  ChefHat,
  Home,
  LayoutList,
  LogOut,
  Package,
  QrCode,
  TrendingUp,
  Users,
  Wifi,
  WifiOff,
  Download,
  RefreshCw,
} from 'lucide-react';
import {
  apiFetch,
  clearAuthSession,
  getActiveHouseholdId,
  getStoredUser,
  getToken,
  setActiveHouseholdId,
} from '@/lib/api';
import { flushOutbox, getOutboxCount } from '@/lib/offline-db';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: Home },
  { href: '/list', label: 'Grocery List', icon: LayoutList },
  { href: '/pantry', label: 'Pantry', icon: Package },
  { href: '/scan', label: 'Scan & OCR', icon: QrCode },
  { href: '/recipes', label: 'Recipes', icon: ChefHat },
  { href: '/prices', label: 'Prices', icon: TrendingUp },
  { href: '/household', label: 'Household', icon: Users },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [online, setOnline] = useState(true);
  const [outboxCount, setOutboxCount] = useState(0);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [households, setHouseholds] = useState<any[]>([]);
  const [activeHh, setActiveHh] = useState<string>('');
  const [user, setUser] = useState<any>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const updateOnline = async () => {
      const isOnline = navigator.onLine;
      setOnline(isOnline);
      const token = getToken();
      if (isOnline && token) {
        await flushOutbox(token);
      }
      setOutboxCount(await getOutboxCount());
    };

    updateOnline();
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  useEffect(() => {
    const syncAuth = () => {
      const token = getToken();
      setUser(getStoredUser());
      if (!token) {
        setHouseholds([]);
        setActiveHh('');
        return;
      }

      apiFetch<any[]>('/households', { cacheKey: 'households' })
        .then((list) => {
          setHouseholds(list);
          const saved = getActiveHouseholdId();
          const chosen = list.find((h) => h.id === saved)?.id || list[0]?.id || '';
          if (chosen) {
            setActiveHouseholdId(chosen);
            setActiveHh(chosen);
          }
        })
        .catch(() => undefined);
    };

    syncAuth();
    window.addEventListener('smart-pantry-auth-changed', syncAuth);
    return () => window.removeEventListener('smart-pantry-auth-changed', syncAuth);
  }, [pathname]);

  async function loadNotifications() {
    if (!getToken()) return;
    try {
      const hh = getActiveHouseholdId();
      const res = await apiFetch<any>(`/notifications${hh ? `?householdId=${hh}` : ''}`);
      setNotifications(res.notifications || []);
    } catch {
      // ignore
    }
  }

  async function syncNow() {
    const token = getToken();
    if (!token || !navigator.onLine) return;
    await flushOutbox(token);
    setOutboxCount(await getOutboxCount());
    window.location.reload();
  }

  async function triggerInstall() {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  function handleSignOut() {
    clearAuthSession();
    window.location.href = '/';
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="p-5 border-b border-slate-100 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
            SP
          </div>
          <div>
            <div className="font-bold text-slate-900 leading-tight">SmartPantry</div>
            <div className="text-[11px] text-slate-500">Grocery &amp; Inventory PWA</div>
          </div>
        </div>

        {households.length > 0 && (
          <div className="px-4 pt-4">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Household
            </label>
            <select
              value={activeHh}
              onChange={(e) => {
                setActiveHouseholdId(e.target.value);
                setActiveHh(e.target.value);
                window.location.reload();
              }}
              className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800"
            >
              {households.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between text-xs px-2">
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                online ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {online ? 'Online & Synced' : 'Offline Cache Mode'}
            </span>
            {outboxCount > 0 && (
              <button
                onClick={syncNow}
                className="inline-flex items-center gap-1 text-amber-700 hover:underline"
              >
                <RefreshCw className="w-3 h-3" /> {outboxCount} queued
              </button>
            )}
          </div>

          {installPrompt && (
            <button
              onClick={triggerInstall}
              className="w-full py-2 px-3 rounded-xl bg-emerald-600 text-white text-xs font-medium flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Install App (PWA)
            </button>
          )}

          {user && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div className="truncate pr-2">
                <div className="text-xs font-semibold text-slate-800 truncate">{user.name || user.email}</div>
                <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
              </div>
              <button
                onClick={handleSignOut}
                title="Sign out"
                className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-6">
        <header className="sticky top-0 z-20 bg-white/85 backdrop-blur border-b border-slate-200 px-4 md:px-8 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 md:hidden">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">
              SP
            </div>
            <span className="font-bold text-slate-900">SmartPantry</span>
          </div>
          <div className="hidden md:block text-sm text-slate-500 font-medium">
            {NAV_ITEMS.find((n) => n.href === pathname)?.label || 'SmartPantry'}
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`md:hidden inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium ${
                online ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {online ? 'Online' : 'Offline'}
            </span>

            {user && (
              <button
                onClick={() => {
                  const next = !drawerOpen;
                  setDrawerOpen(next);
                  if (next) loadNotifications();
                }}
                className="relative p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        {drawerOpen && (
          <div className="fixed right-4 top-16 w-80 max-w-[92vw] bg-white border border-slate-200 rounded-2xl shadow-xl z-40 p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="font-semibold text-sm text-slate-900">Pantry Alerts &amp; Digests</span>
              <button
                onClick={() => setDrawerOpen(false)}
                className="text-xs text-slate-400 hover:text-slate-700"
              >
                Close
              </button>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-xl border text-xs ${
                      n.read ? 'bg-slate-50 border-slate-100' : 'bg-emerald-50/50 border-emerald-200'
                    }`}
                  >
                    <div className="font-semibold text-slate-800">{n.title}</div>
                    <p className="text-slate-600 mt-0.5">{n.message}</p>
                    {!n.read && (
                      <button
                        onClick={async () => {
                          await apiFetch(`/notifications/${n.id}/read`, { method: 'PATCH' });
                          loadNotifications();
                        }}
                        className="mt-1.5 text-[11px] font-medium text-emerald-700 hover:underline"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <main className="flex-1 px-4 md:px-8 py-6 max-w-6xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex justify-around py-1.5 z-30">
        {NAV_ITEMS.slice(0, 6).map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label.split(' ')[0]}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
