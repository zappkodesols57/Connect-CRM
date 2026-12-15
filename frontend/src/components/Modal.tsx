import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./Icon";

/** Accessible dialog: focus trap, Esc closes, focus returns to the opener. */
export function Modal({ title, onClose, children, footer, wide, className = "", labelledBy }: {
  title?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; className?: string; labelledBy?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    const first = el.querySelector<HTMLElement>("[autofocus], input, select, textarea, button");
    (first ?? el).focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); }
      if (e.key !== "Tab") return;
      const items = [...el.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex='0']")].filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const [a, z] = [items[0], items[items.length - 1]];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    el.addEventListener("keydown", onKey);
    document.body.classList.add("cc-no-scroll");
    return () => { el.removeEventListener("keydown", onKey); document.body.classList.remove("cc-no-scroll"); opener?.focus?.(); };
  }, [onClose]);
  return (
    <div className="cc-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className={`cc-modal${wide ? " cc-modal-wide" : ""} ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? "cc-modal-title"} tabIndex={-1}>
        {title !== undefined && (
          <div className="cc-modal-head">
            <h2 id="cc-modal-title">{title}</h2>
            <button type="button" className="cc-icon-btn cc-ghost" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
          </div>
        )}
        {children}
        {footer && <div className="cc-modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
