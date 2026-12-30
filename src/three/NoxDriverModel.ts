import * as THREE from 'three';
import type { AudioEnergy, CapsemItem, DriverPhase } from '../types/driver';

/**
 * 1:1 Bandai DX NOX Driver (変身ベルト DXノクスドライバー) 3D Model
 *
 * Engineered directly from rectified orthographic blueprints of the official Bandai DX NOX Driver
 * & DX Shadow Capsem product photography:
 * - World scale S = 0.68 per blueprint unit (matches Exdream / Zeztz Driver 1:1 showcase scale)
 * - Belt strap diagonal tilt: 24.0°, resting central rotor detent: +9.38° CCW (total 33.38° in diagonal mode)
 * - Stationary chassis:
 *   - Continuous curved metallic-pewter belt strap loop with exact 45° stepped angular tech grooves
 *   - 180° point-symmetric satin-black mechanical wing cradles with recessed pivot bosses & molded vents
 *   - 180° point-symmetric sleek blade-profile pure pearl-white outer crescent sabers
 *   - Rear-recessed crimson unlock latch (interactive & animated with zero front-silhouette poke-through)
 * - 360-degree rotating central rotor (exact C2 point-symmetric figure-8 dual-chamber chassis):
 *   - Recessed translucent snow-white figure-8 twin circular chambers with subtle internal octagonal relief,
 *     rim keyway clips, real brushed-steel center pins, and 5-notch vertical central latch bridge
 *   - Electroplated metallic copper-orange (left/top-right) & royal cobalt-blue (right/bottom-left) inlays:
 *     true non-multiplied sRGB textures, 3D raised circuit traces & core blocks, serrated diagonal spines,
 *     and the asymmetric translucent glacier-cyan crystal prism at the lower-left tip
 *   - Multi-layered sculpted pearl-white clawed armor shells with recessed shadow grooves, sweeping dorsal
 *     shark-fins, forward fangs, 4 angled vent teeth, stepped aerodynamic cheek ribs, diagonal module divider
 *     bars, rivet boss, and recessed micro-hex dot cluster
 * - Authentic 1:1 DX NOX Capsem gimmicks:
 *   - Shadow / Gun / Wolf: precision-fitted flattened-hinge domed metallic-translucent shell with 3D raised
 *     top V-crest, sweeping armor arcs, 3-barrel black mechanical hinge seated flush on the central bridge,
 *     recessed pointy-top hexagonal gunmetal core plate with crisp engraved circuits, and true 3D recessed
 *     Y-keyhole cavity; flips 180° ("パカッ") cleanly across both bays with ZERO center rim overlap
 *   - Midnight Shadow: oversized twin counter-rotating turbine-gear Capsem with glowing vortex irises
 */

const S = 0.68; // Blueprint grid units -> Three.js world units
const U = (v: number): number => v * S;

export const NOX_DRIVER_SPECS = {
  tiltDeg: 24.0,
  rotorRestDeg: 9.38,
  socketOffset: U(0.92), // 0.6256 — cleanly clears central bridge on both closed & 180° unfolded states
  socketRadius: U(1.24), // 0.8432 — figure-8 chamber well radius
};

function applyNoxStudioShader(
  mat: THREE.MeshPhysicalMaterial,
  options: { rimColorHex: number; rimStrength: number; cavityDarken: number; key: string }
): void {
  const rimCol = new THREE.Color(options.rimColorHex);
  mat.customProgramCacheKey = () => `nox_1to1_v2_${options.key}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNoxRimColor = { value: rimCol };
    shader.uniforms.uNoxRimStrength = { value: options.rimStrength };
    shader.uniforms.uNoxCavityDarken = { value: options.cavityDarken };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uNoxRimColor;
        uniform float uNoxRimStrength;
        uniform float uNoxCavityDarken;
        `
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        vec3 noxViewDir = normalize(vViewPosition + vec3(1e-6));
        float noxNdotV = clamp(dot(normalize(normal + vec3(1e-6)), noxViewDir), 0.0001, 0.9999);
        float noxContrast = mix(1.0 - uNoxCavityDarken, 1.03, sqrt(noxNdotV));
        gl_FragColor.rgb *= noxContrast;
        float noxInv = 1.0 - noxNdotV;
        float noxFresnel = noxInv * noxInv * noxInv;
        gl_FragColor.rgb += uNoxRimColor * noxFresnel * uNoxRimStrength;
        #include <dithering_fragment>
        `
      );
  };
  mat.needsUpdate = true;
}

/**
 * Builds a sleek 3D crested blade geometry (sharp longitudinal spine down the center)
 * from upper-edge points, spine points, and lower-edge points in blueprint units.
 */
function createCrestedBladeGeometry(
  upperPts: [number, number][],
  spinePts: [number, number][],
  lowerPts: [number, number][],
  zBack: number,
  zEdge: number,
  zCrest: number
): THREE.BufferGeometry {
  const n = spinePts.length;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const tipTaper = 1.0 - Math.pow(t, 2.2) * 0.78;
    const zc = zEdge + (zCrest - zEdge) * tipTaper;
    const zb = zEdge - (zEdge - zBack) * (1.0 - Math.pow(t, 2.5) * 0.72);

    const [ux, uy] = upperPts[i];
    const [sx, sy] = spinePts[i];
    const [lx, ly] = lowerPts[i];

    positions.push(
      U(ux), U(uy), zEdge,
      U(sx), U(sy), zc,
      U(lx), U(ly), zEdge,
      U(lx), U(ly), zb,
      U(ux), U(uy), zb
    );
  }

  for (let i = 0; i < n - 1; i++) {
    const a = i * 5;
    const b = (i + 1) * 5;
    indices.push(a + 0, a + 1, b + 1, a + 0, b + 1, b + 0);
    indices.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
    indices.push(a + 2, a + 3, b + 3, a + 2, b + 3, b + 2);
    indices.push(a + 3, a + 4, b + 4, a + 3, b + 4, b + 3);
    indices.push(a + 4, a + 0, b + 0, a + 4, b + 0, b + 4);
  }

  indices.push(0, 4, 3, 0, 3, 2, 0, 2, 1);
  const e = (n - 1) * 5;
  indices.push(e + 0, e + 1, e + 2, e + 0, e + 2, e + 3, e + 0, e + 3, e + 4);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth continuous ergonomic ribbon band along a 3D CatmullRomCurve3
 * with chamfered top/bottom border rails and exact (u, v) UVs.
 */
function createNoxStrapRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  lengthSegments: number,
  halfHeight: number,
  thickness: number
): THREE.BufferGeometry {
  const profileSegments = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);
  const pt = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();

  const profile: { x: number; y: number; v: number }[] = [];
  for (let j = 0; j <= profileSegments; j++) {
    const theta = (j / profileSegments) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const yVal = Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.34) * halfHeight;
    let xVal = Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.42) * (thickness * 0.5);

    const vUv = THREE.MathUtils.clamp((yVal / halfHeight) * 0.5 + 0.5, 0, 1);
    if (Math.abs(cosT) > 0.25) {
      const edgeRail =
        Math.exp(-Math.pow((vUv - 0.08) / 0.045, 2)) +
        Math.exp(-Math.pow((vUv - 0.92) / 0.045, 2));
      xVal += Math.sign(cosT) * edgeRail * 0.022;
    }
    profile.push({ x: xVal, y: yVal, v: vUv });
  }

  for (let i = 0; i <= lengthSegments; i++) {
    const u = i / lengthSegments;
    curve.getPointAt(u, pt);
    curve.getTangentAt(u, tangent).normalize();
    normal.crossVectors(worldUp, tangent).normalize();
    binormal.crossVectors(tangent, normal).normalize();

    const endDist = Math.min(u, 1 - u);
    const taper = THREE.MathUtils.lerp(1.04, 0.86, Math.min(1, endDist / 0.24));

    for (let j = 0; j <= profileSegments; j++) {
      const p = profile[j];
      positions.push(
        pt.x + normal.x * p.x + binormal.x * p.y * taper,
        pt.y + normal.y * p.x + binormal.y * p.y * taper,
        pt.z + normal.z * p.x + binormal.z * p.y * taper
      );
      uvs.push(u, p.v);
    }
  }

  const row = profileSegments + 1;
  for (let i = 0; i < lengthSegments; i++) {
    for (let j = 0; j < profileSegments; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1:1 Metallic-silver/pewter DX NOX strap textures with exact 45° stepped parallel cybernetic grooves.
 */
function createNoxStrapTextures(): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const w = 1024;
  const h = 256;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const c = colCanvas.getContext('2d')!;

  // Bright satin metallic silver-pewter gradient matching Bandai official photo
  const grad = c.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#78808e');
  grad.addColorStop(0.10, '#d6dfe9');
  grad.addColorStop(0.24, '#aeb7c4');
  grad.addColorStop(0.50, '#c2cbd8');
  grad.addColorStop(0.76, '#a4adb9');
  grad.addColorStop(0.90, '#d0d9e4');
  grad.addColorStop(1.0, '#6e7684');
  c.fillStyle = grad;
  c.fillRect(0, 0, w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const b = bumpCanvas.getContext('2d')!;
  b.fillStyle = '#8a8a8a';
  b.fillRect(0, 0, w, h);

  b.fillStyle = '#e0e0e0';
  b.fillRect(0, 0, w, 24);
  b.fillRect(0, h - 24, w, 24);

  const drawGrooves = (ctx: CanvasRenderingContext2D, stroke: string, lw: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';

    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(w, 26);
    ctx.moveTo(0, h - 26);
    ctx.lineTo(w, h - 26);
    ctx.stroke();

    const seg = 256;
    for (let x = -seg; x < w + seg; x += seg) {
      ctx.beginPath();
      ctx.moveTo(x, 66);
      ctx.lineTo(x + 92, 66);
      ctx.lineTo(x + 128, 38);
      ctx.lineTo(x + 216, 38);
      ctx.lineTo(x + 256, 66);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, 102);
      ctx.lineTo(x + 76, 102);
      ctx.lineTo(x + 116, 68);
      ctx.lineTo(x + 204, 68);
      ctx.lineTo(x + 240, 102);
      ctx.lineTo(x + 256, 102);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, h * 0.5);
      ctx.lineTo(x + 108, h * 0.5);
      ctx.lineTo(x + 132, h * 0.5 - 14);
      ctx.lineTo(x + 196, h * 0.5 - 14);
      ctx.lineTo(x + 220, h * 0.5);
      ctx.lineTo(x + 256, h * 0.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, h - 102);
      ctx.lineTo(x + 76, h - 102);
      ctx.lineTo(x + 116, h - 68);
      ctx.lineTo(x + 204, h - 68);
      ctx.lineTo(x + 240, h - 102);
      ctx.lineTo(x + 256, h - 102);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x, h - 66);
      ctx.lineTo(x + 92, h - 66);
      ctx.lineTo(x + 128, h - 38);
      ctx.lineTo(x + 216, h - 38);
      ctx.lineTo(x + 256, h - 66);
      ctx.stroke();
    }
  };

  drawGrooves(c, 'rgba(244, 248, 255, 0.52)', 7);
  drawGrooves(c, 'rgba(34, 40, 50, 0.85)', 3.5);
  drawGrooves(b, '#cccccc', 9);
  drawGrooves(b, '#141414', 4.5);

  const colorTex = new THREE.CanvasTexture(colCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.ClampToEdgeWrapping;
  colorTex.repeat.set(5.2, 1);

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTex.repeat.set(5.2, 1);

  return { colorTex, bumpTex };
}

/**
 * High-contrast intricate PCB/mecha circuit textures for electroplated copper-orange,
 * royal cobalt-blue inlays, and satin-black mechanical cradles.
 * Note: Paired with material.color = 0xffffff so exact sRGB colors never double-multiply!
 */
function createDetailedCircuitTextures(tint: 'orange' | 'blue' | 'black'): {
  colorTex: THREE.CanvasTexture;
  bumpTex: THREE.CanvasTexture;
} {
  const s = 512;
  const colCv = document.createElement('canvas');
  colCv.width = s;
  colCv.height = s;
  const c = colCv.getContext('2d')!;

  const bumpCv = document.createElement('canvas');
  bumpCv.width = s;
  bumpCv.height = s;
  const b = bumpCv.getContext('2d')!;

  const pal =
    tint === 'orange'
      ? { base: '#e45c18', hi: '#ff8a3c', lo: '#782204', trace: '#ffad62' }
      : tint === 'blue'
        ? { base: '#1854e4', hi: '#4684ff', lo: '#081d6c', trace: '#7cb2ff' }
        : { base: '#1c2028', hi: '#343c4a', lo: '#090b10', trace: '#4a5468' };

  c.fillStyle = pal.base;
  c.fillRect(0, 0, s, s);
  b.fillStyle = '#787878';
  b.fillRect(0, 0, s, s);

  // Dense fine PCB circuit traces (high-contrast dark channels + bright metallic edge catchlights)
  for (let i = 10; i < s; i += 20) {
    c.strokeStyle = pal.lo;
    c.lineWidth = 4.5;
    b.strokeStyle = '#181818';
    b.lineWidth = 5;
    for (const ctx of [c, b]) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(s * 0.30, i);
      ctx.lineTo(s * 0.40, i + 12);
      ctx.lineTo(s * 0.70, i + 12);
      ctx.lineTo(s * 0.78, i + 3);
      ctx.lineTo(s, i + 3);
      ctx.stroke();
    }

    c.strokeStyle = pal.trace;
    c.lineWidth = 2.2;
    b.strokeStyle = '#ececec';
    b.lineWidth = 2.5;
    for (const ctx of [c, b]) {
      ctx.beginPath();
      ctx.moveTo(0, i - 3);
      ctx.lineTo(s * 0.30, i - 3);
      ctx.lineTo(s * 0.40, i + 9);
      ctx.lineTo(s * 0.70, i + 9);
      ctx.stroke();
    }
  }

  // Orthogonal cross channels
  for (let x = 24; x < s; x += 56) {
    c.strokeStyle = pal.lo;
    c.lineWidth = 3.5;
    b.strokeStyle = '#202020';
    b.lineWidth = 4;
    for (const ctx of [c, b]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, s);
      ctx.stroke();
    }
  }

  // Raised molded microchip blocks & dark recessed slots
  for (let y = 20; y < s; y += 72) {
    for (let x = 16; x < s; x += 84) {
      c.fillStyle = pal.hi;
      c.fillRect(x, y, 40, 22);
      c.strokeStyle = pal.lo;
      c.lineWidth = 3.5;
      c.strokeRect(x, y, 40, 22);

      b.fillStyle = '#f0f0f0';
      b.fillRect(x, y, 40, 22);
      b.strokeStyle = '#121212';
      b.lineWidth = 3.5;
      b.strokeRect(x, y, 40, 22);

      c.fillStyle = pal.lo;
      c.fillRect(x + 8, y + 7, 24, 8);
      b.fillStyle = '#262626';
      b.fillRect(x + 8, y + 7, 24, 8);
    }
  }

  const colorTex = new THREE.CanvasTexture(colCv);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;
  // ExtrudeGeometry uses world-unit UVs (~0.8-1.5 units wide), so repeat=2.4 packs crisp micro-circuits!
  colorTex.repeat.set(tint === 'black' ? 1.8 : 2.5, tint === 'black' ? 1.8 : 2.5);

  const bumpTex = new THREE.CanvasTexture(bumpCv);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(tint === 'black' ? 1.8 : 2.5, tint === 'black' ? 1.8 : 2.5);

  return { colorTex, bumpTex };
}

/**
 * Translucent snow-white concave circular bay dish texture with subtle molded white-on-white
 * octagonal mechanical pattern matching the official unloaded DX NOX Driver photo!
 */
function createEmptyBayTextures(): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const s = 512;
  const colCv = document.createElement('canvas');
  colCv.width = s;
  colCv.height = s;
  const c = colCv.getContext('2d')!;

  const bumpCv = document.createElement('canvas');
  bumpCv.width = s;
  bumpCv.height = s;
  const b = bumpCv.getContext('2d')!;

  const cx = s / 2;
  const cy = s / 2;

  const bg = c.createRadialGradient(cx - 18, cy - 22, 16, cx, cy, s * 0.5);
  bg.addColorStop(0.0, '#f5f8fc');
  bg.addColorStop(0.55, '#eaf0f7');
  bg.addColorStop(0.84, '#d9e2ef');
  bg.addColorStop(1.0, '#c0cce0');
  c.fillStyle = bg;
  c.fillRect(0, 0, s, s);

  b.fillStyle = '#808080';
  b.fillRect(0, 0, s, s);

  const drawRelief = (ctx: CanvasRenderingContext2D, stroke: string, fill: string, lw: number) => {
    ctx.strokeStyle = stroke;
    ctx.fillStyle = fill;
    ctx.lineWidth = lw;

    ctx.beginPath();
    ctx.arc(cx, cy, 212, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const x = cx + Math.cos(a) * 150;
      const y = cy + Math.sin(a) * 150;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58);
      ctx.lineTo(cx + Math.cos(a) * 204, cy + Math.sin(a) * 204);
      ctx.stroke();

      ctx.save();
      ctx.translate(cx + Math.cos(a) * 124, cy + Math.sin(a) * 124);
      ctx.rotate(a);
      ctx.fillRect(-14, -18, 28, 36);
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.stroke();
  };

  drawRelief(c, 'rgba(146, 162, 186, 0.36)', 'rgba(176, 192, 214, 0.24)', 5);
  drawRelief(b, '#4c4c4c', '#b8b8b8', 6);

  const colorTex = new THREE.CanvasTexture(colCv);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  const bumpTex = new THREE.CanvasTexture(bumpCv);
  return { colorTex, bumpTex };
}

/**
 * 1:1 DX Shadow / Gun / Wolf Capsem front shell albedo + bump textures matching the
 * top-left close-up reference photo.
 */
function createClosedNoxCapsemShellTextures(
  shellHex: string,
  accentHex: string
): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const s = 512;
  const colCv = document.createElement('canvas');
  colCv.width = s;
  colCv.height = s;
  const c = colCv.getContext('2d')!;

  const bumpCv = document.createElement('canvas');
  bumpCv.width = s;
  bumpCv.height = s;
  const b = bumpCv.getContext('2d')!;

  const cx = s / 2;
  const cy = s / 2;

  const baseCol = new THREE.Color(shellHex);
  const hiCol = new THREE.Color(accentHex);
  const darkCol = baseCol.clone().multiplyScalar(0.32);

  const rad = c.createRadialGradient(cx - 54, cy - 64, 24, cx, cy, 256);
  rad.addColorStop(0.0, `#${hiCol.getHexString()}`);
  rad.addColorStop(0.42, `#${baseCol.getHexString()}`);
  rad.addColorStop(0.84, `#${baseCol.clone().multiplyScalar(0.68).getHexString()}`);
  rad.addColorStop(1.0, `#${darkCol.getHexString()}`);
  c.fillStyle = rad;
  c.fillRect(0, 0, s, s);

  b.fillStyle = '#808080';
  b.fillRect(0, 0, s, s);

  const drawDetails = (ctx: CanvasRenderingContext2D, dark: string, light: string) => {
    ctx.strokeStyle = light;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 232, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = dark;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 206, 0, Math.PI * 2);
    ctx.stroke();

    // Sweeping asymmetric curved armor wing arcs
    ctx.strokeStyle = dark;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx + 34, cy + 56, 220, Math.PI * 1.06, Math.PI * 1.54);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 34, cy - 56, 220, Math.PI * 0.06, Math.PI * 0.54);
    ctx.stroke();

    ctx.strokeStyle = light;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx + 34, cy + 56, 212, Math.PI * 1.06, Math.PI * 1.54);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 34, cy - 56, 212, Math.PI * 0.06, Math.PI * 0.54);
    ctx.stroke();

    for (let r = 136; r <= 186; r += 12) {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, -Math.PI * 0.34, Math.PI * 0.08);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI * 0.66, Math.PI * 1.08);
      ctx.stroke();
    }

    for (let i = 0; i < 4; i++) {
      const a = -Math.PI * 0.24 + i * 0.08;
      ctx.strokeStyle = dark;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 168, cy + Math.sin(a) * 168);
      ctx.lineTo(cx + Math.cos(a) * 200, cy + Math.sin(a) * 200);
      ctx.stroke();

      const a2 = a + Math.PI;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a2) * 168, cy + Math.sin(a2) * 168);
      ctx.lineTo(cx + Math.cos(a2) * 200, cy + Math.sin(a2) * 200);
      ctx.stroke();
    }

    ctx.strokeStyle = light;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx - 58, 22);
    ctx.lineTo(cx, 94);
    ctx.lineTo(cx + 58, 22);
    ctx.stroke();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 74, 28);
    ctx.lineTo(cx, 112);
    ctx.lineTo(cx + 74, 28);
    ctx.stroke();

    ctx.strokeStyle = dark;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx - 165, s - 104);
    ctx.lineTo(cx + 165, s - 104);
    ctx.stroke();
  };

  drawDetails(c, 'rgba(18, 6, 36, 0.68)', 'rgba(232, 208, 255, 0.50)');
  drawDetails(b, '#181818', '#efefef');

  const colorTex = new THREE.CanvasTexture(colCv);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  const bumpTex = new THREE.CanvasTexture(bumpCv);
  return { colorTex, bumpTex };
}

