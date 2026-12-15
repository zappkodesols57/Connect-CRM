import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { api } from "../lib/api";
import { apiFetch } from "../../api/http";
import type { ClientSummary } from "../types";

interface TeamMember {
  id: number;
  name?: string;
  username: string;
  role?: string;
}

interface ContentItem {
  id: number;
  title: string;
  status: string;
  client_name?: string;
  platform?: string;
  due_date?: string;
}

const STATUS_COLORS: Record<string, { label: string; color: string; bg: string }> = {
  draft: { label: "Draft", color: "#344054", bg: "#F2F4F7" },
  progress: { label: "In progress", color: "#175CD3", bg: "#EFF8FF" },
  tl: { label: "TL review", color: "#B54708", bg: "#FFFAEB" },
  changes: { label: "Changes req", color: "#B42318", bg: "#FEF3F2" },
  admin: { label: "Admin review", color: "#C4320A", bg: "#FFF6ED" },
  client: { label: "Client review", color: "#0E7490", bg: "#ECFDFF" },
  approved: { label: "Approved", color: "#067647", bg: "#ECFDF3" },
  posted: { label: "Posted", color: "#5925DC", bg: "#F4F3FF" },
};

export default function AdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Quick Task Modal state
  const [showQuickTask, setShowQuickTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskClientId, setTaskClientId] = useState("");
  const [taskPlatform, setTaskPlatform] = useState("ig");
  const [taskType, setTaskType] = useState("Reel");
  const [taskAssignees, setTaskAssignees] = useState<number[]>([]);
  const [taskDate, setTaskDate] = useState("");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [taskRefUrl, setTaskRefUrl] = useState("");
  const [taskContent, setTaskContent] = useState("");
  const [taskImages, setTaskImages] = useState<File[]>([]);
  const [savingTask, setSavingTask] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cRes, tRes, iRes] = await Promise.allSettled([
        api.clients(),
        apiFetch("/api/auth/team-members/").then((r) => (r.ok ? r.json() : [])),
        apiFetch("/api/content/items/").then((r) => (r.ok ? r.json() : [])),
      ]);
      const cList = cRes.status === "fulfilled" && Array.isArray(cRes.value) ? cRes.value : [];
      const tRaw = tRes.status === "fulfilled" ? tRes.value : [];
      const tList = Array.isArray(tRaw) ? tRaw : Array.isArray(tRaw?.results) ? tRaw.results : [];
      const iRaw = iRes.status === "fulfilled" ? iRes.value : [];
      const iList = Array.isArray(iRaw) ? iRaw : Array.isArray(iRaw?.results) ? iRaw.results : [];

      setClients(cList);
      setTeam(tList);
      setItems(iList);
      if (cList.length > 0 && !taskClientId) setTaskClientId(String(cList[0].id));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleQuickApprove = async (id: number) => {
    try {
      const res = await apiFetch(`/api/content/items/${id}/`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "APPROVED" }),
      });
      if (res.ok) {
        setFeedback({ type: "success", text: "Creative approved successfully!" });
        loadAll();
      } else {
        setFeedback({ type: "error", text: "Unable to approve creative. Please try again." });
      }
    } catch {
      setFeedback({ type: "error", text: "Unable to connect to the server." });
    }
  };

  const toggleAssignee = (id: number) => {
    setTaskAssignees((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreateQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    setSavingTask(true);
    try {
      const fd = new FormData();
      fd.append("title", taskTitle.trim());
      if (taskClientId) fd.append("client", taskClientId);
      fd.append("platform", taskPlatform);
      fd.append("format", taskType);
      fd.append("status", "DRAFT");
      if (taskDate) fd.append("scheduled_date", taskDate);
      if (taskDueDate) fd.append("due_date", taskDueDate);
      if (taskRefUrl.trim()) fd.append("reference_url", taskRefUrl.trim());
      if (taskContent.trim()) fd.append("caption", taskContent.trim());
      taskAssignees.forEach((id) => fd.append("assignees", String(id)));
      taskImages.forEach((file) => fd.append("images", file));

      const res = await apiFetch("/api/content/items/", {
        method: "POST",
        body: fd,
      });
      if (res.ok) {
        setTaskTitle("");
        setTaskAssignees([]);
        setTaskDate("");
        setTaskDueDate("");
        setTaskRefUrl("");
        setTaskContent("");
        setTaskImages([]);
        setShowQuickTask(false);
        setFeedback({ type: "success", text: "Task created successfully!" });
        loadAll();
      } else {
        setFeedback({ type: "error", text: "Could not create task. Please check the details and try again." });
      }
    } finally {
      setSavingTask(false);
    }
  };

  // Compute task distribution for chart
  const statusCounts = Object.keys(STATUS_COLORS).map((key) => {
    const count = items.filter((it) => (it.status || "").toLowerCase().includes(key)).length;
    return { key, count, ...STATUS_COLORS[key] };
  });
  const totalTasks = items.length;
  const approvedCount = items.filter((it) => {
    const s = (it.status || "").toLowerCase();
    return s.includes("approved") || s.includes("posted");
  }).length;
  const pendingQueue = items.filter((it) => {
    const s = (it.status || "").toLowerCase();
    return s.includes("tl") || s.includes("admin") || s.includes("review");
  });

  return (
    <div style={{ fontFamily: "'Inter', system-ui, sans-serif", color: "#0F172A", display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header + Quick Actions */}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: "#667085", textTransform: "uppercase", letterSpacing: ".05em" }}>
            Welcome back, {user?.name || user?.username || "Admin"}
          </div>
          <h1 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 26, fontWeight: 700, margin: "4px 0 0" }}>
            Agency Overview
          </h1>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button
            type="button"
            onClick={() => setShowQuickTask(true)}
            style={{ minHeight: 40, padding: "0 14px", borderRadius: 10, border: "1px solid #D0D5DD", background: "#fff", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}
          >
            + Quick task
          </button>
          <button
            type="button"
            onClick={() => navigate("/v2/onboarding")}
            style={{ minHeight: 40, padding: "0 14px", borderRadius: 10, border: "1px solid #D0D5DD", background: "#fff", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}
          >
            + Onboard client
          </button>
          <button
            type="button"
            onClick={() => navigate("/v2/calendar")}
            style={{ minHeight: 40, padding: "0 16px", borderRadius: 10, border: 0, background: "#4F46E5", color: "#fff", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}
          >
            Content calendar
          </button>
        </div>
      </div>

      {feedback && (
        <div
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            background: feedback.type === "success" ? "#ECFDF3" : "#FEF3F2",
            color: feedback.type === "success" ? "#067647" : "#B42318",
            border: `1px solid ${feedback.type === "success" ? "#ABEFC6" : "#FDA29B"}`,
            fontSize: 13,
            fontWeight: 600,
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} style={{ border: 0, background: "none", cursor: "pointer", fontWeight: 700, color: "inherit" }}>×</button>
        </div>
      )}

      {/* KPI Cards */}
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
        {[
          { label: "Active clients", value: clients.length, accent: "#4F46E5" },
          { label: "Team members", value: team.length, accent: "#0E7490" },
          { label: "Total tasks / creatives", value: totalTasks, accent: "#F79009" },
          { label: "Approved & posted", value: approvedCount, accent: "#067647" },
        ].map((kpi) => (
          <div key={kpi.label} style={{ background: "#fff", border: "1px solid #E4E7EC", borderRadius: 14, padding: 16 }}>
            <div style={{ fontSize: 12.5, color: "#667085", fontWeight: 500 }}>{kpi.label}</div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 28, fontWeight: 700, marginTop: 6, color: kpi.accent }}>
              {loading ? "…" : kpi.value}
            </div>
          </div>
        ))}
      </section>

      {/* Task Progress Stacked Bar Chart */}
      <section style={{ background: "#fff", border: "1px solid #E4E7EC", borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 17, fontWeight: 600, margin: 0 }}>Task progress pipeline</h2>
          <span style={{ fontSize: 12.5, color: "#667085" }}>{totalTasks} total items</span>
        </div>
        <div style={{ height: 14, borderRadius: 999, background: "#F2F4F7", overflow: "hidden", display: "flex" }}>
          {totalTasks > 0 && statusCounts.map((s) => (
            s.count > 0 ? (
              <div
                key={s.key}
                title={`${s.label}: ${s.count}`}
                style={{ width: `${(s.count / totalTasks) * 100}%`, background: s.color, height: "100%" }}
              />
            ) : null
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, fontSize: 12.5, color: "#475467" }}>
          {statusCounts.map((s) => (
            <span key={s.key} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <i style={{ width: 9, height: 9, borderRadius: 999, background: s.color, display: "inline-block" }} />
              {s.label} <strong>({s.count})</strong>
            </span>
          ))}
        </div>
      </section>

      {/* 2-Column Charts & Queue */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
        {/* Client Progress Chart */}
        <section style={{ background: "#fff", border: "1px solid #E4E7EC", borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 17, fontWeight: 600, margin: 0 }}>Client progress</h2>
          {clients.length === 0 ? (
            <p style={{ fontSize: 13, color: "#667085", margin: 0 }}>No clients in database yet.</p>
          ) : (
            clients.slice(0, 6).map((c) => {
              const cItems = items.filter((i) => i.client_name === c.name);
              const done = cItems.filter((i) => (i.status || "").toLowerCase().includes("approved")).length;
              const pct = cItems.length > 0 ? Math.round((done / cItems.length) * 100) : 0;
              return (
                <div key={c.id} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 500 }}>
                    <span>{c.name}</span>
                    <span style={{ color: "#667085" }}>{done}/{cItems.length} ({pct}%)</span>
                  </div>
                  <div style={{ height: 8, background: "#F2F4F7", borderRadius: 999, overflow: "hidden" }}>
                    <div style={{ width: `${pct}%`, height: "100%", background: c.color || "#4F46E5" }} />
                  </div>
                </div>
              );
            })
          )}
        </section>

        {/* Team Progress & Workload */}
        <section style={{ background: "#fff", border: "1px solid #E4E7EC", borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 17, fontWeight: 600, margin: 0 }}>Team progress & workload</h2>
          {team.length === 0 ? (
            <p style={{ fontSize: 13, color: "#667085", margin: 0 }}>No team members found.</p>
          ) : (
            team.slice(0, 6).map((m) => (
              <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 13.5, paddingBottom: 8, borderBottom: "1px solid #F2F4F7" }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{m.name || m.username}</div>
                  <div style={{ fontSize: 12, color: "#667085" }}>{m.role || "Team member"}</div>
                </div>
                <span style={{ padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, background: "#EEF2FF", color: "#4338CA" }}>
                  Active
                </span>
              </div>
            ))
          )}
        </section>
      </div>

      {/* Approval Queue */}
      <section style={{ background: "#fff", border: "1px solid #E4E7EC", borderRadius: 14, padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 17, fontWeight: 600, margin: 0 }}>
          Approval queue ({pendingQueue.length})
        </h2>
        {pendingQueue.length === 0 ? (
          <p style={{ fontSize: 13, color: "#667085", margin: 0 }}>No items waiting for approval.</p>
        ) : (
          pendingQueue.slice(0, 8).map((item) => (
            <div key={item.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 12, border: "1px solid #EAECF0", borderRadius: 10 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{item.title}</div>
                <div style={{ fontSize: 12, color: "#667085" }}>{item.client_name || "Client"} · {item.status}</div>
              </div>
              <button
                type="button"
                onClick={() => handleQuickApprove(item.id)}
                style={{ minHeight: 34, padding: "0 12px", borderRadius: 8, border: 0, background: "#067647", color: "#fff", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}
              >
                Approve
              </button>
            </div>
          ))
        )}
      </section>

      {/* Create Task Modal */}
      {showQuickTask && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16, overflowY: "auto" }}>
          <form onSubmit={handleCreateQuickTask} style={{ background: "#fff", borderRadius: 16, padding: 22, width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: 14, maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, margin: 0 }}>Create task</h3>
              <button type="button" onClick={() => setShowQuickTask(false)} style={{ border: 0, background: "none", fontSize: 20, cursor: "pointer", color: "#667085" }}>×</button>
            </div>

            <label style={{ fontSize: 13, fontWeight: 500 }}>
              Title *
              <input
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="e.g. Weekend Latte Reel"
                style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label style={{ fontSize: 13, fontWeight: 500 }}>
                Task date (Post date)
                <input
                  type="date"
                  value={taskDate}
                  onChange={(e) => setTaskDate(e.target.value)}
                  style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
                />
              </label>

              <label style={{ fontSize: 13, fontWeight: 500 }}>
                Due date (Complete by)
                <input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
                />
              </label>
            </div>

            <label style={{ fontSize: 13, fontWeight: 500 }}>
              Client
              <select
                value={taskClientId}
                onChange={(e) => setTaskClientId(e.target.value)}
                style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px", background: "#fff" }}
              >
                {clients.length === 0 && <option value="">Select client</option>}
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <label style={{ fontSize: 13, fontWeight: 500 }}>
                Platform
                <select
                  value={taskPlatform}
                  onChange={(e) => setTaskPlatform(e.target.value)}
                  style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px", background: "#fff" }}
                >
                  <option value="ig">Instagram</option>
                  <option value="fb">Facebook</option>
                  <option value="yt">YouTube</option>
                  <option value="gb">Google Business</option>
                  <option value="wb">Website</option>
                </select>
              </label>

              <label style={{ fontSize: 13, fontWeight: 500 }}>
                Task type
                <select
                  value={taskType}
                  onChange={(e) => setTaskType(e.target.value)}
                  style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px", background: "#fff" }}
                >
                  <option value="Post">Post</option>
                  <option value="Reel">Reel</option>
                  <option value="Carousel">Carousel</option>
                  <option value="Story">Story</option>
                  <option value="Video">Video</option>
                  <option value="Short">Short</option>
                  <option value="Offer">Offer</option>
                  <option value="Blog">Blog</option>
                  <option value="Banner">Banner</option>
                </select>
              </label>
            </div>

            <div style={{ fontSize: 13, fontWeight: 500 }}>
              <span>Assignees (select team members)</span>
              <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 8, padding: 10, border: "1px solid #D0D5DD", borderRadius: 10, maxHeight: 110, overflowY: "auto" }}>
                {team.length === 0 ? (
                  <span style={{ fontSize: 12, color: "#667085" }}>No team members available.</span>
                ) : (
                  team.map((m) => {
                    const selected = taskAssignees.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleAssignee(m.id)}
                        style={{
                          padding: "4px 10px",
                          borderRadius: 999,
                          fontSize: 12,
                          fontWeight: 500,
                          cursor: "pointer",
                          border: `1px solid ${selected ? "#4F46E5" : "#D0D5DD"}`,
                          background: selected ? "#EEF2FF" : "#fff",
                          color: selected ? "#4338CA" : "#344054",
                        }}
                      >
                        {m.name || m.username}
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <label style={{ fontSize: 13, fontWeight: 500 }}>
              Reference URL
              <input
                type="url"
                value={taskRefUrl}
                onChange={(e) => setTaskRefUrl(e.target.value)}
                placeholder="https://..."
                style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
              />
            </label>

            <label style={{ fontSize: 13, fontWeight: 500 }}>
              Content / Caption
              <textarea
                rows={3}
                value={taskContent}
                onChange={(e) => setTaskContent(e.target.value)}
                placeholder="Write caption, brief, or notes..."
                style={{ marginTop: 6, width: "100%", borderRadius: 10, border: "1px solid #D0D5DD", padding: 10 }}
              />
            </label>

            <div style={{ fontSize: 13, fontWeight: 500 }}>
              <span>Reference images</span>
              <label
                style={{
                  marginTop: 6,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  padding: "16px 12px",
                  borderRadius: 12,
                  border: "2px dashed #D0D5DD",
                  background: "#F9FAFB",
                  cursor: "pointer",
                  textAlign: "center",
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 600, color: "#4F46E5" }}>
                  + Click to upload reference images
                </span>
                <span style={{ fontSize: 11.5, color: "#667085" }}>
                  PNG, JPG, WebP · Multiple files supported
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files ?? []);
                    if (picked.length > 0) setTaskImages((prev) => [...prev, ...picked]);
                  }}
                  style={{ display: "none" }}
                />
              </label>
              {taskImages.length > 0 && (
                <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {taskImages.map((file, idx) => (
                    <span
                      key={`${file.name}-${idx}`}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 10px",
                        borderRadius: 999,
                        background: "#EEF2FF",
                        color: "#3730A3",
                        fontSize: 12,
                        fontWeight: 500,
                      }}
                    >
                      {file.name}
                      <button
                        type="button"
                        onClick={() => setTaskImages((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Remove ${file.name}`}
                        style={{ border: 0, background: "none", color: "#3730A3", cursor: "pointer", fontWeight: 700, padding: 0 }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 6 }}>
              <button type="button" onClick={() => setShowQuickTask(false)} style={{ minHeight: 40, padding: "0 14px", borderRadius: 10, border: "1px solid #D0D5DD", background: "#fff", fontWeight: 500, cursor: "pointer" }}>
                Cancel
              </button>
              <button type="submit" disabled={savingTask} style={{ minHeight: 40, padding: "0 18px", borderRadius: 10, border: 0, background: "#4F46E5", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
                {savingTask ? "Creating…" : "Create task"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
