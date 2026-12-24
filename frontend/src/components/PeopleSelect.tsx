import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./Icon";

export interface PersonOption { id: number; name: string; note?: string | null }

/** Dropdown with tick boxes for choosing several people. */
export function PeopleSelect({ label, options, value, onChange }: { label: string; options: PersonOption[]; value: number[]; onChange: (ids: number[]) => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]);
  const chosen = options.filter((o) => value.includes(o.id));
  return (
    <div className="cc-field cc-people" ref={ref}>
      <span id={id}>{label}</span>
      <button ref={button} type="button" className="cc-select cc-people-btn" aria-labelledby={id} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>{chosen.length ? chosen.map((o) => o.name).join(", ") : "Select members…"}</span><Icon name="down" size={15} />
      </button>
      {open && (
        <div className="cc-people-list" role="group" aria-labelledby={id}>
          {options.map((o) => (
            <label key={o.id}>
              <input type="checkbox" checked={value.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))} />
              <span>{o.name}</span>{o.note && <small>{o.note}</small>}
            </label>
          ))}
          {!options.length && <p>No active employees.</p>}
        </div>
      )}
    </div>
  );
}
