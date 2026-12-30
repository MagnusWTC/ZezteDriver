import * as THREE from 'three';

export type OrdermBurstMode = 'ability' | 'henshin' | 'finisher' | 'superFinisher';

// ============================================================================
// SHARED GLSL PROCEDURAL GLACIAL CRYSTAL & ASTROLABE SHADER LIBRARY
// - Voronoi F2-F1 crystalline fracture edges (sub-zero ice plates)
// - Refracted diamond caustic filaments + Fresnel ice-blue rim glow
// - Procedural polar-coordinate astrolabe dial & geometric judgment lattice
// ============================================================================
const GLSL_GLACIAL_COMMON = /* glsl */ `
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
    p = rot * p * 2.02 + vec2(13.4, 29.1);
    a *= 0.5;
  }
  return v;
}

vec2 voronoiIceEdge(vec2 x, float jitter) {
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
`;

interface GlacialShard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  delay: number;
  life: number;
  age: number;
  baseScale: number;
}

interface FrostMistPuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  delay: number;
  life: number;
  age: number;
  startScale: number;
  endScale: number;
}

/**
 * OrdermCrystalFX — Photorealistic GLSL Absolute-Zero Glacial & Astrolabe Engine
 * Mirror counterpart to CatastromMagmaFX for Kamen Rider Zeztz Dualmare Orderm:
 * 1. GLSL Glacial Voronoi Cracked Floor (rapid sub-zero freeze expansion + glowing cyan ice veins)
 * 2. 3D Sculpted Refractive Ice-Crystal Twin Wings (Fresnel refraction + caustic shimmer)
 * 3. 3-Layer Counter-Rotating GLSL Polar Astrolabe Rings (procedural ticks, hex geometry, scan arcs)
 * 4. 8 Converging GLSL Orbital Judgment Laser Beams (animated longitudinal pulse flow)
 * 5. Pre-allocated Glacial Prism Shards & Volumetric Sub-Zero Frost Mist
 */
export class OrdermCrystalFX {
  public readonly root = new THREE.Group();

  private active = false;
  private elapsed = 0;
  private duration = 2.4;
  private mode: OrdermBurstMode = 'finisher';

  // 1. Glacial Voronoi Floor
  private readonly floorMesh: THREE.Mesh;
  private readonly floorMat: THREE.ShaderMaterial;

  // 2. Sculpted 3D Crystal Wings
  private readonly wingsGroup = new THREE.Group();
  private readonly wingMat: THREE.ShaderMaterial;
  private readonly wingBlades: { mesh: THREE.Mesh; side: number; index: number; restRotZ: number }[] = [];

  // 3. 3-Layer GLSL Polar Astrolabe Rings
  private readonly astrolabeRings: {
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    spinSpeed: number;
    baseScale: number;
    targetScale: number;
  }[] = [];

  // 4. Converging GLSL Judgment Lasers
  private readonly laserGroup = new THREE.Group();
  private readonly laserMat: THREE.ShaderMaterial;
  private readonly lasers: { mesh: THREE.Mesh; delay: number }[] = [];

  // 5. Pre-allocated Shards & Mist Pools
  private readonly shardGeo = new THREE.OctahedronGeometry(0.26, 0);
  private readonly shardMat: THREE.ShaderMaterial;
  private readonly shards: GlacialShard[] = [];
  private readonly mistGeo = new THREE.PlaneGeometry(1, 1);
  private readonly mistTex: THREE.CanvasTexture;
  private readonly mists: FrostMistPuff[] = [];

