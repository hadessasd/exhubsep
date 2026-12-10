import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { PROCTOR_WEEKLY_ID } from "@/lib/data/catalog";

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
  { name: "SAT", src: "/brands/orbit/sat.jpg", color: "#1d4ed8", orbit: 0, angle: 0.55, speed: 0.0017, size: 1.7 },
  { name: "ACT", src: "/brands/orbit/act.jpg", color: "#1e3a8a", orbit: 0, angle: 3.7, speed: 0.0017, size: 1.7 },
  { name: "Respondus", src: "/brands/orbit/respondus.jpg", color: "#111827", orbit: 1, angle: 0.15, speed: -0.00125, size: 1 },
  { name: "Honorlock", src: "/brands/orbit/honorlock.jpg", color: "#2563eb", orbit: 1, angle: 2.25, speed: -0.00125, size: 1 },
  { name: "Safe Exam Browser", src: "/brands/orbit/seb.jpg", color: "#ea580c", orbit: 1, angle: 4.35, speed: -0.00125, size: 1 },
  { name: "Examplify", src: "/brands/orbit/examplify.jpg", color: "#0369a1", orbit: 2, angle: 1.05, speed: 0.00095, size: 1 },
  { name: "Proctorio", src: "/brands/orbit/proctorio.jpg", color: "#65a30d", orbit: 2, angle: 3.15, speed: 0.00095, size: 1 },
  { name: "Microsoft", src: "/brands/orbit/microsoft.jpg", color: "#0284c7", orbit: 2, angle: 5.2, speed: 0.00095, size: 1 },
];

const RADII = [128, 214, 300];

