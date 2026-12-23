/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import './festive.css';
import { BannerScene, Scene } from './art';
import { FLAKE_PATH, Snow } from './Snow';

// The one setting for the whole app: 'christmas' | 'winter' | 'off'.
export type FestiveTheme = 'christmas' | 'winter' | 'off';
export const FESTIVE_THEME = 'christmas' as FestiveTheme;

const STORAGE_KEY = 'zconnect.snow';

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

function writeStored(on: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Storage can be blocked. The effect still works for this visit.
  }
}

/* ---------- login page: no signed-in user yet ---------- */

export function useLoginSnow() {
  const [snowOn, setSnowOn] = useState(readStored);
  const toggle = () => {
    writeStored(!snowOn);
    setSnowOn(!snowOn);
  };
  return { theme: FESTIVE_THEME, snowOn, toggle };
}

/* ---------- signed-in app ---------- */

export type FestivePrefs = { snowEnabled: boolean; popupSeen: boolean };

type FestiveValue = {
  theme: FestiveTheme;
  effectOn: boolean;
  snowOn: boolean;
  hint: boolean;
  choose: (on: boolean) => void;
  setSnow: (on: boolean) => void;
};

const FestiveContext = createContext<FestiveValue | null>(null);

export function useFestive(): FestiveValue {
  const value = useContext(FestiveContext);
  if (!value) throw new Error('useFestive must be used inside FestiveProvider');
  return value;
}

type ProviderProps = {
  // null while the user's profile is still loading: nothing festive shows yet.
  prefs: FestivePrefs | null;
  onSave: (patch: Partial<FestivePrefs>) => void;
  children: ReactNode;
};

export function FestiveProvider({ prefs, onSave, children }: ProviderProps) {
  const [local, setLocal] = useState<Partial<FestivePrefs>>({});
  const [hint, setHint] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const setSnow = useCallback(
    (on: boolean) => {
      window.clearTimeout(timer.current);
      setHint(false);
      setLocal((l) => ({ ...l, snowEnabled: on }));
      writeStored(on);
      onSave({ snowEnabled: on });
    },
    [onSave],
  );

  const choose = useCallback(
    (on: boolean) => {
      setLocal({ snowEnabled: on, popupSeen: true });
      writeStored(on);
      onSave({ snowEnabled: on, popupSeen: true });
      setHint(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setHint(false), 5000);
    },
    [onSave],
  );

  const ready = prefs !== null && FESTIVE_THEME !== 'off';
  const snowOn = local.snowEnabled ?? prefs?.snowEnabled ?? false;
  const showPopup = ready && !(local.popupSeen ?? prefs?.popupSeen ?? true);
  const effectOn = ready && snowOn;

  const value = useMemo<FestiveValue>(
    () => ({ theme: FESTIVE_THEME, snowOn, effectOn, hint, choose, setSnow }),
    [snowOn, effectOn, hint, choose, setSnow],
  );

  return (
    <FestiveContext.Provider value={value}>
      {children}
      {showPopup && <WinterPopup />}
    </FestiveContext.Provider>
  );
}

/* ---------- popup ---------- */

function WinterPopup() {
  const { choose, theme } = useFestive();
  const stopRef = useRef<HTMLButtonElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    continueRef.current?.focus({ preventScroll: true });
  }, []);

  const pick = (on: boolean) => {
    choose(on);
    document.getElementById('fx-snow-switch')?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      pick(true);
    } else if (e.key === 'Tab') {
      // Only two controls, so Tab and Shift+Tab both move to the other one.
      e.preventDefault();
      (document.activeElement === continueRef.current ? stopRef : continueRef).current?.focus();
    }
  };

  return (
    <div className="fx-backdrop" onKeyDown={onKeyDown}>
      <div className="fx-dialog" role="dialog" aria-modal="true" aria-labelledby="fx-popup-title" aria-describedby="fx-popup-text">
        <div aria-hidden="true" className="fx-dialog-art">
          <Snow variant="popup" />
          <div className="fx-dialog-scene">
            <Scene christmas={theme === 'christmas'} />
          </div>
        </div>
        <div className="fx-dialog-body">
          <h2 id="fx-popup-title">Winter effect added</h2>
          <p id="fx-popup-text">
            Snow and festive decorations are now on in your workspace. You can turn them on or off any time from the sidebar.
          </p>
          <div className="fx-dialog-actions">
            <button ref={stopRef} type="button" className="fx-btn fx-btn-stop" onClick={() => pick(false)}>
              Stop
            </button>
            <button ref={continueRef} type="button" className="fx-btn fx-btn-continue" onClick={() => pick(true)}>
              Continue
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- sidebar switch ---------- */

export function SnowToggle({ collapsed = false }: { collapsed?: boolean }) {
  const { theme, snowOn, effectOn, hint, setSnow } = useFestive();
  if (theme === 'off') return null;
  const scene = effectOn && !collapsed;
  const classes = ['fx-toggle', scene && 'fx-toggle-joined', hint && 'fx-toggle-hinting', collapsed && 'fx-toggle-collapsed'].filter(Boolean).join(' ');
  return (
    <div className="fx-toggle-area">
      {hint && !collapsed && (
        <div role="status" className="fx-hint">
          {snowOn ? 'Snow is on. Turn it off here any time.' : 'Snow is off. Turn it on here any time.'}
        </div>
      )}
      {scene && (
        <div aria-hidden="true" className="fx-side-scene">
          <Snow variant="sidebar" />
          <div className="fx-side-scene-art">
            <Scene christmas={theme === 'christmas'} />
          </div>
        </div>
      )}
      <button
        id="fx-snow-switch"
        type="button"
        role="switch"
        aria-checked={snowOn}
        aria-label="Snow effect"
        title={collapsed ? 'Snow effect' : undefined}
        className={classes}
        onClick={() => setSnow(!snowOn)}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d={FLAKE_PATH} />
        </svg>
        <span className="fx-toggle-name">Snow effect</span>
        <span className="fx-toggle-state">{snowOn ? 'On' : 'Off'}</span>
        <span aria-hidden="true" className="fx-switch">
          <span />
        </span>
      </button>
    </div>
  );
}

/* ---------- Overview banner ---------- */

export function FestiveBanner() {
  const { theme, effectOn } = useFestive();
  if (!effectOn) return null;
  const christmas = theme === 'christmas';
  return (
    <div className="fx-banner">
      <div aria-hidden="true" className="fx-banner-art">
        <BannerScene christmas={christmas} />
      </div>
      <div className="fx-banner-text">
        <strong>{christmas ? 'Merry Christmas' : 'Happy winter'}</strong>
        <span>from team Zconnect</span>
      </div>
    </div>
  );
}
