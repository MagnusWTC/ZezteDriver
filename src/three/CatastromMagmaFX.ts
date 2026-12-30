import * as THREE from 'three';

export type MagmaBurstMode = 'ability' | 'henshin' | 'finisher' | 'superFinisher';

// ============================================================================
// SHARED GLSL PROCEDURAL VOLCANIC SHADER LIBRARY
// - 2D/3D Value Noise + 4-Octave Domain-Warped fBm (viscous pāhoehoe magma flow)
// - Cellular Voronoi F2-F1 Edge Distance (organic cracked basalt crust plates)
// - Physically-motivated Blackbody Thermal Radiation Ramp (600K crust -> 1700K core)
// ============================================================================
const GLSL_VOLCANIC_COMMON = /* glsl */ `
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

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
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

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise2(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise3(p);
    p = p * 2.05 + vec3(13.7, 29.3, 7.1);
    a *= 0.5;
  }
  return v;
}

// Voronoi cellular distance returning vec2(edgeDist = F2 - F1, cellId)
vec2 voronoiEdge(vec2 x, float jitter) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  vec2 mg = vec2(0.0);
  vec2 mr = vec2(0.0);
  float md = 8.0;
  float cellId = 0.0;

  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g) * jitter;
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) {
        md = d;
        mr = r;
        mg = g;
        cellId = o.x;
      }
    }
  }

  // Exact perpendicular distance to nearest Voronoi cell border
  float edge = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 o = hash22(n + g) * jitter;
      vec2 r = g + o - f;
      if (dot(mr - r, mr - r) > 0.00001) {
        edge = min(edge, dot(0.5 * (mr + r), normalize(r - mr)));
      }
    }
  }
  return vec2(edge, cellId);
}

// Physically-motivated volcanic blackbody thermal radiation ramp (HDR > 1.0 on molten core for selective bloom)
vec3 blackbodyLava(float t) {
  float x = clamp(t, 0.0, 1.0);
  vec3 cBasalt  = vec3(0.032, 0.020, 0.022); // Cooled dark obsidian basalt crust
  vec3 cChar    = vec3(0.120, 0.026, 0.014); // Heated crust rim
  vec3 cCrimson = vec3(0.720, 0.048, 0.006); // Deep smoldering magma (~950K)
  vec3 cOrange  = vec3(1.380, 0.340, 0.018); // Viscous flowing lava (~1250K)
  vec3 cGold    = vec3(1.920, 1.080, 0.140); // Incandescent yellow-gold (~1500K)
  vec3 cWhite   = vec3(2.450, 2.280, 1.720); // White-hot erupting fissure core (~1750K)

  vec3 col = mix(cBasalt, cChar, smoothstep(0.00, 0.18, x));
  col = mix(col, cCrimson, smoothstep(0.16, 0.38, x));
  col = mix(col, cOrange,  smoothstep(0.36, 0.62, x));
  col = mix(col, cGold,    smoothstep(0.60, 0.84, x));
  col = mix(col, cWhite,   smoothstep(0.82, 1.00, x));
  return col;
}
`;

// ============================================================================
// SHADER 1: 3D FRACTURED VOLCANIC CALDERA CRUST & BOILING MAGMA FISSURE FIELD
// ============================================================================
const CALDERA_VERT = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform float uIntensity;
varying vec2 vUv;
varying float vRadial;
varying float vElevation;

${GLSL_VOLCANIC_COMMON}

void main() {
  vUv = uv;
  vec2 centered = uv * 2.0 - 1.0;
  vRadial = length(centered);

  // Domain-warped displacement so basalt plates physically heave & crack outward
  vec2 warp = vec2(
    fbm2(uv * 3.8 + vec2(uTime * 0.14, -uTime * 0.11)),
    fbm2(uv * 3.8 + vec2(-uTime * 0.12, uTime * 0.15) + 4.3)
  );
  vec2 vor = voronoiEdge(uv * 5.2 + warp * 0.82, 0.86);
  float crustMask = smoothstep(0.03, 0.24, vor.x);
  float swell = (1.0 - smoothstep(0.12, 1.02, vRadial)) * sin(clamp(uProgress, 0.0, 1.0) * 3.14159);
  float disp = (crustMask * 0.36 + (vor.y - 0.5) * 0.16) * swell * uIntensity;

  vElevation = crustMask;
  vec3 displaced = position + normal * disp;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}
