import * as THREE from 'three';
import type { CapsemItem, PixelAnimKind } from '../types/driver';
import { renderAgentThumbnail } from './AgentCapsemMesh';
import { drawExdreamCapsemEmblem } from './ExdreamCapsemMesh';

const pixelStripCache = new Map<string, { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }>();
const thumbnailCache = new Map<string, string>();
let circuitBumpTexture: THREE.CanvasTexture | null = null;
let dualmareKaleidoscopeCache: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null = null;
const dualmareCoreCache = new Map<'catastrom' | 'orderm', { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }>();
const dualmareChamberCache = new Map<'catastrom' | 'orderm', { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }>();

/**
 * Draws a crisp retro pixel-art sprite frame on an offscreen 24x24 grid scaled cleanly
 * onto the Capsem's 4-frame zoetrope animation strip (matches official Bandai DX Capsem).
 */
function drawPixelFrame(
  ctx: CanvasRenderingContext2D,
  kind: PixelAnimKind,
  frame: number,
  x0: number,
  y0: number,
  w: number,
  h: number,
  accentHex: string
): void {
  const cols = 16;
  const rows = 16;
  const px = w / cols;
  const py = h / rows;

  const plot = (gx: number, gy: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x0 + gx * px), Math.floor(y0 + gy * py), Math.ceil(px + 0.5), Math.ceil(py + 0.5));
  };

  // Subtle dark red/blue/green/purple scan grid background inside each frame
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let r = 0; r < rows; r += 2) {
    ctx.fillRect(x0, y0 + r * py, w, 1);
  }

  // Frame divider chevron accent
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.fillRect(x0, y0, 3, h);

  const white = '#f4fbff';
  const teal = '#22e6d0';
  const dark = '#161b26';
  const gold = '#ffe066';

  if (kind === 'heart_of_impact') {
    // 1:1 Official Heart of Impact Capsem pixel art: crimson-amber backdrop, leaping 8-bit
    // Zeztz (crimson/black armor + emerald chest light), white curved speed arcs & gold sparkles!
    const bg = ctx.createLinearGradient(x0, y0, x0, y0 + h);
    bg.addColorStop(0.0, '#781422');
    bg.addColorStop(0.65, '#9e2620');
    bg.addColorStop(1.0, '#c8841a');
    ctx.fillStyle = bg;
    ctx.fillRect(x0 + 3, y0, w - 3, h);

    const bounce = frame % 2 === 0 ? 0 : 1;
    const red = '#e62e3c';
    const emerald = '#2ee8a6';
    const armor = '#1e2430';

    // White curved motion arcs on left & right sides (signature official graphic)
    for (let i = 0; i < 6; i++) {
      const ly = 3 + i + (frame % 2 === 0 ? 0 : 1);
      const lx = i < 2 || i > 4 ? 2 : 1;
      plot(lx, ly, white);
      plot(lx + 1, ly + 1, '#ffd4d8');
      const rx = i < 2 || i > 4 ? 13 : 14;
      plot(rx, ly, white);
    }

    // Golden 4-point pixel sparkles
    const sparkles: [number, number][] =
      frame % 2 === 0
        ? [[4, 5], [12, 3], [11, 11], [6, 13]]
        : [[3, 8], [12, 6], [10, 13], [5, 3]];
    for (const [sx, sy] of sparkles) {
      plot(sx, sy, gold);
      plot(sx, Math.max(1, sy - 1), white);
    }

    // Helmet (red crest + emerald forehead + dark visor)
    plot(7, 2 + bounce, red);
    plot(8, 2 + bounce, emerald);
    plot(6, 3 + bounce, red);
    plot(7, 3 + bounce, red);
    plot(8, 3 + bounce, white);
    plot(9, 3 + bounce, red);
    plot(7, 4 + bounce, armor);
    plot(8, 4 + bounce, armor);

    // Torso (black suit + bright emerald chest core + crimson diagonal belt)
    for (let y = 5; y <= 8; y++) {
      for (let x = 6; x <= 9; x++) {
        plot(x, y + bounce, armor);
      }
    }
    plot(7, 5 + bounce, emerald);
    plot(8, 5 + bounce, emerald);
    plot(7, 6 + bounce, emerald);
    plot(8, 6 + bounce, '#84ffcf');
    plot(6, 7 + bounce, red);
    plot(7, 7 + bounce, red);
    plot(8, 8 + bounce, red);

    // Raised punching fist (right arm up-right) & left arm back
    plot(10, 4 + bounce, armor);
    plot(11, 3 + bounce, armor);
    plot(11, 2 + bounce, white);
    plot(10, 2 + bounce, armor);
    plot(5, 6 + bounce, armor);
    plot(4, 7 + bounce, red);

    // Dynamic leaping legs (wide stride matching official running/leaping pose)
    plot(5, 9 + bounce, armor);
    plot(4, 10 + bounce, red);
    plot(3, 11 + bounce, red);
    plot(3, 12 + bounce, white);
    plot(9, 9 + bounce, armor);
    plot(10, 10 + bounce, red);
    plot(11, 10 + bounce, red);
    plot(10, 11 + bounce, armor);
  } else if (kind === 'impact' || kind === 'transform') {
    const mainCol = kind === 'transform' ? '#ff8224' : '#ff3044';
    const armUp = frame === 0 || frame === 1;
    const bounce = frame % 2 === 0 ? 0 : 1;
    plot(6, 2 + bounce, mainCol);
    plot(9, 2 + bounce, mainCol);
    plot(6, 3 + bounce, mainCol);
    plot(9, 3 + bounce, mainCol);
    for (let x = 6; x <= 9; x++) {
      plot(x, 4 + bounce, dark);
      plot(x, 5 + bounce, dark);
    }
    plot(6, 5 + bounce, mainCol);
    plot(9, 5 + bounce, mainCol);
    plot(7, 4 + bounce, white);
    plot(8, 4 + bounce, white);
    for (let y = 6; y <= 10; y++) {
      for (let x = 6; x <= 9; x++) {
        plot(x, y + bounce, teal);
      }
    }
    plot(6, 9 + bounce, mainCol);
    plot(7, 8 + bounce, mainCol);
    plot(8, 7 + bounce, mainCol);
    plot(7, 8 + bounce, white);
    for (let y = 11; y <= 13; y++) {
      plot(6, y, dark);
      plot(9, y, dark);
    }
    if (armUp) {
      plot(5, 7 + bounce, dark);
      plot(4, 6 + bounce, dark);
      plot(4, 5 + bounce, mainCol);
      plot(10, 7 + bounce, dark);
      plot(11, 6 + bounce, dark);
      plot(11, 5 + bounce, mainCol);
      plot(3, 3 + bounce, gold);
      plot(12, 3 + bounce, gold);
      if (frame === 0) {
        plot(2, 5, white);
        plot(13, 5, white);
      }
    } else {
      plot(5, 7 + bounce, dark);
      plot(4, 8 + bounce, dark);
      plot(3, 8 + bounce, mainCol);
      plot(10, 7 + bounce, dark);
      plot(11, 8 + bounce, dark);
      plot(12, 8 + bounce, mainCol);
      plot(2, 13, gold);
      plot(3, 12, mainCol);
      plot(13, 13, gold);
      plot(12, 12, mainCol);
    }
  } else if (kind === 'wing') {
    const flap = frame % 2 === 0 ? -1 : 1;
    for (let y = 5; y <= 10; y++) {
      plot(7, y, white);
      plot(8, y, white);
    }
    for (let i = 1; i <= 5; i++) {
      const wy = 7 + Math.round((i * flap) / 3);
      plot(7 - i, wy, i % 2 === 0 ? '#ff4ea4' : '#ff9cd0');
      plot(8 + i, wy, i % 2 === 0 ? '#ff4ea4' : '#ff9cd0');
      plot(7 - i, wy + 1, '#c8186c');
      plot(8 + i, wy + 1, '#c8186c');
    }
  } else if (kind === 'stream' || kind === 'projection') {
    const phase = frame;
    const c1 = kind === 'projection' ? '#92e2ff' : '#36c6ff';
    const c2 = kind === 'projection' ? '#489cff' : '#1872ff';
    for (let y = 2; y <= 13; y++) {
      const wave = Math.round(Math.sin(y * 0.65 + phase * 1.55) * 2.6);
      const span = Math.max(1, Math.round(4.2 - (y - 2) * 0.25));
      for (let dx = -span; dx <= span; dx++) {
        const gx = 8 + wave + dx;
        if (gx >= 1 && gx <= 14) {
          plot(gx, y, Math.abs(dx) === span ? white : dx % 2 === 0 ? c1 : c2);
        }
      }
    }
    plot(3 + phase * 3, 3, white);
    plot(12 - phase * 2, 11, '#7cf2ff');
  } else if (kind === 'machinery') {
    // Rotating mechanical gear teeth
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2 + frame * 0.4;
      const rx = Math.round(7.5 + Math.cos(ang) * 4.5);
      const ry = Math.round(7.5 + Math.sin(ang) * 4.5);
      plot(rx, ry, a % 2 === 0 ? white : '#26e8ff');
      const ix = Math.round(7.5 + Math.cos(ang) * 2.5);
      const iy = Math.round(7.5 + Math.sin(ang) * 2.5);
      plot(ix, iy, '#1094b0');
    }
    plot(7, 7, white);
    plot(8, 8, white);
  } else if (kind === 'recovery' || kind === 'barrier') {
    const pulse = frame % 2;
    const mainC = kind === 'barrier' ? '#a6ff2e' : '#38ff9c';
    const r = 2 + (frame % 3);
    for (let y = 5; y <= 10; y++) {
      plot(7, y, mainC);
      plot(8, y, mainC);
    }
    for (let x = 5; x <= 10; x++) {
      plot(x, 7, mainC);
      plot(x, 8, mainC);
    }
    plot(7, 7, white);
    plot(8, 8, white);
    const offsets = [
      [7 - r, 7 - r],
      [8 + r, 7 - r],
      [7 - r, 8 + r],
      [8 + r, 8 + r],
    ];
    for (const [ox, oy] of offsets) {
      if (ox >= 1 && ox <= 14 && oy >= 1 && oy <= 14) {
        plot(ox, oy, pulse === 0 ? white : mainC);
      }
    }
  } else if (kind === 'plasma') {
    // High-voltage golden lightning bolt zig-zag!
    const shift = frame % 2 === 0 ? 0 : 1;
    const bolt: [number, number][] = [
      [9, 2], [8, 3], [7, 4], [6, 5], [7, 6], [8, 7], [9, 7], [10, 7],
      [9, 8], [8, 9], [7, 10], [6, 11], [5, 12], [6, 13],
    ];
    for (const [bx, by] of bolt) {
      plot(bx + shift, by, white);
      plot(bx + shift - 1, by, '#ffe024');
      plot(bx + shift + 1, by, '#ff9800');
    }
    plot(3 + frame * 2, 4, white);
    plot(12 - frame * 2, 11, '#ffe024');
  } else if (kind === 'booster') {
    // Triple high-speed crystal boost chevrons rising upward
    const offset = frame;
    for (let c = 0; c < 3; c++) {
      const cy = ((13 - c * 4 - offset) % 12) + 2;
      for (let d = 0; d <= 4; d++) {
        plot(7 - d, cy + Math.floor(d / 2), d === 0 ? white : '#7cf4ff');
        plot(8 + d, cy + Math.floor(d / 2), d === 0 ? white : '#7cf4ff');
      }
    }
  } else if (kind === 'catastrom') {
    // Dark Dualmare Catastrom fierce green eyes + orange fangs
    const flare = frame % 2;
    for (let x = 3; x <= 12; x++) {
      plot(x, 4, '#242936');
      plot(x, 5, '#242936');
      plot(x, 10, '#242936');
    }
    plot(4, 6, '#28f084');
    plot(5, 6, '#28f084');
    plot(10, 6, '#28f084');
    plot(11, 6, '#28f084');
    plot(5, 7, white);
    plot(10, 7, white);
    // Fiery orange fangs
    plot(4, 9 + flare, '#ff4e14');
    plot(6, 10 + flare, '#ff7820');
    plot(9, 10 + flare, '#ff7820');
    plot(11, 9 + flare, '#ff4e14');
  } else if (kind === 'orderm') {
    // Radiant emerald-gold order star halo
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2 + frame * 0.35;
      const rx = Math.round(7.5 + Math.cos(ang) * 5);
      const ry = Math.round(7.5 + Math.sin(ang) * 5);
      plot(rx, ry, a % 2 === 0 ? '#ffe878' : '#1ef4a4');
    }
    for (let i = 5; i <= 10; i++) {
      plot(i, 7, white);
      plot(7, i, '#1ef4a4');
    }
  } else if (kind === 'exdream') {
    // Rainbow prismatic Ex-Dream Rise star burst
    const palette = ['#ff4878', '#ffe040', '#36f4a8', '#38c6ff', '#c460ff'];
    for (let a = 0; a < 10; a++) {
      const ang = (a / 10) * Math.PI * 2 + frame * 0.45;
      const col = palette[(a + frame) % palette.length];
      for (let rad = 2; rad <= 6; rad++) {
        const rx = Math.round(7.5 + Math.cos(ang) * rad);
        const ry = Math.round(7.5 + Math.sin(ang) * rad);
        if (rx >= 1 && rx <= 14 && ry >= 1 && ry <= 14) {
          plot(rx, ry, rad === 2 ? white : col);
        }
      }
    }
    plot(7, 7, white);
    plot(8, 8, white);
  } else if (kind === 'code') {
    // Iconic CODE black cat silhouette with glowing cyan eyes
    for (let y = 6; y <= 11; y++) {
      for (let x = 5; x <= 10; x++) plot(x, y, '#0e1118');
    }
    plot(5, 4, '#20e8d4');
    plot(5, 5, '#0e1118');
    plot(10, 4, '#20e8d4');
    plot(10, 5, '#0e1118');
    plot(6, 8, frame % 2 === 0 ? '#20e8d4' : white);
    plot(9, 8, frame % 2 === 0 ? '#20e8d4' : white);
  } else if (kind === 'gun') {
    // Tactical reticle crosshair locking on
    const r = frame % 2 === 0 ? 4 : 3;
    for (let i = -r; i <= r; i++) {
      plot(7 + i, 7, accentHex);
      plot(7, 7 + i, accentHex);
    }
    plot(7, 7, white);
  } else if (kind === 'wolf' || kind === 'dragon' || kind === 'dark') {
    // Rival Rider predatory eyes + eclipse slash
    const col = accentHex;
    for (let i = 2; i <= 13; i++) {
      plot(i, (i + frame) % 14 + 1, i % 2 === 0 ? col : white);
    }
    plot(5, 6, white);
    plot(6, 6, col);
    plot(9, 6, col);
    plot(10, 6, white);
  } else {
    // Wonder / Gravity: Dimensional warp rings + shifting silhouette
    const scaleBig = frame === 1 || frame === 2;
    const c = accentHex;
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2 + frame * 0.45;
      const rx = Math.round(7.5 + Math.cos(ang) * 5.2);
      const ry = Math.round(7.5 + Math.sin(ang) * 5.2);
      plot(rx, ry, a % 2 === 0 ? white : c);
    }
    const s = scaleBig ? 1 : 0;
    for (let y = 6 - s; y <= 9 + s; y++) {
      for (let x = 6 - s; x <= 9 + s; x++) {
        plot(x, y, y === 6 - s ? white : c);
      }
    }
    plot(7, 7, dark);
    plot(8, 7, dark);
    plot(7, 8, white);
    plot(8, 8, white);
  }
}

