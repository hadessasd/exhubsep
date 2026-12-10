import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, Radio, ShieldCheck } from "lucide-react";

type PlatformRing = "inner" | "outer";

type HubConfig = {
  id: string;
  name: string;
  shortName: string;
  category: string;
  src: string;
  color: string;
  glow: string;
  ring: PlatformRing;
  orbitRadius: number;
  baseAngle: number;
  orbitSpeed: number;
  hubRadius: number;
  satCount: number;
  satRadius: number;
  satSpeed: number;
  escapePhase: number;
  escapeFreq: number;
};

const HUB_CONFIGS: HubConfig[] = [
  // Inner flagship orbit (4 high-visibility exam & primary lockdown hubs)
  {
    id: "sat",
    name: "SAT Bluebook",
    shortName: "SAT",
    category: "Digital Exam Suite",
    src: "/brands/orbit/sat.jpg",
    color: "#3b82f6",
    glow: "rgba(59, 130, 246, 0.55)",
    ring: "inner",
    orbitRadius: 176,
    baseAngle: 0.38,
    orbitSpeed: 0.0021,
    hubRadius: 31,
    satCount: 3,
    satRadius: 43,
    satSpeed: 0.015,
    escapePhase: 0.4,
    escapeFreq: 0.52,
  },
  {
    id: "act",
    name: "ACT Testing",
    shortName: "ACT",
    category: "Digital Exam Suite",
    src: "/brands/orbit/act.jpg",
    color: "#ef4444",
    glow: "rgba(239, 68, 68, 0.52)",
    ring: "inner",
    orbitRadius: 176,
    baseAngle: 1.95,
    orbitSpeed: 0.0021,
    hubRadius: 31,
    satCount: 3,
    satRadius: 43,
    satSpeed: -0.014,
    escapePhase: 2.1,
    escapeFreq: 0.49,
  },
  {
    id: "respondus",
    name: "Respondus LockDown",
    shortName: "Respondus",
    category: "Lockdown Browser",
    src: "/brands/orbit/respondus.jpg",
    color: "#f59e0b",
    glow: "rgba(245, 158, 11, 0.52)",
    ring: "inner",
    orbitRadius: 176,
    baseAngle: 3.52,
    orbitSpeed: 0.0021,
    hubRadius: 30,
    satCount: 3,
    satRadius: 42,
    satSpeed: 0.013,
    escapePhase: 3.9,
    escapeFreq: 0.54,
  },
  {
    id: "honorlock",
    name: "Honorlock",
    shortName: "Honorlock",
    category: "Proctoring Suite",
    src: "/brands/orbit/honorlock.jpg",
    color: "#a855f7",
    glow: "rgba(168, 85, 247, 0.55)",
    ring: "inner",
    orbitRadius: 176,
    baseAngle: 5.09,
    orbitSpeed: 0.0021,
    hubRadius: 30,
    satCount: 3,
    satRadius: 42,
    satSpeed: -0.015,
    escapePhase: 5.2,
    escapeFreq: 0.5,
  },
  // Outer constellation orbit (4 proctor & certification platforms)
  {
    id: "proctorio",
    name: "Proctorio",
    shortName: "Proctorio",
    category: "Proctoring Suite",
    src: "/brands/orbit/proctorio.jpg",
    color: "#84cc16",
    glow: "rgba(132, 204, 22, 0.5)",
    ring: "outer",
    orbitRadius: 294,
    baseAngle: 0.78,
    orbitSpeed: -0.00125,
    hubRadius: 28,
    satCount: 2,
    satRadius: 39,
    satSpeed: 0.012,
    escapePhase: 1.1,
    escapeFreq: 0.44,
  },
  {
    id: "examplify",
    name: "Examplify",
    shortName: "Examplify",
    category: "ExamSoft Isolation",
    src: "/brands/orbit/examplify.jpg",
    color: "#0ea5e9",
    glow: "rgba(14, 165, 233, 0.52)",
    ring: "outer",
    orbitRadius: 294,
    baseAngle: 2.35,
    orbitSpeed: -0.00125,
    hubRadius: 28,
    satCount: 2,
    satRadius: 39,
    satSpeed: -0.013,
    escapePhase: 2.8,
    escapeFreq: 0.47,
  },
  {
    id: "seb",
    name: "Safe Exam Browser",
    shortName: "Safe Exam",
    category: "Lockdown Browser",
    src: "/brands/orbit/seb.jpg",
    color: "#fb923c",
    glow: "rgba(251, 146, 60, 0.52)",
    ring: "outer",
    orbitRadius: 294,
    baseAngle: 3.92,
    orbitSpeed: -0.00125,
    hubRadius: 28,
    satCount: 2,
    satRadius: 39,
    satSpeed: 0.014,
    escapePhase: 4.5,
    escapeFreq: 0.46,
  },
  {
    id: "microsoft",
    name: "Microsoft / OnVUE",
    shortName: "Microsoft",
    category: "Certification Suite",
    src: "/brands/orbit/microsoft.jpg",
    color: "#38bdf8",
    glow: "rgba(56, 189, 248, 0.52)",
    ring: "outer",
    orbitRadius: 294,
    baseAngle: 5.5,
    orbitSpeed: -0.00125,
    hubRadius: 28,
    satCount: 2,
    satRadius: 39,
    satSpeed: -0.012,
    escapePhase: 6.0,
    escapeFreq: 0.43,
  },
];

