import * as THREE from 'three';

export type ExdreamBurstMode = 'ability' | 'henshin' | 'finisher' | 'superFinisher';

// ============================================================================
// SHARED GLSL OPTICAL PRISM & AURORA SHADER LIBRARY
// - Physically-inspired thin-film optical interference (iridescentSpectrum)
// - Smooth 2D/3D fBm + Voronoi Diamond Caustics (refraction filaments)
// - Imperial Champagne-Gold + Opal Cyan + Pearl Violet + Rose Prism palette
// ============================================================================
const GLSL_PRISM_COMMON = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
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

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise2(p);
    p = rot * p * 2.04 + vec2(19.3, 27.9);
    a *= 0.5;
  }
  return v;
}

// Voronoi caustic ridges (sharp refractive light filaments like sunlight through cut diamond)
float causticVoronoi(vec2 x, float t) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float md1 = 8.0;
  float md2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      o = 0.5 + 0.42 * sin(t + 6.2831 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md1) {
        md2 = md1;
        md1 = d;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }
  return sqrt(md2) - sqrt(md1);
}

// Cosine spectral thin-film iridescence tuned to Ex-Dream luxury palette:
// Champagne Gold -> Opal Cyan -> Dream Azure -> Pearl Violet -> Rose Prism
vec3 iridescentSpectrum(float t) {
  vec3 a = vec3(0.62, 0.58, 0.66);
  vec3 b = vec3(0.38, 0.36, 0.36);
  vec3 c = vec3(1.0, 1.0, 1.0);
  vec3 d = vec3(0.06, 0.34, 0.62); // shifted phase for gold-cyan-violet harmony
  vec3 spec = a + b * cos(6.28318 * (c * t + d));
  // Subtle champagne-gold warmth anchor so Ex-Dream feels regal rather than harsh neon
  vec3 gold = vec3(1.08, 0.88, 0.46);
  float goldWave = 0.5 + 0.5 * cos(6.28318 * (t - 0.08));
  return mix(spec, gold, goldWave * 0.36);
}
`;

// ============================================================================
// SHADER 1: CELESTIAL DREAM-HORIZON AURORA VEIL & DIAMOND CAUSTIC FIELD
// ============================================================================
const AURORA_VERT = /* glsl */ `
uniform float uTime;
uniform float uProgress;
varying vec2 vUv;
varying float vRadial;