export function getCapsemZoetropeTextures(capsem: CapsemItem): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const cached = pixelStripCache.get(capsem.id);
  if (cached) return cached;

  const width = 1024;
  const height = 256;

  // Albedo strip (4 frames repeated twice around full 360° cylinder = 8 panels for crisp zoetrope density)
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const actx = albedoCanvas.getContext('2d')!;

  const bgGrad = actx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#10131c');
  bgGrad.addColorStop(0.18, capsem.shellColor);
  bgGrad.addColorStop(0.5, '#0c0f16');
  bgGrad.addColorStop(0.82, capsem.shellColor);
  bgGrad.addColorStop(1, '#10131c');
  actx.fillStyle = bgGrad;
  actx.fillRect(0, 0, width, height);

  // Horizontal tech tracks
  actx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  actx.fillRect(0, 14, width, 4);
  actx.fillRect(0, height - 18, width, 4);

  // Emissive mask (selective: black everywhere except active glowing pixel graphics & track accents)
  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = width;
  emisCanvas.height = height;
  const ectx = emisCanvas.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, width, height);

  const panelCount = 8;
  const panelW = width / panelCount;
  for (let i = 0; i < panelCount; i++) {
    const frameIdx = i % 4;
    const x0 = i * panelW + 10;
    const y0 = 26;
    const innerW = panelW - 20;
    const innerH = height - 52;
    drawPixelFrame(actx, capsem.pixelAnim, frameIdx, x0, y0, innerW, innerH, capsem.accentColor);
    drawPixelFrame(ectx, capsem.pixelAnim, frameIdx, x0, y0, innerW, innerH, capsem.ledColor);
  }

  // Thin top/bottom glowing rim lines in emissive mask
  ectx.fillStyle = capsem.ledColor;
  ectx.fillRect(0, 15, width, 3);
  ectx.fillRect(0, height - 18, width, 3);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emisCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.anisotropy = 4;

  const bundle = { map, emissiveMap };
  pixelStripCache.set(capsem.id, bundle);
  return bundle;
}

