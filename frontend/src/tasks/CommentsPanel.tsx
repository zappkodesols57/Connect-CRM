import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { toast } from "../components/Toast";
import { Avatar } from "../components/ui";
import { api } from "../lib/api";
import { STAGE } from "../lib/constants";
import { ago, fmtDateTime } from "../lib/format";
import type { Comment, Media, TaskDetail, TaskEvent, TeamUser } from "../lib/types";

/** Right panel of the task modal: internal comments (separate from team chat) + activity. */
export function CommentsPanel({ task, events }: { task: TaskDetail; events: TaskEvent[] }) {
  const me = useMe();
  const [tab, setTab] = useState<"comments" | "activity">("comments");
  const [list, setList] = useState<Comment[] | null>(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Media[]>([]);
  const [mentions, setMentions] = useState<TeamUser[]>([]);
  const [people, setPeople] = useState<TeamUser[]>([]);
  const [picker, setPicker] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let live = true;
    const load = () => api.comments(task.id).then((c) => live && setList(c), () => live && setList([]));
    load();
    const t = setInterval(load, 15000); // light polling so a second browser sees new comments
    api.users({ client: task.client.id }).then((u) => live && setPeople(u), () => undefined);
    return () => { live = false; clearInterval(t); };
  }, [task.id, task.client.id]);
  useEffect(() => { thread.current?.scrollTo({ top: thread.current.scrollHeight }); }, [list?.length, tab]);

  function onType(v: string) {
    setText(v);
    const m = /@([\w ]{0,20})$/.exec(v.slice(0, box.current?.selectionStart ?? v.length));
    setPicker(m ? m[1].toLowerCase() : null);
  }
  function mention(u: TeamUser) {
    setText((t) => t.replace(/@([\w ]{0,20})$/, `@${u.name} `));
    setMentions((m) => (m.some((x) => x.id === u.id) ? m : [...m, u]));
    setPicker(null);
    box.current?.focus();
  }
  async function attach(fl: FileList | null) {
    if (!fl) return;
    try { for (const f of [...fl]) { const m = await api.upload(task.id, f, "comment"); setFiles((x) => [...x, m]); } } catch (e) { toast((e as Error).message, "error"); }
  }
  async function send() {
    if (!text.trim() && !files.length) return;
    setBusy(true);
    try {
      const c = await api.addComment(task.id, { body: text.trim(), mediaIds: files.map((f) => f.id), mentions: mentions.filter((m) => text.includes(`@${m.name}`)).map((m) => m.id) });
      setList((l) => [...(l ?? []), c]);
      setText(""); setFiles([]); setMentions([]);
    } catch (e) { toast((e as Error).message, "error"); }
    setBusy(false);
  }
  async function remove(c: Comment) {
    try { const n = await api.deleteComment(c.id); setList((l) => l?.map((x) => (x.id === c.id ? n : x)) ?? l); } catch (e) { toast((e as Error).message, "error"); }
  }

  const options = picker !== null ? people.filter((p) => p.id !== me.id && p.name.toLowerCase().includes(picker)).slice(0, 6) : [];
  // merge stage changes into the thread as system lines
  const sys = events.filter((e) => e.toStage && e.fromStage !== e.toStage && e.action !== "import").map((e) => ({ at: e.at, id: `e${e.id}`, text: `${e.actor?.name ?? "System"} → ${STAGE[e.toStage as keyof typeof STAGE]?.label ?? e.toStage}` }));
  const merged: { at: string; node: ReactNode; key: string }[] = [
    ...(list ?? []).map((c) => ({ at: c.createdAt, key: `c${c.id}`, node: <CommentRow key={c.id} c={c} mine={c.author?.id === me.id} onDelete={() => remove(c)} /> })),
    ...sys.map((s) => ({ at: s.at, key: s.id, node: <div key={s.id} className="tm-sys">{s.text} · {fmtDateTime(s.at)}</div> }))
  ].sort((a, b) => a.at.localeCompare(b.at));

  return (
    <div className="tm-side-inner">
      <div className="tm-side-head">
        <div className="tm-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "comments"} className={tab === "comments" ? "on" : ""} onClick={() => setTab("comments")}>Comments{list ? ` (${list.filter((c) => !c.deleted).length})` : ""}</button>
          <button role="tab" aria-selected={tab === "activity"} className={tab === "activity" ? "on" : ""} onClick={() => setTab("activity")}>Activity</button>
        </div>
        {tab === "comments" && <div className="tm-internal"><Icon name="lock" size={14} />Internal — clients never see task comments</div>}
      </div>
      <div className="tm-thread" ref={thread}>
        {tab === "comments" ? (
          !list ? <span className="cc-muted">Loading…</span> : merged.length ? merged.map((x) => x.node) : <span className="cc-faint">No comments yet. Start the conversation.</span>
        ) : (
          [...events].reverse().map((e) => (
            <div key={e.id} className="tm-activity">
              {e.actor ? <Avatar u={e.actor} size={22} /> : <span className="tm-sys-dot" />}
              <div><b>{e.actor?.name ?? "System"}</b> {e.action.replace(/_/g, " ")}{e.toStage && e.toStage !== e.fromStage ? ` → ${STAGE[e.toStage as keyof typeof STAGE]?.label}` : ""}{e.note ? `: ${e.note}` : ""}<small>{fmtDateTime(e.at)}</small></div>
            </div>
          ))
        )}
      </div>
      {tab === "comments" && (
        <div className="tm-composer">
          {options.length > 0 && (
            <ul className="tm-mentions" role="listbox" aria-label="Mention someone">
              {options.map((u) => <li key={u.id}><button type="button" onClick={() => mention(u)}><Avatar u={u} size={20} />{u.name}<small>{u.designation ?? u.role}</small></button></li>)}
            </ul>
          )}
          <label className="cc-sr-only" htmlFor="tm-comment">Write a comment</label>
          <textarea id="tm-comment" ref={box} rows={2} placeholder="Write a comment… use @ to mention" value={text} onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !options.length) { e.preventDefault(); send(); } }} />
          {files.length > 0 && <div className="tm-files">{files.map((f) => <span key={f.id} className="cc-tag">{f.name}<button aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((y) => y.id !== f.id))}>×</button></span>)}</div>}
          <div className="tm-composer-bar">
            <label className="cc-icon-btn cc-ghost" aria-label="Attach file" title="Attach"><Icon name="clip" size={16} /><input type="file" multiple hidden onChange={(e) => attach(e.target.files)} /></label>
            <button type="button" className="cc-icon-btn cc-ghost" aria-label="Mention someone" onClick={() => { onType(text + (text.endsWith(" ") || !text ? "@" : " @")); box.current?.focus(); }}>@</button>
            <span className="cc-spacer" />
            <button className="cc-btn cc-btn-primary cc-btn-sm" disabled={busy || (!text.trim() && !files.length)} onClick={send}>Comment</button>
          </div>
        </div>
      )}
    </div>
  );
}

function CommentRow({ c, mine, onDelete }: { c: Comment; mine: boolean; onDelete: () => void }) {
  if (c.deleted) return <div className="tm-c tm-c-deleted">Comment deleted</div>;
  // highlight @mentions safely (text only, no HTML)
  const parts = c.body.split(/(@[A-Z][\w]*(?: [A-Z][\w]*)?)/g);
  return (
    <div className="tm-c">
      {c.author && <Avatar u={c.author} size={30} />}
      <div className="tm-c-body">
        <div className="tm-c-meta"><b>{c.author?.name ?? "Someone"}</b>{ago(c.createdAt)}{c.edited ? " · edited" : ""}</div>
        <div className="tm-c-text">{parts.map((p, i) => (p.startsWith("@") ? <span key={i} className="tm-mention">{p}</span> : p))}</div>
        {c.attachments.map((a) => <a key={a.id} className="tm-c-file" href={a.url} target="_blank" rel="noopener noreferrer"><i>{a.kind === "image" ? "IMG" : a.kind === "video" ? "VID" : "FILE"}</i>{a.name}</a>)}
        {mine && <div className="tm-c-actions"><button className="cc-link-btn" onClick={onDelete}>Delete</button></div>}
      </div>
    </div>
  );
}
