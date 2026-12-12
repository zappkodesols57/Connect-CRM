import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { X, TrendingUp, Plus, User, Edit3, Save, Loader2, Target, Users } from 'lucide-react';
import { Client, SocialAccount, SocialMonthlyMetric, SocialPlatform, TeamMember } from '../types';
import { socialApi, SocialMetricInput } from '../api/socialApi';

interface SocialGrowthModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: Client[];
  /** Only admins may add accounts or change numbers. */
  canEdit?: boolean;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// Per-platform labels: YouTube has subscribers and no "following" count
const PLATFORMS: Record<
  SocialPlatform,
  { label: string; badge: string; short: string; followersLabel: string; hasFollowing: boolean; viewsLabel: string }
> = {
  FACEBOOK: { label: 'Facebook', badge: 'bg-blue-600', short: 'FB', followersLabel: 'Followers', hasFollowing: true, viewsLabel: 'Impressions' },
  INSTAGRAM: { label: 'Instagram', badge: 'bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600', short: 'IG', followersLabel: 'Followers', hasFollowing: true, viewsLabel: 'Impressions' },
  LINKEDIN: { label: 'LinkedIn', badge: 'bg-sky-700', short: 'in', followersLabel: 'Followers', hasFollowing: true, viewsLabel: 'Impressions' },
  PINTEREST: { label: 'Pinterest', badge: 'bg-red-600', short: 'P', followersLabel: 'Followers', hasFollowing: true, viewsLabel: 'Monthly Views' },
  YOUTUBE: { label: 'YouTube', badge: 'bg-red-500', short: 'YT', followersLabel: 'Subscribers', hasFollowing: false, viewsLabel: 'Views' },
};

/** Current month/year in IST (Asia/Kolkata), whatever the browser timezone is. */
const currentIstMonthYear = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'numeric' })
    .formatToParts(new Date());
  return {
    month: Number(parts.find((p) => p.type === 'month')?.value) || 1,
    year: Number(parts.find((p) => p.type === 'year')?.value) || 2026,
  };
};

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? 'N/A' : n.toLocaleString('en-IN'));

const PlatformBadge: React.FC<{ platform: SocialPlatform }> = ({ platform }) => (
  <div className={`w-9 h-9 rounded-xl ${PLATFORMS[platform].badge} flex items-center justify-center text-white text-xs font-black shadow-sm`}>
    {PLATFORMS[platform].short}
  </div>
);

const ProgressRow: React.FC<{ label: string; actual: number; target: number; pct: number | null }> = ({ label, actual, target, pct }) => {
  const width = Math.min(pct ?? 0, 100);
  const color = pct === null ? 'bg-slate-300' : pct >= 100 ? 'bg-emerald-500' : pct >= 70 ? 'bg-amber-500' : 'bg-rose-500';
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] mb-1">
        <span className="font-semibold text-slate-600">{label}</span>
        <span className="text-slate-500">
          <strong className="text-slate-900">{fmt(actual)}</strong> / {target ? fmt(target) : 'no target'}
          {pct !== null && <span className="ml-1.5 font-bold text-slate-700">({pct}%)</span>}
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
};

type MetricForm = Record<keyof SocialMetricInput, string>;

const emptyForm = (m?: SocialMonthlyMetric): MetricForm => ({
  target_followers: m ? String(m.target_followers) : '',
  target_reach: m ? String(m.target_reach) : '',
  starting_followers: m ? String(m.starting_followers) : '',
  followers: m ? String(m.followers) : '',
  following: m?.following !== null && m?.following !== undefined ? String(m.following) : '',
  actual_reach: m ? String(m.actual_reach) : '',
  views: m?.views !== null && m?.views !== undefined ? String(m.views) : '',
});

