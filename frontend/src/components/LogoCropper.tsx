import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";

const BOX = 280; // preview size on screen
const OUT = 512; // size of the saved square logo

/** Square crop for a client logo: drag to move, slider to zoom. Zoomed fully out, the whole logo fits. */
export function LogoCropper({ file, onCancel, onDone }: { file: File; onCancel: () => void; onDone: (f: File) => void }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  const img = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // offset of the image centre from the box centre
  const [error, setError] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onCancel]);

  const fit = size ? BOX / Math.max(size.w, size.h) : 1;
  const w = (size?.w ?? 0) * fit * zoom, h = (size?.h ?? 0) * fit * zoom;
  const limit = (v: number, side: number) => { const max = Math.abs(side - BOX) / 2; return Math.max(-max, Math.min(max, v)); };
  const x = limit(pos.x, w), y = limit(pos.y, h);

  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    setPos({ x: x + e.clientX - drag.current.x, y: y + e.clientY - drag.current.y });
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const arrows: Record<string, [number, number]> = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] };

  function save() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = OUT;
    const k = OUT / BOX;
    const ctx = canvas.getContext("2d");
    if (!ctx || !img.current) return;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img.current, ((BOX - w) / 2 + x) * k, ((BOX - h) / 2 + y) * k, w * k, h * k);
    canvas.toBlob((b) => {
      if (b) onDone(new File([b], `${file.name.replace(/\.[^.]+$/, "") || "logo"}.png`, { type: "image/png" }));
      else setError("This image could not be cropped. Try another file.");
    }, "image/png");
  }

  return (
    <div className="cc-modal-overlay">
      <div className="cc-modal lc-modal" role="dialog" aria-modal="true" aria-labelledby="lc-title">
        <h2 id="lc-title">Crop logo</h2>
        <div className="lc-box" style={{ width: BOX, height: BOX }} tabIndex={0} role="group" aria-label="Logo position. Drag, or use the arrow keys."
          onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
          onKeyDown={(e) => { const a = arrows[e.key]; if (a) { e.preventDefault(); setPos({ x: x + a[0], y: y + a[1] }); } }}>
          <img ref={img} src={url} alt="" draggable={false} style={{ width: w, height: h, transform: `translate(${(BOX - w) / 2 + x}px, ${(BOX - h) / 2 + y}px)` }}
            onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} onError={() => setError("This file is not an image that can be opened.")} />
        </div>
        <label className="lc-zoom">Zoom
          <input type="range" min={1} max={4} step={0.01} value={zoom} autoFocus onChange={(e) => setZoom(Number(e.target.value))} />
        </label>
        {error ? <p className="cc-err cc-small" role="alert">{error}</p> : <p className="cc-muted cc-small">Drag the logo to position it.</p>}
        <div className="form-actions">
          <button type="button" className="cc-btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="cc-btn cc-btn-primary" disabled={!size || !!error} onClick={save}>Use logo</button>
        </div>
      </div>
    </div>
  );
}