type Hub = HubConfig & {
  img: HTMLImageElement | null;
  screenX: number;
  screenY: number;
  depth: number;
  scale: number;
  strainFactor: number;
  angularLag: number;
  isTugging: boolean;
  tugTimer: number;
  tugDuration: number;
  cooldown: number;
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
    let isMobile = false;
    let baseCenterX = 0;
    let baseCenterY = 0;
    let currentCenterX = 0;
    let currentCenterY = 0;
    let coreX = 0;
    let coreY = 0;
    let time = 0;
    let frame = 0;
    const pointer = { x: -9999, y: -9999, nx: 0, ny: 0, on: false };
    let smoothX = 0;
    let smoothY = 0;
    let hovered: Hub | null = null;

    const hubs: Hub[] = HUBS.map((cfg, idx) => ({
      ...cfg,
      img: null,
      screenX: 0,
      screenY: 0,
      depth: 0,
      scale: 1,
      strainFactor: 0,
      angularLag: 0,
      isTugging: false,
      tugTimer: 0,
      tugDuration: 160,
      cooldown: 80 + idx * 90,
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
      width = parent?.clientWidth || window.innerWidth;
      height = parent?.clientHeight || 640;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      isMobile = width < 860;
      if (!isMobile) {
        baseCenterX = width * 0.68;
        baseCenterY = height * 0.52;
        sceneScale = Math.max(0.62, Math.min(1, Math.min(width / 1280, height / 760)));
      } else {
        baseCenterX = width * 0.5;
        baseCenterY = height * 0.68;
        sceneScale = Math.max(0.42, Math.min(0.68, width / 520));
      }
      if (!currentCenterX) {
        currentCenterX = baseCenterX;
        currentCenterY = baseCenterY;
      }
    }

    function strainOf(progress: number) {
      if (progress < 0.38) return 1 - Math.pow(1 - progress / 0.38, 2.2);
      if (progress < 0.66) return 0.96 + 0.04 * Math.sin(((progress - 0.38) / 0.28) * Math.PI * 2);
      return 0.5 * (1 + Math.cos(((progress - 0.66) / 0.34) * Math.PI));
    }

    function place(hub: Hub) {
      const tilt = 0.46 + smoothY * 0.03;
      const plane = -0.1 + smoothX * 0.04;
      if (!pausedRef.current) {
        if (hub.isTugging) {
          hub.tugTimer += 1;
          if (hub.tugTimer >= hub.tugDuration) {
            hub.isTugging = false;
            hub.cooldown = 380 + Math.floor(Math.random() * 280);
          }
        } else {
          hub.cooldown -= 1;
          const tugging = hubs.filter((h) => h.isTugging).length;
          if (hub.cooldown <= 0 && tugging < 2) {
            hub.isTugging = true;
            hub.tugTimer = 0;
            hub.tugDuration = 150 + Math.floor(Math.random() * 40);
          }
        }
      }
      const progress = hub.isTugging ? hub.tugTimer / hub.tugDuration : 0;
      let strain = hub.isTugging ? strainOf(progress) : 0;
      if (hovered === hub) strain = Math.max(strain, 0.8);
      const sign = hub.speed >= 0 ? 1 : -1;
      hub.angularLag = -sign * strain * 0.05;
      const radius = RADII[hub.orbit]! * sceneScale + strain * 18 * sceneScale;
      const ang = hub.angle + hub.angularLag;
      const rawX = Math.cos(ang) * radius;
      const rawY = Math.sin(ang) * radius * tilt;
      const rotX = rawX * Math.cos(plane) - rawY * Math.sin(plane);
      const rotY = rawX * Math.sin(plane) + rawY * Math.cos(plane);
      hub.screenX = currentCenterX + rotX + smoothX * (isMobile ? 4 : 8);
      hub.screenY = currentCenterY + rotY + smoothY * (isMobile ? 3 : 6);
      hub.depth = Math.sin(ang);
      hub.strainFactor = strain;
      hub.scale = (0.9 + (hub.depth + 1) * 0.08) * sceneScale * hub.size;
    }

    function tether(hub: Hub) {
      const dx = hub.screenX - coreX;
      const dy = hub.screenY - coreY;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      const collar = 42 * sceneScale;
      const x1 = coreX + ux * collar;
      const y1 = coreY + uy * collar * 0.86;
      const tip = 18 * hub.scale;
      const x2 = hub.screenX - ux * tip;
      const y2 = hub.screenY - uy * tip;
      const bow = (hub.depth * 12 + Math.sin(time * 0.03 + hub.orbit) * 4) * sceneScale * Math.max(0.1, 1 - hub.strainFactor * 0.9);
      return { x1, y1, x2, y2, cpx: (x1 + x2) / 2 - uy * bow, cpy: (y1 + y2) / 2 + ux * bow };
    }

    function drawRings() {
      ctx.save();
      ctx.translate(currentCenterX, currentCenterY);
      ctx.rotate(-0.1 + smoothX * 0.04);
      RADII.forEach((base, i) => {
        const r = base * sceneScale;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * 0.46, 0, 0, Math.PI * 2);
        ctx.strokeStyle = i === 0 ? "rgba(37,99,235,0.28)" : "rgba(148,163,184,0.35)";
        ctx.lineWidth = i === 0 ? 1.4 : 1;
        ctx.setLineDash(i === 0 ? [] : [4, 7]);
        ctx.stroke();
      });
      ctx.restore();
      ctx.setLineDash([]);
    }

    function drawLines(list: Hub[]) {
      list.forEach((hub) => {
        const c = tether(hub);
        const hot = hub.strainFactor > 0.45 || hovered === hub;
        ctx.beginPath();
        ctx.moveTo(c.x1, c.y1);
        ctx.quadraticCurveTo(c.cpx, c.cpy, c.x2, c.y2);
        ctx.strokeStyle = hot ? hub.color : "rgba(100,116,139,0.55)";
        ctx.lineWidth = (hot ? 1.8 : 1.1) * sceneScale;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(c.x1, c.y1, 2.4 * sceneScale, 0, Math.PI * 2);
        ctx.fillStyle = "#2563eb";
        ctx.fill();
      });
    }

    function drawHub(hub: Hub) {
      const r = 22 * hub.scale;
      ctx.beginPath();
      ctx.arc(hub.screenX, hub.screenY, r + 3, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(15,23,42,0.16)";
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.save();
      ctx.beginPath();
      ctx.arc(hub.screenX, hub.screenY, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(hub.screenX - r, hub.screenY - r, r * 2, r * 2);
      if (hub.img) {
        const pad = r * 1.72;
        const ir = hub.img.width / hub.img.height;
        const dw = ir > 1 ? pad : pad * ir;
        const dh = ir > 1 ? pad / ir : pad;
        ctx.drawImage(hub.img, hub.screenX - dw / 2, hub.screenY - dh / 2, dw, dh);
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(hub.screenX, hub.screenY, r, 0, Math.PI * 2);
      ctx.strokeStyle = hovered === hub ? hub.color : "#e2e8f0";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    function drawCore() {
      const s = sceneScale;
      const x = coreX;
      const y = coreY;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = "rgba(37,99,235,0.16)";
      ctx.beginPath();
      ctx.arc(0, 0, 78 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#60a5fa";
      ctx.strokeStyle = "#1e40af";
      ctx.lineWidth = 3 * s;
      roundRect(ctx, -34 * s, -36 * s, 68 * s, 42 * s, 6 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#eff6ff";
      roundRect(ctx, -28 * s, -30 * s, 56 * s, 30 * s, 3 * s);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-48 * s, 8 * s);
      ctx.lineTo(48 * s, 8 * s);
      ctx.lineTo(58 * s, 20 * s);
      ctx.lineTo(-58 * s, 20 * s);
      ctx.closePath();
      ctx.fillStyle = "#2563eb";
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.font = `700 ${Math.max(10, 11 * s)}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("HiddenMac", 0, 36 * s);
      ctx.restore();
    }

    function frameDraw() {
      ctx.clearRect(0, 0, width, height);
      if (!pausedRef.current) time += 1;
      smoothX += ((pointer.on ? pointer.nx : 0) - smoothX) * 0.06;
      smoothY += ((pointer.on ? pointer.ny : 0) - smoothY) * 0.06;
      currentCenterX += (baseCenterX + smoothX * (isMobile ? 10 : 18) - currentCenterX) * 0.05;
      currentCenterY += (baseCenterY + smoothY * (isMobile ? 8 : 14) - currentCenterY) * 0.05;
      coreX = currentCenterX;
      coreY = currentCenterY;
      drawRings();
      if (!pausedRef.current) {
        hubs.forEach((hub) => {
          hub.angle += hub.speed * (1 - hub.strainFactor * 0.25);
        });
      }
      hubs.forEach(place);
      const sorted = [...hubs].sort((a, b) => a.depth - b.depth);
      const back = sorted.filter((h) => h.depth < 0);
      const front = sorted.filter((h) => h.depth >= 0);
      drawLines(back);
      back.forEach(drawHub);
      drawCore();
      drawLines(front);
      front.forEach(drawHub);
      frame = requestAnimationFrame(frameDraw);
    }

    function hit(clientX: number, clientY: number) {
      const rect = canvas.getBoundingClientRect();
      pointer.x = clientX - rect.left;
      pointer.y = clientY - rect.top;
      pointer.nx = Math.max(-1, Math.min(1, (pointer.x / width - 0.5) * 2));
      pointer.ny = Math.max(-1, Math.min(1, (pointer.y / height - 0.5) * 2));
      pointer.on = true;
      hovered = hubs.find((h) => Math.hypot(pointer.x - h.screenX, pointer.y - h.screenY) < 28 * h.scale) ?? null;
      canvas.style.cursor = hovered ? "pointer" : "default";
    }

    const onMove = (e: MouseEvent) => hit(e.clientX, e.clientY);
    const onLeave = () => {
      pointer.on = false;
      hovered = null;
    };
    const onResize = () => resize();
    resize();
    frame = requestAnimationFrame(frameDraw);
    window.addEventListener("resize", onResize);
    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mouseleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <section id="section-hiddenmac" className="relative mx-auto mb-4 h-[92dvh] min-h-[640px] max-h-[920px] overflow-hidden bg-[#f8f9fc]">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="HiddenMac tethered to SAT, ACT, and proctor apps" />
      <div className="pointer-events-none relative z-10 max-w-xl px-5 pt-16 sm:ml-[6%] sm:px-8 sm:pt-24">
        <div className="pointer-events-auto">
          <p className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-700">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
            New · HiddenMac
          </p>
          <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-6xl">
            HiddenMac
          </h1>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600 sm:text-base">
            SAT and ACT sit on the first orbit, bigger than the rest. Respondus
            LockDown Browser, Honorlock, Safe Exam Browser, Examplify, and the
            other proctor apps stay tethered outside. Each one runs isolated
            inside the virtual machine.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              to="/products/$slug"
              params={{ slug: PROCTOR_WEEKLY_ID }}
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md"
            >
              Weekly proctor plan
            </Link>
            <button
              type="button"
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800"
              onClick={() => {
                pausedRef.current = !pausedRef.current;
                setPaused(pausedRef.current);
              }}
            >
              {paused ? "Resume orbits" : "Pause orbits"}
            </button>
          </div>
        </div>
      </div>
    </section>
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
