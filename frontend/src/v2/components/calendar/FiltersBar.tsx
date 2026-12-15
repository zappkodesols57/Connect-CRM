import type { CalClient, CalPlatform } from "../../mocks/calendar";
import { PlatformBadge } from "./PlatformBadge";

const PLATFORMS: { key: CalPlatform; label: string }[] = [
  { key: "ig", label: "Instagram" },
  { key: "fb", label: "Facebook" },
  { key: "yt", label: "YouTube" },
  { key: "gb", label: "Google Business" },
  { key: "wb", label: "Website" },
];

interface Props {
  isClientRole: boolean;
  isEmployeeRole: boolean;
  clients: CalClient[];
  selectedClient: string;
  onClientChange: (clientId: string) => void;
  activePlatforms: CalPlatform[];
  onTogglePlatform: (pf: CalPlatform) => void;
  mine: boolean;
  onMineChange: (mine: boolean) => void;
}

export function FiltersBar({
  isClientRole,
  isEmployeeRole,
  clients,
  selectedClient,
  onClientChange,
  activePlatforms,
  onTogglePlatform,
  mine,
  onMineChange,
}: Props) {
  return (
    <div className="cc-filters">
      {!isClientRole && (
        <label className="cc-filter-field">
          <span className="cc-filter-label">Client</span>
          <select
            className="cc-select"
            value={selectedClient}
            onChange={(e) => onClientChange(e.target.value)}
          >
            <option value="all">All clients</option>
            {clients.map((c) => (
              <option key={c.id} value={String(c.id)}>{c.name}</option>
            ))}
          </select>
        </label>
      )}

      <div className="cc-chip-group" role="group" aria-label="Filter by platform">
        {PLATFORMS.map((pf) => {
          const active = activePlatforms.includes(pf.key);
          return (
            <button
              key={pf.key}
              type="button"
              className="cc-chip"
              aria-pressed={active}
              onClick={() => onTogglePlatform(pf.key)}
            >
              <PlatformBadge platform={pf.key} />
              <span>{pf.label}</span>
            </button>
          );
        })}
      </div>

      {isEmployeeRole && (
        <label className="cc-mine-check">
          <input
            type="checkbox"
            checked={mine}
            onChange={(e) => onMineChange(e.target.checked)}
          />
          <span>Only my creatives</span>
        </label>
      )}
    </div>
  );
}
