import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, Radio, ShieldCheck } from "lucide-react";

type HubConfig = {
  id: string;
  name: string;
  shortName: string;
  category: string;
  src: string;
  color: string;
  plateBg?: string;
  orbit: 0 | 1 | 2;
  orbitRadius: number;
  baseAngle: number;
  orbitSpeed: number;
  hubRadius: number;
  escapePhase: number;
  escapeFreq: number;
};

// 12 real official exam & proctoring platforms across 3 wide, clean 3D orbits
const HUB_CONFIGS: HubConfig[] = [
  // Orbit 1 (Inner — Flagship Exams)
  {
    id: "sat",
    name: "SAT Bluebook",
    shortName: "SAT",
    category: "Digital Exam Suite",
    src: "/brands/orbit-real/sat.png",
    color: "#2563eb",
    plateBg: "#18181b",
    orbit: 0,
    orbitRadius: 138,
    baseAngle: 0.4,
    orbitSpeed: 0.0022,
    hubRadius: 27,
    escapePhase: 0.3,
    escapeFreq: 0.5,
  },
  {
    id: "act",
    name: "ACT Testing",
    shortName: "ACT",
    category: "Digital Exam Suite",
    src: "/brands/orbit/act.jpg",
    color: "#e11d48",
    orbit: 0,
    orbitRadius: 138,
    baseAngle: 2.5,
    orbitSpeed: 0.0022,
    hubRadius: 27,
    escapePhase: 2.1,
    escapeFreq: 0.48,
  },
  {
    id: "ets",
    name: "GRE · ETS",
    shortName: "GRE",
    category: "Graduate Exam Suite",
    src: "/brands/orbit-real/ets.png",
    color: "#0284c7",
    plateBg: "#0d3b4c",
    orbit: 0,
    orbitRadius: 138,
    baseAngle: 4.6,
    orbitSpeed: 0.0022,
    hubRadius: 26,
    escapePhase: 4.0,
    escapeFreq: 0.52,
  },

  // Orbit 2 (Middle — Core Lockdown & Proctors)
  {
    id: "respondus",
    name: "Respondus LockDown",
    shortName: "Respondus",
    category: "Lockdown Browser",
    src: "/brands/orbit-real/respondus.png",
    color: "#c2410c",
    orbit: 1,
    orbitRadius: 226,
    baseAngle: 0.85,
    orbitSpeed: -0.00145,
    hubRadius: 25,
    escapePhase: 1.0,
    escapeFreq: 0.44,
  },
  {
    id: "honorlock",
    name: "Honorlock",
    shortName: "Honorlock",
    category: "Proctoring Suite",
    src: "/brands/orbit-real/honorlock.png",
    color: "#2563eb",
    orbit: 1,
    orbitRadius: 226,
    baseAngle: 2.42,
    orbitSpeed: -0.00145,
    hubRadius: 25,
    escapePhase: 2.6,
    escapeFreq: 0.46,
  },
  {
    id: "proctorio",
    name: "Proctorio",
    shortName: "Proctorio",
    category: "Proctoring Suite",
    src: "/brands/orbit-real/proctorio.png",
    color: "#65a30d",
    orbit: 1,
    orbitRadius: 226,
    baseAngle: 3.99,
    orbitSpeed: -0.00145,
    hubRadius: 25,
    escapePhase: 4.3,
    escapeFreq: 0.43,
  },
  {
    id: "seb",
    name: "Safe Exam Browser",
    shortName: "Safe Exam",
    category: "Lockdown Browser",
    src: "/brands/orbit-real/seb.png",
    color: "#ea580c",
    orbit: 1,
    orbitRadius: 226,
    baseAngle: 5.56,
    orbitSpeed: -0.00145,
    hubRadius: 25,
    escapePhase: 5.8,
    escapeFreq: 0.45,
  },

  // Orbit 3 (Outer — Extended Proctoring & Testing Suites)
  {
    id: "examplify",
    name: "Examplify",
    shortName: "Examplify",
    category: "ExamSoft Isolation",
    src: "/brands/orbit-real/examplify.png",
    color: "#0284c7",
    orbit: 2,
    orbitRadius: 316,
    baseAngle: 0.25,
    orbitSpeed: 0.001,
    hubRadius: 23,
    escapePhase: 0.7,
    escapeFreq: 0.4,
  },
  {
    id: "proctoru",
    name: "ProctorU · Meazure",
    shortName: "ProctorU",
    category: "Live Proctoring",
    src: "/brands/orbit-real/proctoru.png",
    color: "#0d9488",
    orbit: 2,
    orbitRadius: 316,
    baseAngle: 1.5,
    orbitSpeed: 0.001,
    hubRadius: 23,
    escapePhase: 1.9,
    escapeFreq: 0.42,
  },
  {
    id: "pearson",
    name: "Pearson VUE",
    shortName: "Pearson",
    category: "Testing Platform",
    src: "/brands/orbit-real/pearson.png",
    color: "#312e81",
    orbit: 2,
    orbitRadius: 316,
    baseAngle: 2.76,
    orbitSpeed: 0.001,
    hubRadius: 23,
    escapePhase: 3.1,
    escapeFreq: 0.39,
  },
  {
    id: "canvas",
    name: "Canvas LMS",
    shortName: "Canvas",
    category: "Proctored Assessments",
    src: "/brands/orbit-real/canvas.png",
    color: "#dc2626",
    plateBg: "#d9381e",
    orbit: 2,
    orbitRadius: 316,
    baseAngle: 4.02,
    orbitSpeed: 0.001,
    hubRadius: 23,
    escapePhase: 4.4,
    escapeFreq: 0.41,
  },
  {
    id: "talview",
    name: "Talview",
    shortName: "Talview",
    category: "AI Proctoring",
    src: "/brands/orbit-real/talview.png",
    color: "#1d4ed8",
    plateBg: "#1d4ed8",
    orbit: 2,
    orbitRadius: 316,
    baseAngle: 5.28,
    orbitSpeed: 0.001,
    hubRadius: 23,
    escapePhase: 5.5,
    escapeFreq: 0.38,
  },
];

