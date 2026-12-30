import * as THREE from 'three';
import type { AudioEnergy, PixelAnimKind } from '../types/driver';

export type BurstKind = 'henshin' | 'ability' | 'finisher' | 'superFinisher';

interface ActiveRing {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  duration: number;
  maxScale: number;
  spinSpeed: number;
}

interface ActiveVortexStream {
  mesh: THREE.Mesh;
  geo: THREE.TubeGeometry;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  spinSpeed: number;
  maxScale: number;
}

interface ActiveRayBeam {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  dir: THREE.Vector3;
  age: number;
  duration: number;
  speed: number;
  baseLength: number;
}

interface ActiveGyroHalo {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  rotVel: THREE.Vector3;
  maxScale: number;
}

let softOrbTex: THREE.CanvasTexture | null = null;
function getSoftOrbTexture(): THREE.CanvasTexture {
  if (softOrbTex) return softOrbTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 1, c, c, c);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.25)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  softOrbTex = new THREE.CanvasTexture(canvas);
  return softOrbTex;
}

const TRANSITION_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TRANSITION_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  void main() {
    // 4-stage alpha envelope: ramps in 0->0.34, holds full 0.34->0.72, clears cleanly by 0.86
    float inEnv = smoothstep(0.0, 0.34, uProgress);
    float outEnv = 1.0 - smoothstep(0.68, 0.86, uProgress);
    float env = inEnv * outEnv;
    if (env <= 0.001) discard;

    vec2 centered = vUv - 0.5;
    float dist = length(centered);
    float angle = atan(centered.y, centered.x);

    // Dream ripple waves + Exoskim horizontal scan lines
    float ripple = sin(dist * 26.0 - uTime * 11.0 + uProgress * 18.0) * 0.5 + 0.5;
    float scan = sin((vUv.y * 90.0) + uTime * 16.0) * 0.5 + 0.5;
    float streakBase = max(0.5 + 0.5 * sin(angle * 8.0 + uTime * 4.0), 0.0);
    float streak = streakBase * streakBase * streakBase;
    float gridNoise = hash(floor(vUv * 48.0) + floor(uTime * 12.0));

    vec3 col = mix(uColorA, uColorB, ripple * 0.65 + streak * 0.35);
    col += vec3(0.12, 0.9, 0.84) * scan * 0.22;
    col += vec3(1.0) * smoothstep(0.92, 1.0, gridNoise) * 0.35;

    // Radial edge feathering so curtain blends seamlessly into studio background
    float vignette = smoothstep(0.76, 0.12, dist);
    float alpha = env * vignette * (0.68 + 0.28 * ripple);

    gl_FragColor = vec4(col, alpha);
  }
`;

const RING_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RING_FRAGMENT = /* glsl */ `
  uniform float uAge;
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform float uStyle;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);

    // Primary shockwave plasma ring + crisp inner cyber-segmented CODE rune ring
    float outerR = 0.78;
    float outerThick = mix(0.13, 0.032, uAge);
    float outerDist = (r - outerR) / max(outerThick, 0.015);
    float outerRing = exp(-(outerDist * outerDist));

    float innerR = 0.54;
    float innerThick = mix(0.055, 0.018, uAge);
    float innerSegs = smoothstep(0.12, 0.32, sin(a * 12.0 + uTime * 9.0));
    float innerDist = (r - innerR) / max(innerThick, 0.012);
    float innerRing = exp(-(innerDist * innerDist)) * (0.35 + 0.65 * innerSegs);

    // Radial energy flare spokes
    float spokeWave = max(0.5 + 0.5 * sin(a * 16.0 - uTime * 14.0), 0.0);
    float spokeWave2 = spokeWave * spokeWave;
    float spokeDist = (r - 0.66) / 0.22;
    float spokes = (spokeWave2 * spokeWave2) * exp(-(spokeDist * spokeDist)) * 0.45;

    // Differentiated pattern by Capsem element style
    float pattern = 1.0;
    if (uStyle < 0.5) {
      // Impact: crisp kinetic shock notches
      pattern = 0.62 + 0.38 * sin(a * 12.0 - uTime * 12.0);
    } else if (uStyle < 1.5) {
      // Stream: helical fluid vortex arcs
      pattern = 0.52 + 0.48 * sin(a * 6.0 + r * 16.0 - uTime * 16.0);
    } else if (uStyle < 2.5) {
      // Recovery: harmonic lotus pulse
      pattern = 0.68 + 0.32 * cos(a * 8.0) * sin(uTime * 10.0);
    } else {
      // Wonder: prismatic warp segments
      pattern = 0.5 + 0.5 * sin(a * 18.0 + sin(r * 12.0) * 3.5);
    }

    float fade = (1.0 - smoothstep(0.32, 1.0, uAge)) * smoothstep(0.0, 0.07, uAge);
    float energy = (outerRing * pattern + innerRing * 0.9 + spokes);
    vec3 hotCore = mix(uColor, uAccent, clamp(pattern * 0.65 + innerRing * 0.5, 0.0, 1.0));
    hotCore += vec3(0.45) * smoothstep(0.75, 1.3, energy);

    float alpha = clamp(energy * fade * 0.96, 0.0, 1.0);
    if (alpha <= 0.004) discard;
    gl_FragColor = vec4(hotCore * 1.55, alpha);
  }
