import { useEffect, useRef } from "react";

type HubConfig = {
  name: string;
  src: string;
  orbit: number;
  angle: number;
  speed: number;
  w: number;
  h: number;
};

const HUBS: HubConfig[] = [
  { name: "SAT", src: "/brands/orbit/sat.jpg", orbit: 0, angle: 0.4, speed: 0.0022, w: 118, h: 58 },
  { name: "ACT", src: "/brands/orbit/act.jpg", orbit: 0, angle: 3.55, speed: 0.0022, w: 118, h: 58 },
  { name: "Respondus", src: "/brands/orbit/respondus.jpg", orbit: 1, angle: 0.15, speed: -0.0015, w: 96, h: 46 },
  { name: "Honorlock", src: "/brands/orbit/honorlock.jpg", orbit: 1, angle: 1.7, speed: -0.0015, w: 96, h: 46 },
  { name: "Safe Exam Browser", src: "/brands/orbit/seb.jpg", orbit: 1, angle: 3.25, speed: -0.0015, w: 86, h: 46 },
  { name: "Examplify", src: "/brands/orbit/examplify.jpg", orbit: 1, angle: 4.8, speed: -0.0015, w: 96, h: 46 },
  { name: "Proctorio", src: "/brands/orbit/proctorio.jpg", orbit: 2, angle: 0.55, speed: 0.00105, w: 84, h: 42 },
  { name: "ProctorU", src: "/brands/proctoru.svg", orbit: 2, angle: 1.6, speed: 0.00105, w: 84, h: 42 },
  { name: "Examity", src: "/brands/examity.svg", orbit: 2, angle: 2.65, speed: 0.00105, w: 84, h: 42 },
  { name: "Pearson", src: "/brands/pearson.svg", orbit: 2, angle: 3.7, speed: 0.00105, w: 80, h: 42 },
  { name: "Canvas", src: "/brands/canvas.svg", orbit: 2, angle: 4.75, speed: 0.00105, w: 80, h: 42 },
  { name: "Microsoft", src: "/brands/orbit/microsoft.jpg", orbit: 2, angle: 5.8, speed: 0.00105, w: 84, h: 42 },
];

const RADII = [0.34, 0.56, 0.8];

export function HiddenMacStage() {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const ringRefs = useRef<Array<SVGEllipseElement | null>>([]);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const lineRefs = useRef<Array<SVGPathElement | null>>([]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const angles = HUBS.map((h) => h.angle);
    let frame = 0;
    let last = performance.now();

    function tick(now: number) {
      const dt = Math.min(40, now - last);
      last = now;
      const width = box.clientWidth || 640;
      const height = box.clientHeight || 480;
      const scale = width < 700 ? 0.72 : 1;
      const cx = width / 2;
      const cy = height * 0.5;
      const unit = Math.min(width, height) * (width < 700 ? 0.4 : 0.46);
      const tilt = 0.62;
      RADII.forEach((factor, i) => {
        const ring = ringRefs.current[i];
        if (!ring) return;
        ring.setAttribute("cx", String(cx));
        ring.setAttribute("cy", String(cy));
        ring.setAttribute("rx", String(factor * unit));
        ring.setAttribute("ry", String(factor * unit * tilt));
      });

      HUBS.forEach((hub, i) => {
        angles[i] += hub.speed * (dt / 16);
        const radius = RADII[hub.orbit]! * unit;
        const w = hub.w * scale;
        const h = hub.h * scale;
        const x = cx + Math.cos(angles[i]!) * radius;
        const y = cy + Math.sin(angles[i]!) * radius * tilt;
        const card = cardRefs.current[i];
        if (card) {
          card.style.width = `${w}px`;
          card.style.height = `${h}px`;
          card.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px)`;
        }
        const line = lineRefs.current[i];
        if (line) {
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.hypot(dx, dy) || 1;
          const ux = dx / dist;
          const uy = dy / dist;
          const x1 = cx + ux * 42 * scale;
          const y1 = cy + uy * 30 * scale;
          const x2 = x - ux * (w * 0.46);
          const y2 = y - uy * (h * 0.46);
          const bow = Math.sin(angles[i]!) * 14;
          line.setAttribute(
            "d",
            `M${x1},${y1} Q${(x1 + x2) / 2 - uy * bow},${(y1 + y2) / 2 + ux * bow} ${x2},${y2}`,
          );
        }
      });
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="relative">
      <div
        ref={boxRef}
        className="relative mx-auto h-[540px] w-full overflow-hidden sm:h-[480px]"
        aria-label="HiddenMac hooked to SAT, ACT, and proctor apps"
      >
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-2xl" />
        <svg className="absolute inset-0 h-full w-full" aria-hidden>
          {RADII.map((factor, i) => (
            <ellipse
              key={factor}
              ref={(node) => {
                ringRefs.current[i] = node;
              }}
              fill="none"
              stroke={i === 0 ? "rgba(37,99,235,0.4)" : "rgba(100,116,139,0.4)"}
              strokeWidth={i === 0 ? 1.6 : 1}
              strokeDasharray={i === 0 ? undefined : "4 7"}
            />
          ))}
          {HUBS.map((hub, i) => (
            <path
              key={hub.name}
              ref={(node) => {
                lineRefs.current[i] = node;
              }}
              fill="none"
              stroke="rgba(37,99,235,0.55)"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeDasharray="5 7"
            >
              <animate attributeName="stroke-dashoffset" from="48" to="0" dur="1.6s" repeatCount="indefinite" />
            </path>
          ))}
        </svg>

        <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-center">
          <div className="mx-auto w-[92px] rounded-2xl border border-blue-700 bg-blue-500 px-2 py-2 shadow-lg">
            <div className="h-10 rounded-md bg-blue-50" />
            <div className="mx-auto mt-1 h-2 w-14 rounded-b-md bg-blue-700" />
          </div>
          <p className="mt-1 text-[11px] font-bold text-fg">HiddenMac</p>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">Isolated</p>
        </div>

        {HUBS.map((hub, i) => (
          <div
            key={hub.name}
            ref={(node) => {
              cardRefs.current[i] = node;
            }}
            className="absolute left-0 top-0 z-20 flex items-center justify-center rounded-xl border border-border bg-white shadow-md"
            style={{ width: hub.w, height: hub.h }}
            title={hub.name}
          >
            <img
              src={hub.src}
              alt={hub.name}
              className="h-[78%] w-[86%] object-contain"
              draggable={false}
            />
          </div>
        ))}
      </div>
      <p className="mx-auto mt-1 max-w-2xl text-center text-sm leading-relaxed text-fg-muted">
        HiddenMac hooks each exam app into its own machine. The host stays outside that machine, so the cursor can answer inside the app.
      </p>
    </div>
  );
}
