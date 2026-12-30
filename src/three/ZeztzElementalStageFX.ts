import * as THREE from 'three';

export type ElementalStageKind = 'physicam' | 'technolom' | 'esprim' | 'paradigm' | 'darkness';

const KIND_INDEX: Record<ElementalStageKind, number> = {
  physicam: 0,
  technolom: 1,
  esprim: 2,
  paradigm: 3,
  darkness: 4,
};

/**
 * ZeztzElementalStageFX — Parameterized Multi-Element GLSL Floor & Spatial Shell Engine
 * Elevates the 4 base Zeztz categories + Dark Zeztz to shader-driven 3D stage spectacles:
 * - 0 (Physicam): Crimson kinetic shockwave floor cracks + supersonic Mach pressure cone
 * - 1 (Technolom): Cyan holographic cyber-matrix floor + fluid spiral energy rings
 * - 2 (Esprim): Emerald hexagonal harmonic floor + refractive barrier dome
 * - 3 (Paradigm): Violet-gold gravitational singularity accretion swirl + lensing ring
 * - 4 (Darkness): Abyssal black-violet nightmare rift vortex + pulsing shadow cracks
 */
export class ZeztzElementalStageFX {
  public readonly root = new THREE.Group();

  private active = false;
  private elapsed = 0;
  private duration = 2.1;
  private isSuper = false;

  private readonly floorMesh: THREE.Mesh;
  private readonly floorMat: THREE.ShaderMaterial;

  private readonly shellMesh: THREE.Mesh;
  private readonly shellMat: THREE.ShaderMaterial;

