import { useOptimistic, useRef, useState, useTransition, type FormEvent } from "react";
import { formatBytes, safeUrl, timeAgo } from "../lib/format";
import type { Attachment, ChatMessage, NewMessage, Thread, User } from "../types";
import { Avatar, Icon } from "./ui";

function AttachmentView({ a }: { a: Attachment }) {
  if (a.kind === "image" && a.url !== "#") {
    return <a href={safeUrl(a.url)} target="_blank" rel="noopener"><img className="img-thumb" src={safeUrl(a.url)} alt={a.name} loading="lazy" /></a>;
  }
  const ext = (a.name.split(".").pop() || "file").toUpperCase().slice(0, 4);
  const color = ext === "PDF" ? "#B42318" : a.kind === "video" ? "#7A5AF8" : "#475467";
  return (
    <a className="file-card" href={safeUrl(a.url)} target="_blank" rel="noopener" download={a.name}>
      <span className="file-ico" style={{ background: color }}>{ext}</span>
      <span style={{ minWidth: 0 }}>
        <b className="small" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</b>
        <span className="muted small">{formatBytes(a.size)}</span>
      </span>
    </a>
  );
}

export function MessageItem({ m }: { m: ChatMessage & { sending?: boolean } }) {
  if (m.system) return <div className="msg-sys">{m.text}</div>;
  const a = m.author ?? { name: "Unknown", initials: "?", color: "#98A2B3", roleLabel: "" };
  const images = m.attachments.filter((x) => x.kind === "image" && x.url !== "#");
  const files = m.attachments.filter((x) => !images.includes(x));
  return (
    <div className="msg" style={m.sending ? { opacity: 0.6 } : undefined}>
      <Avatar initials={a.initials} color={a.color} />
      <div className="msg-body">
        <div className="msg-meta"><b>{a.name}</b>{a.roleLabel} · <time dateTime={m.createdAt}>{m.sending ? "sending…" : timeAgo(m.createdAt)}</time></div>
        {m.text && <div className="msg-text">{m.text}</div>}
        {images.length > 0 && <div className="img-row">{images.map((x) => <AttachmentView key={x.id + x.name} a={x} />)}</div>}
        {files.map((x) => <AttachmentView key={x.id + x.name} a={x} />)}
        {m.link && (
          <a className="file-card" href={safeUrl(m.link)} target="_blank" rel="noopener">
            <span style={{ minWidth: 0 }}><b className="small" style={{ display: "block", color: "var(--ink)" }}>Link</b>
              <span className="muted small" style={{ overflowWrap: "anywhere" }}>{m.link}</span></span>
          </a>
        )}
      </div>
    </div>
  );
}

const ACCEPT = { image: "image/*", video: "video/*", file: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip" };

interface ComposerProps {
  thread: Thread;
  user: User;
  messages: ChatMessage[];
  onSend: (msg: NewMessage) => Promise<void>;
  onError: (msg: string) => void;
}

/** Message list + composer. New messages appear instantly via React 19 useOptimistic. */
export function ChatThread({ thread, user, messages, onSend, onError }: ComposerProps) {
  const [text, setText] = useState("");
  const [link, setLink] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [isPending, startTransition] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const [optimistic, addOptimistic] = useOptimistic(messages, (list: ChatMessage[], m: ChatMessage) => [...list, m]);

  function pick(kind: keyof typeof ACCEPT) {
    if (!fileInput.current) return;
    fileInput.current.accept = ACCEPT[kind];
    fileInput.current.click();
  }

  function submit(e?: FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    let url = link.trim();
    if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
    if (!body && !files.length && !url) return;
    const outgoing: NewMessage = { thread, text: body, link: url || undefined, files };
    startTransition(async () => {
      addOptimistic({
        id: -Date.now(), thread, system: false, text: body, link: url || null, createdAt: new Date().toISOString(),
        author: { name: user.name, initials: user.initials, color: user.color, roleLabel: user.roleLabel },
        attachments: files.map((f, i) => ({ id: -i, name: f.name, size: f.size, url: URL.createObjectURL(f), kind: f.type.startsWith("image/") ? "image" : f.type.startsWith("video/") ? "video" : "file" }))
      });
      setText(""); setLink(""); setShowLink(false); setFiles([]);
      try { await onSend(outgoing); } catch { onError("Message not sent — try again"); setText(body); }
    });
  }

  return (
    <>
      <div className="chat-body" aria-live="polite" ref={(el) => { if (el) el.scrollTop = el.scrollHeight; }}>
        {optimistic.length ? optimistic.map((m) => <MessageItem key={m.id} m={{ ...m, sending: m.id < 0 }} />) : <p className="small muted">No messages yet.</p>}
      </div>
      <form className="chat-compose" onSubmit={submit}>
        {files.length > 0 && (
          <div className="attach-list">
            {files.map((f, i) => (
              <span className="attach-pill" key={f.name + i}>{f.name}
                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((fs) => fs.filter((_, j) => j !== i))}>×</button>
              </span>
            ))}
          </div>
        )}
        {showLink && (
          <label><span className="sr-only">Link</span>
            <input className="input" type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a link (https://…)" autoFocus />
          </label>
        )}
        <label><span className="sr-only">Message</span>
          <textarea ref={textRef} className="input" rows={2} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            placeholder={thread === "team" ? "Message the team… use @ to mention" : "Reply to the client…"} />
        </label>
        <input ref={fileInput} type="file" multiple className="sr-only" tabIndex={-1}
          onChange={(e) => { setFiles((fs) => [...fs, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }} />
        <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
          <button type="button" className="btn icon-btn" aria-label="Attach image" onClick={() => pick("image")}><Icon name="image" /></button>
          <button type="button" className="btn icon-btn" aria-label="Attach video" onClick={() => pick("video")}><Icon name="video" /></button>
          <button type="button" className="btn icon-btn" aria-label="Attach PDF or file" onClick={() => pick("file")}><Icon name="file" /></button>
          <button type="button" className="btn icon-btn" aria-label="Add link" aria-pressed={showLink} onClick={() => setShowLink((s) => !s)}><Icon name="link" /></button>
          <button type="button" className="btn icon-btn" aria-label="Mention someone" onClick={() => { setText((t) => t + (t && !t.endsWith(" ") ? " @" : "@")); textRef.current?.focus(); }}>@</button>
          <span className="spacer" />
          <button className="btn btn-primary" type="submit" disabled={isPending}>Send</button>
        </div>
      </form>
    </>
  );
}