`;

const CALDERA_FRAG = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform float uIntensity;
uniform float uSeed;
varying vec2 vUv;
varying float vRadial;
varying float vElevation;

${GLSL_VOLCANIC_COMMON}

void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);

  // Soft organic jagged circular falloff (zero hard rectangular edges!)
  float edgeNoise = fbm2(vUv * 5.5 + vec2(uSeed, -uSeed * 0.7));
  float mask = 1.0 - smoothstep(0.46, 0.96, r + (edgeNoise - 0.5) * 0.32);
  if (mask <= 0.004) discard;

  // Life envelope: explosive fissure tear-open -> boiling sustain -> gradual cooling crust
  float tearRadius = smoothstep(0.0, 0.34, uProgress) * 1.18;
  float fadeOut = 1.0 - smoothstep(0.68, 1.0, uProgress);
  float coolFactor = smoothstep(0.55, 1.0, uProgress);

  // 2-stage domain warp for authentic viscous roiling pāhoehoe lava currents
  vec2 flowUv = vUv * 4.4 + vec2(uSeed * 2.1, -uTime * 0.26);
  vec2 q = vec2(
    fbm2(flowUv + vec2(0.0, uTime * 0.18)),
    fbm2(flowUv + vec2(5.2, 1.3 - uTime * 0.16))
  );
  vec2 w = vec2(
    fbm2(flowUv + 2.6 * q + vec2(1.7, 9.2) - uTime * 0.22),
    fbm2(flowUv + 2.6 * q + vec2(8.3, 2.8) + uTime * 0.19)
  );
  float viscousFlow = fbm2(flowUv + 2.2 * w);

  // Primary tectonic basalt crust slabs (large polygonal plates)
  vec2 vorBig = voronoiEdge(vUv * 4.8 + q * 0.95 + vec2(uSeed), 0.88);
  // Secondary capillary fractures veining through the dark slabs
  vec2 vorFine = voronoiEdge(vUv * 12.5 + w * 1.25 - vec2(uSeed * 1.7), 0.90);

  // Crack width opens wider near epicenter & pulses dynamically with eruption energy
  float radialHeat = 1.0 - smoothstep(0.0, max(0.08, tearRadius), r + (edgeNoise - 0.5) * 0.22);
  float pulse = 0.86 + 0.14 * sin(uTime * 6.5 + viscousFlow * 6.0);
  float crackWidth = mix(0.032, 0.145, radialHeat * (1.0 - coolFactor * 0.55)) * (0.85 + 0.3 * uIntensity);

  float mainCrack = 1.0 - smoothstep(0.0, crackWidth, vorBig.x);
  float hairlineCrack = (1.0 - smoothstep(0.0, 0.042, vorFine.x)) * 0.68 * radialHeat;
  float fissureMask = clamp(max(mainCrack, hairlineCrack), 0.0, 1.0);

  // Central erupting lava caldera throat where crust completely melted away
  float calderaPool = (1.0 - smoothstep(0.08, 0.42, r + (viscousFlow - 0.5) * 0.24)) * radialHeat * (1.0 - coolFactor * 0.5);
  float magmaExposure = clamp(max(fissureMask, calderaPool * 0.92), 0.0, 1.0);

  // Compute physical temperature field (0 = cold obsidian rock, 1 = white-hot erupting vein)
  float coreVein = pow(1.0 - smoothstep(0.0, crackWidth * 0.48, vorBig.x), 1.6);
  float temp = magmaExposure * (0.36 + 0.54 * viscousFlow) + coreVein * 0.44 * radialHeat;
  temp = temp * pulse * (1.0 - coolFactor * 0.42);
  temp = clamp(temp, 0.0, 1.0);

  // Dark craggy basalt crust micro-relief shading catching warm orange underglow from adjacent cracks
  float rockGrain = fbm2(vUv * 26.0 + vec2(vorBig.y * 7.0));
  float crustRimGlow = smoothstep(crackWidth * 2.4, crackWidth * 0.65, vorBig.x) * radialHeat * (1.0 - coolFactor * 0.5);
  vec3 basaltColor = vec3(0.028, 0.022, 0.024) * (0.65 + 0.7 * rockGrain);
  // Warm under-lighting reflected off rough volcanic rock faces
  basaltColor += vec3(0.55, 0.11, 0.015) * crustRimGlow * (0.4 + 0.6 * rockGrain);

  vec3 lavaColor = blackbodyLava(temp);
  vec3 finalColor = mix(basaltColor, lavaColor, smoothstep(0.06, 0.35, magmaExposure));

  // Keep crust dense and weighty around center, dissolving cleanly to ash at perimeter
  float crustPresence = smoothstep(0.0, 0.22, uProgress) * fadeOut;
  float alpha = mask * crustPresence * mix(0.76, 0.98, magmaExposure);
  // Hide outer uncracked rock outside the tear wave so fissures visibly propagate outward!
  alpha *= smoothstep(0.0, 0.32, radialHeat + magmaExposure * 0.65);

  gl_FragColor = vec4(finalColor * (0.9 + 0.22 * uIntensity), clamp(alpha, 0.0, 0.96));
}
`;

// ============================================================================
// SHADER 2: SCULPTED 3D MOLTEN LAVA WING PLUMES (Crust + Viscous Magma Stream)
// ============================================================================
const MAGMA_WING_VERT = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uProgress;
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

${GLSL_VOLCANIC_COMMON}

