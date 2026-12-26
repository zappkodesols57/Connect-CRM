import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router";
import { useMe } from "../auth/AuthContext";
import { Icon } from "../components/Icon";
import { Modal } from "../components/Modal";
import { toast } from "../components/Toast";
import { Avatar, Empty, Skeleton } from "../components/ui";
import { Header, useShell } from "../layout/AppShell";
import { api } from "../lib/api";
import { UPLOAD_LIMIT_TEXT } from "../lib/constants";
import { ago, fmtDateTime, fmtDayLabel } from "../lib/format";
import { useData } from "../lib/useData";
import type { ChatMsg, TeamUser } from "../lib/types";

const EDIT_MS = 15 * 60 * 1000; // the server has the same limit (backend/chat/views.py)

/** Team chat — Admin, Manager and Employees only. Clients are completely excluded (API answers 404). */
export default function ChatPage() {
  const me = useMe();
  const { data: channels, reload } = useData(() => api.channels(), []);
  const { data: teamUsersData } = useData(() => api.users(), []);
  const teamUsers = teamUsersData ?? [];
  const [params] = useSearchParams();
  const wanted = Number(params.get("channel")) || null; // opened from a search result
  const wantedClient = Number(params.get("client")) || null; // opened from a client page
  const [active, setActive] = useState<number | null>(wanted);
  useEffect(() => { if (wanted) setActive(wanted); }, [wanted]);
  const [msgs, setMsgs] = useState<ChatMsg[] | null>(null);
  const { clients } = useShell();
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const sendLock = useRef(false); // blocks a 2nd click / Enter before React re-renders the disabled button
  const [editing, setEditing] = useState<{ msg: ChatMsg; draft: string } | null>(null); // draft = unsent text to put back afterwards
  const [deleting, setDeleting] = useState<ChatMsg | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMsg | null>(null);
  const [removing, setRemoving] = useState(false);
  const changes = useRef(0); // goes up on every send / edit / delete, so an older poll answer can't undo it on screen
  const [showEmoji, setShowEmoji] = useState(false);
  const [menuId, setMenuId] = useState<number | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  useEffect(() => {
    if (menuId === null && !showEmoji) return;
    const close = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.closest("[data-chat-menu]")) setMenuId(null);
      if (!el?.closest("[data-emoji-menu]")) setShowEmoji(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenuId(null); setShowEmoji(false); } };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", onKey); };
  }, [menuId, showEmoji]);
  const [emojiTab, setEmojiTab] = useState<"all" | "emoji" | "stickers">("all");
  const [emojiSearch, setEmojiSearch] = useState("");
  const EMOJI_LIST = [
    { em: "👍", k: "thumbs up like ok" }, { em: "❤️", k: "heart love" }, { em: "😂", k: "laugh lol" },
    { em: "😉", k: "wink" }, { em: "😍", k: "love heart eyes" }, { em: "😎", k: "cool sunglasses" },
    { em: "🙌", k: "hands celebrate" }, { em: "🔥", k: "fire lit" }, { em: "🎉", k: "party celebrate" },
    { em: "😢", k: "sad cry" }, { em: "😮", k: "wow surprised" }, { em: "🙏", k: "please thanks" },
    { em: "✅", k: "done check" }, { em: "👀", k: "eyes look" }, { em: "💡", k: "idea" },
    { em: "🚀", k: "rocket launch" }, { em: "✨", k: "sparkle" }, { em: "👏", k: "clap" },
    { em: "💯", k: "100" }, { em: "😊", k: "smile happy" }, { em: "🤔", k: "think" },
    { em: "🥳", k: "party" }, { em: "📌", k: "pin" }, { em: "📈", k: "growth chart" },
  ];
  const STICKERS = ["🎉 Celebrate!", "🚀 Shipped!", "✅ Approved!", "🔥 On Fire!", "💡 Great Idea!", "👏 Well Done!"];
  const REACT_EMOJIS = ["👍", "❤️", "😂", "😮", "🎉"]; // the server accepts the same list (backend/chat/views.py)
  async function toggleReact(m: ChatMsg, em: string) {
    setMenuId(null);
    changes.current++;
    try {
      const saved = await api.react(m.id, em, !m.reactions.some((r) => r.emoji === em && r.mine));
      setMsgs((x) => x?.map((y) => (y.id === saved.id ? saved : y)) ?? null);
    } catch (e) { toast((e as Error).message, "error"); }
    finally { changes.current++; }
  }
  useEffect(() => {
    api.users().then((list) => setUsers(list.filter((u) => u.isActive && u.role !== "client"))).catch(() => {});
  }, []);

  const mentionMatch = text.match(/(?:^|\s)([@#])([^\s@#]*)$/);
  const mentionKind = mentionMatch?.[1] as "@" | "#" | undefined;
  const mentionQuery = (mentionMatch?.[2] ?? "").toLowerCase();
  const mentionItems = mentionKind === "@"
    ? users.filter((u) => u.name.toLowerCase().includes(mentionQuery) || u.username.toLowerCase().includes(mentionQuery)).slice(0, 6).map((u) => ({ key: `u-${u.id}`, label: u.name, sub: `@${u.username}`, insert: `@${u.username} ` }))
    : mentionKind === "#"
      ? clients.filter((c) => c.name.toLowerCase().includes(mentionQuery)).slice(0, 6).map((c) => ({ key: `c-${c.id}`, label: c.name, sub: "Client", insert: `#${c.name.replace(/\s+/g, "")} ` }))
      : [];

  const pickMention = (insert: string) => {
    setText((prev) => prev.replace(/([@#][^\s@#]*)$/, insert));
  };
  const [showList, setShowList] = useState(!wanted && !wantedClient);
  const list = useRef<HTMLDivElement>(null);
  const current = channels?.find((c) => c.id === active) ?? null;

  useEffect(() => {
    if (!active && channels?.length) setActive((channels.find((c) => wantedClient && c.clientId === wantedClient) ?? channels[0]).id);
  }, [channels, active, wantedClient]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    setMsgs(null);
    setEditing((e) => { if (e) setText(e.draft); return null; });
    api.messages(active).then((m) => { if (live) { setMsgs(m); api.markRead(active).then(reload); } });
    const poll = setInterval(async () => {
      // The whole list, not only newer messages: others' edits and deletes must show up too
      const before = changes.current;
      const fresh = await api.messages(active).catch(() => null);
      if (!live || !fresh || before !== changes.current) return;
      const isNew = fresh.length > 0 && fresh[fresh.length - 1].id > (msgsRef.current?.[msgsRef.current.length - 1]?.id ?? 0);
      setMsgs(fresh);
      if (isNew) api.markRead(active);
    }, 5000);
    return () => { live = false; clearInterval(poll); };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const msgsRef = useRef(msgs);
  msgsRef.current = msgs;
  const newest = msgs?.[msgs.length - 1]?.id ?? 0;
  const newestSeen = useRef(0);
  useEffect(() => {
    if (newest > newestSeen.current || !newest) list.current?.scrollTo({ top: list.current.scrollHeight }); // not after a delete
    newestSeen.current = newest;
  }, [newest]);

  async function send() {
    if (!active || sendLock.current || (!text.trim() && !file && !editing?.msg.attachment)) return;
    sendLock.current = true;
    setSending(true);
    changes.current++;
    try {
      if (editing) {
        const m = await api.editMessage(editing.msg.id, text.trim());
        setMsgs((x) => x?.map((y) => (y.id === m.id ? m : y)) ?? null);
        stopEditing();
        return;
      }
      const m = await api.send(active, text.trim(), file, replyTo?.id);
      setMsgs((x) => (x?.some((y) => y.id === m.id) ? x : [...(x ?? []), m])); // the poll may have added it already
      setText(""); setFile(null); setReplyTo(null);
    } catch (e) { toast((e as Error).message, "error"); }
    finally { changes.current++; sendLock.current = false; setSending(false); }
  }

  function startEditing(m: ChatMsg) {
    setEditing((e) => ({ msg: m, draft: e ? e.draft : text }));
    setText(m.body);
    setMenuId(null);
    document.getElementById("ch-text")?.focus();
  }
  function stopEditing() {
    if (editing) setText(editing.draft);
    setEditing(null);
  }

  async function remove() {
    if (!deleting) return;
    setRemoving(true);
    changes.current++;
    try {
      await api.deleteMessage(deleting.id);
      setMsgs((x) => x?.filter((y) => y.id !== deleting.id) ?? null);
      if (editing?.msg.id === deleting.id) stopEditing();
      setDeleting(null);
    } catch (e) { toast((e as Error).message, "error"); }
    finally { changes.current++; setRemoving(false); }
  }

  return (
    <>
      <Header crumb="Internal" title="Team chat" />
      <div className="cc-content ch-wrap">
        <div className={`cc-card ch${showList ? " ch-list-open" : ""}`}>
          <nav className="ch-channels" aria-label="Channels">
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
            {teamUsers.filter((u) => u.id !== me.id).length > 0 && (
              <div>
                <h3>People</h3>
                {teamUsers.filter((u) => u.id !== me.id).map((u) => (
                  <button key={u.id} type="button" className="ch-channel" onClick={async () => {
                    try {
                      const ch = await api.openDm(u.id);
                      reload();
                      setActive(ch.id);
                      setShowList(false);
                    } catch { /* ignore */ }
                  }}>
                    <Avatar u={u} size={20} />
                    <span>{u.name}</span>
                  </button>
                ))}
              </div>
            )}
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
                    {newDay && <div className="tm-sys">{fmtDayLabel(m.createdAt)}</div>}
                    <div className={`ch-msg${m.author?.id === me.id ? " is-mine" : ""}`} style={{ position: "relative" }}>
                      {m.author && <Avatar u={m.author} size={30} />}
                      <div className="ch-bubble">
                        <div className="tm-c-meta" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <b>{m.author?.name ?? "System"}</b>
                          <span>{ago(m.createdAt)}{m.edited && " · edited"}</span>
                          <button type="button" className="cc-icon-btn cc-ghost cc-xs" aria-label="Message actions" onClick={(e) => {
                            if (menuId === m.id) { setMenuId(null); return; }
                            const r = e.currentTarget.getBoundingClientRect();
                            setMenuPos({ left: Math.min(r.left, window.innerWidth - 190), top: Math.min(r.bottom + 4, window.innerHeight - 230) });
                            setMenuId(m.id);
                          }} style={{ marginLeft: "auto" }}><Icon name="more" size={14} /></button>
                        </div>
                        {m.replyTo && (
                          <div style={{ border: "1px solid #EAECF0", borderLeft: "3px solid #5B47D6", background: "#F9FAFB", borderRadius: 8, padding: "6px 10px", marginBottom: 6, fontSize: 12.5 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                              <b style={{ color: "#5B47D6" }}>{m.replyTo.author?.name ?? "User"}</b>
                              {m.replyTo.createdAt && <small className="cc-muted">{fmtDateTime(m.replyTo.createdAt)}</small>}
                            </div>
                            <div style={{ color: "#344054", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 280 }}>{m.replyTo.body || "Attachment"}</div>
                          </div>
                        )}
                        <div className="tm-c-text">{m.body}</div>
                        {m.attachment && <a className="tm-c-file" href={m.attachment.url} target="_blank" rel="noopener noreferrer"><i>FILE</i>{m.attachment.name}</a>}
                        {m.reactions.length > 0 && (
                          <div style={{ display: "flex", gap: 4, marginTop: 4, flexWrap: "wrap" }}>
                            {m.reactions.map((r) => (
                              <button key={r.emoji} type="button" aria-pressed={r.mine} title={r.names.join(", ")} onClick={() => toggleReact(m, r.emoji)} style={{ border: `1px solid ${r.mine ? "#5B47D6" : "#EAECF0"}`, background: r.mine ? "#EEF2FF" : "#fff", borderRadius: 999, padding: "1px 7px", fontSize: 12, cursor: "pointer" }}>{r.emoji} {r.count}</button>
                            ))}
                          </div>
                        )}
                        {menuId === m.id && createPortal(
                          <div data-chat-menu className="cc-card" style={{ position: "fixed", left: menuPos.left, top: menuPos.top, zIndex: 9999, padding: 6, minWidth: 170, boxShadow: "0 12px 24px -6px rgba(16,24,40,.18)" }}>
                            <div style={{ display: "flex", gap: 4, padding: "4px 6px 6px", borderBottom: "1px solid #EAECF0", marginBottom: 4 }}>
                              {REACT_EMOJIS.map((em) => (
                                <button key={em} type="button" aria-label={`React ${em}`} onClick={() => toggleReact(m, em)} style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: 16, padding: 2 }}>{em}</button>
                              ))}
                            </div>
                            <button type="button" className="cc-menu-item" onClick={() => { setReplyTo(m); setMenuId(null); document.getElementById("ch-text")?.focus(); }}>Reply</button>
                            {m.author?.id === me.id && (Date.now() - new Date(m.createdAt).getTime() <= EDIT_MS) && (
                              <button type="button" className="cc-menu-item" onClick={() => startEditing(m)}>Edit</button>
                            )}
                            <button type="button" className="cc-menu-item" onClick={() => { navigator.clipboard?.writeText(m.body); setMenuId(null); }}>Copy</button>
                            {m.author?.id === me.id && (
                              <button type="button" className="cc-menu-item" style={{ color: "#B42318" }} onClick={() => { setDeleting(m); setMenuId(null); }}>Delete</button>
                            )}
                          </div>,
                          document.body
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="tm-composer ch-composer" style={{ position: "relative" }}>
              {replyTo && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "8px 12px", marginBottom: 6, border: "1px solid #EAECF0", borderLeft: "3px solid #5B47D6", background: "#F9FAFB", borderRadius: 8, fontSize: 12.5 }}>
                  <div style={{ overflow: "hidden", flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                      <b style={{ color: "#5B47D6" }}>{replyTo.author?.name ?? "User"}</b>
                      <small className="cc-muted">{fmtDateTime(replyTo.createdAt)}</small>
                    </div>
                    <div style={{ color: "#344054", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{replyTo.body || replyTo.attachment?.name || "Attachment"}</div>
                  </div>
                  <button type="button" className="cc-link-btn" aria-label="Cancel reply" onClick={() => setReplyTo(null)} style={{ fontSize: 18, lineHeight: 1, color: "#667085" }}>×</button>
                </div>
              )}
              {mentionItems.length > 0 && (
                <div className="cc-card" style={{ position: "absolute", bottom: "100%", left: 0, right: 0, marginBottom: 6, padding: 6, zIndex: 20, maxHeight: 200, overflowY: "auto" }}>
                  {mentionItems.map((it) => (
                    <button key={it.key} type="button" className="cc-menu-item" style={{ width: "100%", justifyContent: "space-between" }} onClick={() => pickMention(it.insert)}>
                      <span>{it.label}</span>
                      <span className="cc-muted cc-small">{it.sub}</span>
                    </button>
                  ))}
                </div>
              )}
              {editing && (
                <div className="ch-editing" role="status"><Icon name="edit" size={14} /><span>Editing your message</span><button type="button" className="cc-link-btn" onClick={stopEditing}>Cancel</button></div>
              )}
              <label className="cc-sr-only" htmlFor="ch-text">Message</label>
              <textarea id="ch-text" rows={1} value={text} placeholder={current ? `Message ${current.kind === "dm" ? current.name : "#" + current.name}` : ""}
                style={{ minHeight: 34, maxHeight: 140, resize: "none", overflowY: "auto", padding: "6px 4px" }}
                onChange={(e) => {
                  setText(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && editing) { stopEditing(); return; }
                  if (e.key === "Tab" && mentionItems.length > 0) { e.preventDefault(); pickMention(mentionItems[0].insert); return; }
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (mentionItems.length > 0) pickMention(mentionItems[0].insert); else send(); }
                }} />
              <div className="tm-composer-bar">
                {!editing && <label className="cc-icon-btn cc-ghost" aria-label={`Attach file. ${UPLOAD_LIMIT_TEXT}`} title={UPLOAD_LIMIT_TEXT}><Icon name="clip" size={16} /><input type="file" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>}
                <button type="button" data-emoji-menu className="cc-icon-btn cc-ghost" aria-label="Add emoji" onClick={() => setShowEmoji((s) => !s)}>😊</button>
                {file && !editing && <span className="cc-tag">{file.name}<button aria-label="Remove file" onClick={() => setFile(null)}>×</button></span>}
                {!file && !editing && <small className="cc-muted">{UPLOAD_LIMIT_TEXT}</small>}
                <span className="cc-spacer" />
                <button className="cc-btn cc-btn-primary cc-btn-sm" disabled={sending || (!text.trim() && !(editing ? editing.msg.attachment : file))} onClick={send}><Icon name={editing ? "check" : "send"} size={14} />{editing ? (sending ? "Saving…" : "Save") : sending ? "Sending…" : "Send"}</button>
              </div>
              {showEmoji && (
                <div data-emoji-menu className="cc-card" style={{ position: "absolute", bottom: "100%", left: 8, marginBottom: 8, width: 320, zIndex: 40, padding: 12, boxShadow: "0 16px 32px -8px rgba(16,24,40,.22)" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", borderBottom: "1px solid #EAECF0", marginBottom: 10 }}>
                    {(["all", "emoji", "stickers"] as const).map((t) => (
                      <button key={t} type="button" onClick={() => setEmojiTab(t)} style={{ padding: "6px 0 8px", border: 0, borderBottom: emojiTab === t ? "2px solid #5B47D6" : "2px solid transparent", background: "transparent", fontWeight: 600, fontSize: 13, color: emojiTab === t ? "#11103A" : "#667085", cursor: "pointer", textTransform: "capitalize" }}>{t}</button>
                    ))}
                  </div>
                  <input className="cc-input" style={{ height: 34, fontSize: 13, marginBottom: 10 }} placeholder="Find something fun" value={emojiSearch} onChange={(e) => setEmojiSearch(e.target.value)} />
                  {(emojiTab === "all" || emojiTab === "emoji") && (
                    <>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "#667085", marginBottom: 6 }}>Emoji</div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 4, maxHeight: 150, overflowY: "auto" }}>
                        {EMOJI_LIST.filter((x) => !emojiSearch.trim() || x.k.includes(emojiSearch.toLowerCase())).map((x) => (
                          <button key={x.em} type="button" style={{ border: 0, background: "transparent", borderRadius: 8, padding: "4px 0", cursor: "pointer", fontSize: 20 }} onClick={() => { setText((t) => t + x.em); setShowEmoji(false); }}>{x.em}</button>
                        ))}
                      </div>
                    </>
                  )}
                  {(emojiTab === "all" || emojiTab === "stickers") && (
                    <div style={{ marginTop: emojiTab === "all" ? 10 : 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "#667085", marginBottom: 6 }}>Quick Stickers</div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6 }}>
                        {STICKERS.filter((s) => !emojiSearch.trim() || s.toLowerCase().includes(emojiSearch.toLowerCase())).map((s) => (
                          <button key={s} type="button" style={{ border: "1px solid #EAECF0", background: "#F9FAFB", borderRadius: 8, padding: "6px 8px", fontSize: 12.5, fontWeight: 600, color: "#11103A", cursor: "pointer", textAlign: "left" }} onClick={() => { setText((t) => (t ? `${t} ${s}` : s)); setShowEmoji(false); }}>{s}</button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
      {deleting && (
        <Modal title="Delete this message?" onClose={() => setDeleting(null)} footer={
          <>
            <button type="button" className="cc-btn" onClick={() => setDeleting(null)}>Cancel</button>
            <button type="button" className="cc-btn cc-btn-danger-solid" disabled={removing} onClick={remove}>{removing ? "Deleting…" : "Delete"}</button>
          </>
        }>
          <div className="cc-modal-body"><p style={{ margin: 0 }}>It will be deleted for everyone{deleting.attachment ? ", together with its file" : ""}. This can’t be undone.</p></div>
        </Modal>
      )}
    </>
  );
}
