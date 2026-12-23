// Drawings of the approved design. Do not redraw, simplify or reformat any path.

const LIGHT_EDGE = { stroke: '#a3baea', strokeWidth: 1.3, vectorEffect: 'non-scaling-stroke' } as const;

// Thin edge, so the white parts of the hat show on the white sidebar.
const HAT_EDGE = { stroke: '#a3baea', strokeWidth: 2 } as const;

export function SantaHat({ place }: { place: 'login' | 'app' }) {
  return (
    <svg aria-hidden="true" className={`fx-hat fx-hat-${place}`} viewBox="0 0 72 54">
      <path d="M9 40C12 18 25 6 40 8c11 1 18 10 20 21-5-6-11-7-15-4 4 5 6 10 7 15Z" fill="#e5342b" />
      <path d="M30 40c0-12 5-21 14-25-3 6-1 9 1 10 4 5 6 10 7 15Z" fill="#b8221c" />
      <rect x="3" y="36" width="55" height="13" rx="6.5" fill="#ffffff" {...(place === 'app' ? HAT_EDGE : null)} />
      <circle cx="61" cy="32" r="7" fill="#ffffff" {...(place === 'app' ? HAT_EDGE : null)} />
    </svg>
  );
}

// First child of a card or menu item. 'card': login feature card, 'kpi': white KPI card, 'nav': active sidebar item.
export function CardSnow({ on }: { on: 'card' | 'kpi' | 'nav' }) {
  return (
    <svg aria-hidden="true" className={on === 'card' ? 'fx-cap' : `fx-cap fx-cap-${on}`} viewBox="0 0 320 26" preserveAspectRatio="none">
      <path d="M3 17C1 9 12 7 24 9h272c14-1 22 3 21 9-1 6-8 7-12 2-4 7-13 6-17 0-14 3-32 1-46 0-5 8-15 8-20 0-30 2-62 0-92 0-5 9-17 9-22 0-14 2-34 2-46 0-5 7-14 7-18 0-10 4-25 4-31-3Z" fill="#b9cbf0" />
      <path d="M3 14C1 6 12 4 24 6 60 0 100 5 150 4s100-3 146 2c14-1 22 3 21 9-1 6-8 7-12 2-4 7-13 6-17 0-14 3-32 1-46 0-5 8-15 8-20 0-30 2-62 0-92 0-5 9-17 9-22 0-14 2-34 2-46 0-5 7-14 7-18 0-10 4-25 4-31-3Z" fill="#ffffff" {...(on === 'card' ? null : LIGHT_EDGE)} />
    </svg>
  );
}