type Satellite = {
  angle: number;
  speed: number;
  radiusOffset: number;
  size: number;
};

type HubState = HubConfig & {
  img: HTMLImageElement | null;
  angle: number;
  satellites: Satellite[];
  screenX: number;
  screenY: number;
  depth: number;
  scale: number;
  tetherStrain: number;
  pullOffset: number;
  angularLag: number;
  eyeletX: number;
  eyeletY: number;
  hookInwardX: number;
  hookInwardY: number;
  anchorX: number;
  anchorY: number;
  ctrlX: number;
  ctrlY: number;
};

type EnergyPulse = {
  hubId: string;
  t: number;
  speed: number;
  color: string;
};

type CoreRipple = {
  radius: number;
  alpha: number;
  color: string;
};

type AmbientStar = {
  nx: number;
  ny: number;
  r: number;
  phase: number;
  speed: number;
};

type TooltipInfo = {
  id: string;
  name: string;
  category: string;
  color: string;
  x: number;
  y: number;
  strainPct: number;
};

const CORE_COLLAR_R = 54;

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) || 99;
  const g = parseInt(clean.slice(2, 4), 16) || 102;
  const b = parseInt(clean.slice(4, 6), 16) || 241;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function quadPoint(
  t: number,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
) {
  const mt = 1 - t;
  return {
    x: mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
    y: mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
  };
}

