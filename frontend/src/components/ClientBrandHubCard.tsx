import React, { useState } from 'react';
import { Palette, ChevronDown, ChevronUp, Globe, ImageOff } from 'lucide-react';
import { Client } from '../types';

const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const Field: React.FC<{ label: string; value?: string | null }> = ({ label, value }) => (
  <div>
    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">{label}</span>
    {value && value.trim() ? (
      <p className="text-xs text-slate-800 whitespace-pre-line">{value}</p>
    ) : (
      <p className="text-xs text-slate-300 italic">Not set</p>
    )}
  </div>
);

const Swatch: React.FC<{ color: string; label?: string }> = ({ color, label }) => (
  <div className="flex items-center space-x-1.5">
    <span className="w-5 h-5 rounded-md border border-slate-200 shadow-sm" style={{ backgroundColor: color }} />
    <span className="font-mono text-[11px] text-slate-600">{label ?? color}</span>
  </div>
);

/** Read-only Brand Hub summary shown on the admin client page. */
export const ClientBrandHubCard: React.FC<{ client: Client }> = ({ client }) => {
  const [open, setOpen] = useState(true);
  const [logoBroken, setLogoBroken] = useState(false);

  const palette = (client.color_palette ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter((c) => HEX_RE.test(c));

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full px-5 py-3 flex items-center justify-between hover:bg-slate-50 transition"
      >
        <span className="flex items-center space-x-2 text-sm font-bold text-slate-800">
          <Palette className="w-4 h-4" style={{ color: client.primary_color || '#1E3A8A' }} />
          <span>Brand Hub</span>
          {client.moto && <span className="text-xs font-medium text-slate-400 truncate">— “{client.moto}”</span>}
        </span>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>

      {open && (
        <div className="px-5 pb-5 pt-1 grid grid-cols-1 md:grid-cols-[auto,1fr,1fr] gap-5 border-t border-slate-100">
          {/* Logo + colors */}
          <div className="space-y-3 pt-3">
            <div className="w-20 h-20 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
              {client.logo_url && !logoBroken ? (
                <img
                  src={client.logo_url}
                  alt={`${client.name} logo`}
                  className="w-full h-full object-contain"
                  onError={() => setLogoBroken(true)}
                />
              ) : (
                <ImageOff className="w-6 h-6 text-slate-300" />
              )}
            </div>
            <div className="space-y-1.5">
              {client.primary_color && <Swatch color={client.primary_color} />}
              {client.secondary_color && <Swatch color={client.secondary_color} />}
              {palette.map((c) => (
                <Swatch key={c} color={c} />
              ))}
            </div>
            {client.website_url && (
              <a
                href={client.website_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center space-x-1 text-[11px] font-semibold text-blue-600 hover:underline"
              >
                <Globe className="w-3 h-3" />
                <span>Website</span>
              </a>
            )}
          </div>

          <div className="space-y-3 pt-3">
            <Field label="Brand MOTO / Tagline" value={client.moto} />
            <Field label="Default CTA" value={client.cta} />
            <Field label="Brand Values" value={client.brand_values} />
          </div>

          <div className="space-y-3 pt-3">
            <Field label="Brand Guidelines" value={client.guidelines} />
            <Field label="Contract Notes" value={client.special_notes} />
          </div>
        </div>
      )}
    </div>
  );
};