/**
 * Generates crisp metallic engraved circuit panel texture for the driver's inner wing housings
 * visible under the translucent smoked-clear Buckle Cover (matching official Bandai photos).
 */
export function getWingCircuitTexture(): THREE.CanvasTexture {
  if (circuitBumpTexture) return circuitBumpTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#242934';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle brushed metal streaks
  for (let y = 0; y < 256; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, 512, 1);
  }

  // Geometric mechanical panel grooves (matching DX Zeztz Driver upper wing lines)
  ctx.strokeStyle = '#535e72';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(28, 36);
  ctx.lineTo(180, 36);
  ctx.lineTo(220, 74);
  ctx.lineTo(440, 74);
  ctx.moveTo(40, 218);
  ctx.lineTo(210, 218);
  ctx.lineTo(246, 186);
  ctx.lineTo(460, 186);
  ctx.moveTo(95, 36);
  ctx.lineTo(130, 88);
  ctx.lineTo(130, 168);
  ctx.lineTo(95, 218);
  ctx.moveTo(285, 74);
  ctx.lineTo(318, 112);
  ctx.lineTo(318, 148);
  ctx.lineTo(285, 186);
  ctx.stroke();

  // Deep shadow grooves right beside bevel highlights
  ctx.strokeStyle = '#0d1016';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(28, 40);
  ctx.lineTo(178, 40);
  ctx.lineTo(218, 78);
  ctx.lineTo(440, 78);
  ctx.moveTo(40, 222);
  ctx.lineTo(208, 222);
  ctx.lineTo(244, 190);
  ctx.lineTo(460, 190);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  circuitBumpTexture = tex;
  return tex;
}

/**
 * Draws the 1:1 Bandai DX Dualmare Capsem 8-fold prismatic kaleidoscope starburst lens pattern
 * (crimson faceted outer border, deep cyan-teal crystalline web, sharp 8-point silver/white star spokes,
 * dark structural lattice lines, and faceted dark-metallic central hub).
 */
