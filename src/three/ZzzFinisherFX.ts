import * as THREE from 'three';
import type { AudioEnergy, CapsemItem } from '../types/driver';
import { type RiderVfxArchetype, resolveRiderVfxArchetype } from './CinematicDirector';

// ============================================================================
// SHARED GLSL NOISE & COLOR LIBRARY FOR ZZZ FINISHER MONUMENT
// ============================================================================
const GLSL_NOISE_LIB = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float vnoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm4(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise2(p);
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

vec3 rainbowSpectrum(float t) {
  return 0.52 + 0.48 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
}

vec3 volcanicBlackbody(float t) {
  t = clamp(t, 0.0, 1.0);
  vec3 crust = vec3(0.08, 0.02, 0.01);
  vec3 red = vec3(0.95, 0.14, 0.02);
  vec3 orange = vec3(1.15, 0.48, 0.06);
  vec3 whiteGold = vec3(1.55, 1.38, 0.92);
  if (t < 0.35) return mix(crust, red, t / 0.35);
  if (t < 0.72) return mix(red, orange, (t - 0.35) / 0.37);
  return mix(orange, whiteGold, (t - 0.72) / 0.28);
}
`;

// ============================================================================
// 1:1 TV CALLIGRAPHIC GOTHIC-BLADE "Z" MULTI-CHANNEL TEXTURE
// R = Crisp Glyph Alpha | G = Volumetric Aura Field | B = White-Hot Spine Vein
// ============================================================================
function traceAuthenticZPath(ctx: CanvasRenderingContext2D): void {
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

let cachedZMultiTex: THREE.CanvasTexture | null = null;
let cachedZContourPoints: { x: number; y: number }[] | null = null;

function getZChannelTexture(): THREE.CanvasTexture {
  if (cachedZMultiTex) return cachedZMultiTex;

  const size = 512;
  const rCanvas = document.createElement('canvas');
  const gCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const outCanvas = document.createElement('canvas');
  rCanvas.width = gCanvas.width = bCanvas.width = outCanvas.width = size;
  rCanvas.height = gCanvas.height = bCanvas.height = outCanvas.height = size;

  const rCtx = rCanvas.getContext('2d')!;
  const gCtx = gCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const oCtx = outCanvas.getContext('2d')!;

  const setupTransform = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.translate(size * 0.5, size * 0.5);
    ctx.scale(1.62, 1.62);
    ctx.rotate(-0.06);
  };

  // R: Crisp solid calligraphic Z mask
  setupTransform(rCtx);
  traceAuthenticZPath(rCtx);
  rCtx.fillStyle = '#ffffff';
  rCtx.fill();
  rCtx.lineWidth = 2.0;
  rCtx.strokeStyle = '#ffffff';
  rCtx.stroke();
  rCtx.restore();

  // G: Wide volumetric outer/inner plasma aura
  setupTransform(gCtx);
  traceAuthenticZPath(gCtx);
  gCtx.shadowColor = '#ffffff';
  gCtx.shadowBlur = 42;
  gCtx.fillStyle = 'rgba(255,255,255,0.85)';
  gCtx.fill();
  gCtx.shadowBlur = 18;
  gCtx.lineWidth = 10;
  gCtx.strokeStyle = '#ffffff';
  gCtx.stroke();
  gCtx.restore();

  // B: Razor-sharp double-vein blade spine & hot edge contour
  setupTransform(bCtx);
  traceAuthenticZPath(bCtx);
  bCtx.shadowColor = '#ffffff';
  bCtx.shadowBlur = 8;
  bCtx.lineWidth = 4.2;
  bCtx.strokeStyle = '#ffffff';
  bCtx.stroke();
  bCtx.beginPath();
  bCtx.moveTo(-78, -74);
  bCtx.bezierCurveTo(-18, -78, 30, -76, 74, -76);
  bCtx.bezierCurveTo(36, -34, -4, 10, -48, 60);
  bCtx.bezierCurveTo(6, 56, 52, 48, 86, 36);
  bCtx.lineWidth = 3.2;
  bCtx.stroke();
  bCtx.restore();

  // Pack R, G, B into a single RGBA texture + sample contour points for GPU sparks
  const rData = rCtx.getImageData(0, 0, size, size).data;
  const gData = gCtx.getImageData(0, 0, size, size).data;
  const bData = bCtx.getImageData(0, 0, size, size).data;
  const outImg = oCtx.createImageData(size, size);
  const dst = outImg.data;
  const pts: { x: number; y: number }[] = [];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const rVal = rData[idx + 3];
      const gVal = gData[idx + 3];
      const bVal = bData[idx + 3];
      dst[idx] = rVal;
      dst[idx + 1] = gVal;
      dst[idx + 2] = bVal;
      dst[idx + 3] = Math.max(rVal, gVal, bVal);

      if (x % 8 === 0 && y % 8 === 0 && rVal > 120) {
        pts.push({
          x: x / size - 0.5,
          y: 0.5 - y / size,
        });
      }
    }
  }
  oCtx.putImageData(outImg, 0, 0);
  cachedZContourPoints = pts;

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedZMultiTex = tex;
  return tex;
}

function getZContourPoints(): { x: number; y: number }[] {
  if (!cachedZContourPoints) getZChannelTexture();
  return cachedZContourPoints ?? [{ x: 0, y: 0 }];
}

// ============================================================================
// GLSL SHADER DEFINITIONS
// ============================================================================

const Z_GLYPH_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const Z_GLYPH_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uTex;
uniform float uTime;
uniform float uLocalAge;
uniform float uDissolve;
uniform float uAudioBass;
uniform float uAudioMid;
uniform float uIsSuper;
uniform float uGlyphIndex;
uniform float uStyleMode; // 0=base, 1=plasma, 2=catastrom, 3=exdream, 4=darkness
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vUv;
${GLSL_NOISE_LIB}

void main() {
  // Impact slam shock & RGB Chromatic Aberration (spikes hard on Z ignition!)
  float impactSpike = exp(-uLocalAge * 10.5);
  float caAmp = (0.0045 + impactSpike * (0.026 + uIsSuper * 0.016) + uAudioBass * 0.008);
  if (uStyleMode > 2.5 && uStyleMode < 3.5) {
    caAmp *= 1.55; // Ex-Dream prismatic dispersion boost
  }

  vec2 radialDir = normalize(vUv - vec2(0.5) + vec2(0.0001));
  vec2 caShift = radialDir * caAmp + vec2(caAmp * 0.75, -caAmp * 0.35);

  vec4 sC = texture2D(uTex, vUv);
  vec4 sR = texture2D(uTex, vUv + caShift);
  vec4 sB = texture2D(uTex, vUv - caShift);

  float mask = sC.r;
  float aura = sC.g;
  float spine = sC.b;

  // Early discard for fully empty pixels (keeps fill-rate blazing fast)
  if (aura < 0.01 && sR.g < 0.01 && sB.g < 0.01) discard;

  // 4-Octave Domain-Warped fBm Plasma Turbulence flowing along the Z diagonal
  vec2 flowUv = vUv * 4.6 + vec2(-uTime * 1.45, -uTime * 0.95) + vec2(uGlyphIndex * 2.31);
  vec2 warp = vec2(fbm4(flowUv), fbm4(flowUv + vec2(5.2, 1.3)));
  float plasma = fbm4(flowUv + warp * 1.35 + vec2(0.0, -uTime * (0.85 + uAudioMid * 1.2)));

  // High-frequency energy scan / voltage crackle
  float crackle = pow(1.0 - abs(vnoise2(vUv * 18.0 + vec2(uTime * 6.5, -uTime * 4.2)) * 2.0 - 1.0), 4.0);

  // Compute theme-specific plasma interior color (bloom-safe calibrated luminance so colors never wash out to white!)
  vec3 coreCol;
  vec3 auraCol;

  if (uStyleMode > 1.5 && uStyleMode < 2.5) {
    // Catastrom: Blackbody volcanic magma crust -> molten incandescent core
    float heat = clamp(plasma * 0.92 + spine * 0.35 + impactSpike * 0.25, 0.0, 1.0);
    coreCol = volcanicBlackbody(heat) * 0.72;
    auraCol = mix(vec3(0.75, 0.10, 0.01), vec3(0.95, 0.38, 0.04), plasma);
  } else if (uStyleMode > 2.5 && uStyleMode < 3.5) {
    // Ex-Dream: Dynamic iridescent rainbow prismatic spectrum
    float hueT = vUv.x * 0.85 + vUv.y * 0.45 - uTime * 0.65 + uGlyphIndex * 0.28 + plasma * 0.25;
    vec3 prism = rainbowSpectrum(hueT);
    coreCol = mix(prism * 0.86, vec3(1.08, 1.06, 1.12), spine * 0.42 + impactSpike * 0.22);
    auraCol = prism * 0.78;
  } else if (uStyleMode > 3.5) {
    // Darkness (Black Zeztz): Abyssal dark-violet eclipse core + blazing crimson-magenta rim
    coreCol = mix(vec3(0.08, 0.02, 0.16), uColorA * 0.82, plasma * 0.68);
    coreCol += uColorB * (spine * 0.85 + crackle * 0.32);
    auraCol = mix(uColorA, uColorB, 0.55 + 0.35 * sin(uTime * 6.0)) * 0.8;
  } else {
    // Standard / Physicam / Technolom / Esprim / Paradigm / Plasma
    float elecBoost = (uStyleMode > 0.5 && uStyleMode < 1.5) ? 0.85 : 0.28;
    // Darken deep valleys slightly so the boiling plasma texture has dramatic contrast inside the Z!
    vec3 deepTone = uColorA * 0.48;
    vec3 midTone = mix(uColorA, uColorB, clamp(plasma * 1.15, 0.0, 1.0)) * 0.88;
    coreCol = mix(deepTone, midTone, smoothstep(0.18, 0.78, plasma));
    coreCol += mix(uColorB, vec3(1.08, 1.04, 1.06), 0.55) * (spine * 0.48 + crackle * elecBoost * 0.42);
    auraCol = mix(uColorA, uColorB, 0.38 + 0.25 * plasma) * 0.72;
  }

  // RGB chromatic aberration fringe around the Z silhouette (only spikes sharply on impact!)
  vec3 caFringe = vec3(sR.r, sC.r, sB.r) * (0.18 + impactSpike * 0.62);
  vec3 col = auraCol * (0.58 + 0.32 * plasma + uAudioBass * 0.18);
  col = mix(col, coreCol * (0.96 + uIsSuper * 0.08), smoothstep(0.12, 0.58, mask));

  // Crisp edge-only chromatic punch & subtle HDR spine highlight (just kisses 0.92 bloom threshold)
  col += mix(uColorB, vec3(1.1, 1.08, 1.12), 0.45) * caFringe * (0.14 + impactSpike * 0.42);
  col += vec3(1.12, 1.08, 1.06) * spine * (0.24 + impactSpike * 0.45 + uAudioBass * 0.12);

  // Organic fBm noise-erosion burn-away dissolution!
  float dissolveAlpha = 1.0;
  if (uDissolve > 0.001) {
    float erodeNoise = fbm4(vUv * 6.2 + vec2(uGlyphIndex * 3.1, -uTime * 1.1)) * 0.62 + (1.0 - vUv.y) * 0.38;
    float threshold = uDissolve * 1.18;
    float remain = smoothstep(threshold - 0.08, threshold + 0.09, erodeNoise);
    float burnFront = smoothstep(threshold - 0.14, threshold, erodeNoise) * (1.0 - remain);
    vec3 burnColor = mix(uColorB * 1.15, vec3(1.25, 1.12, 0.88), 0.5);
    col += burnColor * burnFront * (1.05 + uIsSuper * 0.25);
    dissolveAlpha = max(remain, burnFront * 0.88);
  }

  float appearFade = smoothstep(0.0, 0.055, uLocalAge);
  float finalAlpha = clamp(max(mask * 0.94, aura * 0.52), 0.0, 0.96) * appearFade * dissolveAlpha;
  if (finalAlpha < 0.005) discard;

  // NormalBlending expects straight (non-premultiplied) RGB
  gl_FragColor = vec4(col, finalAlpha);
}
`;

const SHOCKWAVE_FRAG = /* glsl */ `
precision highp float;
uniform float uProgress; // 0..1
uniform float uTime;
uniform float uIsSuper;
uniform float uIsRainbow;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vUv;
${GLSL_NOISE_LIB}

void main() {
  if (uProgress <= 0.0 || uProgress >= 1.0) discard;

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ang = atan(p.y, p.x);

  float ease = 1.0 - pow(1.0 - uProgress, 2.8);
  float radius = mix(0.08, 0.94, ease);
  float width = mix(0.16, 0.032, ease) * (1.0 + uIsSuper * 0.28);

  // Subtle organic angular ripple on the shockwave rim
  float ripple = (vnoise2(vec2(ang * 3.5 + uTime * 3.0, uProgress * 6.0)) - 0.5) * 0.045;

  // Chromatic RGB split ring
  float ringR = exp(-pow((r - (radius + 0.022 + ripple)) / width, 2.0));
  float ringG = exp(-pow((r - (radius + ripple)) / width, 2.0));
  float ringB = exp(-pow((r - (radius - 0.022 + ripple)) / width, 2.0));

  // Secondary inner echo ring
  float radius2 = radius * 0.66;
  float ring2 = exp(-pow((r - radius2) / (width * 0.7), 2.0)) * 0.55;

  // Radial speed-streak burst inside ring
  float rays = pow(0.5 + 0.5 * sin(ang * (18.0 + uIsSuper * 8.0) + uTime * 8.0), 4.0);
  float rayMask = exp(-pow((r - radius * 0.85) / 0.18, 2.0)) * rays * 0.48;

  vec3 baseCol = uIsRainbow > 0.5
    ? rainbowSpectrum(ang / 6.28318 + uTime * 0.8)
    : mix(uColorA, uColorB, ringG * 0.7 + 0.2);

  vec3 col = baseCol * (ringG * 0.85 + ring2 * 0.75 + rayMask * 0.75);
  col += vec3(ringR * 0.65, ringG * 0.32, ringB * 0.7) * (0.42 + uIsSuper * 0.24);
  col += vec3(1.05) * pow(ringG, 3.5) * 0.45;

  float env = sin(min(1.0, uProgress * 6.0) * 1.57079) * pow(1.0 - uProgress, 1.55);
  float alpha = clamp((ringG + ring2 + rayMask * 0.6) * env, 0.0, 1.0);
  if (alpha < 0.005) discard;

  gl_FragColor = vec4(col * alpha, alpha);
}
`;

const SLASH_FRAG = /* glsl */ `
precision highp float;
uniform float uProgress;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vUv;

void main() {
  if (uProgress <= 0.0 || uProgress >= 1.0) discard;

  // Razor-sharp diagonal energy slash racing across UV.x
  float head = mix(-0.15, 1.25, pow(uProgress, 0.78));
  float dx = vUv.x - head;
  float along = exp(-pow(dx / 0.22, 2.0)) * smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

  float dy = abs(vUv.y - 0.5);
  float thickness = mix(0.055, 0.012, uProgress);
  float blade = exp(-pow(dy / thickness, 2.0));
  float glow = exp(-pow(dy / (thickness * 4.5), 2.0)) * 0.55;

  vec3 col = mix(uColorA, uColorB, blade) * (glow + blade * 1.35) + vec3(1.65) * pow(blade, 2.5);
  float env = sin(uProgress * 3.14159265);
  float alpha = clamp((blade + glow) * along * env, 0.0, 1.0);
  if (alpha < 0.005) discard;

  gl_FragColor = vec4(col * alpha, alpha);
}
`;

const STARBURST_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uIntensity;
uniform float uAudioOverall;
uniform float uIsRainbow;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying vec2 vUv;
${GLSL_NOISE_LIB}

void main() {
  if (uIntensity <= 0.005) discard;

  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float ang = atan(p.y, p.x);

  // Rotating volumetric polar god-rays
  float ray1 = fbm4(vec2(ang * 4.5 + uTime * 0.45, r * 2.2 - uTime * 1.4));
  float ray2 = fbm4(vec2(ang * 9.0 - uTime * 0.72, r * 3.2 - uTime * 2.1));
  float rays = pow(clamp(ray1 * 0.65 + ray2 * 0.55, 0.0, 1.0), 2.3);
  float radialFalloff = smoothstep(1.0, 0.08, r) * smoothstep(0.02, 0.24, r);

  // Horizontal anamorphic cinema lens flare bar
  float anamorphic = exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 1.35) * (0.65 + uAudioOverall * 0.55);

  vec3 col = uIsRainbow > 0.5
    ? rainbowSpectrum(ang / 6.28318 - uTime * 0.35)
    : mix(uColorA, uColorB, ray2 * 0.7 + anamorphic * 0.5);

  col = col * (rays * radialFalloff * 0.85 + anamorphic * 0.62) + vec3(0.95) * anamorphic * 0.25;
  float alpha = clamp((rays * radialFalloff * 0.48 + anamorphic * 0.42) * uIntensity, 0.0, 0.62);
  if (alpha < 0.004) discard;

  gl_FragColor = vec4(col * alpha, alpha);
}
`;

const EMBER_VERT = /* glsl */ `
attribute vec3 aVelocity;
attribute vec4 aTiming; // x = triggerAt, y = lifeDur, z = size, w = mode (0=burst, 1=dissolve)
attribute float aSeed;

