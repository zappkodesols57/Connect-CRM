export function VideoPlayer({ src, name }: { src: string; name?: string }) {
  return (
    <div style={{ width: "100%", maxWidth: 420, border: "1px solid #EAECF0", borderRadius: 12, overflow: "hidden", background: "#000" }}>
      <video
        src={src}
        controls
        title={name}
        style={{ width: "100%", maxHeight: 260, display: "block" }}
      />
    </div>
  );
}