/**
 * Engraved matte gunmetal-black hexagonal inner plate texture for the center of the closed
 * NOX Capsem with high-contrast symmetrical silver-grey circuit lines around the Y-keyhole.
 */
function createHexCorePlateTextures(): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const s = 512;
  const colCv = document.createElement('canvas');
  colCv.width = s;
  colCv.height = s;
  const c = colCv.getContext('2d')!;

  const bumpCv = document.createElement('canvas');
  bumpCv.width = s;
  bumpCv.height = s;
  const b = bumpCv.getContext('2d')!;

  const cx = s / 2;
  const cy = s / 2;

  const grad = c.createRadialGradient(cx - 30, cy - 40, 16, cx, cy, 240);
  grad.addColorStop(0.0, '#3a404d');
  grad.addColorStop(0.65, '#222630');
  grad.addColorStop(1.0, '#12151c');
  c.fillStyle = grad;
  c.fillRect(0, 0, s, s);

  b.fillStyle = '#808080';
  b.fillRect(0, 0, s, s);

  const drawEngraving = (ctx: CanvasRenderingContext2D, stroke: string, lw: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';

    for (const sign of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const dy = i * 26;
        ctx.beginPath();
        ctx.moveTo(cx + sign * 48, cy + 16 + dy);
        ctx.lineTo(cx + sign * (94 + i * 16), cy - 16 + dy);
        ctx.lineTo(cx + sign * (132 + i * 18), cy - 44 + dy);
        ctx.lineTo(cx + sign * (178 + i * 8), cy - 44 + dy);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx + sign * 46, cy + 68);
      ctx.lineTo(cx + sign * 74, cy + 104);
      ctx.lineTo(cx + sign * 74, cy + 188);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx + sign * 84, cy + 88);
      ctx.lineTo(cx + sign * 116, cy + 124);
      ctx.lineTo(cx + sign * 116, cy + 172);
      ctx.stroke();
    }

    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      const x = cx + Math.cos(a) * 212;
      const y = cy + Math.sin(a) * 212;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  };

  drawEngraving(c, 'rgba(182, 196, 218, 0.58)', 6);
  drawEngraving(c, 'rgba(8, 10, 14, 0.88)', 2.5);
  drawEngraving(b, '#dedede', 7);
  drawEngraving(b, '#141414', 2.5);

  const colorTex = new THREE.CanvasTexture(colCv);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  const bumpTex = new THREE.CanvasTexture(bumpCv);
  return { colorTex, bumpTex };
}

/**
 * Unfolded backlit twin-disc artwork texture matching official DX NOX Driver LED projection.
 */
