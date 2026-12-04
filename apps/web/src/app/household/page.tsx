'use client';

import { useEffect, useState } from 'react';
import { BellRing, Plus, UserPlus, Users } from 'lucide-react';
import { AuthGate } from '@/components/AuthGate';
import { apiFetch, getActiveHouseholdId, getToken, setActiveHouseholdId } from '@/lib/api';

export default function HouseholdPage() {
  const [authed, setAuthed] = useState(true);
  const [households, setHouseholds] = useState<any[]>([]);
  const [newHhName, setNewHhName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [schedulerMode, setSchedulerMode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    if (!getToken()) {
      setAuthed(false);
      return;
    }
    setAuthed(true);
    const list = await apiFetch<any[]>('/households');
    setHouseholds(list);
    const activeId = getActiveHouseholdId() || list[0]?.id;
    if (activeId) {
      const notes = await apiFetch<any>(`/notifications?householdId=${activeId}`);
      setSchedulerMode(notes.schedulerMode || 'in-process');
    }
  }

  useEffect(() => {
    load().catch((e) => setMsg(e.message));
  }, []);

  const activeId = getActiveHouseholdId() || households[0]?.id;
  const activeHh = households.find((h) => h.id === activeId);

  async function createHousehold(e: React.FormEvent) {
    e.preventDefault();
    const created = await apiFetch<any>('/households', {
      method: 'POST',
      body: JSON.stringify({ name: newHhName }),
    });
    setActiveHouseholdId(created.id);
    setNewHhName('');
    setMsg(`Created & switched to "${created.name}"`);
    load();
  }

  async function inviteMember(e: React.FormEvent) {
    e.preventDefault();
    if (!activeHh) return;
    try {
      await apiFetch(`/households/${activeHh.id}/invite`, {
        method: 'POST',
        body: JSON.stringify({ email: inviteEmail }),
      });
      setMsg(`Added ${inviteEmail} to ${activeHh.name}!`);
      setInviteEmail('');
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  if (!authed) return <AuthGate onSuccess={load} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Shared Household &amp; Jobs</h1>
        <p className="text-sm text-slate-500">
          Invite family members, hostel mess coordinators, or café staff to sync lists and inventory.
        </p>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
          {msg}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              {activeHh?.name || 'Household Members'}
            </h2>
            <span className="text-xs px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
              {activeHh?.members?.length || 0} members
            </span>
          </div>

          <ul className="divide-y divide-slate-100">
            {(activeHh?.members || []).map((m: any) => (
              <li key={m.id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium text-slate-900">{m.user?.name || m.user?.email}</div>
                  <div className="text-xs text-slate-400">{m.user?.email}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                    m.role === 'OWNER'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {m.role}
                </span>
              </li>
            ))}
          </ul>

          <form onSubmit={inviteMember} className="pt-3 border-t border-slate-100 flex gap-2">
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="Invite registered user by email..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <UserPlus className="w-4 h-4" /> Invite
            </button>
          </form>
        </section>

        <section className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h2 className="font-semibold text-slate-900">Create Another Household / Kitchen</h2>
            <form onSubmit={createHousehold} className="flex gap-2">
              <input
                required
                minLength={2}
                value={newHhName}
                onChange={(e) => setNewHhName(e.target.value)}
                placeholder="e.g. Hostel Mess Kitchen"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> Create
              </button>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900 flex items-center gap-2">
                <BellRing className="w-4 h-4 text-emerald-600" /> Background Digest Worker
              </h2>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                Mode: {schedulerMode || 'in-process'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Computes daily 7:00 AM expiry warnings, low-stock alerts, and consumption velocity
              forecasts (uses BullMQ + Redis when configured, or in-process fallback locally).
            </p>
            <button
              onClick={async () => {
                if (!activeHh) return;
                const res = await apiFetch<any>('/notifications/run-digest', {
                  method: 'POST',
                  body: JSON.stringify({ householdId: activeHh.id }),
                });
                setMsg(`Digest created: ${res.notification?.title}`);
              }}
              className="px-4 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold"
            >
              Trigger Digest Now
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
