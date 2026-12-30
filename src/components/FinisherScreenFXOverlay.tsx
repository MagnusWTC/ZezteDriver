import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { soundEngine } from '../audio/soundEngine';
import { type RiderVfxArchetype, isZeztzFinisherEligible, resolveRiderVfxArchetype } from '../three/CinematicDirector';
import type { CapsemItem } from '../types/driver';

export interface FinisherScreenFXHandle {
  /**
   * Starts the show-accurate ZZZ finisher overlay (ONLY for Zeztz & Dark Zeztz):
   * - Waits until the finisher music calls out "Ze-Ze-Zeztz!" then ignites Z1 -> Z2 -> Z3 sequentially
   * - Burns with form-colored neon bloom & horizontal anamorphic lens flare
   * - Near the end of the music, dissolves upward into crisp glowing particles that vanish right as the music ends!
   */
  triggerFinisher: (capsem: CapsemItem, isSuper: boolean) => number;
  /** Syncs exact finisher audio duration so Z1->Z2->Z3 hit on the "Ze-Ze-Zeztz!" vocal & particle dissolve ends at audio end. */
  syncAudioDuration: (runId: number | undefined, totalDurationSec: number) => void;
  /** Safeguard fired on audio end. */
  onAudioEnded: (runId?: number) => void;
  /** Gracefully dissolves if interrupted by release or capsem swap. */
  cancelActive: () => void;
}

interface GlyphLayer {
  canvas: HTMLCanvasElement;
  drawRect: { x: number; y: number; w: number; h: number };
  appearAt: number;
  appeared: boolean;
  samplePoints: { x: number; y: number }[];
  color: string;
}

interface DissolveParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  age: number;
  maxLife: number;
  delay: number;
  phase: number;
  swayAmp: number;
  isHotCore: boolean;
}

interface EmberSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  maxLife: number;
  phase: number;
}

interface MagmaCrackBranch {
  points: { x: number; y: number }[];
  width: number;
  startFrac: number; // fraction along parent crack when branch ignites
}

interface MagmaCrack {
  points: { x: number; y: number }[];
  branches: MagmaCrackBranch[];
  width: number;
  appearAt: number;
  heatPhase: number;
}

interface VolcanicEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  temp: number;
  isAsh: boolean;
}

interface DreamBokehOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  phase: number;
  isRimOnly: boolean;
}

interface ActiveFinisherState {
  runId: number;
  archetype: RiderVfxArchetype;
  isSuper: boolean;
  isRainbow: boolean;
  primaryColor: string;
  accentColor: string;
  glowColor: string;

  elapsed: number;
  audioEndSec: number;
  dissolveStartSec: number;
  dissolveTriggered: boolean;

  glyphs: GlyphLayer[];
  dissolveParticles: DissolveParticle[];
  sparks: EmberSpark[];
  magmaCracks: MagmaCrack[];
  volcanicEmbers: VolcanicEmber[];
  dreamBokeh: DreamBokehOrb[];
}

/** Generates organically jagged fracture path via recursive midpoint displacement (no rigid straight lines!) */
function subdivideFractalCrack(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  depth: number,
  roughness: number
): { x: number; y: number }[] {
  let pts: { x: number; y: number }[] = [
    { x: x0, y: y0 },
    { x: x1, y: y1 },
  ];
  let amp = Math.hypot(x1 - x0, y1 - y0) * roughness;
  for (let d = 0; d < depth; d++) {
    const next: { x: number; y: number }[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const offset = (Math.random() - 0.5) * amp;
      next.push({
        x: (a.x + b.x) * 0.5 + nx * offset,
        y: (a.y + b.y) * 0.5 + ny * offset,
      });
      next.push(b);
    }
    pts = next;
    amp *= 0.54;
  }
  return pts;
}

function buildCatastromCracks(vw: number, vh: number, isSuper: boolean): MagmaCrack[] {
  const count = isSuper ? 10 : 7;
  const cracks: MagmaCrack[] = [];
  const cx = vw * 0.5;
  const cy = vh * 0.5;

  // Concentrate primary tectonic fractures near corners & bottom/side flanks so center belt stays dramatic
  for (let i = 0; i < count; i++) {
    const edge = i % 4;
    let sx = 0;
    let sy = 0;
    if (edge === 0) {
      sx = (0.08 + Math.random() * 0.84) * vw;
      sy = vh + 6;
    } else if (edge === 1) {
      sx = -6;
      sy = (0.14 + Math.random() * 0.78) * vh;
    } else if (edge === 2) {
      sx = vw + 6;
      sy = (0.14 + Math.random() * 0.78) * vh;
    } else {
      sx = (0.1 + Math.random() * 0.8) * vw;
      sy = -6;
    }

    const reach = 0.24 + Math.random() * 0.2;
    const ex = sx + (cx - sx) * reach + (Math.random() - 0.5) * vw * 0.1;
    const ey = sy + (cy - sy) * reach + (Math.random() - 0.5) * vh * 0.1;
    // 4 recursion levels => 17 organic jagged vertices per primary tectonic crack
    const mainPts = subdivideFractalCrack(sx, sy, ex, ey, 4, 0.24);

    // Fork 2-3 natural capillary sub-cracks branching off mid-fissure
    const branches: MagmaCrackBranch[] = [];
    const branchCount = 2 + (Math.random() > 0.45 ? 1 : 0);
    for (let b = 0; b < branchCount; b++) {
      const startFrac = 0.22 + b * 0.24 + Math.random() * 0.12;
      const idx = Math.min(mainPts.length - 2, Math.max(1, Math.floor(mainPts.length * startFrac)));
      const origin = mainPts[idx];
      const nextPt = mainPts[idx + 1];
      const baseAngle = Math.atan2(nextPt.y - origin.y, nextPt.x - origin.x);
      const forkAngle = baseAngle + (b % 2 === 0 ? 1 : -1) * (0.42 + Math.random() * 0.55);
      const branchLen = Math.min(vw, vh) * (0.075 + Math.random() * 0.085);
      const bx = origin.x + Math.cos(forkAngle) * branchLen;
      const by = origin.y + Math.sin(forkAngle) * branchLen;
      branches.push({
        points: subdivideFractalCrack(origin.x, origin.y, bx, by, 3, 0.28),
        width: 1.1 + Math.random() * 1.1,
        startFrac,
      });
    }

    cracks.push({
      points: mainPts,
      branches,
      width: 2.6 + Math.random() * 2.4,
      appearAt: 0.12 + i * 0.065,
      heatPhase: Math.random() * Math.PI * 2,
    });
  }
  return cracks;
}