void main() {
  vUv = uv;
  vec2 p = uv * 2.0 - 1.0;
  vRadial = length(p);

  vec3 pos = position;
  // Gentle ethereal silk-curtain undulation
  float wave = sin(uv.x * 5.2 + uTime * 1.45) * cos(uv.y * 3.4 - uTime * 1.1);
  pos.z += wave * 0.32 * sin(clamp(uProgress, 0.0, 1.0) * 3.14159);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const AURORA_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform float uIntensity;
uniform float uSeed;
varying vec2 vUv;
varying float vRadial;

${GLSL_PRISM_COMMON}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);

  // Soft organic radial halo aperture (zero hard rectangular boundaries)
  float edgeNoise = fbm2(vUv * 4.0 + vec2(uSeed, uTime * 0.14));
  float mask = 1.0 - smoothstep(0.42, 0.98, r + (edgeNoise - 0.5) * 0.24);
  if (mask <= 0.004) discard;

  float env = smoothstep(0.0, 0.22, uProgress) * (1.0 - smoothstep(0.70, 1.0, uProgress));
  float expand = smoothstep(0.0, 0.38, uProgress) * 1.15;
  float reach = 1.0 - smoothstep(0.0, max(0.1, expand), r + (edgeNoise - 0.5) * 0.18);

  // 1. Flowing Celestial Silk Aurora Curtains (layered vertical shimmering light folds)
  vec2 auUv = vec2(vUv.x * 3.8 + uSeed, vUv.y * 1.6);
  float warp = fbm2(auUv * 1.4 + vec2(uTime * 0.28, -uTime * 0.16));
  float curtainA = sin(auUv.x * 4.5 + warp * 5.2 - uTime * 1.35) * 0.5 + 0.5;
  float curtainB = sin(auUv.x * 7.8 - warp * 4.1 + uTime * 1.85) * 0.5 + 0.5;
  float ribbon = pow(curtainA, 2.2) * 0.65 + pow(curtainB, 3.0) * 0.45;
  float verticalGlow = exp(-pow((vUv.y - 0.52 + (warp - 0.5) * 0.28) * 2.4, 2.0));
  float auroraBand = ribbon * verticalGlow;

  // 2. Diamond Prism Caustic Web (delicate refracting optical light filaments)
  float c1 = causticVoronoi(vUv * 6.5 + vec2(uTime * 0.18, -uTime * 0.12) + warp * 0.7, uTime * 1.3);
  float c2 = causticVoronoi(vUv * 10.5 - vec2(uTime * 0.22, uTime * 0.15) - warp * 0.5, uTime * 1.6);
  float causticLine = (1.0 - smoothstep(0.0, 0.095, c1)) * 0.62 + (1.0 - smoothstep(0.0, 0.075, c2)) * 0.42;

  // 3. Soft Dawn Horizon Radiance ("早安！超梦！" luminous golden-opal core glow)
  float dawnCore = exp(-r * r * 3.2) * (0.72 + 0.28 * sin(uTime * 4.2));

  // Combine deep cosmic dream indigo + iridescent aurora + champagne-gold caustic highlights
  vec3 dreamVoid = vec3(0.025, 0.036, 0.095);
  vec3 prismA = iridescentSpectrum(vUv.x * 0.75 + warp * 0.45 - uTime * 0.16);
  vec3 prismB = iridescentSpectrum(vUv.y * 0.85 - r * 0.55 + uTime * 0.22 + 0.35);
  vec3 champagne = vec3(1.42, 1.18, 0.62);
  vec3 pearlWhite = vec3(1.55, 1.52, 1.62);

  vec3 col = dreamVoid * 0.75;
  col += prismA * auroraBand * 1.32;
  col += mix(prismB, pearlWhite, 0.45) * causticLine * (0.45 + 0.55 * dawnCore) * 0.95;
  col += mix(champagne, prismB, 0.38) * dawnCore * 0.82;

  float alpha = mask * env * reach * clamp(0.46 + auroraBand * 0.42 + causticLine * 0.25 + dawnCore * 0.3, 0.0, 0.86);
  gl_FragColor = vec4(col * (0.88 + 0.22 * uIntensity), alpha);
}
`;

// ============================================================================
// SHADER 2: IMPERIAL CHAMPAGNE-GOLD & DIAMOND-CRYSTAL EX-DREAM WINGS
// ============================================================================
const EXDREAM_WING_VERT = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uProgress;
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec3 pos = position;

  // Majestic fluid angel-wing undulation anchored cleanly to the belt core (uv.x = 0)
  float span = pow(uv.x, 1.2);
  float glide = sin(uv.x * 4.2 - uTime * 3.6 + uSeed * 6.2831) * 0.16;
  float shimmer = cos(uv.x * 9.5 - uTime * 6.0 + uv.y * 3.0) * 0.045;
  // Unfurl spread lift from 0 -> 0.32
  float spread = smoothstep(0.0, 0.34, uProgress);

  pos += normal * (glide + shimmer) * span;
  pos.y += (0.18 * spread + glide * 0.35) * span;

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const EXDREAM_WING_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uProgress;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

${GLSL_PRISM_COMMON}

void main() {
  // Distance from central golden wing spine (0 = spine, 1 = feather rim)
  float edgeDist = abs(vUv.y - 0.5) * 2.0;

  // Smooth crystalline unfurl from root -> tip, then graceful stardust dissolution at end
  float unfurl = smoothstep(0.0, 0.28, uProgress);
  float noise = fbm2(vec2(vUv.x * 5.0 - uTime * 1.4 + uSeed, vUv.y * 4.0 + uSeed * 1.7));
  float tipCut = 1.0 - smoothstep(unfurl * 0.78, unfurl * 1.08 + 0.02, vUv.x + (noise - 0.5) * 0.14);
  float rootSoft = smoothstep(0.0, 0.08, vUv.x);
  float dissolve = 1.0 - smoothstep(0.66, 1.0, uProgress + (noise - 0.5) * 0.24);

  // Sculpted crystalline pinion silhouette (sharp diamond-beveled feather outline!)
  float taper = mix(0.96, 0.16, pow(vUv.x, 1.25));
  float featherMask = smoothstep(taper + 0.08, taper - 0.18, edgeDist + (noise - 0.5) * 0.12);
  float alpha = tipCut * rootSoft * featherMask * dissolve;
  if (alpha <= 0.01) discard;

  // Faceted diamond-crystal chevron internal pattern (matches Ex-Dream diamond wing LEDs!)
  vec2 facetUv = vec2(vUv.x * 9.5 - uTime * 1.85, abs(vUv.y - 0.5) * 6.0);
  float diamondGrid = abs(fract(facetUv.x + facetUv.y) - 0.5) + abs(fract(facetUv.x - facetUv.y) - 0.5);
  float crystalFacet = smoothstep(0.42, 0.92, diamondGrid);
  float facetShimmer = smoothstep(0.82, 0.98, diamondGrid);

  // View-dependent thin-film iridescence (soap-bubble / opal diamond optical dispersion!)
  float ndotv = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
  float fresnel = pow(1.0 - ndotv, 2.2);
  vec3 prismCol = iridescentSpectrum(vUv.x * 0.85 + fresnel * 0.65 - uTime * 0.32 + uSeed * 0.15);

  // Imperial brushed champagne-gold spine & outer filigree border
  float spineGold = exp(-edgeDist * edgeDist * 14.0) * (1.0 - vUv.x * 0.35);
  float rimGold = smoothstep(taper - 0.24, taper - 0.04, edgeDist) * (1.0 - smoothstep(taper - 0.02, taper + 0.08, edgeDist));
  vec3 goldCol = vec3(1.58, 1.24, 0.52);
  vec3 whiteCore = vec3(1.85, 1.80, 1.72);

  // Traveling luminous energy pulse racing from core out to wingtips
  float wavePulse = exp(-pow(fract(vUv.x * 1.4 - uTime * 0.95 + uSeed * 0.2) - 0.25, 2.0) * 32.0);

  vec3 col = mix(prismCol * 1.15, whiteCore, crystalFacet * 0.35);
  col += prismCol * facetShimmer * 0.85;
  col = mix(col, goldCol, clamp(spineGold * 0.88 + rimGold * 0.78, 0.0, 1.0));
  col += whiteCore * (spineGold * 0.55 + wavePulse * 0.48 + fresnel * 0.52);

  // Translucent opal crystal body with luminous gold edges
  float crystalOpacity = clamp(0.42 + spineGold * 0.52 + rimGold * 0.45 + fresnel * 0.38, 0.0, 0.94);
  gl_FragColor = vec4(col * (0.92 + 0.22 * uIntensity), alpha * crystalOpacity);
}
`;