void main() {
  vUv = uv;
  vec3 pos = position;

  // Anchored cleanly at root (uv.x = 0), billowing & licking outward toward tip (uv.x = 1)
  float tipFactor = pow(uv.x, 1.25);
  float waveA = sin(uv.x * 7.5 - uTime * 8.2 + uSeed * 6.2831);
  float waveB = cos(uv.x * 13.0 - uTime * 11.5 + uv.y * 4.0 + uSeed * 3.14);
  float turb = (vnoise2(vec2(uv.x * 5.0 - uTime * 2.8, uv.y * 3.0 + uSeed)) - 0.5) * 2.0;

  pos += normal * ((waveA * 0.14 + waveB * 0.06 + turb * 0.16) * tipFactor);
  // Subtle upward thermal buoyancy lift as magma plume burns
  pos.y += (0.28 * tipFactor * uProgress) + abs(turb) * 0.08 * tipFactor;

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const MAGMA_WING_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uProgress;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vWorldNormal;
varying vec3 vViewDir;

${GLSL_VOLCANIC_COMMON}

void main() {
  // Distance from wing central fiery spine (0 at spine, 1 at top/bottom feather edge)
  float edgeDist = abs(vUv.y - 0.5) * 2.0;

  // Fast upward/outward viscous magma advection along the wing arc
  vec2 flowCoord = vec2(vUv.x * 4.2 - uTime * 2.35 + uSeed * 3.7, vUv.y * 2.8 + uSeed * 1.9);
  vec2 warp = vec2(
    fbm2(flowCoord + vec2(0.0, uTime * 0.9)),
    fbm2(flowCoord + vec2(4.1, -uTime * 0.8))
  );
  float magmaFlow = fbm2(flowCoord + warp * 1.75);
  float fineFlame = fbm2(flowCoord * 2.6 - warp * 1.2 - vec2(uTime * 1.4, 0.0));

  // Unfurl along wing length quickly at launch, then dissolve into embers/ash at end
  float unfurl = smoothstep(0.0, 0.24, uProgress);
  float tipMask = 1.0 - smoothstep(unfurl * 0.72, unfurl * 1.08 + 0.02, vUv.x + (magmaFlow - 0.5) * 0.22);
  float rootSoft = smoothstep(0.0, 0.09, vUv.x);

  // Jagged organic silhouette erosion along edges & trailing flame tongues
  float taper = mix(0.95, 0.28, pow(vUv.x, 1.15));
  float erode = smoothstep(taper + 0.12, taper - 0.36, edgeDist + (fineFlame - 0.5) * 0.44);
  float dissolveEnd = 1.0 - smoothstep(0.62, 1.0, uProgress + (magmaFlow - 0.5) * 0.28);
  float shapeAlpha = tipMask * rootSoft * erode * dissolveEnd;
  if (shapeAlpha <= 0.01) discard;

  // Dark floating cooled volcanic crust streaks torn across the fiery plume!
  vec2 crustVor = voronoiEdge(vec2(vUv.x * 5.6 - uTime * 1.4, vUv.y * 3.8) + warp * 0.9, 0.85);
  float crustIsland = smoothstep(0.11, 0.27, crustVor.x) * smoothstep(0.18, 0.82, vUv.x) * (0.45 + 0.55 * edgeDist);

  // Core thermal gradient: white-hot spine near root -> orange viscous magma -> dark-red charred tips
  float spineHeat = (1.0 - edgeDist * 0.82) * (1.0 - vUv.x * 0.48);
  float temp = spineHeat * (0.58 + 0.58 * magmaFlow) + fineFlame * 0.24;
  // Cool down dark crust islands while leaving incandescent magma bright in their cracks
  temp = mix(temp, temp * 0.22, crustIsland * 0.72);
  temp *= (1.0 - smoothstep(0.66, 1.0, uProgress) * 0.48);

  // Subtle Fresnel rim radiance makes the 3D wing volume catch glowing volcanic edge heat
  float fresnel = pow(1.0 - abs(dot(normalize(vWorldNormal), normalize(vViewDir))), 2.2);
  vec3 color = blackbodyLava(clamp(temp, 0.0, 1.0));
  color += vec3(0.95, 0.22, 0.02) * fresnel * 0.42 * (1.0 - crustIsland * 0.5);

  gl_FragColor = vec4(color * (0.95 + 0.25 * uIntensity), clamp(shapeAlpha * 0.96, 0.0, 0.96));
}
`;

// ============================================================================
// SHADER 3: VOLUMETRIC ERUPTION GEYSER & PYROCLASTIC ASH PLUME
// ============================================================================
const PLUME_VERT = /* glsl */ `
uniform float uTime;
uniform float uIsSmoke;
uniform float uProgress;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

${GLSL_VOLCANIC_COMMON}

void main() {
  vUv = uv;
  vec3 pos = position;

  float speed = uIsSmoke > 0.5 ? 1.15 : 2.65;
  float n = fbm2(vec2(uv.x * 6.0, uv.y * 4.5 - uTime * speed));
  float billow = (n - 0.48) * (uIsSmoke > 0.5 ? 0.85 : 0.46);
  // Flare outward naturally at top like an authentic volcanic mushrooming eruption column
  float flare = 1.0 + pow(uv.y, 1.6) * (uIsSmoke > 0.5 ? 0.58 : 0.35) * smoothstep(0.0, 0.55, uProgress);
  pos.xz *= flare;
  pos += normal * billow;

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const PLUME_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIsSmoke;
uniform float uProgress;
uniform float uIntensity;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

${GLSL_VOLCANIC_COMMON}

void main() {
  float rise = smoothstep(0.0, 0.36, uProgress);
  float verticalCut = 1.0 - smoothstep(rise * 0.78, rise * 1.12 + 0.04, vUv.y);
  float baseSoft = smoothstep(0.0, 0.16, vUv.y);
  float topSoft = 1.0 - smoothstep(0.72, 1.0, vUv.y);
  float fadeEnv = sin(clamp(uProgress, 0.0, 1.0) * 3.14159);

  // Seamless cylindrical horizontal wrap using sin/cos of angle
  float ang = vUv.x * 6.2831853;
  vec3 samplePos = vec3(cos(ang) * 1.45, vUv.y * 4.2 - uTime * (uIsSmoke > 0.5 ? 1.1 : 2.8), sin(ang) * 1.45);
  float n1 = fbm3(samplePos);
  float n2 = fbm3(samplePos * 2.1 + vec3(n1 * 1.4, -uTime * 1.2, n1 * 0.9));

  // Soft silhouette fade on cylinder grazing edges so no sharp cylinder silhouette ever shows!
  float facing = abs(dot(normalize(vNormal), normalize(vViewDir)));
  float softCyl = smoothstep(0.08, 0.58, facing);

  if (uIsSmoke > 0.5) {
    // PYROCLASTIC VOLCANIC ASH & SMOKE PLUME:
    // Dense charcoal-obsidian billowing clouds dramatically lit from INSIDE by crimson-orange lava!
    float cloudDensity = smoothstep(0.32, 0.76, n2) * verticalCut * baseSoft * topSoft * softCyl * fadeEnv;
    if (cloudDensity <= 0.01) discard;

    // Internal subsurface magma illumination (strongest near base & deep billow pockets)
    float internalGlow = pow(1.0 - vUv.y, 1.55) * smoothstep(0.35, 0.82, n1) * (0.75 + 0.25 * sin(uTime * 7.0));
    vec3 ashDark = vec3(0.032, 0.024, 0.026);
    vec3 ashWarm = vec3(0.14, 0.038, 0.022);
    vec3 magmaScatter = vec3(1.45, 0.32, 0.03) * internalGlow * (1.0 - smoothstep(0.6, 1.0, uProgress) * 0.6);
    vec3 col = mix(ashDark, ashWarm, n1) + magmaScatter * 0.78;
    gl_FragColor = vec4(col, clamp(cloudDensity * 0.68, 0.0, 0.72));
  } else {
    // INNER MOLTEN MAGMA GEYSER CORE:
    // High-pressure roaring lava veins + tearing crust chunks rising through the plume
    float jetMask = smoothstep(0.34, 0.78, n2 + (1.0 - vUv.y) * 0.28) * verticalCut * baseSoft * topSoft * softCyl * fadeEnv;
    if (jetMask <= 0.01) discard;

    float temp = clamp(n2 * 0.78 + (1.0 - vUv.y) * 0.42 - (1.0 - n1) * 0.25, 0.0, 1.0);
    temp *= (1.0 - smoothstep(0.65, 1.0, uProgress) * 0.45);
    vec3 col = blackbodyLava(temp) * (0.95 + 0.25 * uIntensity);
    gl_FragColor = vec4(col, clamp(jetMask * 0.88, 0.0, 0.92));
  }
}
`;

// ============================================================================
// SHADER 4: CRAGGY 3D CRUSTED VOLCANIC BASALT BOMBS (Dark Rock + Glowing Cracks)
// ============================================================================
const BASALT_BOMB_VERT = /* glsl */ `
varying vec3 vLocalPos;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vLocalPos = position;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const BASALT_BOMB_FRAG = /* glsl */ `
uniform float uTime;
uniform float uHeat;
uniform float uSeed;
varying vec3 vLocalPos;
varying vec3 vNormal;
varying vec3 vViewDir;

${GLSL_VOLCANIC_COMMON}

void main() {
  vec3 sp = vLocalPos * 5.8 + vec3(uSeed * 9.3, uSeed * 4.7, -uSeed * 6.1);
  float n1 = fbm3(sp);
  float n2 = fbm3(sp * 2.2 + vec3(n1 * 1.6));

  // Ridge-like 3D fracture crevices splitting the basalt rock chunk
  float ridge = 1.0 - abs(n2 * 2.0 - 1.0);
  float crack = smoothstep(0.68, 0.94, ridge);
  float deepVein = smoothstep(0.84, 0.97, ridge);

  // Matte rough volcanic basalt lighting (fake directional + warm underside bounce)
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  float keyDiff = max(0.0, dot(N, normalize(vec3(0.4, 0.85, 0.6))));
  float underGlow = max(0.0, dot(N, vec3(0.0, -1.0, 0.25)));
  float fresnel = pow(1.0 - max(0.0, dot(N, V)), 3.0);

  vec3 rockCol = vec3(0.045, 0.036, 0.038) * (0.45 + 0.85 * keyDiff) * (0.7 + 0.6 * n1);
  rockCol += vec3(0.26, 0.06, 0.01) * underGlow * uHeat;
  rockCol += vec3(0.32, 0.09, 0.02) * fresnel * uHeat;

  float pulse = 0.88 + 0.12 * sin(uTime * 11.0 + uSeed * 15.0);
  float lavaTemp = clamp((crack * 0.62 + deepVein * 0.45) * uHeat * pulse, 0.0, 1.0);
  vec3 magmaCol = blackbodyLava(lavaTemp);

  vec3 finalCol = mix(rockCol, magmaCol, smoothstep(0.18, 0.52, crack * uHeat));
  float alpha = smoothstep(0.0, 0.14, uHeat);
  gl_FragColor = vec4(finalCol, alpha);
}
`;

// ============================================================================
// SHADER 5: VELOCITY-STRETCHED LIQUID LAVA DROPLETS / SPATTERS
// ============================================================================
const LAVA_DROP_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - worldPos.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const LAVA_DROP_FRAG = /* glsl */ `
uniform float uHeat;
uniform float uSeed;
varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vViewDir;

${GLSL_VOLCANIC_COMMON}

void main() {
  // Leading nose of droplet (vUv.y -> 1) is hottest white-gold; trailing tail cools toward crimson-black
  float noseHeat = smoothstep(0.05, 0.92, vUv.y);
  float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewDir))), 1.8);
  float blotch = vnoise2(vUv * 6.0 + vec2(uSeed * 5.0));
  float temp = clamp((0.32 + noseHeat * 0.66 - fresnel * 0.28 + (blotch - 0.5) * 0.16) * uHeat, 0.0, 1.0);
  vec3 col = blackbodyLava(temp);
  float alpha = smoothstep(0.0, 0.18, uHeat);
  gl_FragColor = vec4(col, alpha);
}
`;

// ============================================================================
// SHADER 6: TURBULENT VOLCANIC EMBER & CINDER ASH PARTICLE SYSTEM (GPU Points)
// ============================================================================
const EMBER_VERT = /* glsl */ `
uniform float uTime;
uniform float uProgress;
uniform float uPixelRatio;

attribute vec3 aVelocity;
attribute float aSeed;
attribute float aSize;
attribute float aLifeScale;

varying float vTemp;
varying float vAlpha;
varying float vIsAsh;

void main() {
  float localAge = clamp(uProgress * aLifeScale, 0.0, 1.0);
  float t = localAge * 2.1;

  // Ballistic launch + swirling convective thermal updraft turbulence
  vec3 pos = position + aVelocity * t;
  pos.y += 0.95 * t * t * (0.4 + 0.6 * fract(aSeed * 13.7)); // buoyant heat draft!
  float swirlFreq = 2.4 + fract(aSeed * 7.3) * 2.5;
  pos.x += sin(t * swirlFreq + aSeed * 19.0) * (0.35 + 0.55 * localAge);
  pos.z += cos(t * (swirlFreq * 0.85) + aSeed * 11.0) * (0.3 + 0.45 * localAge);

  vIsAsh = step(0.76, fract(aSeed * 31.3));
  float flicker = 0.72 + 0.28 * sin(uTime * (14.0 + fract(aSeed * 5.1) * 18.0) + aSeed * 40.0);
  vTemp = clamp((1.0 - localAge * 0.72) * flicker, 0.0, 1.0);
  vAlpha = smoothstep(0.0, 0.08, localAge) * (1.0 - smoothstep(0.68, 1.0, localAge));

  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp((aSize * uPixelRatio * (1.0 - localAge * 0.35)) / max(0.8, -mvPosition.z), 2.0, 42.0);
}
`;

const EMBER_FRAG = /* glsl */ `
varying float vTemp;
varying float vAlpha;
varying float vIsAsh;

${GLSL_VOLCANIC_COMMON}

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = length(c);
  if (r > 1.0) discard;

  if (vIsAsh > 0.5) {
    // Fluttering dark charred volcanic cinder flake with smoldering ember rim!
    float flake = smoothstep(1.0, 0.35, r + abs(c.x * c.y) * 0.45);
    float rim = smoothstep(0.25, 0.78, r) * (1.0 - smoothstep(0.78, 1.0, r));
    vec3 col = vec3(0.04, 0.025, 0.025) + vec3(1.15, 0.24, 0.02) * rim * vTemp;
    gl_FragColor = vec4(col, flake * vAlpha * 0.82);
  } else {
    // Incandescent glowing volcanic spark with blazing core and soft thermal halo
    float core = exp(-r * r * 5.5);
    float halo = pow(1.0 - r, 2.2) * 0.65;
    vec3 col = blackbodyLava(clamp(vTemp * 0.68 + core * 0.48, 0.0, 1.0));
    gl_FragColor = vec4(col * (core + halo) * 1.45, (core + halo) * vAlpha);
  }
}
`;

// ============================================================================
// PROCEDURAL GEOMETRY BUILDERS
// ============================================================================

/** Builds a craggy volcanic rock geometry by deterministically displacing an icosahedron */
function createCraggyBasaltGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.24, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dir = v.clone().normalize();
    // Deterministic jagged basalt cleavage facets
    const ridgeA = Math.sin(dir.x * 7.3 + dir.y * 5.1) * Math.cos(dir.z * 6.7);
    const ridgeB = Math.cos(dir.y * 11.4 - dir.z * 8.2) * 0.5;
    const scale = 0.82 + 0.32 * ridgeA + 0.16 * ridgeB;
    v.multiplyScalar(scale);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Builds a sculpted 3D tapered magma wing ribbon strip along a sweeping 3D curve */
function createSculptedWingRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  rootWidth: number,
  midWidth: number,
  tipWidth: number,
  segments = 32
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

    // Smooth organic feather-blade width profile (swells in mid-span, tapers sharply to tip)
    const width =
      t < 0.42
        ? THREE.MathUtils.lerp(rootWidth, midWidth, Math.sin((t / 0.42) * (Math.PI / 2)))
        : THREE.MathUtils.lerp(midWidth, tipWidth, Math.pow((t - 0.42) / 0.58, 1.15));

    const halfW = width * 0.5;
    // Slight sculptural cross-section arch (3 vertices across width: top edge, raised spine, bottom edge)
    const archZ = 0.16 * (1 - t * 0.65);

    // Top edge (uv.y = 1)
    positions.push(p.x + sideVec.x * halfW, p.y + sideVec.y * halfW, p.z + sideVec.z * halfW);
    uvs.push(t, 1.0);
    // Raised molten spine (uv.y = 0.5)
    positions.push(p.x, p.y, p.z + archZ);
    uvs.push(t, 0.5);
    // Bottom edge (uv.y = 0)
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

/** Builds a gently concave curved volcanic backdrop wall so the eruption wraps cinematically around the belt */
function createConcaveCalderaWallGeo(width: number, height: number, curveDepth: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 42, 32);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const nx = x / (width * 0.5);
    // Gentle concave arc curving forward at left/right flanks
    const z = nx * nx * curveDepth;
    pos.setZ(i, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// ACTIVE INSTANCE INTERFACES
// ============================================================================
interface ActiveShaderMesh {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  age: number;
  duration: number;
  ownGeo: boolean;
  scaleFrom?: THREE.Vector3;
  scaleTo?: THREE.Vector3;
  spinY?: number;
  wingSwayDir?: number;
}

interface ActiveBasaltBomb {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  gravity: number;
  age: number;
  duration: number;
  baseScale: number;
}

interface ActiveLavaDrop {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  vel: THREE.Vector3;
  gravity: number;
  age: number;
  duration: number;
  radius: number;
}

interface ActiveEmberCloud {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  age: number;
  duration: number;
}

// Module-scope reusable math helpers (zero per-frame GC!)
const _upAxis = new THREE.Vector3(0, 1, 0);
const _velDir = new THREE.Vector3();

// ============================================================================
// CATASTROM REALISTIC VOLCANIC MAGMA VFX ENGINE
// ============================================================================
export class CatastromMagmaFX {
  public readonly root = new THREE.Group();

  private readonly shaderMeshes: ActiveShaderMesh[] = [];
  private readonly bombs: ActiveBasaltBomb[] = [];
  private readonly drops: ActiveLavaDrop[] = [];
  private readonly emberClouds: ActiveEmberCloud[] = [];

  // Shared procedural geometries (allocated once)
  private readonly basaltBombGeo = createCraggyBasaltGeometry();
  private readonly lavaDropGeo = new THREE.SphereGeometry(0.11, 10, 8);
  private readonly calderaWallGeo = createConcaveCalderaWallGeo(14.5, 10.5, 1.45);
  private readonly calderaFloorGeo = new THREE.PlaneGeometry(13.5, 9.5, 36, 28);
  private readonly plumeCoreGeo = new THREE.CylinderGeometry(1.05, 2.3, 8.6, 34, 24, true);
  private readonly plumeSmokeGeo = new THREE.CylinderGeometry(1.8, 3.25, 9.4, 30, 20, true);

  // Dynamic volcanic magma furnace light (illuminates belt armor with flickering molten underglow!)
  private readonly magmaLight: THREE.PointLight;
  private magmaLightEnergy = 0;
  private elapsed = 0;

  constructor() {
    this.magmaLight = new THREE.PointLight('#ff4b0e', 0, 18, 1.6);
    this.magmaLight.position.set(0, -1.6, 1.4);
    this.root.add(this.magmaLight);
  }

  public trigger(mode: MagmaBurstMode): void {
    const isSuper = mode === 'superFinisher';
    const isFinisher = mode === 'finisher' || isSuper;
    const isHenshin = mode === 'henshin';
    const intensity = isSuper ? 1.38 : isFinisher ? 1.15 : isHenshin ? 0.96 : 0.68;

    this.magmaLightEnergy = Math.max(this.magmaLightEnergy, intensity);

    if (mode === 'ability') {
      this.spawnCalderaWall(0.0, 1.15, 0.72);
      this.spawnMagmaWings(3, 0.02, 1.12, 0.78);
      this.spawnBasaltBombs(10, 0.08, 1.25);
      this.spawnLavaDrops(16, 0.06, 1.15);
      this.spawnEmberCloud(95, 0.0, 1.65);
      return;
    }

    if (isHenshin) {
      // Dramatic volcanic fissure tear-open behind belt + molten wing unfurl + basalt/lava eruption!
      this.spawnCalderaWall(0.0, 1.75, 0.96);
      this.spawnCalderaFloor(0.04, 1.7, 0.9);
      this.spawnMagmaWings(4, 0.06, 1.62, 0.96);
      this.spawnVolcanicPlume(0.02, 1.65, 0.88);
      this.spawnBasaltBombs(16, 0.36, 1.55);
      this.spawnLavaDrops(26, 0.32, 1.45);
      this.spawnEmberCloud(165, 0.02, 2.35);
      return;
    }

    // Finisher (Catastrom Crush) / Super Finisher (Catastrom Over Crush):
    // Full multi-layered volcanic caldera eruption synchronized with 1.04s climax!
    const durScale = isSuper ? 1.24 : 1.0;
    this.spawnCalderaWall(0.0, 2.25 * durScale, intensity);
    this.spawnCalderaFloor(0.04, 2.2 * durScale, intensity * 0.96);
    this.spawnMagmaWings(isSuper ? 6 : 5, 0.04, 2.05 * durScale, intensity);
    this.spawnVolcanicPlume(0.0, 2.15 * durScale, intensity);
    // Wave 1: Initial pressure rupture spatters & rock fragments
    this.spawnBasaltBombs(isSuper ? 14 : 10, 0.16, 1.65);
    this.spawnLavaDrops(isSuper ? 22 : 16, 0.12, 1.5);
    // Wave 2: Cataclysmic 1.04s impact eruption of molten boulders & splashing lava!
    this.spawnBasaltBombs(isSuper ? 26 : 18, 1.02, 1.85);
    this.spawnLavaDrops(isSuper ? 42 : 30, 1.0, 1.72);
    this.spawnEmberCloud(isSuper ? 260 : 195, 0.02, 2.95 * durScale);
  }

  /** Layer 1A: Concave 3D cracked basalt caldera backdrop wall with boiling domain-warped magma */
  private spawnCalderaWall(delay: number, duration: number, intensity: number): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uIntensity: { value: intensity },
        uSeed: { value: Math.random() * 10 },
      },
      vertexShader: CALDERA_VERT,
      fragmentShader: CALDERA_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(this.calderaWallGeo, mat);
    mesh.position.set(0, 0.15, -2.55);
    mesh.renderOrder = 16;
    this.root.add(mesh);

    this.shaderMeshes.push({
      mesh,
      geo: this.calderaWallGeo,
      mat,
      age: -delay,
      duration,
      ownGeo: false,
      scaleFrom: new THREE.Vector3(0.86, 0.86, 1),
      scaleTo: new THREE.Vector3(1.12, 1.12, 1),
    });
  }

  /** Layer 1B: Fracturing volcanic ground caldera beneath the belt casting glowing fissures upward */
  private spawnCalderaFloor(delay: number, duration: number, intensity: number): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uIntensity: { value: intensity },
        uSeed: { value: Math.random() * 10 + 3.5 },
      },
      vertexShader: CALDERA_VERT,
      fragmentShader: CALDERA_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    const mesh = new THREE.Mesh(this.calderaFloorGeo, mat);
    mesh.position.set(0, -2.35, -0.35);
    mesh.rotation.x = -Math.PI * 0.44;
    mesh.renderOrder = 17;
    this.root.add(mesh);

    this.shaderMeshes.push({
      mesh,
      geo: this.calderaFloorGeo,
      mat,
      age: -delay,
      duration,
      ownGeo: false,
      scaleFrom: new THREE.Vector3(0.75, 0.75, 1),
      scaleTo: new THREE.Vector3(1.18, 1.18, 1),
    });
  }

  /** Layer 2: Sculpted 3D molten lava wing plumes with floating charred basalt crust islands */
  private spawnMagmaWings(feathersPerSide: number, delay: number, duration: number, intensity: number): void {
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < feathersPerSide; i++) {
        const t = i / Math.max(1, feathersPerSide - 1);
        const span = 3.55 + (1 - Math.abs(t - 0.35)) * 2.55;
        const lift = 2.65 - t * 3.15;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.55, 0.25 - t * 0.45, -0.78),
          new THREE.Vector3(side * (span * 0.34), lift * 0.55 + 0.75, -1.25 - t * 0.22),
          new THREE.Vector3(side * (span * 0.72), lift * 0.92 + 0.38, -0.92 - t * 0.18),
          new THREE.Vector3(side * span, lift - 0.15, -0.25 - t * 0.25),
        ]);

        const rootW = 0.52 - t * 0.08;
        const midW = 1.08 - t * 0.16;
        const tipW = 0.14;
        const geo = createSculptedWingRibbonGeometry(curve, rootW, midW, tipW, 30);

        const mat = new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uSeed: { value: Math.random() * 10 + i * 1.37 + (side > 0 ? 5.1 : 0) },
            uProgress: { value: 0 },
            uIntensity: { value: intensity },
          },
          vertexShader: MAGMA_WING_VERT,
          fragmentShader: MAGMA_WING_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.NormalBlending,
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 22 + i;
        this.root.add(mesh);

        this.shaderMeshes.push({
          mesh,
          geo,
          mat,
          age: -(delay + i * 0.038),
          duration,
          ownGeo: true,
          wingSwayDir: side * (0.045 - t * 0.022),
        });
      }
    }
  }

  /** Layer 3: Dual-shell volcanic geyser core + inner-lit pyroclastic ash/smoke shroud */
  private spawnVolcanicPlume(delay: number, duration: number, intensity: number): void {
    // 3A. Outer Pyroclastic Volcanic Ash & Heat-Lit Smoke Plume
    const smokeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIsSmoke: { value: 1.0 },
        uProgress: { value: 0 },
        uIntensity: { value: intensity },
      },
      vertexShader: PLUME_VERT,
      fragmentShader: PLUME_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    const smokeMesh = new THREE.Mesh(this.plumeSmokeGeo, smokeMat);
    smokeMesh.position.set(0, -0.6, -1.75);
    smokeMesh.renderOrder = 18;
    this.root.add(smokeMesh);
    this.shaderMeshes.push({
      mesh: smokeMesh,
      geo: this.plumeSmokeGeo,
      mat: smokeMat,
      age: -delay,
      duration: duration * 1.1,
      ownGeo: false,
      scaleFrom: new THREE.Vector3(0.65, 0.45, 0.65),
      scaleTo: new THREE.Vector3(1.38, 1.18, 1.38),
      spinY: 0.42,
    });

    // 3B. Inner Roaring Molten Magma Geyser Core
    const coreMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIsSmoke: { value: 0.0 },
        uProgress: { value: 0 },
        uIntensity: { value: intensity },
      },
      vertexShader: PLUME_VERT,
      fragmentShader: PLUME_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    const coreMesh = new THREE.Mesh(this.plumeCoreGeo, coreMat);
    coreMesh.position.set(0, -0.55, -1.55);
    coreMesh.renderOrder = 19;
    this.root.add(coreMesh);
    this.shaderMeshes.push({
      mesh: coreMesh,
      geo: this.plumeCoreGeo,
      mat: coreMat,
      age: -(delay + 0.03),
      duration,
      ownGeo: false,
      scaleFrom: new THREE.Vector3(0.55, 0.35, 0.55),
      scaleTo: new THREE.Vector3(1.22, 1.15, 1.22),
      spinY: -0.78,
    });
  }

  /** Layer 4A: Tumbling 3D craggy basalt magma bombs with glowing lava veins in their crevices */
  private spawnBasaltBombs(count: number, delay: number, duration: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uHeat: { value: 1.0 },
          uSeed: { value: Math.random() * 10 },
        },
        vertexShader: BASALT_BOMB_VERT,
        fragmentShader: BASALT_BOMB_FRAG,
        transparent: true,
        depthWrite: true,
      });

      const mesh = new THREE.Mesh(this.basaltBombGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      const spreadR = 0.4 + Math.random() * 1.4;
      mesh.position.set(
        Math.cos(ang) * spreadR,
        -0.6 + Math.random() * 1.2,
        -0.9 + (Math.random() - 0.5) * 1.6
      );

      const speed = 4.2 + Math.random() * 6.8;
      const vel = new THREE.Vector3(
        Math.cos(ang) * speed * (0.7 + Math.random() * 0.5),
        2.6 + Math.random() * 5.8,
        (Math.random() - 0.22) * 5.4
      );
      const baseScale = 0.48 + Math.random() * 1.15;
      mesh.scale.set(
        baseScale * (0.8 + Math.random() * 0.45),
        baseScale * (0.75 + Math.random() * 0.45),
        baseScale * (0.8 + Math.random() * 0.45)
      );
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      mesh.visible = false;
      mesh.renderOrder = 25;
      this.root.add(mesh);

      this.bombs.push({
        mesh,
        mat,
        vel,
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 8.5,
          (Math.random() - 0.5) * 8.5,
          (Math.random() - 0.5) * 8.5
        ),
        gravity: -9.8 - Math.random() * 3.5,
        age: -(delay + Math.random() * 0.14),
        duration: duration * (0.75 + Math.random() * 0.45),
        baseScale,
      });
    }
  }

  /** Layer 4B: Velocity-stretched liquid molten lava spatters arcing across the scene */
  private spawnLavaDrops(count: number, delay: number, duration: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uHeat: { value: 1.0 },
          uSeed: { value: Math.random() * 10 },
        },
        vertexShader: LAVA_DROP_VERT,
        fragmentShader: LAVA_DROP_FRAG,
        transparent: true,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(this.lavaDropGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      mesh.position.set(
        Math.cos(ang) * (0.3 + Math.random() * 1.1),
        -0.4 + Math.random() * 0.9,
        -0.5 + (Math.random() - 0.3) * 1.5
      );

      const speed = 5.5 + Math.random() * 8.5;
      const vel = new THREE.Vector3(
        Math.cos(ang) * speed,
        3.4 + Math.random() * 6.8,
        (Math.random() - 0.15) * 6.2
      );
      mesh.visible = false;
      mesh.renderOrder = 27;
      this.root.add(mesh);

      this.drops.push({
        mesh,
        mat,
        vel,
        gravity: -11.5 - Math.random() * 4.0,
        age: -(delay + Math.random() * 0.18),
        duration: duration * (0.65 + Math.random() * 0.5),
        radius: 0.35 + Math.random() * 0.72,
      });
    }
  }

  /** Layer 5: GPU Point-Sprite swirling incandescent volcanic embers & charred ash cinders */
  private spawnEmberCloud(count: number, delay: number, duration: number): void {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const lifeScales = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 2.4;
      positions[i * 3] = Math.cos(ang) * r;
      positions[i * 3 + 1] = -2.2 + Math.random() * 2.4;
      positions[i * 3 + 2] = -1.6 + Math.random() * 3.0;

      const outSpeed = 0.8 + Math.random() * 3.2;
      velocities[i * 3] = Math.cos(ang) * outSpeed;
      velocities[i * 3 + 1] = 1.6 + Math.random() * 4.2;
      velocities[i * 3 + 2] = (Math.random() - 0.3) * 2.6;

      seeds[i] = Math.random();
      sizes[i] = 14 + Math.random() * 34;
      lifeScales[i] = 0.75 + Math.random() * 0.65;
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
      vertexShader: EMBER_VERT,
      fragmentShader: EMBER_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 28;
    points.visible = false;
    this.root.add(points);

    this.emberClouds.push({
      points,
      geo,
      mat,
      age: -delay,
      duration,
    });
  }

  // ============================================================================
  // PER-FRAME UPDATE (Zero allocations, silky-smooth 60fps!)
  // ============================================================================
  public update(dt: number): void {
    this.elapsed += dt;

    // Flickering furnace under-lighting on the 3D belt armor while magma is erupting
    this.magmaLightEnergy = Math.max(0, this.magmaLightEnergy - dt * 0.58);
    if (this.magmaLightEnergy > 0.005) {
      const flicker = 0.8 + 0.2 * Math.sin(this.elapsed * 23.0) * Math.cos(this.elapsed * 13.7);
      this.magmaLight.intensity = this.magmaLightEnergy * 5.2 * flicker;
    } else {
      this.magmaLight.intensity = 0;
    }

    // 1. Update Caldera, Sculpted Magma Wings & Dual-Shell Volcanic Plume
    for (let i = this.shaderMeshes.length - 1; i >= 0; i--) {
      const item = this.shaderMeshes[i];
      item.age += dt;
      if (item.age < 0) {
        item.mesh.visible = false;
        continue;
      }
      const norm = item.age / item.duration;
      if (norm >= 1) {
        this.root.remove(item.mesh);
        if (item.ownGeo) item.geo.dispose();
        item.mat.dispose();
        this.shaderMeshes.splice(i, 1);
        continue;
      }

      item.mesh.visible = true;
      item.mat.uniforms.uTime.value = this.elapsed;
      item.mat.uniforms.uProgress.value = norm;

      if (item.scaleFrom && item.scaleTo) {
        const ease = 1 - Math.pow(1 - norm, 2.4);
        item.mesh.scale.lerpVectors(item.scaleFrom, item.scaleTo, ease);
      }
      if (item.spinY) {
        item.mesh.rotation.y += item.spinY * dt;
      }
      if (item.wingSwayDir) {
        item.mesh.rotation.z += item.wingSwayDir * dt;
      }
    }

    // 2. Update Tumbling 3D Crusted Basalt Magma Bombs
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.age += dt;
      if (b.age < 0) {
        b.mesh.visible = false;
        continue;
      }
      const norm = b.age / b.duration;
      if (norm >= 1) {
        this.root.remove(b.mesh);
        b.mat.dispose();
        this.bombs.splice(i, 1);
        continue;
      }

      b.mesh.visible = true;
      b.vel.y += b.gravity * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.rotVel.x * dt;
      b.mesh.rotation.y += b.rotVel.y * dt;
      b.mesh.rotation.z += b.rotVel.z * dt;
      b.mat.uniforms.uTime.value = this.elapsed;
      // Gradually cools from blazing magma fissures to dark smoking basalt
      b.mat.uniforms.uHeat.value = Math.max(0, 1.0 - Math.pow(norm, 1.45));
    }

    // 3. Update Velocity-Stretched Liquid Molten Lava Spatters
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      if (d.age < 0) {
        d.mesh.visible = false;
        continue;
      }
      const norm = d.age / d.duration;
      if (norm >= 1) {
        this.root.remove(d.mesh);
        d.mat.dispose();
        this.drops.splice(i, 1);
        continue;
      }

      d.mesh.visible = true;
      d.vel.y += d.gravity * dt;
      d.mesh.position.addScaledVector(d.vel, dt);

      const spd = d.vel.length();
      if (spd > 0.05) {
        _velDir.copy(d.vel).multiplyScalar(1 / spd);
        d.mesh.quaternion.setFromUnitVectors(_upAxis, _velDir);
      }
      // Teardrop velocity stretch for genuine viscous liquid lava droplets!
      const stretch = THREE.MathUtils.clamp(1.2 + spd * 0.24, 1.2, 4.2);
      const shrink = 1.0 - norm * 0.45;
      d.mesh.scale.set(d.radius * shrink, d.radius * stretch * shrink, d.radius * shrink);
      d.mat.uniforms.uHeat.value = Math.max(0, 1.0 - Math.pow(norm, 1.6));
    }

    // 4. Update GPU Volcanic Ember & Cinder Ash Clouds
    for (let i = this.emberClouds.length - 1; i >= 0; i--) {
      const ec = this.emberClouds[i];
      ec.age += dt;
      if (ec.age < 0) {
        ec.points.visible = false;
        continue;
      }
      const norm = ec.age / ec.duration;
      if (norm >= 1) {
        this.root.remove(ec.points);
        ec.geo.dispose();
        ec.mat.dispose();
        this.emberClouds.splice(i, 1);
        continue;
      }
      ec.points.visible = true;
      ec.mat.uniforms.uTime.value = this.elapsed;
      ec.mat.uniforms.uProgress.value = norm;
    }
  }

  public dispose(): void {
    for (const item of this.shaderMeshes) {
      this.root.remove(item.mesh);
      if (item.ownGeo) item.geo.dispose();
      item.mat.dispose();
    }
    this.shaderMeshes.length = 0;

    for (const b of this.bombs) {
      this.root.remove(b.mesh);
      b.mat.dispose();
    }
    this.bombs.length = 0;

    for (const d of this.drops) {
      this.root.remove(d.mesh);
      d.mat.dispose();
    }
    this.drops.length = 0;

    for (const ec of this.emberClouds) {
      this.root.remove(ec.points);
      ec.geo.dispose();
      ec.mat.dispose();
    }
    this.emberClouds.length = 0;

    this.basaltBombGeo.dispose();
    this.lavaDropGeo.dispose();
    this.calderaWallGeo.dispose();
    this.calderaFloorGeo.dispose();
    this.plumeCoreGeo.dispose();
    this.plumeSmokeGeo.dispose();
  }
}
