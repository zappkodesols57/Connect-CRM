import { useRef, useState } from "react";
import { Modal } from "./Modal";

function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    const val = v - v * s * Math.max(Math.min(k, 4 - k, 1), 0);
    return Math.round(val * 255).toString(16).padStart(2, "0").toUpperCase();
  };
  return `#${f(5)}${f(3)}${f(1)}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n || 0)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((x) => x.toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}

function hexToHsv(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((x) => x / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return [Math.round(h), max === 0 ? 0 : d / max, max];
}

const isHex = (v: string) => /^#[0-9A-F]{6}$/i.test(v.trim());

export function BrandColorModal({ initialColor = "#5A3E99", onCancel, onSave }: {
  initialColor?: string;
  onCancel: () => void;
  onSave: (hex: string) => void;
}) {
  const startHex = isHex(initialColor) ? initialColor.toUpperCase() : "#5A3E99";
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(startHex));
  const [hexInput, setHexInput] = useState(startHex);
  const [mode, setMode] = useState<"hex" | "rgb">("hex");
  const [err, setErr] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const currentHex = isHex(hexInput) ? hexInput.toUpperCase() : hsvToHex(hsv[0], hsv[1], hsv[2]);
  const [r, g, b] = hexToRgb(currentHex);

  const pickSv = (clientX: number, clientY: number) => {
    const el = boxRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const next: [number, number, number] = [hsv[0], s, v];
    setHsv(next);
    setHexInput(hsvToHex(next[0], next[1], next[2]));
    setErr(null);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pickSv(e.clientX, e.clientY);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons === 1) pickSv(e.clientX, e.clientY);
  };

  const updateRgb = (nr: number, ng: number, nb: number) => {
    const next = rgbToHex(nr, ng, nb);
    setHexInput(next);
    setHsv(hexToHsv(next));
    setErr(null);
  };

  return (
    <Modal title="Add brand color" onClose={onCancel}>
      <div className="cc-modal-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div
          ref={boxRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          style={{
            position: "relative",
            height: 170,
            borderRadius: 12,
            cursor: "crosshair",
            background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv[0]}, 100%, 50%))`,
            border: "1px solid #E4E7EC",
            touchAction: "none",
          }}
        >
          <span
            style={{
              position: "absolute",
              left: `${hsv[1] * 100}%`,
              top: `${(1 - hsv[2]) * 100}%`,
              width: 16,
              height: 16,
              borderRadius: "50%",
              border: "3px solid #fff",
              boxShadow: "0 0 0 1px rgba(0,0,0,0.35)",
              transform: "translate(-50%, -50%)",
              pointerEvents: "none",
            }}
          />
        </div>

        <input
          type="range"
          min={0}
          max={359}
          value={hsv[0]}
          aria-label="Hue"
          onChange={(e) => {
            const h = Number(e.target.value);
            const next: [number, number, number] = [h, hsv[1], hsv[2]];
            setHsv(next);
            setHexInput(hsvToHex(next[0], next[1], next[2]));
            setErr(null);
          }}
          style={{
            width: "100%",
            height: 12,
            borderRadius: 999,
            appearance: "none",
            background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
            cursor: "pointer",
          }}
        />

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 38, height: 38, borderRadius: 10, background: currentHex, border: "1px solid #D0D5DD", flex: "none" }} />
          {mode === "hex" ? (
            <input
              className="cc-input"
              value={hexInput}
              onChange={(e) => {
                const v = e.target.value.toUpperCase();
                setHexInput(v);
                if (isHex(v)) setHsv(hexToHsv(v));
                setErr(null);
              }}
              placeholder="#5A3E99"
              maxLength={7}
              aria-label="Hex color code"
            />
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, flex: 1 }}>
              <input className="cc-input" type="number" min={0} max={255} value={r} onChange={(e) => updateRgb(Number(e.target.value), g, b)} aria-label="Red" />
              <input className="cc-input" type="number" min={0} max={255} value={g} onChange={(e) => updateRgb(r, Number(e.target.value), b)} aria-label="Green" />
              <input className="cc-input" type="number" min={0} max={255} value={b} onChange={(e) => updateRgb(r, g, Number(e.target.value))} aria-label="Blue" />
            </div>
          )}
          <select className="cc-select" style={{ width: 92, flex: "none" }} value={mode} onChange={(e) => setMode(e.target.value as "hex" | "rgb")} aria-label="Color format">
            <option value="hex">Hex</option>
            <option value="rgb">RGB</option>
          </select>
        </div>

        <div className="cc-muted cc-small">
          Hex: <b>{currentHex}</b> · RGB: <b>{r}, {g}, {b}</b>
        </div>
        {err && <small className="cc-err" role="alert">{err}</small>}

        <div className="cc-modal-foot cc-modal-foot-inline">
          <button type="button" className="cc-btn" onClick={onCancel}>Cancel</button>
          <button
            type="button"
            className="cc-btn cc-btn-primary"
            onClick={() => {
              const hex = hexInput.trim().toUpperCase();
              if (!isHex(hex)) { setErr("Enter a valid hex code like #5A3E99."); return; }
              onSave(hex);
            }}
          >
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}
