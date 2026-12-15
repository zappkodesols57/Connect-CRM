import { useState } from "react";
import { apiFetch } from "../../api/http";
import type { ClientSummary } from "../types";

export interface TaskTeamMember {
  id: number;
  name?: string;
  username: string;
  role?: string;
}

interface CreateTaskModalProps {
  open: boolean;
  onClose: () => void;
  clients: ClientSummary[];
  team: TaskTeamMember[];
  onSuccess?: (message: string) => void;
  onError?: (message: string) => void;
}

export function CreateTaskModal({
  open,
  onClose,
  clients,
  team,
  onSuccess,
  onError,
}: CreateTaskModalProps) {
  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState(clients[0] ? String(clients[0].id) : "");
  const [platform, setPlatform] = useState("ig");
  const [taskType, setTaskType] = useState("Reel");
  const [assignees, setAssignees] = useState<number[]>([]);
  const [taskDate, setTaskDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [refUrl, setRefUrl] = useState("");
  const [content, setContent] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const toggleAssignee = (id: number) => {
    setAssignees((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("title", title.trim());
      if (clientId) fd.append("client", clientId);
      fd.append("platform", platform);
      fd.append("format", taskType);
      fd.append("status", "DRAFT");
      if (taskDate) fd.append("scheduled_date", taskDate);
      if (dueDate) fd.append("due_date", dueDate);
      if (refUrl.trim()) fd.append("reference_url", refUrl.trim());
      if (content.trim()) fd.append("caption", content.trim());
      assignees.forEach((id) => fd.append("assignees", String(id)));
      images.forEach((file) => fd.append("images", file));

      const res = await apiFetch("/api/content/items/", { method: "POST", body: fd });
      if (res.ok) {
        setTitle("");
        setAssignees([]);
        setTaskDate("");
        setDueDate("");
        setRefUrl("");
        setContent("");
        setImages([]);
        onSuccess?.("Task created successfully!");
        onClose();
      } else {
        onError?.("Could not create task. Please check the details and try again.");
      }
    } catch {
      onError?.("Unable to connect to the server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50, padding: 16, overflowY: "auto" }}>
      <form onSubmit={handleSubmit} style={{ background: "#fff", borderRadius: 16, padding: 22, width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", gap: 14, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, margin: 0 }}>Create task</h3>
          <button type="button" onClick={onClose} style={{ border: 0, background: "none", fontSize: 20, cursor: "pointer", color: "#667085" }}>×</button>
        </div>

        <label style={{ fontSize: 13, fontWeight: 500 }}>
          Title *
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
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
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
            />
          </label>
        </div>

        <label style={{ fontSize: 13, fontWeight: 500 }}>
          Client
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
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
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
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
                const selected = assignees.includes(m.id);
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
            value={refUrl}
            onChange={(e) => setRefUrl(e.target.value)}
            placeholder="https://..."
            style={{ marginTop: 6, width: "100%", minHeight: 40, borderRadius: 10, border: "1px solid #D0D5DD", padding: "0 12px" }}
          />
        </label>

        <label style={{ fontSize: 13, fontWeight: 500 }}>
          Content / Caption
          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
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
                if (picked.length > 0) setImages((prev) => [...prev, ...picked]);
              }}
              style={{ display: "none" }}
            />
          </label>
          {images.length > 0 && (
            <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 8 }}>
              {images.map((file, idx) => (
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
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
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
          <button type="button" onClick={onClose} style={{ minHeight: 40, padding: "0 14px", borderRadius: 10, border: "1px solid #D0D5DD", background: "#fff", fontWeight: 500, cursor: "pointer" }}>
            Cancel
          </button>
          <button type="submit" disabled={saving} style={{ minHeight: 40, padding: "0 18px", borderRadius: 10, border: 0, background: "#4F46E5", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
            {saving ? "Creating…" : "Create task"}
          </button>
        </div>
      </form>
    </div>
  );
}
