import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { COUNTRIES, joinPhone, maxDigits, phoneError, splitPhone } from "../lib/phone";

/** Country code + number. Only digits can be typed, up to the length that country allows. */
export function PhoneField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  const parts = splitPhone(value);
  const [picked, setPicked] = useState("91"); // country chosen while the number is still empty
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const code = parts.number ? parts.code : picked;
  const current = COUNTRIES.find((c) => c.code === code) ?? COUNTRIES[0];
  const error = phoneError(value);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrapRef.current && !wrapRef.current.contains(t) && (!menuRef.current || !menuRef.current.contains(t))) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const set = (c: string, text: string) => {
    const next = splitPhone(text, c); // a pasted "+971 50…" also switches the country
    setPicked(next.code);
    onChange(joinPhone(next.code, next.number.slice(0, maxDigits(next.code))));
  };

  return (
    <div className="cc-field">
      <label htmlFor={id}>{label}</label>
      <div className="cc-phone">
        <div ref={wrapRef} className="cc-country-wrap">
          <button
            type="button"
            className="cc-select cc-country-btn"
            aria-label={`${label}: country code`}
            aria-expanded={open}
            onClick={() => {
              if (!open && wrapRef.current) {
                const r = wrapRef.current.getBoundingClientRect();
                setPos({ top: r.bottom + 4, left: r.left });
              }
              setOpen((o) => !o);
            }}
          >
            {current.iso} +{current.code}
          </button>
          {open && createPortal(
            <ul ref={menuRef} className="cc-country-menu" role="listbox" aria-label={`${label}: country code`} style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: 9999 }}>
              {COUNTRIES.map((c) => (
                <li key={c.code}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={c.code === code}
                    className={`cc-country-opt${c.code === code ? " is-active" : ""}`}
                    onClick={() => { set(c.code, parts.number); setOpen(false); }}
                  >
                    <span>{c.iso}</span>
                    <span className="cc-muted">+{c.code}</span>
                  </button>
                </li>
              ))}
            </ul>,
            document.body
          )}
        </div>
        <input id={id} className="cc-input" type="tel" inputMode="numeric" autoComplete="off" value={parts.number}
          placeholder={"9876543210".slice(0, maxDigits(code))} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined}
          onChange={(e) => set(code, e.target.value)} />
      </div>
      {error && <span id={`${id}-e`} className="cc-err cc-small" role="alert">{error}</span>}
    </div>
  );
}
