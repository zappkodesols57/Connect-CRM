import React, { useState } from 'react';
import { ArrowLeft, Upload, Plus } from 'lucide-react';

interface DeliverableCounts {
  igPost: number; igStory: number; igReel: number;
  fbPost: number; fbReel: number;
  ytVideo: number; ytShort: number;
  gbPost: number;
  wbBlog: number; wbBanner: number;
}

export const ClientOnboardingScreen: React.FC<{
  onBack?: () => void;
  onSave?: (data: Record<string, unknown>) => void;
}> = ({ onBack, onSave }) => {
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('Food & Beverage');
  const [website, setWebsite] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contractPeriod, setContractPeriod] = useState('Dec 2026 – Nov 2027');
  const [about, setAbout] = useState('');
  const [audience, setAudience] = useState('');
  const [goals, setGoals] = useState('');
  const [tones, setTones] = useState<string[]>(['Warm', 'Playful', 'Local']);
  const [colors, setColors] = useState<string[]>(['#7A2E0E', '#F79009', '#FDE7C9']);
  const [deliverables, setDeliverables] = useState<DeliverableCounts>({
    igPost: 8, igStory: 10, igReel: 6,
    fbPost: 4, fbReel: 0,
    ytVideo: 1, ytShort: 1,
    gbPost: 4,
    wbBlog: 2, wbBanner: 0,
  });

  const totalDeliverables = Object.values(deliverables).reduce((a, b) => a + b, 0);

  const toggleTone = (t: string) => {
    setTones((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave?.({ name, industry, website, contactName, contactEmail, contractPeriod, about, audience, goals, tones, colors, deliverables });
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#0F172A] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <button onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4338CA] hover:underline">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to clients
          </button>
          <h1 className="text-2xl font-bold mt-2">New client onboarding</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          {/* Wizard Sidebar */}
          <nav className="bg-white rounded-xl border border-[#E4E7EC] p-3.5 space-y-1 lg:sticky lg:top-6">
            {[
              { id: '#s-business', label: '1. Business details', status: 'done' },
              { id: '#s-audience', label: '2. Audience & goals', status: 'done' },
              { id: '#s-deliverables', label: '3. Monthly deliverables', status: 'current' },
              { id: '#s-brand', label: '4. Brand guidelines', status: 'pending' },
              { id: '#s-team', label: '5. Team & client access', status: 'pending' },
            ].map((step) => (
              <a
                key={step.id}
                href={step.id}
                className={`block px-3 py-2 rounded-lg text-sm font-medium ${
                  step.status === 'current'
                    ? 'bg-[#EEF2FF] text-[#4338CA]'
                    : 'text-[#475467] hover:bg-gray-50'
                }`}
              >
                {step.label}
              </a>
            ))}
            <p className="text-xs text-[#667085] mt-3 p-3 bg-[#F9FAFB] rounded-lg">
              Saving creates the client’s monthly calendar with one task slot per deliverable.
            </p>
          </nav>

          {/* Form */}
          <form onSubmit={handleSubmit} className="lg:col-span-3 space-y-5">
            {/* Business Details */}
            <section id="s-business" className="bg-white rounded-xl border border-[#E4E7EC] p-5 space-y-4">
              <h2 className="text-base font-semibold">Business details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-medium text-[#344054]">
                  Client / brand name *
                  <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Brew Haven Café"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm" />
                </label>
                <label className="block text-xs font-medium text-[#344054]">
                  Industry
                  <select value={industry} onChange={(e) => setIndustry(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm bg-white">
                    <option>Food & Beverage</option><option>Healthcare</option><option>Real estate</option>
                    <option>Education</option><option>Retail / E-commerce</option><option>Other</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-[#344054]">
                  Website
                  <input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm" />
                </label>
                <label className="block text-xs font-medium text-[#344054]">
                  Primary contact
                  <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Contact person"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm" />
                </label>
                <label className="block text-xs font-medium text-[#344054]">
                  Contact email
                  <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="email@company.com"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm" />
                </label>
                <label className="block text-xs font-medium text-[#344054]">
                  Contract period
                  <input value={contractPeriod} onChange={(e) => setContractPeriod(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm" />
                </label>
              </div>
              <label className="block text-xs font-medium text-[#344054]">
                About the client
                <textarea rows={2} value={about} onChange={(e) => setAbout(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm" />
              </label>
            </section>

            {/* Audience & Goals */}
            <section id="s-audience" className="bg-white rounded-xl border border-[#E4E7EC] p-5 space-y-4">
              <h2 className="text-base font-semibold">Audience & goals</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-medium text-[#344054]">
                  Target audience
                  <textarea rows={2} value={audience} onChange={(e) => setAudience(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm" />
                </label>
                <label className="block text-xs font-medium text-[#344054]">
                  Monthly goals
                  <textarea rows={2} value={goals} onChange={(e) => setGoals(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm" />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#344054] mr-1">Tone of voice</span>
                {['Warm', 'Playful', 'Premium', 'Formal', 'Local'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleTone(t)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border ${
                      tones.includes(t)
                        ? 'bg-[#EEF2FF] border-[#A4BCFD] text-[#4338CA]'
                        : 'bg-white border-[#D0D5DD] text-[#475467]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </section>

            {/* Monthly Deliverables */}
            <section id="s-deliverables" className="bg-white rounded-xl border-2 border-[#A4BCFD] p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">Monthly deliverables</h2>
                <span className="text-xs text-[#475467]">
                  Total per month: <strong className="text-[#0F172A]">{totalDeliverables}</strong> creatives
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {[
                  { tag: 'IG', color: 'bg-[#C1215B]', title: 'Instagram', fields: [['igPost', 'Posts / carousels'], ['igStory', 'Stories'], ['igReel', 'Reels']] },
                  { tag: 'FB', color: 'bg-[#1659C7]', title: 'Facebook', fields: [['fbPost', 'Posts'], ['fbReel', 'Reels']] },
                  { tag: 'YT', color: 'bg-[#B42318]', title: 'YouTube', fields: [['ytVideo', 'Long videos'], ['ytShort', 'Shorts']] },
                  { tag: 'GB', color: 'bg-[#1E7E34]', title: 'Google Business', fields: [['gbPost', 'Posts / offers']] },
                  { tag: 'WB', color: 'bg-[#475467]', title: 'Website', fields: [['wbBlog', 'Blogs'], ['wbBanner', 'Banners']] },
                ].map((pf) => (
                  <div key={pf.tag} className="rounded-lg border border-[#E4E7EC] p-3 space-y-2">
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <span className={`${pf.color} text-white text-[11px] font-bold px-1.5 py-0.5 rounded`}>{pf.tag}</span>
                      {pf.title}
                    </div>
                    {pf.fields.map(([key, label]) => (
                      <div key={key} className="flex items-center justify-between text-xs">
                        <label htmlFor={key} className="text-[#475467]">{label}</label>
                        <input
                          id={key}
                          type="number"
                          min={0}
                          value={deliverables[key as keyof DeliverableCounts]}
                          onChange={(e) => setDeliverables({ ...deliverables, [key]: Number(e.target.value) || 0 })}
                          className="w-14 rounded border border-[#D0D5DD] px-2 py-1 text-right"
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>

            {/* Brand Guidelines */}
            <section id="s-brand" className="bg-white rounded-xl border border-[#E4E7EC] p-5 space-y-4">
              <h2 className="text-base font-semibold">Brand guidelines & specifications</h2>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-[#344054]">Brand colours</span>
                {colors.map((c, idx) => (
                  <span key={idx} className="w-7 h-7 rounded-full border border-gray-200" style={{ background: c }} title={c} />
                ))}
                <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[#D0D5DD] text-xs cursor-pointer">
                  <Plus className="w-3 h-3" /> Add
                  <input type="color" className="sr-only" onChange={(e) => setColors([...colors, e.target.value])} />
                </label>
              </div>
              <label className="flex items-center justify-center gap-2 border-2 border-dashed border-[#D0D5DD] rounded-xl p-6 text-xs text-[#667085] cursor-pointer hover:bg-gray-50">
                <Upload className="w-4 h-4" /> Upload guidelines, logos, fonts (PDF, ZIP, PNG, SVG)
                <input type="file" multiple className="sr-only" />
              </label>
            </section>

            <div className="flex justify-end gap-3">
              <button type="button" onClick={onBack} className="px-4 py-2 rounded-lg border border-[#D0D5DD] bg-white text-sm font-medium">
                Cancel
              </button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#4F46E5] text-white text-sm font-medium hover:bg-[#4338CA]">
                Save & create calendar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