function createUnfoldedNoxDiscTexture(
  side: 'left' | 'right',
  variant: 'shadow' | 'gun' | 'wolf'
): THREE.CanvasTexture {
  const s = 512;
  const cv = document.createElement('canvas');
  cv.width = s;
  cv.height = s;
  const ctx = cv.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  const palettes = {
    shadow: { bg0: '#ffcf48', bg1: '#d97814', dark: '#361608', line: '#ffe98a' },
    gun: { bg0: '#ff78c4', bg1: '#cc1668', dark: '#2b081a', line: '#ffc2e6' },
    wolf: { bg0: '#fff068', bg1: '#d89a0c', dark: '#2e1d04', line: '#fff9b8' },
  };
  const pal = palettes[variant];

  const grad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 250);
  grad.addColorStop(0.0, pal.line);
  grad.addColorStop(0.42, pal.bg0);
  grad.addColorStop(0.85, pal.bg1);
  grad.addColorStop(1.0, pal.dark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  for (let y = 0; y < s; y += 8) {
    ctx.fillRect(0, y, s, 3);
  }

  ctx.strokeStyle = pal.dark;
  ctx.fillStyle = pal.dark;

  if (side === 'left') {
    ctx.lineWidth = 18;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(40, cy + i * 54 - 30);
      ctx.lineTo(s - 30, cy + i * 38 - 65);
      ctx.stroke();
    }
    ctx.fillStyle = pal.line;
    ctx.beginPath();
    ctx.arc(cx - 20, cy + 16, 108, 0.25, Math.PI * 1.45);
    ctx.fill();
    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.arc(cx + 12, cy + 8, 86, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.bg0;
    ctx.beginPath();
    ctx.arc(cx - 18, cy + 18, 72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#120f18';
    ctx.fillRect(36, cy - 26, 74, 52);
  } else {
    ctx.lineWidth = 12;
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 65, cy + Math.sin(a) * 65);
      ctx.lineTo(cx + Math.cos(a) * 246, cy + Math.sin(a) * 246);
      ctx.stroke();
    }
    ctx.fillStyle = pal.line;
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 10;
    ctx.beginPath();
    if (variant === 'gun') {
      ctx.arc(cx, cy, 118, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 140, cy);
      ctx.lineTo(cx + 140, cy);
      ctx.moveTo(cx, cy - 140);
      ctx.lineTo(cx, cy + 140);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 75, cy - 30);
      ctx.lineTo(cx + 95, cy - 30);
      ctx.lineTo(cx + 110, cy + 10);
      ctx.lineTo(cx - 20, cy + 16);
      ctx.lineTo(cx - 48, cy + 80);
      ctx.lineTo(cx - 88, cy + 68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (variant === 'wolf') {
      for (const offset of [-58, 0, 58]) {
        ctx.beginPath();
        ctx.moveTo(cx - 125 + offset * 0.4, cy - 115 + offset);
        ctx.quadraticCurveTo(
          cx + offset * 0.2,
          cy - 12 + offset * 0.5,
          cx + 130 + offset * 0.3,
          cy + 98 + offset * 0.4
        );
        ctx.quadraticCurveTo(
          cx - 10 + offset * 0.2,
          cy + 18 + offset * 0.5,
          cx - 125 + offset * 0.4,
          cy - 115 + offset
        );
        ctx.fill();
        ctx.stroke();
      }
    } else {
      ctx.moveTo(cx - 18, cy - 142);
      ctx.lineTo(cx + 38, cy - 88);
      ctx.lineTo(cx + 128, cy - 128);
      ctx.lineTo(cx + 76, cy - 22);
      ctx.lineTo(cx + 142, cy + 48);
      ctx.lineTo(cx + 32, cy + 44);
      ctx.lineTo(cx - 88, cy + 136);
      ctx.lineTo(cx - 126, cy + 88);
      ctx.lineTo(cx - 32, cy + 10);
      ctx.lineTo(cx - 98, cy - 64);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#120f18';
    ctx.fillRect(s - 110, cy - 26, 74, 52);
  }

  ctx.strokeStyle = pal.dark;
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(cx, cy, 244, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 1:1 DX Midnight Shadow holographic prism-glitter iris vortex texture
 * Modeled directly from official close-up photo:
 * - Sparkling metallic sky-blue foil base with fine prism glitter
 * - 7 razor-sharp swirling curved metallic white-silver aperture shutter blades
 * - Central curved 3-pointed dark obsidian vortex triangle packed with multicolored rainbow/copper/cyan glitter
 */
function createMidnightVortexTexture(): THREE.CanvasTexture {
  const s = 512;
  const cv = document.createElement('canvas');
  cv.width = s;
  cv.height = s;
  const ctx = cv.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  // Deterministic pseudo-random helper for dense Bandai holographic prism micro-glitter
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Sparkling sky-blue / ice-cyan metallic foil backdrop
  const bg = ctx.createRadialGradient(cx, cy, 45, cx, cy, 250);
  bg.addColorStop(0.0, '#2a68b8');
  bg.addColorStop(0.42, '#54b4f5');
  bg.addColorStop(0.75, '#8ee0ff');
  bg.addColorStop(1.0, '#c8f0ff');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Fine holographic cyan/white/violet prism speckles across the blue foil
  const foilGlitter = ['#ffffff', '#a8f0ff', '#58c8ff', '#d4a8ff', '#ffe694', '#76ffe4'];
  for (let i = 0; i < 620; i++) {
    const a = rand() * Math.PI * 2;
    const r = 68 + Math.sqrt(rand()) * 176;
    const sz = 1.6 + rand() * 3.0;
    ctx.fillStyle = foilGlitter[Math.floor(rand() * foilGlitter.length)];
    ctx.globalAlpha = 0.45 + rand() * 0.5;
    ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, sz, sz);
  }
  ctx.globalAlpha = 1.0;

  // 7 razor-sharp swirling curved white-silver metallic aperture blades (exact Beyblade/iris spiral!)
  for (let i = 0; i < 7; i++) {
    const a0 = (i * Math.PI * 2) / 7;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a0);

    // Outer recessed dark shutter shadow edge
    ctx.beginPath();
    ctx.moveTo(64, -14);
    ctx.quadraticCurveTo(156, -72, 236, -24);
    ctx.lineTo(222, 18);
    ctx.quadraticCurveTo(148, -28, 74, 16);
    ctx.closePath();
    ctx.fillStyle = '#0e182c';
    ctx.fill();

    // Gleaming brushed silver-white curved shutter blade
    const bladeGrad = ctx.createLinearGradient(64, -40, 230, 10);
    bladeGrad.addColorStop(0.0, '#d8e4f0');
    bladeGrad.addColorStop(0.45, '#f6faff');
    bladeGrad.addColorStop(0.85, '#b6c8dc');
    bladeGrad.addColorStop(1.0, '#8ea6c0');
    ctx.beginPath();
    ctx.moveTo(68, -10);
    ctx.quadraticCurveTo(154, -64, 232, -20);
    ctx.lineTo(216, 12);
    ctx.quadraticCurveTo(146, -32, 76, 10);
    ctx.closePath();
    ctx.fillStyle = bladeGrad;
    ctx.fill();
    ctx.strokeStyle = '#182438';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Inner bright metallic specular streak on each aperture blade
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(86, -8);
    ctx.quadraticCurveTo(154, -48, 214, -14);
    ctx.stroke();
    ctx.restore();
  }

  // Central curved 3-pointed dark obsidian vortex triangle (Reuleaux tri-swirl core!)
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const aTip = (i * Math.PI * 2) / 3 - Math.PI / 2;
    const aNext = ((i + 1) * Math.PI * 2) / 3 - Math.PI / 2;
    const aMid = (aTip + aNext) / 2;
    const tipR = 114;
    const ctrlR = 54;
    const tx = cx + Math.cos(aTip) * tipR;
    const ty = cy + Math.sin(aTip) * tipR;
    const nx = cx + Math.cos(aNext) * tipR;
    const ny = cy + Math.sin(aNext) * tipR;
    const mx = cx + Math.cos(aMid + 0.16) * ctrlR;
    const my = cy + Math.sin(aMid + 0.16) * ctrlR;
    if (i === 0) ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(mx, my, nx, ny);
  }
  ctx.closePath();

  const coreGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 114);
  coreGrad.addColorStop(0.0, '#141118');
  coreGrad.addColorStop(0.65, '#1e1824');
  coreGrad.addColorStop(1.0, '#0a090e');
  ctx.fillStyle = coreGrad;
  ctx.fill();
  ctx.strokeStyle = '#38465a';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Clip to the 3-pointed obsidian core and fill with dense Bandai rainbow/copper/cyan prism glitter!
  ctx.clip();
  const coreGlitter = [
    '#ff6a28',
    '#ffaa30',
    '#ffe858',
    '#42e8ff',
    '#8cf8ff',
    '#ff4898',
    '#c870ff',
    '#ffffff',
  ];
  for (let i = 0; i < 950; i++) {
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * 114;
    const sz = 1.8 + rand() * 3.2;
    ctx.fillStyle = coreGlitter[Math.floor(rand() * coreGlitter.length)];
    ctx.globalAlpha = 0.55 + rand() * 0.45;
    ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, sz, sz);
  }
  ctx.globalAlpha = 1.0;
  ctx.restore();

  // Crisp outer recessed rim ring framing the lens
  ctx.strokeStyle = '#182230';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, 245, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class NoxDriverModel {
  public readonly group = new THREE.Group();
  public readonly rotorHitMesh: THREE.Mesh;
  public readonly releaseHitMesh: THREE.Mesh;

  private readonly strapGroup = new THREE.Group();
  private readonly baseGroup = new THREE.Group();
  private readonly rotorMount = new THREE.Group();
  private readonly rotorGroup = new THREE.Group();

  // Standard NOX hinged Capsem (Shadow / Gun / Wolf)
  private readonly standardCapsemGroup = new THREE.Group();
  private readonly fixedRightHalf = new THREE.Group();
  private readonly hingedLeftHalf = new THREE.Group();
  private readonly closedShellMat: THREE.MeshPhysicalMaterial;
  private readonly shellRimMat: THREE.MeshPhysicalMaterial;
  private readonly leftDiscMat: THREE.MeshStandardMaterial;
  private readonly rightDiscMat: THREE.MeshStandardMaterial;

  // Midnight Shadow twin counter-rotating gyro Capsem
  private readonly midnightGroup = new THREE.Group();
  private readonly midnightLeftSpinner = new THREE.Group();
  private readonly midnightRightSpinner = new THREE.Group();
  private readonly midnightVortexMat: THREE.MeshStandardMaterial;

  // LED & Emissive references
  private readonly orangeInlayMat: THREE.MeshPhysicalMaterial;
  private readonly blueInlayMat: THREE.MeshPhysicalMaterial;
  private readonly cyanCrystalMat: THREE.MeshPhysicalMaterial;
  private readonly emptyBayMat: THREE.MeshPhysicalMaterial;
  private readonly coreGlowLight: THREE.PointLight;

  // Texture caches
  private readonly closedTexCache = new Map<
    string,
    { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture }
  >();
  private readonly leftDiscCache = new Map<string, THREE.CanvasTexture>();
  private readonly rightDiscCache = new Map<string, THREE.CanvasTexture>();

  // Animation state
  private activeId: 'shadow' | 'gun' | 'wolf' | 'midnight_shadow' = 'shadow';
  private capsemLoaded = false;
  private isUnfolded = false;
  private unfoldProgress = 0;
  private rotorAngle = 0;
  private rotorTargetAngle = 0;
  private rotorVelocity = 0;
  private insertAnim = 1;
  private turbineSpinVel = 0;
  private elapsed = 0;
  private themeColor = new THREE.Color('#9c42ff');

  constructor() {
    this.group.name = 'NoxDriverRoot';
    this.group.visible = false;

    const { colorTex: strapColor, bumpTex: strapBump } = createNoxStrapTextures();
    const orangeTex = createDetailedCircuitTextures('orange');
    const blueTex = createDetailedCircuitTextures('blue');
    const blackTex = createDetailedCircuitTextures('black');
    const bayTex = createEmptyBayTextures();

    // --- Calibrated 1:1 Studio Pearl-White & Electroplated PBR Materials ---
    const pearlWhiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6ecf4,
      roughness: 0.27,
      metalness: 0.05,
      clearcoat: 0.74,
      clearcoatRoughness: 0.16,
    });
    applyNoxStudioShader(pearlWhiteMat, {
      rimColorHex: 0xd8ecff,
      rimStrength: 0.16,
      cavityDarken: 0.30,
      key: 'pearl_white_1to1',
    });

    // Recessed cool silver-grey inner bevel & panel-line shadow ABS
    const pearlShadowMat = new THREE.MeshPhysicalMaterial({
      color: 0x9aa6b8,
      roughness: 0.42,
      metalness: 0.10,
      clearcoat: 0.30,
      clearcoatRoughness: 0.28,
    });
    applyNoxStudioShader(pearlShadowMat, {
      rimColorHex: 0xb0c8e8,
      rimStrength: 0.10,
      cavityDarken: 0.32,
      key: 'pearl_shadow_1to1',
    });

    // Color = 0xffffff when using colored CanvasTexture so sRGB palette stays 100% accurate!
    const satinBlackMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: blackTex.colorTex,
      bumpMap: blackTex.bumpTex,
      bumpScale: 0.040,
      roughness: 0.36,
      metalness: 0.38,
      clearcoat: 0.38,
      clearcoatRoughness: 0.24,
    });
    applyNoxStudioShader(satinBlackMat, {
      rimColorHex: 0x8fb4e8,
      rimStrength: 0.20,
      cavityDarken: 0.26,
      key: 'satin_black_1to1',
    });

    const smoothBlackMat = new THREE.MeshPhysicalMaterial({
      color: 0x161920,
      roughness: 0.26,
      metalness: 0.34,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
    });

    const steelPinMat = new THREE.MeshPhysicalMaterial({
      color: 0xd0d8e4,
      roughness: 0.20,
      metalness: 0.92,
      clearcoat: 0.4,
    });

    // Authentic Bandai Metallic Burnt-Tangerine / Copper-Orange (color = 0xffffff -> zero dark-red crush!)
    this.orangeInlayMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: orangeTex.colorTex,
      bumpMap: orangeTex.bumpTex,
      bumpScale: 0.052,
      emissive: 0xeb5a14,
      emissiveIntensity: 0.12,
      roughness: 0.24,
      metalness: 0.62,
      clearcoat: 0.80,
      clearcoatRoughness: 0.14,
    });

    // Authentic Bandai Metallic Royal Cobalt-Blue (color = 0xffffff -> crisp luminous cobalt!)
    this.blueInlayMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: blueTex.colorTex,
      bumpMap: blueTex.bumpTex,
      bumpScale: 0.052,
      emissive: 0x1856f4,
      emissiveIntensity: 0.12,
      roughness: 0.24,
      metalness: 0.62,
      clearcoat: 0.80,
      clearcoatRoughness: 0.14,
    });

    // Iconic translucent glacier-cyan crystal prism at lower-left tip of the blue spine
    this.cyanCrystalMat = new THREE.MeshPhysicalMaterial({
      color: 0x42e8ff,
      emissive: 0x18caf8,
      emissiveIntensity: 0.34,
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.86,
    });

    // Bright lustrous metallic pewter-silver strap (color = 0xffffff -> crisp photo silver!)
    const strapMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: strapColor,
      bumpMap: strapBump,
      bumpScale: 0.045,
      roughness: 0.30,
      metalness: 0.64,
      clearcoat: 0.34,
      clearcoatRoughness: 0.20,
    });

    this.emptyBayMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: bayTex.colorTex,
      bumpMap: bayTex.bumpTex,
      bumpScale: 0.020,
      emissive: 0x4ca6f0,
      emissiveIntensity: 0.02,
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
    });

    // --- 1. Continuous Metallic-Pewter Belt Straps (stationary) ---
    this.buildBeltStraps(strapMat, smoothBlackMat);
    this.group.add(this.strapGroup);

    // --- 2. Stationary Black Mechanical Cradles & Outer Pearl-White Crescent Sabers ---
    this.buildStationaryBase(satinBlackMat, smoothBlackMat, pearlWhiteMat);
    this.group.add(this.baseGroup);

    // --- 3. 360-Degree Rotating Hero Body (rests at exact +9.38° relative to strap!) ---
    this.rotorMount.rotation.z = THREE.MathUtils.degToRad(NOX_DRIVER_SPECS.rotorRestDeg);
    this.buildRotatingBody(pearlWhiteMat, pearlShadowMat, smoothBlackMat, steelPinMat);
    this.rotorMount.add(this.rotorGroup);
    this.group.add(this.rotorMount);

    // --- 4. 1:1 Sculpted Standard Hinged NOX Capsem (Shadow / Gun / Wolf) ---
    const initCapTex = this.getClosedTex('shadow', '#5222a0', '#9e58ff');
    this.shellRimMat = new THREE.MeshPhysicalMaterial({
      color: 0x4e1e9c,
      roughness: 0.20,
      metalness: 0.28,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
    });
    this.closedShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: initCapTex.colorTex,
      bumpMap: initCapTex.bumpTex,
      bumpScale: 0.038,
      roughness: 0.20,
      metalness: 0.26,
      clearcoat: 0.94,
      clearcoatRoughness: 0.08,
    });
    this.leftDiscMat = new THREE.MeshStandardMaterial({
      map: this.getUnfoldedTex('left', 'shadow'),
      emissive: 0xffa824,
      emissiveMap: this.getUnfoldedTex('left', 'shadow'),
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.12,
    });
    this.rightDiscMat = new THREE.MeshStandardMaterial({
      map: this.getUnfoldedTex('right', 'shadow'),
      emissive: 0xffa824,
      emissiveMap: this.getUnfoldedTex('right', 'shadow'),
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.12,
    });
    this.buildStandardHingedCapsem(smoothBlackMat);
    this.rotorGroup.add(this.standardCapsemGroup);

    // --- 5. Midnight Shadow Twin Counter-Rotating Turbine Capsem ---
    const vortexTex = createMidnightVortexTexture();
    this.midnightVortexMat = new THREE.MeshStandardMaterial({
      map: vortexTex,
      emissive: 0x2688d8,
      emissiveMap: vortexTex,
      emissiveIntensity: 0.28,
      roughness: 0.24,
      metalness: 0.18,
    });
    this.buildMidnightShadowCapsem();
    this.rotorGroup.add(this.midnightGroup);

    // --- 6. Dynamic Core Point Light (soft distance avoids pinpoint specular dot on dome) ---
    this.coreGlowLight = new THREE.PointLight(0x9c42ff, 0.45, 8.5, 1.8);
    this.coreGlowLight.position.set(0, 0.3, 2.65);
    this.group.add(this.coreGlowLight);

    // --- 7. Interactive Hit Meshes (pure rotation body + release; NO push-button switch!) ---
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    this.rotorHitMesh = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.6, 1.35), hitMat);
    this.rotorHitMesh.position.set(0, 0, 0.45);
    this.rotorHitMesh.userData.interactive = 'capsem';
    this.group.add(this.rotorHitMesh);

    this.releaseHitMesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.85), hitMat);
    this.releaseHitMesh.position.set(-2.7, -1.0, 0.05);
    this.releaseHitMesh.userData.interactive = 'release';
    this.group.add(this.releaseHitMesh);
  }

  private buildBeltStraps(strapMat: THREE.Material, claspMat: THREE.Material): void {
    // Sweeps gracefully outward across x = ±7.2 before curving smoothly behind the waist/chest!
    const strapPoints = [
      new THREE.Vector3(-U(3.2), 0.0, -0.34),
      new THREE.Vector3(-U(6.0), 0.0, -0.44),
      new THREE.Vector3(-U(7.8), 0.03, -1.16),
      new THREE.Vector3(-U(8.3), 0.06, -2.75),
      new THREE.Vector3(-U(7.1), 0.10, -4.65),
      new THREE.Vector3(-U(4.2), 0.14, -6.05),
      new THREE.Vector3(0.0, 0.16, -6.45),
      new THREE.Vector3(U(4.2), 0.14, -6.05),
      new THREE.Vector3(U(7.1), 0.10, -4.65),
      new THREE.Vector3(U(8.3), 0.06, -2.75),
      new THREE.Vector3(U(7.8), 0.03, -1.16),
      new THREE.Vector3(U(6.0), 0.0, -0.44),
      new THREE.Vector3(U(3.2), 0.0, -0.34),
    ];
    const curve = new THREE.CatmullRomCurve3(strapPoints, false, 'centripetal', 0.42);
    const ribbonGeo = createNoxStrapRibbonGeometry(curve, 136, U(0.90), 0.17);
    const strapMesh = new THREE.Mesh(ribbonGeo, strapMat);
    strapMesh.castShadow = true;
    strapMesh.receiveShadow = true;
    this.strapGroup.add(strapMesh);

    const hwUp = new THREE.Vector3(0, 1, 0);
    const hwNormal = new THREE.Vector3();
    const hwBinormal = new THREE.Vector3();
    const hwBasis = new THREE.Matrix4();
    const attachClasp = (t: number, width: number, height: number, depth: number) => {
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      hwNormal.crossVectors(hwUp, tan).normalize();
      hwBinormal.crossVectors(tan, hwNormal).normalize();
      hwBasis.makeBasis(tan, hwBinormal, hwNormal);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), claspMat);
      mesh.position.copy(pt);
      mesh.quaternion.setFromRotationMatrix(hwBasis);
      this.strapGroup.add(mesh);
    };
    attachClasp(0.37, 0.56, U(1.88), 0.28);
    attachClasp(0.63, 0.84, U(1.92), 0.30);
  }

  private buildStationaryBase(
    satinBlackMat: THREE.Material,
    smoothBlackMat: THREE.Material,
    pearlWhiteMat: THREE.Material
  ): void {
    const backDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(U(2.45), U(2.60), 0.36, 48),
      smoothBlackMat
    );
    backDisc.rotation.x = Math.PI / 2;
    backDisc.position.set(0, 0, -0.28);
    this.baseGroup.add(backDisc);

    // 180° point-symmetric outer stationary black cradles + razor-sleek pearl-white crescent sabers
    for (const sign of [-1, 1] as const) {
      const side = new THREE.Group();
      if (sign === -1) side.rotation.z = Math.PI;

      // 1. Satin-black mechanical wing cradle
      const blackShape = new THREE.Shape();
      blackShape.moveTo(U(2.65), U(-1.25));
      blackShape.lineTo(U(3.45), U(-1.05));
      blackShape.lineTo(U(4.18), U(0.32));
      blackShape.lineTo(U(4.62), U(1.48));
      blackShape.lineTo(U(4.28), U(1.84));
      blackShape.lineTo(U(3.62), U(1.66));
      blackShape.lineTo(U(2.90), U(1.74));
      blackShape.lineTo(U(2.30), U(0.90));
      blackShape.closePath();

      const blackMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(blackShape, {
          depth: 0.34,
          bevelEnabled: true,
          bevelThickness: 0.045,
          bevelSize: 0.035,
          bevelSegments: 3,
        }),
        satinBlackMat
      );
      blackMesh.position.z = -0.44;
      blackMesh.castShadow = true;
      blackMesh.receiveShadow = true;
      side.add(blackMesh);

      const peakRim = new THREE.Shape();
      peakRim.moveTo(U(3.52), U(1.58));
      peakRim.lineTo(U(4.26), U(1.78));
      peakRim.lineTo(U(4.55), U(1.45));
      peakRim.lineTo(U(4.36), U(1.30));
      peakRim.lineTo(U(4.18), U(1.56));
      peakRim.lineTo(U(3.55), U(1.42));
      peakRim.closePath();
      const peakRimMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(peakRim, {
          depth: 0.07,
          bevelEnabled: true,
          bevelThickness: 0.015,
          bevelSize: 0.015,
          bevelSegments: 2,
        }),
        smoothBlackMat
      );
      peakRimMesh.position.z = -0.09;
      side.add(peakRimMesh);

      // Molded dark circular pivot screw boss at (+4.02, +1.14)
      const bossOuter = new THREE.Mesh(
        new THREE.CylinderGeometry(U(0.31), U(0.34), 0.10, 28),
        smoothBlackMat
      );
      bossOuter.rotation.x = Math.PI / 2;
      bossOuter.position.set(U(4.02), U(1.14), -0.06);
      side.add(bossOuter);

      const bossRing = new THREE.Mesh(
        new THREE.TorusGeometry(U(0.24), U(0.035), 10, 28),
        satinBlackMat
      );
      bossRing.position.set(U(4.02), U(1.14), -0.01);
      side.add(bossRing);

      const smallBoss = new THREE.Mesh(
        new THREE.CylinderGeometry(U(0.14), U(0.16), 0.08, 20),
        smoothBlackMat
      );
      smallBoss.rotation.x = Math.PI / 2;
      smallBoss.position.set(U(3.72), U(0.36), -0.06);
      side.add(smallBoss);

      // 2. Razor-Sleek Sculpted Pearl-White Outer Crescent Saber hugging closely along the black cradle
      //    Flattened blade profile (not puffy!) tapering to a sharp horn tip at (+5.48, +1.12)
      const saberGeo = createCrestedBladeGeometry(
        // Upper-inner edge hugging tightly against the black cradle flank
        [
          [3.12, -0.82],
          [3.56, -0.34],
          [4.04, 0.16],
          [4.56, 0.62],
          [5.06, 0.92],
          [5.48, 1.12],
        ],
        // Sharp longitudinal ridge crest
        [
          [3.14, -0.96],
          [3.68, -0.48],
          [4.22, 0.02],
          [4.72, 0.48],
          [5.16, 0.84],
          [5.48, 1.12],
        ],
        // Clean sweeping outer trailing edge
        [
          [2.98, -1.20],
          [3.74, -0.70],
          [4.36, -0.18],
          [4.86, 0.30],
          [5.26, 0.72],
          [5.48, 1.12],
        ],
        -0.22, // slim rear depth
        -0.06, // crisp blade edge
        0.025  // sharp front ridge (zero interference with rotor z >= 0.06!)
      );
      const saberMesh = new THREE.Mesh(saberGeo, pearlWhiteMat);
      saberMesh.castShadow = true;
      saberMesh.receiveShadow = true;
      side.add(saberMesh);

      this.baseGroup.add(side);
    }
  }

  private buildRotatingBody(
    pearlWhiteMat: THREE.Material,
    pearlShadowMat: THREE.Material,
    smoothBlackMat: THREE.Material,
    steelPinMat: THREE.Material
  ): void {
    const off = NOX_DRIVER_SPECS.socketOffset;
    const rad = NOX_DRIVER_SPECS.socketRadius;

    // 1. Solid dark structural core chassis backing
    const coreShape = new THREE.Shape();
    coreShape.moveTo(U(-3.25), U(-1.55));
    coreShape.lineTo(U(-2.30), U(-1.90));
    coreShape.lineTo(U(0.0), U(-1.95));
    coreShape.lineTo(U(2.20), U(-1.60));
    coreShape.lineTo(U(3.25), U(1.55));
    coreShape.lineTo(U(2.30), U(1.90));
    coreShape.lineTo(U(0.0), U(1.95));
    coreShape.lineTo(U(-2.20), U(1.60));
    coreShape.closePath();

    const coreChassis = new THREE.Mesh(
      new THREE.ExtrudeGeometry(coreShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
      }),
      smoothBlackMat
    );
    coreChassis.position.z = 0.08;
    coreChassis.castShadow = true;
    this.rotorGroup.add(coreChassis);

    // 2. Electroplated Metallic Copper-Orange (Left/Top-Right) & Cobalt-Blue (Right/Bottom-Left) Inlays
    const buildMetallicCircuitTrack = (side: 'orange' | 'blue') => {
      const mat = side === 'orange' ? this.orangeInlayMat : this.blueInlayMat;
      const g = new THREE.Group();
      if (side === 'blue') g.rotation.z = Math.PI;

      // (a) Crisp thin electroplated bezel ring hugging the circular bay
      const rIn = rad - U(0.01);
      const rOut = rad + U(0.15);
      const bezelShape = new THREE.Shape();
      bezelShape.absarc(-off, 0, rOut, -Math.PI * 0.78, Math.PI * 0.26, true);
      bezelShape.absarc(-off, 0, rIn, Math.PI * 0.26, -Math.PI * 0.78, false);
      bezelShape.closePath();

      const bezelMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(bezelShape, {
          depth: 0.16,
          bevelEnabled: true,
          bevelThickness: 0.024,
          bevelSize: 0.016,
          bevelSegments: 3,
          curveSegments: 44,
        }),
        mat
      );
      bezelMesh.position.z = 0.26;
      g.add(bezelMesh);

      // (b) Upper-right diagonal serrated circuit spine
      const spineShape = new THREE.Shape();
      spineShape.moveTo(U(-0.18), U(1.00));
      spineShape.lineTo(U(0.02), U(0.90));
      spineShape.lineTo(U(0.75), U(1.28));
      spineShape.lineTo(U(1.45), U(1.42));
      spineShape.lineTo(U(2.42), U(1.88));
      if (side === 'orange') {
        spineShape.lineTo(U(2.60), U(2.09));
        spineShape.lineTo(U(2.30), U(2.12));
        spineShape.lineTo(U(1.85), U(2.05));
      } else {
        spineShape.lineTo(U(1.96), U(1.74));
        spineShape.lineTo(U(1.76), U(1.94));
      }
      spineShape.lineTo(U(0.0), U(1.16));
      spineShape.closePath();

      const spineMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(spineShape, {
          depth: 0.18,
          bevelEnabled: true,
          bevelThickness: 0.024,
          bevelSize: 0.016,
          bevelSegments: 3,
        }),
        mat
      );
      spineMesh.position.z = 0.25;
      g.add(spineMesh);

      // Crisp 3D serrated circuit comb teeth + parallel longitudinal micro-ribs along the spine
      const toothCount = side === 'orange' ? 8 : 5;
      for (let i = 0; i < toothCount; i++) {
        const t = i / 8;
        const tx = U(0.35 + t * 2.05);
        const ty = U(1.25 + t * 0.78);
        const tooth = new THREE.Mesh(new THREE.BoxGeometry(U(0.10), U(0.18), 0.065), mat);
        tooth.position.set(tx, ty, 0.44);
        tooth.rotation.z = 0.36;
        g.add(tooth);
      }

      // (c) Lower-left trapezoidal tech circuit module (orange: bottom-left; blue: top-right!)
      const modShape = new THREE.Shape();
      modShape.moveTo(U(-2.12), U(-0.38));
      modShape.lineTo(U(-3.16), U(-1.02));
      modShape.lineTo(U(-3.24), U(-1.58));
      modShape.lineTo(U(-3.10), U(-1.66));
      modShape.lineTo(U(-1.62), U(-1.02));
      modShape.lineTo(U(-1.82), U(-0.76));
      modShape.closePath();

      const modMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(modShape, {
          depth: 0.19,
          bevelEnabled: true,
          bevelThickness: 0.026,
          bevelSize: 0.018,
          bevelSegments: 3,
        }),
        mat
      );
      modMesh.position.z = 0.24;
      g.add(modMesh);

      // 3D raised chamfered central mechanical core block + recessed slot on the module
      const coreBlockShape = new THREE.Shape();
      coreBlockShape.moveTo(U(-2.82), U(-1.08));
      coreBlockShape.lineTo(U(-2.34), U(-0.84));
      coreBlockShape.lineTo(U(-2.20), U(-1.09));
      coreBlockShape.lineTo(U(-2.68), U(-1.33));
      coreBlockShape.closePath();

      const coreBlock = new THREE.Mesh(
        new THREE.ExtrudeGeometry(coreBlockShape, {
          depth: 0.08,
          bevelEnabled: true,
          bevelThickness: 0.016,
          bevelSize: 0.014,
          bevelSegments: 2,
        }),
        mat
      );
      coreBlock.position.z = 0.42;
      g.add(coreBlock);

      // Dark recessed slot inside the raised core block (crisp visual detail in photo!)
      const slot = new THREE.Mesh(new THREE.BoxGeometry(U(0.28), U(0.08), 0.03), smoothBlackMat);
      slot.position.set(U(-2.51), U(-1.08), 0.505);
      slot.rotation.z = 0.46;
      g.add(slot);

      // Fine stepped horizontal circuit ribs on outer edge of trapezoidal module
      for (let r = 0; r < 5; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(U(0.36), U(0.055), 0.055), mat);
        rib.position.set(U(-3.04 + r * 0.045), U(-1.02 - r * 0.13), 0.44);
        rib.rotation.z = 0.14;
        g.add(rib);
      }

      this.rotorGroup.add(g);
    };

    buildMetallicCircuitTrack('orange');
    buildMetallicCircuitTrack('blue');

    // (d) Asymmetric Translucent Glacier-Cyan Crystal Prism at Lower-Left Tip!
    const cyanGroup = new THREE.Group();
    const cyanShape = new THREE.Shape();
    cyanShape.moveTo(U(-2.66), U(-2.12));
    cyanShape.lineTo(U(-2.06), U(-2.04));
    cyanShape.lineTo(U(-1.74), U(-1.72));
    cyanShape.lineTo(U(-1.94), U(-1.60));
    cyanShape.lineTo(U(-2.52), U(-1.86));
    cyanShape.closePath();

    const cyanMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(cyanShape, {
        depth: 0.20,
        bevelEnabled: true,
        bevelThickness: 0.028,
        bevelSize: 0.02,
        bevelSegments: 3,
      }),
      this.cyanCrystalMat
    );
    cyanMesh.position.z = 0.24;
    cyanGroup.add(cyanMesh);

    for (let i = 0; i < 4; i++) {
      const prismRib = new THREE.Mesh(
        new THREE.BoxGeometry(U(0.08), U(0.36), 0.075),
        this.cyanCrystalMat
      );
      prismRib.position.set(U(-2.50 + i * 0.17), U(-1.94 + i * 0.075), 0.44);
      prismRib.rotation.z = -0.44;
      cyanGroup.add(prismRib);
    }
    this.rotorGroup.add(cyanGroup);

    // 3. Multi-Layered Sculpted Pearl-White Clawed Armor Shells (180° Symmetric!)
    for (const sign of [-1, 1] as const) {
      const armor = new THREE.Group();
      if (sign === 1) armor.rotation.z = Math.PI;

      const wingShape = new THREE.Shape();
      wingShape.moveTo(U(-3.52), U(-1.58));
      wingShape.lineTo(U(-3.26), U(-1.62));
      wingShape.lineTo(U(-3.16), U(-1.02));
      wingShape.lineTo(U(-2.30), U(-0.50));
      wingShape.absarc(-off, 0, rad + U(0.14), -Math.PI * 0.88, Math.PI * 0.30, true);
      wingShape.lineTo(U(0.02), U(1.16));
      wingShape.lineTo(U(1.96), U(2.06));
      wingShape.lineTo(U(1.78), U(2.24));
      wingShape.lineTo(U(0.34), U(2.14));
      wingShape.quadraticCurveTo(U(0.56), U(2.62), U(0.92), U(3.18));
      wingShape.bezierCurveTo(U(0.10), U(2.96), U(-1.05), U(2.50), U(-1.86), U(1.96));
      wingShape.lineTo(U(-1.86), U(2.36));
      wingShape.quadraticCurveTo(U(-1.90), U(2.52), U(-2.06), U(2.44));
      wingShape.bezierCurveTo(U(-2.78), U(1.72), U(-3.36), U(0.68), U(-3.56), U(-0.48));
      wingShape.quadraticCurveTo(U(-3.58), U(-1.08), U(-3.52), U(-1.58));
      wingShape.closePath();

      const wingMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(wingShape, {
          depth: 0.28,
          bevelEnabled: true,
          bevelThickness: 0.048,
          bevelSize: 0.036,
          bevelSegments: 4,
          curveSegments: 36,
        }),
        pearlWhiteMat
      );
      wingMesh.position.z = 0.16;
      wingMesh.castShadow = true;
      wingMesh.receiveShadow = true;
      armor.add(wingMesh);

      // Recessed sculpted cool-grey panel shadow channels giving sharp Bandai 3D line definition!
      const cheekGroove = new THREE.Shape();
      cheekGroove.moveTo(U(-3.04), U(-1.12));
      cheekGroove.quadraticCurveTo(U(-2.82), U(0.10), U(-2.06), U(1.56));
      cheekGroove.lineTo(U(-1.92), U(1.50));
      cheekGroove.quadraticCurveTo(U(-2.68), U(0.08), U(-2.90), U(-1.06));
      cheekGroove.closePath();
      const cheekGrooveMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(cheekGroove, { depth: 0.03, bevelEnabled: false }),
        pearlShadowMat
      );
      cheekGrooveMesh.position.z = 0.438;
      armor.add(cheekGrooveMesh);

      // Raised 3D Sculpted Outer Crescent Cheek Rib
      const cheekRibGeo = createCrestedBladeGeometry(
        [
          [-3.48, -1.48],
          [-3.46, -0.45],
          [-3.20, 0.62],
          [-2.68, 1.56],
          [-2.04, 2.38],
        ],
        [
          [-3.26, -1.46],
          [-3.22, -0.40],
          [-2.96, 0.56],
          [-2.48, 1.44],
          [-2.00, 2.32],
        ],
        [
          [-3.06, -1.10],
          [-2.98, -0.32],
          [-2.68, 0.54],
          [-2.26, 1.32],
          [-1.94, 2.18],
        ],
        0.38,
        0.44,
        0.54
      );
      armor.add(new THREE.Mesh(cheekRibGeo, pearlWhiteMat));

      // Raised 3D Sculpted Dorsal Fin Crest & Brow Ridge
      const browShape = new THREE.Shape();
      browShape.moveTo(U(-2.22), U(1.26));
      browShape.quadraticCurveTo(U(-1.25), U(1.78), U(-0.08), U(1.56));
      browShape.lineTo(U(1.66), U(2.14));
      browShape.lineTo(U(1.52), U(2.26));
      browShape.lineTo(U(-0.18), U(1.86));
      browShape.quadraticCurveTo(U(-1.38), U(2.02), U(-2.38), U(1.52));
      browShape.closePath();
      const browMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(browShape, {
          depth: 0.085,
          bevelEnabled: true,
          bevelThickness: 0.025,
          bevelSize: 0.02,
          bevelSegments: 3,
        }),
        pearlWhiteMat
      );
      browMesh.position.z = 0.42;
      armor.add(browMesh);

      // Upper dorsal fin shadow groove accentuating the shark-fin contour
      const finGroove = new THREE.Shape();
      finGroove.moveTo(U(-1.18), U(2.02));
      finGroove.quadraticCurveTo(U(-0.15), U(2.42), U(0.68), U(2.96));
      finGroove.lineTo(U(0.56), U(2.80));
      finGroove.quadraticCurveTo(U(-0.22), U(2.28), U(-1.24), U(1.92));
      finGroove.closePath();
      const finGrooveMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(finGroove, { depth: 0.03, bevelEnabled: false }),
        pearlShadowMat
      );
      finGrooveMesh.position.z = 0.436;
      armor.add(finGrooveMesh);

      // 4 Crisp Angled Mechanical Vent Teeth along the upper inner rim
      for (let t = 0; t < 4; t++) {
        const ventTooth = new THREE.Mesh(
          new THREE.BoxGeometry(U(0.11), U(0.24), 0.14),
          pearlShadowMat
        );
        ventTooth.position.set(U(0.06 + t * 0.24), U(2.20), 0.36);
        ventTooth.rotation.z = -0.45;
        armor.add(ventTooth);
      }

      // Recessed angular tech vent slit on the cheek
      const slitShape = new THREE.Shape();
      slitShape.moveTo(U(-2.90), U(0.42));
      slitShape.lineTo(U(-2.72), U(0.32));
      slitShape.lineTo(U(-2.96), U(-0.46));
      slitShape.lineTo(U(-3.12), U(-0.36));
      slitShape.closePath();
      const slitMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(slitShape, { depth: 0.03, bevelEnabled: false }),
        pearlShadowMat
      );
      slitMesh.position.z = 0.44;
      armor.add(slitMesh);

      // Diagonal White Divider Bar separating the orange & blue circuit modules
      const divShape = new THREE.Shape();
      divShape.moveTo(U(-1.58), U(-0.98));
      divShape.lineTo(U(-3.26), U(-1.74));
      divShape.lineTo(U(-3.04), U(-1.98));
      divShape.lineTo(U(-2.72), U(-2.06));
      divShape.lineTo(U(-1.68), U(-1.32));
      divShape.closePath();

      const divMesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(divShape, {
          depth: 0.22,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.022,
          bevelSegments: 3,
        }),
        pearlWhiteMat
      );
      divMesh.position.z = 0.25;
      armor.add(divMesh);

      this.rotorGroup.add(armor);
    }

    // Tiny Circular White Rivet Boss at Lower-Left Corner Tip (-2.82, -1.90)
    const rivetOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(U(0.11), U(0.12), 0.06, 20),
      pearlWhiteMat
    );
    rivetOuter.rotation.x = Math.PI / 2;
    rivetOuter.position.set(U(-2.82), U(-1.90), 0.49);
    this.rotorGroup.add(rivetOuter);

    const rivetPin = new THREE.Mesh(
      new THREE.CylinderGeometry(U(0.045), U(0.045), 0.03, 16),
      pearlShadowMat
    );
    rivetPin.rotation.x = Math.PI / 2;
    rivetPin.position.set(U(-2.82), U(-1.90), 0.515);
    this.rotorGroup.add(rivetPin);

    // Micro-Hex Dot Indentations near Bottom-Left Rim (-1.52, -2.08)
    const dotCoords: [number, number][] = [
      [-1.58, -2.06],
      [-1.44, -2.06],
      [-1.51, -2.16],
    ];
    for (const [dx, dy] of dotCoords) {
      const dot = new THREE.Mesh(
        new THREE.CylinderGeometry(U(0.048), U(0.048), 0.025, 6),
        pearlShadowMat
      );
      dot.rotation.x = Math.PI / 2;
      dot.position.set(U(dx), U(dy), 0.48);
      this.rotorGroup.add(dot);
    }

    // 4. Recessed Translucent Snow-White Figure-8 Twin Chambers + Steel Pins + Latch Bridge
    for (const sign of [-1, 1] as const) {
      const cx = sign * off;

      const dish = new THREE.Mesh(
        new THREE.CylinderGeometry(rad - 0.015, rad - 0.04, 0.08, 48),
        this.emptyBayMat
      );
      dish.rotation.x = Math.PI / 2;
      dish.position.set(cx, 0, 0.34);
      this.rotorGroup.add(dish);

      const stepWall = new THREE.Mesh(
        new THREE.CylinderGeometry(rad, rad, 0.14, 48, 1, true),
        pearlShadowMat
      );
      stepWall.rotation.x = Math.PI / 2;
      stepWall.position.set(cx, 0, 0.39);
      this.rotorGroup.add(stepWall);

      const pinCollar = new THREE.Mesh(
        new THREE.TorusGeometry(U(0.16), U(0.032), 10, 24),
        pearlShadowMat
      );
      pinCollar.position.set(cx, 0, 0.382);
      this.rotorGroup.add(pinCollar);

      const steelPin = new THREE.Mesh(
        new THREE.CylinderGeometry(U(0.135), U(0.145), 0.055, 24),
        steelPinMat
      );
      steelPin.rotation.x = Math.PI / 2;
      steelPin.position.set(cx, 0, 0.388);
      this.rotorGroup.add(steelPin);

      const clipTab = new THREE.Mesh(
        new THREE.BoxGeometry(U(0.18), U(0.24), 0.06),
        pearlWhiteMat
      );
      clipTab.position.set(cx + sign * (rad - U(0.12)), sign * U(0.04), 0.39);
      this.rotorGroup.add(clipTab);
    }

    // Detailed Central Vertical White Hinge/Latch Bridge (x = 0, y = -0.92..+0.92)
    const bridgeBody = new THREE.Mesh(
      new THREE.BoxGeometry(U(0.32), U(1.86), 0.13),
      pearlWhiteMat
    );
    bridgeBody.position.set(0, 0, 0.38);
    this.rotorGroup.add(bridgeBody);

    const centerRib = new THREE.Mesh(
      new THREE.BoxGeometry(U(0.07), U(1.76), 0.06),
      pearlWhiteMat
    );
    centerRib.position.set(U(0.02), 0, 0.45);
    this.rotorGroup.add(centerRib);

    for (let i = 0; i < 5; i++) {
      const notch = new THREE.Mesh(
        new THREE.BoxGeometry(U(0.13), U(0.045), 0.05),
        smoothBlackMat
      );
      notch.position.set(U(0.09), U(-0.14 - i * 0.145), 0.445);
      this.rotorGroup.add(notch);
    }

    const upperTab = new THREE.Mesh(
      new THREE.BoxGeometry(U(0.14), U(0.26), 0.06),
      pearlShadowMat
    );
    upperTab.position.set(U(-0.18), U(0.26), 0.42);
    this.rotorGroup.add(upperTab);
  }

  /**
   * 1:1 Sculpted Standard Hinged DX NOX Capsem (Shadow / Gun / Wolf)
   * Full bay-filling radius (r = 0.785) with exact flattened hinge chord along x = 0 so:
   * - Closed state fills the right circular chamber snugly with zero gap
   * - 180° unfolded state places BOTH glowing D-shaped backlit discs flush edge-to-edge with ZERO overlap!
   */
  private buildStandardHingedCapsem(smoothBlackMat: THREE.Material): void {
    const xCenter = NOX_DRIVER_SPECS.socketOffset + 0.025; // 0.6506
    const r = 0.785; // Snugly fills the 0.843 circular chamber just like the real DX toy!
    const flatDist = xCenter - 0.045; // 0.6056 -> flush against the 3-barrel hinge at x = 0
    const flatAng = Math.asin(-flatDist / r);

    const createFlattenedCapShape = (radius: number, flatD: number): THREE.Shape => {
      const d = Math.min(flatD, radius * 0.94);
      const ang = Math.asin(-d / radius);
      const s = new THREE.Shape();
      s.absarc(0, 0, radius, ang, Math.PI - ang, false);
      s.closePath();
      return s;
    };

    // Helper: creates a flattened D-disc ShapeGeometry with exact normalized 0..1 planar UVs
    const createFlattenedDiscGeo = (radius: number, flatD: number): THREE.ShapeGeometry => {
      const shape = createFlattenedCapShape(radius, flatD);
      const geo = new THREE.ShapeGeometry(shape, 48);
      const pos = geo.attributes.position;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = pos.getX(i) / (radius * 2) + 0.5;
        uv[i * 2 + 1] = pos.getY(i) / (radius * 2) + 0.5;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      return geo;
    };

    // Helper: creates a flattened D-ring rim collar matching the exact hinge chord
    const createFlattenedLipGeo = (rOut: number, rIn: number, flatOut: number, flatIn: number): THREE.ExtrudeGeometry => {
      const outer = createFlattenedCapShape(rOut, flatOut);
      const dIn = Math.min(flatIn, rIn * 0.94);
      const angIn = Math.asin(-dIn / rIn);
      const hole = new THREE.Path();
      hole.absarc(0, 0, rIn, angIn, Math.PI - angIn, false);
      hole.closePath();
      outer.holes.push(hole);
      return new THREE.ExtrudeGeometry(outer, {
        depth: 0.035,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
        curveSegments: 44,
      });
    };

    const hexPlateTex = createHexCorePlateTextures();
    const hexPlateMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: hexPlateTex.colorTex,
      bumpMap: hexPlateTex.bumpTex,
      bumpScale: 0.034,
      roughness: 0.34,
      metalness: 0.44,
      clearcoat: 0.48,
    });

    const keyholeDarkMat = new THREE.MeshStandardMaterial({
      color: 0x040508,
      roughness: 0.55,
      metalness: 0.15,
    });

    const keyholeRimMat = new THREE.MeshStandardMaterial({
      color: 0x626c7e,
      roughness: 0.30,
      metalness: 0.65,
    });

    // --- A. Stationary Right Half (seated snugly inside right chamber at x = +xCenter) ---
    this.fixedRightHalf.position.set(xCenter, 0, 0.42);

    const rightBody = new THREE.Mesh(
      new THREE.ExtrudeGeometry(createFlattenedCapShape(r, flatDist), {
        depth: 0.17,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.018,
        bevelSegments: 3,
        curveSegments: 48,
      }),
      this.shellRimMat
    );
    rightBody.rotation.z = -Math.PI / 2;
    rightBody.position.z = -0.06;
    this.fixedRightHalf.add(rightBody);

    // Full bay-filling flattened D-shaped backlit right disc (flush to central hinge, ZERO overlap!)
    const discR = r - 0.075;
    const discFlat = flatDist - 0.055;
    const rightDisc = new THREE.Mesh(createFlattenedDiscGeo(discR, discFlat), this.rightDiscMat);
    rightDisc.rotation.z = -Math.PI / 2;
    rightDisc.position.set(0, 0, 0.135);
    this.fixedRightHalf.add(rightDisc);

    const rightLip = new THREE.Mesh(
      createFlattenedLipGeo(r - 0.015, discR - 0.005, flatDist - 0.01, discFlat - 0.005),
      this.shellRimMat
    );
    rightLip.rotation.z = -Math.PI / 2;
    rightLip.position.set(0, 0, 0.115);
    this.fixedRightHalf.add(rightLip);

    this.standardCapsemGroup.add(this.fixedRightHalf);

    // --- B. Hinged Cover Half (pivots right on the central vertical bridge at x = 0!) ---
    this.hingedLeftHalf.position.set(0, 0, 0.56);

    const hingeBlock = new THREE.Mesh(new THREE.BoxGeometry(0.11, r * 0.68, 0.15), smoothBlackMat);
    hingeBlock.position.set(0.035, 0, 0.04);
    this.hingedLeftHalf.add(hingeBlock);

    for (let b = -1; b <= 1; b++) {
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.064, 0.064, r * 0.18, 16),
        smoothBlackMat
      );
      barrel.position.set(0.0, b * r * 0.21, 0.04);
      this.hingedLeftHalf.add(barrel);
    }

    // Outer sculpted closed Capsem assembly centered at (+xCenter, 0, 0.05),
    // rotated -90° around Z so the bottom hinge aligns vertically onto the center bridge (x = 0)!
    const capsemOuter = new THREE.Group();
    capsemOuter.position.set(xCenter, 0, 0.05);
    capsemOuter.rotation.z = -Math.PI / 2;

    // 1. Thick contoured flattened-bottom metallic-translucent outer shell
    const shellShape = new THREE.Shape();
    shellShape.absarc(0, 0, r, flatAng, Math.PI - flatAng, false);
    shellShape.closePath();

    const shellExtrude = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shellShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.055,
        bevelSize: 0.042,
        bevelSegments: 5,
        curveSegments: 48,
      }),
      this.shellRimMat
    );
    shellExtrude.position.z = -0.02;
    capsemOuter.add(shellExtrude);

    // 2. Sculpted high-detail textured dome faceplate (clipped to exact flattened D-shape!)
    const faceDisc = new THREE.Mesh(
      createFlattenedDiscGeo(r * 0.94, flatDist * 0.96),
      this.closedShellMat
    );
    faceDisc.position.set(0, 0, 0.180);
    capsemOuter.add(faceDisc);

    // 3. Raised 3D Outer Glossy Rim Collar
    const outerCollar = new THREE.Mesh(
      new THREE.TorusGeometry(r * 0.91, 0.030, 12, 48, Math.PI * 1.56),
      this.shellRimMat
    );
    outerCollar.rotation.z = -Math.PI * 0.28;
    outerCollar.position.z = 0.178;
    capsemOuter.add(outerCollar);

    // 4. Real 3D Raised Top 12 o'clock V-Crest Armor Shield
    const crestShape = new THREE.Shape();
    crestShape.moveTo(-r * 0.26, r * 0.90);
    crestShape.lineTo(0, r * 0.55);
    crestShape.lineTo(r * 0.26, r * 0.90);
    crestShape.lineTo(r * 0.14, r * 0.93);
    crestShape.lineTo(0, r * 0.72);
    crestShape.lineTo(-r * 0.14, r * 0.93);
    crestShape.closePath();
    const crestMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(crestShape, {
        depth: 0.040,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
      }),
      this.shellRimMat
    );
    crestMesh.position.z = 0.174;
    capsemOuter.add(crestMesh);

    // 5. Real 3D Raised Pointy-Top Hexagonal Bezel Frame (vertices at 12 & 6 o'clock!)
    const hexOutR = r * 0.51;
    const hexInR = r * 0.43;
    const hexRingShape = new THREE.Shape();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 2;
      const hx = Math.cos(a) * hexOutR;
      const hy = Math.sin(a) * hexOutR;
      if (i === 0) hexRingShape.moveTo(hx, hy);
      else hexRingShape.lineTo(hx, hy);
    }
    hexRingShape.closePath();

    const hexHole = new THREE.Path();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 2;
      const hx = Math.cos(a) * hexInR;
      const hy = Math.sin(a) * hexInR;
      if (i === 0) hexHole.moveTo(hx, hy);
      else hexHole.lineTo(hx, hy);
    }
    hexHole.closePath();
    hexRingShape.holes.push(hexHole);

    const hexBezelMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(hexRingShape, {
        depth: 0.048,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.012,
        bevelSegments: 2,
      }),
      this.shellRimMat
    );
    hexBezelMesh.position.z = 0.174;
    capsemOuter.add(hexBezelMesh);

    // 6. Recessed Gunmetal-Black Pointy-Top Hexagonal Core Plate with Crisp Engraved Circuits
    const hexPlateGeo = new THREE.CircleGeometry(hexInR + 0.01, 6);
    hexPlateGeo.rotateZ(Math.PI / 6);
    const hexPlateMesh = new THREE.Mesh(hexPlateGeo, hexPlateMat);
    hexPlateMesh.position.z = 0.198;
    capsemOuter.add(hexPlateMesh);

    // 7. True 3D Chamfered Rim + Pitch-Black Recessed Y-Keyhole Cavity inside the Hexagon
    const buildYShape = (scaleMul: number): THREE.Shape => {
      const yShape = new THREE.Shape();
      const ys = r * 0.01 * scaleMul;
      yShape.moveTo(-17 * ys, 19 * ys);
      yShape.lineTo(0, 10 * ys);
      yShape.lineTo(17 * ys, 19 * ys);
      yShape.lineTo(22 * ys, 10 * ys);
      yShape.lineTo(8 * ys, 1 * ys);
      yShape.lineTo(8 * ys, -28 * ys);
      yShape.lineTo(0, -34 * ys);
      yShape.lineTo(-8 * ys, -28 * ys);
      yShape.lineTo(-8 * ys, 1 * ys);
      yShape.lineTo(-22 * ys, 10 * ys);
      yShape.closePath();
      return yShape;
    };

    const yRimMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(buildYShape(1.12), {
        depth: 0.015,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2,
      }),
      keyholeRimMat
    );
    yRimMesh.position.z = 0.200;
    capsemOuter.add(yRimMesh);

    const yKeyMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(buildYShape(0.96), {
        depth: 0.020,
        bevelEnabled: false,
      }),
      keyholeDarkMat
    );
    yKeyMesh.position.z = 0.204;
    capsemOuter.add(yKeyMesh);

    // Bottom mechanical hinge recess shroud on the Capsem shell
    const bottomShroud = new THREE.Mesh(
      new THREE.BoxGeometry(r * 0.62, r * 0.20, 0.15),
      smoothBlackMat
    );
    bottomShroud.position.set(0, -flatDist + r * 0.07, 0.10);
    capsemOuter.add(bottomShroud);

    this.hingedLeftHalf.add(capsemOuter);

    // Inner face of lid (-Z when closed -> +Z when flipped 180° onto left bay!):
    // Full bay-filling flattened D-disc offset strictly clear of shellExtrude's back bevel (-0.025)!
    const leftDisc = new THREE.Mesh(createFlattenedDiscGeo(discR, discFlat), this.leftDiscMat);
    leftDisc.position.set(xCenter, 0, -0.042);
    leftDisc.rotation.y = Math.PI;
    leftDisc.rotation.z = -Math.PI / 2;
    this.hingedLeftHalf.add(leftDisc);

    const leftLip = new THREE.Mesh(
      createFlattenedLipGeo(r - 0.015, discR - 0.005, flatDist - 0.01, discFlat - 0.005),
      this.shellRimMat
    );
    leftLip.position.set(xCenter, 0, -0.022);
    leftLip.rotation.y = Math.PI;
    leftLip.rotation.z = -Math.PI / 2;
    this.hingedLeftHalf.add(leftLip);

    this.standardCapsemGroup.add(this.hingedLeftHalf);
    this.standardCapsemGroup.visible = false;
  }

  /**
   * 1:1 DX Midnight Shadow Twin-Gyro Capsem (ミッドナイトシャドウカプセム)
   * Modeled directly from user's close-up reference photo (Beyblade / dual-gyro topology):
   * - Chunky contoured tangerine-orange (left) & cobalt-blue (right) sculpted dome bases with curved claw facets
   * - Single-piece beveled 18-tooth interlocking Beyblade gear crowns (cobalt-blue left / tangerine-orange right)
   *   positioned so their gear teeth kiss & interlock cleanly at the center seam (x = 0)
   * - Authentic 3-blade asymmetric chartreuse-yellow gyro attack rings with sweeping chamfered wing tabs
   * - Holographic rainbow-glitter 7-blade aperture + 3-pointed obsidian vortex core under glossy acrylic dome lens
   */
  private buildMidnightShadowCapsem(): void {
    // 1. Single-piece 18-tooth beveled Beyblade gear crown Shape
    const createGearCrownGeometry = (rRoot: number, rTip: number, rInner: number, teeth: number): THREE.ExtrudeGeometry => {
      const shape = new THREE.Shape();
      const step = (Math.PI * 2) / teeth;
      for (let i = 0; i < teeth; i++) {
        const a0 = i * step;
        const a1 = a0 + step * 0.22;
        const a2 = a0 + step * 0.34;
        const a3 = a0 + step * 0.66;
        const a4 = a0 + step * 0.78;
        const p0x = Math.cos(a0) * rRoot;
        const p0y = Math.sin(a0) * rRoot;
        if (i === 0) shape.moveTo(p0x, p0y);
        else shape.lineTo(p0x, p0y);
        shape.lineTo(Math.cos(a1) * rRoot, Math.sin(a1) * rRoot);
        shape.lineTo(Math.cos(a2) * rTip, Math.sin(a2) * rTip);
        shape.lineTo(Math.cos(a3) * rTip, Math.sin(a3) * rTip);
        shape.lineTo(Math.cos(a4) * rRoot, Math.sin(a4) * rRoot);
      }
      shape.closePath();

      const hole = new THREE.Path();
      hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
      shape.holes.push(hole);

      return new THREE.ExtrudeGeometry(shape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.022,
        bevelSize: 0.016,
        bevelSegments: 2,
        curveSegments: 36,
      });
    };

    // 2. Authentic 3-blade asymmetric chartreuse-yellow Beyblade attack ring Shape!
    const createThreeBladeAttackRingGeometry = (rInner: number, rMid: number, rWing: number): THREE.ExtrudeGeometry => {
      const shape = new THREE.Shape();
      const lobes = 3;
      const segPerLobe = 24;
      for (let l = 0; l < lobes; l++) {
        const baseA = (l * Math.PI * 2) / lobes;
        for (let k = 0; k < segPerLobe; k++) {
          const t = k / segPerLobe;
          const a = baseA + t * ((Math.PI * 2) / lobes);
          // Smooth asymmetric shark-wing profile: sharp step up to wide chamfered wing tab -> sweeping taper
          let r: number;
          if (t < 0.08) {
            r = THREE.MathUtils.lerp(rMid, rWing, t / 0.08);
          } else if (t < 0.34) {
            r = rWing;
          } else if (t < 0.56) {
            r = THREE.MathUtils.lerp(rWing, rMid + 0.04, (t - 0.34) / 0.22);
          } else if (t < 0.88) {
            r = THREE.MathUtils.lerp(rMid + 0.04, rMid, (t - 0.56) / 0.32);
          } else {
            r = rMid - 0.015;
          }
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (l === 0 && k === 0) shape.moveTo(x, y);
          else shape.lineTo(x, y);
        }
      }
      shape.closePath();

      const hole = new THREE.Path();
      hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
      shape.holes.push(hole);

      return new THREE.ExtrudeGeometry(shape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.018,
        bevelSegments: 3,
        curveSegments: 36,
      });
    };

    // 3. Contoured chunky rounded cushion dome base profile (LatheGeometry rotated to +Z)
    const lathePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.84, 0.0),
      new THREE.Vector2(0.88, 0.08),
      new THREE.Vector2(0.86, 0.20),
      new THREE.Vector2(0.79, 0.30),
      new THREE.Vector2(0.70, 0.35),
      new THREE.Vector2(0.56, 0.35),
    ];
    const baseDomeGeo = new THREE.LatheGeometry(lathePts, 44);
    baseDomeGeo.rotateX(Math.PI / 2);

    const gearCrownGeo = createGearCrownGeometry(0.615, 0.705, 0.48, 18);
    const attackRingGeo = createThreeBladeAttackRingGeometry(0.455, 0.545, 0.635);
    const clearLensGeo = new THREE.SphereGeometry(0.50, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.28);
    clearLensGeo.rotateX(Math.PI / 2);

    const yellowRingMat = new THREE.MeshPhysicalMaterial({
      color: 0xdce218,
      emissive: 0x6a6e00,
      emissiveIntensity: 0.05,
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.80,
      clearcoatRoughness: 0.14,
    });

    const clearLensMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.05,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });

    const buildGyroPod = (
      outerHex: number,
      gearHex: number,
      xPos: number,
      yPos: number,
      phaseOffset: number,
      spinnerGroup: THREE.Group
    ) => {
      const podRoot = new THREE.Group();
      podRoot.position.set(xPos, yPos, 0.38);

      const outerMat = new THREE.MeshPhysicalMaterial({
        color: outerHex,
        roughness: 0.22,
        metalness: 0.16,
        clearcoat: 0.86,
        clearcoatRoughness: 0.14,
      });
      const gearMat = new THREE.MeshPhysicalMaterial({
        color: gearHex,
        roughness: 0.22,
        metalness: 0.20,
        clearcoat: 0.86,
        clearcoatRoughness: 0.14,
      });

      // Layer 1: Stationary chunky contoured outer dome shell + 3 sculpted curved armor ribs
      const domeMesh = new THREE.Mesh(baseDomeGeo, outerMat);
      domeMesh.castShadow = true;
      domeMesh.receiveShadow = true;
      podRoot.add(domeMesh);

      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 + phaseOffset;
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(0.84, 0.055, 10, 18, Math.PI * 0.42),
          outerMat
        );
        rib.position.z = 0.15;
        rib.rotation.z = a;
        podRoot.add(rib);
      }

      // Layer 2+3+4: Counter-rotating Gyro Spinner Assembly (Gear Crown + Yellow 3-Blade Ring + Vortex Core)
      spinnerGroup.position.set(0, 0, 0.29);
      spinnerGroup.rotation.z = phaseOffset;

      const gearMesh = new THREE.Mesh(gearCrownGeo, gearMat);
      gearMesh.position.z = 0.0;
      gearMesh.castShadow = true;
      spinnerGroup.add(gearMesh);

      const yellowAttackRing = new THREE.Mesh(attackRingGeo, yellowRingMat);
      yellowAttackRing.position.z = 0.115;
      yellowAttackRing.castShadow = true;
      spinnerGroup.add(yellowAttackRing);

      // Raised inner yellow collar framing the holographic vortex lens
      const innerYellowCollar = new THREE.Mesh(
        new THREE.TorusGeometry(0.468, 0.036, 12, 44),
        yellowRingMat
      );
      innerYellowCollar.position.z = 0.24;
      spinnerGroup.add(innerYellowCollar);

      // Holographic prism-glitter aperture vortex core disc
      const vortexDisc = new THREE.Mesh(new THREE.CircleGeometry(0.455, 44), this.midnightVortexMat);
      vortexDisc.position.z = 0.238;
      spinnerGroup.add(vortexDisc);

      // Glossy domed clear acrylic lens cover catching curved studio highlights
      const lensDome = new THREE.Mesh(clearLensGeo, clearLensMat);
      lensDome.position.z = -0.10;
      spinnerGroup.add(lensDome);

      podRoot.add(spinnerGroup);
      this.midnightGroup.add(podRoot);
    };

    // Left gyro pod: vibrant tangerine-orange base + royal cobalt-blue 18-tooth interlocking gear crown
    buildGyroPod(0xf25610, 0x1640d4, -0.71, -0.02, 0.0, this.midnightLeftSpinner);
    // Right gyro pod: royal cobalt-blue base + vibrant tangerine-orange 18-tooth gear crown (meshed at x=0!)
    buildGyroPod(0x1640d4, 0xf25610, 0.71, 0.02, Math.PI / 18, this.midnightRightSpinner);
    this.midnightGroup.visible = false;
  }

  private getClosedTex(
    id: string,
    shellHex: string,
    accentHex: string
  ): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
    let entry = this.closedTexCache.get(id);
    if (!entry) {
      entry = createClosedNoxCapsemShellTextures(shellHex, accentHex);
      this.closedTexCache.set(id, entry);
    }
    return entry;
  }

  private getUnfoldedTex(side: 'left' | 'right', variant: 'shadow' | 'gun' | 'wolf'): THREE.CanvasTexture {
    const cache = side === 'left' ? this.leftDiscCache : this.rightDiscCache;
    let tex = cache.get(variant);
    if (!tex) {
      tex = createUnfoldedNoxDiscTexture(side, variant);
      cache.set(variant, tex);
    }
    return tex;
  }

  public applyCapsem(capsem: CapsemItem | null, phase: DriverPhase, instant = false): void {
    if (!capsem) {
      this.capsemLoaded = false;
      this.standardCapsemGroup.visible = false;
      this.midnightGroup.visible = false;
      this.isUnfolded = false;
      this.unfoldProgress = 0;
      return;
    }

    const id = (
      capsem.id === 'gun' || capsem.id === 'wolf' || capsem.id === 'midnight_shadow'
        ? capsem.id
        : 'shadow'
    ) as 'shadow' | 'gun' | 'wolf' | 'midnight_shadow';

    const changed = !this.capsemLoaded || this.activeId !== id;
    this.activeId = id;
    this.capsemLoaded = true;
    this.themeColor.set(capsem.ledColor);

    const isMidnight = id === 'midnight_shadow';
    this.midnightGroup.visible = isMidnight;
    this.standardCapsemGroup.visible = !isMidnight;

    if (!isMidnight) {
      this.shellRimMat.color.set(capsem.shellColor);
      const closedPack = this.getClosedTex(id, capsem.shellColor, capsem.accentColor);
      this.closedShellMat.map = closedPack.colorTex;
      this.closedShellMat.bumpMap = closedPack.bumpTex;
      this.closedShellMat.needsUpdate = true;

      const lTex = this.getUnfoldedTex('left', id);
      const rTex = this.getUnfoldedTex('right', id);
      this.leftDiscMat.map = lTex;
      this.leftDiscMat.emissiveMap = lTex;
      this.leftDiscMat.emissive.set(id === 'gun' ? '#ff3a9e' : id === 'wolf' ? '#ffd020' : '#ffaa28');
      this.leftDiscMat.needsUpdate = true;
      this.rightDiscMat.map = rTex;
      this.rightDiscMat.emissiveMap = rTex;
      this.rightDiscMat.emissive.set(id === 'gun' ? '#ff3a9e' : id === 'wolf' ? '#ffd020' : '#ffaa28');
      this.rightDiscMat.needsUpdate = true;
    }

    const shouldUnfold =
      phase === 'transformed' || phase === 'finisher_ready' || phase === 'super_finisher_ready';
    this.isUnfolded = shouldUnfold;
    if (instant) {
      this.unfoldProgress = shouldUnfold ? 1 : 0;
      this.insertAnim = 1;
      this.rotorTargetAngle = 0;
      this.rotorAngle = 0;
      this.rotorVelocity = 0;
    } else if (changed) {
      this.insertAnim = 0;
      this.unfoldProgress = shouldUnfold ? 1 : 0;
      this.rotorTargetAngle = Math.round(this.rotorAngle / (Math.PI * 2)) * (Math.PI * 2);
    }
  }

  /**
   * 180° half-rotation detent (used when rotating the DX NOX Driver to arm Henshin or Finisher standby!).
   * Authentic DX NOX Driver rotates counter-clockwise (+rotation.z in Three.js right-handed coordinates).
   */
  public triggerHalfRotation(strength = 1.0, _direction: 1 | -1 = 1): void {
    const dir = 1; // Always counter-clockwise (CCW) matching show & DX toy one-way ratchet
    const baseHalf = Math.round(this.rotorTargetAngle / Math.PI);
    // Advance to the next odd multiple of PI (180° armed pose)
    const nextHalf = baseHalf % 2 === 0 ? baseHalf + dir : baseHalf + dir * 2;
    this.rotorTargetAngle = nextHalf * Math.PI;
    this.rotorVelocity += dir * 9.5 * strength;
    this.turbineSpinVel += dir * 16.0 * strength;
  }

  /**
   * Completes the signature DX NOX Driver 360° full spin back upright (even multiple of PI),
   * always rotating counter-clockwise (+rotation.z).
   */
  public triggerFullRotation(strength = 1.0, _direction: 1 | -1 = 1): void {
    const dir = 1; // Always counter-clockwise (CCW)
    const baseHalf = Math.round(this.rotorTargetAngle / Math.PI);
    // If armed at 180° (odd), complete a dramatic 180° + 360° (or 180° finish) back to upright even PI
    const deltaHalf = Math.abs(baseHalf % 2) === 1 ? dir * 3 : dir * 2;
    this.rotorTargetAngle = (baseHalf + deltaHalf) * Math.PI;
    this.rotorVelocity += dir * 15.0 * strength;
    this.turbineSpinVel += dir * 28.0 * strength;
  }

  /** Manual drag feedback on the rotating NOX Driver rotor (leftward swipe = CCW +rotation.z). */
  public applyManualDragDelta(deltaRad: number): void {
    this.rotorAngle -= deltaRad * 0.55;
    this.rotorTargetAngle = Math.round(this.rotorAngle / Math.PI) * Math.PI;
    this.turbineSpinVel -= deltaRad * 18.0;
  }

  public update(dt: number, phase: DriverPhase, audio: AudioEnergy, burstEnergy: number): void {
    this.elapsed += dt;

    // 1. Capsem insertion spring-in
    if (this.insertAnim < 1) {
      this.insertAnim = Math.min(1, this.insertAnim + dt * 5.2);
    }
    const insertEase = 1 - Math.pow(1 - this.insertAnim, 3);
    const zOffset = (1 - insertEase) * 1.15;
    this.standardCapsemGroup.position.z = zOffset;
    this.midnightGroup.position.z = zOffset;

    // 2. Pure-rotation rotor spring kinematics (180° armed detents & 360° upright completion)
    const diff = this.rotorTargetAngle - this.rotorAngle;
    this.rotorVelocity += diff * 34.0 * dt;
    this.rotorVelocity *= Math.exp(-6.2 * dt);
    this.rotorAngle += this.rotorVelocity * dt;
    if (Math.abs(diff) < 0.004 && Math.abs(this.rotorVelocity) < 0.02) {
      this.rotorAngle = this.rotorTargetAngle;
      this.rotorVelocity = 0;
    }
    this.rotorGroup.rotation.z = this.rotorAngle;

    // 4. Hinged Capsem 180° butterfly unfold ("パカッ") animation
    const targetUnfold = this.isUnfolded ? 1.0 : 0.0;
    this.unfoldProgress = THREE.MathUtils.lerp(this.unfoldProgress, targetUnfold, Math.min(1, dt * 8.5));
    const flipAngle = -Math.PI * this.unfoldProgress;
    this.hingedLeftHalf.rotation.y = flipAngle;
    this.hingedLeftHalf.position.z = 0.56 + Math.sin(this.unfoldProgress * Math.PI) * 0.10;

    // 5. Midnight Shadow counter-rotating interlocking Beyblade gyro spinners (exact 1:1 mesh ratio!)
    const idleSpin =
      phase === 'henshin_ready' || phase === 'finisher_ready'
        ? 4.6
        : phase === 'transformed'
          ? 1.6 + audio.overall * 5.2
          : phase === 'inserted'
            ? 0.85
            : 0;
    this.turbineSpinVel *= Math.exp(-3.4 * dt);
    const spinDelta = (idleSpin + this.turbineSpinVel) * dt;
    this.midnightLeftSpinner.rotation.z += spinDelta;
    this.midnightRightSpinner.rotation.z -= spinDelta;

    // 6. Calibrated Bloom-Safe LED & Audio-Reactive Emissives
    const pulseFast = 0.5 + 0.5 * Math.sin(this.elapsed * 13.5);
    const pulseSlow = 0.5 + 0.5 * Math.sin(this.elapsed * 4.8);
    const audioBoost = audio.bass * 0.55 + audio.mid * 0.35 + burstEnergy * 0.9;

    const isReady = phase === 'henshin_ready' || phase === 'finisher_ready';
    const isTransformed = phase === 'transformed';

    const orangeIntensity = isReady
      ? 0.22 + pulseFast * 0.32 + audioBoost * 0.22
      : isTransformed
        ? 0.16 + pulseSlow * 0.18 + audioBoost * 0.24
        : phase === 'inserted'
          ? 0.12 + pulseSlow * 0.08
          : 0.08;

    const blueIntensity = isReady
      ? 0.22 + (1 - pulseFast) * 0.32 + audioBoost * 0.22
      : isTransformed
        ? 0.16 + (1 - pulseSlow) * 0.18 + audioBoost * 0.24
        : phase === 'inserted'
          ? 0.12 + (1 - pulseSlow) * 0.08
          : 0.08;

    this.orangeInlayMat.emissiveIntensity = Math.min(0.60, orangeIntensity);
    this.blueInlayMat.emissiveIntensity = Math.min(0.60, blueIntensity);
    this.cyanCrystalMat.emissiveIntensity = Math.min(
      0.88,
      0.34 + (isReady ? pulseFast * 0.35 : 0.08) + audioBoost * 0.25
    );
    this.emptyBayMat.emissiveIntensity = Math.min(0.20, 0.02 + (phase === 'inserted' ? pulseSlow * 0.06 : 0));

    const discEmissive =
      isTransformed || isReady ? Math.min(0.84, 0.44 + pulseSlow * 0.18 + audioBoost * 0.26) : 0.10;
    this.leftDiscMat.emissiveIntensity = discEmissive;
    this.rightDiscMat.emissiveIntensity = discEmissive;
    this.midnightVortexMat.emissiveIntensity = Math.min(0.65, 0.28 + pulseSlow * 0.14 + audioBoost * 0.22);

    this.coreGlowLight.color.copy(this.themeColor);
    this.coreGlowLight.intensity = Math.min(
      0.95,
      0.22 + (isReady || isTransformed ? 0.32 : 0.06) + audioBoost * 0.35
    );
  }
}
