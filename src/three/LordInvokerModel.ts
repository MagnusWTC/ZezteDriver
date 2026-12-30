import * as THREE from 'three';
import { CAPSEMS } from '../data/capsems';
import type { AudioEnergy, CapsemItem, DriverPhase } from '../types/driver';
import { CapsemMesh } from './CapsemMesh';

export const LORD_INVOKER_SPECS = {
  tiltDeg: 21,
};

function applyLordStudioShader(
  mat: THREE.MeshPhysicalMaterial,
  options: { rimColorHex: number; rimStrength: number; cavityDarken: number; key: string }
): void {
  const rimCol = new THREE.Color(options.rimColorHex);
  mat.customProgramCacheKey = () => `lord_1to1_v3_${options.key}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLRimColor = { value: rimCol };
    shader.uniforms.uLRimStrength = { value: options.rimStrength };
    shader.uniforms.uLCavityDarken = { value: options.cavityDarken };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uLRimColor;
        uniform float uLRimStrength;
        uniform float uLCavityDarken;
        `
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        vec3 lViewDir = normalize(vViewPosition + vec3(1e-6));
        float lNdotV = clamp(dot(normalize(normal + vec3(1e-6)), lViewDir), 0.0001, 0.9999);
        float lContrast = mix(1.0 - uLCavityDarken, 1.04, sqrt(lNdotV));
        gl_FragColor.rgb *= lContrast;
        float lInv = 1.0 - lNdotV;
        float lFresnel = lInv * lInv * lInv;
        gl_FragColor.rgb += uLRimColor * lFresnel * uLRimStrength;
        #include <dithering_fragment>
        `
      );
  };
  mat.needsUpdate = true;
}

let lordStrapMapsCache: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let lordVialBumpCache: THREE.CanvasTexture | null = null;
let lordVialHaloCache: THREE.CanvasTexture | null = null;

/**
 * Generates high-contrast brushed pewter-silver strap albedo + deep circuit-trench bump map
 * matching Bandai DX Lord Invoker's angular armored silver belt straps.
 */
function getLordStrapMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (lordStrapMapsCache) return lordStrapMapsCache;
  const w = 512;
  const h = 256;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;

  // Metallic pewter-silver base with subtle top/bottom edge bevel shading
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#788294');
  grad.addColorStop(0.12, '#a8b2c4');
  grad.addColorStop(0.5, '#bcc6d6');
  grad.addColorStop(0.88, '#9fa9ba');
  grad.addColorStop(1, '#6a7486');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, w, h);

  // Raised border ribs
  bctx.fillStyle = '#e0e0e0';
  bctx.fillRect(0, 4, w, 14);
  bctx.fillRect(0, h - 18, w, 14);

  // Crisp stepped geometric circuit trenches (matches Bandai slide 1 & slide 2!)
  const tracks = [
    { y0: 0.22, dy: 0.08 },
    { y0: 0.42, dy: 0.05 },
    { y0: 0.58, dy: -0.05 },
    { y0: 0.78, dy: -0.08 },
  ];
  for (const tr of tracks) {
    const drawPath = (target: CanvasRenderingContext2D) => {
      const y = h * tr.y0;
      const y2 = h * (tr.y0 + tr.dy);
      target.beginPath();
      target.moveTo(0, y);
      target.lineTo(w * 0.22, y);
      target.lineTo(w * 0.3, y2);
      target.lineTo(w * 0.7, y2);
      target.lineTo(w * 0.78, y);
      target.lineTo(w, y);
      target.stroke();
    };
    ctx.strokeStyle = '#363e4e';
    ctx.lineWidth = 6;
    drawPath(ctx);
    ctx.strokeStyle = '#dbe4f2';
    ctx.lineWidth = 1.5;
    drawPath(ctx);

    bctx.strokeStyle = '#181818';
    bctx.lineWidth = 8;
    drawPath(bctx);
  }

  // Diagonal tech-plate seam cuts
  for (let x = 64; x < w; x += 128) {
    ctx.strokeStyle = '#485264';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x + 18, h * 0.5);
    ctx.lineTo(x, h - 18);
    ctx.stroke();

    bctx.strokeStyle = '#242424';
    bctx.lineWidth = 5;
    bctx.beginPath();
    bctx.moveTo(x, 18);
    bctx.lineTo(x + 18, h * 0.5);
    bctx.lineTo(x, h - 18);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;

  lordStrapMapsCache = { map, bumpMap };
  return lordStrapMapsCache;
}

/** Vertical optical glass flute bump texture for the 6 laboratory reactor tubes */
function getVialFluteBumpTexture(): THREE.CanvasTexture {
  if (lordVialBumpCache) return lordVialBumpCache;
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  for (let x = 0; x < w; x++) {
    const wave = 0.5 + 0.5 * Math.sin((x / w) * Math.PI * 2 * 14);
    const byte = Math.round(60 + wave * 185);
    ctx.fillStyle = `rgb(${byte},${byte},${byte})`;
    ctx.fillRect(x, 0, 1, h);
  }
  // Horizontal retention bands
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, h * 0.24, w, 5);
  ctx.fillRect(0, h * 0.72, w, 5);
  lordVialBumpCache = new THREE.CanvasTexture(canvas);
  lordVialBumpCache.wrapS = THREE.RepeatWrapping;
  lordVialBumpCache.wrapT = THREE.ClampToEdgeWrapping;
  return lordVialBumpCache;
}

function getLordVialHaloTexture(): THREE.CanvasTexture {
  if (lordVialHaloCache) return lordVialHaloCache;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 4, c, c, c);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.38, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.75, 'rgba(255,255,255,0.1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  lordVialHaloCache = new THREE.CanvasTexture(canvas);
  return lordVialHaloCache;
}

interface ReactorVialNode {
  filamentMat: THREE.MeshStandardMaterial;
  liquidMat: THREE.MeshPhysicalMaterial;
  haloMat: THREE.MeshBasicMaterial;
  side: -1 | 1;
  index: number; // 0 = inner, 1 = mid, 2 = outer
}

/**
 * 1:1 PBR 3D DX Lord Invoker (変身ベルト DXロードインヴォーカー)
 *
 * Sculpted directly from Bandai official product photography (01_6202, slides 1–8):
 * - Deep Bordeaux-crimson multi-layered alchemical/laboratory apparatus chassis
 * - Matte-black armored upper-right & lower-left guard jaws with 4 recessed vent gill slits
 *   and sharp beveled metallic gold edge blades
 * - Intricate 3D tubular crimson hydraulic conduit pipes with molded couplings & collar clamps
 *   snaking across top/bottom manifolds and connecting all 6 reactor vials
 * - Sculpted beveled champagne-gold crescent armor plates framing the central recessed crimson bay
 *   (with concentric turbine rings & 4 recessed bottom sensor contacts)
 * - 6 ribbed translucent glass laboratory reactor vials (3 left + 3 right) with bloom-safe dual-layer
 *   inner core filament + fluted colored liquid glass (yellow-green unlit -> saturated theme LEDs!)
 * - Left-side LatheGeometry sculpted smoked-purple translucent trumpet plunger + 5 spring ribs
 * - Thick 3D extruded brushed silver-grey chest straps with beveled angular circuit trenches
 */
export class LordInvokerModel {
  public readonly group = new THREE.Group();
  public readonly leverHitMesh: THREE.Mesh;
  public readonly releaseHitMesh: THREE.Mesh;
  public readonly capsemMesh: CapsemMesh;

  private readonly pumpGroup = new THREE.Group();
  private readonly pumpCapMat: THREE.MeshPhysicalMaterial;
  private readonly releaseGroup = new THREE.Group();
  private readonly capsemMountGroup = new THREE.Group();
  private readonly vials: ReactorVialNode[] = [];
  private readonly bayLedMat: THREE.MeshStandardMaterial;
  private readonly centerLight: THREE.PointLight;

  private activeCapsem: CapsemItem | null = null;
  private capsemInsertAnim = 0;
  private pumpPressAnim = 0;
  private releasePressAnim = 0;
  private elapsed = 0;

  private readonly themeColor = new THREE.Color('#a454ff');
  private readonly accentColor = new THREE.Color('#dfb0ff');
  private readonly idleFluidColor = new THREE.Color('#c2d626');
  private readonly amberColor = new THREE.Color('#ffbe24');
  private readonly tempColor = new THREE.Color();

  constructor() {
    const strapMaps = getLordStrapMaps();
    const fluteBump = getVialFluteBumpTexture();

    // Calibrated CSM/DX Bordeaux-crimson ABS + studio Fresnel/cavity shader
    const bordeauxMainMat = new THREE.MeshPhysicalMaterial({
      color: 0x761226,
      roughness: 0.26,
      metalness: 0.34,
      clearcoat: 0.82,
      clearcoatRoughness: 0.12,
    });
    applyLordStudioShader(bordeauxMainMat, {
      rimColorHex: 0xff8098,
      rimStrength: 0.24,
      cavityDarken: 0.34,
      key: 'bordeaux_main',
    });

    // Darker glossy crimson for hydraulic tubes, pipe clamps & vial cages
    const bordeauxPipeMat = new THREE.MeshPhysicalMaterial({
      color: 0x560b1b,
      roughness: 0.24,
      metalness: 0.46,
      clearcoat: 0.88,
      clearcoatRoughness: 0.1,
    });
    applyLordStudioShader(bordeauxPipeMat, {
      rimColorHex: 0xff6e88,
      rimStrength: 0.28,
      cavityDarken: 0.38,
      key: 'bordeaux_pipe',
    });

    // Satin-matte charcoal black guard jaws & rear chassis
    const darkArmorMat = new THREE.MeshPhysicalMaterial({
      color: 0x181b24,
      roughness: 0.38,
      metalness: 0.28,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
    });
    applyLordStudioShader(darkArmorMat, {
      rimColorHex: 0x90a8cc,
      rimStrength: 0.2,
      cavityDarken: 0.3,
      key: 'dark_armor',
    });

    const matteBayMat = new THREE.MeshPhysicalMaterial({
      color: 0x3a0714,
      roughness: 0.72,
      metalness: 0.14,
      clearcoat: 0,
    });

    // Vacuum-plated champagne metallic gold armor crescents & edge blades
    const goldArmorMat = new THREE.MeshPhysicalMaterial({
      color: 0xdca836,
      roughness: 0.2,
      metalness: 0.88,
      clearcoat: 0.82,
      clearcoatRoughness: 0.1,
    });
    applyLordStudioShader(goldArmorMat, {
      rimColorHex: 0xfff0b0,
      rimStrength: 0.26,
      cavityDarken: 0.3,
      key: 'gold_armor',
    });

    // Brushed metallic silver-grey straps with deep bumped circuit trenches
    const silverStrapMat = new THREE.MeshPhysicalMaterial({
      color: 0xb6c0cf,
      map: strapMaps.map,
      bumpMap: strapMaps.bumpMap,
      bumpScale: 0.036,
      roughness: 0.38,
      metalness: 0.42,
      clearcoat: 0.32,
    });

    // Clear fluted outer glass shell over each reactor vial
    const glassShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0f6ff,
      bumpMap: fluteBump,
      bumpScale: 0.024,
      roughness: 0.1,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });

    // =========================================================================
    // 1. MULTI-TIERED STEPPED BORDEAUX MAIN CARAPACE (NOT A SIMPLE OVAL!)
    // =========================================================================
    const mainBodyShape = new THREE.Shape();
    mainBodyShape.moveTo(-0.35, 1.62);
    mainBodyShape.lineTo(1.25, 1.56);
    mainBodyShape.bezierCurveTo(2.25, 1.48, 3.15, 1.12, 3.84, 0.68);
    mainBodyShape.lineTo(4.06, 0.24);
    mainBodyShape.lineTo(3.84, -0.34);
    mainBodyShape.bezierCurveTo(3.25, -0.82, 2.38, -1.24, 1.38, -1.52);
    mainBodyShape.lineTo(0.35, -1.62);
    mainBodyShape.lineTo(-1.25, -1.56);
    mainBodyShape.bezierCurveTo(-2.25, -1.48, -3.15, -1.12, -3.84, -0.68);
    mainBodyShape.lineTo(-4.06, -0.24);
    mainBodyShape.lineTo(-3.84, 0.34);
    mainBodyShape.bezierCurveTo(-3.25, 0.82, -2.38, 1.24, -1.38, 1.52);
    mainBodyShape.closePath();

    const mainBodyGeo = new THREE.ExtrudeGeometry(mainBodyShape, {
      depth: 0.66,
      bevelEnabled: true,
      bevelThickness: 0.15,
      bevelSize: 0.12,
      bevelSegments: 4,
      curveSegments: 28,
    });
    mainBodyGeo.center();
    const mainBodyMesh = new THREE.Mesh(mainBodyGeo, bordeauxMainMat);
    mainBodyMesh.position.z = -0.22;
    mainBodyMesh.castShadow = true;
    mainBodyMesh.receiveShadow = true;
    this.group.add(mainBodyMesh);

    // Sculpted dark armored rear chassis
    const rearGeo = new THREE.ExtrudeGeometry(mainBodyShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.1,
      bevelSegments: 3,
    });
    rearGeo.center();
    const rearMesh = new THREE.Mesh(rearGeo, darkArmorMat);
    rearMesh.scale.set(0.95, 0.92, 1);
    rearMesh.position.z = -0.68;
    this.group.add(rearMesh);

    // Recessed dark inner reactor-bed cradle plates behind the 6 vials
    for (const side of [-1, 1]) {
      const cradleShape = new THREE.Shape();
      cradleShape.moveTo(side * 1.32, side * 0.72);
      cradleShape.lineTo(side * 3.44, side * 0.48);
      cradleShape.lineTo(side * 3.32, -side * 0.76);
      cradleShape.lineTo(side * 1.32, -side * 0.92);
      cradleShape.closePath();
      const cradleGeo = new THREE.ExtrudeGeometry(cradleShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.03,
        bevelSegments: 2,
      });
      const cradleMesh = new THREE.Mesh(cradleGeo, bordeauxPipeMat);
      cradleMesh.position.z = 0.12;
      this.group.add(cradleMesh);
    }

    // =========================================================================
    // 2. ASYMMETRIC MATTE-BLACK GUARD JAWS + 4 GILL VENTS + GOLD EDGE BLADES
    //    (Matches Bandai slide 1 & slide 2 upper-right & lower-left armor details!)
    // =========================================================================
    for (const dir of [-1, 1]) {
      // Sculpted black armored flange jaw along upper-right (+1) & lower-left (-1)
      const jawShape = new THREE.Shape();
      jawShape.moveTo(dir * 1.12, dir * 1.44);
      jawShape.lineTo(dir * 2.95, dir * 1.12);
      jawShape.lineTo(dir * 3.35, dir * 0.82);
      jawShape.lineTo(dir * 1.32, dir * 1.12);
      jawShape.closePath();
      const jawGeo = new THREE.ExtrudeGeometry(jawShape, {
        depth: 0.34,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.04,
        bevelSegments: 3,
      });
      jawGeo.translate(0, 0, -0.17);
      const jawMesh = new THREE.Mesh(jawGeo, darkArmorMat);
      jawMesh.position.z = 0.18;
      this.group.add(jawMesh);

      // Sharp beveled gold triangular blade trim hugging the outer jaw edge
      const goldBladeShape = new THREE.Shape();
      goldBladeShape.moveTo(dir * 1.72, dir * 1.18);
      goldBladeShape.lineTo(dir * 3.46, dir * 0.84);
      goldBladeShape.lineTo(dir * 3.16, dir * 0.72);
      goldBladeShape.lineTo(dir * 1.88, dir * 1.02);
      goldBladeShape.closePath();
      const goldBladeGeo = new THREE.ExtrudeGeometry(goldBladeShape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      const goldBladeMesh = new THREE.Mesh(goldBladeGeo, goldArmorMat);
      goldBladeMesh.position.z = 0.36;
      this.group.add(goldBladeMesh);

      // 4 crisp vertical molded vent/gill slits along the inner cheek rim
      for (let g = 0; g < 4; g++) {
        const gill = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.2, 0.08), darkArmorMat);
        gill.position.set(dir * (1.35 + g * 0.15), -dir * 1.08, 0.33);
        gill.rotation.z = 0.16;
        this.group.add(gill);
      }
    }

    // =========================================================================
    // 3. CENTRAL BAY + SCULPTED GOLD CRESCENT ARMOR PLATES + 4 PIN SENSORS
    // =========================================================================
    const bayOuterCollar = new THREE.Mesh(
      new THREE.TorusGeometry(1.26, 0.16, 20, 64),
      bordeauxPipeMat
    );
    bayOuterCollar.position.z = 0.34;
    this.group.add(bayOuterCollar);

    // Sculpted beveled flat-face gold crescent armor arcs (180° C2 symmetric, sharp pointed tips!)
    const buildGoldCrescent = (rotZ: number) => {
      const arcShape = new THREE.Shape();
      const rIn = 1.18;
      const rOut = 1.44;
      const a0 = -0.95;
      const a1 = 0.95;
      const segs = 28;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const a = a0 + (a1 - a0) * t;
        const taper = Math.sin(t * Math.PI);
        const r = rIn + (rOut - rIn) * (0.22 + 0.78 * Math.pow(taper, 0.6));
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) arcShape.moveTo(x, y);
        else arcShape.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const t = i / segs;
        const a = a0 + (a1 - a0) * t;
        arcShape.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      arcShape.closePath();

      const arcGeo = new THREE.ExtrudeGeometry(arcShape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.036,
        bevelSize: 0.026,
        bevelSegments: 3,
      });
      const mesh = new THREE.Mesh(arcGeo, goldArmorMat);
      mesh.position.z = 0.42;
      mesh.rotation.z = rotZ;
      this.group.add(mesh);
    };
    buildGoldCrescent(Math.PI * 0.56);
    buildGoldCrescent(Math.PI * 1.56);

    // Deep recessed crimson Capsem chamber + concentric turbine rings + 4 pin sensors
    const bayWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.02, 0.72, 48, 1, true),
      matteBayMat
    );
    bayWall.rotation.x = Math.PI / 2;
    bayWall.position.z = 0.08;
    this.group.add(bayWall);

    const bayBack = new THREE.Mesh(new THREE.CircleGeometry(1.03, 48), matteBayMat);
    bayBack.position.z = -0.26;
    this.group.add(bayBack);

    // Stepped internal chamber rings (visible in Bandai unlit slide 2!)
    for (const rr of [0.42, 0.72]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.025, 10, 40), bordeauxPipeMat);
      ring.position.z = -0.22;
      this.group.add(ring);
    }

    // 4 distinct rectangular sensor/pin cutouts at bottom of bay (matches Bandai unlit slide 2!)
    for (let p = 0; p < 4; p++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.14), darkArmorMat);
      pin.position.set(-0.285 + p * 0.19, -0.78, -0.02);
      this.group.add(pin);
    }

    this.bayLedMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color('#a454ff'),
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });
    const bayLed = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 16), this.bayLedMat);
    bayLed.position.set(0, 0, -0.18);
    this.group.add(bayLed);

    // Embedded 1:1 spherical CapsemMesh
    this.capsemMesh = new CapsemMesh(CAPSEMS.find((c) => c.id === 'extra') ?? CAPSEMS[0]);
    this.capsemMesh.group.visible = false;
    this.capsemMountGroup.position.set(0, 0, 0.34);
    this.capsemMountGroup.add(this.capsemMesh.group);
    this.group.add(this.capsemMountGroup);

    // =========================================================================
    // 4. SIX RIBBED GLASS EXPERIMENTAL REACTOR VIALS (3 LEFT + 3 RIGHT)
    //    Bloom-safe dual-layer: inner luminous core + fluted colored liquid glass
    // =========================================================================
    const vialLayout: { side: -1 | 1; idx: number; x: number; y: number; h: number }[] = [
      // Left 3 vials (inner -> outer, stepped along the crimson manifold)
      { side: -1, idx: 0, x: -1.72, y: -0.04, h: 1.06 },
      { side: -1, idx: 1, x: -2.36, y: -0.16, h: 0.96 },
      { side: -1, idx: 2, x: -2.98, y: -0.28, h: 0.84 },
      // Right 3 vials (180° C2 symmetric upward stagger)
      { side: 1, idx: 0, x: 1.72, y: 0.04, h: 1.06 },
      { side: 1, idx: 1, x: 2.36, y: 0.16, h: 0.96 },
      { side: 1, idx: 2, x: 2.98, y: 0.28, h: 0.84 },
    ];

    const haloTex = getLordVialHaloTexture();
    for (const v of vialLayout) {
      const vialGroup = new THREE.Group();
      vialGroup.position.set(v.x, v.y, 0.38);
      vialGroup.rotation.z = 0.22;

      // Inner luminous filament rod (focused bright core, never washes out whole tube!)
      const filamentMat = new THREE.MeshStandardMaterial({
        color: 0xeeff88,
        emissive: new THREE.Color('#c2d626'),
        emissiveIntensity: 0.45,
        roughness: 0.2,
      });
      const filament = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.105, v.h * 0.46, 8, 16),
        filamentMat
      );
      vialGroup.add(filament);

      // Mid translucent tinted liquid column (saturated color, capped below bloom blowout!)
      const liquidMat = new THREE.MeshPhysicalMaterial({
        color: 0xc2d626,
        emissive: new THREE.Color('#9ab218'),
        emissiveIntensity: 0.25,
        roughness: 0.18,
        metalness: 0.04,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.72,
      });
      const liquid = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.205, v.h * 0.56, 10, 20),
        liquidMat
      );
      vialGroup.add(liquid);

      // Outer clear fluted optical glass cylinder (vertical molded glass ribs!)
      const glass = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.245, v.h * 0.6, 12, 24),
        glassShellMat
      );
      vialGroup.add(glass);

      // Molded crimson hydraulic socket end-caps + twin center retaining collar rings
      const capGeo = new THREE.CylinderGeometry(0.27, 0.28, 0.15, 22);
      const topCap = new THREE.Mesh(capGeo, bordeauxPipeMat);
      topCap.position.y = v.h * 0.46;
      const botCap = new THREE.Mesh(capGeo, bordeauxPipeMat);
      botCap.position.y = -v.h * 0.46;
      vialGroup.add(topCap, botCap);

      // Sculpted dark crimson clamping collars framing the middle of each glass tube
      for (const bandY of [-v.h * 0.34, v.h * 0.34]) {
        const clamp = new THREE.Mesh(
          new THREE.TorusGeometry(0.255, 0.032, 8, 22),
          darkArmorMat
        );
        clamp.rotation.x = Math.PI / 2;
        clamp.position.y = bandY;
        vialGroup.add(clamp);
      }

      // Subtle localized soft glow aura (never white washout)
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xa454ff,
        map: haloTex,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.86, v.h * 1.32), haloMat);
      halo.position.z = 0.27;
      vialGroup.add(halo);

      this.group.add(vialGroup);
      this.vials.push({ filamentMat, liquidMat, haloMat, side: v.side, index: v.idx });
    }

    // =========================================================================
    // 5. INTRICATE 3D TUBULAR HYDRAULIC CONDUIT PIPING & COUPLING FLANGES
    //    (The signature "experimental laboratory engine" look in Bandai slide 1 & 2!)
    // =========================================================================
    const addConduitTube = (pts: [number, number, number][], radius = 0.085) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const tubeGeo = new THREE.TubeGeometry(curve, 24, radius, 12, false);
      const tubeMesh = new THREE.Mesh(tubeGeo, bordeauxPipeMat);
      tubeMesh.castShadow = true;
      this.group.add(tubeMesh);

      // Add molded coupling collars along the conduit
      for (const t of [0.22, 0.5, 0.78]) {
        const pos = curve.getPointAt(t);
        const tan = curve.getTangentAt(t);
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(radius * 1.34, radius * 1.34, 0.11, 14),
          bordeauxMainMat
        );
        collar.position.copy(pos);
        collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan.normalize());
        this.group.add(collar);
      }
    };

    // Upper-left manifold pipe snaking from pump collar over the 3 left vials into central crown
    addConduitTube([
      [-3.38, 0.62, 0.32],
      [-2.75, 0.78, 0.52],
      [-2.05, 0.96, 0.54],
      [-1.12, 1.32, 0.44],
      [-0.25, 1.48, 0.36],
    ], 0.09);

    // Lower-left return conduit looping beneath the 3 left vials
    addConduitTube([
      [-3.42, -0.58, 0.32],
      [-2.62, -0.82, 0.48],
      [-1.68, -0.94, 0.46],
      [-0.95, -1.26, 0.36],
    ], 0.08);

    // 180° symmetric lower-right manifold pipe snaking beneath the 3 right vials
    addConduitTube([
      [3.38, -0.62, 0.32],
      [2.75, -0.78, 0.52],
      [2.05, -0.96, 0.54],
      [1.12, -1.32, 0.44],
      [0.25, -1.48, 0.36],
    ], 0.09);

    // Upper-right secondary conduit above the 3 right vials
    addConduitTube([
      [3.42, 0.58, 0.32],
      [2.62, 0.82, 0.48],
      [1.68, 0.94, 0.46],
      [0.95, 1.26, 0.36],
    ], 0.08);

    // =========================================================================
    // 6. LEFT-SIDE TRANSLUCENT SMOKED-PURPLE TRUMPET PUMP / PLUNGER (ポンプ機構)
    // =========================================================================
    this.pumpCapMat = new THREE.MeshPhysicalMaterial({
      color: 0x5c3698,
      roughness: 0.16,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.82,
      emissive: new THREE.Color('#421d7c'),
      emissiveIntensity: 0.16,
    });

    // Sculpted crimson cylindrical pump barrel protruding horizontally on upper-left flank
    const pumpHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, 0.68, 22),
      bordeauxMainMat
    );
    pumpHousing.rotation.z = Math.PI / 2;
    pumpHousing.position.set(-3.42, 0.56, 0.12);
    this.group.add(pumpHousing);

    const pumpRetainer = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.06, 12, 24),
      bordeauxPipeMat
    );
    pumpRetainer.rotation.y = Math.PI / 2;
    pumpRetainer.position.set(-3.72, 0.56, 0.12);
    this.group.add(pumpRetainer);

    // Movable LatheGeometry sculpted trumpet plunger assembly (slides cleanly inward on press!)
    this.pumpGroup.position.set(-3.76, 0.56, 0.12);
    const lathePts = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.18, 0.02),
      new THREE.Vector2(0.17, 0.56),
      new THREE.Vector2(0.24, 0.68),
      new THREE.Vector2(0.46, 0.84),
      new THREE.Vector2(0.49, 0.92),
      new THREE.Vector2(0.42, 0.96),
      new THREE.Vector2(0.08, 0.92),
      new THREE.Vector2(0.01, 0.9),
    ];
    const plungerGeo = new THREE.LatheGeometry(lathePts, 28);
    plungerGeo.rotateZ(Math.PI / 2); // Point outward along -X
    const plungerMesh = new THREE.Mesh(plungerGeo, this.pumpCapMat);
    this.pumpGroup.add(plungerMesh);

    // 5 crisp translucent spring/bellows ribs along the pump shaft
    for (let r = 0; r < 5; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.032, 10, 22),
        this.pumpCapMat
      );
      rib.rotation.y = Math.PI / 2;
      rib.position.x = -0.1 - r * 0.115;
      this.pumpGroup.add(rib);
    }

    this.group.add(this.pumpGroup);

    // Generous invisible raycast hit-box over the pump plunger
    this.leverHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 1.2, 1.05),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.leverHitMesh.position.set(-4.2, 0.56, 0.2);
    this.leverHitMesh.userData = { interactive: 'lever' };
    this.group.add(this.leverHitMesh);

    // =========================================================================
    // 7. UPPER-RIGHT CAPSEM RELEASE BUTTON
    // =========================================================================
    this.releaseGroup.position.set(1.08, 1.44, 0.08);
    this.releaseGroup.rotation.z = -0.32;
    const relTab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.34), darkArmorMat);
    this.releaseGroup.add(relTab);
    this.group.add(this.releaseGroup);

    this.releaseHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.58, 0.78),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.releaseHitMesh.position.set(1.08, 1.44, 0.14);
    this.releaseHitMesh.userData = { interactive: 'release' };
    this.group.add(this.releaseHitMesh);

    // =========================================================================
    // 8. THICK 3D SCULPTED SILVER-GREY ARMORED CHEST STRAPS (LEFT & RIGHT)
    // =========================================================================
    const buildThickArmoredStrap = (side: -1 | 1) => {
      const steps = 16;
      const halfH = 0.64;
      const thick = 0.14;

      const buildFace = (zShift: number, flip: boolean) => {
        const positions: number[] = [];
        const uvs: number[] = [];
        const indices: number[] = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const x = side * (3.52 + t * 2.38);
          const y = side * (-0.06 + t * 0.22);
          const z = -0.22 - Math.pow(t, 1.75) * 1.45 + zShift;
          positions.push(x, y + halfH, z);
          positions.push(x, y - halfH, z);
          uvs.push(t * 2.2, 1, t * 2.2, 0);
          if (i < steps) {
            const a = i * 2;
            const b = a + 1;
            const c = a + 2;
            const d = a + 3;
            const rev = side === -1 ? !flip : flip;
            if (!rev) indices.push(a, b, c, b, d, c);
            else indices.push(a, c, b, b, c, d);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      };

      const frontStrap = new THREE.Mesh(buildFace(thick * 0.5, false), silverStrapMat);
      frontStrap.castShadow = true;
      frontStrap.receiveShadow = true;
      const backStrap = new THREE.Mesh(buildFace(-thick * 0.5, true), darkArmorMat);
      this.group.add(frontStrap, backStrap);

      // Top & bottom beveled dark rubber strap edge trim tubes
      for (const yEdge of [-halfH, halfH]) {
        const edgePts: THREE.Vector3[] = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          edgePts.push(
            new THREE.Vector3(
              side * (3.52 + t * 2.38),
              side * (-0.06 + t * 0.22) + yEdge,
              -0.22 - Math.pow(t, 1.75) * 1.45
            )
          );
        }
        const edgeTube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edgePts), 16, 0.068, 8, false),
          darkArmorMat
        );
        this.group.add(edgeTube);
      }
    };
    buildThickArmoredStrap(-1);
    buildThickArmoredStrap(1);

    // =========================================================================
    // 9. DYNAMIC CENTER POINT LIGHT
    // =========================================================================
    this.centerLight = new THREE.PointLight(0xa454ff, 1.2, 8.5, 1.8);
    this.centerLight.position.set(0, 0, 2.2);
    this.group.add(this.centerLight);

    this.group.visible = false;
  }

  public applyCapsem(capsem: CapsemItem | null, phase: DriverPhase, instant = false): void {
    const prevId = this.activeCapsem?.id ?? null;
    this.activeCapsem = capsem;
    if (capsem) {
      this.capsemMesh.applyCapsem(capsem);
      this.capsemMesh.group.visible = true;
      this.themeColor.set(capsem.ledColor);
      this.accentColor.set(capsem.accentColor);
      if (prevId !== capsem.id) {
        if (instant || phase !== 'inserted') {
          this.capsemInsertAnim = 1.0;
        } else {
          this.capsemInsertAnim = 0.0;
          this.capsemMesh.addSpinImpulse(-7.2);
        }
      }
    } else {
      this.capsemMesh.group.visible = false;
      this.capsemInsertAnim = 0;
    }
  }

  public triggerPumpPress(): void {
    this.pumpPressAnim = 1.0;
  }

  public triggerReleaseAnim(): void {
    this.releasePressAnim = 1.0;
  }

  public addSpinImpulse(vel: number): void {
    this.capsemMesh.addSpinImpulse(vel);
  }

  public applyManualDragDelta(deltaRad: number): void {
    this.capsemMesh.applyManualDragDelta(deltaRad);
  }

  public update(dt: number, phase: DriverPhase, audio: AudioEnergy, burst: number): void {
    this.elapsed += dt;

    // 1. Axial pump plunger press-and-return spring animation
    this.pumpPressAnim = Math.max(0, this.pumpPressAnim - dt * 4.2);
    const pumpStroke = Math.sin(this.pumpPressAnim * Math.PI);
    this.pumpGroup.position.x = -3.76 + pumpStroke * 0.42;

    // 2. Release button micro-recoil
    this.releasePressAnim = Math.max(0, this.releasePressAnim - dt * 5.0);
    this.releaseGroup.position.y = 1.44 - Math.sin(this.releasePressAnim * Math.PI) * 0.1;

    // 3. Capsem insertion arc
    if (this.activeCapsem) {
      this.capsemInsertAnim = Math.min(1.0, this.capsemInsertAnim + dt * 1.55);
      const t = this.capsemInsertAnim;
      const ease = 1 - Math.pow(1 - t, 3);
      this.capsemMountGroup.position.set(0, (1 - ease) * 1.45, 0.34 + (1 - ease) * 2.1);
      this.capsemMountGroup.scale.setScalar(0.84 + 0.16 * ease);
    }
    this.capsemMesh.update(dt);

    // 4. Bloom-Safe 6-Vial Dual-Layer Laboratory Reactor Illumination
    //    Keeps rich saturated purple/yellow/crimson translucent glass with zero white blowout!
    const audioBoost = audio.overall * 0.45 + audio.bass * 0.35;
    const pulseFast = 0.5 + 0.5 * Math.sin(this.elapsed * 13);
    const pulseSlow = 0.5 + 0.5 * Math.sin(this.elapsed * 3.4);

    let vialIntensity = 0.2;
    let useTheme = false;
    let sweepMode = false;

    if (phase === 'inserted') {
      vialIntensity = 0.44 + pulseSlow * 0.2;
      useTheme = true;
    } else if (phase === 'henshin_ready') {
      vialIntensity = 0.58 + pulseFast * 0.28;
      useTheme = true;
      sweepMode = true;
    } else if (phase === 'transformed') {
      vialIntensity = 0.68 + burst * 0.28 + audioBoost * 0.22;
      useTheme = true;
    } else if (phase === 'finisher_ready' || phase === 'super_finisher_ready') {
      vialIntensity = 0.74 + pulseFast * 0.3 + audioBoost * 0.25;
      useTheme = true;
      sweepMode = true;
    }

    for (const v of this.vials) {
      const wave = sweepMode
        ? 0.5 + 0.5 * Math.sin(this.elapsed * 10 - v.index * 1.15)
        : 0.86 + 0.14 * Math.sin(this.elapsed * 4.5 - v.index * 0.8);

      // Authentic Bandai slide 1 bi-tone look: outer vial (index 2) keeps crisp yellow-green alchemical fluid!
      if (!useTheme) {
        this.tempColor.copy(this.idleFluidColor);
      } else if (phase === 'super_finisher_ready') {
        const alt = Math.sin(this.elapsed * 16 + v.index) > 0 ? 1 : 0;
        this.tempColor.copy(this.themeColor).lerp(this.amberColor, alt * 0.55);
      } else if (v.index === 2 && phase !== 'finisher_ready') {
        this.tempColor.copy(this.idleFluidColor).lerp(this.themeColor, 0.16);
      } else {
        this.tempColor.copy(this.themeColor).lerp(this.accentColor, 0.08 * wave);
      }

      v.liquidMat.color.copy(this.tempColor);
      v.liquidMat.emissive.copy(this.tempColor);
      v.liquidMat.emissiveIntensity = Math.min(0.56, vialIntensity * wave * 0.62);

      v.filamentMat.color.copy(this.tempColor);
      v.filamentMat.emissive.copy(this.tempColor);
      v.filamentMat.emissiveIntensity = Math.min(0.76, vialIntensity * wave * 0.78);

      v.haloMat.color.copy(this.tempColor);
      v.haloMat.opacity = THREE.MathUtils.clamp((useTheme ? 0.16 : 0.04) + vialIntensity * wave * 0.22, 0.04, 0.44);
    }

    // Pump translucent cap glow
    this.pumpCapMat.emissive.copy(useTheme ? this.themeColor : this.idleFluidColor);
    this.pumpCapMat.emissiveIntensity = Math.min(0.65, 0.14 + vialIntensity * 0.35 + pumpStroke * 0.42);

    // Central bay & Capsem backlight
    this.bayLedMat.emissive.copy(useTheme ? this.themeColor : this.idleFluidColor);
    this.bayLedMat.emissiveIntensity = Math.min(0.95, 0.2 + vialIntensity * 0.58);
    this.centerLight.color.copy(useTheme ? this.themeColor : this.idleFluidColor);
    this.centerLight.intensity = Math.min(2.2, 0.55 + vialIntensity * 1.15 + burst * 0.65);

    if (this.activeCapsem) {
      const capGlow =
        phase === 'transformed' || phase === 'super_finisher_ready'
          ? 0.88 + burst * 0.3
          : phase === 'henshin_ready' || phase === 'finisher_ready'
            ? 0.74 + pulseFast * 0.2
            : 0.48;
      this.capsemMesh.setGlowIntensity(capGlow);
    }
  }
}