// ============================================================================
// SHADER 3: 3D THIN-FILM IRIDESCENT SHOCK-BUBBLE & OPTICAL REFRACTION HALO
// ============================================================================
const PRISM_DOME_VERT = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vViewDir;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const PRISM_DOME_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform float uIntensity;
varying vec3 vWorldNormal;
varying vec3 vViewDir;
varying vec2 vUv;

${GLSL_PRISM_COMMON}

void main() {
  float ndotv = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
  float fresnel = pow(1.0 - ndotv, 2.6);
  float rimSharp = pow(1.0 - ndotv, 5.5);

  // Soap-bubble thin-film chromatic dispersion shifted by caustic noise
  float caustic = causticVoronoi(vUv * 8.0 + vec2(uTime * 0.4, -uTime * 0.3), uTime * 1.8);
  float causticGlow = (1.0 - smoothstep(0.0, 0.14, caustic)) * 0.65;

  vec3 irid = iridescentSpectrum(fresnel * 1.4 + vUv.x * 0.5 - uTime * 0.45 + caustic * 0.25);
  vec3 goldRim = vec3(1.65, 1.38, 0.72);
  vec3 col = mix(irid * 1.35, goldRim, rimSharp * 0.55) + vec3(1.5, 1.52, 1.65) * causticGlow * fresnel;

  float env = smoothstep(0.0, 0.12, uProgress) * (1.0 - smoothstep(0.45, 1.0, uProgress));
  float alpha = clamp((fresnel * 0.85 + causticGlow * 0.28) * env * uIntensity, 0.0, 0.92);
  if (alpha <= 0.005) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

// ============================================================================
// SHADER 4: OPTICAL PRISM RING / GOLDEN ASTROLABE HALO
// ============================================================================
const PRISM_RING_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const PRISM_RING_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform float uSeed;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

${GLSL_PRISM_COMMON}

void main() {
  float env = smoothstep(0.0, 0.16, uProgress) * (1.0 - smoothstep(0.68, 1.0, uProgress));
  if (env <= 0.005) discard;

  // Flowing prismatic light ribbon + precision champagne-gold filigree dashes around ring circumference
  float ang = vUv.x * 6.2831853;
  float sweep = 0.55 + 0.45 * sin(ang * 3.0 - uTime * 4.5 + uSeed * 6.28);
  float tick = smoothstep(0.86, 0.98, abs(sin(ang * 18.0 + uTime * 1.2)));
  float fresnel = pow(1.0 - abs(dot(normalize(vWorldNormal), normalize(vViewDir))), 1.6);

  vec3 prism = iridescentSpectrum(vUv.x * 1.5 - uTime * 0.42 + uSeed);
  vec3 gold = vec3(1.62, 1.32, 0.58);
  vec3 col = mix(prism * 1.35, gold, 0.35 + tick * 0.55) + vec3(1.6, 1.6, 1.7) * fresnel * 0.45;

  float alpha = env * clamp(0.45 + sweep * 0.4 + tick * 0.3, 0.0, 0.95) * uIntensity;
  gl_FragColor = vec4(col, alpha);
}
`;

// ============================================================================
// SHADER 5: CUT DIAMOND DISPERSION CRYSTALS (RGB Chromatic Fresnel Facets)
// ============================================================================
const DIAMOND_VERT = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vViewDir;
varying vec3 vLocalPos;

void main() {
  vLocalPos = position;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const DIAMOND_FRAG = /* glsl */ `
uniform float uTime;
uniform float uLife;
uniform float uSeed;
varying vec3 vWorldNormal;
varying vec3 vViewDir;
varying vec3 vLocalPos;

${GLSL_PRISM_COMMON}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(vViewDir);
  float ndotv = max(0.0, abs(dot(N, V)));

  // Split RGB chromatic Fresnel dispersion (real diamond fire!)
  float fresR = pow(1.0 - ndotv, 1.8);
  float fresG = pow(1.0 - ndotv, 2.35);
  float fresB = pow(1.0 - ndotv, 3.0);

  // Dual specular studio reflections catching razor-sharp diamond facets
  vec3 L1 = normalize(vec3(0.55, 0.82, 0.65));
  vec3 L2 = normalize(vec3(-0.7, -0.35, 0.55));
  float spec1 = pow(max(0.0, dot(reflect(-L1, N), V)), 28.0);
  float spec2 = pow(max(0.0, dot(reflect(-L2, N), V)), 18.0);

  vec3 spectralFire = iridescentSpectrum(ndotv * 1.25 + uSeed + uTime * 0.45);
  vec3 dispCol = vec3(fresR, fresG, fresB) * 1.45;
  vec3 crystalBase = mix(vec3(0.18, 0.24, 0.36), spectralFire * 1.25, 0.72);
  vec3 col = crystalBase + dispCol * spectralFire + vec3(2.2, 2.1, 1.85) * (spec1 * 1.25 + spec2 * 0.65);

  float env = smoothstep(0.0, 0.12, uLife) * (1.0 - smoothstep(0.68, 1.0, uLife));
  float alpha = env * clamp(0.48 + fresG * 0.5 + spec1 * 0.6, 0.0, 0.96);
  gl_FragColor = vec4(col, alpha);
}
`;

// ============================================================================
// SHADER 6: VOLUMETRIC MIRROR-BALL PRISM GOD-RAY SHAFTS
// ============================================================================
const BEAM_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const BEAM_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform float uHueOffset;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

${GLSL_PRISM_COMMON}

void main() {
  // Soft volumetric grazing fade so light cones NEVER show hard geometric side edges!
  float facing = abs(dot(normalize(vWorldNormal), normalize(vViewDir)));
  float softEdge = pow(facing, 1.85);

  // Smooth fade from mirror-ball origin -> long ethereal fade-out at far reach
  float rootSoft = smoothstep(0.0, 0.14, vUv.y);
  float tipFade = pow(1.0 - vUv.y, 1.65);
  float env = smoothstep(0.0, 0.18, uProgress) * (1.0 - smoothstep(0.68, 1.0, uProgress));

  float shimmer = 0.78 + 0.22 * sin(vUv.y * 8.0 - uTime * 4.5 + uHueOffset * 6.28);
  vec3 col = iridescentSpectrum(uHueOffset + vUv.y * 0.35 - uTime * 0.25);
  col = mix(col, vec3(1.55, 1.48, 1.32), (1.0 - vUv.y) * 0.45);

  float alpha = softEdge * rootSoft * tipFade * env * shimmer * 0.32 * uIntensity;
  if (alpha <= 0.004) discard;
  gl_FragColor = vec4(col * 1.25, alpha);
}
`;

