import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon } from "./Icon";

/** Popover menu, fixed-positioned so scrolling containers can't clip it. Closes on outside click, Esc, scroll. */
export function Menu({ label, icon, text, className = "", align = "right", children }: {
  label: string; icon: string; text?: string; className?: string; align?: "left" | "right"; children: (close: () => void) => ReactNode;
}) {
  const [pos, setPos] = useState<CSSProperties | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const open = pos !== null;
  useEffect(() => {
    if (!open) return;
    const close = () => setPos(null);
    const down = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { close(); btn.current?.focus(); } };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    document.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close); document.removeEventListener("scroll", close, true);
    };
  }, [open]);
  function toggle() {
    if (open) return setPos(null);
    const r = btn.current!.getBoundingClientRect();
    const up = r.bottom + 80 > window.innerHeight;
    const horiz = align === "right" ? { right: Math.max(8, window.innerWidth - r.right) } : up ? { left: 12, width: 224 } : { left: Math.min(r.left, window.innerWidth - 248) };
    const vert = up ? { bottom: window.innerHeight - r.top + 8 } : { top: r.bottom + 6 };
    setPos({ ...vert, ...horiz });
  }
  return (
    <div className="cc-menu-wrap" ref={wrap}>
      <button ref={btn} type="button" className={className} aria-label={text ? undefined : label} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); toggle(); }}>
        <Icon name={icon} size={16} />{text && <span>{text}</span>}
      </button>
      {open && <div className="cc-menu" role="menu" style={pos}>{children(() => setPos(null))}</div>}
    </div>
  );
}

export function MenuItem({ icon, children, onClick, danger }: { icon: string; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return <button role="menuitem" type="button" className={`cc-menu-item${danger ? " is-danger" : ""}`} onClick={onClick}><Icon name={icon} size={16} />{children}</button>;
}