  constructor() {
    this.root.visible = false;

    // 1. GLSL Glacial Voronoi Cracked Floor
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
        ${GLSL_GLACIAL_COMMON}
        uniform float uTime;
        uniform float uProgress;
        uniform float uIntensity;
        varying vec2 vUv;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;

          // Rapid freeze-front expansion from center outward
          float freezeFront = smoothstep(0.0, 0.34, uProgress) * 1.15;
          float insideFreeze = 1.0 - smoothstep(freezeFront - 0.18, freezeFront, r);
          if (insideFreeze <= 0.005) discard;

          float fadeOut = 1.0 - smoothstep(0.66, 1.0, uProgress);
          float angle = atan(p.y, p.x);

          // Hexagonal symmetry warp + crisp Voronoi ice fractures
          vec2 uvIce = p * 4.8 + vec2(fbm2(p * 3.2) * 0.22);
          vec2 vor = voronoiIceEdge(uvIce, 0.82);
          float crack = 1.0 - smoothstep(0.015, 0.085, vor.x);
          float fineCrack = 1.0 - smoothstep(0.006, 0.032, voronoiIceEdge(p * 11.5, 0.78).x);

          // Concentric geometric astrolabe ring etchings on the frozen floor
          float ring1 = exp(-pow((r - 0.44) / 0.014, 2.0));
          float ring2 = exp(-pow((r - 0.76) / 0.016, 2.0));
          float radialSpoke = pow(abs(cos(angle * 6.0 + uTime * 0.35)), 24.0) * smoothstep(0.2, 0.78, r);

          // Crisp crystal plate specular shimmer
          float plateShimmer = 0.22 + 0.32 * vnoise2(p * 8.0 + vor.y * 5.0);
          vec3 deepIce = vec3(0.05, 0.22, 0.44);
          vec3 brightCyan = vec3(0.24, 0.82, 1.08);
          vec3 whiteFrost = vec3(0.92, 0.98, 1.15);

          vec3 col = deepIce * plateShimmer;
          col += brightCyan * (crack * 1.15 + fineCrack * 0.55 + (ring1 + ring2) * 0.95 + radialSpoke * 0.65);
          col += whiteFrost * (pow(crack, 2.4) * 0.85 + ring1 * 0.45);

          // Expanding shockwave frost rim right at the freezeFront
          float rimWave = exp(-pow((r - freezeFront + 0.08) / 0.055, 2.0));
          col += whiteFrost * rimWave * 1.1;

          float radialMask = (1.0 - smoothstep(0.65, 1.0, r)) * insideFreeze * fadeOut;
          float alpha = clamp(radialMask * (0.42 + crack * 0.58 + rimWave * 0.4) * uIntensity, 0.0, 0.96);
          gl_FragColor = vec4(col * uIntensity, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(16.5, 16.5), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.set(0, -3.14, 0.2);
    this.floorMesh.renderOrder = 21;
    this.root.add(this.floorMesh);

    // 2. Sculpted 3D Refractive Ice-Crystal Twin Wings
    this.wingMat = new THREE.ShaderMaterial({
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
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        ${GLSL_GLACIAL_COMMON}
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;

        void main() {
          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewPos);
          float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.2);

          // Internal crystalline caustic filaments flowing from root to blade tip
          vec2 caustUv = vec2(vUv.x * 5.5 - uTime * 1.6, vUv.y * 2.8);
          vec2 vor = voronoiIceEdge(caustUv, 0.76);
          float vein = 1.0 - smoothstep(0.02, 0.14, vor.x);

          // Tip-to-root energy gradient
          float tipGlow = smoothstep(0.15, 0.95, vUv.x);
          vec3 coreBlue = vec3(0.14, 0.56, 0.95);
          vec3 iceCyan = vec3(0.42, 0.92, 1.15);
          vec3 specWhite = vec3(0.95, 0.99, 1.18);

          vec3 col = mix(coreBlue, iceCyan, tipGlow * 0.7 + fresnel * 0.5);
          col += iceCyan * vein * 0.78;
          col += specWhite * (pow(fresnel, 1.6) * 0.92 + pow(vein, 2.2) * 0.55);

          float edgeTaper = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
          float a = clamp(uAlpha * (0.48 + fresnel * 0.52 + vein * 0.28) * (0.35 + 0.65 * edgeTaper), 0.0, 0.95);
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Build 5 faceted crystal wing-blades per side (symmetric mirror of Catastrom's lava wings!)
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.85, 0.34);
    bladeShape.lineTo(3.6, 0.12);
    bladeShape.lineTo(4.2, 0.0);
    bladeShape.lineTo(3.4, -0.16);
    bladeShape.lineTo(0.75, -0.22);
    bladeShape.closePath();

    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 1,
    });
    bladeGeo.translate(0, 0, -0.05);

    const bladeSpecs = [
      { rotZ: 0.62, scaleX: 1.18, scaleY: 1.05, y: 0.52, z: -0.95 },
      { rotZ: 0.32, scaleX: 1.32, scaleY: 1.12, y: 0.25, z: -1.08 },
      { rotZ: 0.04, scaleX: 1.15, scaleY: 0.96, y: -0.02, z: -1.0 },
      { rotZ: -0.26, scaleX: 0.96, scaleY: 0.85, y: -0.26, z: -0.92 },
      { rotZ: -0.54, scaleX: 0.78, scaleY: 0.72, y: -0.46, z: -0.85 },
    ];

    for (const side of [-1, 1] as const) {
      bladeSpecs.forEach((spec, idx) => {
        const mesh = new THREE.Mesh(bladeGeo, this.wingMat);
        mesh.position.set(side * 0.72, spec.y, spec.z);
        mesh.scale.set(side * spec.scaleX, spec.scaleY, 1);
        mesh.rotation.z = side * spec.rotZ;
        mesh.rotation.y = -side * 0.24;
        mesh.renderOrder = 25;
        this.wingsGroup.add(mesh);
        this.wingBlades.push({ mesh, side, index: idx, restRotZ: side * spec.rotZ });
      });
    }
    this.root.add(this.wingsGroup);

    // 3. 3-Layer Counter-Rotating GLSL Polar Astrolabe Rings
    const ringDefs = [
      { z: -0.65, spin: 1.25, baseScale: 2.2, targetScale: 5.8, ticks: 24.0 },
      { z: 0.75, spin: -1.85, baseScale: 4.9, targetScale: 2.8, ticks: 12.0 },
      { z: 1.95, spin: 2.45, baseScale: 1.5, targetScale: 4.3, ticks: 36.0 },
    ];
    const astroGeo = new THREE.PlaneGeometry(1, 1);
    for (const def of ringDefs) {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uAlpha: { value: 0 },
          uTicks: { value: def.ticks },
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
          uniform float uTicks;
          varying vec2 vUv;

          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.0 || r < 0.25) discard;
            float ang = atan(p.y, p.x);

            // Outer & inner precision astrolabe circles
            float outerRing = exp(-pow((r - 0.91) / 0.018, 2.0));
            float midRing = exp(-pow((r - 0.73) / 0.013, 2.0));
            float innerRing = exp(-pow((r - 0.52) / 0.012, 2.0));

            // Degree calibration ticks between midRing and outerRing
            float tickBand = smoothstep(0.75, 0.77, r) * (1.0 - smoothstep(0.88, 0.90, r));
            float ticks = pow(max(0.0, cos(ang * uTicks)), 16.0) * tickBand;

            // Hexagonal sacred geometry inscribed polygon
            float hexAng = mod(ang + 3.14159265, 1.04719755) - 0.52359877;
            float hexR = 0.72 / max(0.25, cos(hexAng));
            float hexEdge = exp(-pow((r - hexR) / 0.016, 2.0));

            // Rotating scanline sweep arc
            float sweep = smoothstep(0.35, 1.0, cos(ang - uTime * 3.8)) * smoothstep(0.5, 0.9, r) * (1.0 - smoothstep(0.9, 0.95, r));

            float lineMask = outerRing * 1.15 + midRing * 0.85 + innerRing * 0.75 + ticks * 0.9 + hexEdge * 0.95 + sweep * 0.35;
            if (lineMask < 0.02) discard;

            vec3 iceBlue = vec3(0.26, 0.84, 1.08);
            vec3 pureWhite = vec3(0.95, 0.99, 1.2);
            vec3 col = mix(iceBlue, pureWhite, clamp(lineMask * 0.55, 0.0, 1.0));
            gl_FragColor = vec4(col, clamp(lineMask * uAlpha * 0.88, 0.0, 0.95));
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(astroGeo, mat);
      mesh.position.set(0, 0, def.z);
      mesh.renderOrder = 26;
      this.root.add(mesh);
      this.astrolabeRings.push({
        mesh,
        mat,
        spinSpeed: def.spin,
        baseScale: def.baseScale,
        targetScale: def.targetScale,
      });
    }

