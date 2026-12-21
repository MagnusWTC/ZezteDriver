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

interface MagmaCrack {
  points: { x: number; y: number }[];
  width: number;
  appearAt: number;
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
}

function buildCatastromCracks(vw: number, vh: number, isSuper: boolean): MagmaCrack[] {
  const count = isSuper ? 12 : 8;
  const cracks: MagmaCrack[] = [];
  const cx = vw * 0.5;
  const cy = vh * 0.48;
  for (let i = 0; i < count; i++) {
    const edge = i % 4;
    let sx = 0;
    let sy = 0;
    if (edge === 0) {
      sx = (0.1 + Math.random() * 0.8) * vw;
      sy = 0;
    } else if (edge === 1) {
      sx = vw;
      sy = (0.1 + Math.random() * 0.8) * vh;
    } else if (edge === 2) {
      sx = (0.1 + Math.random() * 0.8) * vw;
      sy = vh;
    } else {
      sx = 0;
      sy = (0.1 + Math.random() * 0.8) * vh;
    }
    const pts: { x: number; y: number }[] = [{ x: sx, y: sy }];
    const steps = 6;
    const reach = 0.28 + Math.random() * 0.24;
    for (let s = 1; s <= steps; s++) {
      const t = (s / steps) * reach;
      const jitter = (1 - s / steps) * 28;
      pts.push({
        x: sx + (cx - sx) * t + (Math.random() - 0.5) * jitter,
        y: sy + (cy - sy) * t + (Math.random() - 0.5) * jitter,
      });
    }
    cracks.push({
      points: pts,
      width: 1.8 + Math.random() * 2.2,
      appearAt: 0.35 + i * 0.08,
    });
  }
  return cracks;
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
  const frameW = Math.min(vw * 0.88, 920);
  const frameH = frameW * (440 / 1024);
  const frameX = (vw - frameW) * 0.5;
  const frameY = vh * 0.48 - frameH * 0.5;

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
      const vw = window.innerWidth;
      const vh = window.innerHeight;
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
        // Volcanic crimson-black scorch vignette + glowing magma screen cracks radiating inward
        const vigEnv = Math.min(1, st.elapsed / 0.45) * tailFade;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        const vig = ctx.createRadialGradient(vw * 0.5, cy, Math.min(vw, vh) * 0.22, vw * 0.5, cy, Math.max(vw, vh) * 0.72);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(0.68, `rgba(110,12,8,${(vigEnv * 0.22).toFixed(3)})`);
        vig.addColorStop(1, `rgba(45,4,4,${(vigEnv * 0.56).toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();

        const crackPulse = 0.65 + 0.35 * Math.sin(st.elapsed * 9) + audio.bass * 0.35;
        for (const cr of st.magmaCracks) {
          if (st.elapsed < cr.appearAt) continue;
          const grow = Math.min(1, (st.elapsed - cr.appearAt) / 0.28);
          const drawCount = Math.max(2, Math.ceil(cr.points.length * grow));
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(cr.points[0].x, cr.points[0].y);
          for (let p = 1; p < drawCount; p++) {
            ctx.lineTo(cr.points[p].x, cr.points[p].y);
          }
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = rgbaStr('#ff2814', 0.52 * crackPulse * tailFade);
          ctx.lineWidth = cr.width * 3.1;
          ctx.shadowColor = '#ff3810';
          ctx.shadowBlur = 16;
          ctx.stroke();

          ctx.strokeStyle = rgbaStr('#ffd66b', 0.85 * crackPulse * tailFade);
          ctx.lineWidth = cr.width * 0.85;
          ctx.shadowBlur = 6;
          ctx.stroke();
          ctx.restore();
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
        // Golden dreamlight corner starbursts + prismatic chromatic flare + Over Banish 8-point crest!
        const dreamEnv = Math.min(1, st.elapsed / 0.45) * tailFade;
        const pulse = 0.72 + 0.28 * Math.sin(st.elapsed * 5.2) + audio.overall * 0.25;

        // Corner golden halo blooms
        const cornerPts = [
          [0, 0, '#ffe878'],
          [vw, 0, '#48fff0'],
          [0, vh, '#ff64c8'],
          [vw, vh, '#ffe878'],
        ] as const;
        const cRad = Math.min(vw, vh) * 0.42;
        for (const [gx, gy, gcol] of cornerPts) {
          const cg = ctx.createRadialGradient(gx, gy, 0, gx, gy, cRad);
          cg.addColorStop(0, rgbaStr(gcol, 0.22 * dreamEnv * pulse));
          cg.addColorStop(0.5, rgbaStr(gcol, 0.06 * dreamEnv));
          cg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = cg;
          ctx.fillRect(0, 0, vw, vh);
        }

        // Over Banish: Majestic 8-point golden-white dream crest starburst behind ZZZ
        if (st.isSuper && solidDissolveFade > 0.02) {
          ctx.save();
          ctx.translate(vw * 0.5, cy);
          ctx.rotate(st.elapsed * 0.28);
          const rays = 8;
          const outerR = Math.min(vw, vh) * (0.42 + audio.bass * 0.06);
          const innerR = outerR * 0.14;
          ctx.beginPath();
          for (let r = 0; r < rays * 2; r++) {
            const ang = (r / (rays * 2)) * Math.PI * 2;
            const rad = r % 2 === 0 ? outerR : innerR;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad;
            if (r === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          const crestGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, outerR);
          crestGrad.addColorStop(0, `rgba(255,252,224,${(0.32 * solidDissolveFade * dreamEnv).toFixed(3)})`);
          crestGrad.addColorStop(0.45, rgbaStr('#ffe070', 0.18 * solidDissolveFade * dreamEnv));
          crestGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = crestGrad;
          ctx.fill();
          ctx.restore();
        }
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

        if (solidDissolveFade > 0.01) {
          const popNorm = Math.min(1, localAge / 0.17);
          const popEase = 1 - Math.pow(1 - popNorm, 3);
          const scale = (1.34 - 0.34 * popEase) * (1 + audio.bass * 0.048);
          const dissolveLiftY = isDissolving ? -dissolveNorm * 24 : 0;
          const jx = !isDissolving ? (Math.random() - 0.5) * audio.bass * 3.4 : 0;
          const jy = !isDissolving ? (Math.random() - 0.5) * audio.bass * 3.4 : 0;

          const gcx = g.drawRect.x + g.drawRect.w * 0.5;
          const gcy = g.drawRect.y + g.drawRect.h * 0.5;

          // Single crisp pass in source-over so colored Z strokes stay sharp & never blow out to pure white!
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = popEase * solidDissolveFade * 0.92;
          ctx.translate(gcx + jx, gcy + jy + dissolveLiftY);
          ctx.scale(scale, scale);
          ctx.drawImage(g.canvas, -g.drawRect.w * 0.5, -g.drawRect.h * 0.5, g.drawRect.w, g.drawRect.h);
          ctx.restore();
        }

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
        } else if (st.archetype === 'zeztz_exdream' && p.isHotCore) {
          // Ex-Dream: 4-point twinkling starlight motes!
          const s = drawSize * 2.1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - s);
          ctx.lineTo(p.x + s * 0.28, p.y - s * 0.28);
          ctx.lineTo(p.x + s, p.y);
          ctx.lineTo(p.x + s * 0.28, p.y + s * 0.28);
          ctx.lineTo(p.x, p.y + s);
          ctx.lineTo(p.x - s * 0.28, p.y + s * 0.28);
          ctx.lineTo(p.x - s, p.y);
          ctx.lineTo(p.x - s * 0.28, p.y - s * 0.28);
          ctx.closePath();
          ctx.fill();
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
      const vw = window.innerWidth;
      const vh = window.innerHeight;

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
