import type { CalPlatform } from "../../mocks/calendar";

const META: Record<CalPlatform, { tag: string; label: string; cls: string }> = {
  ig: { tag: "IG", label: "Instagram", cls: "cc-pf-ig" },
  fb: { tag: "FB", label: "Facebook", cls: "cc-pf-fb" },
  yt: { tag: "YT", label: "YouTube", cls: "cc-pf-yt" },
  gb: { tag: "GB", label: "Google Business", cls: "cc-pf-gb" },
  wb: { tag: "WB", label: "Website", cls: "cc-pf-wb" },
};

export function PlatformBadge({ platform }: { platform: CalPlatform }) {
  const m = META[platform];
  return (
    <span className={`cc-pf ${m.cls}`} title={m.label}>
      {m.tag}
    </span>
  );
}
