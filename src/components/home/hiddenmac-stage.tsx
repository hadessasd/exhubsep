import { Camera, Layers, MonitorSmartphone, Shield, Sparkles } from "lucide-react";

const APPS = [
  { name: "SAT", src: "/brands/sat.jpg" },
  { name: "ACT", src: "/brands/act.jpg" },
  { name: "LockDown", src: "/brands/lockdown.svg" },
  { name: "Examplify", src: "/brands/examsoft.jpg" },
  { name: "Honorlock", src: "/brands/honorlock.svg" },
  { name: "Proctorio", src: "/brands/proctorio.jpg" },
  { name: "Microsoft", src: "/brands/microsoft.jpg" },
] as const;

const FEATURES = [
  {
    icon: Shield,
    title: "Full isolation",
    body: "Each exam app sits in its own VM. The host stays out, and one session never leaks into the next.",
  },
  {
    icon: Camera,
    title: "Virtual camera",
    body: "The camera lives inside the VM. The exam only sees what HiddenMac presents.",
  },
  {
    icon: MonitorSmartphone,
    title: "Microsoft, inside",
    body: "Word, Excel, and the rest of Microsoft run in the same isolated space.",
  },
  {
    icon: Layers,
    title: "Every exam",
    body: "SAT, ACT, LockDown Browser, Examplify, Honorlock, Proctorio — one app.",
  },
  {
    icon: Sparkles,
    title: "AI support",
    body: "The pointer reads the choices and moves to the match. One finger is A, two is B, three is C, four is D.",
  },
];

export function HiddenMacStage() {
  return (
    <section id="section-hiddenmac" className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[1.75rem] border border-slate-800 bg-[#070b14] text-white shadow-lg">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.38),transparent_52%)]" />
        <div className="relative px-5 py-8 sm:px-10 sm:py-12">
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <span className="absolute -right-2 -top-2 z-10 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-900 shadow">
                New
              </span>
              <img
                src="/hiddenmac-mark.jpg"
                alt="HiddenMac"
                className="hm-float h-28 w-28 rounded-[1.6rem] object-cover shadow-[0_20px_50px_rgba(79,70,229,0.45)] ring-1 ring-white/15 sm:h-32 sm:w-32"
              />
            </div>
            <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.22em] text-indigo-200">
              The ExamHub VM
            </p>
            <h2 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-6xl">
              HiddenMac
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              A virtual machine built for ExamHub. It isolates every application,
              includes a virtual camera, runs Microsoft, works with every exam,
              and answers with AI.
            </p>
          </div>

          <div className="mt-8 overflow-hidden rounded-2xl bg-white text-slate-900 shadow-xl">
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 lg:divide-x lg:divide-slate-200">
              {FEATURES.map((item) => (
                <div
                  key={item.title}
                  className="border-b border-slate-200 p-5 last:border-b-0 sm:[&:nth-child(odd)]:border-r sm:[&:nth-child(odd)]:border-slate-200 lg:border-b-0 lg:[&:nth-child(odd)]:border-r-0"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <item.icon className="h-4 w-4" />
                  </span>
                  <p className="mt-3 text-sm font-semibold tracking-tight">{item.title}</p>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600">{item.body}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 rounded-2xl border border-white/10 bg-slate-950/40 p-4 sm:p-6">
            <p className="text-center text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-200">
              Hooks into every exam app
            </p>
            <div className="relative mx-auto mt-3 hidden h-[250px] max-w-5xl sm:block">
              <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2">
                <img
                  src="/hiddenmac-mark.jpg"
                  alt=""
                  className="hm-float h-14 w-14 rounded-2xl object-cover ring-1 ring-white/20"
                />
              </div>
              <svg viewBox="0 0 1000 250" className="absolute inset-0 h-full w-full" aria-hidden>
                <defs>
                  <linearGradient id="hmHook" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a5b4fc" />
                    <stop offset="100%" stopColor="#22d3ee" />
                  </linearGradient>
                </defs>
                {APPS.map((app, i) => {
                  const x = ((i + 0.5) / APPS.length) * 1000;
                  const mid = (500 + x) / 2;
                  const sway = i % 2 === 0 ? 28 : -28;
                  const d1 = `M500,58 Q${mid},120 ${x},198`;
                  const d2 = `M500,58 Q${mid + sway},150 ${x},198`;
                  return (
                    <g key={app.name}>
                      <path
                        d={d1}
                        fill="none"
                        stroke="url(#hmHook)"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeDasharray="5 7"
                      >
                        <animate
                          attributeName="d"
                          dur={`${3.2 + i * 0.15}s`}
                          repeatCount="indefinite"
                          values={`${d1};${d2};${d1}`}
                        />
                        <animate
                          attributeName="stroke-dashoffset"
                          from="48"
                          to="0"
                          dur={`${1.5 + i * 0.08}s`}
                          repeatCount="indefinite"
                        />
                      </path>
                      <circle cx={x} cy="198" r="3.2" fill="#67e8f9">
                        <animate
                          attributeName="r"
                          values="2.4;4;2.4"
                          dur={`${1.8 + i * 0.1}s`}
                          repeatCount="indefinite"
                        />
                      </circle>
                    </g>
                  );
                })}
              </svg>
              <div className="absolute inset-x-0 bottom-0 grid grid-cols-7 gap-2">
                {APPS.map((app) => (
                  <div key={app.name} className="flex flex-col items-center gap-1.5">
                    <div className="flex h-14 w-full items-center justify-center rounded-xl bg-white px-1.5 shadow-md">
                      <img src={app.src} alt={app.name} className="max-h-10 w-full object-contain" />
                    </div>
                    <span className="text-[10px] font-semibold text-slate-300">{app.name}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:hidden">
              {APPS.map((app) => (
                <div key={app.name} className="flex items-center gap-2 rounded-xl bg-white px-2 py-2">
                  <img src={app.src} alt="" className="h-8 w-16 object-contain" />
                  <span className="text-xs font-semibold text-slate-800">{app.name}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-white/10 bg-black/40">
            <div className="px-4 py-3 sm:px-5">
              <p className="text-sm font-semibold">AI cursor, on every exam</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                HiddenMac reads the answer choices and moves a new cursor onto the match.
                One finger selects A, two fingers B, three C, four D, and a multi gesture
                when more than one letter is right. The same cursor works inside every
                exam app the VM isolates.
              </p>
            </div>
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