const toInt = (v: string) => {
  const n = parseInt((v ?? '').trim(), 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const toIntOrNull = (v: string) => ((v ?? '').trim() === '' ? null : toInt(v));

export const SocialGrowthModal: React.FC<SocialGrowthModalProps> = ({ isOpen, onClose, clients, canEdit = false }) => {
  const now = currentIstMonthYear();
  const [clientId, setClientId] = useState<number>(clients[0]?.id ?? 0);
  const [month, setMonth] = useState(now.month);
  const [year, setYear] = useState(now.year);

  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [metrics, setMetrics] = useState<SocialMonthlyMetric[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Add-account form
  const [isAdding, setIsAdding] = useState(false);
  const [newPlatform, setNewPlatform] = useState<SocialPlatform>('INSTAGRAM');
  const [newHandle, setNewHandle] = useState('');
  const [newProfileUrl, setNewProfileUrl] = useState('');
  const [newAssignee, setNewAssignee] = useState<string>('');

  // Edit numbers for one account
  const [editingAccountId, setEditingAccountId] = useState<number | null>(null);
  const [form, setForm] = useState<MetricForm>(emptyForm());
  const [saving, setSaving] = useState(false);

  // Keep a valid client selected when the client list loads/changes
  useEffect(() => {
    if (!clients.some((c) => c.id === clientId) && clients[0]) setClientId(clients[0].id);
  }, [clients, clientId]);

  const load = useCallback(async () => {
    if (!clientId) return;
    setLoading(true);
    setError('');
    try {
      const [acc, met] = await Promise.all([
        socialApi.getAccounts(clientId),
        socialApi.getMetrics(clientId, month, year),
      ]);
      setAccounts(acc.results);
      setMetrics(met.results);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load social data');
    } finally {
      setLoading(false);
    }
  }, [clientId, month, year]);

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen, load]);

  useEffect(() => {
    if (isOpen && team.length === 0) {
      socialApi.getTeamMembers().then((r) => setTeam(r.results)).catch(() => setTeam([]));
    }
  }, [isOpen, team.length]);

  const metricByAccount = useMemo(() => new Map(metrics.map((m) => [m.account, m])), [metrics]);

  const totals = useMemo(
    () =>
      metrics.reduce(
        (t, m) => ({
          followers: t.followers + m.followers,
          targetFollowers: t.targetFollowers + m.target_followers,
          reach: t.reach + m.actual_reach,
          targetReach: t.targetReach + m.target_reach,
        }),
        { followers: 0, targetFollowers: 0, reach: 0, targetReach: 0 }
      ),
    [metrics]
  );

  if (!isOpen) return null;

  const resetAddForm = () => {
    setIsAdding(false);
    setNewPlatform('INSTAGRAM');
    setNewHandle('');
    setNewProfileUrl('');
    setNewAssignee('');
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const created = await socialApi.createAccount({
        client: clientId,
        platform: newPlatform,
        handle: (newHandle ?? '').trim(),
        profile_url: (newProfileUrl ?? '').trim(),
        assigned_to: newAssignee ? Number(newAssignee) : null,
      });
      setAccounts((prev) => [...prev, created]);
      resetAddForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add account');
    }
  };

  const handleReassign = async (account: SocialAccount, value: string) => {
    setError('');
    try {
      const updated = await socialApi.updateAccount(account.id, { assigned_to: value ? Number(value) : null });
      setAccounts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      // Metric cards show the assignee too: reload them
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change team member');
    }
  };

  const startEdit = (account: SocialAccount) => {
    setEditingAccountId(account.id);
    setForm(emptyForm(metricByAccount.get(account.id)));
  };

  const handleSaveMetric = async (account: SocialAccount) => {
    setSaving(true);
    setError('');
    const existing = metricByAccount.get(account.id);
    const payload: SocialMetricInput = {
      target_followers: toInt(form.target_followers),
      target_reach: toInt(form.target_reach),
      followers: toInt(form.followers),
      following: PLATFORMS[account.platform].hasFollowing ? toIntOrNull(form.following) : null,
      actual_reach: toInt(form.actual_reach),
      views: toIntOrNull(form.views),
    };
    // Blank "start" on a new month: backend fills it from last month's followers
    if ((form.starting_followers ?? '').trim() !== '') payload.starting_followers = toInt(form.starting_followers);
    try {
      const saved = existing
        ? await socialApi.updateMetric(existing.id, payload)
        : await socialApi.createMetric({ ...payload, account: account.id, month, year });
      setMetrics((prev) => [...prev.filter((m) => m.id !== saved.id), saved]);
      setEditingAccountId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save numbers');
    } finally {
      setSaving(false);
    }
  };

  const numberInput = (key: keyof MetricForm, label: string, placeholder = '0') => (
    <label className="block">
      <span className="text-[10px] font-bold uppercase text-slate-500">{label}</span>
      <input
        type="number"
        min={0}
        value={form[key]}
        placeholder={placeholder}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="w-full mt-0.5 border border-slate-300 rounded-lg p-1.5 text-xs bg-white"
      />
    </label>
  );

  const monthLabel = `${MONTHS[month - 1]} ${year}`;

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-5xl w-full shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-pink-600 via-rose-600 to-purple-700 text-white">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 bg-white/20 rounded-2xl">
              <TrendingUp className="w-6 h-6 text-white" />
            </div>
            <div>
              <h3 className="text-base font-black tracking-tight">Social Media Performance Tracker</h3>
              <p className="text-xs text-rose-100">Client targets vs actual reach, followers & following, per platform</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-white/20 text-white transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-end gap-3 text-xs">
          <label className="flex-1 min-w-[180px]">
            <span className="font-semibold text-slate-600 block mb-1">Client</span>
            <select
              value={clientId}
              onChange={(e) => setClientId(Number(e.target.value))}
              className="w-full border border-slate-300 rounded-xl p-2 bg-white"
            >
              {clients.length === 0 && <option value={0}>No clients yet</option>}
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="font-semibold text-slate-600 block mb-1">Month</span>
            <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="border border-slate-300 rounded-xl p-2 bg-white">
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="font-semibold text-slate-600 block mb-1">Year</span>
            <input
              type="number"
              value={year}
              min={2020}
              max={2100}
              onChange={(e) => setYear(parseInt(e.target.value) || now.year)}
              className="w-24 border border-slate-300 rounded-xl p-2 bg-white"
            />
          </label>
          {canEdit && clientId > 0 && (
            <button
              onClick={() => (isAdding ? resetAddForm() : setIsAdding(true))}
              className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold flex items-center space-x-1.5 transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAdding ? 'Close Form' : 'Add Social Account'}</span>
            </button>
          )}
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {error && <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">{error}</div>}

          {/* Add account form */}
          {isAdding && canEdit && (
            <form onSubmit={handleAddAccount} className="p-4 bg-purple-50/70 border border-purple-200 rounded-2xl text-xs grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <label>
                <span className="font-semibold text-slate-700 block mb-1">Platform</span>
                <select value={newPlatform} onChange={(e) => setNewPlatform(e.target.value as SocialPlatform)} className="w-full border border-slate-300 rounded-xl p-2 bg-white">
                  {(Object.keys(PLATFORMS) as SocialPlatform[]).map((p) => (
                    <option key={p} value={p}>
                      {PLATFORMS[p].label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="font-semibold text-slate-700 block mb-1">Handle / Page Name</span>
                <input required value={newHandle} onChange={(e) => setNewHandle(e.target.value)} placeholder="@clientbrand" className="w-full border border-slate-300 rounded-xl p-2 bg-white" />
              </label>
              <label>
                <span className="font-semibold text-slate-700 block mb-1">Assigned Team Member</span>
                <select value={newAssignee} onChange={(e) => setNewAssignee(e.target.value)} className="w-full border border-slate-300 rounded-xl p-2 bg-white">
                  <option value="">Not assigned</option>
                  {team.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.designation ? ` (${m.designation})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="font-semibold text-slate-700 block mb-1">Profile URL (optional)</span>
                <input type="url" value={newProfileUrl} onChange={(e) => setNewProfileUrl(e.target.value)} placeholder="https://..." className="w-full border border-slate-300 rounded-xl p-2 bg-white" />
              </label>
              <div className="sm:col-span-4 flex justify-end">
                <button type="submit" className="px-4 py-2 bg-purple-600 text-white rounded-xl font-bold hover:bg-purple-700 transition">
                  Save Account
                </button>
              </div>
            </form>
          )}

          {/* Month summary */}
          {accounts.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-2xl bg-slate-900 text-white">
                <span className="text-[10px] uppercase font-bold text-slate-400 flex items-center space-x-1"><Users className="w-3 h-3" /><span>Total Followers · {monthLabel}</span></span>
                <span className="text-xl font-black">{fmt(totals.followers)}</span>
                <span className="text-xs text-slate-400 block">Target {fmt(totals.targetFollowers)}</span>
              </div>
              <div className="p-4 rounded-2xl bg-purple-50 border border-purple-100">
                <span className="text-[10px] uppercase font-bold text-purple-500 flex items-center space-x-1"><Target className="w-3 h-3" /><span>Total Reach</span></span>
                <span className="text-xl font-black text-purple-900">{fmt(totals.reach)}</span>
                <span className="text-xs text-purple-500 block">Target {fmt(totals.targetReach)}</span>
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100">
                <span className="text-[10px] uppercase font-bold text-emerald-600">Platforms with numbers</span>
                <span className="text-xl font-black text-emerald-900 block">
                  {metrics.length} / {accounts.length}
                </span>
                <span className="text-xs text-emerald-600">for {monthLabel}</span>
              </div>
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center py-10 text-slate-400 text-xs">
              <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading...
            </div>
          )}

          {!loading && clientId > 0 && accounts.length === 0 && (
            <div className="text-center py-10 text-xs text-slate-500">
              No social accounts for this client yet.{canEdit ? ' Click "Add Social Account" to start tracking.' : ''}
            </div>
          )}

          {/* Platform cards */}
          {!loading && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {accounts.map((acc) => {
                const cfg = PLATFORMS[acc.platform];
                const m = metricByAccount.get(acc.id);
                const isEditing = editingAccountId === acc.id;
                return (
                  <div key={acc.id} className="p-5 rounded-2xl border border-slate-200 bg-white hover:shadow-md transition space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2.5">
                        <PlatformBadge platform={acc.platform} />
                        <div>
                          <h4 className="font-bold text-slate-900 text-sm leading-tight">{cfg.label}</h4>
                          {acc.profile_url ? (
                            <a href={acc.profile_url} target="_blank" rel="noopener noreferrer" className="text-xs text-purple-600 font-semibold hover:underline">
                              {acc.handle}
                            </a>
                          ) : (
                            <span className="text-xs text-purple-600 font-semibold">{acc.handle}</span>
                          )}
                        </div>
                      </div>
                      {canEdit && !isEditing && (
                        <button onClick={() => startEdit(acc)} className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center space-x-1">
                          <Edit3 className="w-3 h-3" />
                          <span>{m ? 'Edit Numbers' : 'Enter Numbers'}</span>
                        </button>
                      )}
                    </div>

                    {/* Assigned team member */}
                    <div className="flex items-center space-x-1.5 text-xs text-slate-500">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>Assigned to:</span>
                      {canEdit ? (
                        <select
                          value={acc.assigned_to ?? ''}
                          onChange={(e) => handleReassign(acc, e.target.value)}
                          className="border border-slate-200 rounded-md px-1.5 py-0.5 bg-white text-slate-800 font-semibold"
                        >
                          <option value="">Not assigned</option>
                          {team.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <strong className="text-slate-800">{acc.assigned_to_name || 'Not assigned'}</strong>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="p-3 bg-slate-50 rounded-xl space-y-3">
                        <div>
                          <span className="text-[10px] font-black uppercase text-purple-600">Client Targets · {monthLabel}</span>
                          <div className="grid grid-cols-2 gap-2 mt-1">
                            {numberInput('target_followers', `Target ${cfg.followersLabel}`)}
                            {numberInput('target_reach', 'Target Reach')}
                          </div>
                        </div>
                        <div>
                          <span className="text-[10px] font-black uppercase text-emerald-600">Actual Numbers</span>
                          <div className="grid grid-cols-2 gap-2 mt-1">
                            {numberInput('starting_followers', `${cfg.followersLabel} at Month Start`, m ? '0' : 'Auto from last month')}
                            {numberInput('followers', `Current ${cfg.followersLabel}`)}
                            {cfg.hasFollowing && numberInput('following', 'Following', 'Optional')}
                            {numberInput('actual_reach', 'Actual Reach')}
                            {numberInput('views', cfg.viewsLabel, 'Optional')}
                          </div>
                        </div>
                        <div className="flex justify-end space-x-2">
                          <button onClick={() => setEditingAccountId(null)} className="px-3 py-1.5 text-xs text-slate-600 font-medium">
                            Cancel
                          </button>
                          <button
                            onClick={() => handleSaveMetric(acc)}
                            disabled={saving}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center space-x-1"
                          >
                            {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : m ? (
                      <>
                        <div className="space-y-2.5">
                          <ProgressRow label={cfg.followersLabel} actual={m.followers} target={m.target_followers} pct={m.follower_target_pct} />
                          <ProgressRow label="Reach" actual={m.actual_reach} target={m.target_reach} pct={m.reach_target_pct} />
                        </div>
                        <div className="grid grid-cols-3 gap-2 p-2.5 bg-slate-50 rounded-xl text-center">
                          <div>
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">Net Gain</span>
                            <span className={`text-xs font-black ${m.net_gain >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                              {m.net_gain >= 0 ? '+' : ''}
                              {fmt(m.net_gain)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">Following</span>
                            <span className="text-xs font-bold text-slate-700">{cfg.hasFollowing ? fmt(m.following) : 'N/A'}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-400 font-semibold block uppercase">{cfg.viewsLabel}</span>
                            <span className="text-xs font-bold text-slate-700">{fmt(m.views)}</span>
                          </div>
                        </div>
                        {m.updated_at_display && (
                          <p className="text-[10px] text-slate-400 text-right">Last updated: {m.updated_at_display} IST</p>
                        )}
                      </>
                    ) : (
                      <div className="p-4 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-400">
                        No numbers entered for {monthLabel}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
