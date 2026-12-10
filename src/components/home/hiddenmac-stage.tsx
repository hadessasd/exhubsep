const APPS = [
  { name: "SAT", mark: "SAT", bg: "#1d4ed8" },
  { name: "ACT", mark: "ACT", bg: "#b91c1c" },
  { name: "LockDown", mark: "LB", bg: "#111827" },
  { name: "Examplify", mark: "EX", bg: "#0e7490" },
  { name: "Honorlock", mark: "HL", bg: "#6d28d9" },
  { name: "Proctorio", mark: "PR", bg: "#c2410c" },
  { name: "Microsoft", mark: "MS", bg: "#0369a1" },
] as const;

const FEATURES = [
  {
    title: "Full isolation",
    body: "Each exam app runs in its own VM. Nothing on the host mixes in, and nothing from one session leaks into the next.",
  },
  {
    title: "Virtual camera",
    body: "A camera that lives inside the VM, so the session sees only what HiddenMac presents.",
  },
  {
    title: "Microsoft, inside",
    body: "Word, Excel, and the rest of Microsoft run in the same isolated space as the exam.",
  },
  {
    title: "Every exam",
    body: "SAT, ACT, LockDown Browser, Examplify, Honorlock, Proctorio, and the rest use the same app.",
  },
  {
    title: "AI support",
    body: "The pointer reads the choices and moves to the matching answer. One finger for A, two for B, three for C, four for D.",
  },
];

export function HiddenMacStage() {
  return (
    <section id="section-hiddenmac" className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="relative overflow-hidden rounded-[1.75rem] border border-slate-800 bg-[#070b14] text-white shadow-lg">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(79,70,229,0.45),transparent_55%)]" />
        <div className="relative px-5 py-8 sm:px-10 sm:py-12">
          <div className="flex flex-col items-center text-center">
            <div className="relative">
              <span className="absolute -right-3 -top-3 z-10 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-900 shadow">
                New
              </span>
              <img
                src="/hiddenmac-logo.jpg"
                alt="HiddenMac"
                className="hm-float h-28 w-28 rounded-3xl border border-white/10 object-cover shadow-[0_0_40px_rgba(99,102,241,0.45)] sm:h-36 sm:w-36"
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

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {FEATURES.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-white/10 bg-white/5 p-4 text-left"
              >
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="relative mt-10">
            <p className="text-center text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-200">
              Hooks into every exam app
            </p>
            <div className="relative mx-auto mt-2 h-[280px] max-w-4xl sm:h-[320px]">
              <div className="absolute left-1/2 top-0 -translate-x-1/2">
                <img
                  src="/hiddenmac-logo.jpg"
                  alt=""
                  className="hm-float h-16 w-16 rounded-2xl border border-white/10 object-cover"
                />
              </div>
              <svg
                viewBox="0 0 1000 320"
                className="absolute inset-0 h-full w-full"
                aria-hidden
              >
                {APPS.map((app, i) => {
                  const x = 70 + i * 143;
                  const sway = i % 2 === 0 ? 80 : -80;
                  const d1 = `M500,78 Q${(500 + x) / 2},150 ${x},250`;
                  const d2 = `M500,78 Q${(500 + x) / 2 + sway},190 ${x},250`;
                  return (
                    <path
                      key={app.name}
                      d={d1}
                      fill="none"
                      stroke="rgba(199,210,254,0.75)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    >
                      <animate
                        attributeName="d"
                        dur={`${2.4 + i * 0.18}s`}
                        repeatCount="indefinite"
                        values={`${d1};${d2};${d1}`}
                      />
                    </path>
                  );
                })}
              </svg>
              <div className="absolute inset-x-0 bottom-0 grid grid-cols-4 gap-2 sm:grid-cols-7">
                {APPS.map((app) => (
                  <div key={app.name} className="hm-bob flex flex-col items-center gap-1.5">
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-2xl text-[11px] font-bold text-white shadow-lg"
                      style={{ background: app.bg, animationDelay: `${app.name.length * 40}ms` }}
                    >
                      {app.mark}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-300">{app.name}</span>
                  </div>
                ))}
              </div>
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
        .hm-float { animation: hm-float 4.5s ease-in-out infinite; }
        @keyframes hm-bob {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-6px); }
        }
        .hm-bob { animation: hm-bob 3.2s ease-in-out infinite; }
      `}</style>
    </section>
  );
}
