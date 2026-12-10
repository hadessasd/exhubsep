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

// 7 flagship exam & proctoring platforms with razor-sharp vector SVG marks
const HUB_CONFIGS: HubConfig[] = [
  // Inner flagship ring — 3 primary exam/lockdown targets spaced cleanly 120° apart
  {
    id: "sat",
    name: "SAT Bluebook",
    shortName: "SAT",
    category: "Digital Exam Suite",
    src: "/brands/orbit/sat.svg",
    color: "#2563eb",
    ring: "inner",
    orbitRadius: 152,
    baseAngle: 0.42,
    orbitSpeed: 0.0022,
    hubRadius: 31,
    satCount: 2,
    satRadius: 43,
    satSpeed: 0.016,
    escapePhase: 0.4,
    escapeFreq: 0.54,
  },
  {
    id: "act",
    name: "ACT Testing",
    shortName: "ACT",
    category: "Digital Exam Suite",
    src: "/brands/orbit/act.svg",
    color: "#e11d48",
    ring: "inner",
    orbitRadius: 152,
    baseAngle: 2.51,
    orbitSpeed: 0.0022,
    hubRadius: 31,
    satCount: 2,
    satRadius: 43,
    satSpeed: -0.015,
    escapePhase: 2.2,
    escapeFreq: 0.5,
  },
  {
    id: "respondus",
    name: "Respondus LockDown",
    shortName: "LockDown",
    category: "Lockdown Browser",
    src: "/brands/orbit/respondus.svg",
    color: "#dc2626",
    ring: "inner",
    orbitRadius: 152,
    baseAngle: 4.61,
    orbitSpeed: 0.0022,
    hubRadius: 30,
    satCount: 2,
    satRadius: 42,
    satSpeed: 0.014,
    escapePhase: 4.1,
    escapeFreq: 0.52,
  },
  // Outer proctor ring — 4 proctoring & exam suites spaced 90° apart
  {
    id: "honorlock",
    name: "Honorlock",
    shortName: "Honorlock",
    category: "Proctoring Suite",
    src: "/brands/orbit/honorlock.svg",
    color: "#2563eb",
    ring: "outer",
    orbitRadius: 244,
    baseAngle: 0.88,
    orbitSpeed: -0.00135,
    hubRadius: 28,
    satCount: 2,
    satRadius: 39,
    satSpeed: -0.014,
    escapePhase: 1.0,
    escapeFreq: 0.46,
  },
  {
    id: "proctorio",
    name: "Proctorio",
    shortName: "Proctorio",
    category: "Proctoring Suite",
    src: "/brands/orbit/proctorio.svg",
    color: "#65a30d",
    ring: "outer",
    orbitRadius: 244,
    baseAngle: 2.45,
    orbitSpeed: -0.00135,
    hubRadius: 28,
    satCount: 2,
    satRadius: 39,
    satSpeed: 0.013,
    escapePhase: 2.8,
    escapeFreq: 0.44,
  },
  {
    id: "examplify",
    name: "Examplify",
    shortName: "Examplify",
    category: "ExamSoft Isolation",
    src: "/brands/orbit/examplify.svg",
    color: "#0284c7",
    ring: "outer",
    orbitRadius: 244,
    baseAngle: 4.02,
    orbitSpeed: -0.00135,
    hubRadius: 28,
    satCount: 2,
    satRadius: 39,
    satSpeed: -0.012,
    escapePhase: 4.5,
    escapeFreq: 0.48,
  },
  {
    id: "seb",
    name: "Safe Exam Browser",
    shortName: "Safe Exam",
    category: "Lockdown Browser",
    src: "/brands/orbit/seb.svg",
    color: "#ea580c",
    ring: "outer",
    orbitRadius: 244,
    baseAngle: 5.59,
    orbitSpeed: -0.00135,
    hubRadius: 28,
    satCount: 2,
    satRadius: 39,
    satSpeed: 0.015,
    escapePhase: 5.9,
    escapeFreq: 0.45,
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
  const r = parseInt(clean.slice(0, 2), 16) || 79;
  const g = parseInt(clean.slice(2, 4), 16) || 70;
  const b = parseInt(clean.slice(4, 6), 16) || 229;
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

    let width = 640;
    let height = 480;
    let dpr = 1;
    let sceneScale = 1;
    let centerX = 320;
    let centerY = 240;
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

    // Real HiddenMac macOS app icon (extracted from AppIcon.icns)
    const coreImg = new Image();
    let coreImgLoaded = false;
    coreImg.src = "/hiddenmac-app-icon.png";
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
        radiusOffset: i % 2 === 0 ? 0 : 3.5,
        size: i % 2 === 0 ? 2.5 : 1.9,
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
            speed: 0.024,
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
            speed: 0.019 + (i % 3) * 0.003,
            color: h.color,
          });
        }, i * 70);
      });
    }

    triggerPulseRef.current = emitPulse;

    function resize() {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(290, Math.floor(rect.width));
      height = Math.max(360, Math.floor(rect.height));
      isMobile = width < 520;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Keep outer orbit (244 * 2 + medallions) 100% visible with generous breathing room
      const fitX = (width - (isMobile ? 42 : 68)) / 560;
      const fitY = (height - (isMobile ? 84 : 88)) / 340;
      sceneScale = Math.max(0.46, Math.min(1.12, Math.min(fitX, fitY)));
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
      const waveA = Math.sin(t * hub.escapeFreq + hub.escapePhase);
      const waveB = Math.sin(t * hub.escapeFreq * 1.6 + hub.escapePhase * 1.3);
      const raw = Math.max(0, waveA * 0.65 + waveB * 0.35 - 0.14);
      let strain = Math.min(1, raw * 1.15);
      if (isHovered) strain = Math.max(strain, 0.72);
      const pullOut = strain * (hub.ring === "inner" ? 8.5 : 12);
      const angularLag = strain * 0.03 * (hub.orbitSpeed >= 0 ? -1 : 1);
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
      const baseDepthScale = 0.8 + depthNorm * 0.32;
      hub.scale = baseDepthScale * sceneScale * (isFocused ? 1.1 : 1);

      // Anchor pin on 3D titanium core collar ring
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

      // Welded eyelet on inner rim of logo medallion facing core
      const dx = hub.anchorX - hub.screenX;
      const dy = hub.anchorY - hub.screenY;
      const dist = Math.hypot(dx, dy) || 1;
      const ix = dx / dist;
      const iy = dy / dist;

      const badgeR = hub.hubRadius * hub.scale;
      hub.eyeletX = hub.screenX + ix * (badgeR + 3.4 * hub.scale);
      hub.eyeletY = hub.screenY + iy * (badgeR + 3.4 * hub.scale);

      const midX = (hub.anchorX + hub.eyeletX) * 0.5;
      const midY = (hub.anchorY + hub.eyeletY) * 0.5;
      const perpX = -iy;
      const perpY = ix;
      const slackFactor = 1 - hub.tetherStrain * 0.52;
      const sag = (hub.depth * 16 + 9) * sceneScale * slackFactor;
      hub.ctrlX = midX + perpX * sag * 0.42;
      hub.ctrlY = midY + Math.abs(perpY) * sag * 0.3 + sag * 0.46;
    }

    function drawSeamlessStealthField(tiltRatio: number, planeAngle: number) {
      // Transparent clear — blends seamlessly right into the light website background!
      ctx.clearRect(0, 0, width, height);

      // Soft ambient indigo/sky halo blending naturally into the light canvas
      const aura = ctx.createRadialGradient(
        centerX,
        centerY,
        14 * sceneScale,
        centerX,
        centerY,
        280 * sceneScale,
      );
      aura.addColorStop(0, "rgba(79, 70, 229, 0.14)");
      aura.addColorStop(0.45, "rgba(14, 165, 233, 0.06)");
      aura.addColorStop(1, "rgba(248, 250, 252, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(planeAngle);

      // Stealth radar sweep wedge subtly scanning across the 3D tilted orbital plane
      ctx.save();
      ctx.scale(1, tiltRatio);
      const sweepAngle = time * 0.65;
      const radarR = 262 * sceneScale;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radarR, sweepAngle - 0.55, sweepAngle);
      ctx.closePath();
      const sweepGrad = ctx.createRadialGradient(0, 0, 24 * sceneScale, 0, 0, radarR);
      sweepGrad.addColorStop(0, "rgba(79, 70, 229, 0.16)");
      sweepGrad.addColorStop(0.65, "rgba(14, 165, 233, 0.07)");
      sweepGrad.addColorStop(1, "rgba(14, 165, 233, 0)");
      ctx.fillStyle = sweepGrad;
      ctx.fill();

      // Leading stealth scan beam line
      ctx.beginPath();
      ctx.moveTo(Math.cos(sweepAngle) * 56 * sceneScale, Math.sin(sweepAngle) * 56 * sceneScale);
      ctx.lineTo(Math.cos(sweepAngle) * radarR, Math.sin(sweepAngle) * radarR);
      ctx.strokeStyle = "rgba(79, 70, 229, 0.24)";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Expanding stealth sonar ring
      const sonarPhase = (time * 0.32) % 1;
      const sonarR = (62 + sonarPhase * 215) * sceneScale;
      const sonarAlpha = (1 - sonarPhase) * 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, sonarR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(79, 70, 229, ${sonarAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // Outer orbit ellipse (crisp architectural dashed track)
      const outerR = 244 * sceneScale;
      ctx.beginPath();
      ctx.ellipse(0, 0, outerR, outerR * tiltRatio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(100, 116, 139, 0.28)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 8]);
      ctx.stroke();

      // Inner orbit ellipse
      const innerR = 152 * sceneScale;
      ctx.beginPath();
      ctx.ellipse(0, 0, innerR, innerR * tiltRatio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(79, 70, 229, 0.34)";
      ctx.lineWidth = 1.45;
      ctx.setLineDash([]);
      ctx.stroke();

      // Precision rotating stealth calibration ring with tick marks
      const calR = 96 * sceneScale;
      ctx.save();
      ctx.scale(1, tiltRatio);
      ctx.rotate(time * 0.25);
      ctx.beginPath();
      ctx.arc(0, 0, calR, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(14, 165, 233, 0.26)";
      ctx.lineWidth = 1;
      ctx.setLineDash([12, 9, 3, 9]);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < 24; i++) {
        const a = (Math.PI * 2 * i) / 24;
        const len = i % 6 === 0 ? 7 * sceneScale : 3.2 * sceneScale;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (calR - len * 0.5), Math.sin(a) * (calR - len * 0.5));
        ctx.lineTo(Math.cos(a) * (calR + len * 0.5), Math.sin(a) * (calR + len * 0.5));
        ctx.strokeStyle =
          i % 6 === 0 ? "rgba(79, 70, 229, 0.45)" : "rgba(100, 116, 139, 0.22)";
        ctx.lineWidth = i % 6 === 0 ? 1.5 : 0.9;
        ctx.stroke();
      }
      ctx.restore();

      // Core 3D metallic tether collar ring
      const collarR = CORE_COLLAR_R * sceneScale;
      ctx.beginPath();
      ctx.ellipse(0, 0, collarR, collarR * tiltRatio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(79, 70, 229, 0.48)";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.restore();
    }

    function drawHookedTether(hub: HubState) {
      const depthNorm = (hub.depth + 1) * 0.5;
      const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
      const alpha = Math.min(1, 0.48 + depthNorm * 0.46 + (isFocused ? 0.16 : 0));

      ctx.save();
      ctx.lineCap = "round";

      // 1. Soft colored tension aura
      ctx.beginPath();
      ctx.moveTo(hub.anchorX, hub.anchorY);
      ctx.quadraticCurveTo(hub.ctrlX, hub.ctrlY, hub.eyeletX, hub.eyeletY);
      ctx.strokeStyle = hexToRgba(hub.color, (0.14 + hub.tetherStrain * 0.2) * alpha);
      ctx.lineWidth = (5.4 + hub.tetherStrain * 2.2) * sceneScale;
      ctx.stroke();

      // 2. Brushed-steel / brand-tinted tension cable (crisp against light backdrop)
      const cableGrad = ctx.createLinearGradient(
        hub.anchorX,
        hub.anchorY,
        hub.eyeletX,
        hub.eyeletY,
      );
      cableGrad.addColorStop(0, `rgba(79, 70, 229, ${(0.82 * alpha).toFixed(3)})`);
      cableGrad.addColorStop(0.5, hexToRgba(hub.color, 0.85 * alpha));
      cableGrad.addColorStop(1, `rgba(51, 65, 85, ${(0.92 * alpha).toFixed(3)})`);

      ctx.beginPath();
      ctx.moveTo(hub.anchorX, hub.anchorY);
      ctx.quadraticCurveTo(hub.ctrlX, hub.ctrlY, hub.eyeletX, hub.eyeletY);
      ctx.strokeStyle = cableGrad;
      ctx.lineWidth = (1.7 + hub.tetherStrain * 0.65 + (isFocused ? 0.4 : 0)) * sceneScale;
      ctx.stroke();

      // 3. Animated inward pull-back energy dashes
      ctx.beginPath();
      ctx.moveTo(hub.anchorX, hub.anchorY);
      ctx.quadraticCurveTo(hub.ctrlX, hub.ctrlY, hub.eyeletX, hub.eyeletY);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.72 + hub.tetherStrain * 0.25) * alpha})`;
      ctx.lineWidth = 1.05 * sceneScale;
      ctx.setLineDash([4 * sceneScale, 12 * sceneScale]);
      ctx.lineDashOffset = time * (24 + hub.tetherStrain * 26) * sceneScale;
      ctx.stroke();
      ctx.setLineDash([]);

      // 4. Core collar metallic anchor pin
      const pinR = (2.8 + (isFocused ? 0.8 : 0)) * sceneScale;
      ctx.beginPath();
      ctx.arc(hub.anchorX, hub.anchorY, pinR, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = hexToRgba(hub.color, 0.92 * alpha);
      ctx.stroke();

      // 5. Physical welded metallic eyelet + forged steel J-hook + crimp collar clasping the logo
      const tx = hub.eyeletX - hub.ctrlX;
      const ty = hub.eyeletY - hub.ctrlY;
      const hookAngle = Math.atan2(ty, tx);
      const hs = hub.scale;

      ctx.save();
      ctx.translate(hub.eyeletX, hub.eyeletY);
      ctx.rotate(hookAngle);

      // Welded metallic eyelet ring attached directly to logo medallion edge
      ctx.beginPath();
      ctx.arc(0, 0, 4.5 * hs, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.9 * hs;
      ctx.strokeStyle = `rgba(51, 65, 85, ${(0.95 * alpha).toFixed(3)})`;
      ctx.stroke();

      // Bore center dot
      ctx.beginPath();
      ctx.arc(0, 0, 1.9 * hs, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(hub.color, 0.8 * alpha);
      ctx.fill();

      // Forged brushed-steel J-hook curving around and through the eyelet
      ctx.beginPath();
      ctx.moveTo(-10.8 * hs, 0);
      ctx.lineTo(-4.7 * hs, 0);
      ctx.arc(0, 0.85 * hs, 4.8 * hs, Math.PI, -0.35, true);
      ctx.strokeStyle = `rgba(30, 41, 59, ${(0.95 * alpha).toFixed(3)})`;
      ctx.lineWidth = 2.2 * hs;
      ctx.stroke();

      // Metallic specular gleam on J-hook
      ctx.beginPath();
      ctx.arc(0, 0.85 * hs, 4.8 * hs, Math.PI * 0.9, 0.12, true);
      ctx.strokeStyle = `rgba(226, 232, 240, ${(0.9 * alpha).toFixed(3)})`;
      ctx.lineWidth = 0.85 * hs;
      ctx.stroke();

      // Crimp collar sleeve joining the tension cable to the J-hook shank
      ctx.fillStyle = "#475569";
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 0.75 * hs;
      roundRect(ctx, -13.0 * hs, -2.2 * hs, 5.0 * hs, 4.4 * hs, 1.5 * hs);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    }

    function drawHubMedallion(hub: HubState) {
      const depthNorm = (hub.depth + 1) * 0.5;
      const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
      const alpha = Math.min(1, 0.76 + depthNorm * 0.24 + (isFocused ? 0.15 : 0));
      const r = hub.hubRadius * hub.scale;
      const x = hub.screenX;
      const y = hub.screenY;

      ctx.save();
      ctx.globalAlpha = alpha;

      // 1. Subtle orbiting sub-ring & micro-satellites
      const satOrbitR = hub.satRadius * hub.scale;
      ctx.beginPath();
      ctx.arc(x, y, satOrbitR, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(hub.color, isFocused ? 0.4 : 0.2);
      ctx.lineWidth = 0.9 * sceneScale;
      ctx.setLineDash([2.5 * sceneScale, 5.5 * sceneScale]);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const sat of hub.satellites) {
        const sr = satOrbitR + sat.radiusOffset * hub.scale;
        const sx = x + Math.cos(sat.angle) * sr;
        const sy = y + Math.sin(sat.angle) * sr;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(sat.angle) * (r + 1), y + Math.sin(sat.angle) * (r + 1));
        ctx.lineTo(sx, sy);
        ctx.strokeStyle = hexToRgba(hub.color, 0.28);
        ctx.lineWidth = 0.8;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx, sy, sat.size * hub.scale * 0.95, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = hub.color;
        ctx.stroke();
      }

      // 2. Soft colored elevation halo
      const glowGrad = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 1.75);
      glowGrad.addColorStop(0, hexToRgba(hub.color, isFocused ? 0.28 : 0.14));
      glowGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.75, 0, Math.PI * 2);
      ctx.fill();

      // 3. Outer 3D ceramic-silver bezel with realistic soft light-mode cast shadow
      const bezelGrad = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
      bezelGrad.addColorStop(0, "#ffffff");
      bezelGrad.addColorStop(0.55, hexToRgba(hub.color, 0.82));
      bezelGrad.addColorStop(1, "#334155");

      ctx.save();
      ctx.shadowColor = "rgba(15, 23, 42, 0.22)";
      ctx.shadowBlur = 18 * hub.scale;
      ctx.shadowOffsetY = 7 * hub.scale;
      ctx.beginPath();
      ctx.arc(x, y, r + 2.4 * hub.scale, 0, Math.PI * 2);
      ctx.fillStyle = bezelGrad;
      ctx.fill();
      ctx.restore();

      // 4. Crisp white interior plate + clipped vector logo (zero distortion, 100% legible)
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r - 1.2 * hub.scale, 0, Math.PI * 2);
      ctx.clip();

      if (hub.img && hub.img.naturalWidth > 0) {
        const box = (r - 1.8 * hub.scale) * 2;
        ctx.drawImage(hub.img, x - box * 0.5, y - box * 0.5, box, box);
      } else {
        ctx.fillStyle = "#0f172a";
        ctx.font = `700 ${Math.max(10, Math.round(11 * hub.scale))}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(hub.shortName, x, y);
      }

      // Subtle 3D glass top gloss sheen
      const gloss = ctx.createLinearGradient(x, y - r, x, y + r * 0.25);
      gloss.addColorStop(0, "rgba(255, 255, 255, 0.34)");
      gloss.addColorStop(0.6, "rgba(255, 255, 255, 0.03)");
      gloss.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = gloss;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();

      // Inner rim border
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = isFocused
        ? hexToRgba(hub.color, 1)
        : "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = (isFocused ? 2.2 : 1.4) * hub.scale;
      ctx.stroke();

      // 5. Clean light frosted pill label directly below medallion
      const fontSize = Math.max(9.5, Math.min(11.5, 10.6 * hub.scale));
      ctx.font = `700 ${fontSize.toFixed(1)}px Inter, system-ui, sans-serif`;
      const label = hub.shortName;
      const textW = ctx.measureText(label).width;
      const pillW = textW + 14 * Math.max(0.75, hub.scale);
      const pillH = Math.max(16, 17.5 * hub.scale);
      const pillX = x - pillW * 0.5;
      const pillY = y + r + 5.5 * hub.scale;

      ctx.save();
      ctx.shadowColor = "rgba(15, 23, 42, 0.12)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = isFocused ? "#0f172a" : "rgba(255, 255, 255, 0.94)";
      ctx.strokeStyle = isFocused
        ? hexToRgba(hub.color, 0.95)
        : "rgba(203, 213, 225, 0.95)";
      ctx.lineWidth = 1;
      roundRect(ctx, pillX, pillY, pillW, pillH, pillH * 0.5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = isFocused ? "#ffffff" : "#0f172a";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x, pillY + pillH * 0.52);

      ctx.restore();
    }

    function drawCenterCore() {
      const s = sceneScale;
      const floatY = Math.sin(time * 2.0) * 3.5 * s;
      const iconSize = 86 * s;
      const coreR = 44 * s;

      ctx.save();
      ctx.translate(centerX, centerY);

      // Soft ambient cast shadow on light ground plane
      ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
      ctx.beginPath();
      ctx.ellipse(0, 52 * s, 46 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Expanding core pulse ripples
      for (const rip of ripples) {
        ctx.beginPath();
        ctx.arc(0, 0, rip.radius * s, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(rip.color, rip.alpha * 0.8);
        ctx.lineWidth = 2 * s;
        ctx.stroke();
      }

      // Rotating 3D stealth gimbal rings around HiddenMac icon
      ctx.save();
      ctx.rotate(time * 0.5);
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 14 * s, 0.25, Math.PI * 0.85);
      ctx.strokeStyle = "rgba(79, 70, 229, 0.55)";
      ctx.lineWidth = 2.0 * s;
      ctx.lineCap = "round";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, coreR + 14 * s, Math.PI + 0.25, Math.PI * 1.85);
      ctx.strokeStyle = "rgba(14, 165, 233, 0.55)";
      ctx.lineWidth = 2.0 * s;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-time * 0.35);
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 8 * s, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(99, 102, 241, 0.28)";
      ctx.lineWidth = 1.1 * s;
      ctx.setLineDash([4 * s, 6 * s]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Real HiddenMac macOS App Icon (squircle floating cleanly in 3D!)
      ctx.save();
      ctx.translate(0, floatY);
      ctx.shadowColor = "rgba(37, 99, 235, 0.28)";
      ctx.shadowBlur = 26 * s;
      ctx.shadowOffsetY = 10 * s;

      if (coreImgLoaded && coreImg.naturalWidth > 0) {
        ctx.drawImage(
          coreImg,
          -iconSize * 0.5,
          -iconSize * 0.5,
          iconSize,
          iconSize,
        );
      } else {
        // Fallback squircle matching AppIcon.icns
        const half = iconSize * 0.44;
        roundRect(ctx, -half, -half, half * 2, half * 2, 18 * s);
        ctx.fillStyle = "#f8fafc";
        ctx.fill();
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 2 * s;
        ctx.stroke();
      }
      ctx.restore();

      // Crisp floating HiddenMac badge underneath
      const capW = Math.max(94, 106 * s);
      const capH = Math.max(20, 22 * s);
      const capY = coreR + 12 * s;
      ctx.save();
      ctx.shadowColor = "rgba(15, 23, 42, 0.14)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "rgba(99, 102, 241, 0.55)";
      ctx.lineWidth = 1.2;
      roundRect(ctx, -capW * 0.5, capY, capW, capH, capH * 0.5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#ffffff";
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
          ripples.push({ radius: 44, alpha: 0.72, color: p.color });
          pulses.splice(i, 1);
          continue;
        }
        const pt = quadPoint(
          p.t,
          hub.eyeletX,
          hub.eyeletY,
          hub.ctrlX,
          hub.ctrlY,
          hub.anchorX,
          hub.anchorY,
        );
        const r = 3.6 * sceneScale;
        const glow = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, r * 3.2);
        glow.addColorStop(0, "#ffffff");
        glow.addColorStop(0.35, hexToRgba(p.color, 0.95));
        glow.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rip = ripples[i]!;
        rip.radius += 1.75;
        rip.alpha *= 0.945;
        if (rip.alpha < 0.03) ripples.splice(i, 1);
      }
    }

    function detectHoveredHub(): HubState | null {
      if (!pointer.active) return null;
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
        if (pulseTimer > 2.0) {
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

      pointer.nx += (pointer.targetNx - pointer.nx) * 0.07;
      pointer.ny += (pointer.targetNy - pointer.ny) * 0.07;

      const baseTilt = isMobile ? 0.56 : 0.45;
      const tiltRatio = baseTilt + pointer.ny * 0.07;
      const planeAngle = (isMobile ? -0.06 : -0.11) + pointer.nx * 0.055;
      centerX = width * 0.5 + pointer.nx * (isMobile ? 5 : 11);
      centerY = height * 0.49 + pointer.ny * (isMobile ? 4 : 8);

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
          strainPct: Math.round(64 + hit.tetherStrain * 34),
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
            strainPct: Math.round(64 + focused.tetherStrain * 34),
          });
        }
      } else {
        setTooltip((prev) => (prev ? null : prev));
      }

      drawSeamlessStealthField(tiltRatio, planeAngle);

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
    <div id="section-hiddenmac" className="relative scroll-mt-24">
      {/* Subtle floating stealth HUD controls blended right over the transparent orbit */}
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-xs backdrop-blur-md">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          Stealth Isolation Active · 7 Suites Hooked
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handlePulse()}
            className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-primary shadow-xs backdrop-blur-md transition hover:bg-primary-soft"
          >
            <Radio className="h-3 w-3" />
            Pulse
          </button>
          <button
            type="button"
            onClick={handleTogglePause}
            className="inline-flex items-center gap-1 rounded-full border border-border bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-fg-muted shadow-xs backdrop-blur-md transition hover:text-fg"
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

      {/* Seamless transparent 3D Orbital Constellation — floats right into the light website background */}
      <div
        ref={containerRef}
        className="relative h-[370px] w-full select-none sm:h-[440px] lg:h-[490px]"
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full touch-pan-y"
          aria-label="HiddenMac 3D tethered orbital constellation showing SAT, ACT, Respondus LockDown, Honorlock, Proctorio, Examplify, and Safe Exam Browser physically hooked to the HiddenMac core"
        />

        {/* Crisp light-glass interactive tooltip */}
        {tooltip ? (
          <div
            className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full rounded-xl border border-slate-200/95 bg-white/95 px-3 py-2 text-left shadow-xl backdrop-blur-md transition-opacity duration-150"
            style={{
              left: Math.max(
                92,
                Math.min(tooltip.x, (containerRef.current?.clientWidth || 560) - 92),
              ),
              top: Math.max(66, tooltip.y),
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: tooltip.color }}
              />
              <p className="text-xs font-bold text-slate-900">{tooltip.name}</p>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">{tooltip.category}</p>
            <p className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
              <ShieldCheck className="h-3 w-3" />
              Hooked · Tether Tension {tooltip.strainPct}%
            </p>
          </div>
        ) : null}
      </div>

      {/* Clean synced platform strip blended underneath */}
      <div className="mt-1 flex items-center gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:justify-center [&::-webkit-scrollbar]:hidden">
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
                  ? "border-primary bg-primary text-white shadow-xs"
                  : "border-slate-200/90 bg-white/80 text-slate-700 backdrop-blur-sm hover:border-primary/40 hover:text-primary"
              }`}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: selected ? "#ffffff" : hub.color }}
              />
              {hub.shortName}
            </button>
          );
        })}
      </div>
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
