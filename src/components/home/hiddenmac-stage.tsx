import { useEffect, useRef, useState } from "react";

type HubConfig = {
  name: string;
  src: string;
  color: string;
  orbit: number;
  angle: number;
  speed: number;
  size: number;
};

const HUBS: HubConfig[] = [
  { name: "SAT", src: "/brands/orbit/sat.jpg", color: "#3b82f6", orbit: 0, angle: 0.35, speed: 0.0018, size: 1.55 },
  { name: "ACT", src: "/brands/orbit/act.jpg", color: "#ef4444", orbit: 0, angle: 3.5, speed: 0.0018, size: 1.55 },
  { name: "Respondus", src: "/brands/orbit/respondus.jpg", color: "#e5e7eb", orbit: 1, angle: 0.1, speed: -0.0012, size: 1.05 },
  { name: "Honorlock", src: "/brands/orbit/honorlock.jpg", color: "#a78bfa", orbit: 1, angle: 1.7, speed: -0.0012, size: 1.05 },
  { name: "Safe Exam Browser", src: "/brands/orbit/seb.jpg", color: "#fb923c", orbit: 1, angle: 3.3, speed: -0.0012, size: 1.05 },
  { name: "Examplify", src: "/brands/orbit/examplify.jpg", color: "#38bdf8", orbit: 1, angle: 4.9, speed: -0.0012, size: 1.05 },
  { name: "Proctorio", src: "/brands/orbit/proctorio.jpg", color: "#a3e635", orbit: 2, angle: 0.4, speed: 0.0009, size: 0.96 },
  { name: "ProctorU", src: "/brands/proctoru.svg", color: "#2dd4bf", orbit: 2, angle: 1.45, speed: 0.0009, size: 0.96 },
  { name: "Examity", src: "/brands/examity.svg", color: "#c084fc", orbit: 2, angle: 2.5, speed: 0.0009, size: 0.96 },
  { name: "Pearson", src: "/brands/pearson.svg", color: "#38bdf8", orbit: 2, angle: 3.55, speed: 0.0009, size: 0.96 },
  { name: "Canvas", src: "/brands/canvas.svg", color: "#fb7185", orbit: 2, angle: 4.6, speed: 0.0009, size: 0.96 },
  { name: "Microsoft", src: "/brands/orbit/microsoft.jpg", color: "#7dd3fc", orbit: 2, angle: 5.65, speed: 0.0009, size: 0.96 },
];

const RADII = [168, 286, 418];

type Hub = HubConfig & {
  img: HTMLImageElement | null;
  screenX: number;
  screenY: number;
  depth: number;
  scale: number;
};

