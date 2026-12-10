const STEALTH_GLYPHS = [
  // Shield
  "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  // Eye-off / stealth
  "M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22",
  // Radar crosshair
  "M12 2a10 10 0 1 0 10 10M12 6a6 6 0 1 0 6 6M12 10a2 2 0 1 0 2 2M12 12l7-7",
  // Lock
  "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  // Isolated layers
  "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  // CPU node
  "M4 4h16v16H4zM9 9h6v6H9zM9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3",
];

const PLACEMENTS = [
  { t: "8%", l: "4%", s: 28, d: "0s", dur: "22s", o: 0.11 },
  { t: "18%", l: "92%", s: 32, d: "-4s", dur: "26s", o: 0.1 },
  { t: "40%", l: "3%", s: 24, d: "-7s", dur: "24s", o: 0.09 },
  { t: "54%", l: "94%", s: 26, d: "-2s", dur: "28s", o: 0.1 },
  { t: "74%", l: "6%", s: 30, d: "-9s", dur: "25s", o: 0.09 },
  { t: "84%", l: "88%", s: 28, d: "-5s", dur: "27s", o: 0.09 },
  { t: "28%", l: "48%", s: 22, d: "-11s", dur: "30s", o: 0.07 },
  { t: "66%", l: "54%", s: 24, d: "-3s", dur: "29s", o: 0.07 },
];

export function DoodleBackground() {
  return (
    <div className="doodle-bg" aria-hidden>
      <div className="grid-dots absolute inset-0 opacity-50" />
      <div className="doodle-orb doodle-orb-a" />
      <div className="doodle-orb doodle-orb-b" />
      <div className="doodle-orb doodle-orb-c" />
      {/* Subtle animated stealth coordinate rings & floating security glyphs */}
      <div className="stealth-bg-radar" />
      <div className="doodle-layer">
        {PLACEMENTS.map((p, i) => (
          <svg
            key={i}
            className={`doodle-item ${i % 2 === 0 ? "" : "soft"}`}
            style={
              {
                top: p.t,
                left: p.l,
                width: p.s,
                height: p.s,
                opacity: p.o,
                "--delay": p.d,
                "--dur": p.dur,
              } as React.CSSProperties
            }
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={STEALTH_GLYPHS[i % STEALTH_GLYPHS.length]!} />
          </svg>
        ))}
      </div>
    </div>
  );
}
