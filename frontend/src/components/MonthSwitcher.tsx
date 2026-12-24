import { useEffect, useRef, useState } from "react";
import { YearInput } from "./YearInput";

const formatMonthLabel = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date(y, m - 1, 1));
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function MonthSwitcher({ month, onChange }: { month: string; onChange: (nextMonth: string) => void }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(() => Number(month.slice(0, 4)) || new Date().getFullYear());
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setYear(Number(month.slice(0, 4)) || new Date().getFullYear());
  }, [month]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const shift = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    onChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  return (
    <div className="ms-wrap" ref={wrapRef}>
      <div className="month-switch" role="group" aria-label="Month">
        <button type="button" className="ms-arrow" aria-label="Previous month" onClick={() => shift(-1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <button type="button" className="ms-label" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {formatMonthLabel(month)}
        </button>
        <button type="button" className="ms-arrow" aria-label="Next month" onClick={() => shift(1)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
        </button>
      </div>
      {open && (
        <div className="ms-popover" role="dialog" aria-label="Choose month">
          <div className="ms-pop-head">
            <button type="button" className="ms-pop-yr" aria-label="Previous year" onClick={() => setYear((y) => y - 1)}>‹</button>
            <YearInput value={year} onChange={setYear} />
            <button type="button" className="ms-pop-yr" aria-label="Next year" onClick={() => setYear((y) => y + 1)}>›</button>
          </div>
          <div className="ms-pop-grid">
            {MONTHS.map((label, idx) => {
              const val = `${year}-${String(idx + 1).padStart(2, "0")}`;
              const active = val === month;
              return (
                <button key={label} type="button" className={`ms-pop-m${active ? " is-active" : ""}`} onClick={() => { onChange(val); setOpen(false); }}>
                  {label}
                </button>
              );
            })}
          </div>
          <button type="button" className="ms-pop-today" onClick={() => { onChange(thisMonth); setOpen(false); }}>
            This month
          </button>
        </div>
      )}
    </div>
  );
}
