type HookApp = {
  name: string;
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  back?: boolean;
};

const FRONT = [
  { name: "SAT", src: "/brands/sat.jpg" },
  { name: "ACT", src: "/brands/act.jpg" },
  { name: "Respondus LockDown Browser", src: "/brands/lockdown.svg" },
  { name: "Examplify", src: "/brands/examsoft.jpg" },
  { name: "Honorlock", src: "/brands/honorlock.svg" },
  { name: "Proctorio", src: "/brands/proctorio.jpg" },
  { name: "Microsoft", src: "/brands/microsoft.jpg" },
] as const;

const BACK = [
  { name: "ProctorU", src: "/brands/proctoru.svg" },
  { name: "Examity", src: "/brands/examity.svg" },
  { name: "Safe Exam Browser", src: "/brands/seb.svg" },
  { name: "Pearson", src: "/brands/pearson.svg" },
  { name: "Canvas", src: "/brands/canvas.svg" },
  { name: "ETS", src: "/brands/ets.svg" },
] as const;

function place(
  items: readonly { name: string; src: string }[],
  xs: number[],
  y: number,
  w: number,
  h: number,
  back = false,
): HookApp[] {
  return items.map((item, i) => ({
    ...item,
    x: xs[i] ?? 0,
    y,
    w,
    h,
    back,
  }));
}

const DESK: HookApp[] = [
  ...place(FRONT, [24, 156, 288, 500, 642, 794, 926], 168, 120, 56).map((n, i) =>
    i === 2 ? { ...n, w: 200 } : i === 4 ? { ...n, w: 140 } : i === 6 ? { ...n, w: 150 } : n,
  ),
  ...place(BACK, [70, 236, 402, 588, 744, 900], 318, 140, 46, true).map((n, i) =>
    i === 2 ? { ...n, w: 170 } : i === 5 ? { ...n, w: 120 } : n,
  ),
];

const PHONE: HookApp[] = [
  { ...FRONT[0], x: 12, y: 118, w: 160, h: 50 },
  { ...FRONT[1], x: 184, y: 118, w: 164, h: 50 },
  { ...FRONT[2], x: 16, y: 182, w: 328, h: 54 },
  { ...FRONT[3], x: 12, y: 250, w: 164, h: 48 },
  { ...FRONT[4], x: 184, y: 250, w: 164, h: 48 },
  { ...FRONT[5], x: 12, y: 312, w: 164, h: 48 },
  { ...FRONT[6], x: 184, y: 312, w: 164, h: 48 },
  ...place(BACK.slice(0, 3), [12, 128, 244], 392, 104, 40, true),
  ...place(BACK.slice(3), [12, 128, 244], 448, 104, 40, true),
];

function Laptop({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x="16" y="0" width="88" height="54" rx="7" fill="#60a5fa" stroke="#1e40af" strokeWidth="3" />
      <rect x="22" y="6" width="76" height="40" rx="3" fill="#eff6ff" />
      <rect x="50" y="18" width="20" height="14" rx="2" fill="#3b82f6" />
      <path d="M2 56h116l10 14H-8z" fill="#2563eb" />
      <rect x="46" y="61" width="28" height="3.5" rx="1.5" fill="#dbeafe" />
    </g>
  );
}

function HookMap({
  id,
  width,
  height,
  apps,
  ox,
  oy,
  laptop,
}: {
  id: string;
  width: number;
  height: number;
  apps: HookApp[];
  ox: number;
  oy: number;
  laptop: { x: number; y: number; scale?: number };
}) {
  const back = apps.filter((a) => a.back);
  const front = apps.filter((a) => !a.back);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="HiddenMac tethered to exam apps">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c7d2fe" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      {apps.map((app, i) => {
        const tx = app.x + app.w / 2;
        const ty = app.y;
        const mid = (ox + tx) / 2;
        const sway = (i % 2 === 0 ? 22 : -22) * (app.back ? 0.7 : 1);
        const d1 = `M${ox},${oy} Q${mid},${(oy + ty) / 2} ${tx},${ty}`;
        const d2 = `M${ox},${oy} Q${mid + sway},${(oy + ty) / 2 + 18} ${tx},${ty}`;
        return (
          <path
            key={`${app.name}-line`}
            d={d1}
            fill="none"
            stroke={app.back ? "rgba(165,180,252,0.55)" : `url(#${id})`}
            strokeWidth={app.back ? 1.1 : 1.8}
            strokeLinecap="round"
            strokeDasharray="5 7"
          >
            <animate attributeName="d" dur={`${3 + (i % 5) * 0.18}s`} repeatCount="indefinite" values={`${d1};${d2};${d1}`} />
            <animate attributeName="stroke-dashoffset" from="52" to="0" dur={`${1.35 + (i % 4) * 0.12}s`} repeatCount="indefinite" />
          </path>
        );
      })}
      {[...back, ...front].map((app) => (
        <g key={app.name} opacity={app.back ? 0.78 : 1}>
          <rect x={app.x} y={app.y} width={app.w} height={app.h} rx="12" fill="#ffffff" />
          <image
            href={app.src}
            x={app.x + 8}
            y={app.y + 6}
            width={app.w - 16}
            height={app.h - 12}
            preserveAspectRatio="xMidYMid meet"
          />
        </g>
      ))}
      <Laptop x={laptop.x} y={laptop.y} scale={laptop.scale} />
    </svg>
  );
}

export function HiddenMacStage() {
  return (
    <section id="section-hiddenmac" className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[1.75rem] border border-slate-800 bg-[#070b14] text-white shadow-lg">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(96,165,250,0.28),transparent_55%)]" />
        <div className="relative px-4 py-8 sm:px-8 sm:py-10">
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <span className="absolute -right-3 -top-2 z-10 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-900 shadow">
                New
              </span>
              <svg viewBox="-12 0 148 78" className="hm-float h-20 w-28 sm:h-24 sm:w-32" aria-hidden>
                <Laptop x={0} y={0} />
              </svg>
            </div>
            <h2 className="mt-3 font-display text-4xl font-bold tracking-tight sm:text-6xl">HiddenMac</h2>
          </div>

          <div className="mx-auto mt-5 max-w-xl rounded-2xl bg-white px-5 py-4 text-center text-slate-900 shadow-xl">
            <p className="text-sm font-semibold">Each exam app stays in its own machine</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              HiddenMac isolates every app from the Mac and from the other apps. Nothing on the host mixes in.
            </p>
          </div>

          <div className="mt-6 sm:hidden">
            <HookMap
              id="hmPhone"
              width={360}
              height={510}
              apps={PHONE}
              ox={177}
              oy={74}
              laptop={{ x: 120, y: 4, scale: 0.95 }}
            />
          </div>
          <div className="mt-6 hidden sm:block">
            <HookMap
              id="hmDesk"
              width={1100}
              height={390}
              apps={DESK}
              ox={550}
              oy={74}
              laptop={{ x: 490, y: 2 }}
            />
          </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-black/40">
            <p className="px-4 py-3 text-xs leading-relaxed text-slate-300 sm:px-5">
              The cursor picks the answer inside whatever exam app is isolated. One finger is A, two is B, three is C, four is D.
            </p>
            <video
              className="aspect-video w-full bg-black"
              src="/media/hiddenmac-cursor.mp4"
              controls
              playsInline
              muted
              loop
              autoPlay
              preload="metadata"
            />
          </div>
        </div>
      </div>
      <style>{`
        @keyframes hm-float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        .hm-float { animation: hm-float 4.8s ease-in-out infinite; }
      `}</style>
    </section>
  );
}
