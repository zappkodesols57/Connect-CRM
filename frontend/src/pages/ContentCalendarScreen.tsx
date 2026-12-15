import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';

interface CalendarCreative {
  id: number;
  day: number;
  title: string;
  platform: 'ig' | 'fb' | 'yt' | 'gb' | 'wb';
  format: string;
  status: string;
  assignee: string;
  due: string;
}

const SAMPLE_CREATIVES: CalendarCreative[] = [
  { id: 1, day: 3, title: 'Winter Latte Launch', platform: 'ig', format: 'Reel', status: 'Client review', assignee: 'Aman Verma', due: '03 Dec' },
  { id: 2, day: 6, title: 'Holiday Combo Offer', platform: 'ig', format: 'Carousel', status: 'Approved', assignee: 'Neha Kapoor', due: '06 Dec' },
  { id: 3, day: 10, title: 'Behind the Scenes Brew', platform: 'yt', format: 'Short', status: 'In progress', assignee: 'Aman Verma', due: '10 Dec' },
  { id: 4, day: 14, title: 'Weekend Brunch Special', platform: 'fb', format: 'Post', status: 'TL review', assignee: 'Kabir Rao', due: '14 Dec' },
  { id: 5, day: 18, title: 'Google Offer: 15% Off', platform: 'gb', format: 'Post', status: 'Draft', assignee: 'Neha Kapoor', due: '18 Dec' },
];

const PLATFORM_META: Record<string, { label: string; tag: string; color: string }> = {
  ig: { label: 'Instagram', tag: 'IG', color: 'bg-[#C1215B]' },
  fb: { label: 'Facebook', tag: 'FB', color: 'bg-[#1659C7]' },
  yt: { label: 'YouTube', tag: 'YT', color: 'bg-[#B42318]' },
  gb: { label: 'Google Business', tag: 'GB', color: 'bg-[#1E7E34]' },
  wb: { label: 'Website', tag: 'WB', color: 'bg-[#475467]' },
};

export const ContentCalendarScreen: React.FC<{
  onOpenCreative?: (id: number) => void;
}> = ({ onOpenCreative }) => {
  const [view, setView] = useState<'Month' | 'Week' | 'List'>('Month');
  const [activePlatforms, setActivePlatforms] = useState<string[]>(['ig', 'fb', 'yt', 'gb', 'wb']);
  const [statusFilter, setStatusFilter] = useState('All');
  const [selected, setSelected] = useState<CalendarCreative | null>(SAMPLE_CREATIVES[0]);

  const togglePlatform = (pf: string) => {
    setActivePlatforms((prev) => (prev.includes(pf) ? prev.filter((x) => x !== pf) : [...prev, pf]));
  };

  const filtered = SAMPLE_CREATIVES.filter(
    (c) => activePlatforms.includes(c.platform) && (statusFilter === 'All' || c.status === statusFilter)
  );

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#0F172A] p-6 space-y-5">
      {/* Page Head */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#4F46E5] text-white font-bold flex items-center justify-center">BH</span>
          <div>
            <div className="text-xs text-[#667085]">Food & Beverage · 36 deliverables/mo</div>
            <h1 className="text-xl font-bold">Brew Haven Café</h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 bg-white border border-[#D0D5DD] rounded-lg px-2 py-1">
            <button className="p-1 hover:bg-gray-100 rounded" aria-label="Previous month"><ChevronLeft className="w-4 h-4" /></button>
            <strong className="text-sm px-2">December 2026</strong>
            <button className="p-1 hover:bg-gray-100 rounded" aria-label="Next month"><ChevronRight className="w-4 h-4" /></button>
          </div>
          <div className="inline-flex rounded-lg border border-[#D0D5DD] bg-white p-0.5 text-xs font-medium">
            {(['Month', 'Week', 'List'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-md ${view === v ? 'bg-[#EEF2FF] text-[#4338CA]' : 'text-[#475467]'}`}
              >
                {v}
              </button>
            ))}
          </div>
          <button className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4F46E5] text-white text-sm font-medium hover:bg-[#4338CA]">
            <Plus className="w-4 h-4" /> New creative
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-[#667085] mr-1">Platform</span>
        {Object.entries(PLATFORM_META).map(([key, meta]) => {
          const active = activePlatforms.includes(key);
          return (
            <button
              key={key}
              onClick={() => togglePlatform(key)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                active ? 'bg-white border-[#A4BCFD] text-[#0F172A]' : 'bg-gray-100 border-transparent text-[#667085] opacity-60'
              }`}
            >
              <span className={`${meta.color} text-white text-[10px] font-bold px-1.5 py-0.2 rounded`}>{meta.tag}</span>
              {meta.label}
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#D0D5DD] bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="All">Status: All</option>
            <option value="In progress">In progress</option>
            <option value="TL review">TL review</option>
            <option value="Client review">Client review</option>
            <option value="Approved">Approved</option>
          </select>
        </div>
      </div>

      {/* Calendar + Preview Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <div className="lg:col-span-3 space-y-3">
          {view === 'List' ? (
            <div className="bg-white rounded-xl border border-[#E4E7EC] divide-y divide-[#EAECF0]">
              {filtered.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelected(c)}
                  className="w-full flex items-center justify-between p-3.5 text-left hover:bg-[#F9FAFB]"
                >
                  <div>
                    <div className="text-sm font-semibold">{c.title}</div>
                    <div className="text-xs text-[#667085]">{PLATFORM_META[c.platform].label} · {c.format} · {c.assignee}</div>
                  </div>
                  <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#4338CA]">{c.status}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-[#E4E7EC] overflow-hidden">
              <div className="grid grid-cols-7 border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-semibold text-[#667085] text-center py-2">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d}>{d}</span>)}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-[#EAECF0]">
                {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => {
                  const items = filtered.filter((c) => c.day === day);
                  return (
                    <div key={day} className="min-h-[92px] p-1.5 space-y-1">
                      <div className="text-[11px] font-medium text-[#667085]">{day}</div>
                      {items.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => setSelected(item)}
                          className={`w-full text-left px-1.5 py-1 rounded text-[11px] font-medium truncate ${
                            selected?.id === item.id ? 'bg-[#4F46E5] text-white' : 'bg-[#EEF2FF] text-[#1E1B4B]'
                          }`}
                        >
                          {PLATFORM_META[item.platform].tag} · {item.title}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Preview Panel */}
        <aside className="bg-white rounded-xl border border-[#E4E7EC] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">Selected creative</span>
            <span className="text-xs text-[#667085]">{selected?.due ?? '—'}</span>
          </div>
          <div className="rounded-xl bg-gradient-to-br from-[#1E1B4B] to-[#4338CA] text-white p-5 min-h-[140px] flex flex-col justify-end">
            <span className="text-[11px] uppercase tracking-wider text-[#FDE7C9]/80">Preview</span>
            <strong className="text-base mt-1">{selected?.title ?? 'Select a creative'}</strong>
          </div>
          {selected && (
            <>
              <div className="flex gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#ECFDFF] text-[#0E7490]">{selected.status}</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#F2F4F7] text-[#344054]">{selected.format}</span>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between"><span className="text-[#667085]">Assignee</span><b>{selected.assignee}</b></div>
                <div className="flex justify-between"><span className="text-[#667085]">Due</span><b>{selected.due}</b></div>
              </div>
              <button
                onClick={() => onOpenCreative?.(selected.id)}
                className="w-full py-2 rounded-lg bg-[#4F46E5] text-white text-xs font-medium hover:bg-[#4338CA]"
              >
                Open creative detail →
              </button>
            </>
          )}
        </aside>
      </div>
    </div>
  );
};
