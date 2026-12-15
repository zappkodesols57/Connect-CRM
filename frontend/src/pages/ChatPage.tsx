import { useEffect, useRef, useState } from "react";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { toast } from "../components/Toast";
import { Avatar, Empty, Skeleton } from "../components/ui";
import { Header } from "../layout/AppShell";
import { api } from "../lib/api";
import { ago, fmtDate } from "../lib/format";
import { useData } from "../lib/useData";
import type { ChatMsg } from "../lib/types";

/** Team chat — Admin, Manager and Employees only. Clients are completely excluded (API answers 404). */
export default function ChatPage() {
  const me = useMe();
  const { data: channels, reload } = useData(() => api.channels(), []);
  const [active, setActive] = useState<number | null>(null);
  const [msgs, setMsgs] = useState<ChatMsg[] | null>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [showList, setShowList] = useState(true);
  const list = useRef<HTMLDivElement>(null);
  const current = channels?.find((c) => c.id === active) ?? null;

  useEffect(() => { if (!active && channels?.length) setActive(channels[0].id); }, [channels, active]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    setMsgs(null);
    api.messages(active).then((m) => { if (live) { setMsgs(m); api.markRead(active).then(reload); } });
    const poll = setInterval(async () => {
      const last = msgsRef.current?.[msgsRef.current.length - 1]?.createdAt;
      const fresh = await api.messages(active, last).catch(() => []);
      if (live && fresh.length) { setMsgs((m) => [...(m ?? []), ...fresh.filter((f) => !m?.some((x) => x.id === f.id))]); api.markRead(active); }
    }, 5000);
    return () => { live = false; clearInterval(poll); };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const msgsRef = useRef(msgs);
  msgsRef.current = msgs;
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [msgs?.length]);

  async function send() {
    if (!active || (!text.trim() && !file)) return;
    try {
      const m = await api.send(active, text.trim(), file);
      setMsgs((x) => [...(x ?? []), m]);
      setText(""); setFile(null);
    } catch (e) { toast((e as Error).message, "error"); }
  }

  return (
    <>
      <Header crumb="Internal" title="Team chat" />
      <div className="cc-content ch-wrap">
        <div className={`cc-card ch${showList ? " ch-list-open" : ""}`}>
          <nav className="ch-channels" aria-label="Channels">
            <div className="ch-note"><Icon name="lock" size={14} />Internal — clients never see this</div>
            {!channels ? <Skeleton rows={4} /> : (["general", "client", "dm"] as const).map((kind) => {
              const rows = channels.filter((c) => c.kind === kind);
              if (!rows.length) return null;
              return (
                <div key={kind}>
                  <h3>{kind === "general" ? "Team" : kind === "client" ? "Clients" : "Direct messages"}</h3>
                  {rows.map((c) => (
                    <button key={c.id} className={`ch-channel${c.id === active ? " is-active" : ""}`} aria-current={c.id === active ? "true" : undefined} onClick={() => { setActive(c.id); setShowList(false); }}>
                      {c.kind === "dm" ? <Icon name="user" size={15} /> : c.color ? <span className="ch-dot" style={{ background: c.color }} /> : <Icon name="hash" size={15} />}
                      <span>{c.name}</span>{c.unread > 0 && <span className="cc-nav-count">{c.unread}</span>}
                    </button>
                  ))}
                </div>
              );
            })}
          </nav>
          <section className="ch-room" aria-label={current ? `#${current.name}` : "Messages"}>
            <div className="ch-room-head">
              <button className="cc-icon-btn cc-ghost ch-back" aria-label="Channels" onClick={() => setShowList(true)}><Icon name="left" /></button>
              <b>{current ? (current.kind === "dm" ? current.name : `#${current.name}`) : "…"}</b>
            </div>
            <div className="ch-messages" ref={list}>
              {!msgs ? <Skeleton rows={4} /> : !msgs.length ? <Empty title="No messages yet">Say hello 👋</Empty> : msgs.map((m, i) => {
                const newDay = i === 0 || msgs[i - 1].createdAt.slice(0, 10) !== m.createdAt.slice(0, 10);
                return (
                  <div key={m.id}>
                    {newDay && <div className="tm-sys">{fmtDate(m.createdAt, { weekday: "short", day: "numeric", month: "short" })}</div>}
                    <div className={`ch-msg${m.author?.id === me.id ? " is-mine" : ""}`}>
                      {m.author && <Avatar u={m.author} size={30} />}
                      <div><div className="tm-c-meta"><b>{m.author?.name ?? "System"}</b>{ago(m.createdAt)}</div>
                        <div className="tm-c-text">{m.body}</div>
                        {m.attachment && <a className="tm-c-file" href={m.attachment.url} target="_blank" rel="noopener noreferrer"><i>FILE</i>{m.attachment.name}</a>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="tm-composer ch-composer">
              <label className="cc-sr-only" htmlFor="ch-text">Message</label>
              <textarea id="ch-text" rows={2} value={text} placeholder={current ? `Message ${current.kind === "dm" ? current.name : "#" + current.name}` : ""} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
              <div className="tm-composer-bar">
                <label className="cc-icon-btn cc-ghost" aria-label="Attach file"><Icon name="clip" size={16} /><input type="file" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
                {file && <span className="cc-tag">{file.name}<button aria-label="Remove file" onClick={() => setFile(null)}>×</button></span>}
                <span className="cc-spacer" />
                <button className="cc-btn cc-btn-primary cc-btn-sm" disabled={!text.trim() && !file} onClick={send}><Icon name="send" size={14} />Send</button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