export function HiddenMacStage() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(false);
  const focusedIdRef = useRef<string | null>(null);
  const triggerPulseRef = useRef<((hubId?: string) => void) | null>(null);

  const [paused, setPaused] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<TooltipInfo | null>(null);

  const handleTogglePause = useCallback(() => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  }, []);

  const handlePulse = useCallback((hubId?: string) => {
    triggerPulseRef.current?.(hubId);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let width = 960;
    let height = 560;
    let dpr = 1;
    let sceneScale = 1;
    let centerX = 480;
    let centerY = 285;
    let isMobile = false;

    let animId = 0;
    let time = 0;
    let lastTs = performance.now();
    let pulseTimer = 0;
    let hoveredHubId: string | null = null;

    const pointer = {
      nx: 0,
      ny: 0,
      targetNx: 0,
      targetNy: 0,
      x: -9999,
      y: -9999,
      active: false,
    };

    const pulses: EnergyPulse[] = [];
    const ripples: CoreRipple[] = [];

    // Deterministic ambient micro-stars for deep technical backdrop
    const stars: AmbientStar[] = Array.from({ length: 42 }, (_, idx) => {
      const seed = (idx + 1) * 9301 + 49297;
      const nx = ((seed % 997) / 997);
      const ny = (((seed * 7) % 991) / 991);
      return {
        nx,
        ny,
        r: 0.6 + ((idx * 17) % 10) * 0.11,
        phase: idx * 0.73,
        speed: 0.6 + ((idx * 13) % 7) * 0.18,
      };
    });

    const coreImg = new Image();
    let coreImgLoaded = false;
    coreImg.src = "/hiddenmac-mark.jpg";
    coreImg.onload = () => {
      coreImgLoaded = true;
    };

    const hubs: HubState[] = HUB_CONFIGS.map((cfg) => ({
      ...cfg,
      img: null,
      angle: cfg.baseAngle,
      satellites: Array.from({ length: cfg.satCount }, (_, i) => ({
        angle: (Math.PI * 2 * i) / cfg.satCount + cfg.baseAngle * 0.7,
        speed: cfg.satSpeed * (0.85 + (i % 3) * 0.18),
        radiusOffset: i % 2 === 0 ? 0 : 4,
        size: i % 2 === 0 ? 2.7 : 2.1,
      })),
      screenX: 0,
      screenY: 0,
      depth: 0,
      scale: 1,
      tetherStrain: 0,
      pullOffset: 0,
      angularLag: 0,
      eyeletX: 0,
      eyeletY: 0,
      hookInwardX: 0,
      hookInwardY: 0,
      anchorX: 0,
      anchorY: 0,
      ctrlX: 0,
      ctrlY: 0,
    }));

    hubs.forEach((hub) => {
      const img = new Image();
      img.src = hub.src;
      img.onload = () => {
        hub.img = img;
      };
    });

    function emitPulse(hubId?: string) {
      if (hubId) {
        const target = hubs.find((h) => h.id === hubId);
        if (target) {
          pulses.push({
            hubId: target.id,
            t: 0,
            speed: 0.022,
            color: target.color,
          });
          return;
        }
      }
      hubs.forEach((h, i) => {
        window.setTimeout(() => {
          pulses.push({
            hubId: h.id,
            t: 0,
            speed: 0.018 + (i % 3) * 0.003,
            color: h.color,
          });
        }, i * 75);
      });
    }

    triggerPulseRef.current = emitPulse;

    function resize() {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(300, Math.floor(rect.width));
      height = Math.max(380, Math.floor(rect.height));
      isMobile = width < 640;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Fit outer orbit (294 * 2 + badges ~ 680px wide) comfortably inside any screen
      const fitX = (width - (isMobile ? 46 : 96)) / 650;
      const fitY = (height - (isMobile ? 120 : 110)) / 360;
      sceneScale = Math.max(0.42, Math.min(1.16, Math.min(fitX, fitY)));
    }

    function projectOrbit(
      radius: number,
      angle: number,
      tiltRatio: number,
      planeAngle: number,
      cx: number,
      cy: number,
    ) {
      const lx = Math.cos(angle) * radius;
      const ly = Math.sin(angle) * radius * tiltRatio;
      const cosP = Math.cos(planeAngle);
      const sinP = Math.sin(planeAngle);
      return {
        x: cx + lx * cosP - ly * sinP,
        y: cy + lx * sinP + ly * cosP,
        depth: Math.sin(angle),
      };
    }

    function computeGentleResistance(hub: HubState, t: number, isHovered: boolean) {
      // Smooth periodic outward tug countered cleanly by the hooked tether
      const waveA = Math.sin(t * hub.escapeFreq + hub.escapePhase);
      const waveB = Math.sin(t * hub.escapeFreq * 1.65 + hub.escapePhase * 1.4);
      const raw = Math.max(0, waveA * 0.65 + waveB * 0.35 - 0.12);
      let strain = Math.min(1, raw * 1.15);
      if (isHovered) strain = Math.max(strain, 0.72);
      const pullOut = strain * (hub.ring === "inner" ? 9.5 : 13.5);
      const angularLag = strain * 0.032 * (hub.orbitSpeed >= 0 ? -1 : 1);
      return { strain, pullOut, angularLag };
    }

    function updateHubGeometry(
      hub: HubState,
      tiltRatio: number,
      planeAngle: number,
      cx: number,
      cy: number,
    ) {
      const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
      const { strain, pullOut, angularLag } = computeGentleResistance(hub, time, isFocused);
      hub.tetherStrain += (strain - hub.tetherStrain) * 0.1;
      hub.pullOffset += (pullOut - hub.pullOffset) * 0.1;
      hub.angularLag += (angularLag - hub.angularLag) * 0.1;

      const effectiveAngle = hub.angle + hub.angularLag;
      const r = (hub.orbitRadius + hub.pullOffset) * sceneScale;
      const pos = projectOrbit(r, effectiveAngle, tiltRatio, planeAngle, cx, cy);

      hub.screenX = pos.x;
      hub.screenY = pos.y;
      hub.depth = pos.depth;
      const depthNorm = (pos.depth + 1) * 0.5;
      const baseDepthScale = 0.78 + depthNorm * 0.34;
      hub.scale = baseDepthScale * sceneScale * (isFocused ? 1.1 : 1);

      // Anchor pin on 3D core collar ring
      const collarPos = projectOrbit(
        CORE_COLLAR_R * sceneScale,
        effectiveAngle,
        tiltRatio,
        planeAngle,
        cx,
        cy,
      );
      hub.anchorX = collarPos.x;
      hub.anchorY = collarPos.y;

      // Welded eyelet mounted on inner edge of logo medallion facing the core
      const dx = hub.anchorX - hub.screenX;
      const dy = hub.anchorY - hub.screenY;
      const dist = Math.hypot(dx, dy) || 1;
      const ix = dx / dist;
      const iy = dy / dist;
      hub.hookInwardX = ix;
      hub.hookInwardY = iy;

      const badgeR = hub.hubRadius * hub.scale;
      hub.eyeletX = hub.screenX + ix * (badgeR + 3.2 * hub.scale);
      hub.eyeletY = hub.screenY + iy * (badgeR + 3.2 * hub.scale);

      // Curved quadratic Bezier control point with subtle tension straightening under strain
      const midX = (hub.anchorX + hub.eyeletX) * 0.5;
      const midY = (hub.anchorY + hub.eyeletY) * 0.5;
      const perpX = -iy;
      const perpY = ix;
      const slackFactor = 1 - hub.tetherStrain * 0.52;
      const sag = (hub.depth * 18 + 10) * sceneScale * slackFactor;
      hub.ctrlX = midX + perpX * sag * 0.45;
      hub.ctrlY = midY + Math.abs(perpY) * sag * 0.35 + sag * 0.48;
    }

    function drawBackdrop() {
      const grad = ctx.createRadialGradient(
        centerX,
        centerY * 0.92,
        16 * sceneScale,
        centerX,
        centerY,
        Math.max(width, height) * 0.72,
      );
      grad.addColorStop(0, "#111b36");
      grad.addColorStop(0.42, "#090f22");
      grad.addColorStop(1, "#050812");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural coordinate grid
      ctx.save();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.045)";
      ctx.lineWidth = 1;
      const step = Math.max(32, Math.round(44 * sceneScale));
      for (let x = (centerX % step); x < width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = (centerY % step); y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      // Atmospheric indigo/cyan core glow
      const halo = ctx.createRadialGradient(
        centerX,
        centerY,
        8 * sceneScale,
        centerX,
        centerY,
        290 * sceneScale,
      );
      halo.addColorStop(0, "rgba(79, 70, 229, 0.30)");
      halo.addColorStop(0.45, "rgba(14, 165, 233, 0.11)");
      halo.addColorStop(1, "rgba(5, 8, 18, 0)");
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      // Subtle ambient dust stars
      for (const s of stars) {
        const twinkle = 0.22 + 0.38 * (0.5 + 0.5 * Math.sin(time * s.speed + s.phase));
        ctx.fillStyle = `rgba(191, 219, 254, ${twinkle.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.nx * width, s.ny * height, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawOrbitTracks(tiltRatio: number, planeAngle: number) {
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(planeAngle);

      // Outer orbit ellipse
      const outerR = 294 * sceneScale;
      ctx.beginPath();
      ctx.ellipse(0, 0, outerR, outerR * tiltRatio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
      ctx.lineWidth = 1.15;
      ctx.setLineDash([5, 9]);
      ctx.stroke();

      // Inner orbit ellipse
      const innerR = 176 * sceneScale;
      ctx.beginPath();
      ctx.ellipse(0, 0, innerR, innerR * tiltRatio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(99, 102, 241, 0.42)";
      ctx.lineWidth = 1.45;
      ctx.setLineDash([]);
      ctx.stroke();

      // Rotating precision calibration ring between core and inner orbit
      const calR = 104 * sceneScale;
      ctx.save();
      ctx.scale(1, tiltRatio);
      ctx.rotate(time * 0.24);
      ctx.beginPath();
      ctx.arc(0, 0, calR, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.20)";
      ctx.lineWidth = 1;
      ctx.setLineDash([14, 10, 3, 10]);
      ctx.stroke();

      // Precision tick marks on calibration ring
      ctx.setLineDash([]);
      for (let i = 0; i < 24; i++) {
        const a = (Math.PI * 2 * i) / 24;
        const len = i % 6 === 0 ? 7 * sceneScale : 3.2 * sceneScale;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (calR - len * 0.5), Math.sin(a) * (calR - len * 0.5));
        ctx.lineTo(Math.cos(a) * (calR + len * 0.5), Math.sin(a) * (calR + len * 0.5));
        ctx.strokeStyle =
          i % 6 === 0 ? "rgba(125, 211, 252, 0.48)" : "rgba(148, 163, 184, 0.2)";
        ctx.lineWidth = i % 6 === 0 ? 1.4 : 0.9;
        ctx.stroke();
      }
      ctx.restore();

      // Core 3D tether collar ring
      const collarR = CORE_COLLAR_R * sceneScale;
      ctx.beginPath();
      ctx.ellipse(0, 0, collarR, collarR * tiltRatio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(129, 140, 248, 0.52)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.restore();
    }

    function drawHookedTether(hub: HubState) {
      const depthNorm = (hub.depth + 1) * 0.5;
      const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
      const alpha = Math.min(1, 0.36 + depthNorm * 0.54 + (isFocused ? 0.2 : 0));

      ctx.save();
      ctx.lineCap = "round";

      // 1. Soft atmospheric glow sheath along tension cable
      ctx.beginPath();
      ctx.moveTo(hub.anchorX, hub.anchorY);
      ctx.quadraticCurveTo(hub.ctrlX, hub.ctrlY, hub.eyeletX, hub.eyeletY);
      ctx.strokeStyle = hexToRgba(hub.color, (0.14 + hub.tetherStrain * 0.22) * alpha);
      ctx.lineWidth = (5.2 + hub.tetherStrain * 2.5) * sceneScale;
      ctx.stroke();

      // 2. Forged metallic tension cord
      const cableGrad = ctx.createLinearGradient(
        hub.anchorX,
        hub.anchorY,
        hub.eyeletX,
        hub.eyeletY,
      );
      cableGrad.addColorStop(0, `rgba(199, 210, 254, ${(0.88 * alpha).toFixed(3)})`);
      cableGrad.addColorStop(0.5, hexToRgba(hub.color, 0.85 * alpha));
      cableGrad.addColorStop(1, `rgba(226, 232, 240, ${(0.95 * alpha).toFixed(3)})`);

      ctx.beginPath();
      ctx.moveTo(hub.anchorX, hub.anchorY);
      ctx.quadraticCurveTo(hub.ctrlX, hub.ctrlY, hub.eyeletX, hub.eyeletY);
      ctx.strokeStyle = cableGrad;
      ctx.lineWidth = (1.55 + hub.tetherStrain * 0.65 + (isFocused ? 0.4 : 0)) * sceneScale;
      ctx.stroke();

      // 3. Animated inward pull-back energy dashes
      ctx.beginPath();
      ctx.moveTo(hub.anchorX, hub.anchorY);
      ctx.quadraticCurveTo(hub.ctrlX, hub.ctrlY, hub.eyeletX, hub.eyeletY);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.42 + hub.tetherStrain * 0.38) * alpha})`;
      ctx.lineWidth = 1.05 * sceneScale;
      ctx.setLineDash([4 * sceneScale, 12 * sceneScale]);
      ctx.lineDashOffset = time * (24 + hub.tetherStrain * 26) * sceneScale;
      ctx.stroke();
      ctx.setLineDash([]);

      // 4. Core collar metallic anchor pin
      const pinR = (2.6 + (isFocused ? 0.8 : 0)) * sceneScale;
      ctx.beginPath();
      ctx.arc(hub.anchorX, hub.anchorY, pinR, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(224, 231, 255, ${(0.95 * alpha).toFixed(3)})`;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = hexToRgba(hub.color, 0.9 * alpha);
      ctx.stroke();

      // 5. Physical welded metallic eyelet + forged J-hook + crimp sleeve clasping the logo medallion
      // Tangent along incoming curve near eyelet (from ctrl -> eyelet)
      const tx = hub.eyeletX - hub.ctrlX;
      const ty = hub.eyeletY - hub.ctrlY;
      const hookAngle = Math.atan2(ty, tx);
      const hs = hub.scale;

      ctx.save();
      ctx.translate(hub.eyeletX, hub.eyeletY);
      ctx.rotate(hookAngle);

      // Welded metallic eyelet ring attached to the logo rim
      ctx.beginPath();
      ctx.arc(0, 0, 4.3 * hs, 0, Math.PI * 2);
      ctx.fillStyle = "#0f172a";
      ctx.fill();
      ctx.lineWidth = 1.75 * hs;
      ctx.strokeStyle = `rgba(226, 232, 240, ${(0.94 * alpha).toFixed(3)})`;
      ctx.stroke();

      // Inner bore highlight on eyelet
      ctx.beginPath();
      ctx.arc(0, 0, 2.0 * hs, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(hub.color, 0.55 * alpha);
      ctx.fill();

      // Forged metallic J-hook curving around and through the eyelet
      ctx.beginPath();
      ctx.moveTo(-10.5 * hs, 0);
      ctx.lineTo(-4.6 * hs, 0);
      ctx.arc(0, 0.8 * hs, 4.7 * hs, Math.PI, -0.35, true);
      ctx.strokeStyle = `rgba(241, 245, 249, ${(0.96 * alpha).toFixed(3)})`;
      ctx.lineWidth = 2.0 * hs;
      ctx.stroke();

      // Accent rim gleam on J-hook
      ctx.beginPath();
      ctx.arc(0, 0.8 * hs, 4.7 * hs, Math.PI * 0.9, 0.15, true);
      ctx.strokeStyle = hexToRgba(hub.color, 0.85 * alpha);
      ctx.lineWidth = 0.95 * hs;
      ctx.stroke();

      // Crimp collar sleeve joining the tether cord to the J-hook shank
      ctx.fillStyle = "#cbd5e1";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 0.7 * hs;
      roundRect(ctx, -12.6 * hs, -2.1 * hs, 4.8 * hs, 4.2 * hs, 1.4 * hs);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    }

    function drawHubMedallion(hub: HubState) {
      const depthNorm = (hub.depth + 1) * 0.5;
      const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
      const alpha = Math.min(1, 0.68 + depthNorm * 0.32 + (isFocused ? 0.15 : 0));
      const r = hub.hubRadius * hub.scale;
      const x = hub.screenX;
      const y = hub.screenY;

      ctx.save();
      ctx.globalAlpha = alpha;

      // 1. Subtle orbiting sub-ring & micro-satellites around each hub
      const satOrbitR = hub.satRadius * hub.scale;
      ctx.beginPath();
      ctx.arc(x, y, satOrbitR, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(hub.color, isFocused ? 0.36 : 0.18);
      ctx.lineWidth = 0.9 * sceneScale;
      ctx.setLineDash([2.5 * sceneScale, 5.5 * sceneScale]);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const sat of hub.satellites) {
        const sr = satOrbitR + sat.radiusOffset * hub.scale;
        const sx = x + Math.cos(sat.angle) * sr;
        const sy = y + Math.sin(sat.angle) * sr;
        // Micro spoke
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(sat.angle) * (r + 1), y + Math.sin(sat.angle) * (r + 1));
        ctx.lineTo(sx, sy);
        ctx.strokeStyle = hexToRgba(hub.color, 0.25);
        ctx.lineWidth = 0.75;
        ctx.stroke();
        // Micro satellite node
        ctx.beginPath();
        ctx.arc(sx, sy, sat.size * hub.scale * 0.85, 0, Math.PI * 2);
        ctx.fillStyle = "#e2e8f0";
        ctx.fill();
        ctx.fillStyle = hub.color;
        ctx.beginPath();
        ctx.arc(sx, sy, sat.size * hub.scale * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Ambient colored halo glow behind logo medallion
      const glowGrad = ctx.createRadialGradient(x, y, r * 0.45, x, y, r * 1.9);
      glowGrad.addColorStop(0, hexToRgba(hub.color, isFocused ? 0.44 : 0.24));
      glowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // 3. Outer 3D metallic bezel ring
      const bezelGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
      bezelGrad.addColorStop(0, "#f8fafc");
      bezelGrad.addColorStop(0.45, hub.color);
      bezelGrad.addColorStop(1, "#1e293b");

      ctx.save();
      ctx.shadowColor = "rgba(2, 6, 23, 0.72)";
      ctx.shadowBlur = 18 * hub.scale;
      ctx.shadowOffsetY = 6 * hub.scale;
      ctx.beginPath();
      ctx.arc(x, y, r + 2.4 * hub.scale, 0, Math.PI * 2);
      ctx.fillStyle = bezelGrad;
      ctx.fill();
      ctx.restore();

      // 4. Crisp high-contrast bright circular logo plate so EVERY brand logo is 100% legible
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      // Clip & render brand logo with clean contain padding
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r - 1.4 * hub.scale, 0, Math.PI * 2);
      ctx.clip();

      if (hub.img && hub.img.naturalWidth > 0) {
        const iw = hub.img.naturalWidth;
        const ih = hub.img.naturalHeight;
        const box = (r - 4.2 * hub.scale) * 2;
        const ratio = iw / ih;
        let dw = box;
        let dh = box / ratio;
        if (dh > box) {
          dh = box;
          dw = box * ratio;
        }
        ctx.drawImage(hub.img, x - dw * 0.5, y - dh * 0.5, dw, dh);
      } else {
        ctx.fillStyle = "#0f172a";
        ctx.font = `700 ${Math.max(10, Math.round(11 * hub.scale))}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(hub.shortName, x, y);
      }

      // Subtle 3D curved glass top specular highlight
      const gloss = ctx.createLinearGradient(x, y - r, x, y + r * 0.35);
      gloss.addColorStop(0, "rgba(255, 255, 255, 0.34)");
      gloss.addColorStop(0.55, "rgba(255, 255, 255, 0.04)");
      gloss.addColorStop(1, "rgba(15, 23, 42, 0.06)");
      ctx.fillStyle = gloss;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();

      // Crisp inner ring edge
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = isFocused
        ? "rgba(255, 255, 255, 0.95)"
        : hexToRgba(hub.color, 0.85);
      ctx.lineWidth = (isFocused ? 2.2 : 1.5) * hub.scale;
      ctx.stroke();

      // 5. Crisp floating pill label directly beneath each logo
      const fontSize = Math.max(9.5, Math.min(12, 10.8 * hub.scale));
      ctx.font = `600 ${fontSize.toFixed(1)}px Inter, system-ui, sans-serif`;
      const label = hub.shortName;
      const textW = ctx.measureText(label).width;
      const pillW = textW + 14 * Math.max(0.75, hub.scale);
      const pillH = Math.max(16, 17.5 * hub.scale);
      const pillX = x - pillW * 0.5;
      const pillY = y + r + 6 * hub.scale;

      ctx.fillStyle = isFocused
        ? "rgba(15, 23, 42, 0.94)"
        : "rgba(9, 14, 28, 0.84)";
      ctx.strokeStyle = isFocused
        ? hexToRgba(hub.color, 0.95)
        : "rgba(148, 163, 184, 0.28)";
      ctx.lineWidth = 1;
      roundRect(ctx, pillX, pillY, pillW, pillH, pillH * 0.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isFocused ? "#ffffff" : "#e2e8f0";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x, pillY + pillH * 0.52);

      ctx.restore();
    }

    function drawCenterCore() {
      const s = sceneScale;
      const breathe = 1 + Math.sin(time * 2.1) * 0.025;
      const coreR = 45 * s * breathe;

      ctx.save();
      ctx.translate(centerX, centerY);

      // Soft floor projection shadow beneath the 3D core
      ctx.fillStyle = "rgba(2, 6, 23, 0.65)";
      ctx.beginPath();
      ctx.ellipse(0, 48 * s, 56 * s, 14 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Expanding core energy ripples
      for (const rip of ripples) {
        ctx.beginPath();
        ctx.arc(0, 0, rip.radius * s, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(rip.color, rip.alpha);
        ctx.lineWidth = 1.8 * s;
        ctx.stroke();
      }

      // Outer 3D gimbal arcs rotating smoothly
      ctx.save();
      ctx.rotate(time * 0.55);
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 13 * s, 0.2, Math.PI * 0.85);
      ctx.strokeStyle = "rgba(99, 102, 241, 0.72)";
      ctx.lineWidth = 2.0 * s;
      ctx.lineCap = "round";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, coreR + 13 * s, Math.PI + 0.2, Math.PI * 1.85);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.68)";
      ctx.lineWidth = 2.0 * s;
      ctx.stroke();
      ctx.restore();

      // Counter-rotating inner precision arc
      ctx.save();
      ctx.rotate(-time * 0.42);
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 7 * s, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(165, 180, 252, 0.3)";
      ctx.lineWidth = 1.1 * s;
      ctx.setLineDash([4 * s, 6 * s]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Luminous sphere aura
      const aura = ctx.createRadialGradient(0, 0, coreR * 0.3, 0, 0, coreR * 1.8);
      aura.addColorStop(0, "rgba(99, 102, 241, 0.50)");
      aura.addColorStop(0.55, "rgba(14, 165, 233, 0.16)");
      aura.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, coreR * 1.8, 0, Math.PI * 2);
      ctx.fill();

      // 3D metallic core housing
      const shellGrad = ctx.createLinearGradient(-coreR, -coreR, coreR, coreR);
      shellGrad.addColorStop(0, "#e0e7ff");
      shellGrad.addColorStop(0.35, "#6366f1");
      shellGrad.addColorStop(0.75, "#1e1b4b");
      shellGrad.addColorStop(1, "#38bdf8");

      ctx.save();
      ctx.shadowColor = "rgba(79, 70, 229, 0.55)";
      ctx.shadowBlur = 24 * s;
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 3.2 * s, 0, Math.PI * 2);
      ctx.fillStyle = shellGrad;
      ctx.fill();
      ctx.restore();

      // Dark obsidian inner core face
      const innerGrad = ctx.createRadialGradient(-10 * s, -12 * s, 4 * s, 0, 0, coreR);
      innerGrad.addColorStop(0, "#1e293b");
      innerGrad.addColorStop(0.65, "#0b1120");
      innerGrad.addColorStop(1, "#020617");
      ctx.beginPath();
      ctx.arc(0, 0, coreR, 0, Math.PI * 2);
      ctx.fillStyle = innerGrad;
      ctx.fill();

      // Render HiddenMac emblem inside 3D core
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, coreR - 2 * s, 0, Math.PI * 2);
      ctx.clip();

      if (coreImgLoaded && coreImg.naturalWidth > 0) {
        const size = coreR * 1.88;
        ctx.drawImage(coreImg, -size * 0.5, -size * 0.5, size, size);
        // Subtle indigo tint harmony overlay
        const tint = ctx.createRadialGradient(0, -coreR * 0.4, 2, 0, 0, coreR);
        tint.addColorStop(0, "rgba(255, 255, 255, 0.16)");
        tint.addColorStop(1, "rgba(15, 23, 42, 0.28)");
        ctx.fillStyle = tint;
        ctx.fillRect(-coreR, -coreR, coreR * 2, coreR * 2);
      } else {
        // Fallback crisp geometric Mac core glyph
        ctx.strokeStyle = "#93c5fd";
        ctx.lineWidth = 2.4 * s;
        roundRect(ctx, -18 * s, -14 * s, 36 * s, 24 * s, 5 * s);
        ctx.stroke();
        ctx.fillStyle = "#60a5fa";
        ctx.fillRect(-24 * s, 12 * s, 48 * s, 4 * s);
      }

      // Top glass specular reflection arc
      const spec = ctx.createLinearGradient(0, -coreR, 0, 0);
      spec.addColorStop(0, "rgba(255, 255, 255, 0.34)");
      spec.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = spec;
      ctx.beginPath();
      ctx.ellipse(0, -coreR * 0.46, coreR * 0.72, coreR * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Core caption pill below the 3D sphere
      const capW = Math.max(94, 108 * s);
      const capH = Math.max(20, 22 * s);
      const capY = coreR + 10 * s;
      ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
      ctx.strokeStyle = "rgba(129, 140, 248, 0.65)";
      ctx.lineWidth = 1.2;
      roundRect(ctx, -capW * 0.5, capY, capW, capH, capH * 0.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.font = `700 ${Math.max(10, Math.round(11 * s))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("HiddenMac", 0, capY + capH * 0.52);

      ctx.restore();
    }

    function drawPulses() {
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i]!;
        const hub = hubs.find((h) => h.id === p.hubId);
        if (!hub) {
          pulses.splice(i, 1);
          continue;
        }
        p.t += p.speed;
        if (p.t >= 1) {
          ripples.push({ radius: 46, alpha: 0.75, color: p.color });
          pulses.splice(i, 1);
          continue;
        }
        // Travel from hooked eyelet -> core collar anchor
        const pt = quadPoint(
          p.t,
          hub.eyeletX,
          hub.eyeletY,
          hub.ctrlX,
          hub.ctrlY,
          hub.anchorX,
          hub.anchorY,
        );
        const r = 3.8 * sceneScale;
        const glow = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, r * 3.4);
        glow.addColorStop(0, "#ffffff");
        glow.addColorStop(0.35, hexToRgba(p.color, 0.92));
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rip = ripples[i]!;
        rip.radius += 1.85;
        rip.alpha *= 0.945;
        if (rip.alpha < 0.03) ripples.splice(i, 1);
      }
    }

    function detectHoveredHub(): HubState | null {
      if (!pointer.active) return null;
      // Check front-most hubs first
      const sortedFront = [...hubs].sort((a, b) => b.depth - a.depth);
      for (const h of sortedFront) {
        const hitR = h.hubRadius * h.scale + 10;
        const d = Math.hypot(pointer.x - h.screenX, pointer.y - h.screenY);
        if (d <= hitR) return h;
      }
      return null;
    }

    function tick(now: number) {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      if (!pausedRef.current && !prefersReducedMotion) {
        time += dt;
        pulseTimer += dt;
        if (pulseTimer > 2.2) {
          pulseTimer = 0;
          const randomHub = hubs[Math.floor(Math.random() * hubs.length)];
          if (randomHub) emitPulse(randomHub.id);
        }
        for (const hub of hubs) {
          const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
          const slow = isFocused ? 0.25 : 1;
          hub.angle += hub.orbitSpeed * slow * (dt * 60);
          for (const sat of hub.satellites) {
            sat.angle += sat.speed * (dt * 60);
          }
        }
      }

      // Smooth damped pointer parallax
      pointer.nx += (pointer.targetNx - pointer.nx) * 0.07;
      pointer.ny += (pointer.targetNy - pointer.ny) * 0.07;

      const baseTilt = isMobile ? 0.56 : 0.43;
      const tiltRatio = baseTilt + pointer.ny * 0.075;
      const planeAngle = (isMobile ? -0.06 : -0.105) + pointer.nx * 0.055;
      centerX = width * 0.5 + pointer.nx * (isMobile ? 6 : 14);
      centerY = height * (isMobile ? 0.48 : 0.50) + pointer.ny * (isMobile ? 5 : 10);

      for (const hub of hubs) {
        updateHubGeometry(hub, tiltRatio, planeAngle, centerX, centerY);
      }

      const hit = detectHoveredHub();
      const nextHoverId = hit?.id ?? null;
      if (nextHoverId !== hoveredHubId) {
        hoveredHubId = nextHoverId;
        canvas.style.cursor = nextHoverId ? "pointer" : "default";
      }

      if (hit) {
        setTooltip({
          id: hit.id,
          name: hit.name,
          category: hit.category,
          color: hit.color,
          x: hit.screenX,
          y: hit.screenY - hit.hubRadius * hit.scale - 14,
          strainPct: Math.round(62 + hit.tetherStrain * 36),
        });
      } else if (focusedIdRef.current) {
        const focused = hubs.find((h) => h.id === focusedIdRef.current);
        if (focused) {
          setTooltip({
            id: focused.id,
            name: focused.name,
            category: focused.category,
            color: focused.color,
            x: focused.screenX,
            y: focused.screenY - focused.hubRadius * focused.scale - 14,
            strainPct: Math.round(62 + focused.tetherStrain * 36),
          });
        }
      } else {
        setTooltip((prev) => (prev ? null : prev));
      }

      // Render 3D scene with strict depth occlusion:
      // Backdrop -> Tracks -> Back Tethers & Hubs -> 3D HiddenMac Core -> Front Tethers & Hubs -> Energy Pulses
      drawBackdrop();
      drawOrbitTracks(tiltRatio, planeAngle);

      const sorted = [...hubs].sort((a, b) => a.depth - b.depth);
      const back = sorted.filter((h) => h.depth < 0.08);
      const front = sorted.filter((h) => h.depth >= 0.08);

      back.forEach(drawHookedTether);
      back.forEach(drawHubMedallion);
      drawCenterCore();
      front.forEach(drawHookedTether);
      front.forEach(drawHubMedallion);
      drawPulses();

      animId = requestAnimationFrame(tick);
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.targetNx = Math.max(-1, Math.min(1, (pointer.x / width - 0.5) * 2));
      pointer.targetNy = Math.max(-1, Math.min(1, (pointer.y / height - 0.5) * 2));
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
      pointer.targetNx = 0;
      pointer.targetNy = 0;
      hoveredHubId = null;
      canvas.style.cursor = "default";
    };

    const onClick = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active = true;
      const hit = detectHoveredHub();
      if (hit) {
        emitPulse(hit.id);
        const next = focusedIdRef.current === hit.id ? null : hit.id;
        focusedIdRef.current = next;
        setActiveId(next);
      } else {
        focusedIdRef.current = null;
        setActiveId(null);
      }
    };

    resize();
    const ro = new ResizeObserver(() => resize());
    ro.observe(container);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerleave", onPointerLeave);
    canvas.addEventListener("click", onClick);
    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("click", onClick);
      triggerPulseRef.current = null;
    };
  }, []);

  return (
    <div id="section-hiddenmac" className="scroll-mt-24">
      <div className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-[#050812] shadow-[0_28px_70px_-24px_rgba(15,23,42,0.55)]">
        {/* Top executive HUD bar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-[#050812]/90 via-[#050812]/40 to-transparent px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-emerald-300 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              Isolated Core Active
            </span>
            <span className="hidden text-xs font-medium text-slate-400 sm:inline">
              8 platforms physically hooked · host outside VM
            </span>
          </div>
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handlePulse()}
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/35 bg-indigo-500/20 px-3 py-1.5 text-[11px] font-semibold text-indigo-100 backdrop-blur-md transition hover:bg-indigo-500/35"
            >
              <Radio className="h-3.5 w-3.5 text-sky-300" />
              Pulse
            </button>
            <button
              type="button"
              onClick={handleTogglePause}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-600/70 bg-slate-900/75 px-3 py-1.5 text-[11px] font-semibold text-slate-200 backdrop-blur-md transition hover:border-slate-400/70 hover:text-white"
            >
              {paused ? (
                <>
                  <Play className="h-3 w-3" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3" />
                  Pause
                </>
              )}
            </button>
          </div>
        </div>

        {/* 3D Orbital Constellation Canvas */}
        <div
          ref={containerRef}
          className="relative h-[430px] w-full select-none sm:h-[520px] lg:h-[560px]"
        >
          <canvas
            ref={canvasRef}
            className="absolute inset-0 h-full w-full touch-pan-y"
            aria-label="HiddenMac 3D tethered orbital constellation showing SAT, ACT, Respondus, Honorlock, Proctorio, Examplify, Safe Exam Browser, and Microsoft hooked to the isolated core"
          />

          {/* Interactive platform tooltip */}
          {tooltip ? (
            <div
              className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full rounded-xl border border-slate-700/90 bg-slate-950/95 px-3 py-2 text-left shadow-2xl backdrop-blur-md transition-opacity duration-150"
              style={{
                left: Math.max(96, Math.min(tooltip.x, (containerRef.current?.clientWidth || 600) - 96)),
                top: Math.max(76, tooltip.y),
              }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: tooltip.color }}
                />
                <p className="text-xs font-bold text-white">{tooltip.name}</p>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300">{tooltip.category}</p>
              <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                Hooked · Tension {tooltip.strainPct}%
              </p>
            </div>
          ) : null}
        </div>

        {/* Interactive platform strip — synced with 3D orbit (mobile scrollable, desktop centered) */}
        <div className="border-t border-slate-800/80 bg-[#070c1a]/95 px-3 py-2.5 sm:px-5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:justify-center [&::-webkit-scrollbar]:hidden">
            {HUB_CONFIGS.map((hub) => {
              const selected = activeId === hub.id;
              return (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => {
                    const next = activeId === hub.id ? null : hub.id;
                    focusedIdRef.current = next;
                    setActiveId(next);
                    handlePulse(hub.id);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    selected
                      ? "border-indigo-400 bg-indigo-500/25 text-white shadow-sm"
                      : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white"
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: hub.color }}
                  />
                  {hub.shortName}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <p className="mx-auto mt-3 max-w-2xl text-center text-xs leading-relaxed text-fg-muted sm:text-sm">
        HiddenMac tethers every exam and proctor app inside its own isolated machine while your host stays completely outside.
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
