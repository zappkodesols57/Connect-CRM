import { useEffect, useRef, useState } from "react";
import { Icon } from "../components/Icon";
import { Modal } from "../components/Modal";
import { toast } from "../components/Toast";
import { PlatformBadge, StagePill } from "../components/ui";
import { useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { MONTHS, PLATFORM, typeLabel } from "../lib/constants";
import { fmtDate, monthKey } from "../lib/format";
import { refreshAll } from "../lib/http";
import type { ImportPreview, Platform } from "../lib/types";

/**
 * Upload a client's monthly Excel calendar. The server parses it (dry run) and shows a preview;
 * "Import" saves it as tasks. Re-importing a month replaces that month's imported tasks.
 */
export function ImportCalendarModal({ clientId, month, onClose, onDone }: {
  clientId?: number | "new"; month?: string; onClose: () => void; onDone: (clientId: number, month: string) => void;
}) {
  const { clients } = useShell();
  const now = new Date();
  const [initY, initM] = month ? month.split("-").map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const [client, setClient] = useState<string>(clientId === "new" ? "__new__" : clientId ? String(clientId) : clients[0] ? String(clients[0].id) : "__new__");
  const [newName, setNewName] = useState("");
  const [y, setY] = useState(initY);
  const [m, setM] = useState(initM - 1);
  const [platform, setPlatform] = useState<Platform>("ig");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const form = (dry: boolean) => {
    const f = new FormData();
    f.append("file", file!);
    f.append("year", String(y));
    f.append("month", String(m + 1));
    f.append("defaultPlatform", platform);
    if (client === "__new__") f.append("newClientName", newName.trim());
    else f.append("clientId", client);
    if (dry) f.append("dryRun", "1");
    return f;
  };

  // Re-run the preview whenever the file or the target changes
  useEffect(() => {
    if (!file) return;
    let live = true;
    setBusy(true);
    setError(null);
    api.importCalendar(form(true)).then(
      (p) => { if (!live) return; const pv = p as ImportPreview; setPreview(pv); if (client === "__new__" && !newName && pv.suggestedClientName) setNewName(pv.suggestedClientName); },
      (e: Error) => { if (live) { setPreview(null); setError(e.message); } }
    ).finally(() => live && setBusy(false));
    return () => { live = false; };
  }, [file, client, y, m, platform]); // eslint-disable-line react-hooks/exhaustive-deps

  function pick(f: File | undefined) {
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) { setError("Please choose an .xlsx file. Google Sheets: File › Download › Microsoft Excel."); return; }
    if (f.size > 10 * 1024 * 1024) { setError("File is larger than 10 MB."); return; }
    setFile(f);
  }

  async function save() {
    if (client === "__new__" && newName.trim().length < 2) { setError("Enter the new client’s name."); return; }
    setBusy(true);
    setError(null);
    try {
      const r = (await api.importCalendar(form(false))) as { clientId: number; import: { month: string; itemCount: number } };
      toast(`Imported ${r.import.itemCount} items into ${MONTHS[m]} ${y}.`);
      refreshAll();
      onDone(r.clientId, r.import.month);
    } catch (e) {
      const msg = (e as Error).message || "Import failed.";
      setError(msg);
      toast(msg, "error");
      setBusy(false);
    }
  }

  const years = [now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1];
  return (
    <Modal title="Import calendar" onClose={onClose} wide footer={
      <>
        <span className="cc-muted cc-small">{preview ? `${preview.count} items on ${preview.dates} dates → ${MONTHS[m]} ${y}` : "Choose an Excel file to see a preview."}</span>
        <a className="cc-btn cc-btn-sm" href="/api/clients/import-template/" download="zconnect_calendar_template.xlsx">Download template (.xlsx)</a>
        <span className="cc-spacer" />
        <button className="cc-btn" onClick={onClose}>Cancel</button>
        <button className="cc-btn cc-btn-primary" disabled={!preview || !preview.count || preview.skipped.length > 0 || busy} onClick={save}>{busy && preview ? "Importing…" : preview?.replaces ? "Replace & import" : "Import"}</button>
      </>
    }>
      <div className="cc-modal-body">
        <div className="cc-form-grid">
          <label className="cc-field">Client
            <select
              className="cc-select"
              value={client}
              disabled={typeof clientId === "number"}
              style={typeof clientId === "number" ? { backgroundColor: "#F9FAFB", color: "#667085", cursor: "not-allowed", opacity: 0.9 } : undefined}
              onChange={(e) => setClient(e.target.value)}
            >
              {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="__new__">+ New client…</option>
            </select>
          </label>
          {client === "__new__" && (
            <label className="cc-field">New client name<input className="cc-input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Nelson" /></label>
          )}
          <label className="cc-field">Month<select className="cc-select" value={m} onChange={(e) => setM(Number(e.target.value))}>{MONTHS.map((n, i) => <option key={n} value={i}>{n}</option>)}</select></label>
          <label className="cc-field">Year<select className="cc-select" value={y} onChange={(e) => setY(Number(e.target.value))}>{years.map((v) => <option key={v}>{v}</option>)}</select></label>
          <label className="cc-field">Platform if the sheet has none
            <select className="cc-select" value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>{(Object.keys(PLATFORM) as Platform[]).map((p) => <option key={p} value={p}>{PLATFORM[p].name}</option>)}</select>
          </label>
        </div>

        <div className={`cc-drop${drag ? " is-drag" : ""}`} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}>
          <Icon name="upload" size={22} />
          <div><b>{file ? file.name : "Drop the client’s .xlsx calendar here"}</b><span className="cc-muted">{file ? `${(file.size / 1024).toFixed(0)} KB · ` : ""}Needs the columns Date, Content type and Content. Day, occasion, platform, caption and status are optional.</span></div>
          <button type="button" className="cc-btn" onClick={() => input.current?.click()}>{file ? "Change file" : "Choose file"}</button>
          <input ref={input} id="cc-file" type="file" accept=".xlsx" hidden onChange={(e) => pick(e.target.files?.[0])} />
        </div>

        {error && <div className="cc-alert cc-alert-danger" role="alert">{error}</div>}
        {busy && (
          <div className="cc-alert" role="status" style={{ display: "flex", alignItems: "center", gap: 10, background: "#EEF2FF", color: "#4F46E5", border: "1px solid #C7D2FE" }}>
            <span className="cc-spin" aria-hidden="true" />
            <span>{preview ? "Importing calendar tasks… please wait." : "Reading the file…"}</span>
          </div>
        )}

        {preview && (
          <div className="cc-preview">
            {preview.replaces && (
              <div className="cc-alert cc-alert-warn" role="status">
                {MONTHS[m]} {y} already has a calendar ({preview.replaces.fileName}, {preview.replaces.itemCount} items). Importing will replace those tasks.
              </div>
            )}
            <div className="cc-preview-stats">
              <div><strong>{preview.count}</strong><span>items</span></div>
              <div><strong>{preview.dates}</strong><span>dates</span></div>
              <div><strong>{preview.fixedDates}</strong><span>dates fixed (dd/mm)</span></div>
              <div><strong>{preview.skipped.length}</strong><span>rows to fix</span></div>
            </div>
            {preview.skipped.length > 0 && (
              <div className="cc-alert cc-alert-danger im-errors" role="alert">
                <b>{preview.monthInFile ? `This file is mostly for ${preview.monthInFile}, but ${MONTHS[m]} ${y} is selected. Choose the right month, or fix the dates.` : `This file can’t be imported yet. Fix ${preview.skipped.length === 1 ? "this row" : `these ${preview.skipped.length} rows`} in Excel and choose the file again.`}</b>
                <ul>{preview.skipped.slice(0, 50).map((w, i) => <li key={i}>Row {w.row}: {w.message}</li>)}</ul>
                {preview.skipped.length > 50 && <span>…and {preview.skipped.length - 50} more.</span>}
              </div>
            )}
            {!preview.count && !preview.skipped.length && <div className="cc-alert cc-alert-danger" role="alert">There are no filled rows under the header.</div>}
            {preview.warnings.length > 0 && (
              <details className="cc-notes">
                <summary>{preview.warnings.length === 1 ? "1 note" : `${preview.warnings.length} notes`} about this file</summary>
                <ul>{preview.warnings.map((w, i) => <li key={i}>Row {w.row}: {w.message}</li>)}</ul>
              </details>
            )}
            <div className="cc-table-wrap" tabIndex={0} role="region" aria-label="Preview of imported rows">
              <table className="cc-table cc-table-compact">
                <thead><tr><th>Date</th><th>Platform</th><th>Type</th><th>Title</th><th>Status</th></tr></thead>
                <tbody>
                  {preview.rows.slice(0, 8).map((r) => (
                    <tr key={r.row}>
                      <td>{fmtDate(r.date)}{r.occasion && <span className="cc-tag">{r.occasion}</span>}</td>
                      <td><PlatformBadge p={r.platform} /></td>
                      <td>{typeLabel(r.contentType)}</td>
                      <td className="cc-ellipsis">{r.title}</td>
                      <td><StagePill task={{ stage: r.stage, clientApproved: r.clientApproved }} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {preview.rows.length > 8 && <p className="cc-muted cc-small">…and {preview.count - 8} more.</p>}
          </div>
        )}
        <p className="cc-muted cc-small">Target month: {monthKey(y, m)} · Sheet “Done” = approved & ready to post; empty / “Pending” = task created (needs assignment).</p>
      </div>
    </Modal>
  );
}