`;

/**
 * Custom GLSL Dream/Energy VFX & 4-Stage Zero-Pop Transition Engine.
 * Features multi-layered shockwave rings, 3D helical photon vortex streams,
 * 3D tilted gyroscopic energy halos, radial speed-line bursts, core flash,
 * and 240 swirling orbital energy particles.
 */
export class DreamEnergyFX {
  public readonly root = new THREE.Group();

  // Foreground 4-stage transition curtain (strictly in front of belt max +Z!)
  private readonly curtainMesh: THREE.Mesh;
  private readonly curtainMat: THREE.ShaderMaterial;
  private transitionActive = false;
  private transitionProgress = 1;
  private transitionDuration = 0.85;
  private transitionStartFade = 1;
  private transitionSwapped = false;
  private transitionSwapCallback: (() => void) | null = null;
  private transitionFadeCallback: ((fade: number) => void) | null = null;

  // Audio-reactive holographic floor halo
  private readonly floorHaloMesh: THREE.Mesh;
  private readonly floorHaloMat: THREE.MeshBasicMaterial;

  // Core ignition lens-flare flash at Capsem bay center
  private readonly coreFlashMesh: THREE.Mesh;
  private readonly coreFlashMat: THREE.MeshBasicMaterial;
  private coreFlashEnergy = 0;

  // Dynamic expanding GLSL rings, 3D spiral vortex streams, radial ray beams & 3D gyro halos
  private readonly activeRings: ActiveRing[] = [];
  private readonly activeVortices: ActiveVortexStream[] = [];
  private readonly activeRays: ActiveRayBeam[] = [];
  private readonly activeGyros: ActiveGyroHalo[] = [];
  private readonly ringGeo = new THREE.PlaneGeometry(2.8, 2.8);
  private readonly rayGeo = new THREE.PlaneGeometry(0.11, 1.0);
  private readonly gyroGeo = new THREE.TorusGeometry(1.35, 0.042, 10, 64);

  // 240 glowing swirling energy orb particles
  private readonly sparkPoints: THREE.Points;
  private readonly sparkMat: THREE.PointsMaterial;
  private readonly sparkPositions: Float32Array;
  private readonly sparkVelocities: Float32Array;
  private sparkEnergy = 0;
  private swirlDir: 1 | -1 = -1;

  private elapsed = 0;

  constructor() {
    // 1. 4-Stage Zero-Pop Transition Curtain (strict foreground Z clearance: z = 2.6)
    this.curtainMat = new THREE.ShaderMaterial({
      vertexShader: TRANSITION_VERTEX,
      fragmentShader: TRANSITION_FRAGMENT,
      uniforms: {
        uProgress: { value: 1.0 },
        uTime: { value: 0.0 },
        uColorA: { value: new THREE.Color('#ff2438') },
        uColorB: { value: new THREE.Color('#18d4c4') },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.curtainMesh = new THREE.Mesh(new THREE.PlaneGeometry(18, 12), this.curtainMat);
    this.curtainMesh.position.set(0, 0, 2.6);
    this.curtainMesh.renderOrder = 50;
    this.curtainMesh.visible = false;
    this.root.add(this.curtainMesh);

    // 2. Audio-reactive CODE holographic floor ring beneath belt
    this.floorHaloMat = new THREE.MeshBasicMaterial({
      color: 0x18d4c4,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.floorHaloMesh = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.22, 64), this.floorHaloMat);
    this.floorHaloMesh.rotation.x = -Math.PI / 2;
    this.floorHaloMesh.position.set(0, -3.15, -0.4);
    this.root.add(this.floorHaloMesh);

    // 3. Core ignition flash sprite
    this.coreFlashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: getSoftOrbTexture(),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.coreFlashMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), this.coreFlashMat);
    this.coreFlashMesh.position.set(0, 0, 1.55);
    this.coreFlashMesh.renderOrder = 32;
    this.root.add(this.coreFlashMesh);

    // 4. 240 soft glowing orbital Dream/Exoskim particles
    const count = 240;
    this.sparkPositions = new Float32Array(count * 3);
    this.sparkVelocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.resetSpark(i, true);
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    this.sparkMat = new THREE.PointsMaterial({
      color: 0x30f0dc,
      map: getSoftOrbTexture(),
      size: 0.24,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(sparkGeo, this.sparkMat);
    this.root.add(this.sparkPoints);
  }

  private resetSpark(index: number, initial = false): void {
    const i3 = index * 3;
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.55 + Math.random() * 4.6;
    this.sparkPositions[i3] = Math.cos(angle) * radius;
    this.sparkPositions[i3 + 1] = initial ? (Math.random() - 0.5) * 6.5 : -2.8 - Math.random() * 1.4;
    this.sparkPositions[i3 + 2] = (Math.random() - 0.5) * 2.8;

    this.sparkVelocities[i3] = (Math.random() - 0.5) * 0.55;
    this.sparkVelocities[i3 + 1] = 0.75 + Math.random() * 1.65;
    this.sparkVelocities[i3 + 2] = (Math.random() - 0.5) * 0.45;
  }

  /**
   * Startup shader precompile prevents a dropped frame on the very first form transition.
   */
  public precompile(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    this.curtainMesh.visible = true;
    this.curtainMat.uniforms.uProgress.value = 0.5;
    try {
      renderer.compile(this.root, camera);
    } catch {
      // ignore if WebGL context is still warming up or lost
    } finally {
      this.curtainMesh.visible = false;
      this.curtainMat.uniforms.uProgress.value = 1.0;
    }
  }

  /**
   * 4-Stage Zero-Pop Transition State Machine (0%->34%->72%->86%->100%).
   */
  public startFormTransition(options: {
    colorA: string;
    colorB: string;
    currentFade: number;
    onMidpointSwap: () => void;
    onFadeUpdate: (fade: number) => void;
  }): void {
    this.curtainMat.uniforms.uColorA.value.set(options.colorA);
    this.curtainMat.uniforms.uColorB.value.set(options.colorB);
    this.transitionStartFade = options.currentFade;
    this.transitionProgress = 0;
    this.transitionSwapped = false;
    this.transitionSwapCallback = options.onMidpointSwap;
    this.transitionFadeCallback = options.onFadeUpdate;
    this.transitionActive = true;
    this.curtainMesh.visible = true;
  }

  public setThemeColor(hex: string): void {
    this.floorHaloMat.color.set(hex);
    this.sparkMat.color.set(hex);
  }

  /** Subtle live energy shimmer when manually dragging the 3D Capsem */
  public triggerDragShimmer(localDelta: number): void {
    this.swirlDir = localDelta >= 0 ? 1 : -1;
    this.sparkEnergy = Math.min(2.2, this.sparkEnergy + Math.min(Math.abs(localDelta) * 0.015, 0.25));
  }

  public triggerBurst(
    kind: BurstKind,
    colorHex: string,
    accentHex: string,
    style: PixelAnimKind,
    direction: 1 | -1 = -1
  ): void {
    this.setThemeColor(colorHex);
    this.swirlDir = direction;
    const styleVal =
      style === 'impact' || style === 'transform' || style === 'wing' || style === 'plasma' || style === 'catastrom'
        ? 0
        : style === 'stream' || style === 'machinery' || style === 'projection' || style === 'booster'
          ? 1
          : style === 'recovery' || style === 'barrier' || style === 'orderm' || style === 'code'
            ? 2
            : 3;

    // 1. Multi-layer GLSL Cyber-Rune Shockwave Rings
    const ringCount = kind === 'superFinisher' ? 5 : kind === 'finisher' ? 4 : kind === 'henshin' ? 3 : 2;
    const baseMaxScale = kind === 'superFinisher' ? 6.8 : kind === 'finisher' ? 5.8 : kind === 'henshin' ? 5.2 : 4.1;

    for (let i = 0; i < ringCount; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: RING_VERTEX,
        fragmentShader: RING_FRAGMENT,
        uniforms: {
          uAge: { value: 0 },
          uTime: { value: this.elapsed + i * 0.4 },
          uColor: { value: new THREE.Color(colorHex) },
          uAccent: { value: new THREE.Color(i % 2 === 1 ? '#ffe478' : accentHex) },
          uStyle: { value: styleVal },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.position.set(0, 0, 1.4 + i * 0.18);
      mesh.rotation.z = i * 0.55;
      mesh.renderOrder = 20 + i;
      this.root.add(mesh);

      this.activeRings.push({
        mesh,
        mat,
        age: -i * 0.09,
        duration: 0.95 + i * 0.16,
        maxScale: baseMaxScale + i * 0.72,
        spinSpeed: direction * (i % 2 === 0 ? 1 : -1) * (1.8 + i * 0.65),
      });
    }

    // 2. 3D Helical Photon/Dream Energy Vortex Streams spiraling out of the Capsem
    const streamCount = kind === 'superFinisher' ? 6 : kind === 'finisher' ? 5 : kind === 'henshin' ? 4 : 3;
    for (let s = 0; s < streamCount; s++) {
      const baseAngle = (s / streamCount) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 18; k++) {
        const t = k / 18;
        const rad = 0.72 + t * 3.1;
        const theta = baseAngle + direction * t * Math.PI * 1.45;
        const zOff = 0.65 + Math.sin(t * Math.PI) * 1.15 - t * 0.75;
        pts.push(new THREE.Vector3(Math.cos(theta) * rad, Math.sin(theta) * rad, zOff));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 28, kind === 'superFinisher' ? 0.068 : 0.052, 6, false);
      const mat = new THREE.MeshBasicMaterial({
        color: s % 2 === 0 ? colorHex : accentHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 25;
      this.root.add(mesh);

      this.activeVortices.push({
        mesh,
        geo,
        mat,
        age: -s * 0.035,
        duration: 0.85 + (s % 2) * 0.18,
        spinSpeed: direction * (4.8 + s * 0.45),
        maxScale: kind === 'superFinisher' ? 2.2 : kind === 'finisher' ? 1.9 : 1.65,
      });
    }

    // 3. 3D Tilted Gyroscopic Energy Halos orbiting around the driver core
    const gyroCount = kind === 'superFinisher' ? 3 : kind === 'ability' ? 1 : 2;
    for (let g = 0; g < gyroCount; g++) {
      const mat = new THREE.MeshBasicMaterial({
        color: g === 1 ? '#ffe478' : g === 2 ? '#ffffff' : accentHex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.gyroGeo, mat);
      mesh.position.set(0, 0, 0.35);
      mesh.rotation.set(0.75 + g * 0.6, 0.45 - g * 0.8, g * 1.1);
      mesh.renderOrder = 24;
      this.root.add(mesh);

      this.activeGyros.push({
        mesh,
        mat,
        age: -g * 0.06,
        duration: 1.05 + g * 0.15,
        rotVel: new THREE.Vector3(2.8 * direction, 4.2 * (g % 2 === 0 ? 1 : -1), 3.4 * direction),
        maxScale: kind === 'superFinisher' ? 3.9 : kind === 'finisher' ? 3.4 : 2.9,
      });
    }

    // 4. Explosive Radial Speed-Line Light Streaks
    const rayCount = kind === 'superFinisher' ? 32 : kind === 'finisher' ? 24 : kind === 'henshin' ? 20 : 14;
    for (let r = 0; r < rayCount; r++) {
      const ang = (r / rayCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.15;
      const dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), (Math.random() - 0.35) * 0.45).normalize();
      const mat = new THREE.MeshBasicMaterial({
        color: r % 3 === 0 ? '#ffffff' : r % 2 === 0 ? colorHex : accentHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.rayGeo, mat);
      mesh.position.set(dir.x * 0.9, dir.y * 0.9, 1.25 + dir.z * 0.4);
      mesh.rotation.z = ang - Math.PI / 2;
      mesh.renderOrder = 28;
      this.root.add(mesh);

      this.activeRays.push({
        mesh,
        mat,
        dir,
        age: 0,
        duration: 0.48 + Math.random() * 0.28,
        speed: 7.5 + Math.random() * 6.5,
        baseLength: 1.1 + Math.random() * 1.6,
      });
    }

    // 5. Core Ignition Flash & Radial Swirl Particle Impulse
    this.coreFlashMat.color.set(accentHex).lerp(new THREE.Color(0xffffff), 0.5);
    this.coreFlashEnergy = kind === 'superFinisher' ? 1.55 : kind === 'finisher' ? 1.35 : 1.15;
    this.sparkEnergy = kind === 'superFinisher' ? 3.6 : kind === 'finisher' ? 2.9 : 2.3;

    // Kick particles into a radial/orbital vortex around the Capsem bay
    const count = this.sparkPositions.length / 3;
    for (let i = 0; i < count; i++) {
      if (i % 2 === 0) {
        const i3 = i * 3;
        const a = Math.random() * Math.PI * 2;
        const r = 0.65 + Math.random() * 1.6;
        this.sparkPositions[i3] = Math.cos(a) * r;
        this.sparkPositions[i3 + 1] = Math.sin(a) * r;
        this.sparkPositions[i3 + 2] = 0.6 + (Math.random() - 0.5) * 1.4;
        // Combine radial burst + tangential spin swirl
        const radialSpd = 1.6 + Math.random() * 2.8;
        const tanSpd = direction * (2.2 + Math.random() * 2.6);
        this.sparkVelocities[i3] = Math.cos(a) * radialSpd - Math.sin(a) * tanSpd;
        this.sparkVelocities[i3 + 1] = Math.sin(a) * radialSpd + Math.cos(a) * tanSpd;
        this.sparkVelocities[i3 + 2] = (Math.random() - 0.4) * 1.8;
      }
    }
  }

  public update(dt: number, audio: AudioEnergy): void {
    this.elapsed += dt;
    this.sparkEnergy = Math.max(0, this.sparkEnergy - dt * 1.15);
    this.coreFlashEnergy = Math.max(0, this.coreFlashEnergy - dt * 4.2);

    // Core ignition flash pulse (subtle, never blinds Capsem pixel art)
    if (this.coreFlashEnergy > 0.01) {
      this.coreFlashMesh.visible = true;
      this.coreFlashMat.opacity = Math.min(0.55, this.coreFlashEnergy * 0.46);
      const fScale = 0.65 + (1.6 - Math.min(1.5, this.coreFlashEnergy)) * 1.35;
      this.coreFlashMesh.scale.setScalar(fScale);
      this.coreFlashMesh.rotation.z += dt * 4.5 * this.swirlDir;
    } else {
      this.coreFlashMesh.visible = false;
    }

    // 1. Update 4-Stage Zero-Pop Transition Curtain
    if (this.transitionActive) {
      this.transitionProgress = Math.min(1, this.transitionProgress + dt / this.transitionDuration);
      const p = this.transitionProgress;
      this.curtainMat.uniforms.uProgress.value = p;
      this.curtainMat.uniforms.uTime.value = this.elapsed;

      if (p < 0.34) {
        const t = p / 0.34;
        this.transitionFadeCallback?.(THREE.MathUtils.lerp(this.transitionStartFade, 0, t));
      } else if (p < 0.72) {
        this.transitionFadeCallback?.(0);
        if (!this.transitionSwapped) {
          this.transitionSwapped = true;
          this.transitionSwapCallback?.();
        }
      } else if (p < 0.86) {
        const t = (p - 0.72) / 0.14;
        this.transitionFadeCallback?.(t * 0.25);
      } else {
        this.curtainMesh.visible = false;
        const t = (p - 0.86) / 0.14;
        this.transitionFadeCallback?.(THREE.MathUtils.lerp(0.25, 1.0, t));
      }

      if (p >= 1) {
        this.transitionActive = false;
        this.curtainMesh.visible = false;
        this.transitionFadeCallback?.(1.0);
      }
    }

    // 2. Update expanding GLSL shockwave rings
    for (let i = this.activeRings.length - 1; i >= 0; i--) {
      const ring = this.activeRings[i];
      ring.age += dt;
      if (ring.age < 0) {
        ring.mesh.visible = false;
        continue;
      }
      ring.mesh.visible = true;
      const norm = ring.age / ring.duration;
      if (norm >= 1) {
        this.root.remove(ring.mesh);
        ring.mat.dispose();
        this.activeRings.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - norm, 3);
      ring.mesh.scale.setScalar(0.42 + easeOut * ring.maxScale);
      ring.mesh.rotation.z += ring.spinSpeed * dt;
      ring.mat.uniforms.uAge.value = norm;
      ring.mat.uniforms.uTime.value = this.elapsed;
    }

    // 3. Update 3D helical photon vortex streams
    for (let i = this.activeVortices.length - 1; i >= 0; i--) {
      const v = this.activeVortices[i];
      v.age += dt;
      if (v.age < 0) {
        v.mesh.visible = false;
        continue;
      }
      v.mesh.visible = true;
      const norm = v.age / v.duration;
      if (norm >= 1) {
        this.root.remove(v.mesh);
        v.geo.dispose();
        v.mat.dispose();
        this.activeVortices.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - norm, 2.5);
      v.mesh.scale.setScalar(0.45 + easeOut * v.maxScale);
      v.mesh.rotation.z += v.spinSpeed * dt * (1.25 - norm * 0.65);
      v.mesh.rotation.x = Math.sin(norm * Math.PI) * 0.35;
      v.mat.opacity = Math.sin(norm * Math.PI) * 0.92;
    }

    // 4. Update 3D gyroscopic halos
    for (let i = this.activeGyros.length - 1; i >= 0; i--) {
      const g = this.activeGyros[i];
      g.age += dt;
      if (g.age < 0) {
        g.mesh.visible = false;
        continue;
      }
      g.mesh.visible = true;
      const norm = g.age / g.duration;
      if (norm >= 1) {
        this.root.remove(g.mesh);
        g.mat.dispose();
        this.activeGyros.splice(i, 1);
        continue;
      }
      const easeOut = 1 - Math.pow(1 - norm, 3);
      g.mesh.scale.setScalar(0.5 + easeOut * g.maxScale);
      g.mesh.rotation.x += g.rotVel.x * dt;
      g.mesh.rotation.y += g.rotVel.y * dt;
      g.mesh.rotation.z += g.rotVel.z * dt;
      g.mat.opacity = (1 - norm) * Math.min(1, norm * 6) * 0.88;
    }

    // 5. Update radial speed-line burst streaks
    for (let i = this.activeRays.length - 1; i >= 0; i--) {
      const r = this.activeRays[i];
      r.age += dt;
      const norm = r.age / r.duration;
      if (norm >= 1) {
        this.root.remove(r.mesh);
        r.mat.dispose();
        this.activeRays.splice(i, 1);
        continue;
      }
      r.mesh.position.addScaledVector(r.dir, r.speed * dt * (1.1 - norm * 0.55));
      r.mesh.scale.set(1.0 - norm * 0.55, r.baseLength * (1.25 - norm * 0.6), 1);
      r.mat.opacity = (1 - norm) * 0.95;
    }

    // 6. Audio-reactive floor halo & 240 swirling energy particles
    const haloScale = 1 + audio.bass * 0.25 + this.sparkEnergy * 0.18;
    this.floorHaloMesh.scale.setScalar(haloScale);
    this.floorHaloMat.opacity = THREE.MathUtils.clamp(0.22 + audio.overall * 0.45 + this.sparkEnergy * 0.2, 0.16, 0.8);

    const speedMult = 1 + audio.mid * 2.2 + this.sparkEnergy * 2.4;
    const swirlForce = this.sparkEnergy * 1.45 * this.swirlDir;
    const posAttr = this.sparkPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const count = this.sparkPositions.length / 3;
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const px = this.sparkPositions[i3];
      const py = this.sparkPositions[i3 + 1];

      // Add gentle orbital swirl during bursts
      if (Math.abs(swirlForce) > 0.05) {
        const dist = Math.hypot(px, py) + 0.35;
        this.sparkPositions[i3] += (-py / dist) * swirlForce * dt;
        this.sparkPositions[i3 + 1] += (px / dist) * swirlForce * dt;
      }

      this.sparkPositions[i3] += this.sparkVelocities[i3] * dt * speedMult;
      this.sparkPositions[i3 + 1] += this.sparkVelocities[i3 + 1] * dt * speedMult;
      this.sparkPositions[i3 + 2] += this.sparkVelocities[i3 + 2] * dt * speedMult;

      // Gently damp burst velocities back toward calm ambient drift
      this.sparkVelocities[i3] *= Math.exp(-0.9 * dt);
      this.sparkVelocities[i3 + 2] *= Math.exp(-0.9 * dt);

      if (Math.abs(this.sparkPositions[i3]) > 7.5 || this.sparkPositions[i3 + 1] > 4.8 || this.sparkPositions[i3 + 1] < -4.8) {
        this.resetSpark(i, false);
      }
    }
    posAttr.needsUpdate = true;
    this.sparkMat.opacity = THREE.MathUtils.clamp(0.32 + audio.high * 0.45 + this.sparkEnergy * 0.28, 0.26, 0.94);
  }
}