function drawKaleidoscopePattern(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  emissiveOnly = false
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Deep smoked metallic-navy substrate
  const bgGrad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
  if (emissiveOnly) {
    bgGrad.addColorStop(0, '#444444');
    bgGrad.addColorStop(0.55, '#181818');
    bgGrad.addColorStop(1, '#060606');
  } else {
    bgGrad.addColorStop(0, '#182b3a');
    bgGrad.addColorStop(0.6, '#0d1c2a');
    bgGrad.addColorStop(1, '#120c14');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  const folds = 8;
  const step = (Math.PI * 2) / folds;

  // 1. Outer crimson-red faceted perimeter segments
  for (let i = 0; i < folds * 2; i++) {
    const a0 = (i / (folds * 2)) * Math.PI * 2;
    const aMid = ((i + 0.5) / (folds * 2)) * Math.PI * 2;
    const a1 = ((i + 1) / (folds * 2)) * Math.PI * 2;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * r * 0.78, cy + Math.sin(a0) * r * 0.78);
    ctx.lineTo(cx + Math.cos(aMid) * r * 0.99, cy + Math.sin(aMid) * r * 0.99);
    ctx.lineTo(cx + Math.cos(a1) * r * 0.78, cy + Math.sin(a1) * r * 0.78);
    ctx.lineTo(cx + Math.cos(aMid) * r * 0.68, cy + Math.sin(aMid) * r * 0.68);
    ctx.closePath();
    ctx.fillStyle = emissiveOnly
      ? i % 2 === 0 ? '#686868' : '#3a3a3a'
      : i % 2 === 0 ? '#b82832' : '#7d1b26';
    ctx.fill();
    ctx.strokeStyle = emissiveOnly ? '#101010' : '#121820';
    ctx.lineWidth = Math.max(1.2, r * 0.018);
    ctx.stroke();
  }

  // 2. Main 8-fold crystalline cyan-teal geometric web
  for (let i = 0; i < folds; i++) {
    const a0 = i * step;
    const aMid = (i + 0.5) * step;
    const a1 = (i + 1) * step;

    // Large outer cyan-teal crystal chevron
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * r * 0.44, cy + Math.sin(a0) * r * 0.44);
    ctx.lineTo(cx + Math.cos(a0 + step * 0.22) * r * 0.84, cy + Math.sin(a0 + step * 0.22) * r * 0.84);
    ctx.lineTo(cx + Math.cos(aMid) * r * 0.9, cy + Math.sin(aMid) * r * 0.9);
    ctx.lineTo(cx + Math.cos(a1 - step * 0.22) * r * 0.84, cy + Math.sin(a1 - step * 0.22) * r * 0.84);
    ctx.lineTo(cx + Math.cos(a1) * r * 0.44, cy + Math.sin(a1) * r * 0.44);
    ctx.lineTo(cx + Math.cos(aMid) * r * 0.58, cy + Math.sin(aMid) * r * 0.58);
    ctx.closePath();
    ctx.fillStyle = emissiveOnly ? '#8a8a8a' : '#1d82a8';
    ctx.fill();
    ctx.strokeStyle = emissiveOnly ? '#181818' : '#0f1c28';
    ctx.lineWidth = Math.max(1.4, r * 0.02);
    ctx.stroke();

    // Inner bright cyan-sky crystal diamond
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(aMid) * r * 0.3, cy + Math.sin(aMid) * r * 0.3);
    ctx.lineTo(cx + Math.cos(aMid - step * 0.22) * r * 0.62, cy + Math.sin(aMid - step * 0.22) * r * 0.62);
    ctx.lineTo(cx + Math.cos(aMid) * r * 0.78, cy + Math.sin(aMid) * r * 0.78);
    ctx.lineTo(cx + Math.cos(aMid + step * 0.22) * r * 0.62, cy + Math.sin(aMid + step * 0.22) * r * 0.62);
    ctx.closePath();
    ctx.fillStyle = emissiveOnly ? '#bcbcbc' : '#2aa6cc';
    ctx.fill();
    ctx.strokeStyle = emissiveOnly ? '#242424' : '#0d1a26';
    ctx.lineWidth = Math.max(1.2, r * 0.016);
    ctx.stroke();

    // Small crimson diamond accent nestled in outer cyan notch
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * r * 0.62, cy + Math.sin(a0) * r * 0.62);
    ctx.lineTo(cx + Math.cos(a0 + step * 0.14) * r * 0.76, cy + Math.sin(a0 + step * 0.14) * r * 0.76);
    ctx.lineTo(cx + Math.cos(a0) * r * 0.88, cy + Math.sin(a0) * r * 0.88);
    ctx.lineTo(cx + Math.cos(a0 - step * 0.14) * r * 0.76, cy + Math.sin(a0 - step * 0.14) * r * 0.76);
    ctx.closePath();
    ctx.fillStyle = emissiveOnly ? '#787878' : '#c62c36';
    ctx.fill();
  }

  // 3. Sharp 8-point metallic silver/white prismatic star spokes
  for (let i = 0; i < folds; i++) {
    const a = i * step - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.16, cy + Math.sin(a) * r * 0.16);
    ctx.lineTo(cx + Math.cos(a - 0.16) * r * 0.42, cy + Math.sin(a - 0.16) * r * 0.42);
    ctx.lineTo(cx + Math.cos(a) * r * 0.64, cy + Math.sin(a) * r * 0.64);
    ctx.lineTo(cx + Math.cos(a + 0.16) * r * 0.42, cy + Math.sin(a + 0.16) * r * 0.42);
    ctx.closePath();
    ctx.fillStyle = emissiveOnly ? '#f4f4f4' : '#dce6f2';
    ctx.fill();
    ctx.strokeStyle = emissiveOnly ? '#222222' : '#182434';
    ctx.lineWidth = Math.max(1.2, r * 0.018);
    ctx.stroke();
  }

  // 4. Faceted dark-slate & silver central hub (matches Bandai Photo 1!)
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = emissiveOnly ? '#686868' : '#2c394c';
  ctx.fill();
  ctx.strokeStyle = emissiveOnly ? '#ffffff' : '#c8d8ec';
  ctx.lineWidth = Math.max(1.5, r * 0.025);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2);
  ctx.fillStyle = emissiveOnly ? '#ffffff' : '#eef6ff';
  ctx.fill();

  // Outer crimson-dark metallic perimeter frame
  ctx.strokeStyle = emissiveOnly ? '#505050' : '#9c222a';
  ctx.lineWidth = Math.max(2, r * 0.045);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the 1:1 Bandai DX Dualmare center emblem window (Catastrom fractured magma vs Orderm cyan orbital vortex).
 */