function buildVolcanicEmbers(vw: number, vh: number, isSuper: boolean): VolcanicEmber[] {
  const count = isSuper ? 68 : 44;
  const embers: VolcanicEmber[] = [];
  for (let i = 0; i < count; i++) {
    embers.push({
      x: Math.random() * vw,
      y: vh * (0.35 + Math.random() * 0.72),
      vx: (Math.random() - 0.5) * 34,
      vy: -(48 + Math.random() * 125),
      size: 1.6 + Math.random() * 3.8,
      phase: Math.random() * Math.PI * 2,
      temp: 0.55 + Math.random() * 0.45,
      isAsh: Math.random() > 0.72,
    });
  }
  return embers;
}

const EXDREAM_BOKEH_PALETTE = ['#ffe68c', '#62fff4', '#ff7ed4', '#9e88ff', '#fff6d8'];

function buildExdreamBokeh(vw: number, vh: number, isSuper: boolean): DreamBokehOrb[] {
  const count = isSuper ? 44 : 30;
  const orbs: DreamBokehOrb[] = [];
  for (let i = 0; i < count; i++) {
    // Keep bokeh biased gently toward the outer perimeter so the central belt & ZZZ stay unobstructed
    const onSide = Math.random() > 0.32;
    const x = onSide
      ? Math.random() > 0.5
        ? Math.random() * vw * 0.28
        : vw * (0.72 + Math.random() * 0.28)
      : Math.random() * vw;
    orbs.push({
      x,
      y: Math.random() * vh,
      vx: (Math.random() - 0.5) * 18,
      vy: -(16 + Math.random() * 44),
      radius: 5 + Math.random() * 19,
      color: EXDREAM_BOKEH_PALETTE[i % EXDREAM_BOKEH_PALETTE.length],
      phase: Math.random() * Math.PI * 2,
      isRimOnly: Math.random() > 0.45,
    });
  }
  return orbs;
}

/** Draws a tapered fractured volcanic fissure with charred basalt trench + multi-layer blackbody magma core */
function drawTaperedMagmaFissure(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  drawCount: number,
  baseWidth: number,
  heatPulse: number,
  alpha: number
): void {
  if (drawCount < 2) return;
  const totalSegs = Math.max(1, pts.length - 1);
  const segCount = drawCount - 1;
  const bands = 4;
  const step = Math.max(1, Math.ceil(totalSegs / bands));

  for (let start = 0; start < segCount; start += step) {
    const end = Math.min(segCount, start + step);
    const midFrac = (start + end) * 0.5 / totalSegs;
    const taper = Math.max(0.16, 1 - midFrac * 0.84);
    const tipCool = Math.max(0.28, 1 - midFrac * 0.52);

    ctx.beginPath();
    ctx.moveTo(pts[start].x, pts[start].y);
    for (let i = start + 1; i <= end; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }

    // Pass 1: Dark charred obsidian crust shadow trench (gives physical basalt rock depth)
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(11, 4, 3, ${(0.86 * alpha).toFixed(3)})`;
    ctx.lineWidth = baseWidth * taper * 2.6;
    ctx.stroke();
    ctx.restore();

    // Pass 2-4: Multi-temperature blackbody molten lava glow inside the fissure
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Outer deep crimson thermal bleed
    ctx.strokeStyle = `rgba(218, 24, 4, ${(0.34 * heatPulse * tipCool * alpha).toFixed(3)})`;
    ctx.lineWidth = baseWidth * taper * 4.3;
    ctx.stroke();
    // Viscous glowing vermilion-orange lava seam
    ctx.strokeStyle = `rgba(255, 76, 8, ${(0.8 * heatPulse * tipCool * alpha).toFixed(3)})`;
    ctx.lineWidth = baseWidth * taper * 1.48;
    ctx.stroke();
    // Blazing incandescent white-gold pressure filament
    if (midFrac < 0.78) {
      const coreAlpha = (1 - midFrac / 0.78) * 0.94 * heatPulse * alpha;
      ctx.strokeStyle = `rgba(255, 238, 158, ${coreAlpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.8, baseWidth * taper * 0.48);
      ctx.stroke();
    }
    ctx.restore();
  }
}

const RAINBOW_COLORS = ['#ff3868', '#ff9824', '#ffe830', '#38f088', '#30e8ff', '#6c68ff', '#e050ff'];

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 255, g: 48, b: 64 };
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgbaStr(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/**
 * 1:1 TV-accurate calligraphic Gothic-Blade "Z" glyph
 * (curled spiral top-left serif, arched upper bar, concave blade stem, long lower-left razor fang).
 */
function traceAuthenticZeztzZPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-88, -32);
  ctx.bezierCurveTo(-112, -32, -118, -68, -88, -82);
  ctx.bezierCurveTo(-60, -94, -22, -88, 96, -86);
  ctx.bezierCurveTo(64, -46, 26, -6, -12, 46);
  ctx.bezierCurveTo(32, 40, 74, 34, 114, 18);
  ctx.bezierCurveTo(88, 52, 48, 72, -10, 76);
  ctx.bezierCurveTo(-56, 79, -92, 86, -126, 98);
  ctx.bezierCurveTo(-96, 62, -62, 34, -46, 12);
  ctx.bezierCurveTo(-12, -28, 18, -56, 36, -64);
  ctx.bezierCurveTo(-18, -64, -56, -66, -74, -56);
  ctx.bezierCurveTo(-86, -50, -86, -38, -74, -36);
  ctx.bezierCurveTo(-66, -35, -62, -43, -70, -48);
  ctx.bezierCurveTo(-78, -52, -84, -42, -88, -32);
  ctx.closePath();
}

/**
 * Pre-renders the three individual 1:1 TV calligraphic Z layers (Z1, Z2, Z3)
 * with form-accurate colors and dense pixel-sampled coordinates for crisp particle dissolution.
 */
