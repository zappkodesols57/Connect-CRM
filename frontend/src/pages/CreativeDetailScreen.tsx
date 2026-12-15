import React, { useState } from 'react';
import { ArrowLeft, Play, Upload, Check, X } from 'lucide-react';

export const CreativeDetailScreen: React.FC<{
  onBack?: () => void;
}> = ({ onBack }) => {
  const [status, setStatus] = useState<'In progress' | 'Client review' | 'Changes requested' | 'Approved'>('Client review');
  const [activeTab, setActiveTab] = useState<'brief' | 'specs' | 'pins' | 'activity'>('brief');
  const [showChangeBox, setShowChangeBox] = useState(false);
  const [changeText, setChangeText] = useState('');
  const [version, setVersion] = useState('v2');

  const steps = ['Draft', 'In progress', 'TL review', 'Admin review', 'Client review', 'Approved', 'Posted'];

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#0F172A] p-6 space-y-5">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-xs text-[#667085]">
        <button onClick={onBack} className="inline-flex items-center gap-1 text-[#4338CA] hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" /> Calendar
        </button>
        <span>/</span><span>Brew Haven Café</span><span>/</span><span>15 Dec 2026</span>
      </nav>

      {/* Header + Action Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FDF2F8] text-[#9F1239]">IG Reel</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#ECFDFF] text-[#0E7490]">{status}</span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F2F4F7] text-[#344054]">{version}</span>
          </div>
          <h1 className="text-2xl font-bold">Winter Latte Launch Reel</h1>
          <p className="text-xs text-[#475467]">Assigned to Aman Verma · Reviewer: Manish Jain</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowChangeBox(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FDA29B] text-[#B42318] bg-white text-sm font-medium hover:bg-[#FEF3F2]"
          >
            <X className="w-4 h-4" /> Request changes
          </button>
          <button
            onClick={() => { setStatus('Approved'); setShowChangeBox(false); }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#067647] text-white text-sm font-medium hover:bg-[#055e39]"
          >
            <Check className="w-4 h-4" /> Approve
          </button>
        </div>
      </div>

      {/* Stepper */}
      <ol className="flex flex-wrap gap-2 bg-white rounded-xl border border-[#E4E7EC] p-3 text-xs">
        {steps.map((s) => (
          <li
            key={s}
            className={`px-3 py-1 rounded-full font-medium ${
              s === status ? 'bg-[#4F46E5] text-white' : 'bg-[#F2F4F7] text-[#475467]'
            }`}
          >
            {s}
          </li>
        ))}
      </ol>

      {/* Change Request Box */}
      {showChangeBox && (
        <div className="bg-[#FEF3F2] border border-[#FDA29B] rounded-xl p-4 space-y-3">
          <label className="block text-xs font-semibold text-[#B42318]">
            What needs to change? (sent to the editor as a change request)
            <textarea
              rows={2}
              value={changeText}
              onChange={(e) => setChangeText(e.target.value)}
              placeholder='e.g. Make the "14 days to go" text bigger in the first 2 seconds'
              className="mt-1.5 w-full rounded-lg border border-[#FDA29B] bg-white p-2.5 text-sm text-[#0F172A] font-normal"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowChangeBox(false)} className="px-3 py-1.5 rounded-lg border border-[#D0D5DD] bg-white text-xs font-medium">
              Cancel
            </button>
            <button
              onClick={() => { setStatus('Changes requested'); setShowChangeBox(false); }}
              className="px-3 py-1.5 rounded-lg bg-[#B42318] text-white text-xs font-medium"
            >
              Send back to editor
            </button>
          </div>
        </div>
      )}

      {/* Body: Media Preview + Tabs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="space-y-3">
          <div className="rounded-2xl bg-gradient-to-br from-[#1E1B4B] to-[#312E81] text-white p-5 min-h-[300px] flex flex-col justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#FDE7C9]/75">Brew Haven Café</span>
            <div>
              <div className="text-lg font-bold">Winter Latte Launch</div>
              <div className="mt-3 flex items-center gap-3 text-xs">
                <button className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center" aria-label="Play preview">
                  <Play className="w-4 h-4 fill-current" />
                </button>
                <div className="flex-1 h-1.5 bg-white/20 rounded-full overflow-hidden">
                  <div className="w-1/3 h-full bg-[#F79009]" />
                </div>
                <span>0:08 / 0:24</span>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            {['v1', 'v2'].map((v) => (
              <button
                key={v}
                onClick={() => setVersion(v)}
                className={`px-3 py-1 rounded-lg text-xs font-medium border ${
                  version === v ? 'bg-[#EEF2FF] border-[#A4BCFD] text-[#4338CA]' : 'bg-white border-[#D0D5DD]'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-center gap-2 w-full py-2 rounded-lg border border-dashed border-[#D0D5DD] bg-white text-xs font-medium cursor-pointer hover:bg-gray-50">
            <Upload className="w-3.5 h-3.5" /> Upload new version
            <input type="file" className="sr-only" accept="image/*,video/*,.pdf" />
          </label>
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl border border-[#E4E7EC] p-5 space-y-4">
          <div className="flex gap-4 border-b border-[#E4E7EC] text-sm">
            {[
              ['brief', 'Brief & caption'],
              ['specs', 'Specs'],
              ['pins', 'Pinned comments'],
              ['activity', 'Activity'],
            ].map(([key, label]) => (
              <button
                key={key}
                onClick={() => setActiveTab(key as typeof activeTab)}
                className={`pb-2.5 font-medium border-b-2 -mb-px ${
                  activeTab === key ? 'border-[#4F46E5] text-[#4338CA]' : 'border-transparent text-[#667085]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {activeTab === 'brief' && (
            <div className="space-y-3 text-sm text-[#344054]">
              <p><strong>Caption:</strong> Cozy up with our new Hazelnut Winter Latte. Available at both Mumbai outlets starting this Friday!</p>
              <p className="text-xs text-[#667085]">#BrewHaven #WinterLatte #MumbaiCoffee</p>
            </div>
          )}
          {activeTab === 'specs' && (
            <div className="text-sm text-[#344054] space-y-1">
              <p>Aspect Ratio: 9:16 (1080×1920)</p>
              <p>Duration: 24s · Audio: Trending warm acoustic</p>
            </div>
          )}
          {activeTab === 'pins' && <p className="text-sm text-[#667085]">No pinned frame comments yet.</p>}
          {activeTab === 'activity' && (
            <ul className="text-xs text-[#475467] space-y-2">
              <li>• Aman Verma uploaded <strong>v2</strong></li>
              <li>• Manish Jain moved to <strong>Client review</strong></li>
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