    // 4. Converging GLSL Orbital Judgment Laser Lattice (8 precision beams)
    this.laserMat = new THREE.ShaderMaterial({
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
          float pulse = 0.65 + 0.35 * sin(vUv.y * 28.0 - uTime * 22.0);
          float ends = sin(vUv.y * 3.14159265);
          vec3 col = mix(vec3(0.28, 0.86, 1.15), vec3(1.0, 1.0, 1.18), pulse * 0.65);
          gl_FragColor = vec4(col, uAlpha * ends * (0.65 + 0.35 * pulse));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const laserGeo = new THREE.CylinderGeometry(0.036, 0.036, 10.4, 8, 1, true);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const mesh = new THREE.Mesh(laserGeo, this.laserMat);
      mesh.position.set(Math.cos(angle) * 2.15, Math.sin(angle) * 2.15, 0.9);
      mesh.rotation.z = angle + Math.PI / 2;
      mesh.rotation.x = 0.2;
      mesh.renderOrder = 27;
      this.laserGroup.add(mesh);
      this.lasers.push({ mesh, delay: 0.16 + i * 0.04 });
    }
    this.root.add(this.laserGroup);

    // 5. Pre-allocated Glacial Prism Shards (44 octahedrons with Fresnel ice shader)
    this.shardMat = new THREE.ShaderMaterial({
      uniforms: {
        uAlpha: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAlpha;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          float f = pow(1.0 - clamp(abs(dot(normalize(vNormalView), normalize(vViewPos))), 0.0, 1.0), 1.8);
          vec3 col = mix(vec3(0.28, 0.85, 1.12), vec3(1.0, 1.0, 1.2), f);
          gl_FragColor = vec4(col, uAlpha * (0.62 + 0.38 * f));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (let i = 0; i < 44; i++) {
      const mesh = new THREE.Mesh(this.shardGeo, this.shardMat);
      mesh.visible = false;
      mesh.renderOrder = 28;
      this.root.add(mesh);
      this.shards.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        delay: 0,
        life: 1,
        age: 0,
        baseScale: 1,
      });
    }

    // Sub-Zero Frost Mist Puffs (18 soft radial puffs)
    const mistCanvas = document.createElement('canvas');
    mistCanvas.width = 128;
    mistCanvas.height = 128;
    const mctx = mistCanvas.getContext('2d')!;
    const mg = mctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    mg.addColorStop(0, 'rgba(180, 244, 255, 0.42)');
    mg.addColorStop(0.5, 'rgba(72, 196, 255, 0.16)');
    mg.addColorStop(1, 'rgba(0, 0, 0, 0)');
    mctx.fillStyle = mg;
    mctx.fillRect(0, 0, 128, 128);
    this.mistTex = new THREE.CanvasTexture(mistCanvas);

    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.mistTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.mistGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 22;
      this.root.add(mesh);
      this.mists.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        delay: 0,
        life: 1.4,
        age: 0,
        startScale: 1.2,
        endScale: 3.6,
      });
    }
  }

  public trigger(mode: OrdermBurstMode): void {
    this.mode = mode;
    this.active = true;
    this.elapsed = 0;
    this.duration = mode === 'superFinisher' ? 2.85 : mode === 'finisher' ? 2.45 : mode === 'henshin' ? 1.95 : 1.15;
    this.root.visible = true;

    const isBig = mode === 'finisher' || mode === 'superFinisher';
    const impactDelay = isBig ? 1.04 : 0.42;
    const shardCount = mode === 'superFinisher' ? 44 : mode === 'finisher' ? 34 : mode === 'henshin' ? 22 : 12;

    for (let i = 0; i < this.shards.length; i++) {
      const s = this.shards[i];
      if (i >= shardCount) {
        s.age = 999;
        s.mesh.visible = false;
        continue;
      }
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.85;
      const speed = (isBig ? 5.2 : 3.4) + Math.random() * 5.8;
      s.mesh.position.set((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.1, 0.4 + Math.random() * 1.2);
      s.vel.set(Math.cos(theta) * Math.cos(phi) * speed, Math.sin(phi) * speed + 1.1, Math.sin(theta) * Math.cos(phi) * speed + 1.8);
      s.rotVel.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      s.delay = impactDelay + Math.random() * 0.14;
      s.life = 0.85 + Math.random() * 0.65;
      s.age = 0;
      s.baseScale = 0.55 + Math.random() * 1.15;
      s.mesh.visible = false;
    }

    for (let i = 0; i < this.mists.length; i++) {
      const m = this.mists[i];
      const ang = (i / this.mists.length) * Math.PI * 2;
      const r = 1.2 + Math.random() * 2.4;
      m.mesh.position.set(Math.cos(ang) * r, -2.6 + Math.random() * 1.2, Math.sin(ang) * r * 0.6);
      m.vel.set(Math.cos(ang) * 0.8, 0.85 + Math.random() * 0.9, Math.sin(ang) * 0.5);
      m.delay = Math.random() * 0.35;
      m.life = 1.15 + Math.random() * 0.65;
      m.age = 0;
      m.startScale = 1.4 + Math.random() * 0.8;
      m.endScale = 3.6 + Math.random() * 1.8;
      m.mesh.visible = false;
    }
  }

  public update(dt: number, camera?: THREE.Camera): void {
    if (!this.active) return;
    this.elapsed += dt;
    const norm = this.elapsed / this.duration;
    if (norm >= 1) {
      this.active = false;
      this.root.visible = false;
      return;
    }

    const isBig = this.mode === 'finisher' || this.mode === 'superFinisher';
    const power = this.mode === 'superFinisher' ? 1.22 : this.mode === 'finisher' ? 1.0 : this.mode === 'henshin' ? 0.82 : 0.58;

    // 1. Glacial Voronoi Floor
    this.floorMat.uniforms.uTime.value = this.elapsed;
    this.floorMat.uniforms.uProgress.value = norm;
    this.floorMat.uniforms.uIntensity.value = power;

    // 2. Sculpted 3D Crystal Twin Wings (unfurl dramatically, shimmer, shatter-fade)
    const wingOpen = THREE.MathUtils.clamp(this.elapsed / 0.36, 0, 1);
    const wingEase = 1 - Math.pow(1 - wingOpen, 3);
    const wingFade = 1 - THREE.MathUtils.smoothstep(norm, 0.58, 0.96);
    this.wingMat.uniforms.uTime.value = this.elapsed;
    this.wingMat.uniforms.uAlpha.value = wingEase * wingFade * power;
    this.wingsGroup.visible = this.mode !== 'ability';
    this.wingsGroup.scale.setScalar(0.55 + wingEase * 0.52 * (this.mode === 'superFinisher' ? 1.12 : 1.0));
    for (const b of this.wingBlades) {
      b.mesh.rotation.z = b.restRotZ * (0.45 + 0.55 * wingEase) + Math.sin(this.elapsed * 3.2 + b.index) * 0.03 * b.side;
    }

    // 3. 3-Layer Polar Astrolabe Rings
    const astroEnv = Math.sin(Math.min(1, norm * 3.8) * (Math.PI / 2)) * (1 - Math.pow(norm, 2.2));
    for (let i = 0; i < this.astrolabeRings.length; i++) {
      const r = this.astrolabeRings[i];
      r.mat.uniforms.uTime.value = this.elapsed;
      r.mat.uniforms.uAlpha.value = astroEnv * power;
      const s = THREE.MathUtils.lerp(r.baseScale, r.targetScale, 1 - Math.pow(1 - norm, 2.4));
      r.mesh.scale.setScalar(s * (isBig ? 1.05 : 0.85));
      r.mesh.rotation.z += r.spinSpeed * dt;
    }

    // 4. Converging Judgment Lasers (finisher / superFinisher / henshin)
    this.laserGroup.visible = isBig || this.mode === 'henshin';
    const laserEnv =
      this.elapsed > 0.16 && this.elapsed < 1.38
        ? Math.sin(((this.elapsed - 0.16) / 1.22) * Math.PI)
        : 0;
    this.laserMat.uniforms.uTime.value = this.elapsed;
    this.laserMat.uniforms.uAlpha.value = laserEnv * 0.85 * power;
    for (const l of this.lasers) {
      l.mesh.visible = this.elapsed >= l.delay && laserEnv > 0.01;
    }

    // 5. Shards & Mist Pools
    let anyShardAlive = false;
    for (const s of this.shards) {
      if (s.age >= s.life) {
        s.mesh.visible = false;
        continue;
      }
      if (this.elapsed < s.delay) continue;
      s.age += dt;
      const sn = s.age / s.life;
      if (sn >= 1) {
        s.mesh.visible = false;
        continue;
      }
      anyShardAlive = true;
      s.mesh.visible = true;
      s.vel.y -= 4.2 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      s.mesh.scale.setScalar(s.baseScale * (1 - sn * 0.55));
    }
    this.shardMat.uniforms.uAlpha.value = anyShardAlive ? Math.max(0, 1 - THREE.MathUtils.smoothstep(norm, 0.72, 1.0)) : 0;

    for (const m of this.mists) {
      if (this.elapsed < m.delay || m.age >= m.life) {
        m.mesh.visible = false;
        continue;
      }
      m.age += dt;
      const mn = m.age / m.life;
      if (mn >= 1) {
        m.mesh.visible = false;
        continue;
      }
      m.mesh.visible = true;
      m.mesh.position.addScaledVector(m.vel, dt);
      const sc = THREE.MathUtils.lerp(m.startScale, m.endScale, mn);
      m.mesh.scale.setScalar(sc);
      if (camera) m.mesh.quaternion.copy(camera.quaternion);
      m.mat.opacity = Math.sin(mn * Math.PI) * 0.55 * power;
    }
  }

  public dispose(): void {
    this.floorMesh.geometry.dispose();
    this.floorMat.dispose();
    this.wingMat.dispose();
    for (const r of this.astrolabeRings) r.mat.dispose();
    this.laserMat.dispose();
    this.shardGeo.dispose();
    this.shardMat.dispose();
    this.mistGeo.dispose();
    this.mistTex.dispose();
    for (const m of this.mists) m.mat.dispose();
  }
}