function buildZeztzGlyphLayers(
  primaryColor: string,
  accentColor: string,
  glowColor: string,
  isRainbow: boolean,
  vw: number,
  vh: number
): GlyphLayer[] {
  const aspect = 440 / 1024;
  const maxWByHeight = (vh * 0.68) / aspect;
  const frameW = Math.min(vw * 0.88, maxWByHeight, 920);
  const frameH = frameW * aspect;
  const frameX = (vw - frameW) * 0.5;
  const frameY = vh * 0.46 - frameH * 0.5;

  const zConfigs = [
    { cx: 256 / 1024, cy: 244 / 440, sx: 1.02, sy: 0.96, rot: -0.075, color: isRainbow ? '#ff3868' : primaryColor },
    { cx: 516 / 1024, cy: 220 / 440, sx: 1.15, sy: 1.08, rot: -0.065, color: isRainbow ? '#38f088' : primaryColor },
    { cx: 786 / 1024, cy: 196 / 440, sx: 1.26, sy: 1.18, rot: -0.055, color: isRainbow ? '#30e8ff' : primaryColor },
  ];

  const tileW = 380;
  const tileH = 340;
  const layers: GlyphLayer[] = [];

  for (let idx = 0; idx < zConfigs.length; idx++) {
    const cfg = zConfigs[idx];
    const canvas = document.createElement('canvas');
    canvas.width = tileW;
    canvas.height = tileH;
    const ctx = canvas.getContext('2d')!;

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = tileW;
    maskCanvas.height = tileH;
    const mctx = maskCanvas.getContext('2d')!;

    mctx.save();
    mctx.translate(tileW / 2, tileH / 2);
    mctx.rotate(cfg.rot);
    mctx.scale(cfg.sx, cfg.sy);
    traceAuthenticZeztzZPath(mctx);
    mctx.fillStyle = '#ffffff';
    mctx.fill();
    mctx.restore();

    // Pass 1: Wide volumetric form-colored plasma aura
    ctx.save();
    ctx.translate(tileW / 2, tileH / 2);
    ctx.rotate(cfg.rot);
    ctx.scale(cfg.sx, cfg.sy);
    traceAuthenticZeztzZPath(ctx);
    ctx.shadowColor = cfg.color;
    ctx.shadowBlur = 50;
    ctx.fillStyle = rgbaStr(cfg.color, 0.72);
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.strokeStyle = rgbaStr(glowColor, 0.65);
    ctx.stroke();

    // Pass 2: Intense saturated neon mid-glow
    ctx.shadowColor = isRainbow ? cfg.color : accentColor;
    ctx.shadowBlur = 22;
    ctx.fillStyle = rgbaStr(isRainbow ? cfg.color : accentColor, 0.88);
    ctx.fill();

    // Pass 3: White-hot inner plasma + luminous double-vein contour
    const grad = ctx.createLinearGradient(-90, -80, 90, 80);
    grad.addColorStop(0, 'rgba(255,255,255,0.98)');
    grad.addColorStop(0.5, rgbaStr(isRainbow ? '#ffffff' : accentColor, 0.74));
    grad.addColorStop(1, 'rgba(255,255,255,0.96)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = 'rgba(255,255,255,0.98)';
    ctx.stroke();

    ctx.shadowBlur = 6;
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(-78, -74);
    ctx.bezierCurveTo(-18, -78, 30, -76, 74, -76);
    ctx.bezierCurveTo(36, -34, -4, 10, -48, 60);
    ctx.bezierCurveTo(6, 56, 52, 48, 86, 36);
    ctx.stroke();
    ctx.restore();

    const drawW = (tileW / 1024) * frameW;
    const drawH = (tileH / 440) * frameH;
    const drawRect = {
      x: frameX + cfg.cx * frameW - drawW * 0.5,
      y: frameY + cfg.cy * frameH - drawH * 0.5,
      w: drawW,
      h: drawH,
    };

    const img = mctx.getImageData(0, 0, tileW, tileH).data;
    const samplePoints: { x: number; y: number }[] = [];
    const step = vw < 768 ? 7 : 5;
    for (let y = 0; y < tileH; y += step) {
      for (let x = 0; x < tileW; x += step) {
        if (img[(y * tileW + x) * 4 + 3] > 90) {
          samplePoints.push({
            x: drawRect.x + (x / tileW) * drawRect.w,
            y: drawRect.y + (y / tileH) * drawRect.h,
          });
        }
      }
    }

    layers.push({
      canvas,
      drawRect,
      // Default vocal cue timing (~5.3s for standard 9.75s Banish; refined immediately by syncAudioDuration!)
      appearAt: 5.3 + idx * 0.36,
      appeared: false,
      samplePoints,
      color: cfg.color,
    });
  }

  return layers;
}

export const FinisherScreenFXOverlay = forwardRef<FinisherScreenFXHandle>((_, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<ActiveFinisherState | null>(null);
  const runCounterRef = useRef(0);
  const rafRef = useRef(0);
  const lastFrameRef = useRef(0);

  const ensureLoopRunning = () => {
    if (rafRef.current !== 0) return;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const st = stateRef.current;
      const canvas = canvasRef.current;
      if (!st || !canvas) {
        rafRef.current = 0;
        if (canvas) {
          canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
        }
        return;
      }

      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.05);
      lastFrameRef.current = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Use canvas's own logical CSS box so CSS 90° forced-landscape never stretches the backing buffer!
      const vw = canvas.clientWidth || window.innerWidth;
      const vh = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) {
        canvas.width = Math.round(vw * dpr);
        canvas.height = Math.round(vh * dpr);
      }

      const ctx = canvas.getContext('2d')!;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, vw, vh);

      st.elapsed += dt;
      const audio = soundEngine.getAudioEnergy();
      const cy = vh * 0.48;

      const dissolveDur = Math.max(0.75, st.audioEndSec - st.dissolveStartSec);
      const isDissolving = st.elapsed >= st.dissolveStartSec;
      const dissolveNorm = isDissolving ? Math.min(1, (st.elapsed - st.dissolveStartSec) / dissolveDur) : 0;
      const remainingToEnd = Math.max(0, st.audioEndSec - st.elapsed);

      // Solid calligraphic ZZZ fades smoothly over the first 48% of the dissolve window as it shatters into rising glowing particles!
      const solidDissolveFade = isDissolving ? Math.max(0, 1 - Math.pow(dissolveNorm / 0.48, 1.35)) : 1;

      // Spawn the full crisp luminous particle cloud right when particle dissolution begins!
      if (isDissolving && !st.dissolveTriggered) {
        st.dissolveTriggered = true;
        const perGlyphBudget = vw < 768 ? 360 : 620;
        const maxWindow = Math.max(0.45, remainingToEnd);

        st.glyphs.forEach((g, gIdx) => {
          if (!g.appeared || g.samplePoints.length === 0) return;
          // Shuffle a copy of samplePoints so particle erosion looks organic across the whole Z
          const pts = g.samplePoints.slice();
          for (let i = pts.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = pts[i];
            pts[i] = pts[j];
            pts[j] = tmp;
          }
          const chosen = pts.slice(0, perGlyphBudget);
          const minY = g.drawRect.y;
          const h = Math.max(1, g.drawRect.h);

          for (let k = 0; k < chosen.length; k++) {
            const pt = chosen[k];
            // Upper parts of Z start lifting slightly earlier so it peels upward naturally
            const yFrac = Math.max(0, Math.min(1, (pt.y - minY) / h));
            const delay = yFrac * Math.min(0.32, maxWindow * 0.22) + Math.random() * 0.14;
            const life = Math.max(0.25, maxWindow - delay);
            const isHotCore = k % 3 === 0;
            const col = st.isRainbow
              ? RAINBOW_COLORS[(k + gIdx * 2) % RAINBOW_COLORS.length]
              : isHotCore
                ? '#ffffff'
                : k % 2 === 0
                  ? st.accentColor
                  : g.color;

            st.dissolveParticles.push({
              x: pt.x + (Math.random() - 0.5) * 4,
              y: pt.y + (Math.random() - 0.5) * 4,
              vx: (Math.random() - 0.5) * 42,
              vy: -55 - Math.random() * 145, // Crisp upward particle lift!
              size: isHotCore ? 1.4 + Math.random() * 1.9 : 1.7 + Math.random() * 2.7,
              color: col,
              alpha: 0.85 + Math.random() * 0.15,
              age: 0,
              maxLife: life,
              delay,
              phase: Math.random() * Math.PI * 2,
              swayAmp: 16 + Math.random() * 30,
              isHotCore,
            });
          }
        });
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // ----------------------------------------------------------------------
      // 0. BESPOKE BOSS / FINAL FORM SCREEN-SPACE ATMOSPHERE
      // ----------------------------------------------------------------------
      const tailFade = remainingToEnd < 0.4 ? Math.max(0, remainingToEnd / 0.4) : 1;

      if (st.archetype === 'zeztz_catastrom' && tailFade > 0.01) {
        // 1. Pyroclastic smoke vignette + molten caldera furnace under-glow rising from screen base
        const vigEnv = Math.min(1, st.elapsed / 0.45) * tailFade;
        const heatBreath = 0.78 + 0.22 * Math.sin(st.elapsed * 7.2) + audio.bass * 0.32;

        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        const vig = ctx.createRadialGradient(
          vw * 0.5,
          cy,
          Math.min(vw, vh) * 0.24,
          vw * 0.5,
          cy,
          Math.max(vw, vh) * 0.76
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(0.62, `rgba(28,6,4,${(vigEnv * 0.24).toFixed(3)})`);
        vig.addColorStop(1, `rgba(12,3,3,${(vigEnv * 0.64).toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, vw, vh);

        // Rising incandescent caldera heat-haze from bottom edge
        ctx.globalCompositeOperation = 'lighter';
        const baseGlow = ctx.createLinearGradient(0, vh, 0, vh * 0.52);
        baseGlow.addColorStop(0, `rgba(255, 68, 8, ${(0.28 * vigEnv * heatBreath).toFixed(3)})`);
        baseGlow.addColorStop(0.35, `rgba(185, 22, 4, ${(0.14 * vigEnv * heatBreath).toFixed(3)})`);
        baseGlow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = baseGlow;
        ctx.fillRect(0, vh * 0.52, vw, vh * 0.48);
        ctx.restore();

        // 2. Organic branching volcanic crust fissures with charred basalt bevels & blackbody magma seams
        for (const cr of st.magmaCracks) {
          if (st.elapsed < cr.appearAt) continue;
          const grow = Math.min(1, (st.elapsed - cr.appearAt) / 0.34);
          const drawCount = Math.max(2, Math.ceil(cr.points.length * grow));
          const crackPulse =
            0.76 + 0.24 * Math.sin(st.elapsed * 8.4 + cr.heatPhase) + audio.bass * 0.34;
          drawTaperedMagmaFissure(ctx, cr.points, drawCount, cr.width, crackPulse, tailFade);

          for (const br of cr.branches) {
            if (grow < br.startFrac) continue;
            const brGrow = Math.min(1, (grow - br.startFrac) / Math.max(0.18, 1 - br.startFrac));
            const brDrawCount = Math.max(2, Math.ceil(br.points.length * brGrow));
            drawTaperedMagmaFissure(
              ctx,
              br.points,
              brDrawCount,
              br.width,
              crackPulse * 0.9,
              tailFade * 0.92
            );
          }
        }

        // 3. Swirling convective volcanic embers & charred glowing cinder flakes
        for (const em of st.volcanicEmbers) {
          em.x += (em.vx + Math.sin(st.elapsed * 3.2 + em.phase) * 28) * dt;
          em.y += em.vy * dt;
          if (em.y < -20) {
            em.y = vh + 12 + Math.random() * 40;
            em.x = Math.random() * vw;
          }
          if (em.x < -20) em.x = vw + 16;
          if (em.x > vw + 20) em.x = -16;

          const flick = 0.62 + 0.38 * Math.sin(st.elapsed * 15 + em.phase * 3);
          const a = tailFade * vigEnv * flick;
          if (a <= 0.02) continue;

          if (em.isAsh) {
            // Fluttering dark charred volcanic cinder with smoldering ember rim
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.translate(em.x, em.y);
            ctx.rotate(st.elapsed * 2.4 + em.phase);
            const s = em.size * 1.45;
            ctx.fillStyle = `rgba(22, 10, 8, ${(a * 0.85).toFixed(3)})`;
            ctx.strokeStyle = `rgba(255, 88, 16, ${(a * 0.72).toFixed(3)})`;
            ctx.lineWidth = 0.9;
            ctx.fillRect(-s * 0.5, -s * 0.32, s, s * 0.64);
            ctx.strokeRect(-s * 0.5, -s * 0.32, s, s * 0.64);
            ctx.restore();
          } else {
            // Incandescent streaking volcanic spark
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const glowR = em.size * 2.8;
            const eg = ctx.createRadialGradient(em.x, em.y, 0, em.x, em.y, glowR);
            eg.addColorStop(0, `rgba(255, 246, 195, ${(a * 0.95).toFixed(3)})`);
            eg.addColorStop(0.36, `rgba(255, 118, 18, ${(a * 0.72).toFixed(3)})`);
            eg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = eg;
            ctx.beginPath();
            ctx.arc(em.x, em.y, glowR, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      } else if (st.archetype === 'zeztz_orderm' && tailFade > 0.01) {
        // Ice-blue holographic order lattice + precision scan sweep + corner tactical brackets
        const gridEnv = Math.min(1, st.elapsed / 0.35) * tailFade * (isDissolving ? solidDissolveFade * 0.85 + 0.15 : 1);
        const scanY = ((st.elapsed * 0.62) % 1) * vh;

        ctx.save();
        ctx.strokeStyle = rgbaStr('#48dcff', 0.12 * gridEnv);
        ctx.lineWidth = 1;
        const step = vw < 768 ? 52 : 76;
        for (let x = step * 0.5; x < vw; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, vh);
          ctx.stroke();
        }
        for (let y = step * 0.5; y < vh; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(vw, y);
          ctx.stroke();
        }

        // Crisp horizontal holographic scanline beam
        const scanGrad = ctx.createLinearGradient(0, scanY - 26, 0, scanY + 26);
        scanGrad.addColorStop(0, 'rgba(0,0,0,0)');
        scanGrad.addColorStop(0.5, rgbaStr('#8cf0ff', 0.34 * gridEnv));
        scanGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = scanGrad;
        ctx.fillRect(0, scanY - 26, vw, 52);

        // Corner precision framing brackets
        const m = 22;
        const bLen = Math.min(vw, vh) * 0.075;
        ctx.strokeStyle = rgbaStr('#b6f4ff', 0.65 * gridEnv);
        ctx.lineWidth = 2;
        const corners = [
          [m, m, 1, 1],
          [vw - m, m, -1, 1],
          [m, vh - m, 1, -1],
          [vw - m, vh - m, -1, -1],
        ];
        for (const [cx0, cy0, sx0, sy0] of corners) {
          ctx.beginPath();
          ctx.moveTo(cx0 + sx0 * bLen, cy0);
          ctx.lineTo(cx0, cy0);
          ctx.lineTo(cx0, cy0 + sy0 * bLen);
          ctx.stroke();
        }
        ctx.restore();
      } else if (st.archetype === 'zeztz_exdream' && tailFade > 0.01) {
        // Soft celestial Ex-Dream optical dreamscape: corner rainbow halos + silk aurora ribbons + peripheral lens refraction + circular bokeh (no central starburst!)
        const dreamEnv = Math.min(1, st.elapsed / 0.45) * tailFade;
        const pulse = 0.74 + 0.26 * Math.sin(st.elapsed * 4.6) + audio.overall * 0.26;

        // 1. Corner champagne-gold / opal-cyan / pearl-rose dreamlight halos
        const cornerPts = [
          [0, 0, '#ffe88a'],
          [vw, 0, '#52fff2'],
          [0, vh, '#ff72ce'],
          [vw, vh, '#ffe88a'],
        ] as const;
        const cRad = Math.min(vw, vh) * 0.48;
        for (const [gx, gy, gcol] of cornerPts) {
          const cg = ctx.createRadialGradient(gx, gy, 0, gx, gy, cRad);
          cg.addColorStop(0, rgbaStr(gcol, 0.26 * dreamEnv * pulse));
          cg.addColorStop(0.5, rgbaStr(gcol, 0.08 * dreamEnv));
          cg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = cg;
          ctx.fillRect(0, 0, vw, vh);
        }

        // 2. Flowing silk iridescent aurora waves along top & bottom margins
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const ribbonConfigs = [
          { yBase: vh * 0.11, amp: vh * 0.055, speed: 1.35, phase: 0.0, w: 34, a: 0.24 },
          { yBase: vh * 0.16, amp: vh * 0.04, speed: -1.1, phase: 1.8, w: 18, a: 0.2 },
          { yBase: vh * 0.89, amp: vh * 0.055, speed: -1.25, phase: 2.6, w: 34, a: 0.24 },
          { yBase: vh * 0.84, amp: vh * 0.04, speed: 1.05, phase: 4.1, w: 18, a: 0.18 },
        ];
        for (const rb of ribbonConfigs) {
          const grad = ctx.createLinearGradient(0, rb.yBase, vw, rb.yBase);
          const shift = (st.elapsed * 0.16 + rb.phase * 0.1) % 1;
          grad.addColorStop(0, 'rgba(0,0,0,0)');
          grad.addColorStop(0.18, rgbaStr('#ffe88a', rb.a * dreamEnv * pulse));
          grad.addColorStop(0.45 + 0.1 * Math.sin(shift * 6.28), rgbaStr('#58fff4', rb.a * 1.15 * dreamEnv * pulse));
          grad.addColorStop(0.75, rgbaStr('#d484ff', rb.a * dreamEnv * pulse));
          grad.addColorStop(1, 'rgba(0,0,0,0)');

          ctx.beginPath();
          const segs = 28;
          for (let s = 0; s <= segs; s++) {
            const u = s / segs;
            const x = u * vw;
            const y =
              rb.yBase +
              Math.sin(u * Math.PI * 2.2 + st.elapsed * rb.speed + rb.phase) * rb.amp +
              Math.cos(u * Math.PI * 4.4 - st.elapsed * rb.speed * 0.7) * (rb.amp * 0.35);
            if (s === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = grad;
          ctx.lineWidth = rb.w;
          ctx.lineCap = 'round';
          ctx.stroke();

          // Crisp luminous champagne-white filament core along silk aurora wave
          ctx.strokeStyle = `rgba(255, 250, 224, ${(rb.a * 0.75 * dreamEnv * pulse).toFixed(3)})`;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }

        // 3. Delicate optical camera lens prism refraction arcs framing left & right flanks
        const arcR = Math.min(vw, vh) * 0.62;
        const arcAlpha = 0.22 * dreamEnv * pulse;
        for (const side of [-1, 1] as const) {
          const cxArc = vw * 0.5 + side * vw * 0.08;
          const startA = side < 0 ? Math.PI * 0.78 : -Math.PI * 0.22;
          const endA = side < 0 ? Math.PI * 1.22 : Math.PI * 0.22;

          // Subtle RGB chromatic split across 3 offset lens arcs
          const splits = [
            { dr: -6, col: '#ffe880', w: 5.5, mul: 0.75 },
            { dr: 0, col: '#58fff4', w: 3.5, mul: 1.0 },
            { dr: 6, col: '#ff74d2', w: 4.5, mul: 0.75 },
          ];
          for (const sp of splits) {
            ctx.beginPath();
            ctx.arc(cxArc, cy, arcR + sp.dr, startA, endA);
            ctx.strokeStyle = rgbaStr(sp.col, arcAlpha * sp.mul);
            ctx.lineWidth = sp.w;
            ctx.stroke();
          }
        }

        // 4. Dreamy floating circular cinema bokeh orbs (soft optical discs, zero spiky stars)
        for (const orb of st.dreamBokeh) {
          orb.x += (orb.vx + Math.sin(st.elapsed * 1.6 + orb.phase) * 14) * dt;
          orb.y += orb.vy * dt;
          if (orb.y < -orb.radius * 2) {
            orb.y = vh + orb.radius * 2;
            orb.x = Math.random() * vw;
          }
          if (orb.x < -orb.radius * 2) orb.x = vw + orb.radius * 2;
          if (orb.x > vw + orb.radius * 2) orb.x = -orb.radius * 2;

          const shimmer = 0.55 + 0.45 * Math.sin(st.elapsed * 3.8 + orb.phase * 2.5);
          const a = dreamEnv * shimmer * 0.55;
          if (a <= 0.015) continue;

          if (orb.isRimOnly) {
            const bg = ctx.createRadialGradient(orb.x, orb.y, orb.radius * 0.55, orb.x, orb.y, orb.radius);
            bg.addColorStop(0, rgbaStr(orb.color, a * 0.14));
            bg.addColorStop(0.76, rgbaStr(orb.color, a * 0.52));
            bg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = bg;
            ctx.beginPath();
            ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const bg = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.radius);
            bg.addColorStop(0, `rgba(255,253,242,${(a * 0.72).toFixed(3)})`);
            bg.addColorStop(0.45, rgbaStr(orb.color, a * 0.42));
            bg.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = bg;
            ctx.beginPath();
            ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      } else if (st.archetype === 'zeztz_plasma' && tailFade > 0.01) {
        // High-voltage golden plasma peripheral arcs & flickering ozone glow
        const pEnv = Math.min(1, st.elapsed / 0.35) * tailFade;
        const strobe = 0.65 + 0.35 * Math.sin(st.elapsed * 38.0);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const arcCount = st.isSuper ? 10 : 6;
        for (let i = 0; i < arcCount; i++) {
          const side = i % 4;
          let sx = side === 1 ? vw : side === 3 ? 0 : ((i * 0.27 + 0.12) % 0.8 + 0.1) * vw;
          let sy = side === 0 ? 0 : side === 2 ? vh : ((i * 0.31 + 0.15) % 0.7 + 0.15) * vh;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          const tx = vw * 0.5 + (sx - vw * 0.5) * 0.58;
          const ty = cy + (sy - cy) * 0.58;
          for (let s = 1; s <= 5; s++) {
            const u = s / 5;
            const j = Math.sin(st.elapsed * 42 + i * 7.3 + s * 4.1) * 22;
            ctx.lineTo(sx + (tx - sx) * u + j, sy + (ty - sy) * u - j * 0.6);
          }
          ctx.strokeStyle = rgbaStr('#ffe048', 0.48 * pEnv * strobe);
          ctx.lineWidth = 3.2;
          ctx.shadowColor = '#ffae18';
          ctx.shadowBlur = 12;
          ctx.stroke();
          ctx.strokeStyle = `rgba(255,255,240,${(0.75 * pEnv * strobe).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        ctx.restore();
      } else if (st.archetype === 'zeztz_physicam' && tailFade > 0.01) {
        // Crimson kinetic peripheral speed lines radiating from screen edges
        const kEnv = Math.min(1, st.elapsed / 0.32) * tailFade;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const lines = st.isSuper ? 26 : 18;
        const maxR = Math.hypot(vw, vh) * 0.56;
        for (let i = 0; i < lines; i++) {
          const ang = (i / lines) * Math.PI * 2 + Math.sin(i * 12.7) * 0.08;
          const innerR = maxR * (0.58 + 0.12 * Math.sin(st.elapsed * 14 + i * 2.1));
          ctx.beginPath();
          ctx.moveTo(vw * 0.5 + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
          ctx.lineTo(vw * 0.5 + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
          ctx.strokeStyle = rgbaStr(i % 2 === 0 ? st.primaryColor : st.accentColor, 0.34 * kEnv);
          ctx.lineWidth = i % 3 === 0 ? 3.2 : 1.6;
          ctx.stroke();
        }
        ctx.restore();
      } else if (st.archetype === 'zeztz_technolom' && tailFade > 0.01) {
        // Cyan fluid-tech edge telemetry rails & flowing scan pulse
        const tEnv = Math.min(1, st.elapsed / 0.35) * tailFade;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const railX = 24;
        ctx.strokeStyle = rgbaStr(st.primaryColor, 0.42 * tEnv);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(railX, vh * 0.18);
        ctx.lineTo(railX, vh * 0.82);
        ctx.moveTo(vw - railX, vh * 0.18);
        ctx.lineTo(vw - railX, vh * 0.82);
        ctx.stroke();
        const scanPos = vh * (0.18 + ((st.elapsed * 0.75) % 0.64));
        ctx.fillStyle = rgbaStr(st.accentColor, 0.75 * tEnv);
        ctx.fillRect(railX - 4, scanPos - 10, 8, 20);
        ctx.fillRect(vw - railX - 4, vh - scanPos - 10, 8, 20);
        ctx.restore();
      } else if ((st.archetype === 'zeztz_esprim' || st.archetype === 'zeztz_paradigm' || st.archetype === 'nox_shadow') && tailFade > 0.01) {
        // Subtle thematic edge vignette & harmonic/gravitational/abyssal rim glow
        const eEnv = Math.min(1, st.elapsed / 0.4) * tailFade;
        const pulse = 0.75 + 0.25 * Math.sin(st.elapsed * 5.5) + audio.bass * 0.25;
        ctx.save();
        ctx.globalCompositeOperation = st.archetype === 'nox_shadow' ? 'source-over' : 'lighter';
        const vig = ctx.createRadialGradient(vw * 0.5, cy, Math.min(vw, vh) * 0.28, vw * 0.5, cy, Math.max(vw, vh) * 0.74);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(
          0.74,
          rgbaStr(st.primaryColor, (st.archetype === 'nox_shadow' ? 0.18 : 0.12) * eEnv * pulse)
        );
        vig.addColorStop(
          1,
          rgbaStr(st.archetype === 'nox_shadow' ? '#160424' : st.accentColor, (st.archetype === 'nox_shadow' ? 0.56 : 0.28) * eEnv * pulse)
        );
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }

      // ----------------------------------------------------------------------
      // 1. CINEMA HORIZONTAL ANAMORPHIC LENS FLARE (Builds as Z1 -> Z2 -> Z3 appear!)
      // ----------------------------------------------------------------------
      let appearedCount = 0;
      for (const g of st.glyphs) {
        if (st.elapsed >= g.appearAt) appearedCount++;
      }

      if (appearedCount > 0 && solidDissolveFade > 0.01) {
        const progressFrac = appearedCount / st.glyphs.length;
        const flareAlpha = progressFrac * solidDissolveFade * (0.28 + audio.overall * 0.16);
        const flareH = Math.min(vh * 0.14, 110) * (0.65 + 0.35 * progressFrac + audio.bass * 0.14);
        const riseY = isDissolving ? -dissolveNorm * 20 : 0;

        const flareGrad = ctx.createLinearGradient(0, cy + riseY - flareH, 0, cy + riseY + flareH);
        flareGrad.addColorStop(0, 'rgba(0,0,0,0)');
        flareGrad.addColorStop(0.35, rgbaStr(st.primaryColor, flareAlpha * 0.32));
        flareGrad.addColorStop(0.5, rgbaStr(st.accentColor, flareAlpha * 0.52));
        flareGrad.addColorStop(0.65, rgbaStr(st.primaryColor, flareAlpha * 0.32));
        flareGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = flareGrad;
        ctx.fillRect(0, cy + riseY - flareH, vw, flareH * 2);
      }

      // ----------------------------------------------------------------------
      // 2. SEQUENTIAL Z1 -> Z2 -> Z3 IGNITION (Synced to "Ze! Ze! Zeztz!" vocal!)
      // ----------------------------------------------------------------------
      for (let idx = 0; idx < st.glyphs.length; idx++) {
        const g = st.glyphs[idx];
        if (st.elapsed < g.appearAt) continue;

        const localAge = st.elapsed - g.appearAt;

        if (!g.appeared) {
          g.appeared = true;
          const gcx = g.drawRect.x + g.drawRect.w * 0.5;
          const gcy = g.drawRect.y + g.drawRect.h * 0.5;

          const burstCount = st.isSuper ? 40 : 28;
          for (let k = 0; k < burstCount; k++) {
            const pt = g.samplePoints[Math.floor(Math.random() * g.samplePoints.length)] ?? { x: gcx, y: gcy };
            const ang = Math.atan2(pt.y - gcy, pt.x - gcx) + (Math.random() - 0.5) * 0.8;
            const spd = 95 + Math.random() * 290;
            st.sparks.push({
              x: pt.x,
              y: pt.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 22,
              size: 1.5 + Math.random() * 2.6,
              color: st.isRainbow
                ? RAINBOW_COLORS[(k + idx * 2) % RAINBOW_COLORS.length]
                : k % 3 === 0
                  ? '#ffffff'
                  : k % 2 === 0
                    ? st.accentColor
                    : g.color,
              age: 0,
              maxLife: 0.42 + Math.random() * 0.45,
              phase: Math.random() * Math.PI * 2,
            });
          }
        }

        // Localized impact flash right when this Z ignites (0 -> 0.22s, calibrated to prevent whiteout)
        if (localAge < 0.22) {
          const fEnv = Math.pow(1 - localAge / 0.22, 2.2);
          const gcx = g.drawRect.x + g.drawRect.w * 0.5;
          const gcy = g.drawRect.y + g.drawRect.h * 0.5;
          const r = g.drawRect.w * (0.38 + (1 - fEnv) * 0.34);
          const fGrad = ctx.createRadialGradient(gcx, gcy, 0, gcx, gcy, r);
          fGrad.addColorStop(0, `rgba(255,255,255,${(fEnv * 0.42).toFixed(3)})`);
          fGrad.addColorStop(0.42, rgbaStr(st.accentColor, fEnv * 0.28));
          fGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.arc(gcx, gcy, r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Solid ZZZ body is now rendered in 3D WebGL with HDR GLSL plasma, RGB chromatic aberration,
        // shockwaves & fBm burn-away dissolution (ZzzFinisherFX.ts). Keep this 2D layer dedicated to
        // peripheral screen cracks, speed lines, bokeh, ignition flashes, and fine stardust particles
        // to avoid double-ghosting or whiteout!

        // Subtle sparkling ember dust around active blazing Zs
        if (!isDissolving && st.sparks.length < 140 && Math.random() < 0.5) {
          const pt = g.samplePoints[Math.floor(Math.random() * g.samplePoints.length)];
          if (pt) {
            st.sparks.push({
              x: pt.x + (Math.random() - 0.5) * 14,
              y: pt.y + (Math.random() - 0.5) * 14,
              vx: (Math.random() - 0.5) * 32,
              vy: -18 - Math.random() * 44,
              size: 1.0 + Math.random() * 2.0,
              color: Math.random() < 0.35 ? '#ffffff' : st.accentColor,
              age: 0,
              maxLife: 0.45 + Math.random() * 0.55,
              phase: Math.random() * Math.PI * 2,
            });
          }
        }
      }

      // ----------------------------------------------------------------------
      // 3. CRISP UPWARD LUMINOUS PARTICLE DISSOLUTION (Finishes cleanly at exact audioEndSec!)
      // ----------------------------------------------------------------------
      const endTailTaper = remainingToEnd < 0.24 ? Math.max(0, remainingToEnd / 0.24) : 1;

      for (let i = st.dissolveParticles.length - 1; i >= 0; i--) {
        const p = st.dissolveParticles[i];
        if (p.delay > 0) {
          p.delay -= dt;
          continue;
        }
        p.age += dt;
        const norm = p.age / p.maxLife;
        if (norm >= 1) {
          st.dissolveParticles.splice(i, 1);
          continue;
        }

        // Smooth upward drift with organic shimmering horizontal sway
        const sway = Math.sin(p.age * 4.2 + p.phase) * p.swayAmp;
        p.x += (p.vx + sway) * dt;
        p.y += p.vy * dt;
        p.vx *= Math.exp(-0.8 * dt);
        p.vy *= Math.exp(-0.28 * dt);

        const inEnv = Math.min(1, norm / 0.1);
        const outEnv = Math.pow(1 - norm, 1.45);
        const twinkle = 0.65 + 0.35 * Math.sin(p.age * 18 + p.phase);
        const a = p.alpha * inEnv * outEnv * twinkle * endTailTaper;
        if (a <= 0.015) continue;

        const drawSize = p.size * (0.45 + 0.65 * (1 - norm));
        ctx.fillStyle = rgbaStr(p.color, a);
        if (st.archetype === 'zeztz_orderm') {
          // Orderm: Crisp geometric diamond crystal pixel shards!
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.PI / 4 + p.age * 1.4);
          const s = drawSize * 1.55;
          ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, drawSize, 0, Math.PI * 2);
          ctx.fill();
        }

        if (p.isHotCore && a > 0.28) {
          ctx.fillStyle = `rgba(255,255,255,${(a * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, drawSize * 0.48, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Render ignition sparks & ambient embers
      for (let i = st.sparks.length - 1; i >= 0; i--) {
        const sp = st.sparks[i];
        sp.age += dt;
        const norm = sp.age / sp.maxLife;
        if (norm >= 1) {
          st.sparks.splice(i, 1);
          continue;
        }
        sp.x += (sp.vx + Math.sin(sp.age * 4.5 + sp.phase) * 18) * dt;
        sp.y += sp.vy * dt;
        sp.vx *= Math.exp(-1.1 * dt);
        const a = Math.pow(1 - norm, 1.35) * 0.92 * endTailTaper;
        if (a <= 0.01) continue;

        ctx.fillStyle = rgbaStr(sp.color, a);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (0.7 + 0.5 * (1 - norm)), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      ctx.restore();

      if (
        (st.elapsed >= st.audioEndSec && st.dissolveParticles.length === 0 && st.sparks.length === 0) ||
        st.elapsed >= st.audioEndSec + 0.12
      ) {
        stateRef.current = null;
        rafRef.current = 0;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  };

  useImperativeHandle(ref, () => ({
    triggerFinisher(capsem: CapsemItem, isSuper: boolean): number {
      // ONLY Zeztz (ZZZ) and Dark/Black Zeztz (darkness) get finisher effects!
      if (!isZeztzFinisherEligible(capsem)) {
        stateRef.current = null;
        return -1;
      }

      const runId = ++runCounterRef.current;
      const archetype = resolveRiderVfxArchetype(capsem);
      const canvas = canvasRef.current;
      const vw = canvas?.clientWidth || window.innerWidth;
      const vh = canvas?.clientHeight || window.innerHeight;

      const isRainbow = Boolean(capsem.rainbowLed || archetype === 'zeztz_exdream');
      const primaryColor = capsem.ledColor;
      const accentColor = capsem.accentColor;
      const glowColor = capsem.strapGlowColor || capsem.ledColor;

      const glyphs = buildZeztzGlyphLayers(primaryColor, accentColor, glowColor, isRainbow, vw, vh);

      // Default timing for standard ~9.75s Banish / ~12s Over Banish (immediately synced to exact duration via syncAudioDuration!)
      const defaultEndSec = isSuper ? 12.0 : 9.75;
      const defaultCueStart = defaultEndSec - 4.45;
      glyphs.forEach((g, idx) => {
        g.appearAt = defaultCueStart + idx * 0.36;
      });

      stateRef.current = {
        runId,
        archetype,
        isSuper,
        isRainbow,
        primaryColor,
        accentColor,
        glowColor,
        elapsed: 0,
        audioEndSec: defaultEndSec,
        dissolveStartSec: defaultEndSec - 1.95,
        dissolveTriggered: false,
        glyphs,
        dissolveParticles: [],
        sparks: [],
        magmaCracks: archetype === 'zeztz_catastrom' ? buildCatastromCracks(vw, vh, isSuper) : [],
        volcanicEmbers: archetype === 'zeztz_catastrom' ? buildVolcanicEmbers(vw, vh, isSuper) : [],
        dreamBokeh: archetype === 'zeztz_exdream' ? buildExdreamBokeh(vw, vh, isSuper) : [],
      };

      ensureLoopRunning();
      return runId;
    },

    syncAudioDuration(runId: number | undefined, totalDurationSec: number): void {
      const st = stateRef.current;
      if (!st) return;
      if (runId !== undefined && st.runId !== runId) return;
      if (!totalDurationSec || totalDurationSec <= 0.5) return;

      const exactEnd = st.elapsed + totalDurationSec;
      // Verified against DX *_banish.mp3 / *_over_banish.mp3 / catastrom_banish.mp3 / darkness_banish.mp3 waveforms:
      // The "Ze! Ze! Zeztz!" vocal climax consistently lands at ~4.45s before the end of the track!
      const cueStart = totalDurationSec >= 6.0 ? Math.max(0.4, exactEnd - 4.45) : Math.max(0.35, exactEnd * 0.35);
      const stepSec = totalDurationSec >= 6.0 ? 0.36 : Math.min(0.34, (exactEnd - cueStart) * 0.16);

      st.glyphs.forEach((g, idx) => {
        g.appearAt = cueStart + idx * stepSec;
      });

      const lastAppear = st.glyphs[st.glyphs.length - 1]?.appearAt ?? cueStart + 0.72;
      // Start rising particle dissolution ~1.95s before the audio finishes so particles vanish cleanly right as the music ends!
      const dissolveDur = Math.min(2.05, Math.max(1.1, (exactEnd - lastAppear) * 0.52));
      st.audioEndSec = exactEnd;
      st.dissolveStartSec = Math.max(lastAppear + 0.55, exactEnd - dissolveDur);
    },

    onAudioEnded(runId?: number): void {
      const st = stateRef.current;
      if (!st) return;
      if (runId !== undefined && st.runId !== runId) return;
      if (st.audioEndSec > st.elapsed + 0.15) {
        st.audioEndSec = st.elapsed + 0.12;
      }
    },

    cancelActive(): void {
      const st = stateRef.current;
      if (!st) return;
      st.dissolveStartSec = Math.min(st.dissolveStartSec, st.elapsed);
      st.audioEndSec = Math.min(st.audioEndSec, st.elapsed + 0.55);
    },
  }));

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  return <canvas ref={canvasRef} className="finisher-screen-fx-canvas" aria-hidden="true" />;
});

FinisherScreenFXOverlay.displayName = 'FinisherScreenFXOverlay';
