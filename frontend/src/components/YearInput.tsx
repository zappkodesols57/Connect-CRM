import { useEffect, useState } from "react";

const MIN = 2000, MAX = 2100;

/** The year inside a month picker: type it, or use the arrows beside it. A half-typed year changes nothing. */
export function YearInput({ value, onChange }: { value: number; onChange: (year: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const valid = (s: string) => /^\d{4}$/.test(s) && Number(s) >= MIN && Number(s) <= MAX;
  return (
    <input className="yr-input" inputMode="numeric" maxLength={4} aria-label="Year" title={`Type a year, ${MIN} to ${MAX}`}
      value={draft} aria-invalid={draft.length === 4 && !valid(draft)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const s = e.target.value.replace(/\D/g, "");
        setDraft(s);
        if (valid(s)) onChange(Number(s));
      }}
      onKeyDown={(e) => { if (e.key === "Enter" && !valid(draft)) { e.preventDefault(); e.stopPropagation(); } }}
      onBlur={() => setDraft(String(value))} />
  );
}
