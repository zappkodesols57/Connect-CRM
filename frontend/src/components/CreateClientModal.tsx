import React, { useState } from 'react';
import { X, Building2, Palette, Target, ImageOff, KeyRound } from 'lucide-react';
import { ClientCreatePayload } from '../api/crmApi';
import { PasswordInput } from './PasswordInput';

export interface ClientPortalLogin {
  username: string;
  password: string;
}

interface CreateClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** portalLogin is set when the admin also creates the client's review-portal login */
  onSubmit: (data: ClientCreatePayload, portalLogin?: ClientPortalLogin) => Promise<void>;
}

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const inputCls =
  'w-full border border-slate-300 rounded-lg p-2.5 focus:ring-2 focus:ring-blue-500 focus:outline-none';

const SectionTitle: React.FC<{ icon: React.ReactNode; title: string; hint?: string }> = ({ icon, title, hint }) => (
  <div className="flex items-center justify-between pt-2">
    <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center space-x-1.5">
      {icon}
      <span>{title}</span>
    </h4>
    {hint && <span className="text-[10px] text-slate-400">{hint}</span>}
  </div>
);

export const CreateClientModal: React.FC<CreateClientModalProps> = ({ isOpen, onClose, onSubmit }) => {
  // Basic details
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [industry, setIndustry] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');

  // Brand Hub
  const [logoUrl, setLogoUrl] = useState('');
  const [logoBroken, setLogoBroken] = useState(false);
  const [primaryColor, setPrimaryColor] = useState('#1E3A8A');
  const [secondaryColor, setSecondaryColor] = useState('');
  const [colorPalette, setColorPalette] = useState('');
  const [moto, setMoto] = useState('');
  const [cta, setCta] = useState('');
  const [brandValues, setBrandValues] = useState('');
  const [guidelines, setGuidelines] = useState('');

  // Contract quota
  const [targetCreatives, setTargetCreatives] = useState(30);
  const [targetReels, setTargetReels] = useState(20);
  const [targetStories, setTargetStories] = useState(30);
  const [specialNotes, setSpecialNotes] = useState('');

  // Client review-portal login (optional)
  const [portalUsername, setPortalUsername] = useState('');
  const [portalPassword, setPortalPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const resetForm = () => {
    setName('');
    setCode('');
    setIndustry('');
    setWebsiteUrl('');
    setLogoUrl('');
    setLogoBroken(false);
    setPrimaryColor('#1E3A8A');
    setSecondaryColor('');
    setColorPalette('');
    setMoto('');
    setCta('');
    setBrandValues('');
    setGuidelines('');
    setTargetCreatives(30);
    setTargetReels(20);
    setTargetStories(30);
    setSpecialNotes('');
    setPortalUsername('');
    setPortalPassword('');
    setError('');
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const paletteColors = colorPalette
    .split(',')
    .map((c) => c.trim())
    .filter((c) => HEX_RE.test(c));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = (name ?? '').trim();
    if (!cleanName) return;

    const cleanSecondary = (secondaryColor ?? '').trim();
    if (cleanSecondary && !HEX_RE.test(cleanSecondary)) {
      setError('Secondary color must be a hex code like #F59E0B.');
      return;
    }

    const cleanPortalUser = (portalUsername ?? '').trim();
    if (Boolean(cleanPortalUser) !== Boolean(portalPassword)) {
      setError('For the client portal login, fill both username and password (or leave both empty).');
      return;
    }

    setLoading(true);
    setError('');
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    try {
      await onSubmit({
        name: cleanName,
        slug,
        code: (code ?? '').trim() || cleanName.replace(/\s+/g, '').substring(0, 6).toUpperCase(),
        industry: (industry ?? '').trim(),
        website_url: (websiteUrl ?? '').trim(),
        logo_url: (logoUrl ?? '').trim(),
        primary_color: primaryColor,
        secondary_color: cleanSecondary,
        color_palette: paletteColors.join(', '),
        moto: (moto ?? '').trim(),
        cta: (cta ?? '').trim(),
        brand_values: (brandValues ?? '').trim(),
        guidelines: (guidelines ?? '').trim(),
        target_creatives: targetCreatives,
        target_reels: targetReels,
        target_stories: targetStories,
        special_notes: (specialNotes ?? '').trim(),
      }, cleanPortalUser ? { username: cleanPortalUser, password: portalPassword } : undefined);
      resetForm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creating client');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <h3 className="text-sm font-bold text-slate-800 flex items-center space-x-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <span>Onboard New Agency Client</span>
          </h3>
          <button type="button" onClick={handleClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs overflow-y-auto">
          {/* ---------- Basic details ---------- */}
          <SectionTitle icon={<Building2 className="w-3.5 h-3.5" />} title="Client Details" />
          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Client Brand Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Opterna, Kohinoor, Nelson Hospital"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Client Code</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. OPTERNA"
                className={inputCls}
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Industry</label>
              <input
                type="text"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="e.g. Healthcare"
                className={inputCls}
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Website</label>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com"
                className={inputCls}
              />
            </div>
          </div>

          {/* ---------- Brand Hub ---------- */}
          <SectionTitle
            icon={<Palette className="w-3.5 h-3.5" />}
            title="Brand Hub"
            hint="Team follows these rules for every creative"
          />
          <div className="flex items-start space-x-3">
            <div
              className="w-16 h-16 shrink-0 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden"
              title="Logo preview"
            >
              {logoUrl && !logoBroken ? (
                <img
                  src={logoUrl}
                  alt="Logo preview"
                  className="w-full h-full object-contain"
                  onError={() => setLogoBroken(true)}
                />
              ) : (
                <ImageOff className="w-5 h-5 text-slate-300" />
              )}
            </div>
            <div className="flex-1">
              <label className="font-semibold text-slate-700 block mb-1">Logo URL</label>
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => {
                  setLogoUrl(e.target.value);
                  setLogoBroken(false);
                }}
                placeholder="Public image link (Google Drive share link must be public)"
                className={inputCls}
              />
              {logoUrl && logoBroken && (
                <p className="text-[10px] text-amber-600 mt-1">Preview not loading. Check the link is public.</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Primary Color</label>
              <div className="flex items-center space-x-2">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value.toUpperCase())}
                  className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
                />
                <span className="font-mono text-slate-600">{primaryColor}</span>
              </div>
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Secondary Color</label>
              <div className="flex items-center space-x-2">
                <input
                  type="color"
                  value={HEX_RE.test(secondaryColor) && secondaryColor.length === 7 ? secondaryColor : '#FFFFFF'}
                  onChange={(e) => setSecondaryColor(e.target.value.toUpperCase())}
                  className="w-10 h-9 rounded border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  placeholder="Optional"
                  className="w-full border border-slate-300 rounded-lg p-2 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Extra Palette</label>
              <input
                type="text"
                value={colorPalette}
                onChange={(e) => setColorPalette(e.target.value)}
                placeholder="#FFFFFF, #0F172A"
                className={`${inputCls} font-mono`}
              />
              {paletteColors.length > 0 && (
                <div className="flex space-x-1 mt-1">
                  {paletteColors.map((c) => (
                    <span key={c} className="w-4 h-4 rounded border border-slate-200" style={{ backgroundColor: c }} />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Brand MOTO / Tagline</label>
              <input
                type="text"
                value={moto}
                onChange={(e) => setMoto(e.target.value)}
                placeholder="e.g. Care that never sleeps"
                className={inputCls}
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Default CTA</label>
              <input
                type="text"
                value={cta}
                onChange={(e) => setCta(e.target.value)}
                placeholder="e.g. Book your appointment today"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Brand Values</label>
            <textarea
              rows={2}
              value={brandValues}
              onChange={(e) => setBrandValues(e.target.value)}
              placeholder="e.g. Trust, patient-first care, transparency"
              className={inputCls}
            />
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Brand Guidelines</label>
            <textarea
              rows={3}
              value={guidelines}
              onChange={(e) => setGuidelines(e.target.value)}
              placeholder="Do's and don'ts: fonts, tone of voice, logo placement, words to avoid..."
              className={inputCls}
            />
          </div>

          {/* ---------- Contract quota ---------- */}
          <SectionTitle icon={<Target className="w-3.5 h-3.5" />} title="Monthly Contract Quota" />
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Creatives</label>
              <input
                type="number"
                min={0}
                value={targetCreatives}
                onChange={(e) => setTargetCreatives(parseInt(e.target.value) || 0)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Reels</label>
              <input
                type="number"
                min={0}
                value={targetReels}
                onChange={(e) => setTargetReels(parseInt(e.target.value) || 0)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Stories</label>
              <input
                type="number"
                min={0}
                value={targetStories}
                onChange={(e) => setTargetStories(parseInt(e.target.value) || 0)}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Contract Notes</label>
            <textarea
              rows={2}
              value={specialNotes}
              onChange={(e) => setSpecialNotes(e.target.value)}
              placeholder="e.g. Target audience, preferred themes, contract terms..."
              className={inputCls}
            />
          </div>

          {/* ---------- Client portal login ---------- */}
          <SectionTitle
            icon={<KeyRound className="w-3.5 h-3.5" />}
            title="Client Portal Login"
            hint="Optional: client uses this to review & approve"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-900">
            <div>
              <label className="font-semibold text-slate-300 block mb-1">Username</label>
              <input
                type="text"
                value={portalUsername}
                onChange={(e) => setPortalUsername(e.target.value)}
                autoComplete="off"
                placeholder="e.g. opterna"
                className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-300 block mb-1">Password</label>
              <PasswordInput
                value={portalPassword}
                onChange={setPortalPassword}
                placeholder="Min 8 chars, not too common"
                autoComplete="new-password"
                required={false}
              />
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-medium">{error}</div>
          )}

          <div className="pt-2 flex items-center justify-end space-x-2 border-t border-slate-100">
            <button type="button" onClick={handleClose} className="px-3 py-1.5 text-slate-600 font-medium">
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-semibold rounded-lg shadow transition"
            >
              {loading ? 'Creating...' : 'Create Client Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
