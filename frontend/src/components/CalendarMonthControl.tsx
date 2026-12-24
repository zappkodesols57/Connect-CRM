import { useEffect, useRef, useState } from "react";
import { MONTHS } from "../lib/constants";
import { YearInput } from "./YearInput";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function CalendarMonthControl({
  year,
  month,
  todayYear,
  todayMonth,
  onPrev,
  onNext,
  onSelect,
  onToday,
  prevAriaLabel = "Previous month",
  nextAriaLabel = "Next month",
}: {
  year: number;
  month: number;
  todayYear: number;
  todayMonth: number;
  onPrev: () => void;
  onNext: () => void;
  onSelect: (y: number, m: number) => void;
  onToday: () => void;
  prevAriaLabel?: string;
  nextAriaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(year);
  const [focusIdx, setFocusIdx] = useState(month);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setViewYear(year);
      setFocusIdx(month);
      requestAnimationFrame(() => {
        const el = listRef.current?.querySelector<HTMLElement>(`[data-month="${month}"]`);
        el?.scrollIntoView({ block: "nearest" });
      });
    }
  }, [open, year, month]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        btnRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusIdx((i) => (i + 1) % 12);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusIdx((i) => (i + 11) % 12);
      } else if (e.key === "Enter") {
        e.preventDefault();
        onSelect(viewYear, focusIdx);
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, viewYear, focusIdx, onSelect]);

  const isCurrentMonth = year === todayYear && month === todayMonth;

  return (
    <div className="cal-nav" ref={wrapRef}>
      <div className="cal-nav-group">
        <button type="button" className="cal-arrow" onClick={onPrev} aria-label={prevAriaLabel}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>

        <div className="cal-month-wrap">
          <button
            ref={btnRef}
            type="button"
            className="cal-month-btn"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            <svg className="cal-month-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
            <span className="cal-month-full">{MONTHS[month]} {year}</span>
            <span className="cal-month-short">{SHORT_MONTHS[month]} {year}</span>
            <svg className="cal-month-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
          </button>

          {open && (
            <div className="cal-month-pop" role="listbox" aria-label="Select month">
              <div className="cal-pop-year">
                <button type="button" className="cal-pop-yr-btn" aria-label="Previous year" onClick={() => setViewYear((y) => y - 1)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
                </button>
                <YearInput value={viewYear} onChange={setViewYear} />
                <button type="button" className="cal-pop-yr-btn" aria-label="Next year" onClick={() => setViewYear((y) => y + 1)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
                </button>
              </div>
              <div className="cal-pop-div" />
              <div className="cal-pop-list" ref={listRef}>
                {MONTHS.map((name, idx) => {
                  const selected = viewYear === year && idx === month;
                  const isToday = viewYear === todayYear && idx === todayMonth;
                  const focused = idx === focusIdx;
                  return (
                    <button
                      key={name}
                      type="button"
                      role="option"
                      data-month={idx}
                      aria-selected={selected}
                      className={`cal-pop-row${selected ? " is-selected" : ""}${focused ? " is-focused" : ""}`}
                      onMouseEnter={() => setFocusIdx(idx)}
                      onClick={() => {
                        onSelect(viewYear, idx);
                        setOpen(false);
                        btnRef.current?.focus();
                      }}
                    >
                      <span>{name}</span>
                      <span className="cal-pop-right">
                        {isToday && <span className="cal-today-tag">Today</span>}
                        {selected && (
                          <svg className="cal-pop-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button type="button" className="cal-arrow" onClick={onNext} aria-label={nextAriaLabel}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
        </button>
      </div>

      {!isCurrentMonth && (
        <button type="button" className="cal-today-btn" onClick={onToday}>Today</button>
      )}
    </div>
  );
}
