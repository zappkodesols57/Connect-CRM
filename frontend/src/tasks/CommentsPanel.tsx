import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { toast } from "../components/Toast";
import { Avatar } from "../components/ui";
import { api } from "../lib/api";
import { STAGE } from "../lib/constants";
import { ago, fmtDateTime, fmtDayLabel } from "../lib/format";
import { COMMENTS_CHANGED } from "../lib/useLive";
import type { Comment, Media, TaskDetail, TaskEvent, TeamUser } from "../lib/types";

/** Right panel of the task modal: internal comments (separate from team chat) + activity. */
export function CommentsPanel({ task, events, forcedTab }: { task: TaskDetail; events: TaskEvent[]; forcedTab?: "comments" | "activity" }) {
  const me = useMe();
  const [internalTab, setInternalTab] = useState<"comments" | "activity">("comments");
  const [showEmoji, setShowEmoji] = useState(false);
  const EMOJIS = ["👍", "❤️", "🔥", "🎉", "✅", "👀", "🙌", "💡"];
  const tab = forcedTab ?? internalTab;
  const setTab = setInternalTab;
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Media[]>([]);
  const [mentions, setMentions] = useState<TeamUser[]>([]);
  const [people, setPeople] = useState<TeamUser[]>([]);
  const [picker, setPicker] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ c: Comment; draft: string; draftMentions: TeamUser[] } | null>(null); // draft = unsent comment to put back afterwards
  const sendLock = useRef(false); // blocks a 2nd click / Ctrl+Enter before the button is redrawn as disabled
  const [active, setActive] = useState(0);
  const thread = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let live = true;
    const load = () => api.comments(task.id).then((c) => live && setList(c), () => live && setList((l) => l ?? []));
    load();
    window.addEventListener(COMMENTS_CHANGED, load);
    api.users({ client: task.client.id }).then((u) => live && setPeople(u), () => undefined);
    return () => { live = false; window.removeEventListener(COMMENTS_CHANGED, load); };
  }, [task.id, task.client.id]);
  useEffect(() => { thread.current?.scrollTo({ top: thread.current.scrollHeight }); }, [list?.length, tab]);

  function onType(v: string) {
    setText(v);
    const m = /@([\w ]{0,20})$/.exec(v.slice(0, box.current?.selectionStart ?? v.length));
    setPicker(m ? m[1].toLowerCase() : null);
    setActive(0);
  }
  function mention(u: TeamUser) {
    const at = box.current?.selectionStart ?? text.length;
    setText(text.slice(0, at).replace(/@([\w ]{0,20})$/, `@${u.name} `) + text.slice(at));
    setMentions((m) => (m.some((x) => x.id === u.id) ? m : [...m, u]));
    setPicker(null);
    box.current?.focus();
  }
  async function attach(fl: FileList | null) {
    if (!fl) return;
    try { for (const f of [...fl]) { const m = await api.upload(task.id, f, "comment"); setFiles((x) => [...x, m]); } } catch (e) { toast((e as Error).message, "error"); }
  }
  async function send() {
    if (sendLock.current || (!text.trim() && !(editing ? editing.c.attachments.length : files.length))) return;
    sendLock.current = true;
    setBusy(true);
    try {
      if (editing) {
        const c = await api.editComment(editing.c.id, text.trim(), mentions.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id));
        setList((l) => l?.map((x) => (x.id === c.id ? c : x)) ?? l);
        stopEditing();
        return;
      }
      const c = await api.addComment(task.id, { body: text.trim(), mediaIds: files.map((f) => f.id), mentions: mentions.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id) });
      setList((l) => [...(l ?? []).filter((x) => x.id !== c.id), c]); // a live update may have brought it already
      setText(""); setFiles([]); setMentions([]);
    } catch (e) { toast((e as Error).message, "error"); }
    finally { sendLock.current = false; setBusy(false); }
  }
  function startEditing(c: Comment) {
    setEditing((e) => ({ c, draft: e ? e.draft : text, draftMentions: e ? e.draftMentions : mentions }));
    setText(c.body);
    setMentions(people.filter((p) => c.mentions.includes(p.id)));
    setPicker(null);
    box.current?.focus();
  }
  function stopEditing() {
    if (!editing) return;
    setText(editing.draft); setMentions(editing.draftMentions); setPicker(null);
    setEditing(null);
  }
  async function remove(c: Comment) {
    try { const n = await api.deleteComment(c.id); setList((l) => l?.map((x) => (x.id === c.id ? n : x)) ?? l); if (editing?.c.id === c.id) stopEditing(); } catch (e) { toast((e as Error).message, "error"); }
  }

  // names where any word starts with the typed letters, A–Z
  const options = picker !== null ? people.filter((p) => p.id !== me.id && ` ${p.name.toLowerCase()}`.includes(` ${picker}`)).sort((a, b) => a.name.localeCompare(b.name)) : [];
  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); return; }
    if (e.key === "Escape" && editing && picker === null) { e.stopPropagation(); stopEditing(); return; }
    if (!options.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); mention(options[Math.min(active, options.length - 1)]); }
    else if (e.key === "Escape") { e.stopPropagation(); setPicker(null); }
  }
  // merge stage changes into the thread as system lines
  const sys = events.filter((e) => e.toStage && e.fromStage !== e.toStage && e.action !== "import").map((e) => ({ at: e.at, id: `e${e.id}`, text: `${e.actor?.name ?? "System"} → ${STAGE[e.toStage as keyof typeof STAGE]?.label ?? e.toStage}` }));
  const merged: { at: string; node: ReactNode; key: string }[] = [
    ...(list ?? []).map((c) => ({ at: c.createdAt, key: `c${c.id}`, node: <CommentRow key={c.id} c={c} mine={c.author?.id === me.id} onEdit={() => startEditing(c)} onDelete={() => remove(c)} /> })),
    ...sys.map((s) => ({ at: s.at, key: s.id, node: <div key={s.id} className="tm-sys">{s.text} · {fmtDayLabel(s.at)}</div> }))
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="tm-side-inner">
      {!forcedTab && (
        <div className="tm-side-head">
          <div className="tm-tabs" role="tablist">
            <button role="tab" aria-selected={tab === "comments"} className={tab === "comments" ? "on" : ""} onClick={() => setTab("comments")}>Comments{list ? ` (${list.filter((c) => !c.deleted).length})` : ""}</button>
            <button role="tab" aria-selected={tab === "activity"} className={tab === "activity" ? "on" : ""} onClick={() => setTab("activity")}>Activity</button>
          </div>
        </div>
      )}
      <div className="tm-thread" ref={thread}>
        {tab === "comments" ? (
          !list ? <span className="cc-muted">Loading…</span> : merged.length ? merged.map((x) => x.node) : <span className="cc-faint">No comments yet. Start the conversation.</span>
        ) : (
          <div className="tm-act-list">
            {[...events].reverse().map((e) => {
              const actionMap: Record<string, string> = {
                import: "imported from calendar",
                assign: "assigned",
                start: "started",
                submit: "submitted",
                auto: "moved to",
                approve: "approved",
                client_approve: "approved as client",
                send_to_client: "sent to client",
                posted: "posted",
              };
              const verb = actionMap[e.action] ?? e.action.replace(/_/g, " ");
              const stageName = e.toStage && e.toStage !== e.fromStage ? STAGE[e.toStage as keyof typeof STAGE]?.label : null;
              return (
                <div key={e.id} className="tm-activity">
                  {e.actor ? <Avatar u={e.actor} size={28} /> : <span className="tm-sys-dot" />}
                  <div className="tm-act-body">
                    <div className="tm-act-line">
                      <b>{e.actor?.name ?? "System"}</b> {verb}
                      {stageName && <> → <span className="tm-act-chip">{stageName}</span></>}
                    </div>
                    {e.note && <div className="tm-act-note">{e.note}</div>}
                    <small className="tm-act-time">{fmtDateTime(e.at)}</small>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {tab === "comments" && (
        <div className="cmp-wrap">
          {options.length > 0 && (
            <ul className="tm-mentions" role="listbox" aria-label="Mention someone">
              {options.map((u, i) => <li key={u.id} role="option" aria-selected={i === active}><button type="button" className={i === active ? "is-active" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => mention(u)}><Avatar u={u} size={20} />{u.name}<small>{u.designation ?? u.role}</small></button></li>)}
            </ul>
          )}
          <div className="cmp">
            {editing && <div className="ch-editing" role="status"><Icon name="edit" size={14} /><span>Editing your comment</span><button type="button" className="cc-link-btn" onClick={stopEditing}>Cancel</button></div>}
            <label htmlFor="cmp-input" className="cc-sr-only">Comment</label>
            <textarea
              id="cmp-input"
              ref={box}
              className="cmp-input"
              placeholder="Write a comment… use @ to mention"
              value={text}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={onKey}
              data-gramm="false" data-gramm_editor="false" data-enable-grammarly="false"
            />
            {files.length > 0 && !editing && <div className="tm-files">{files.map((f) => <span key={f.id} className="cc-tag">{f.name}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))}>×</button></span>)}</div>}
            <div className="cmp-bar">
              {!editing && <label className="cmp-icon" aria-label="Attach file" title="Attach"><Icon name="clip" size={18} /><input type="file" multiple hidden onChange={(e) => attach(e.target.files)} /></label>}
              <button type="button" className="cmp-icon" aria-label="Mention someone" onClick={() => { onType(text + (text.endsWith(" ") || !text ? "@" : " @")); box.current?.focus(); }}>@</button>
              <button type="button" className="cmp-icon" aria-label="Add emoji" onClick={() => setShowEmoji((s) => !s)}>😊</button>
              <span className="cmp-spacer" />
              <span className="cmp-hint">Ctrl + Enter</span>
              <button type="button" className="cmp-send" disabled={busy || (!text.trim() && !(editing ? editing.c.attachments.length : files.length))} onClick={send}>{editing ? "Save" : "Comment"}</button>
            </div>
            {showEmoji && (
              <div style={{ display: "flex", gap: 6, padding: "4px 10px 8px", flexWrap: "wrap" }}>
                {EMOJIS.map((em) => (
                  <button key={em} type="button" style={{ border: 0, background: "#F9FAFB", borderRadius: 6, padding: "2px 6px", cursor: "pointer", fontSize: 16 }} onClick={() => { onType(text + em); setShowEmoji(false); box.current?.focus(); }}>{em}</button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const canEdit15m = (iso: string) => Date.now() - new Date(iso).getTime() <= 15 * 60 * 1000;

function CommentRow({ c, mine, onEdit, onDelete }: { c: Comment; mine: boolean; onEdit: () => void; onDelete: () => void }) {
  if (c.deleted) return <div className="tm-c tm-c-deleted">Comment deleted</div>;
  const editable = mine && canEdit15m(c.createdAt);
  // highlight @mentions safely (text only, no HTML)
  const parts = c.body.split(/(@[A-Z][\w]*(?: [A-Z][\w]*)?)/g);
  const replyTo = () => {
    const el = document.getElementById("cmp-input") as HTMLTextAreaElement | null;
    if (el) {
      const prefix = `@${c.author?.name ?? "Someone"} `;
      el.focus();
      el.setRangeText(prefix, el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, "end");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };
  return (
    <div className={`tm-c${mine ? " is-mine" : ""}`} data-editable={editable ? "true" : "false"}>
      {c.author && !mine && <Avatar u={c.author} size={30} />}
      <div className="tm-c-body">
        <div className="tm-c-meta"><b>{mine ? "You" : c.author?.name ?? "Someone"}</b>{ago(c.createdAt)}{c.edited ? " · edited" : ""}</div>
        <div className="tm-c-text">{parts.map((p, i) => (p.startsWith("@") ? <span key={i} className="tm-mention">{p}</span> : p))}</div>
        {c.attachments.map((a) => <a key={a.id} className="tm-c-file" href={a.url} target="_blank" rel="noopener noreferrer"><i>{a.kind === "image" ? "IMG" : a.kind === "video" ? "VID" : "FILE"}</i>{a.name}</a>)}
        <div className="tm-c-actions" style={{ display: "flex", gap: 10 }}>
          <button type="button" className="cc-link-btn" onClick={replyTo}>Reply</button>
          {editable && <button type="button" className="cc-link-btn" onClick={onEdit}>Edit</button>}
          {mine && <button type="button" className="cc-link-btn" onClick={onDelete}>Delete</button>}
        </div>
      </div>
    </div>
  );
}
