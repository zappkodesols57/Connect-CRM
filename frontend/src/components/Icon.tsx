const P: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5M5 9.5V21h5v-6h4v6h5V9.5",
  calendar: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4",
  check: "M4 4h16v16H4zM8 12l3 3 5-6",
  tick: "M5 12l5 5L20 7",
  users: "M16 20v-1.5A3.5 3.5 0 0 0 12.5 15h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.35M15 4.15a3.5 3.5 0 0 1 0 6.7",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  message: "M4 5h16v11H8l-4 4z",
  tasks: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  plus: "M12 5v14M5 12h14",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4",
  bell: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4",
  upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
  today: "M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M12 14v3",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3 2",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01",
  chevron: "M9 6l6 6-6 6",
  left: "M15 18l-6-6 6-6",
  down: "M6 9l6 6 6-6",
  up: "M18 15l-6-6-6 6",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  close: "M6 6l12 12M18 6 6 18",
  menu: "M3 12h18M3 6h18M3 18h18",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  image: "M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01",
  clip: "M21 12l-8.5 8.5a5 5 0 0 1-7-7L14 5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 8",
  flag: "M5 21V4h11l-1.5 4L16 12H5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0",
  tag: "M3 12V4h8l10 10-8 8zM7.5 7.5h.01",
  play: "M8 5v14l11-7z",
  stop: "M7 7h10v10H7z",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  eyeOff: "M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.3 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2",
  lock: "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  logout: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  external: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  send: "M4 12l16-8-6 16-2-7z",
  copy: "M8 8h12v12H8zM4 16V4h12",
  file: "M6 3h8l4 4v14H6zM14 3v4h4",
  expand: "M4 10V4h6M20 14v6h-6M4 4l7 7M20 20l-7-7",
  edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
  hash: "M5 9h14M5 15h14M10 4 8 20M16 4l-2 16"
};

export function Icon({ name, size = 18, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg className={`cc-ico${className ? " " + className : ""}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? P.list} />
    </svg>
  );
}

export function LogoMark({ size = 32 }: { size?: number }) {
  return <img src="/logo.png" alt="Zconnect" style={{ height: size, width: "auto", objectFit: "contain", display: "block" }} />;
}