uniform float uElapsed;
uniform float uDissolveStart;
uniform float uIsSuper;
uniform float uPixelRatio;

varying float vLifeNorm;
varying float vSeed;
varying float vMode;

void main() {
  float mode = aTiming.w;
  float startAt = mode < 0.5 ? aTiming.x : (uDissolveStart + aTiming.x);
  float age = uElapsed - startAt;
  float dur = aTiming.y;

  if (age < 0.0 || age > dur) {
    vLifeNorm = -1.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  float norm = age / dur;
  vLifeNorm = norm;
  vSeed = aSeed;
  vMode = mode;

  vec3 pos = position;
  if (mode < 0.5) {
    // High-speed 3D radial + forward spark burst on Z slam
    float drag = 1.0 - exp(-age * 2.4);
    pos += aVelocity * drag * (0.72 + uIsSuper * 0.25);
    pos.y -= 0.45 * age * age;
  } else {
    // Organic swirling upward ember vortex during Z burn-away dissolution
    float sway = sin(age * 4.8 + aSeed * 12.56) * 0.22;
    pos.x += aVelocity.x * age + sway * norm;
    pos.y += aVelocity.y * age + 0.55 * age * age;
    pos.z += aVelocity.z * age + cos(age * 3.6 + aSeed * 9.42) * 0.18;
  }

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPos;
  float sizeEnv = sin(min(1.0, norm * 7.0) * 1.57079) * (1.0 - norm * 0.65);
  gl_PointSize = clamp((aTiming.z * sizeEnv * uPixelRatio * 48.0) / max(0.8, -mvPos.z), 1.0, 44.0);
}
`;

const EMBER_FRAG = /* glsl */ `
precision highp float;
uniform float uIsRainbow;
uniform vec3 uColorA;
uniform vec3 uColorB;

varying float vLifeNorm;
varying float vSeed;
varying float vMode;

vec3 rainbowSpectrum(float t) {
  return 0.52 + 0.48 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
}

void main() {
  if (vLifeNorm < 0.0) discard;

  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p);
  if (d > 1.0) discard;

  // Crisp glowing plasma diamond-core + soft halo
  float diamond = 1.0 - smoothstep(0.0, 0.72, abs(p.x) + abs(p.y));
  float halo = exp(-d * d * 4.5);
  float core = exp(-d * d * 18.0);

  vec3 base = uIsRainbow > 0.5
    ? rainbowSpectrum(vSeed + vLifeNorm * 0.5)
    : mix(uColorA, uColorB, fract(vSeed * 7.13));

  vec3 col = base * (halo * 0.95 + diamond * 0.75) + vec3(1.55) * core * 0.9;
  float env = pow(1.0 - vLifeNorm, 1.35) * (0.72 + 0.28 * sin(vLifeNorm * 28.0 + vSeed * 20.0));
  float alpha = clamp((halo * 0.85 + core * 0.6) * env, 0.0, 1.0);
  if (alpha < 0.01) discard;

  gl_FragColor = vec4(col * alpha, alpha);
}
`;

// ============================================================================
// ZZZ FINISHER MONUMENT CONTROLLER (Mounted inside RiderSignatureFX)
// ============================================================================

interface GlyphSlot {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  shockMesh: THREE.Mesh;
  shockMat: THREE.ShaderMaterial;
  slashMesh: THREE.Mesh;
  slashMat: THREE.ShaderMaterial;
  appearAt: number;
  baseX: number;
  baseY: number;
  baseScale: number;
  baseRotZ: number;
  ignited: boolean;
}

const MAX_GPU_EMBERS = 840;

export class ZzzFinisherFX {
  public readonly root = new THREE.Group();

  private readonly planeGeo = new THREE.PlaneGeometry(1, 1);
  private readonly starburstMesh: THREE.Mesh;
  private readonly starburstMat: THREE.ShaderMaterial;
  private readonly glyphs: GlyphSlot[] = [];

  private readonly emberGeo = new THREE.BufferGeometry();
  private readonly emberMat: THREE.ShaderMaterial;
  private readonly emberPoints: THREE.Points;
  private readonly emberPosAttr: THREE.BufferAttribute;
  private readonly emberVelAttr: THREE.BufferAttribute;
  private readonly emberTimeAttr: THREE.BufferAttribute;
  private readonly emberSeedAttr: THREE.BufferAttribute;

  private active = false;
  private elapsed = 0;
  private audioEndSec = 9.75;
  private dissolveStartSec = 7.8;
  private isSuper = false;
  private impactPulse = 0;
  private dimBoost = 0;

  // Reusable scratch vectors (zero per-frame GC)
  private readonly forwardVec = new THREE.Vector3();

  constructor() {
    this.root.visible = false;

    const zTex = getZChannelTexture();

    // Backdrop volumetric starburst + anamorphic cinema lens flare
    this.starburstMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uAudioOverall: { value: 0 },
        uIsRainbow: { value: 0 },
        uColorA: { value: new THREE.Color('#ff2438') },
        uColorB: { value: new THREE.Color('#ff7050') },
      },
      vertexShader: Z_GLYPH_VERT,
      fragmentShader: STARBURST_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    this.starburstMesh = new THREE.Mesh(this.planeGeo, this.starburstMat);
    this.starburstMesh.position.set(0, 0.04, -0.32);
    this.starburstMesh.scale.set(4.8, 2.9, 1);
    this.starburstMesh.frustumCulled = false;
    this.starburstMesh.renderOrder = 36;
    this.root.add(this.starburstMesh);

    // Three staggered TV-accurate Z1 -> Z2 -> Z3 slots
    const layout = [
      { x: -1.04, y: -0.09, scale: 1.24, rotZ: 0.075 },
      { x: 0.02, y: 0.02, scale: 1.38, rotZ: 0.062 },
      { x: 1.12, y: 0.13, scale: 1.54, rotZ: 0.048 },
    ];

    layout.forEach((cfg, idx) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTex: { value: zTex },
          uTime: { value: 0 },
          uLocalAge: { value: 0 },
          uDissolve: { value: 0 },
          uAudioBass: { value: 0 },
          uAudioMid: { value: 0 },
          uIsSuper: { value: 0 },
          uGlyphIndex: { value: idx },
          uStyleMode: { value: 0 },
          uColorA: { value: new THREE.Color('#ff2438') },
          uColorB: { value: new THREE.Color('#ff7050') },
        },
        vertexShader: Z_GLYPH_VERT,
        fragmentShader: Z_GLYPH_FRAG,
        transparent: true,
        blending: THREE.NormalBlending,
        depthWrite: false,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(this.planeGeo, mat);
      mesh.position.set(cfg.x, cfg.y, 0.04 * idx);
      mesh.scale.setScalar(cfg.scale);
      mesh.rotation.z = cfg.rotZ;
      mesh.frustumCulled = false;
      mesh.renderOrder = 40 + idx;
      mesh.visible = false;
      this.root.add(mesh);

      const shockMat = new THREE.ShaderMaterial({
        uniforms: {
          uProgress: { value: 0 },
          uTime: { value: 0 },
          uIsSuper: { value: 0 },
          uIsRainbow: { value: 0 },
          uColorA: { value: new THREE.Color('#ff2438') },
          uColorB: { value: new THREE.Color('#ff7050') },
        },
        vertexShader: Z_GLYPH_VERT,
        fragmentShader: SHOCKWAVE_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      });
      const shockMesh = new THREE.Mesh(this.planeGeo, shockMat);
      shockMesh.position.set(cfg.x, cfg.y, -0.14);
      shockMesh.scale.setScalar(2.65);
      shockMesh.frustumCulled = false;
      shockMesh.renderOrder = 37;
      shockMesh.visible = false;
      this.root.add(shockMesh);

      const slashMat = new THREE.ShaderMaterial({
        uniforms: {
          uProgress: { value: 0 },
          uColorA: { value: new THREE.Color('#ff2438') },
          uColorB: { value: new THREE.Color('#ffffff') },
        },
        vertexShader: Z_GLYPH_VERT,
        fragmentShader: SLASH_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      });
      const slashMesh = new THREE.Mesh(this.planeGeo, slashMat);
      slashMesh.position.set(cfg.x, cfg.y, 0.16);
      slashMesh.scale.set(2.9, 1.35, 1);
      slashMesh.rotation.z = idx % 2 === 0 ? -0.52 : 0.44;
      slashMesh.frustumCulled = false;
      slashMesh.renderOrder = 44;
      slashMesh.visible = false;
      this.root.add(slashMesh);

      this.glyphs.push({
        mesh,
        mat,
        shockMesh,
        shockMat,
        slashMesh,
        slashMat,
        appearAt: 5.3 + idx * 0.36,
        baseX: cfg.x,
        baseY: cfg.y,
        baseScale: cfg.scale,
        baseRotZ: cfg.rotZ,
        ignited: false,
      });
    });

    // GPU Point-Sprite Ember & Spark Fountain
    this.emberPosAttr = new THREE.BufferAttribute(new Float32Array(MAX_GPU_EMBERS * 3), 3);
    this.emberVelAttr = new THREE.BufferAttribute(new Float32Array(MAX_GPU_EMBERS * 3), 3);
    this.emberTimeAttr = new THREE.BufferAttribute(new Float32Array(MAX_GPU_EMBERS * 4), 4);
    this.emberSeedAttr = new THREE.BufferAttribute(new Float32Array(MAX_GPU_EMBERS), 1);

    this.emberGeo.setAttribute('position', this.emberPosAttr);
    this.emberGeo.setAttribute('aVelocity', this.emberVelAttr);
    this.emberGeo.setAttribute('aTiming', this.emberTimeAttr);
    this.emberGeo.setAttribute('aSeed', this.emberSeedAttr);
    this.emberGeo.setDrawRange(0, MAX_GPU_EMBERS);

    this.emberMat = new THREE.ShaderMaterial({
      uniforms: {
        uElapsed: { value: 0 },
        uDissolveStart: { value: 7.8 },
        uIsSuper: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uIsRainbow: { value: 0 },
        uColorA: { value: new THREE.Color('#ff2438') },
        uColorB: { value: new THREE.Color('#ffbe24') },
      },
      vertexShader: EMBER_VERT,
      fragmentShader: EMBER_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    this.emberPoints = new THREE.Points(this.emberGeo, this.emberMat);
    this.emberPoints.frustumCulled = false;
    this.emberPoints.renderOrder = 45;
    this.root.add(this.emberPoints);
  }

  public getImpactBoost(): number {
    return this.impactPulse;
  }

  public getDimBoost(): number {
    return this.dimBoost;
  }

  private resolveStyleMode(archetype: RiderVfxArchetype, capsem: CapsemItem): number {
    if (archetype === 'zeztz_plasma') return 1;
    if (archetype === 'zeztz_catastrom') return 2;
    if (archetype === 'zeztz_exdream' || capsem.rainbowLed) return 3;
    if (archetype === 'nox_shadow' || capsem.id === 'darkness') return 4;
    return 0;
  }

  private populateGpuEmbers(): void {
    const contour = getZContourPoints();
    const posArr = this.emberPosAttr.array as Float32Array;
    const velArr = this.emberVelAttr.array as Float32Array;
    const timeArr = this.emberTimeAttr.array as Float32Array;
    const seedArr = this.emberSeedAttr.array as Float32Array;

    const totalCount = this.isSuper ? MAX_GPU_EMBERS : 560;
    const burstCount = Math.floor(totalCount * 0.42);
    const dissolveCount = totalCount - burstCount;
    const dissolveWindow = Math.max(0.75, this.audioEndSec - this.dissolveStartSec);

    // 1. Ignition burst sparks (distributed across Z1, Z2, Z3)
    for (let i = 0; i < burstCount; i++) {
      const gIdx = i % 3;
      const g = this.glyphs[gIdx];
      const pt = contour[Math.floor(Math.random() * contour.length)];
      const px = g.baseX + pt.x * g.baseScale;
      const py = g.baseY + pt.y * g.baseScale;
      const pz = (Math.random() - 0.5) * 0.2;

      const ang = Math.atan2(pt.y, pt.x) + (Math.random() - 0.5) * 0.9;
      const spd = 1.1 + Math.random() * 2.8;

      posArr[i * 3] = px;
      posArr[i * 3 + 1] = py;
      posArr[i * 3 + 2] = pz;

      velArr[i * 3] = Math.cos(ang) * spd;
      velArr[i * 3 + 1] = Math.sin(ang) * spd + 0.35;
      velArr[i * 3 + 2] = 0.65 + Math.random() * 2.2; // flies outward toward camera!

      timeArr[i * 4] = g.appearAt + Math.random() * 0.08;
      timeArr[i * 4 + 1] = 0.52 + Math.random() * 0.65;
      timeArr[i * 4 + 2] = 0.65 + Math.random() * 1.35;
      timeArr[i * 4 + 3] = 0; // burst mode

      seedArr[i] = Math.random();
    }

    // 2. Dissolution rising embers (eroding organically from Z contours)
    for (let j = 0; j < dissolveCount; j++) {
      const i = burstCount + j;
      const gIdx = j % 3;
      const g = this.glyphs[gIdx];
      const pt = contour[Math.floor(Math.random() * contour.length)];
      const px = g.baseX + pt.x * g.baseScale;
      const py = g.baseY + pt.y * g.baseScale;

      posArr[i * 3] = px;
      posArr[i * 3 + 1] = py;
      posArr[i * 3 + 2] = (Math.random() - 0.5) * 0.16;

      velArr[i * 3] = (Math.random() - 0.5) * 0.55;
      velArr[i * 3 + 1] = 0.45 + Math.random() * 1.15;
      velArr[i * 3 + 2] = (Math.random() - 0.5) * 0.45;

      // Bottom-to-top staggered release matching GLSL fBm erosion
      const bottomFrac = THREE.MathUtils.clamp(0.5 - pt.y, 0, 1);
      const delay = bottomFrac * dissolveWindow * 0.45 + Math.random() * 0.22;
      const life = Math.max(0.35, Math.min(dissolveWindow - delay, 0.75 + Math.random() * 0.85));

      timeArr[i * 4] = delay;
      timeArr[i * 4 + 1] = life;
      timeArr[i * 4 + 2] = 0.55 + Math.random() * 1.1;
      timeArr[i * 4 + 3] = 1; // dissolve mode

      seedArr[i] = Math.random();
    }

    this.emberPosAttr.needsUpdate = true;
    this.emberVelAttr.needsUpdate = true;
    this.emberTimeAttr.needsUpdate = true;
    this.emberSeedAttr.needsUpdate = true;
    this.emberGeo.setDrawRange(0, totalCount);
  }

  public trigger(capsem: CapsemItem, isSuper: boolean): void {
    const archetype = resolveRiderVfxArchetype(capsem);
    const styleMode = this.resolveStyleMode(archetype, capsem);
    const isRainbow = styleMode === 3 ? 1 : 0;

    this.active = true;
    this.elapsed = 0;
    this.isSuper = isSuper;
    this.impactPulse = 0;
    this.dimBoost = 0;

    // Default timing matching FinisherScreenFXOverlay (refined immediately by syncAudioDuration)
    this.audioEndSec = isSuper ? 12.0 : 9.75;
    const cueStart = this.audioEndSec - 4.45;
    this.dissolveStartSec = this.audioEndSec - 1.95;

    const colA = new THREE.Color(capsem.ledColor);
    const colB = new THREE.Color(capsem.accentColor);

    this.starburstMat.uniforms.uColorA.value.copy(colA);
    this.starburstMat.uniforms.uColorB.value.copy(colB);
    this.starburstMat.uniforms.uIsRainbow.value = isRainbow;
    this.starburstMat.uniforms.uIntensity.value = 0;

    this.emberMat.uniforms.uColorA.value.copy(colA);
    this.emberMat.uniforms.uColorB.value.copy(colB);
    this.emberMat.uniforms.uIsRainbow.value = isRainbow;
    this.emberMat.uniforms.uIsSuper.value = isSuper ? 1 : 0;
    this.emberMat.uniforms.uDissolveStart.value = this.dissolveStartSec;

    this.glyphs.forEach((g, idx) => {
      g.appearAt = cueStart + idx * 0.36;
      g.ignited = false;
      g.mesh.visible = false;
      g.shockMesh.visible = false;
      g.slashMesh.visible = false;

      g.mat.uniforms.uColorA.value.copy(colA);
      g.mat.uniforms.uColorB.value.copy(colB);
      g.mat.uniforms.uStyleMode.value = styleMode;
      g.mat.uniforms.uIsSuper.value = isSuper ? 1 : 0;
      g.mat.uniforms.uDissolve.value = 0;

      g.shockMat.uniforms.uColorA.value.copy(colA);
      g.shockMat.uniforms.uColorB.value.copy(colB);
      g.shockMat.uniforms.uIsSuper.value = isSuper ? 1 : 0;
      g.shockMat.uniforms.uIsRainbow.value = isRainbow;

      g.slashMat.uniforms.uColorA.value.copy(colA);
      g.slashMat.uniforms.uColorB.value.copy(colB);
    });

    this.populateGpuEmbers();
    this.root.visible = true;
  }

  public syncAudioDuration(totalDurationSec: number): void {
    if (!this.active || !totalDurationSec || totalDurationSec <= 0.5) return;

    const exactEnd = this.elapsed + totalDurationSec;
    const cueStart = totalDurationSec >= 6.0 ? Math.max(0.4, exactEnd - 4.45) : Math.max(0.35, exactEnd * 0.35);
    const stepSec = totalDurationSec >= 6.0 ? 0.36 : Math.min(0.34, (exactEnd - cueStart) * 0.16);

    this.glyphs.forEach((g, idx) => {
      g.appearAt = cueStart + idx * stepSec;
    });

    const lastAppear = this.glyphs[this.glyphs.length - 1]?.appearAt ?? cueStart + 0.72;
    const dissolveDur = Math.min(2.05, Math.max(1.1, (exactEnd - lastAppear) * 0.52));
    this.audioEndSec = exactEnd;
    this.dissolveStartSec = Math.max(lastAppear + 0.55, exactEnd - dissolveDur);
    this.emberMat.uniforms.uDissolveStart.value = this.dissolveStartSec;

    // Update GPU ember timing attributes to match exact audio duration
    this.populateGpuEmbers();
  }

  public onAudioEnded(): void {
    if (!this.active) return;
    if (this.audioEndSec > this.elapsed + 0.15) {
      this.audioEndSec = this.elapsed + 0.12;
    }
  }

  public cancel(): void {
    if (!this.active) return;
    this.dissolveStartSec = Math.min(this.dissolveStartSec, this.elapsed);
    this.audioEndSec = Math.min(this.audioEndSec, this.elapsed + 0.55);
  }

  public update(dt: number, camera: THREE.PerspectiveCamera, audio: AudioEnergy): void {
    this.impactPulse = Math.max(0, this.impactPulse - dt * 3.2);
    this.dimBoost = Math.max(0, this.dimBoost - dt * 1.8);

    if (!this.active) return;

    this.elapsed += dt;
    if (this.elapsed >= this.audioEndSec + 0.1) {
      this.active = false;
      this.root.visible = false;
      return;
    }

    // Lock the ZZZ monument cleanly in front of the live camera (auto-fit both desktop & portrait mobile!)
    const dist = 3.85;
    camera.getWorldDirection(this.forwardVec);
    this.root.position.copy(camera.position).addScaledVector(this.forwardVec, dist);
    this.root.quaternion.copy(camera.quaternion);

    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
    const visW = visH * Math.max(camera.aspect, 0.4);
    const fitScale = Math.min(visW / 3.95, visH / 2.65);
    this.root.scale.setScalar(fitScale);

    const dissolveDur = Math.max(0.65, this.audioEndSec - this.dissolveStartSec);
    const isDissolving = this.elapsed >= this.dissolveStartSec;
    const dissolveNorm = isDissolving ? THREE.MathUtils.clamp((this.elapsed - this.dissolveStartSec) / dissolveDur, 0, 1) : 0;

    let appearedCount = 0;

    for (let idx = 0; idx < this.glyphs.length; idx++) {
      const g = this.glyphs[idx];

      // Pre-ignition diagonal razor slash (fires 0.07s before the Z slams in!)
      const slashAge = this.elapsed - (g.appearAt - 0.07);
      if (slashAge >= 0 && slashAge < 0.32) {
        g.slashMesh.visible = true;
        g.slashMat.uniforms.uProgress.value = slashAge / 0.32;
      } else {
        g.slashMesh.visible = false;
      }

      if (this.elapsed < g.appearAt) {
        g.mesh.visible = false;
        g.shockMesh.visible = false;
        continue;
      }

      appearedCount++;
      const localAge = this.elapsed - g.appearAt;

      if (!g.ignited) {
        g.ignited = true;
        // Escalating impact punch on Z1 -> Z2 -> Z3!
        const punch = (0.72 + idx * 0.18) * (this.isSuper ? 1.25 : 1.0);
        this.impactPulse = Math.max(this.impactPulse, punch);
      }

      // 3D Slam-In Physics: rockets forward from deep Z into focal plane with damped spring overshoot!
      const slamNorm = Math.min(1, localAge / 0.22);
      const slamEase = 1 - Math.pow(1 - slamNorm, 3.2);
      const spring = Math.sin(slamNorm * Math.PI * 1.5) * Math.exp(-slamNorm * 4.5) * 0.14;
      const slamZ = THREE.MathUtils.lerp(2.1, 0.04 * idx, slamEase);
      const slamScale = g.baseScale * (1.42 - 0.42 * slamEase + spring) * (1 + audio.bass * 0.065);

      const shakeAmp = (localAge < 0.25 ? (1 - localAge / 0.25) * 0.07 : 0) + (!isDissolving ? audio.bass * 0.025 : 0);
      const jx = (Math.random() - 0.5) * shakeAmp;
      const jy = (Math.random() - 0.5) * shakeAmp;
      const liftY = isDissolving ? dissolveNorm * 0.26 : 0;

      g.mesh.visible = dissolveNorm < 0.98;
      g.mesh.position.set(g.baseX + jx, g.baseY + jy + liftY, slamZ);
      g.mesh.scale.setScalar(slamScale);
      g.mesh.rotation.set(
        (1 - slamEase) * (idx === 1 ? -0.35 : 0.28),
        (1 - slamEase) * (idx === 0 ? 0.42 : idx === 2 ? -0.42 : 0.18),
        g.baseRotZ + (1 - slamEase) * (idx % 2 === 0 ? -0.22 : 0.22)
      );

      g.mat.uniforms.uTime.value = this.elapsed;
      g.mat.uniforms.uLocalAge.value = localAge;
      g.mat.uniforms.uDissolve.value = dissolveNorm;
      g.mat.uniforms.uAudioBass.value = audio.bass;
      g.mat.uniforms.uAudioMid.value = audio.mid;

      // Expanding GLSL Chromatic Shockwave Ring (0 -> 0.78s)
      const shockDur = this.isSuper ? 0.88 : 0.72;
      if (localAge < shockDur) {
        g.shockMesh.visible = true;
        g.shockMat.uniforms.uProgress.value = localAge / shockDur;
        g.shockMat.uniforms.uTime.value = this.elapsed;
        const shockScale = (2.35 + idx * 0.28) * (this.isSuper ? 1.18 : 1.0);
        g.shockMesh.scale.setScalar(shockScale);
      } else {
        g.shockMesh.visible = false;
      }
    }

    // Starburst backdrop & dramatic scene dimming while ZZZ monument is blazing
    if (appearedCount > 0) {
      const frac = appearedCount / 3;
      const fadeOut = isDissolving ? Math.max(0, 1 - Math.pow(dissolveNorm, 1.3)) : 1;
      const intensity = frac * fadeOut * (0.45 + audio.overall * 0.24 + (this.isSuper ? 0.14 : 0));
      this.starburstMesh.visible = intensity > 0.01;
      this.starburstMat.uniforms.uTime.value = this.elapsed;
      this.starburstMat.uniforms.uIntensity.value = intensity;
      this.starburstMat.uniforms.uAudioOverall.value = audio.overall;
      this.dimBoost = Math.max(this.dimBoost, frac * fadeOut * 0.72);
    } else {
      this.starburstMesh.visible = false;
    }

    // Update GPU point-sprite embers
    this.emberMat.uniforms.uElapsed.value = this.elapsed;
    this.emberPoints.visible = appearedCount > 0;
  }

  public dispose(): void {
    this.planeGeo.dispose();
    this.starburstMat.dispose();
    this.emberGeo.dispose();
    this.emberMat.dispose();
    for (const g of this.glyphs) {
      g.mat.dispose();
      g.shockMat.dispose();
      g.slashMat.dispose();
    }
  }
}