function drawDualmareCoreEmblem(
  ctx: CanvasRenderingContext2D,
  mode: 'catastrom' | 'orderm',
  cx: number,
  cy: number,
  r: number,
  emissiveOnly = false
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  if (mode === 'catastrom') {
    // Authentic Bandai Gallery 3/6 ("絵柄が出現！"): rich molten amber-orange magma with dense dark obsidian fracture network
    const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    grad.addColorStop(0.0, '#fffce0');
    grad.addColorStop(0.26, '#ffd248');
    grad.addColorStop(0.58, '#f05a10');
    grad.addColorStop(0.86, '#961c06');
    grad.addColorStop(1.0, emissiveOnly ? '#240600' : '#200604');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Organic polygonal volcanic crust shards & branching fissures
    const ringCount = 2;
    for (let ring = 0; ring < ringCount; ring++) {
      const rInner = r * (0.34 + ring * 0.28);
      const rOuter = r * (0.62 + ring * 0.34);
      const segs = ring === 0 ? 10 : 14;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2 + ring * 0.22;
        const a1 = ((i + 0.84) / segs) * Math.PI * 2 + ring * 0.22;
        const jitter = ((i * 37 + ring * 13) % 7) * 0.015;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a0) * (rInner + r * jitter), cy + Math.sin(a0) * (rInner + r * jitter));
        ctx.lineTo(cx + Math.cos(a0 + 0.08) * rOuter, cy + Math.sin(a0 + 0.08) * rOuter);
        ctx.lineTo(cx + Math.cos(a1) * (rOuter - r * jitter), cy + Math.sin(a1) * (rOuter - r * jitter));
        ctx.lineTo(cx + Math.cos(a1 - 0.06) * rInner, cy + Math.sin(a1 - 0.06) * rInner);
        ctx.closePath();
        ctx.fillStyle = emissiveOnly
          ? 'rgba(40, 8, 0, 0.42)'
          : i % 2 === 0 ? 'rgba(64, 14, 6, 0.56)' : 'rgba(92, 22, 8, 0.46)';
        ctx.fill();
        ctx.strokeStyle = emissiveOnly ? '#ffae30' : '#ff9c24';
        ctx.lineWidth = Math.max(1.2, r * 0.022);
        ctx.stroke();
      }
    }

    // Crisp dark jagged lightning fracture veins cutting across magma
    ctx.strokeStyle = emissiveOnly ? '#1a0400' : '#180503';
    ctx.lineWidth = Math.max(1.4, r * 0.032);
    for (let i = 0; i < 11; i++) {
      const baseAng = (i / 11) * Math.PI * 2 + 0.14;
      const midAng = baseAng + (i % 2 === 0 ? 0.16 : -0.14);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(baseAng) * r * 0.3, cy + Math.sin(baseAng) * r * 0.3);
      ctx.lineTo(cx + Math.cos(midAng) * r * 0.64, cy + Math.sin(midAng) * r * 0.64);
      ctx.lineTo(cx + Math.cos(baseAng - 0.07) * r * 0.98, cy + Math.sin(baseAng - 0.07) * r * 0.98);
      ctx.stroke();
    }

    // Blazing white-gold central energy core ring + subtle core crest
    ctx.fillStyle = '#fff8c8';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff9818';
    ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
    ctx.stroke();

    // Inner dark micro-emblem mark inside the bright center ring (visible in Bandai Photo 1)
    ctx.strokeStyle = emissiveOnly ? '#552000' : '#8a3204';
    ctx.lineWidth = Math.max(1.2, r * 0.028);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.12, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Authentic Bandai Gallery 4/6 ("絵柄が出現！"): deep electric cobalt-cyan orbital energy vortex
    const grad = ctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r);
    grad.addColorStop(0.0, '#f4ffff');
    grad.addColorStop(0.24, '#7cf2ff');
    grad.addColorStop(0.55, '#12a4e8');
    grad.addColorStop(0.86, '#084e96');
    grad.addColorStop(1.0, emissiveOnly ? '#02162e' : '#04162c');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

    // Concentric fine geometric orbital tracks
    for (const frac of [0.46, 0.68, 0.86]) {
      ctx.strokeStyle = emissiveOnly ? 'rgba(120, 235, 255, 0.5)' : 'rgba(130, 238, 255, 0.45)';
      ctx.lineWidth = Math.max(1.2, r * 0.02);
      ctx.beginPath();
      ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Fine spiraling cosmic vortex streams
    for (let i = 0; i < 12; i++) {
      const startAng = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      for (let s = 0; s <= 14; s++) {
        const frac = s / 14;
        const rad = r * (0.26 + frac * 0.7);
        const ang = startAng + frac * 1.35;
        const px = cx + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(215, 252, 255, 0.78)' : 'rgba(56, 206, 255, 0.58)';
      ctx.lineWidth = Math.max(1.2, r * 0.028);
      ctx.stroke();
    }

    // Luminous ice-white central ring
    ctx.fillStyle = '#e8ffff';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38d8ff';
    ctx.lineWidth = Math.max(2, r * 0.055);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.27, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle dark outer inner-bezel shadow
  ctx.strokeStyle = 'rgba(8, 12, 20, 0.75)';
  ctx.lineWidth = Math.max(2, r * 0.06);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.97, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Generates the radial fiery magma-lightning / cyan energy-arc backing texture visible
 * through the 3 open cutouts of the DX Dualmare's rotating silver fan rotor (Bandai Photo 1).
 */
export function getDualmareChamberTextures(mode: 'catastrom' | 'orderm'): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const cached = dualmareChamberCache.get(mode);
  if (cached) return cached;

  const size = 256;
  const drawChamber = (ctx: CanvasRenderingContext2D, emissiveOnly: boolean) => {
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.49;

    const grad = ctx.createRadialGradient(cx, cy, r * 0.35, cx, cy, r);
    if (mode === 'catastrom') {
      grad.addColorStop(0.0, '#ffae24');
      grad.addColorStop(0.55, '#d83808');
      grad.addColorStop(1.0, emissiveOnly ? '#220600' : '#260804');
    } else {
      grad.addColorStop(0.0, '#78f2ff');
      grad.addColorStop(0.55, '#0e84d8');
      grad.addColorStop(1.0, emissiveOnly ? '#021226' : '#05162c');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Jagged radial energy cracks / lightning bolts across the chamber ring
    const bolts = 18;
    for (let i = 0; i < bolts; i++) {
      const a = (i / bolts) * Math.PI * 2;
      const aMid = a + (i % 2 === 0 ? 0.1 : -0.1);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.42, cy + Math.sin(a) * r * 0.42);
      ctx.lineTo(cx + Math.cos(aMid) * r * 0.72, cy + Math.sin(aMid) * r * 0.72);
      ctx.lineTo(cx + Math.cos(a - 0.05) * r * 0.96, cy + Math.sin(a - 0.05) * r * 0.96);
      ctx.strokeStyle =
        mode === 'catastrom'
          ? i % 2 === 0 ? '#fff29c' : '#ff6c18'
          : i % 2 === 0 ? '#e6ffff' : '#3cd6ff';
      ctx.lineWidth = i % 2 === 0 ? 3.2 : 2.0;
      ctx.stroke();
    }
  };

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  drawChamber(albedoCanvas.getContext('2d')!, false);

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = size;
  emisCanvas.height = size;
  drawChamber(emisCanvas.getContext('2d')!, true);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emisCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;

  const bundle = { map, emissiveMap };
  dualmareChamberCache.set(mode, bundle);
  return bundle;
}

export function getDualmareWingKaleidoscopeTextures(): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  if (dualmareKaleidoscopeCache) return dualmareKaleidoscopeCache;
  const size = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  drawKaleidoscopePattern(albedoCanvas.getContext('2d')!, size / 2, size / 2, size * 0.48, false);

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = size;
  emisCanvas.height = size;
  drawKaleidoscopePattern(emisCanvas.getContext('2d')!, size / 2, size / 2, size * 0.48, true);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emisCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;

  dualmareKaleidoscopeCache = { map, emissiveMap };
  return dualmareKaleidoscopeCache;
}

