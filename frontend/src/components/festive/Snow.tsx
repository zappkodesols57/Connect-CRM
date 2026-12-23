import type { CSSProperties } from 'react';

type Flake = { track: CSSProperties; dot: CSSProperties };

// Fixed seeds: the flakes land in the same places as in the approved design.
function makeFlakes(count: number, seed: number, min: number, max: number, color: string | null): Flake[] {
  let n = seed;
  const r = () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
  return Array.from({ length: count }, () => {
    const size = min + r() * (max - min);
    const dur = 9 + r() * 11;
    const x = r() * 100;
    const y = r() * 96;
    const track: CSSProperties = {
      left: `${x}%`,
      transform: `translateY(${y}%)`,
      animation: `fx-fall ${dur}s linear -${r() * dur}s infinite`,
    };
    const dot: CSSProperties = {
      width: size,
      height: size,
      borderRadius: '50%',
      background: color ?? 'none',
      opacity: color ? 0.35 + r() * 0.6 : 0.55 + r() * 0.45,
      animation: `fx-sway ${2.5 + r() * 3}s ease-in-out -${r() * 3}s infinite alternate`,
    };
    return { track, dot };
  });
}

const FLAKES = {
  'login-left': makeFlakes(55, 4211, 2.5, 7.5, '#ffffff'),
  'login-right': makeFlakes(14, 977, 12, 22, null),
  app: makeFlakes(46, 4211, 4, 9, '#a9c1ee'),
  sidebar: makeFlakes(14, 5021, 1.5, 3.5, '#ffffff'),
  popup: makeFlakes(26, 977, 2.5, 6, '#ffffff'),
};

export const FLAKE_PATH =
  'M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 3.5l3 3 3-3M9 20.5l3-3 3 3M3.5 10.5l4-1-1-4M20.5 13.5l-4 1 1 4M3.5 13.5l4 1-1 4M20.5 10.5l-4-1 1-4';

export function Snow({ variant }: { variant: keyof typeof FLAKES }) {
  return (
    <div aria-hidden="true" className={`fx-snow fx-snow-${variant}`}>
      {FLAKES[variant].map((f, i) => (
        <div key={i} className="fx-track" style={f.track}>
          {variant === 'login-right' ? (
            <svg className="fx-flake" viewBox="0 0 24 24" fill="none" stroke="#a9c1ee" strokeWidth="1.6" strokeLinecap="round" style={f.dot}>
              <path d={FLAKE_PATH} />
            </svg>
          ) : (
            <div className="fx-flake" style={f.dot} />
          )}
        </div>
      ))}
    </div>
  );
}