export function HiddenMacStage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let sceneScale = 1;
    let centerX = 0;
    let centerY = 0;
    let frame = 0;
    const pointer = { nx: 0, ny: 0 };

    const hubs: Hub[] = HUBS.map((cfg) => ({
      ...cfg,
      img: null,
      screenX: 0,
      screenY: 0,
      depth: 0,
      scale: 1,
    }));

    hubs.forEach((hub) => {
      const img = new Image();
      img.src = hub.src;
      img.onload = () => {
        hub.img = img;
      };
    });

    function resize() {
      const parent = canvas.parentElement;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent?.clientWidth || 960;
      height = parent?.clientHeight || 600;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      centerX = width * 0.5;
      centerY = height * 0.54;
      sceneScale = Math.max(0.46, Math.min(1.15, Math.min(width / 1080, height / 560)));
    }

    function place(hub: Hub, tilt: number) {
      const radius = RADII[hub.orbit]! * sceneScale;
      const ang = hub.angle;
      const rawX = Math.cos(ang) * radius;
      const rawY = Math.sin(ang) * radius * tilt;
      hub.screenX = centerX + rawX;
      hub.screenY = centerY + rawY;
      hub.depth = Math.sin(ang);
      hub.scale = (0.82 + (hub.depth + 1) * 0.16) * sceneScale * hub.size;
    }

    function drawBackdrop() {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#070b16");
      sky.addColorStop(1, "#10182b");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      const glow = ctx.createRadialGradient(centerX, centerY, 20, centerX, centerY, 280 * sceneScale);
      glow.addColorStop(0, "rgba(37,99,235,0.28)");
      glow.addColorStop(1, "rgba(37,99,235,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    }

    function drawRings(tilt: number) {
      ctx.save();
      ctx.translate(centerX, centerY);
      RADII.forEach((base, i) => {
        const r = base * sceneScale;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * tilt, 0, 0, Math.PI * 2);
        ctx.strokeStyle = i === 0 ? "rgba(96,165,250,0.55)" : "rgba(148,163,184,0.28)";
        ctx.lineWidth = i === 0 ? 1.6 : 1;
        ctx.setLineDash(i === 0 ? [] : [5, 8]);
        ctx.stroke();
      });
      ctx.restore();
      ctx.setLineDash([]);
    }

    function drawTether(hub: Hub) {
      const dx = hub.screenX - centerX;
      const dy = hub.screenY - centerY;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const x1 = centerX + ux * 46 * sceneScale;
      const y1 = centerY + uy * 28 * sceneScale;
      const x2 = hub.screenX - ux * 36 * hub.scale;
      const y2 = hub.screenY - uy * 16 * hub.scale;
      const bow = hub.depth * 18 * sceneScale;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2 - uy * bow, (y1 + y2) / 2 + ux * bow, x2, y2);
      ctx.strokeStyle = hub.color;
      ctx.globalAlpha = 0.35 + (hub.depth + 1) * 0.25;
      ctx.lineWidth = 1.4 * sceneScale;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function drawHub(hub: Hub) {
      const w = 86 * hub.scale;
      const h = 42 * hub.scale;
      const x = hub.screenX - w / 2;
      const y = hub.screenY - h / 2;
      const fade = 0.55 + (hub.depth + 1) * 0.22;
      ctx.save();
      ctx.globalAlpha = Math.min(1, fade);
      ctx.shadowColor = hub.color;
      ctx.shadowBlur = 18 * sceneScale;
      roundRect(ctx, x, y, w, h, 10 * sceneScale);
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.lineWidth = 2;
      ctx.strokeStyle = hub.color;
      ctx.stroke();
      ctx.save();
      roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 8 * sceneScale);
      ctx.clip();
      if (hub.img && hub.img.width) {
        const ir = hub.img.width / hub.img.height;
        const maxW = w - 12;
        const maxH = h - 10;
        let dw = maxW;
        let dh = dw / ir;
        if (dh > maxH) {
          dh = maxH;
          dw = dh * ir;
        }
        ctx.drawImage(hub.img, hub.screenX - dw / 2, hub.screenY - dh / 2, dw, dh);
      }
      ctx.restore();
      ctx.restore();
    }

    function drawCore() {
      const s = sceneScale;
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.fillStyle = "rgba(15,23,42,0.55)";
      ctx.beginPath();
      ctx.ellipse(0, 34 * s, 70 * s, 16 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(59,130,246,0.22)";
      ctx.beginPath();
      ctx.arc(0, 0, 74 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#60a5fa";
      ctx.strokeStyle = "#dbeafe";
      ctx.lineWidth = 2.5 * s;
      roundRect(ctx, -36 * s, -40 * s, 72 * s, 44 * s, 7 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#eff6ff";
      roundRect(ctx, -30 * s, -34 * s, 60 * s, 32 * s, 4 * s);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-50 * s, 6 * s);
      ctx.lineTo(50 * s, 6 * s);
      ctx.lineTo(62 * s, 20 * s);
      ctx.lineTo(-62 * s, 20 * s);
      ctx.closePath();
      ctx.fillStyle = "#2563eb";
      ctx.fill();
      ctx.fillStyle = "#e2e8f0";
      ctx.font = `700 ${Math.max(11, 12 * s)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("HiddenMac", 0, 38 * s);
      ctx.restore();
    }

    function frameDraw() {
      const tilt = 0.46 + pointer.ny * 0.04;
      if (!pausedRef.current) {
        hubs.forEach((hub) => {
          hub.angle += hub.speed;
        });
      }
      centerX = width * 0.5 + pointer.nx * 10;
      centerY = height * 0.54 + pointer.ny * 6;
      drawBackdrop();
      drawRings(tilt);
      hubs.forEach((hub) => place(hub, tilt));
      const sorted = [...hubs].sort((a, b) => a.depth - b.depth);
      const back = sorted.filter((hub) => hub.depth < 0.05);
      const front = sorted.filter((hub) => hub.depth >= 0.05);
      back.forEach(drawTether);
      back.forEach(drawHub);
      drawCore();
      front.forEach(drawTether);
      front.forEach(drawHub);
      frame = requestAnimationFrame(frameDraw);
    }

    const onMove = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / width - 0.5) * 2));
      pointer.ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / height - 0.5) * 2));
    };
    const onLeave = () => {
      pointer.nx = 0;
      pointer.ny = 0;
    };
    resize();
    frame = requestAnimationFrame(frameDraw);
    window.addEventListener("resize", resize);
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mouseleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <div className="relative">
      <div className="relative h-[680px] overflow-hidden rounded-3xl border border-slate-700 bg-[#070b16] shadow-[0_24px_70px_-28px_rgba(2,6,23,0.85)] sm:h-[600px]">
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          aria-label="HiddenMac orbiting SAT, ACT, and proctor apps"
        />
        <div className="pointer-events-none absolute left-4 top-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-300">HiddenMac</p>
          <p className="text-xs text-slate-400">Isolated from the host</p>
        </div>
        <button
          type="button"
          className="absolute right-4 top-4 rounded-full border border-slate-600 bg-slate-900/80 px-3 py-1 text-[11px] font-semibold text-slate-200"
          onClick={() => {
            pausedRef.current = !pausedRef.current;
            setPaused(pausedRef.current);
          }}
        >
          {paused ? "Resume" : "Pause"}
        </button>
      </div>
      <p className="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-fg-muted">
        HiddenMac hooks each exam app into its own machine. The host stays outside that machine, so the cursor can answer inside the app.
      </p>
    </div>
  );
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