  constructor() {
    this.root.visible = false;

    this.floorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uKind: { value: 0 },
        uColorA: { value: new THREE.Color('#ff2438') },
        uColorB: { value: new THREE.Color('#ff8a50') },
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
        uniform float uTime;
        uniform float uProgress;
        uniform float uKind;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uIntensity;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float vnoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float hexDist(vec2 p) {
          p = abs(p);
          float c = dot(p, normalize(vec2(1.0, 1.73205)));
          return max(c, p.x);
        }

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          float env = sin(min(1.0, uProgress * 4.0) * 1.570796) * (1.0 - smoothstep(0.64, 1.0, uProgress));
          float radialMask = (1.0 - smoothstep(0.58, 1.0, r)) * env;
          float ang = atan(p.y, p.x);

          float pattern = 0.0;
          float hotCore = 0.0;

          if (uKind < 0.5) {
            // 0: PHYSICAM — Kinetic shockwave rings + radial impact crater cracks
            float wave1 = exp(-pow((r - fract(uProgress * 1.75)) / 0.055, 2.0));
            float wave2 = exp(-pow((r - fract(uProgress * 1.75 + 0.45)) / 0.045, 2.0));
            float crackNoise = vnoise(vec2(ang * 4.5, r * 6.0));
            float cracks = pow(abs(sin(ang * 9.0 + crackNoise * 2.6)), 18.0) * smoothstep(0.12, 0.85, r);
            pattern = wave1 * 1.1 + wave2 * 0.75 + cracks * 0.95;
            hotCore = pow(wave1, 2.0) * 0.7 + cracks * 0.45;
          } else if (uKind < 1.5) {
            // 1: TECHNOLOM — Cyan digital cyber-grid + flowing fluid rings
            vec2 g = abs(fract(p * 6.5 - vec2(0.0, uTime * 0.6)) - 0.5);
            float grid = 1.0 - smoothstep(0.02, 0.06, min(g.x, g.y));
            float streamRing = 0.5 + 0.5 * sin(r * 22.0 - uTime * 11.0 + sin(ang * 4.0) * 1.2);
            float scan = exp(-pow((r - fract(uProgress * 1.4)) / 0.04, 2.0));
            pattern = grid * 0.65 + pow(streamRing, 3.0) * 0.6 + scan * 1.15;
            hotCore = scan * 0.85 + grid * scan * 0.6;
          } else if (uKind < 2.5) {
            // 2: ESPRIM — Emerald hexagonal harmonic lattice + healing ripples
            vec2 hp = p * 5.2;
            vec2 r2 = vec2(1.0, 1.73205);
            vec2 h = r2 * 0.5;
            vec2 a = mod(hp, r2) - h;
            vec2 b = mod(hp - h, r2) - h;
            vec2 gv = dot(a, a) < dot(b, b) ? a : b;
            float hd = 0.5 - hexDist(gv);
            float hexLine = 1.0 - smoothstep(0.015, 0.065, hd);
            float ripple = 0.5 + 0.5 * sin(r * 18.0 - uTime * 7.5);
            pattern = hexLine * (0.65 + 0.55 * ripple) + exp(-pow((r - 0.55) / 0.06, 2.0)) * 0.55;
            hotCore = hexLine * pow(ripple, 2.5) * 0.75;
          } else if (uKind < 3.5) {
            // 3: PARADIGM — Gravitational singularity accretion swirl + lensing rings
            float swirlAng = ang + 3.2 / (r + 0.25) - uTime * 3.8;
            float arms = pow(0.5 + 0.5 * sin(swirlAng * 3.0), 3.0);
            float horizon = exp(-pow((r - 0.32) / 0.04, 2.0));
            float outerLens = exp(-pow((r - 0.72) / 0.035, 2.0));
            pattern = arms * smoothstep(0.18, 0.78, r) * 0.9 + horizon * 1.35 + outerLens * 0.7;
            hotCore = horizon * 0.95;
          } else {
            // 4: DARKNESS — Abyssal nightmare vortex + jagged dark-violet rifts
            float swirl = ang - r * 4.5 + uTime * 2.4;
            float n = vnoise(vec2(cos(swirl) * 3.0, sin(swirl) * 3.0) + p * 3.5);
            float rift = smoothstep(0.58, 0.88, n) * (0.5 + 0.5 * sin(swirl * 5.0));
            float ring = exp(-pow((r - fract(uProgress * 1.3)) / 0.06, 2.0));
            pattern = rift * 1.2 + ring * 0.85;
            hotCore = pow(rift, 2.0) * 0.65;
          }

          vec3 col = mix(uColorA, uColorB, clamp(pattern * 0.65, 0.0, 1.0));
          col += vec3(1.0) * hotCore * 0.65;

          float alpha = clamp(radialMask * pattern * 0.85 * uIntensity, 0.0, 0.94);
          if (alpha < 0.015) discard;
          gl_FragColor = vec4(col * uIntensity, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(15.5, 15.5), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.set(0, -3.14, 0.2);
    this.floorMesh.renderOrder = 21;
    this.root.add(this.floorMesh);

    // Spatial Energy Shell (Fresnel dome / Mach pressure shell)
    this.shellMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0 },
        uColorA: { value: new THREE.Color('#ff2438') },
        uColorB: { value: new THREE.Color('#ff8a50') },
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
        uniform float uTime;
        uniform float uAlpha;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;

        void main() {
          float fresnel = pow(1.0 - clamp(abs(dot(normalize(vNormalView), normalize(vViewPos))), 0.0, 1.0), 2.5);
          float bands = 0.55 + 0.45 * sin(vUv.y * 28.0 - uTime * 14.0);
          vec3 col = mix(uColorA, uColorB, fresnel * 0.7 + bands * 0.3);
          float a = uAlpha * fresnel * (0.45 + 0.55 * bands);
          if (a < 0.015) discard;
          gl_FragColor = vec4(col, clamp(a, 0.0, 0.85));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.shellMesh = new THREE.Mesh(new THREE.SphereGeometry(2.8, 22, 16), this.shellMat);
    this.shellMesh.renderOrder = 23;
    this.root.add(this.shellMesh);
  }

  public trigger(kind: ElementalStageKind, colorA: string, colorB: string, isSuper: boolean): void {
    this.active = true;
    this.elapsed = 0;
    this.isSuper = isSuper;
    this.duration = isSuper ? 2.45 : 2.05;
    this.root.visible = true;

    this.floorMat.uniforms.uKind.value = KIND_INDEX[kind];
    this.floorMat.uniforms.uColorA.value.set(colorA);
    this.floorMat.uniforms.uColorB.value.set(colorB);

    this.shellMat.uniforms.uColorA.value.set(colorA);
    this.shellMat.uniforms.uColorB.value.set(colorB);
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

    const power = this.isSuper ? 1.2 : 0.96;
    this.floorMat.uniforms.uTime.value = this.elapsed;
    this.floorMat.uniforms.uProgress.value = norm;
    this.floorMat.uniforms.uIntensity.value = power;

    const shellEnv = Math.sin(Math.min(1, norm * 3.4) * (Math.PI / 2)) * (1 - Math.pow(norm, 1.9));
    this.shellMat.uniforms.uTime.value = this.elapsed;
    this.shellMat.uniforms.uAlpha.value = shellEnv * 0.62 * power;
    this.shellMesh.scale.setScalar(0.55 + Math.pow(norm, 0.5) * (this.isSuper ? 1.45 : 1.15));
    this.shellMesh.rotation.y += dt * 1.15;
  }

  public dispose(): void {
    this.floorMesh.geometry.dispose();
    this.floorMat.dispose();
    this.shellMesh.geometry.dispose();
    this.shellMat.dispose();
  }
}