// Straight after the "Sign in" button, inside the same wrapper.
export function ButtonSnow() {
  return (
    <svg aria-hidden="true" className="fx-cap" viewBox="0 0 430 26" preserveAspectRatio="none">
      <path d="M4 16C2 7 14 5 26 7 60 1 96 5 130 5s80-3 130 0 90-4 130 1c18-1 36 0 36 9 0 7-9 8-13 3-5 8-15 7-19 0-12 4-26 1-38 0-6 9-17 9-22 0-30 3-60 0-92 0-5 6-14 6-18 0-34 2-70 1-104 0-5 10-19 10-24 0-16 2-30 2-44 0-5 9-16 8-20 0-8 5-26 6-28-2Z" fill="#ffffff" stroke="#c3d2f2" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const LIGHT_SETS = Array.from({ length: 20 }, (_, i) => i);

export function ChristmasLights({ place }: { place: 'login' | 'app' }) {
  return (
    <div aria-hidden="true" className={`fx-lights fx-lights-${place}`}>
      {LIGHT_SETS.map((i) => (
        <svg key={i} viewBox="0 0 200 60">
          <path d="M0 4Q100 48 200 4" fill="none" stroke="#3f7a5c" strokeWidth="2.5" />
          <g className="fx-twinkle-a">
            <path d="M21 11h8v6h-8ZM121 21h8v6h-8Z" fill="#2c5a43" />
            <circle cx="25" cy="25" r="13" fill="#ffb02e" opacity=".22" />
            <path d="M25 16c7 4 7 12 0 19-7-7-7-15 0-19Z" fill="#ffa71a" />
            <circle cx="125" cy="35" r="13" fill="#2e90fa" opacity=".22" />
            <path d="M125 26c7 4 7 12 0 19-7-7-7-15 0-19Z" fill="#3b97fb" />
          </g>
          <g className="fx-twinkle-b">
            <path d="M71 21h8v6h-8ZM171 11h8v6h-8Z" fill="#2c5a43" />
            <circle cx="75" cy="35" r="13" fill="#f04438" opacity=".22" />
            <path d="M75 26c7 4 7 12 0 19-7-7-7-15 0-19Z" fill="#f04438" />
            <circle cx="175" cy="25" r="13" fill="#17b26a" opacity=".22" />
            <path d="M175 16c7 4 7 12 0 19-7-7-7-15 0-19Z" fill="#1fbf74" />
          </g>
        </svg>
      ))}
    </div>
  );
}

// `ground` is where the three ground shapes start on the left. The banner needs longer ground.
function SceneArt({ christmas, ground }: { christmas: boolean; ground: number }) {
  return (
    <>
      <path d={`M${ground} 124H-300C-120 70 40 92 180 104S430 60 590 92s260-20 470 6V220H${ground}Z`} fill="#40549c" />
      <g fill="#22316b">
        <path d="m40 40 24 38H52l22 34H6l22-34H16Z" />
        <path d="m104 56 18 29h-9l17 27H78l17-27h-9Z" />
        <path d="m640 30 26 41h-13l24 37h-74l24-37h-13Z" />
        <path d="m712 48 20 32h-10l18 28h-56l18-28h-10Z" />
        <path d="m214 58 16 26h-8l15 24h-46l15-24h-8Z" />
      </g>
      <g fill="#e6eeff">
        <path d="m40 40 13 21-8-3-5 6-6-6-7 3Z" />
        <path d="m104 56 10 16-6-2-4 4-4-4-6 2Z" />
        <path d="m640 30 14 22-9-3-5 6-6-6-8 3Z" />
        <path d="m712 48 11 17-7-2-4 5-4-5-7 2Z" />
        <path d="m214 58 9 14-5-2-4 4-4-4-5 2Z" />
      </g>
      <g>
        <path d="M268 80h78v46h-78Z" fill="#8a4a2f" />
        <path d="M268 92h78M268 104h78M268 116h78" stroke="#70391f" strokeWidth="2" />
        <path d="M325 40h13v26h-13Z" fill="#70391f" />
        <path d="M323 36h17v7h-17Z" fill="#ffffff" />
        <path d="m307 42 52 40H255Z" fill="#5b2c1a" />
        <path d="m307 34 58 45c3 6-4 9-8 5-4 5-10 3-12-2l-38-28-38 28c-3 5-9 7-12 2-4 4-11 1-8-5Z" fill="#ffffff" />
        <path d="M280 92h20v17h-20ZM315 92h18v34h-18Z" fill="#ffd36b" />
        <path d="M290 92v17M280 100h20" stroke="#8a4a2f" strokeWidth="2" />
        <circle cx="329" cy="110" r="1.6" fill="#8a4a2f" />
      </g>
      <path d={`M${ground} 140H-300C-100 104 90 134 240 122s220-10 330 2 260-24 490 6V220H${ground}Z`} fill="#dfe8fb" />
      <g>
        <circle cx="410" cy="112" r="17" fill="#ffffff" />
        <circle cx="410" cy="86" r="12" fill="#ffffff" />
        <path d="M396 78h28v-4h-6V60h-16v14h-6Z" fill="#1e1b4b" />
        <path d="M402 69h16v5h-16Z" fill="#e5342b" />
        <path d="M399 95c7 4 15 4 22 0l1 5c-3 2-5 2-7 3l2 12-6 1-2-12c-4 0-7-1-10-3Z" fill="#e5342b" />
        <circle cx="406" cy="84" r="1.6" fill="#1e1b4b" />
        <circle cx="415" cy="84" r="1.6" fill="#1e1b4b" />
        <path d="m410 87 11 3-11 2Z" fill="#f79009" />
      </g>
      {christmas && (
        <g>
          <path d="M507 112h14v20h-14Z" fill="#70391f" />
          <path d="m514 22 26 36h-10l22 30h-11l25 30H462l25-30h-11l22-30h-10Z" fill="#178a55" />
          <path d="m514 22 26 36h-10l22 30h-11l25 30h-52Z" fill="#0f6e43" />
          <path d="M496 58c12 8 26 7 36-1M484 86c18 11 42 10 60-2M476 110c22 9 54 9 76-2" fill="none" stroke="#ffe08a" strokeWidth="2.5" strokeLinecap="round" />
          <g className="fx-bauble-a">
            <circle cx="507" cy="50" r="3.5" fill="#ff5a4f" />
            <circle cx="528" cy="76" r="4" fill="#ffc145" />
            <circle cx="492" cy="102" r="4" fill="#5db0ff" />
            <circle cx="540" cy="100" r="4" fill="#ff5a4f" />
          </g>
          <g className="fx-bauble-b">
            <circle cx="520" cy="45" r="3" fill="#5db0ff" />
            <circle cx="502" cy="77" r="4" fill="#ff5a4f" />
            <circle cx="516" cy="102" r="4" fill="#ffc145" />
          </g>
          <path d="m514 6 4.6 9.6 10.4 1.4-7.6 7.3 1.9 10.4-9.3-5-9.3 5 1.9-10.4-7.6-7.3 10.4-1.4Z" fill="#ffc145" />
          <path d="M560 108h26v20h-26Z" fill="#e5342b" />
          <path d="M570 108h6v20h-6Z" fill="#ffe08a" />
          <path d="M573 108c-10-2-10-11-3-9l3 9c0 0 0-12 6-9s1 9-6 9Z" fill="#ffe08a" />
          <path d="M590 114h20v15h-20Z" fill="#4f46e5" />
          <path d="M590 119h20v4h-20Z" fill="#ffffff" />
        </g>
      )}
      <path d={`M${ground} 150H-300C-140 118 60 146 230 130s250 6 380-4 260-4 450 10V220H${ground}Z`} fill="#ffffff" />
    </>
  );
}

// Login page and popup.
export function Scene({ christmas }: { christmas: boolean }) {
  return (
    <svg aria-hidden="true" className="fx-scene" viewBox="0 0 760 200" preserveAspectRatio="xMidYMax slice">
      <SceneArt christmas={christmas} ground={-300} />
    </svg>
  );
}

// Overview banner: the drawing sits at the right end.
export function BannerScene({ christmas }: { christmas: boolean }) {
  return (
    <svg aria-hidden="true" className="fx-scene" viewBox="0 0 760 200" preserveAspectRatio="xMaxYMax meet">
      <SceneArt christmas={christmas} ground={-1700} />
    </svg>
  );
}

export function SnowDrift() {
  return (
    <svg aria-hidden="true" className="fx-drift" viewBox="0 0 700 120" preserveAspectRatio="none">
      <path d="M0 52C120 6 260 60 400 40s200-34 300-12v92H0Z" fill="#d5e2fb" />
      <path d="M0 74c160-30 280 14 420-4s200-20 280-8v58H0Z" fill="#ffffff" />
    </svg>
  );
}

export function Ornaments() {
  return (
    <>
      <svg aria-hidden="true" className="fx-ornament fx-ornament-red" viewBox="0 0 40 190">
        <path d="M20 0v140" stroke="#98a2b3" strokeWidth="1.5" />
        <path d="M15 136h10v9H15Z" fill="#d99a1c" />
        <circle cx="20" cy="162" r="18" fill="#e5342b" />
        <path d="M3 157q17 8 34 0M3 167q17 8 34 0" stroke="#ffffff" strokeWidth="2.5" fill="none" />
      </svg>
      <svg aria-hidden="true" className="fx-ornament fx-ornament-star" viewBox="0 0 32 130">
        <path d="M16 0v88" stroke="#98a2b3" strokeWidth="1.5" />
        <path d="M12 85h8v7h-8Z" fill="#d99a1c" />
        <circle cx="16" cy="106" r="14" fill="#4f46e5" />
        <path d="m16 97 2.6 6 6.4.6-4.8 4.2 1.4 6.2-5.6-3.3-5.6 3.3 1.4-6.2-4.8-4.2 6.4-.6Z" fill="#ffd36b" />
      </svg>
    </>
  );
}

export function ChristmasGreeting() {
  return (
    <div className="fx-greeting">
      <svg aria-hidden="true" viewBox="0 0 36 24">
        <path d="M17 15C12 17 9 15 8 17 7 14 4 15 1 12c4 0 4-4 7-3 1-3 4-2 5-4 1 4 4 5 4 10ZM19 15c5 2 8 0 9 2 1-3 4-2 7-5-4 0-4-4-7-3-1-3-4-2-5-4-1 4-4 5-4 10Z" fill="#178a55" />
        <circle cx="15" cy="17" r="3.5" fill="#e5342b" />
        <circle cx="21" cy="17" r="3.5" fill="#e5342b" />
        <circle cx="18" cy="12.5" r="3.5" fill="#c9241c" />
      </svg>
      Merry Christmas from team Zconnect
    </div>
  );
}