const ORBIT_RADII = [138, 226, 316] as const;
const CORE_COLLAR_R = 52;

type HubState = HubConfig & {
  img: HTMLImageElement | null;
  angle: number;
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
};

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

    let width = 760;
    let height = 460;
    let dpr = 1;
    let sceneScale = 1;
    let centerX = 380;
    let centerY = 230;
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
            speed: 0.02 + (i % 3) * 0.0025,
            color: h.color,
          });
        }, i * 55);
      });
    }

    triggerPulseRef.current = emitPulse;

    function resize() {
      const rect = container.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(300, Math.floor(rect.width));
      height = Math.max(340, Math.floor(rect.height));
      isMobile = width < 540;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Fit all 3 wide orbits (316 * 2 + badges ~ 700px) cleanly inside desktop or mobile frame
      const fitX = (width - (isMobile ? 36 : 56)) / 690;
      const fitY = (height - (isMobile ? 76 : 76)) / 365;
      sceneScale = Math.max(0.41, Math.min(1.16, Math.min(fitX, fitY)));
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

    function updateHubGeometry(
      hub: HubState,
      tiltRatio: number,
      planeAngle: number,
      cx: number,
      cy: number,
    ) {
      const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
      const wave = Math.sin(time * hub.escapeFreq + hub.escapePhase);
      let strain = Math.max(0, wave - 0.25) * 1.1;
      if (isFocused) strain = Math.max(strain, 0.72);
      const pullOut = strain * (hub.orbit === 0 ? 6 : hub.orbit === 1 ? 8 : 10);
      const angularLag = strain * 0.022 * (hub.orbitSpeed >= 0 ? -1 : 1);

      hub.tetherStrain += (strain - hub.tetherStrain) * 0.09;
      hub.pullOffset += (pullOut - hub.pullOffset) * 0.09;
      hub.angularLag += (angularLag - hub.angularLag) * 0.09;

      const effectiveAngle = hub.angle + hub.angularLag;
      const r = (hub.orbitRadius + hub.pullOffset) * sceneScale;
      const pos = projectOrbit(r, effectiveAngle, tiltRatio, planeAngle, cx, cy);

      hub.screenX = pos.x;
      hub.screenY = pos.y;
      hub.depth = pos.depth;
      const depthNorm = (pos.depth + 1) * 0.5;
      hub.scale = (0.8 + depthNorm * 0.3) * sceneScale * (isFocused ? 1.12 : 1);

      // Anchor pin on core collar ring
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

      // Welded eyelet on logo medallion edge facing core
      const dx = hub.anchorX - hub.screenX;
      const dy = hub.anchorY - hub.screenY;
      const dist = Math.hypot(dx, dy) || 1;
      const ix = dx / dist;
      const iy = dy / dist;

      const badgeR = hub.hubRadius * hub.scale;
      hub.eyeletX = hub.screenX + ix * (badgeR + 3 * hub.scale);
      hub.eyeletY = hub.screenY + iy * (badgeR + 3 * hub.scale);

      const midX = (hub.anchorX + hub.eyeletX) * 0.5;
      const midY = (hub.anchorY + hub.eyeletY) * 0.5;
      const perpX = -iy;
      const perpY = ix;
      const slackFactor = 1 - hub.tetherStrain * 0.5;
      const sag = (hub.depth * 14 + 8) * sceneScale * slackFactor;
      hub.ctrlX = midX + perpX * sag * 0.38;
      hub.ctrlY = midY + Math.abs(perpY) * sag * 0.25 + sag * 0.42;
    }

    function drawSeamlessField(tiltRatio: number, planeAngle: number) {
      ctx.clearRect(0, 0, width, height);

      // Soft ambient light-indigo glow behind HiddenMac core
      const aura = ctx.createRadialGradient(
        centerX,
        centerY,
        10 * sceneScale,
        centerX,
        centerY,
        320 * sceneScale,
      );
      aura.addColorStop(0, "rgba(79, 70, 229, 0.12)");
      aura.addColorStop(0.5, "rgba(14, 165, 233, 0.05)");
      aura.addColorStop(1, "rgba(248, 250, 252, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(planeAngle);

      // Subtle stealth sonar ring expanding cleanly on the orbital plane
      ctx.save();
      ctx.scale(1, tiltRatio);
      const sonarPhase = (time * 0.28) % 1;
      const sonarR = (54 + sonarPhase * 280) * sceneScale;
      ctx.beginPath();
      ctx.arc(0, 0, sonarR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(79, 70, 229, ${((1 - sonarPhase) * 0.16).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      // 3 crisp, minimal tilted elliptical orbits
      ORBIT_RADII.forEach((baseR, idx) => {
        const r = baseR * sceneScale;
        ctx.beginPath();
        ctx.ellipse(0, 0, r, r * tiltRatio, 0, 0, Math.PI * 2);
        if (idx === 0) {
          ctx.strokeStyle = "rgba(79, 70, 229, 0.28)";
          ctx.lineWidth = 1.35;
          ctx.setLineDash([]);
        } else if (idx === 1) {
          ctx.strokeStyle = "rgba(100, 116, 139, 0.24)";
          ctx.lineWidth = 1.15;
          ctx.setLineDash([6, 8]);
        } else {
          ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
          ctx.lineWidth = 1.05;
          ctx.setLineDash([4, 9]);
        }
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Core metallic collar ring
      const collarR = CORE_COLLAR_R * sceneScale;
      ctx.beginPath();
      ctx.ellipse(0, 0, collarR, collarR * tiltRatio, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(79, 70, 229, 0.42)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.restore();
    }

    function drawHookedTether(hub: HubState) {
      const depthNorm = (hub.depth + 1) * 0.5;
      const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
      const alpha = Math.min(1, 0.34 + depthNorm * 0.52 + (isFocused ? 0.22 : 0));

      ctx.save();
      ctx.lineCap = "round";

      // Clean slender metallic tension cable
      const grad = ctx.createLinearGradient(
        hub.anchorX,
        hub.anchorY,
        hub.eyeletX,
        hub.eyeletY,
      );
      grad.addColorStop(0, `rgba(79, 70, 229, ${(0.55 * alpha).toFixed(3)})`);
      grad.addColorStop(0.6, hexToRgba(hub.color, 0.65 * alpha));
      grad.addColorStop(1, `rgba(51, 65, 85, ${(0.82 * alpha).toFixed(3)})`);

      ctx.beginPath();
      ctx.moveTo(hub.anchorX, hub.anchorY);
      ctx.quadraticCurveTo(hub.ctrlX, hub.ctrlY, hub.eyeletX, hub.eyeletY);
      ctx.strokeStyle = grad;
      ctx.lineWidth = (1.35 + (isFocused ? 0.55 : 0)) * sceneScale;
      ctx.stroke();

      // Subtle animated inward dash pull
      ctx.beginPath();
      ctx.moveTo(hub.anchorX, hub.anchorY);
      ctx.quadraticCurveTo(hub.ctrlX, hub.ctrlY, hub.eyeletX, hub.eyeletY);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.65 * alpha).toFixed(3)})`;
      ctx.lineWidth = 0.85 * sceneScale;
      ctx.setLineDash([3 * sceneScale, 14 * sceneScale]);
      ctx.lineDashOffset = time * 20 * sceneScale;
      ctx.stroke();
      ctx.setLineDash([]);

      // Core collar pin
      ctx.beginPath();
      ctx.arc(hub.anchorX, hub.anchorY, 2.2 * sceneScale, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = hexToRgba(hub.color, 0.85 * alpha);
      ctx.stroke();

      // Welded metallic eyelet + crisp steel J-hook clasping the logo medallion
      const tx = hub.eyeletX - hub.ctrlX;
      const ty = hub.eyeletY - hub.ctrlY;
      const hookAngle = Math.atan2(ty, tx);
      const hs = hub.scale;

      ctx.save();
      ctx.translate(hub.eyeletX, hub.eyeletY);
      ctx.rotate(hookAngle);

      ctx.beginPath();
      ctx.arc(0, 0, 3.8 * hs, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.6 * hs;
      ctx.strokeStyle = `rgba(51, 65, 85, ${(0.92 * alpha).toFixed(3)})`;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-9.2 * hs, 0);
      ctx.lineTo(-4.0 * hs, 0);
      ctx.arc(0, 0.7 * hs, 4.1 * hs, Math.PI, -0.35, true);
      ctx.strokeStyle = `rgba(30, 41, 59, ${(0.92 * alpha).toFixed(3)})`;
      ctx.lineWidth = 1.9 * hs;
      ctx.stroke();

      ctx.fillStyle = "#475569";
      roundRect(ctx, -11.2 * hs, -1.8 * hs, 4.2 * hs, 3.6 * hs, 1.2 * hs);
      ctx.fill();

      ctx.restore();
      ctx.restore();
    }

    function drawHubMedallion(hub: HubState) {
      const depthNorm = (hub.depth + 1) * 0.5;
      const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
      const alpha = Math.min(1, 0.76 + depthNorm * 0.24 + (isFocused ? 0.14 : 0));
      const r = hub.hubRadius * hub.scale;
      const x = hub.screenX;
      const y = hub.screenY;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Clean ceramic-white elevated badge with realistic soft cast shadow
      ctx.save();
      ctx.shadowColor = isFocused
        ? hexToRgba(hub.color, 0.34)
        : "rgba(15, 23, 42, 0.16)";
      ctx.shadowBlur = (isFocused ? 20 : 14) * hub.scale;
      ctx.shadowOffsetY = 5 * hub.scale;
      ctx.beginPath();
      ctx.arc(x, y, r + 2 * hub.scale, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();

      // Inner plate (white by default, or dark/brand tile for white-glyph logos)
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = hub.plateBg || "#ffffff";
      ctx.fill();

      // Clip & render crisp official brand logo
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r - 0.8 * hub.scale, 0, Math.PI * 2);
      ctx.clip();

      if (hub.img && hub.img.naturalWidth > 0) {
        const pad = hub.plateBg ? 2.4 * hub.scale : 4.2 * hub.scale;
        const maxBox = Math.max(8, (r - pad) * 2);
        const ratio = hub.img.naturalWidth / hub.img.naturalHeight;
        let dw = maxBox;
        let dh = maxBox / ratio;
        if (dh > maxBox) {
          dh = maxBox;
          dw = maxBox * ratio;
        }
        ctx.drawImage(hub.img, x - dw * 0.5, y - dh * 0.5, dw, dh);
      } else {
        ctx.fillStyle = hub.plateBg ? "#ffffff" : "#0f172a";
        ctx.font = `700 ${Math.max(9, Math.round(10 * hub.scale))}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(hub.shortName, x, y);
      }
      ctx.restore();

      // Crisp minimal rim
      ctx.beginPath();
      ctx.arc(x, y, r + 1.8 * hub.scale, 0, Math.PI * 2);
      ctx.strokeStyle = isFocused
        ? hexToRgba(hub.color, 0.95)
        : "rgba(203, 213, 225, 0.9)";
      ctx.lineWidth = (isFocused ? 2 : 1.2) * hub.scale;
      ctx.stroke();

      // Minimal frosted pill label below badge
      const fontSize = Math.max(8.8, Math.min(11, 10 * hub.scale));
      ctx.font = `600 ${fontSize.toFixed(1)}px Inter, system-ui, sans-serif`;
      const label = hub.shortName;
      const textW = ctx.measureText(label).width;
      const pillW = textW + 12 * Math.max(0.75, hub.scale);
      const pillH = Math.max(15, 16.5 * hub.scale);
      const pillX = x - pillW * 0.5;
      const pillY = y + r + 5 * hub.scale;

      ctx.fillStyle = isFocused ? "#0f172a" : "rgba(255, 255, 255, 0.92)";
      ctx.strokeStyle = isFocused
        ? hexToRgba(hub.color, 0.9)
        : "rgba(203, 213, 225, 0.85)";
      ctx.lineWidth = 0.9;
      roundRect(ctx, pillX, pillY, pillW, pillH, pillH * 0.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isFocused ? "#ffffff" : "#0f172a";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, x, pillY + pillH * 0.52);

      ctx.restore();
    }

    function drawCenterCore() {
      const s = sceneScale;
      const floatY = Math.sin(time * 2.0) * 3 * s;
      const iconSize = 84 * s;
      const coreR = 43 * s;

      ctx.save();
      ctx.translate(centerX, centerY);

      // Soft cast shadow on light canvas
      ctx.fillStyle = "rgba(15, 23, 42, 0.13)";
      ctx.beginPath();
      ctx.ellipse(0, 50 * s, 44 * s, 10 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pulse ripples
      for (const rip of ripples) {
        ctx.beginPath();
        ctx.arc(0, 0, rip.radius * s, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(rip.color, rip.alpha * 0.72);
        ctx.lineWidth = 1.8 * s;
        ctx.stroke();
      }

      // Clean subtle stealth gimbal arc
      ctx.save();
      ctx.rotate(time * 0.45);
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 12 * s, 0.25, Math.PI * 0.82);
      ctx.strokeStyle = "rgba(79, 70, 229, 0.48)";
      ctx.lineWidth = 1.8 * s;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 12 * s, Math.PI + 0.25, Math.PI * 1.82);
      ctx.strokeStyle = "rgba(14, 165, 233, 0.48)";
      ctx.lineWidth = 1.8 * s;
      ctx.stroke();
      ctx.restore();

      // Real HiddenMac macOS App Icon
      ctx.save();
      ctx.translate(0, floatY);
      ctx.shadowColor = "rgba(37, 99, 235, 0.24)";
      ctx.shadowBlur = 24 * s;
      ctx.shadowOffsetY = 9 * s;
      if (coreImgLoaded && coreImg.naturalWidth > 0) {
        ctx.drawImage(
          coreImg,
          -iconSize * 0.5,
          -iconSize * 0.5,
          iconSize,
          iconSize,
        );
      } else {
        const half = iconSize * 0.44;
        roundRect(ctx, -half, -half, half * 2, half * 2, 18 * s);
        ctx.fillStyle = "#f8fafc";
        ctx.fill();
      }
      ctx.restore();

      // Clean HiddenMac pill
      const capW = Math.max(88, 100 * s);
      const capH = Math.max(19, 21 * s);
      const capY = coreR + 10 * s;
      ctx.fillStyle = "#0f172a";
      roundRect(ctx, -capW * 0.5, capY, capW, capH, capH * 0.5);
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${Math.max(9.5, Math.round(10.5 * s))}px Inter, system-ui, sans-serif`;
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
          ripples.push({ radius: 44, alpha: 0.65, color: p.color });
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
        const r = 3.2 * sceneScale;
        const glow = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, r * 3);
        glow.addColorStop(0, "#ffffff");
        glow.addColorStop(0.35, hexToRgba(p.color, 0.92));
        glow.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rip = ripples[i]!;
        rip.radius += 1.65;
        rip.alpha *= 0.945;
        if (rip.alpha < 0.03) ripples.splice(i, 1);
      }
    }

    function detectHoveredHub(): HubState | null {
      if (!pointer.active) return null;
      const sortedFront = [...hubs].sort((a, b) => b.depth - a.depth);
      for (const h of sortedFront) {
        const hitR = h.hubRadius * h.scale + 9;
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
        if (pulseTimer > 1.8) {
          pulseTimer = 0;
          const randomHub = hubs[Math.floor(Math.random() * hubs.length)];
          if (randomHub) emitPulse(randomHub.id);
        }
        for (const hub of hubs) {
          const isFocused = hoveredHubId === hub.id || focusedIdRef.current === hub.id;
          hub.angle += hub.orbitSpeed * (isFocused ? 0.22 : 1) * (dt * 60);
        }
      }

      pointer.nx += (pointer.targetNx - pointer.nx) * 0.07;
      pointer.ny += (pointer.targetNy - pointer.ny) * 0.07;

      const baseTilt = isMobile ? 0.54 : 0.42;
      const tiltRatio = baseTilt + pointer.ny * 0.065;
      const planeAngle = (isMobile ? -0.05 : -0.095) + pointer.nx * 0.05;
      centerX = width * 0.5 + pointer.nx * (isMobile ? 4 : 10);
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
          y: hit.screenY - hit.hubRadius * hit.scale - 12,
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
            y: focused.screenY - focused.hubRadius * focused.scale - 12,
          });
        }
      } else {
        setTooltip((prev) => (prev ? null : prev));
      }

      drawSeamlessField(tiltRatio, planeAngle);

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
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-white/85 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 shadow-xs backdrop-blur-md">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          3-Orbit Isolation · 12 Platforms Hooked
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

      {/* Wide, clean, transparent 3D orbit blending straight into the page */}
      <div
        ref={containerRef}
        className="relative h-[360px] w-full select-none sm:h-[430px] lg:h-[480px]"
      >
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full touch-pan-y"
          aria-label="HiddenMac 3-orbit 3D constellation hooking SAT, ACT, GRE, Respondus, Honorlock, Proctorio, Safe Exam Browser, Examplify, ProctorU, Pearson VUE, Canvas, and Talview"
        />

        {tooltip ? (
          <div
            className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full rounded-xl border border-slate-200/95 bg-white/95 px-3 py-2 text-left shadow-lg backdrop-blur-md"
            style={{
              left: Math.max(
                90,
                Math.min(tooltip.x, (containerRef.current?.clientWidth || 680) - 90),
              ),
              top: Math.max(60, tooltip.y),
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
              Isolated inside HiddenMac
            </p>
          </div>
        ) : null}
      </div>

      {/* Minimal synced platform bar */}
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
