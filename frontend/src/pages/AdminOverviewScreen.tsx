import React, { useState } from 'react';
import { CheckCircle2, Plus, Calendar as CalendarIcon, Users, Layers, Clock } from 'lucide-react';

interface QueueItem {
  id: number;
  title: string;
  client: string;
  platform: 'IG' | 'FB' | 'YT' | 'GB' | 'WB';
  format: string;
  assignee: string;
  due: string;
  selected: boolean;
}

const INITIAL_QUEUE: QueueItem[] = [
  { id: 1, title: 'Winter Latte Launch Reel', client: 'Brew Haven Café', platform: 'IG', format: 'Reel', assignee: 'Aman Verma', due: '15 Dec', selected: false },
  { id: 2, title: 'Holiday Combo Offer Carousel', client: 'Brew Haven Café', platform: 'IG', format: 'Carousel', assignee: 'Neha Kapoor', due: '16 Dec', selected: false },
  { id: 3, title: 'Year-End Dental Checkup', client: 'SmileCare Clinic', platform: 'FB', format: 'Post', assignee: 'Kabir Rao', due: '17 Dec', selected: false },
];

const PIPELINE_SEGMENTS = [
  { label: 'Draft', count: 12, color: 'bg-slate-400' },
  { label: 'In progress', count: 18, color: 'bg-blue-600' },
  { label: 'TL review', count: 7, color: 'bg-amber-600' },
  { label: 'Changes requested', count: 4, color: 'bg-red-600' },
  { label: 'Admin review', count: 5, color: 'bg-orange-600' },
  { label: 'Client review', count: 9, color: 'bg-cyan-700' },
  { label: 'Approved', count: 24, color: 'bg-emerald-700' },
  { label: 'Posted', count: 31, color: 'bg-violet-700' },
];

export const AdminOverviewScreen: React.FC<{
  onNavigate?: (page: string) => void;
}> = ({ onNavigate }) => {
  const [queue, setQueue] = useState<QueueItem[]>(INITIAL_QUEUE);
  const totalPipeline = PIPELINE_SEGMENTS.reduce((s, seg) => s + seg.count, 0);

  const toggleSelect = (id: number) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item)));
  };

  const handleBulkApprove = () => {
    setQueue((prev) => prev.filter((item) => !item.selected));
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#0F172A] p-6 space-y-6">
      {/* Page Head */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#667085]">Agency Overview · December 2026</p>
          <h1 className="text-2xl font-bold tracking-tight mt-1">This month’s overview</h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate?.('onboarding')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white text-sm font-medium hover:bg-gray-50"
          >
            <Plus className="w-4 h-4" /> Onboard client
          </button>
          <button
            onClick={() => onNavigate?.('calendar')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4F46E5] text-white text-sm font-medium hover:bg-[#4338CA]"
          >
            <CalendarIcon className="w-4 h-4" /> All calendars
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Key numbers">
        {[
          { label: 'Active clients', value: '14', sub: '+2 this month', icon: Users },
          { label: 'Total creatives', value: String(totalPipeline), sub: 'Across 5 platforms', icon: Layers },
          { label: 'Awaiting approval', value: String(queue.length), sub: 'Needs your review', icon: Clock },
          { label: 'Approved & posted', value: '55', sub: '50% of monthly quota', icon: CheckCircle2 },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-xl border border-[#E4E7EC] p-4 shadow-xs">
            <div className="flex items-center justify-between text-[#667085] text-xs font-medium">
              <span>{kpi.label}</span>
              <kpi.icon className="w-4 h-4 text-[#4F46E5]" />
            </div>
            <div className="text-2xl font-bold mt-2">{kpi.value}</div>
            <div className="text-xs text-[#667085] mt-1">{kpi.sub}</div>
          </div>
        ))}
      </section>

      {/* Pipeline this month */}
      <section className="bg-white rounded-xl border border-[#E4E7EC] p-5 shadow-xs space-y-4">
        <h2 className="text-base font-semibold">Pipeline this month</h2>
        <div className="h-4 w-full rounded-full overflow-hidden flex bg-gray-100">
          {PIPELINE_SEGMENTS.map((seg) => (
            <div
              key={seg.label}
              className={`${seg.color} h-full transition-all`}
              style={{ width: `${(seg.count / totalPipeline) * 100}%` }}
              title={`${seg.label}: ${seg.count}`}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-[#475467]">
          {PIPELINE_SEGMENTS.map((seg) => (
            <span key={seg.label} className="inline-flex items-center gap-1.5">
              <i className={`w-2.5 h-2.5 rounded-full ${seg.color}`} />
              {seg.label} <strong className="text-[#0F172A]">({seg.count})</strong>
            </span>
          ))}
        </div>
      </section>

      {/* Main Grid: Approval Queue + Client Progress & Team Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 bg-white rounded-xl border border-[#E4E7EC] p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">
              Approval queue · <span className="text-[#4F46E5]">{queue.length}</span> waiting
            </h2>
            <button
              onClick={handleBulkApprove}
              disabled={!queue.some((q) => q.selected)}
              className="px-3 py-1.5 rounded-lg border border-[#D0D5DD] text-xs font-medium hover:bg-gray-50 disabled:opacity-40"
            >
              Approve selected
            </button>
          </div>
          <div className="space-y-2.5">
            {queue.length === 0 ? (
              <p className="text-sm text-[#667085] py-6 text-center">All caught up! No creatives waiting.</p>
            ) : (
              queue.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg border border-[#EAECF0] hover:bg-[#F9FAFB]"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={() => toggleSelect(item.id)}
                      className="rounded border-gray-300 text-[#4F46E5]"
                    />
                    <div>
                      <button
                        onClick={() => onNavigate?.('creative')}
                        className="text-sm font-semibold text-[#0F172A] hover:text-[#4F46E5] text-left"
                      >
                        {item.title}
                      </button>
                      <div className="text-xs text-[#667085]">
                        {item.client} · {item.platform} {item.format} · {item.assignee}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#667085]">Due {item.due}</span>
                </div>
              ))
            )}
          </div>
        </section>

        <div className="space-y-5">
          <section className="bg-white rounded-xl border border-[#E4E7EC] p-5 shadow-xs space-y-3">
            <h2 className="text-base font-semibold">Client progress</h2>
            {[
              { name: 'Brew Haven Café', done: 18, total: 36 },
              { name: 'SmileCare Clinic', done: 14, total: 20 },
              { name: 'UrbanFit Studio', done: 22, total: 24 },
            ].map((c) => (
              <div key={c.name} className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span>{c.name}</span>
                  <span className="text-[#667085]">{c.done}/{c.total}</span>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-[#4F46E5] rounded-full" style={{ width: `${(c.done / c.total) * 100}%` }} />
                </div>
              </div>
            ))}
          </section>

          <section className="bg-white rounded-xl border border-[#E4E7EC] p-5 shadow-xs space-y-3">
            <h2 className="text-base font-semibold">Team workload</h2>
            {[
              { name: 'Aman Verma', role: 'Video Editor', active: 6 },
              { name: 'Neha Kapoor', role: 'Graphic Designer', active: 5 },
              { name: 'Kabir Rao', role: 'Content Writer', active: 4 },
            ].map((m) => (
              <div key={m.name} className="flex items-center justify-between text-sm">
                <div>
                  <div className="font-medium">{m.name}</div>
                  <div className="text-xs text-[#667085]">{m.role}</div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#EEF2FF] text-[#4338CA]">
                  {m.active} active
                </span>
              </div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
};