// ============================================================================
// SHADER 7: CELESTIAL STARDUST & SOFT CIRCULAR BOKEH ORBS (Zero spiky stars!)
// ============================================================================
const STARDUST_VERT = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform float uPixelRatio;

attribute vec3 aVelocity;
attribute float aSeed;
attribute float aSize;
attribute float aLifeScale;

varying float vHue;
varying float vAlpha;
varying float vIsBokeh;

void main() {
  float localAge = clamp(uProgress * aLifeScale, 0.0, 1.0);
  float t = localAge * 2.25;

  // Weightless dreamlike helical ascent around the belt
  float orbitAng = t * (0.65 + fract(aSeed * 7.1) * 0.85) + aSeed * 6.2831;
  vec3 pos = position + aVelocity * t;
  pos.x += sin(orbitAng) * (0.45 + 0.65 * localAge);
  pos.z += cos(orbitAng) * (0.35 + 0.55 * localAge);
  pos.y += 0.55 * t * t * (0.3 + 0.7 * fract(aSeed * 11.3));

  vIsBokeh = step(0.68, fract(aSeed * 23.7));
  vHue = fract(aSeed + uTime * 0.18);
  float twinkle = 0.68 + 0.32 * sin(uTime * (6.0 + fract(aSeed * 13.0) * 10.0) + aSeed * 30.0);
  vAlpha = smoothstep(0.0, 0.12, localAge) * (1.0 - smoothstep(0.66, 1.0, localAge)) * twinkle;

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float bokehBoost = mix(1.0, 2.35, vIsBokeh);
  gl_PointSize = clamp((aSize * bokehBoost * uPixelRatio) / max(0.85, -mvPosition.z), 2.0, 56.0);
}
`;

const STARDUST_FRAG = /* glsl */ `
varying float vHue;
varying float vAlpha;
varying float vIsBokeh;

