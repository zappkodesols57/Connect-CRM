import { useId, useState } from "react";
import { COUNTRIES, joinPhone, maxDigits, phoneError, splitPhone } from "../lib/phone";

/** Country code + number. Only digits can be typed, up to the length that country allows. */
export function PhoneField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  const parts = splitPhone(value);
  const [picked, setPicked] = useState("91"); // country chosen while the number is still empty
  const code = parts.number ? parts.code : picked;
  const error = phoneError(value);
  const set = (c: string, text: string) => {
    const next = splitPhone(text, c); // a pasted "+971 50…" also switches the country
    setPicked(next.code);
    onChange(joinPhone(next.code, next.number.slice(0, maxDigits(next.code))));
  };
  return (
    <div className="cc-field">
      <label htmlFor={id}>{label}</label>
      <div className="cc-phone">
        <select className="cc-select" aria-label={`${label}: country code`} value={code} onChange={(e) => set(e.target.value, parts.number)}>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.iso} +{c.code}</option>)}
        </select>
        <input id={id} className="cc-input" type="tel" inputMode="numeric" autoComplete="off" value={parts.number}
          placeholder={"9876543210".slice(0, maxDigits(code))} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined}
          onChange={(e) => set(code, e.target.value)} />
      </div>
      {error && <span id={`${id}-e`} className="cc-err cc-small" role="alert">{error}</span>}
    </div>
  );
}
