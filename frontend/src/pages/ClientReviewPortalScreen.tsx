import React, { useState } from 'react';
import { Paperclip, CheckCircle2 } from 'lucide-react';

interface ReviewItem {
  id: number;
  title: string;
  platform: string;
  date: string;
  caption: string;
  status: 'pending' | 'approved' | 'changes';
  suggestions: string[];
}

const INITIAL_ITEMS: ReviewItem[] = [
  {
    id: 1,
    title: 'Winter Latte Launch Reel',
    platform: 'Instagram · Reel',
    date: 'Scheduled for 15 Dec 2026',
    caption: 'Cozy up with our new Hazelnut Winter Latte. Available at both Mumbai outlets starting this Friday!',
    status: 'pending',
    suggestions: [],
  },
  {
    id: 2,
    title: 'Holiday Combo Offer Carousel',
    platform: 'Instagram · Carousel',
    date: 'Scheduled for 18 Dec 2026',
    caption: 'Grab any 2 seasonal lattes + 1 butter croissant for ₹499 all weekend.',
    status: 'pending',
    suggestions: ['Please highlight the ₹499 combo price on slide 1.'],
  },
];

export const ClientReviewPortalScreen: React.FC<{
  onLogout?: () => void;
}> = ({ onLogout }) => {
  const [items, setItems] = useState<ReviewItem[]>(INITIAL_ITEMS);
  const [selectedId, setSelectedId] = useState<number>(INITIAL_ITEMS[0].id);
  const [showSuggest, setShowSuggest] = useState(false);
  const [suggestText, setSuggestText] = useState('');

  const selected = items.find((i) => i.id === selectedId) ?? items[0];
  const pendingCount = items.filter((i) => i.status === 'pending').length;

  const approveSelected = () => {
    setItems((prev) => prev.map((i) => (i.id === selected.id ? { ...i, status: 'approved' } : i)));
    setShowSuggest(false);
  };

  const submitSuggestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestText.trim()) return;
    setItems((prev) =>
      prev.map((i) =>
        i.id === selected.id
          ? { ...i, status: 'changes', suggestions: [...i.suggestions, suggestText.trim()] }
          : i
      )
    );
    setSuggestText('');
    setShowSuggest(false);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#1C1917]">
      {/* Portal Header */}
      <header className="bg-white border-b border-[#E7E5E4] px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#7A2E0E] text-white font-bold flex items-center justify-center text-sm">BH</span>
          <div>
            <b className="text-base">Brew Haven Café</b>
            <div className="text-xs text-[#57534E]">Content approvals · connectCRM</div>
          </div>
        </div>
        <nav className="flex items-center gap-5 text-sm font-medium">
          <span className="text-[#4F46E5] border-b-2 border-[#4F46E5] pb-1">
            To review <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-[#EEF2FF] text-[#4338CA]">{pendingCount}</span>
          </span>
          <button onClick={onLogout} className="text-[#57534E] hover:text-[#1C1917]">Sign out</button>
        </nav>
      </header>

      {/* Main Split */}
      <div className="max-w-6xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <aside className="space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C] pl-1">Ready for your review</span>
          <div className="space-y-2">
            {items.map((item) => (
              <button
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition ${
                  item.id === selected.id ? 'bg-white border-[#4F46E5] shadow-xs' : 'bg-white/70 border-[#E7E5E4] hover:bg-white'
                }`}
              >
                <div className="text-sm font-semibold">{item.title}</div>
                <div className="text-xs text-[#57534E] mt-0.5">{item.platform}</div>
                <div className="mt-2">
                  <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                    item.status === 'approved'
                      ? 'bg-[#ECFDF3] text-[#067647]'
                      : item.status === 'changes'
                      ? 'bg-[#FEF3F2] text-[#B42318]'
                      : 'bg-[#ECFDFF] text-[#0E7490]'
                  }`}>
                    {item.status === 'approved' ? 'Approved' : item.status === 'changes' ? 'Changes requested' : 'Waiting for review'}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </aside>

        <main className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6 bg-white rounded-2xl border border-[#E7E5E4] p-5">
          <div className="rounded-2xl bg-gradient-to-br from-[#7A2E0E] to-[#B54708] text-[#FDE7C9] p-6 min-h-[340px] flex flex-col justify-end gap-2">
            <span className="text-[11px] uppercase tracking-wider opacity-80">{selected.platform}</span>
            <b className="text-2xl leading-tight">{selected.title}</b>
          </div>

          <div className="space-y-4">
            <div>
              <span className="text-xs text-[#57534E]">{selected.date}</span>
              <h1 className="text-xl font-bold mt-1">{selected.title}</h1>
            </div>

            <div className="p-3.5 rounded-xl bg-[#FAF9F7] border border-[#E7E5E4] text-sm text-[#344054]">
              {selected.caption}
            </div>

            {selected.status === 'approved' ? (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-[#ECFDF3] text-[#067647] text-sm font-semibold">
                <CheckCircle2 className="w-4 h-4" /> Approved! Ready for publishing.
              </div>
            ) : (
              <div className="flex gap-3">
                <button
                  onClick={approveSelected}
                  className="flex-1 py-2.5 rounded-xl bg-[#067647] text-white text-sm font-semibold hover:bg-[#055e39]"
                >
                  Approve creative
                </button>
                <button
                  onClick={() => setShowSuggest((v) => !v)}
                  className="flex-1 py-2.5 rounded-xl border border-[#D0D5DD] bg-white text-sm font-semibold hover:bg-gray-50"
                >
                  Suggest changes
                </button>
              </div>
            )}

            {showSuggest && (
              <form onSubmit={submitSuggestion} className="p-3.5 rounded-xl border border-[#E7E5E4] space-y-3">
                <label className="block text-xs font-medium text-[#344054]">
                  Your suggestion for the agency
                  <textarea
                    rows={2}
                    value={suggestText}
                    onChange={(e) => setSuggestText(e.target.value)}
                    placeholder="e.g. Please mention the ₹199 combo price on the last frame"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] p-2 text-sm"
                  />
                </label>
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 text-xs text-[#57534E] cursor-pointer">
                    <Paperclip className="w-3.5 h-3.5" /> Attach image / PDF
                    <input type="file" className="sr-only" accept="image/*,.pdf" />
                  </label>
                  <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-[#4F46E5] text-white text-xs font-medium">
                    Send suggestion
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2 pt-2">
              <b className="text-xs text-[#344054]">Suggestions on this creative</b>
              {selected.suggestions.length === 0 ? (
                <p className="text-xs text-[#78716C]">No suggestions yet.</p>
              ) : (
                <ul className="space-y-2">
                  {selected.suggestions.map((s, idx) => (
                    <li key={idx} className="text-xs p-2.5 rounded-lg bg-[#FAF9F7] border border-[#E7E5E4]">{s}</li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-[#78716C]">Only final creatives approved by the agency appear here.</p>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