${GLSL_PRISM_COMMON}

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = length(c);
  if (r > 1.0) discard;

  vec3 spec = iridescentSpectrum(vHue);
  if (vIsBokeh > 0.5) {
    // Soft cinema lens circular bokeh disc with delicate luminous chromatic rim!
    float disc = smoothstep(1.0, 0.72, r) * 0.36;
    float rim = smoothstep(0.58, 0.84, r) * (1.0 - smoothstep(0.84, 1.0, r)) * 0.65;
    vec3 col = mix(spec, vec3(1.5, 1.42, 1.18), 0.35);
    gl_FragColor = vec4(col * 1.15, (disc + rim) * vAlpha * 0.72);
  } else {
    // Crisp glowing prism stardust mote
    float core = exp(-r * r * 6.0);
    float halo = pow(1.0 - r, 2.4) * 0.5;
    vec3 col = mix(spec * 1.35, vec3(1.8, 1.78, 1.72), core * 0.75);
    gl_FragColor = vec4(col, (core + halo) * vAlpha);
  }
}
`;

// ============================================================================
// PROCEDURAL GEOMETRY BUILDERS
// ============================================================================

/** Elongated cut-diamond crystal geometry (flat-shaded facets so every crystal face glints like a real jewel!) */
function createFacetedDiamondGeometry(): THREE.BufferGeometry {
  const base = new THREE.OctahedronGeometry(0.22, 0);
  base.scale(0.62, 1.48, 0.62);
  // Convert to non-indexed so every triangular diamond facet has crisp flat normal for authentic specular fire!
  const flatGeo = base.index ? base.toNonIndexed() : base;
  if (flatGeo !== base) base.dispose();
  flatGeo.computeVertexNormals();
  return flatGeo;
}

/** Sculpted 3D Imperial Ex-Dream Wing Pinion (arch-profiled crystal feather blade along a 3D curve) */
function createExdreamWingRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  rootWidth: number,
  midWidth: number,
  tipWidth: number,
  segments = 30
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const upRef = new THREE.Vector3(0, 0, 1);
  const tangent = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPoint(t, p);
    curve.getTangent(t, tangent).normalize();

    sideVec.crossVectors(tangent, upRef);
    if (sideVec.lengthSq() < 0.001) {
      sideVec.set(0, 1, 0);
    } else {
      sideVec.normalize();
    }

    const width =
      t < 0.38
        ? THREE.MathUtils.lerp(rootWidth, midWidth, Math.sin((t / 0.38) * (Math.PI / 2)))
        : THREE.MathUtils.lerp(midWidth, tipWidth, Math.pow((t - 0.38) / 0.62, 1.1));

    const halfW = width * 0.5;
    // Faceted crystal spine ridge protruding softly toward camera
    const ridgeZ = 0.2 * (1 - t * 0.6);

    positions.push(p.x + sideVec.x * halfW, p.y + sideVec.y * halfW, p.z + sideVec.z * halfW);
    uvs.push(t, 1.0);
    positions.push(p.x, p.y, p.z + ridgeZ);
    uvs.push(t, 0.5);
    positions.push(p.x - sideVec.x * halfW, p.y - sideVec.y * halfW, p.z - sideVec.z * halfW);
    uvs.push(t, 0.0);

    if (i < segments) {
      const row = i * 3;
      const next = (i + 1) * 3;
      indices.push(row, next, row + 1);
      indices.push(row + 1, next, next + 1);
      indices.push(row + 1, next + 1, row + 2);
      indices.push(row + 2, next + 1, next + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Concave celestial amphitheater plane curving gently around the Ex-Dream belt */
function createAuroraAmphitheaterGeo(width: number, height: number, curveDepth: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 44, 32);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const nx = x / (width * 0.5);
    pos.setZ(i, nx * nx * curveDepth);
  }
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// ACTIVE INSTANCE INTERFACES
// ============================================================================
interface ActiveShaderObj {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  age: number;
  duration: number;
  ownGeo: boolean;
  scaleFrom?: THREE.Vector3;
  scaleTo?: THREE.Vector3;
  rotVel?: THREE.Vector3;
}

interface ActiveDiamondCrystal {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  drag: number;
  orbitSpeed: number;
  age: number;
  duration: number;
}

interface ActiveBeamRig {
  group: THREE.Group;
  mats: THREE.ShaderMaterial[];
  age: number;
  duration: number;
  rotVel: THREE.Vector3;
}

interface ActiveStardust {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  age: number;
  duration: number;
}

// Module-scope reusable vector helpers (zero GC inside update loop)
const _tempColor = new THREE.Color();

// ============================================================================
// EX-DREAM FINAL FORM OPTICAL PRISM & AURORA VFX ENGINE
// ============================================================================
export class ExdreamPrismFX {
  public readonly root = new THREE.Group();

  private readonly shaderObjs: ActiveShaderObj[] = [];
  private readonly crystals: ActiveDiamondCrystal[] = [];
  private readonly beamRigs: ActiveBeamRig[] = [];
  private readonly stardusts: ActiveStardust[] = [];

  // Shared procedural geometries (allocated once)
  private readonly auroraVeilGeo = createAuroraAmphitheaterGeo(15.5, 11.2, 1.6);
  private readonly prismDomeGeo = new THREE.SphereGeometry(1.0, 36, 28);
  private readonly prismRingGeo = new THREE.TorusGeometry(2.35, 0.095, 14, 72);
  private readonly diamondGeo = createFacetedDiamondGeometry();
  private readonly beamConeGeo: THREE.BufferGeometry;

  // Dynamic iridescent mirror-ball fill light illuminating the Ex-Dream gold wings
  private readonly prismLight: THREE.PointLight;
  private lightEnergy = 0;
  private elapsed = 0;

  constructor() {
    // Tapered open beam cone pivoting from origin outward along +Y
    const cone = new THREE.CylinderGeometry(0.95, 0.08, 7.6, 16, 1, true);
    cone.translate(0, 3.8, 0);
    this.beamConeGeo = cone;

    this.prismLight = new THREE.PointLight('#ffe8a0', 0, 20, 1.45);
    this.prismLight.position.set(0, 0.5, 2.4);
    this.root.add(this.prismLight);
  }

  public trigger(mode: ExdreamBurstMode): void {
    const isSuper = mode === 'superFinisher';
    const isFinisher = mode === 'finisher' || isSuper;
    const isHenshin = mode === 'henshin';
    const intensity = isSuper ? 1.32 : isFinisher ? 1.12 : isHenshin ? 0.98 : 0.72;

    this.lightEnergy = Math.max(this.lightEnergy, intensity);

    if (mode === 'ability') {
      this.spawnPrismDome(0.0, 0.95, 0.7, 5.2, 0.85);
      this.spawnExdreamWings(3, 0.02, 1.18, 0.82);
      this.spawnPrismRing(0.0, 1.05, 0.8, 1.55, new THREE.Euler(0.35, 0.2, 0), new THREE.Vector3(0.4, 1.2, 0.8), 0.85);
      this.spawnDiamondCrystals(14, 0.04, 1.35, false);
      this.spawnStardust(110, 0.0, 1.65);
      return;
    }

    if (isHenshin) {
      // "早安！超梦！" Celestial Dream Dawn Transformation:
      // Aurora Horizon Veil + Mirror-Ball Volumetric God-Rays + Twin Optical Halos +
      // Majestic Imperial Champagne-Gold & Diamond Wings + Iridescent Crystal Dome + Cut Diamonds!
      this.spawnAuroraVeil(0.0, 2.05, 0.96);
      this.spawnMirrorBallRays(10, 0.04, 1.85, 0.88);
      this.spawnPrismRing(0.02, 1.72, 0.65, 1.72, new THREE.Euler(0.42, -0.25, 0.15), new THREE.Vector3(0.35, 1.35, 0.55), 0.92);
      this.spawnPrismRing(0.14, 1.62, 0.55, 1.98, new THREE.Euler(-0.48, 0.3, -0.2), new THREE.Vector3(-0.45, -1.15, 0.45), 0.82);
      this.spawnExdreamWings(5, 0.22, 1.78, 1.02);
      this.spawnPrismDome(0.42, 1.15, 0.55, 6.4, 0.95);
      this.spawnDiamondCrystals(26, 0.42, 1.75, false);
      this.spawnStardust(220, 0.02, 2.55);
      return;
    }

    // Finisher (Ex-Dream Grand Banish) / Super Finisher (Over Banish):
    // Full Celestial Symphony synchronized with 1.04s climax!
    const durScale = isSuper ? 1.22 : 1.0;
    this.spawnAuroraVeil(0.0, 2.55 * durScale, intensity);
    this.spawnMirrorBallRays(isSuper ? 14 : 11, 0.04, 2.35 * durScale, intensity);
    this.spawnPrismRing(0.0, 2.15 * durScale, 0.72, 1.85, new THREE.Euler(0.5, -0.2, 0.12), new THREE.Vector3(0.42, 1.5, 0.65), intensity);
    this.spawnPrismRing(0.12, 2.05 * durScale, 0.62, 2.2, new THREE.Euler(-0.55, 0.35, -0.18), new THREE.Vector3(-0.5, -1.35, 0.55), intensity * 0.9);
    if (isSuper) {
      this.spawnPrismRing(0.26, 2.15 * durScale, 0.55, 2.55, new THREE.Euler(0.18, 0.62, 0.4), new THREE.Vector3(0.6, 0.95, -0.85), intensity * 0.85);
    }
    this.spawnExdreamWings(isSuper ? 6 : 5, 0.18, 2.22 * durScale, intensity);
    // Wave 1: Initial awakening crystal shimmer
    this.spawnDiamondCrystals(isSuper ? 18 : 14, 0.22, 1.65, false);
    // Wave 2: 1.04s Grand Banish Iridescent Thin-Film Shock-Dome + Cut Diamond Dispersion Burst!
    this.spawnPrismDome(1.02, 1.28 * durScale, 0.65, isSuper ? 8.2 : 6.9, intensity);
    this.spawnDiamondCrystals(isSuper ? 40 : 28, 1.02, 1.95 * durScale, true);
    this.spawnStardust(isSuper ? 300 : 230, 0.02, 3.1 * durScale);
  }

  /** Layer 1: Concave celestial dawn aurora curtain & diamond caustic rift */
  private spawnAuroraVeil(delay: number, duration: number, intensity: number): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uIntensity: { value: intensity },
        uSeed: { value: Math.random() * 10 },
      },
      vertexShader: AURORA_VERT,
      fragmentShader: AURORA_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(this.auroraVeilGeo, mat);
    mesh.position.set(0, 0.1, -2.65);
    mesh.renderOrder = 15;
    mesh.visible = false;
    this.root.add(mesh);

    this.shaderObjs.push({
      mesh,
      geo: this.auroraVeilGeo,
      mat,
      age: -delay,
      duration,
      ownGeo: false,
      scaleFrom: new THREE.Vector3(0.9, 0.9, 1),
      scaleTo: new THREE.Vector3(1.14, 1.14, 1),
    });
  }

  /** Layer 2: Sculpted 3D Imperial Champagne-Gold & Faceted Diamond Crystal Wings */
  private spawnExdreamWings(pinionsPerSide: number, delay: number, duration: number, intensity: number): void {
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < pinionsPerSide; i++) {
        const t = i / Math.max(1, pinionsPerSide - 1);
        // Arching upper angel-wing span tapering gracefully down to lower tail pinions
        const span = 3.85 + (1 - Math.abs(t - 0.28)) * 2.75;
        const archY = 2.95 - t * 3.45;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.52, 0.3 - t * 0.42, -0.72),
          new THREE.Vector3(side * (span * 0.36), archY * 0.62 + 0.85, -1.18 - t * 0.16),
          new THREE.Vector3(side * (span * 0.74), archY * 0.96 + 0.42, -0.82 - t * 0.14),
          new THREE.Vector3(side * span, archY + 0.12, -0.18 - t * 0.22),
        ]);

        const rootW = 0.46 - t * 0.06;
        const midW = 0.98 - t * 0.14;
        const tipW = 0.1;
        const geo = createExdreamWingRibbonGeometry(curve, rootW, midW, tipW, 30);

        const mat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uSeed: { value: Math.random() * 10 + i * 0.83 + (side > 0 ? 4.2 : 0) },
            uProgress: { value: 0 },
            uIntensity: { value: intensity },
          },
          vertexShader: EXDREAM_WING_VERT,
          fragmentShader: EXDREAM_WING_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 22 + i;
        mesh.visible = false;
        this.root.add(mesh);

        this.shaderObjs.push({
          mesh,
          geo,
          mat,
          age: -(delay + i * 0.042),
          duration,
          ownGeo: true,
          rotVel: new THREE.Vector3(0, 0, side * (0.04 - t * 0.02)),
        });
      }
    }
  }

  /** Layer 3A: Expanding 3D Thin-Film Iridescent Crystal Shock-Bubble */
  private spawnPrismDome(delay: number, duration: number, startR: number, endR: number, intensity: number): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uIntensity: { value: intensity },
      },
      vertexShader: PRISM_DOME_VERT,
      fragmentShader: PRISM_DOME_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.prismDomeGeo, mat);
    mesh.position.set(0, 0, 0.25);
    mesh.renderOrder = 27;
    mesh.visible = false;
    this.root.add(mesh);

    this.shaderObjs.push({
      mesh,
      geo: this.prismDomeGeo,
      mat,
      age: -delay,
      duration,
      ownGeo: false,
      scaleFrom: new THREE.Vector3(startR, startR, startR),
      scaleTo: new THREE.Vector3(endR, endR, endR),
      rotVel: new THREE.Vector3(0.25, 0.55, 0.15),
    });
  }

  /** Layer 3B: Sleek 3D Optical Prism Astrolabe Halo Ring */
  private spawnPrismRing(
    delay: number,
    duration: number,
    startS: number,
    endS: number,
    initialRot: THREE.Euler,
    rotVel: THREE.Vector3,
    intensity: number
  ): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uSeed: { value: Math.random() * 5 },
        uIntensity: { value: intensity },
      },
      vertexShader: PRISM_RING_VERT,
      fragmentShader: PRISM_RING_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.prismRingGeo, mat);
    mesh.position.set(0, 0, -0.35);
    mesh.rotation.copy(initialRot);
    mesh.renderOrder = 21;
    mesh.visible = false;
    this.root.add(mesh);

    this.shaderObjs.push({
      mesh,
      geo: this.prismRingGeo,
      mat,
      age: -delay,
      duration,
      ownGeo: false,
      scaleFrom: new THREE.Vector3(startS, startS, startS),
      scaleTo: new THREE.Vector3(endS, endS, endS),
      rotVel,
    });
  }

  /** Layer 4: Weightless Tumbling 3D Cut Diamond Dispersion Crystals */
  private spawnDiamondCrystals(count: number, delay: number, duration: number, explosive: boolean): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uLife: { value: 0 },
          uSeed: { value: Math.random() * 6 },
        },
        vertexShader: DIAMOND_VERT,
        fragmentShader: DIAMOND_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });

      const mesh = new THREE.Mesh(this.diamondGeo, mat);
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const startR = explosive ? 0.5 + Math.random() * 1.0 : 1.1 + Math.random() * 1.4;
      mesh.position.set(
        Math.cos(ang) * startR,
        Math.sin(ang) * startR * 0.72 + (Math.random() - 0.5) * 0.6,
        -0.4 + (Math.random() - 0.35) * 1.8
      );

      const speed = explosive ? 3.8 + Math.random() * 5.2 : 1.8 + Math.random() * 2.8;
      const vel = new THREE.Vector3(
        Math.cos(ang) * speed,
        Math.sin(ang) * speed * 0.8 + 0.85,
        (Math.random() - 0.25) * 3.4
      );
      const s = 0.55 + Math.random() * 1.25;
      mesh.scale.set(s, s * (0.9 + Math.random() * 0.5), s);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      mesh.visible = false;
      mesh.renderOrder = 26;
      this.root.add(mesh);

      this.crystals.push({
        mesh,
        mat,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 3.4,
          (Math.random() - 0.5) * 3.8,
          (Math.random() - 0.5) * 2.8
        ),
        drag: explosive ? 1.85 : 1.25,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.35 + Math.random() * 0.45),
        age: -(delay + Math.random() * 0.14),
        duration: duration * (0.78 + Math.random() * 0.42),
      });
    }
  }

  /** Layer 5: Rotating 3D Mirror-Ball Volumetric Prism God-Ray Shafts */
  private spawnMirrorBallRays(count: number, delay: number, duration: number, intensity: number): void {
    const group = new THREE.Group();
    group.position.set(0, 0, -1.25);
    group.visible = false;
    const mats: THREE.ShaderMaterial[] = [];

    for (let i = 0; i < count; i++) {
      // Golden-angle Fibonacci distribution over back hemisphere so beams sweep dramatically without clumping
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uProgress: { value: 0 },
          uHueOffset: { value: i / count },
          uIntensity: { value: intensity },
        },
        vertexShader: BEAM_VERT,
        fragmentShader: BEAM_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });

      const beam = new THREE.Mesh(this.beamConeGeo, mat);
      beam.rotation.set(phi - Math.PI * 0.5, theta, (i % 3) * 0.35);
      beam.scale.set(0.75 + (i % 3) * 0.25, 0.85 + (i % 4) * 0.18, 0.75 + (i % 3) * 0.25);
      beam.renderOrder = 17;
      group.add(beam);
      mats.push(mat);
    }

    this.root.add(group);
    this.beamRigs.push({
      group,
      mats,
      age: -delay,
      duration,
      rotVel: new THREE.Vector3(0.14, 0.38, 0.22),
    });
  }

  /** Layer 6: GPU Celestial Stardust & Circular Camera Bokeh Orbs */
  private spawnStardust(count: number, delay: number, duration: number): void {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const lifeScales = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = 0.4 + Math.random() * 3.8;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = -2.0 + Math.random() * 3.6;
      positions[i * 3 + 2] = -1.8 + Math.random() * 3.6;

      const speed = 0.65 + Math.random() * 2.2;
      velocities[i * 3] = Math.cos(ang) * speed;
      velocities[i * 3 + 1] = 0.9 + Math.random() * 2.6;
      velocities[i * 3 + 2] = (Math.random() - 0.35) * 2.0;

      seeds[i] = Math.random();
      sizes[i] = 14 + Math.random() * 32;
      lifeScales[i] = 0.72 + Math.random() * 0.55;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aVelocity', new THREE.BufferAttribute(velocities, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aLifeScale', new THREE.BufferAttribute(lifeScales, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: STARDUST_VERT,
      fragmentShader: STARDUST_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 29;
    points.visible = false;
    this.root.add(points);

    this.stardusts.push({
      points,
      geo,
      mat,
      age: -delay,
      duration,
    });
  }

  // ============================================================================
  // PER-FRAME UPDATE (Zero GC, silky-smooth 60fps!)
  // ============================================================================
  public update(dt: number): void {
    this.elapsed += dt;

    // Gentle iridescent mirror-ball fill light shifting across gold -> opal-cyan -> rose
    this.lightEnergy = Math.max(0, this.lightEnergy - dt * 0.5);
    if (this.lightEnergy > 0.005) {
      const hue = (this.elapsed * 0.38) % 1;
      _tempColor.setHSL(hue, 0.72, 0.72);
      this.prismLight.color.copy(_tempColor);
      this.prismLight.intensity = this.lightEnergy * 4.4;
    } else {
      this.prismLight.intensity = 0;
    }

    // 1. Update Aurora Veil, Sculpted Golden-Crystal Wings, Prism Shock-Domes & Optical Halos
    for (let i = this.shaderObjs.length - 1; i >= 0; i--) {
      const obj = this.shaderObjs[i];
      obj.age += dt;
      if (obj.age < 0) {
        obj.mesh.visible = false;
        continue;
      }
      const norm = obj.age / obj.duration;
      if (norm >= 1) {
        this.root.remove(obj.mesh);
        if (obj.ownGeo) obj.geo.dispose();
        obj.mat.dispose();
        this.shaderObjs.splice(i, 1);
        continue;
      }
      obj.mesh.visible = true;
      obj.mat.uniforms.uTime.value = this.elapsed;
      obj.mat.uniforms.uProgress.value = norm;

      if (obj.scaleFrom && obj.scaleTo) {
        const ease = 1 - Math.pow(1 - norm, 2.6);
        obj.mesh.scale.lerpVectors(obj.scaleFrom, obj.scaleTo, ease);
      }
      if (obj.rotVel) {
        obj.mesh.rotation.x += obj.rotVel.x * dt;
        obj.mesh.rotation.y += obj.rotVel.y * dt;
        obj.mesh.rotation.z += obj.rotVel.z * dt;
      }
    }

    // 2. Update Weightless Cut Diamond Dispersion Crystals
    for (let i = this.crystals.length - 1; i >= 0; i--) {
      const c = this.crystals[i];
      c.age += dt;
      if (c.age < 0) {
        c.mesh.visible = false;
        continue;
      }
      const norm = c.age / c.duration;
      if (norm >= 1) {
        this.root.remove(c.mesh);
        c.mat.dispose();
        this.crystals.splice(i, 1);
        continue;
      }
      c.mesh.visible = true;
      // Exponential air drag gives crystals a weightless, dreamlike floating deceleration
      const damp = Math.exp(-c.drag * dt);
      c.vel.multiplyScalar(damp);
      c.mesh.position.addScaledVector(c.vel, dt);
      // Gentle orbital drift around Y axis
      const cosO = Math.cos(c.orbitSpeed * dt);
      const sinO = Math.sin(c.orbitSpeed * dt);
      const px = c.mesh.position.x;
      const pz = c.mesh.position.z;
      c.mesh.position.x = px * cosO - pz * sinO;
      c.mesh.position.z = px * sinO + pz * cosO;

      c.mesh.rotation.x += c.rotVel.x * dt;
      c.mesh.rotation.y += c.rotVel.y * dt;
      c.mesh.rotation.z += c.rotVel.z * dt;
      c.mat.uniforms.uTime.value = this.elapsed;
      c.mat.uniforms.uLife.value = norm;
    }

    // 3. Update Volumetric Mirror-Ball God-Ray Rigs
    for (let i = this.beamRigs.length - 1; i >= 0; i--) {
      const rig = this.beamRigs[i];
      rig.age += dt;
      if (rig.age < 0) {
        rig.group.visible = false;
        continue;
      }
      const norm = rig.age / rig.duration;
      if (norm >= 1) {
        this.root.remove(rig.group);
        for (const m of rig.mats) m.dispose();
        this.beamRigs.splice(i, 1);
        continue;
      }
      rig.group.visible = true;
      rig.group.rotation.x += rig.rotVel.x * dt;
      rig.group.rotation.y += rig.rotVel.y * dt;
      rig.group.rotation.z += rig.rotVel.z * dt;
      for (const m of rig.mats) {
        m.uniforms.uTime.value = this.elapsed;
        m.uniforms.uProgress.value = norm;
      }
    }

    // 4. Update GPU Celestial Stardust & Circular Bokeh Orbs
    for (let i = this.stardusts.length - 1; i >= 0; i--) {
      const sd = this.stardusts[i];
      sd.age += dt;
      if (sd.age < 0) {
        sd.points.visible = false;
        continue;
      }
      const norm = sd.age / sd.duration;
      if (norm >= 1) {
        this.root.remove(sd.points);
        sd.geo.dispose();
        sd.mat.dispose();
        this.stardusts.splice(i, 1);
        continue;
      }
      sd.points.visible = true;
      sd.mat.uniforms.uTime.value = this.elapsed;
      sd.mat.uniforms.uProgress.value = norm;
    }
  }

  public dispose(): void {
    for (const obj of this.shaderObjs) {
      this.root.remove(obj.mesh);
      if (obj.ownGeo) obj.geo.dispose();
      obj.mat.dispose();
    }
    this.shaderObjs.length = 0;

    for (const c of this.crystals) {
      this.root.remove(c.mesh);
      c.mat.dispose();
    }
    this.crystals.length = 0;

    for (const rig of this.beamRigs) {
      this.root.remove(rig.group);
      for (const m of rig.mats) m.dispose();
    }
    this.beamRigs.length = 0;

    for (const sd of this.stardusts) {
      this.root.remove(sd.points);
      sd.geo.dispose();
      sd.mat.dispose();
    }
    this.stardusts.length = 0;

    this.auroraVeilGeo.dispose();
    this.prismDomeGeo.dispose();
    this.prismRingGeo.dispose();
    this.diamondGeo.dispose();
    this.beamConeGeo.dispose();
  }
}
