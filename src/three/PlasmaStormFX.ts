import * as THREE from 'three';

export type PlasmaBurstMode = 'ability' | 'henshin' | 'finisher' | 'superFinisher';

const GLSL_PLASMA_NOISE = /* glsl */ `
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
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise2(p);
    p = rot * p * 2.05 + vec2(11.3, 23.7);
    a *= 0.5;
  }
  return v;
}

float voronoiArc(vec2 x) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return sqrt(d2) - sqrt(d1);
}
`;

interface PlasmaSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  delay: number;
  life: number;
  age: number;
}

/**
 * PlasmaStormFX — High-Voltage Golden Electromagnetic Storm GLSL Engine
 * Designed for Zeztz Inazuma Plasma & Booster forms:
 * 1. GLSL Ionized Voronoi Arc Floor (crackling amber-gold & white-hot discharge web)
 * 2. GLSL High-Voltage Plasma Corona Dome (Fresnel electric shell with scrolling plasma arcs)
 * 3. Dual Tilted Hyper-Speed Electromagnetic Orbital Rings
 * 4. Pre-allocated White-Gold Ionized Spark Streaks
 */
export class PlasmaStormFX {
  public readonly root = new THREE.Group();

  private active = false;
  private elapsed = 0;
  private duration = 2.3;
  private mode: PlasmaBurstMode = 'finisher';

  private readonly floorMesh: THREE.Mesh;
  private readonly floorMat: THREE.ShaderMaterial;

  private readonly domeMesh: THREE.Mesh;
  private readonly domeMat: THREE.ShaderMaterial;