export function getDualmareCoreTextures(mode: 'catastrom' | 'orderm'): {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} {
  const cached = dualmareCoreCache.get(mode);
  if (cached) return cached;

  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  drawDualmareCoreEmblem(albedoCanvas.getContext('2d')!, mode, size / 2, size / 2, size * 0.48, false);

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = size;
  emisCanvas.height = size;
  drawDualmareCoreEmblem(emisCanvas.getContext('2d')!, mode, size / 2, size / 2, size * 0.48, true);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emisCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;

  const bundle = { map, emissiveMap };
  dualmareCoreCache.set(mode, bundle);
  return bundle;
}

/**
 * Renders a 1:1 high-res 2D illustration of the unfolded winged DX Dualmare Capsem
 * for Drawer cards, Swipe-Up Ghost, and 3D Inspector (replaces spherical thumbnail!).
 */
function renderDualmareThumbnail(capsem: CapsemItem): string {
  const w = 384;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const mode: 'catastrom' | 'orderm' = capsem.id === 'orderm' ? 'orderm' : 'catastrom';
  const cx = w / 2;
  const cy = h * 0.54;
  const bezelCol = mode === 'orderm' ? '#1fb8e8' : '#e02818';
  const glowCol = mode === 'orderm' ? '#24c8ff' : '#ff6818';

  // Soft outer aura
  const aura = ctx.createRadialGradient(cx, cy, 24, cx, cy, 175);
  aura.addColorStop(0, `${glowCol}48`);
  aura.addColorStop(0.65, `${glowCol}14`);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  // 1. Left & Right Hinged Wing Pods (3-disc bat-drone silhouette)
  for (const side of [-1, 1]) {
    const wx = cx + side * 116;
    const wy = cy + 6;
    const wr = 52;

    // Hinge bridge connecting wing to center core
    ctx.fillStyle = '#181d26';
    ctx.fillRect(cx + side * 56 - (side === 1 ? 0 : 24), cy - 16, 24, 34);

    // 3 small bright orange-red gear-tooth nubs along lower-outer edge
    ctx.fillStyle = '#ff441c';
    for (let t = 0; t < 3; t++) {
      const ang = side === -1 ? Math.PI * 0.62 + t * 0.16 : Math.PI * 0.38 - t * 0.16;
      const tx = wx + Math.cos(ang) * (wr + 9);
      const ty = wy + Math.sin(ang) * (wr + 9);
      ctx.beginPath();
      ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Matte-black sculpted wing armor housing with upper horn & lower inner fang
    ctx.beginPath();
    ctx.moveTo(wx - side * 14, wy - wr - 18); // sharp upper-inner horn tip
    ctx.quadraticCurveTo(wx + side * 26, wy - wr - 4, wx + side * (wr + 10), wy - 8);
    ctx.quadraticCurveTo(wx + side * (wr + 12), wy + 34, wx + side * 18, wy + wr + 10);
    ctx.quadraticCurveTo(wx - side * 18, wy + wr + 10, wx - side * 44, wy + wr + 14); // pointed lower-inner fang
    ctx.quadraticCurveTo(wx - side * 52, wy + 18, wx - side * 46, wy - 24);
    ctx.closePath();
    const wingGrad = ctx.createLinearGradient(wx - 40, wy - 60, wx + 40, wy + 60);
    wingGrad.addColorStop(0, '#363f52');
    wingGrad.addColorStop(0.5, '#191e28');
    wingGrad.addColorStop(1, '#0e1118');
    ctx.fillStyle = wingGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(210, 230, 255, 0.24)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Circular wing kaleidoscope lens
    drawKaleidoscopePattern(ctx, wx, wy, wr * 0.84, false);

    // Subtle glass dome reflection over wing lens
    const wGloss = ctx.createRadialGradient(wx - 14, wy - 18, 3, wx - 10, wy - 14, wr * 0.72);
    wGloss.addColorStop(0, 'rgba(255,255,255,0.42)');
    wGloss.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    wGloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = wGloss;
    ctx.beginPath();
    ctx.arc(wx, wy, wr * 0.84, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Prominent Top Scalloped Orange-Red Push Button
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy - 82);
  ctx.lineTo(cx - 30, cy - 110);
  ctx.quadraticCurveTo(cx, cy - 98, cx + 30, cy - 110);
  ctx.lineTo(cx + 24, cy - 82);
  ctx.closePath();
  const btnGrad = ctx.createLinearGradient(cx, cy - 112, cx, cy - 80);
  btnGrad.addColorStop(0, '#ff6a38');
  btnGrad.addColorStop(0.55, '#f23614');
  btnGrad.addColorStop(1, '#a81c08');
  ctx.fillStyle = btnGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 200, 170, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 3. Central Matte-Black Armored Housing + Upper Brow + Pointed V-Chin
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy - 86);
  ctx.lineTo(cx + 34, cy - 86);
  ctx.quadraticCurveTo(cx + 76, cy - 58, cx + 76, cy - 6);
  ctx.quadraticCurveTo(cx + 72, cy + 58, cx, cy + 94); // sharp V-chin beak
  ctx.quadraticCurveTo(cx - 72, cy + 58, cx - 76, cy - 6);
  ctx.quadraticCurveTo(cx - 76, cy - 58, cx - 34, cy - 86);
  ctx.closePath();
  const bodyGrad = ctx.createLinearGradient(cx - 70, cy - 90, cx + 70, cy + 95);
  bodyGrad.addColorStop(0, '#3a4356');
  bodyGrad.addColorStop(0.45, '#1b202b');
  bodyGrad.addColorStop(1, '#0d1016');
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 236, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Metallic Emerald-Teal V-Trim Stripes along bottom chin edges
  ctx.strokeStyle = '#12e0a0';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 42, cy + 68);
  ctx.lineTo(cx, cy + 90);
  ctx.lineTo(cx + 42, cy + 68);
  ctx.stroke();

  // 4. Central Outer Metallic Ring (Crimson for Catastrom / Cyan for Orderm)
  const coreR = 62;
  ctx.beginPath();
  ctx.arc(cx, cy - 2, coreR, 0, Math.PI * 2);
  ctx.fillStyle = '#0e1118';
  ctx.fill();
  ctx.strokeStyle = bezelCol;
  ctx.lineWidth = 6.5;
  ctx.stroke();

  // Backlit LED chamber glow behind fan cutouts
  const ledGrad = ctx.createRadialGradient(cx, cy - 2, 16, cx, cy - 2, coreR - 4);
  ledGrad.addColorStop(0, '#ffffff');
  ledGrad.addColorStop(0.55, glowCol);
  ledGrad.addColorStop(1, mode === 'orderm' ? '#083a6e' : '#5e1004');
  ctx.fillStyle = ledGrad;
  ctx.beginPath();
  ctx.arc(cx, cy - 2, coreR - 5, 0, Math.PI * 2);
  ctx.fill();

  // 5. 3-Blade Brushed Metallic Silver Fan Rotor
  for (let b = 0; b < 3; b++) {
    const startA = (b / 3) * Math.PI * 2 - Math.PI / 2 - 0.34;
    const endA = startA + 0.68;
    ctx.beginPath();
    ctx.arc(cx, cy - 2, coreR - 6, startA, endA);
    ctx.arc(cx, cy - 2, 26, endA, startA, true);
    ctx.closePath();
    const bladeGrad = ctx.createLinearGradient(cx - 45, cy - 45, cx + 45, cy + 45);
    bladeGrad.addColorStop(0, '#f2f7ff');
    bladeGrad.addColorStop(0.5, '#a6b4c8');
    bladeGrad.addColorStop(1, '#586478');
    ctx.fillStyle = bladeGrad;
    ctx.fill();
    ctx.strokeStyle = '#1d2432';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // 6. Central Circular Backlit Emblem Window (Catastrom magma vs Orderm cyan vortex)
  drawDualmareCoreEmblem(ctx, mode, cx, cy - 2, 29, false);
  ctx.strokeStyle = '#e8f2ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy - 2, 29, 0, Math.PI * 2);
  ctx.stroke();

  const url = canvas.toDataURL('image/png');
  thumbnailCache.set(capsem.id, url);
  return url;
}

/**
 * Renders a 1:1 high-res 2D illustration of the crimson & gold Zeztz Ex-Dream Driver
 * belt attachment (matching the 3D ExdreamDriverModel) for Drawer cards, Swipe-Up Ghost,
 * and 3D Inspector.
 */
function renderExdreamThumbnail(capsem: CapsemItem): string {
  const w = 384;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const cx = w / 2;
  const cy = h / 2;

  // Soft prismatic mint-gold aura
  const aura = ctx.createRadialGradient(cx, cy, 24, cx, cy, 182);
  aura.addColorStop(0, 'rgba(72, 255, 240, 0.36)');
  aura.addColorStop(0.5, 'rgba(212, 161, 52, 0.22)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.34); // subtle signature diagonal showcase slant

  // 1. Translucent silver-white veined chest strap stub behind armor
  const strapGrad = ctx.createLinearGradient(-175, -36, -175, 36);
  strapGrad.addColorStop(0, 'rgba(198, 206, 216, 0.72)');
  strapGrad.addColorStop(0.5, 'rgba(238, 242, 247, 0.9)');
  strapGrad.addColorStop(1, 'rgba(184, 193, 206, 0.72)');
  ctx.fillStyle = strapGrad;
  ctx.fillRect(-178, -32, 356, 64);

  // 2. Crimson Red Armor ("梦境脊") 1:1 outer silhouette
  const upperHalf: [number, number][] = [
    [3.84, 0.0], [3.35, 0.52], [2.82, 0.9], [2.26, 1.24],
    [1.72, 1.58], [1.46, 1.57], [1.15, 1.38], [0.56, 1.59],
    [0.26, 1.65], [-0.51, 1.86], [-0.55, 1.72], [-0.38, 1.54],
    [-0.76, 1.38], [-1.08, 1.34], [-1.53, 1.59], [-2.35, 1.24],
    [-3.12, 0.74],
  ];
  const fullPts = upperHalf.concat(upperHalf.map(([x, y]) => [-x, -y] as [number, number]));
  const scale = 42;

  ctx.beginPath();
  fullPts.forEach(([x, y], idx) => {
    const px = x * scale;
    const py = -y * scale;
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  const redGrad = ctx.createLinearGradient(-150, -80, 150, 80);
  redGrad.addColorStop(0, '#e0363e');
  redGrad.addColorStop(0.45, '#b8242c');
  redGrad.addColorStop(1, '#7a121a');
  ctx.fillStyle = redGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 220, 220, 0.36)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 3. Champagne Gold Faceted Y-Chevron + Lower Crescent Blades (180° symmetric)
  for (const s of [1, -1]) {
    ctx.save();
    ctx.scale(s, s);

    // Crystal vent sliver
    ctx.fillStyle = 'rgba(216, 224, 236, 0.65)';
    ctx.beginPath();
    ctx.moveTo(1.52 * scale, 0.3 * scale);
    ctx.quadraticCurveTo(2.35 * scale, 0.1 * scale, 3.16 * scale, 0.24 * scale);
    ctx.quadraticCurveTo(2.45 * scale, 0.64 * scale, 1.52 * scale, 0.58 * scale);
    ctx.closePath();
    ctx.fill();

    // Gold Y-Chevron wing blade
    const goldGrad = ctx.createLinearGradient(0.75 * scale, -0.85 * scale, 3.78 * scale, 0.45 * scale);
    goldGrad.addColorStop(0, '#fff0b8');
    goldGrad.addColorStop(0.45, '#d4a134');
    goldGrad.addColorStop(1, '#8c6314');
    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(0.78 * scale, -0.84 * scale);
    ctx.lineTo(2.1 * scale, -0.69 * scale);
    ctx.lineTo(3.78 * scale, -0.11 * scale);
    ctx.lineTo(3.58 * scale, 0.15 * scale);
    ctx.lineTo(1.84 * scale, -0.07 * scale);
    ctx.lineTo(1.31 * scale, 0.82 * scale);
    ctx.lineTo(1.14 * scale, -0.46 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 245, 200, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Lower crescent blade
    ctx.beginPath();
    ctx.moveTo(0.86 * scale, 1.34 * scale);
    ctx.quadraticCurveTo(2.2 * scale, 0.96 * scale, 3.58 * scale, 0.22 * scale);
    ctx.quadraticCurveTo(2.1 * scale, 0.52 * scale, 1.04 * scale, 1.14 * scale);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // 4. Central Docked Ex-Dream Capsem (turquoise ridged rim + faceted crystal ring + pixel sunburst)
  const capOuter = 1.12 * scale;
  const bodyGrad = ctx.createRadialGradient(-12, -14, 8, 0, 0, capOuter);
  bodyGrad.addColorStop(0, '#2ce2ee');
  bodyGrad.addColorStop(0.55, '#0da8bc');
  bodyGrad.addColorStop(1, '#066d7e');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, capOuter - 2, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(capOuter * 0.68, -2);
    ctx.quadraticCurveTo(capOuter * 0.84, capOuter * 0.14, capOuter * 1.04, capOuter * 0.22);
    ctx.lineTo(capOuter * 0.96, 1);
    ctx.quadraticCurveTo(capOuter * 0.86, -capOuter * 0.22, capOuter * 0.72, -capOuter * 0.32);
    ctx.closePath();
    ctx.fillStyle = '#14c4d6';
    ctx.fill();
    ctx.strokeStyle = 'rgba(4, 72, 86, 0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // Clear 18-facet crystal ring
  const crystalOuter = capOuter * 0.68;
  const crystalInner = capOuter * 0.46;
  ctx.beginPath();
  ctx.arc(0, 0, crystalOuter, 0, Math.PI * 2);
  ctx.fillStyle = '#d4f2ff';
  ctx.fill();
  for (let i = 0; i < 18; i++) {
    const a0 = (i / 18) * Math.PI * 2;
    const a1 = ((i + 1) / 18) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(0, 0, crystalOuter - 1, a0, a1);
    ctx.arc(0, 0, crystalInner, a1, a0, true);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(80,140,160,0.3)';
    ctx.fill();
  }

  // Pixel sunburst crimson-gold-teal emblem
  drawExdreamCapsemEmblem(ctx, 0, 0, crystalInner, false);

  // Glossy clear lens dome specular highlight
  const domeGloss = ctx.createRadialGradient(-10, -12, 2, -6, -8, crystalOuter);
  domeGloss.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
  domeGloss.addColorStop(0.5, 'rgba(72, 255, 240, 0.14)');
  domeGloss.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = domeGloss;
  ctx.beginPath();
  ctx.arc(0, 0, crystalOuter, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  const url = canvas.toDataURL('image/png');
  thumbnailCache.set(capsem.id, url);
  return url;
}

/**
 * Renders a crisp high-res 2D Capsem preview data URL for the Drawer, Swipe-Up Ghost,
 * and 3D Inspector without external image fetches or 404 risk.
 * Automatically renders the 1:1 winged DX Dualmare Capsem or Ex-Dream Driver attachment!
 */
export function getCapsemThumbnailUrl(capsem: CapsemItem): string {
  const cached = thumbnailCache.get(capsem.id);
  if (cached) return cached;

  if (capsem.modelType === 'dualmare') {
    return renderDualmareThumbnail(capsem);
  }
  if (capsem.id === 'agent') {
    const url = renderAgentThumbnail();
    thumbnailCache.set(capsem.id, url);
    return url;
  }
  if (capsem.id === 'exdream') {
    return renderExdreamThumbnail(capsem);
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const r = 104;

  // Soft outer aura
  const aura = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.18);
  aura.addColorStop(0, `${capsem.ledColor}44`);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, size, size);

  // Clip sphere body
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  // Colored translucent top & bottom dome caps
  const capGrad = ctx.createRadialGradient(cx - 26, cy - 36, 12, cx, cy, r * 1.1);
  capGrad.addColorStop(0, capsem.accentColor);
  capGrad.addColorStop(0.45, capsem.shellColor);
  capGrad.addColorStop(1, '#0d1018');
  ctx.fillStyle = capGrad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  // Molded radial cap ribs
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  for (const offset of [-58, -28, 0, 28, 58]) {
    ctx.beginPath();
    ctx.moveTo(cx + offset * 0.65, cy - r);
    ctx.lineTo(cx + offset, cy - 36);
    ctx.moveTo(cx + offset, cy + 36);
    ctx.lineTo(cx + offset * 0.65, cy + r);
    ctx.stroke();
  }

  // Heart of Impact signature rose-crimson glitter flakes embedded in pearl-white caps
  if (capsem.id === 'heart_of_impact') {
    for (let i = 0; i < 130; i++) {
      const a = i * 2.39996;
      const dist = 42 + ((i * 37) % 62);
      const gx = cx + Math.cos(a) * dist;
      const gy = cy + Math.sin(a) * dist;
      if (Math.abs(gy - cy) < 42) continue;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(186, 26, 62, 0.88)' : i % 3 === 1 ? 'rgba(255, 118, 152, 0.85)' : 'rgba(255, 224, 130, 0.78)';
      ctx.fillRect(gx, gy, i % 4 === 0 ? 3.5 : 2.2, i % 4 === 0 ? 3.5 : 2.2);
    }
  }

  // Clear equatorial rotating drum band
  const bandGrad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
  bandGrad.addColorStop(0, '#0a0d14');
  bandGrad.addColorStop(0.22, '#1d2433');
  bandGrad.addColorStop(0.5, '#121722');
  bandGrad.addColorStop(0.78, '#1d2433');
  bandGrad.addColorStop(1, '#0a0d14');
  ctx.fillStyle = bandGrad;
  ctx.fillRect(cx - r, cy - 42, r * 2, 84);

  // Inner backlit pixel art icon
  drawPixelFrame(ctx, capsem.pixelAnim, 0, cx - 44, cy - 38, 88, 76, capsem.accentColor);

  // Clear band glass rim highlights
  ctx.strokeStyle = 'rgba(235, 248, 255, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - 42);
  ctx.lineTo(cx + r, cy - 42);
  ctx.moveTo(cx - r, cy + 42);
  ctx.lineTo(cx + r, cy + 42);
  ctx.stroke();

  // Vertical clear lens flutes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 3;
  for (const fx of [-72, -46, 46, 72]) {
    ctx.beginPath();
    ctx.moveTo(cx + fx, cy - 40);
    ctx.lineTo(cx + fx, cy + 40);
    ctx.stroke();
  }

  // Specular top-left gloss highlight
  const gloss = ctx.createRadialGradient(cx - 38, cy - 46, 4, cx - 32, cy - 40, 62);
  gloss.addColorStop(0, 'rgba(255,255,255,0.62)');
  gloss.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  ctx.restore();

  // Crisp outer rim stroke
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  const url = canvas.toDataURL('image/png');
  thumbnailCache.set(capsem.id, url);
  return url;
}
