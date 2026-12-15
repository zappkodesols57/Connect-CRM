interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.48)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
        padding: 16,
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 16,
          padding: 22,
          width: "100%",
          maxWidth: 400,
          border: "1px solid #E4E7EC",
          boxShadow: "0 12px 32px rgba(16, 24, 40, .16)",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <h3 id="confirm-modal-title" style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, margin: 0, color: "#0F172A" }}>
          {title}
        </h3>
        <p style={{ fontSize: 14, color: "#475467", margin: 0, lineHeight: 1.5 }}>{message}</p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            style={{ minHeight: 38, padding: "0 14px", borderRadius: 10, border: "1px solid #D0D5DD", background: "#fff", fontWeight: 500, cursor: "pointer" }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            style={{
              minHeight: 38,
              padding: "0 16px",
              borderRadius: 10,
              border: 0,
              background: danger ? "#B42318" : "#4F46E5",
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {busy ? "Please wait…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
