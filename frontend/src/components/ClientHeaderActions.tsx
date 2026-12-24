import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import "./ClientHeaderActions.css";

type Props = {
  calendarLabel: string; // e.g. "Open December calendar"
  onOpenCalendar: () => void;
  onAddTask: () => void;
  onEditDetails: () => void;
  onImportCalendar: () => void;
  /** Leave this out when the client has no chat (discontinued). */
  onTeamChat?: () => void;
  /** Leave this out to hide the three-dots button. */
  onDiscontinue?: () => void;
};

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export function ClientHeaderActions(props: Props) {
  return (
    <div className="cha">
      <button type="button" className="cha-btn" onClick={props.onOpenCalendar}>
        {props.calendarLabel}
      </button>
      <button type="button" className="cha-btn" onClick={props.onAddTask}>
        <Icon><path d="M12 5v14M5 12h14" /></Icon>
        Task
      </button>
      {props.onTeamChat && (
        <button type="button" className="cha-btn" onClick={props.onTeamChat}>
          <Icon><path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 20l1.9-4.6A7.5 7.5 0 1 1 20 11.5z" /></Icon>
          Team chat
        </button>
      )}
      <button type="button" className="cha-btn" onClick={props.onEditDetails}>
        <Icon><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z" /></Icon>
        Edit details
      </button>
      <button type="button" className="cha-btn cha-btn--primary" onClick={props.onImportCalendar}>
        <Icon><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></Icon>
        Import calendar
      </button>
      {props.onDiscontinue && <MoreMenu onDiscontinue={props.onDiscontinue} />}
    </div>
  );
}

function MoreMenu({ onDiscontinue }: { onDiscontinue: () => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    itemRef.current?.focus({ preventScroll: true });
    const closeOutside = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return;
    if (e.key === "Escape") {
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className="cha-more" ref={rootRef} onKeyDown={onKeyDown}>
      <button ref={triggerRef} type="button" className="cha-btn cha-btn--icon"
        aria-label="More actions" aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((v) => !v)}>
        <Icon><path d="M12 5h.01M12 12h.01M12 19h.01" strokeWidth={3} /></Icon>
      </button>
      {open && (
        <div className="cha-menu" role="menu">
          <button ref={itemRef} type="button" role="menuitem"
            className="cha-btn cha-btn--danger"
            onClick={() => {
              setOpen(false);
              triggerRef.current?.focus();
              onDiscontinue();
            }}>
            <Icon><circle cx="12" cy="12" r="9" /><path d="M5.7 5.7l12.6 12.6" /></Icon>
            Discontinue client
          </button>
        </div>
      )}
    </div>
  );
}