  private readonly empRings: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; tiltX: number; tiltZ: number; spin: number }[] = [];

  private readonly sparkGeo = new THREE.BoxGeometry(0.05, 0.05, 0.72);
  private readonly sparkMat: THREE.MeshBasicMaterial;
  private readonly sparks: PlasmaSpark[] = [];

  constructor() {
    this.root.visible = false;

    // 1. GLSL Ionized Voronoi Arc Floor
    this.floorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uIntensity: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        ${GLSL_PLASMA_NOISE}
        uniform float uTime;
        uniform float uProgress;
        uniform float uIntensity;
        varying vec2 vUv;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          float env = sin(min(1.0, uProgress * 4.2) * 1.570796) * (1.0 - smoothstep(0.62, 1.0, uProgress));
          float strobe = 0.78 + 0.22 * sin(uTime * 42.0);

          // Domain-warped high-voltage Voronoi discharge web
          vec2 warp = vec2(fbm2(p * 3.5 + uTime * 2.8), fbm2(p * 3.5 - uTime * 2.4 + 4.2));
          float v1 = voronoiArc(p * 5.2 + warp * 1.15);
          float v2 = voronoiArc(p * 9.5 - warp * 0.85 + vec2(uTime * 1.4, -uTime * 1.1));
          float bolt1 = 1.0 - smoothstep(0.008, 0.062, v1);
          float bolt2 = 1.0 - smoothstep(0.005, 0.042, v2);

          // Expanding EMP discharge shockwave ring
          float empRadius = fract(uProgress * 1.85);
          float empRing = exp(-pow((r - empRadius) / 0.045, 2.0)) * (1.0 - empRadius);

          vec3 amberGold = vec3(1.12, 0.72, 0.12);
          vec3 plasmaYellow = vec3(1.15, 0.96, 0.34);
          vec3 whiteHot = vec3(1.15, 1.12, 1.0);

          vec3 col = amberGold * (bolt2 * 0.8 + empRing * 0.95);
          col += plasmaYellow * (bolt1 * 1.25 + empRing * 0.75);
          col += whiteHot * (pow(bolt1, 2.4) * 0.95 + pow(empRing, 2.0) * 0.5);

          float radialMask = (1.0 - smoothstep(0.55, 1.0, r)) * env * strobe;
          float a = clamp(radialMask * (bolt1 * 0.85 + bolt2 * 0.45 + empRing * 0.75) * uIntensity, 0.0, 0.96);
          if (a < 0.015) discard;
          gl_FragColor = vec4(col * uIntensity, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.set(0, -3.14, 0.2);
    this.floorMesh.renderOrder = 21;
    this.root.add(this.floorMesh);

    // 2. GLSL High-Voltage Plasma Corona Dome
    this.domeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        ${GLSL_PLASMA_NOISE}
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;

        void main() {
          float fresnel = pow(1.0 - clamp(abs(dot(normalize(vNormalView), normalize(vViewPos))), 0.0, 1.0), 2.4);
          vec2 uv = vec2(vUv.x * 8.0 + uTime * 2.2, vUv.y * 5.0 - uTime * 1.8);
          float arc = 1.0 - smoothstep(0.01, 0.095, voronoiArc(uv + fbm2(uv * 0.7) * 0.8));
          vec3 col = mix(vec3(1.1, 0.78, 0.14), vec3(1.15, 1.12, 0.92), arc * 0.7 + fresnel * 0.4);
          float a = uAlpha * (fresnel * 0.55 + arc * 0.65);
          if (a < 0.015) discard;
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.9));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.domeMesh = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 18), this.domeMat);
    this.domeMesh.renderOrder = 24;
    this.root.add(this.domeMesh);

    // 3. Dual Tilted Electromagnetic Orbital Rings
    const ringGeo = new THREE.TorusGeometry(2.75, 0.065, 8, 64);
    const ringConfigs = [
      { tiltX: 1.18, tiltZ: 0.36, spin: 5.8 },
      { tiltX: -1.12, tiltZ: -0.44, spin: -6.4 },
    ];
    for (const cfg of ringConfigs) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAlpha: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uAlpha;
          varying vec2 vUv;
          void main() {
            float flow = 0.5 + 0.5 * sin(vUv.x * 37.699 - uTime * 26.0);
            float core = pow(flow, 2.2);
            vec3 col = mix(vec3(1.12, 0.76, 0.12), vec3(1.2, 1.16, 0.98), core);
            gl_FragColor = vec4(col, uAlpha * (0.45 + 0.55 * core));
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.rotation.set(cfg.tiltX, 0, cfg.tiltZ);
      mesh.renderOrder = 26;
      this.root.add(mesh);
      this.empRings.push({ mesh, mat, tiltX: cfg.tiltX, tiltZ: cfg.tiltZ, spin: cfg.spin });
    }

    // 4. Pre-allocated High-Speed Ionized Spark Streaks
    this.sparkMat = new THREE.MeshBasicMaterial({
      color: 0xfff08a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < 40; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      mesh.visible = false;
      mesh.renderOrder = 28;
      this.root.add(mesh);
      this.sparks.push({ mesh, vel: new THREE.Vector3(), delay: 0, life: 0.6, age: 0 });
    }
  }

  public trigger(mode: PlasmaBurstMode): void {
    this.mode = mode;
    this.active = true;
    this.elapsed = 0;
    this.duration = mode === 'superFinisher' ? 2.65 : mode === 'finisher' ? 2.25 : mode === 'henshin' ? 1.85 : 1.05;
    this.root.visible = true;

    const isBig = mode === 'finisher' || mode === 'superFinisher';
    const impactDelay = isBig ? 1.04 : 0.35;
    const count = mode === 'superFinisher' ? 40 : mode === 'finisher' ? 30 : 18;

    for (let i = 0; i < this.sparks.length; i++) {
      const sp = this.sparks[i];
      if (i >= count) {
        sp.age = 999;
        sp.mesh.visible = false;
        continue;
      }
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.8;
      const spd = 8.5 + Math.random() * 9.5;
      sp.mesh.position.set((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, 0.3);
      sp.vel.set(Math.cos(theta) * Math.cos(phi) * spd, Math.sin(phi) * spd, Math.sin(theta) * Math.cos(phi) * spd + 2.2);
      sp.mesh.lookAt(sp.mesh.position.clone().add(sp.vel));
      sp.delay = impactDelay + Math.random() * 0.16;
      sp.life = 0.42 + Math.random() * 0.36;
      sp.age = 0;
      sp.mesh.visible = false;
    }
  }

  public update(dt: number): void {
    if (!this.active) return;
    this.elapsed += dt;
    const norm = this.elapsed / this.duration;
    if (norm >= 1) {
      this.active = false;
      this.root.visible = false;
      return;
    }

    const power = this.mode === 'superFinisher' ? 1.25 : this.mode === 'finisher' ? 1.0 : this.mode === 'henshin' ? 0.82 : 0.55;

    this.floorMat.uniforms.uTime.value = this.elapsed;
    this.floorMat.uniforms.uProgress.value = norm;
    this.floorMat.uniforms.uIntensity.value = power;

    const domeEnv = Math.sin(Math.min(1, norm * 3.2) * (Math.PI / 2)) * (1 - Math.pow(norm, 2.0));
    this.domeMat.uniforms.uTime.value = this.elapsed;
    this.domeMat.uniforms.uAlpha.value = domeEnv * 0.72 * power;
    this.domeMesh.scale.setScalar(0.65 + Math.pow(norm, 0.55) * 1.15);
    this.domeMesh.rotation.y += dt * 1.4;

    for (const r of this.empRings) {
      r.mat.uniforms.uTime.value = this.elapsed;
      r.mat.uniforms.uAlpha.value = domeEnv * 0.85 * power;
      r.mesh.rotation.y += r.spin * dt;
      r.mesh.scale.setScalar(0.75 + norm * 0.85);
    }

    let anySpark = false;
    for (const sp of this.sparks) {
      if (this.elapsed < sp.delay || sp.age >= sp.life) {
        sp.mesh.visible = false;
        continue;
      }
      sp.age += dt;
      const sn = sp.age / sp.life;
      if (sn >= 1) {
        sp.mesh.visible = false;
        continue;
      }
      anySpark = true;
      sp.mesh.visible = true;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.scale.set(1, 1, 1.2 - sn * 0.8);
    }
    this.sparkMat.opacity = anySpark ? 0.9 : 0;
  }

  public dispose(): void {
    this.floorMesh.geometry.dispose();
    this.floorMat.dispose();
    this.domeMesh.geometry.dispose();
    this.domeMat.dispose();
    for (const r of this.empRings) r.mat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
  }
}
