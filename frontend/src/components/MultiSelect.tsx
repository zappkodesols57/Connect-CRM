import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

export interface Option<T> { id: T; name: string; note?: string | null }

/** Dropdown with tick boxes for choosing several values. The list opens upwards unless `down` is set. */
export function MultiSelect<T extends string | number>({ label, options, value, onChange, placeholder, empty, down, invalid }: {
  label: ReactNode; options: Option<T>[]; value: T[]; onChange: (ids: T[]) => void; placeholder: string; empty?: string; down?: boolean; invalid?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const box = ref.current!;
    const outside = (e: MouseEvent) => { if (!box.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // closes only the list, not the window it is in
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("mousedown", outside);
    box.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", outside); box.removeEventListener("keydown", key); };
  }, [open]);
  const chosen = options.filter((o) => value.includes(o.id));
  return (
    <div className="cc-field cc-people" ref={ref}>
      <span id={id}>{label}</span>
      <button ref={button} type="button" className="cc-select cc-people-btn" aria-labelledby={`${id} ${id}-v`} aria-expanded={open} aria-invalid={invalid} onClick={() => setOpen((o) => !o)}>
        <span id={`${id}-v`}>{chosen.length ? chosen.map((o) => o.name).join(", ") : placeholder}</span><Icon name="down" size={15} />
      </button>
      {open && (
        <div className={`cc-people-list${down ? " is-down" : ""}`} role="group" aria-labelledby={id}>
          {options.map((o) => (
            <label key={o.id}>
              <input type="checkbox" checked={value.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))} />
              <span>{o.name}</span>{o.note && <small>{o.note}</small>}
            </label>
          ))}
          {!options.length && <p>{empty}</p>}
        </div>
      )}
    </div>
  );
}
