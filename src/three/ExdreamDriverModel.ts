import * as THREE from 'three';
import type { AudioEnergy, CapsemItem, DriverPhase } from '../types/driver';
import { AgentCapsemMesh } from './AgentCapsemMesh';
import { CapsemMesh } from './CapsemMesh';
import { ExdreamCapsemMesh } from './ExdreamCapsemMesh';

interface ExdreamMountedCapsem {
  readonly group: THREE.Group;
  addSpinImpulse(vel: number): void;
  applyManualDragDelta(deltaRad: number): void;
  setGlow(intensity: number, color?: THREE.Color): void;
  update(dt: number, idleSpinSpeed?: number): void;
}

class SphereCapsemMountAdapter implements ExdreamMountedCapsem {
  public readonly group = new THREE.Group();
  private readonly mesh: CapsemMesh;

  constructor(capsem: CapsemItem) {
    this.mesh = new CapsemMesh(capsem);
    // Fit the 1:1 spherical Capsem cleanly into the Ex-Dream central socket
    // while keeping its equatorial zoetrope band front-facing and directly swipeable.
    this.mesh.group.scale.setScalar(1.04);
    this.mesh.group.position.set(0, 0, 0.14);
    this.group.add(this.mesh.group);
    this.group.visible = false;
  }

  public applyCapsem(capsem: CapsemItem): void {
    this.mesh.applyCapsem(capsem);
  }

  public addSpinImpulse(vel: number): void {
    this.mesh.addSpinImpulse(vel);
  }

  public applyManualDragDelta(deltaRad: number): void {
    this.mesh.applyManualDragDelta(deltaRad);
  }

  public setGlow(intensity: number, color?: THREE.Color): void {
    this.mesh.setGlowIntensity(intensity, color);
  }

  public update(dt: number): void {
    this.mesh.update(dt);
  }
}

/**
 * 1:1 假面骑士 ZZZ 超梦驱动器（Zeztz Exdream Driver）腰带配件 3D 模型模块
 *
 * 完整适配自用户 Gemini 建模的 1:1 实测基准模型（以中央薄荷翠绿装填环外半径 R = 1.0 为归一化单位）：
 * - 整体外廓比例：7.70 × 3.72 × 1.15（与主驱动器 1:1 尺度对齐）
 * - 默认斜背倾角：29.33°（由 DriverModel 统一控制斜背/水平切换）
 * - 真实机构与交互：
 *   - 超梦腰带无扳机！左右两侧一体式 3D 折面金色饰条（GoldBlades）可直接点击拨动/展开
 *   - 装填「超梦胶囊（ExdreamCapsemMesh）」时，两侧金色饰条自动向外展开，露出内部洋红紫罗兰翼腔 LED，同时中央胶囊亮灯
 *   - 中央 28 叶内普诺斯涡轮 / 已装填超梦胶囊支持手动拖动与惯性高速旋转
 */
export const EXDREAM_SPECS = {
  tiltDeg: 29.33,
  recommendedFov: 28,
  recommendedCameraPos: [0, 0, 12.6] as const,
  recommendedTarget: [0, 0, -0.35] as const,
};

/**
 * Injects a unified CSM studio automotive clearcoat + Fresnel silhouette rim shader
 * onto MeshPhysicalMaterial so the Ex-Dream Driver's crimson lacquer & champagne gold
 * share the exact deep studio contrast, glossy bevel definition, and cool rim lighting
 * of the standard DX Zeztz Driver (DriverModel.ts).
 */
function applyCsmStudioShader(
  mat: THREE.MeshPhysicalMaterial,
  options: {
    rimColorHex: number;
    rimStrength: number;
    cavityDarken: number;
    key: string;
  }
): THREE.Color {
  const rimCol = new THREE.Color(options.rimColorHex);
  mat.customProgramCacheKey = () => `zeztz_csm_studio_${options.key}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCsmRimColor = { value: rimCol };
    shader.uniforms.uCsmRimStrength = { value: options.rimStrength };
    shader.uniforms.uCsmCavityDarken = { value: options.cavityDarken };

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uCsmRimColor;
        uniform float uCsmRimStrength;
        uniform float uCsmCavityDarken;
        `
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        vec3 csmViewDir = normalize(vViewPosition + vec3(1e-6));
        float csmNdotV = clamp(dot(normalize(normal + vec3(1e-6)), csmViewDir), 0.0001, 0.9999);
        // Deep candy-coat / die-cast shadow contrast at oblique angles
        float csmContrast = mix(1.0 - uCsmCavityDarken, 1.04, pow(csmNdotV, 0.55));
        gl_FragColor.rgb *= csmContrast;
        // Crisp studio cyclorama grazing Fresnel rim highlight (matches DriverModel piano-black!)
        float csmFresnel = pow(max(1.0 - csmNdotV, 0.0001), 3.2);
        gl_FragColor.rgb += uCsmRimColor * csmFresnel * uCsmRimStrength;
        #include <dithering_fragment>
        `
      );
  };
  mat.needsUpdate = true;
  return rimCol;
}

function createStrapTextures(): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const w = 1024;
  const h = 256;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const c = colCanvas.getContext('2d')!;

  const grad = c.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#c6ced8');
  grad.addColorStop(0.14, '#eef2f7');
  grad.addColorStop(0.48, '#d7dee7');
  grad.addColorStop(0.86, '#eaedf3');
  grad.addColorStop(1.0, '#b8c1ce');
  c.fillStyle = grad;
  c.fillRect(0, 0, w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const b = bumpCanvas.getContext('2d')!;
  b.fillStyle = '#808080';
  b.fillRect(0, 0, w, h);

  const drawVeins = (ctx: CanvasRenderingContext2D, stroke: string, lw: number) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const step = 128;
    for (let x = -step; x < w + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x + step, 26);
      ctx.moveTo(x, h - 26);
      ctx.lineTo(x + step, h - 26);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + 8, h * 0.5);
      ctx.lineTo(x + 54, h * 0.5);
      ctx.lineTo(x + 88, 44);
      ctx.lineTo(x + 124, 44);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + 54, h * 0.5);
      ctx.lineTo(x + 88, h - 44);
      ctx.lineTo(x + 124, h - 44);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(x + 22, 82);
      ctx.lineTo(x + 62, 82);
      ctx.lineTo(x + 86, 112);
      ctx.moveTo(x + 22, h - 82);
      ctx.lineTo(x + 62, h - 82);
      ctx.lineTo(x + 86, h - 112);
      ctx.stroke();
    }
  };

  drawVeins(c, 'rgba(138, 150, 168, 0.55)', 4.5);
  drawVeins(b, '#e2e2e2', 7);
  drawVeins(b, '#383838', 3);

  const colorTex = new THREE.CanvasTexture(colCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.ClampToEdgeWrapping;
  colorTex.repeat.set(3.2, 1);

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.ClampToEdgeWrapping;
  bumpTex.repeat.set(3.2, 1);

  return { colorTex, bumpTex };
}

/**
 * Generates brushed champagne-gold metallic albedo + bump textures for the sculpted gold blades
 * (matches the official Bandai satin-gold finish with subtle machined panel sheen & grain).
 */
function createGoldBladeTextures(): { colorTex: THREE.CanvasTexture; bumpTex: THREE.CanvasTexture } {
  const w = 512;
  const h = 256;

  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const c = colCanvas.getContext('2d')!;

  // Clean satin brushed-gold texture (sleek CSM electroplated finish without noisy dark bars)
  const grad = c.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0.0, '#e6c25c');
  grad.addColorStop(0.35, '#d4a63a');
  grad.addColorStop(0.68, '#e2bb52');
  grad.addColorStop(1.0, '#c09026');
  c.fillStyle = grad;
  c.fillRect(0, 0, w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const b = bumpCanvas.getContext('2d')!;
  b.fillStyle = '#808080';
  b.fillRect(0, 0, w, h);

  // Ultra-fine directional brushed-metal micro-grain
  for (let y = 0; y < h; y += 2) {
    const shade = ((y * 37) % 15) - 7;
    c.fillStyle = shade > 0 ? `rgba(255,248,215,${shade * 0.004})` : `rgba(70,46,8,${-shade * 0.005})`;
    c.fillRect(0, y, w, 1.5);
    const bv = 128 + shade * 1.4;
    b.fillStyle = `rgb(${bv},${bv},${bv})`;
    b.fillRect(0, y, w, 1.5);
  }

  const colorTex = new THREE.CanvasTexture(colCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.RepeatWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;

  return { colorTex, bumpTex };
}

/**
 * Generates metallic faceted reflector textures for the recessed LED chambers sitting
 * UNDERNEATH the protruding 3D diamond-faceted transparent crystal lamp covers.
 */
function createWingReflectorTextures(): {
  emissiveRightTex: THREE.CanvasTexture;
  emissiveLeftTex: THREE.CanvasTexture;
} {
  const w = 256;
  const h = 128;

  const rightCanvas = document.createElement('canvas');
  rightCanvas.width = w;
  rightCanvas.height = h;
  const rCtx = rightCanvas.getContext('2d')!;
  const rGrad = rCtx.createLinearGradient(0, 0, w, h);
  rGrad.addColorStop(0.0, '#00c4e8');
  rGrad.addColorStop(0.45, '#3464f4');
  rGrad.addColorStop(0.8, '#9e24e8');
  rGrad.addColorStop(1.0, '#d81e7c');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(0, 0, w, h);

  const leftCanvas = document.createElement('canvas');
  leftCanvas.width = w;
  leftCanvas.height = h;
  const lCtx = leftCanvas.getContext('2d')!;
  const lGrad = lCtx.createLinearGradient(0, 0, w, h);
  lGrad.addColorStop(0.0, '#e8a810');
  lGrad.addColorStop(0.42, '#e83882');
  lGrad.addColorStop(0.76, '#a820e0');
  lGrad.addColorStop(1.0, '#d41e58');
  lCtx.fillStyle = lGrad;
  lCtx.fillRect(0, 0, w, h);

  // Subtle internal diamond-grid reflector cell lines behind the transparent cover
  const step = 20;
  for (const ctx of [rCtx, lCtx]) {
    ctx.strokeStyle = 'rgba(10, 12, 24, 0.45)';
    ctx.lineWidth = 1.4;
    for (let y = -step; y < h + step; y += step) {
      for (let x = -step; x < w + step; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + step * 0.5, y);
        ctx.lineTo(x + step, y + step * 0.5);
        ctx.lineTo(x + step * 0.5, y + step);
        ctx.lineTo(x, y + step * 0.5);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  const setup = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(0.55, 0.7);
    return tex;
  };

  return {
    emissiveRightTex: setup(rightCanvas),
    emissiveLeftTex: setup(leftCanvas),
  };
}

export class ExdreamDriverModel {
  public readonly group = new THREE.Group();
  private readonly exdreamCapsem = new ExdreamCapsemMesh();
  private agentCapsem?: AgentCapsemMesh;
  private sphereCapsem?: SphereCapsemMountAdapter;
  private mountedCapsem: ExdreamMountedCapsem = this.exdreamCapsem;
  private mountedVariantId = 'exdream';
  private agentFinishApplied = false;
  private readonly applyFinish: (agent: boolean) => void;

  // Interactive invisible raycast hit-meshes:
  // - turbineHitMesh: center docked Exdream Capsem (drag/click to spin)
  // - leverHitMesh: upper-left pop-up emerald-teal Lever (扳机按钮)
  // - releaseHitMesh: upper-right release button
  public readonly turbineHitMesh: THREE.Mesh;
  public readonly leverHitMesh: THREE.Mesh;
  public readonly releaseHitMesh: THREE.Mesh;

  private readonly leverPivot = new THREE.Group();
  private readonly leverFinMat: THREE.MeshPhysicalMaterial;
  private readonly leverGripMat: THREE.MeshStandardMaterial;
  private readonly turbineGroup = new THREE.Group();
  private readonly goldGroup = new THREE.Group();
  private readonly rightYBladeHinge = new THREE.Group();
  private readonly leftYBladeHinge = new THREE.Group();
  private readonly capsemMountGroup = new THREE.Group();

  private readonly matEmeraldRing: THREE.MeshPhysicalMaterial;
  private readonly matCrystalLensRight: THREE.MeshPhysicalMaterial;
  private readonly matCrystalLensLeft: THREE.MeshPhysicalMaterial;
  private readonly matDiamondCoverRight: THREE.MeshPhysicalMaterial;
  private readonly matDiamondCoverLeft: THREE.MeshPhysicalMaterial;
  private readonly matDiamondEdgeRight: THREE.LineBasicMaterial;
  private readonly matDiamondEdgeLeft: THREE.LineBasicMaterial;
  private readonly rightLedMats: THREE.MeshStandardMaterial[] = [];
  private readonly leftLedMats: THREE.MeshStandardMaterial[] = [];
  private readonly matTurbineBlade: THREE.MeshStandardMaterial;
  private readonly matStrap: THREE.MeshPhysicalMaterial;
  private readonly matGoldBlade: THREE.MeshPhysicalMaterial;
  private readonly coreBacklightMat: THREE.MeshBasicMaterial;
  private readonly coreLight: THREE.PointLight;
  private readonly wingLeftLight: THREE.PointLight;
  private readonly wingRightLight: THREE.PointLight;

  private spinVelocity = 0;
  private manualDragGlow = 0; // lights up immediately while user drags/spins the Capsem!
  private wingDeployAmount = 0; // 0 = closed resting, 1 = fully opened revealing prismatic crystal eye windows
  private wingActuatePulse = 0; // tactile click/snap kick on lever press
  private manualWingsOpen = false;
  private capsemLoaded = false;
  private capsemInsertAnim = 0; // 0 = retracted/hidden, 1 = seated in center socket
  private elapsed = 0;

  private readonly baseStrapColor = new THREE.Color(0xedf1f7);
  private readonly crimsonStrapColor = new THREE.Color(0xff2e24);
  private readonly emeraldBaseColor = new THREE.Color(0x206852);
  private readonly emeraldGlowColor = new THREE.Color(0x36f4e4);
  private readonly amberColor = new THREE.Color(0xffbe24);
  private readonly wingPalette: THREE.Color[] = [
    new THREE.Color(0x00f0ff), // electric cyan
    new THREE.Color(0xb030ff), // vivid violet
    new THREE.Color(0xff28a8), // neon magenta-pink
    new THREE.Color(0xffc820), // radiant gold
    new THREE.Color(0x20ffa0), // emerald mint
  ];
  private readonly tempColor = new THREE.Color();
  private readonly tempWingRightCol = new THREE.Color();
  private readonly tempWingLeftCol = new THREE.Color();
  private colorPhase = 0;

  constructor() {
    this.group.name = 'ZeztzExdreamDriver';
    this.group.visible = false;

    const TILT_RAD = THREE.MathUtils.degToRad(EXDREAM_SPECS.tiltDeg);

    // --- 1. 实采 PBR 材质 ---
    const strapTex = createStrapTextures();
    const goldTex = createGoldBladeTextures();
    const reflectorTex = createWingReflectorTextures();

    // Unified CSM Studio PBR Materials + Fresnel Lacquer Shader (matches DriverModel.ts studio aesthetic!)
    const matRedArmor = new THREE.MeshPhysicalMaterial({
      color: 0x94121e,
      metalness: 0.34,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      reflectivity: 0.95,
      envMapIntensity: 1.05,
    });
    const armorRim = applyCsmStudioShader(matRedArmor, {
      rimColorHex: 0xffc8d0,
      rimStrength: 0.24,
      cavityDarken: 0.28,
      key: 'red_armor',
    });

    const matRedInner = new THREE.MeshPhysicalMaterial({
      color: 0x760c16,
      metalness: 0.36,
      roughness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.95,
    });
    const collarRim = applyCsmStudioShader(matRedInner, {
      rimColorHex: 0xffb8c4,
      rimStrength: 0.18,
      cavityDarken: 0.3,
      key: 'red_inner',
    });

    this.matGoldBlade = new THREE.MeshPhysicalMaterial({
      map: goldTex.colorTex,
      bumpMap: goldTex.bumpTex,
      bumpScale: 0.008,
      color: 0xd8a83a,
      emissive: new THREE.Color(0x261602),
      emissiveIntensity: 0.04,
      metalness: 0.86,
      roughness: 0.22,
      clearcoat: 0.72,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.15,
    });
    const bladeRim = applyCsmStudioShader(this.matGoldBlade, {
      rimColorHex: 0xfff0c4,
      rimStrength: 0.28,
      cavityDarken: 0.24,
      key: 'gold_blade',
    });

    // Keep the same hinges, hit targets and lighting rig. Remove the champagne albedo
    // in Agent mode (multiplying it by blue would produce muddy grey blades).
    this.applyFinish = (agent) => {
      matRedArmor.color.setHex(agent ? 0xd6dce4 : 0x94121e);
      matRedInner.color.setHex(agent ? 0x98abc1 : 0x760c16);
      armorRim.setHex(agent ? 0xc3e7ff : 0xffc8d0);
      collarRim.setHex(agent ? 0xb4e0ff : 0xffb8c4);
      bladeRim.setHex(agent ? 0x9deaff : 0xfff0c4);
      this.matGoldBlade.map = agent ? null : goldTex.colorTex;
      this.matGoldBlade.metalness = agent ? 0.54 : 0.86;
      this.matGoldBlade.color.setHex(agent ? 0x0979f5 : 0xd8a83a);
      this.matGoldBlade.emissive.setHex(agent ? 0x0156d9 : 0x261602);
      this.matGoldBlade.needsUpdate = true;
      this.emeraldGlowColor.setHex(agent ? 0x57caff : 0x36f4e4);
      this.emeraldBaseColor.setHex(agent ? 0x215eb3 : 0x206852);
      this.amberColor.setHex(agent ? 0xb5ecff : 0xffbe24);
      this.leverFinMat.color.setHex(agent ? 0x278def : 0x0ab48e);
      this.leverGripMat.color.setHex(agent ? 0x81deff : 0x52f2d2);
    };

    // Exact DriverModel piano-black & charcoal housing materials for 100% series consistency!
    const matBlackTrim = new THREE.MeshPhysicalMaterial({
      color: 0x1a202d,
      metalness: 0.24,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    const matChassisBack = new THREE.MeshPhysicalMaterial({
      color: 0x2d3648,
      metalness: 0.44,
      roughness: 0.26,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
    });

    this.matEmeraldRing = new THREE.MeshPhysicalMaterial({
      color: 0x67b59c,
      emissive: new THREE.Color(0x206852),
      emissiveIntensity: 0.28,
      metalness: 0.12,
      roughness: 0.25,
      clearcoat: 0.82,
    });

    const matDarkChamber = new THREE.MeshPhysicalMaterial({
      color: 0x070a10,
      metalness: 0.48,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });

    this.matTurbineBlade = new THREE.MeshStandardMaterial({
      color: 0x5c6678,
      emissive: new THREE.Color(0x18d4c4),
      emissiveIntensity: 0.08,
      metalness: 0.85,
      roughness: 0.24,
    });

    // Internal Colored LED Reflector Chambers sitting UNDERNEATH the protruding 3D diamond transparent lamp covers
    this.matCrystalLensRight = new THREE.MeshPhysicalMaterial({
      emissiveMap: reflectorTex.emissiveRightTex,
      color: 0x263448,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.06,
      metalness: 0.35,
      roughness: 0.26,
      clearcoat: 0.4,
      envMapIntensity: 0.5,
    });

    this.matCrystalLensLeft = new THREE.MeshPhysicalMaterial({
      emissiveMap: reflectorTex.emissiveLeftTex,
      color: 0x382840,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.06,
      metalness: 0.35,
      roughness: 0.26,
      clearcoat: 0.4,
      envMapIntensity: 0.5,
    });

    // 3 Individual Recessed Internal LED Emitters per side for vibrant multi-color alternating chase!
    for (let i = 0; i < 3; i++) {
      this.rightLedMats.push(
        new THREE.MeshStandardMaterial({
          color: 0x284860,
          emissive: new THREE.Color(0x00f0ff),
          emissiveIntensity: 0.0,
          roughness: 0.18,
          metalness: 0.08,
        })
      );
      this.leftLedMats.push(
        new THREE.MeshStandardMaterial({
          color: 0x582848,
          emissive: new THREE.Color(0xff28a8),
          emissiveIntensity: 0.0,
          roughness: 0.18,
          metalness: 0.08,
        })
      );
    }

    // Protruding 3D Diamond-Faceted Translucent Glowing Lamp Covers (灯罩本身同步透光发光，同时隐约可见内部灯珠结构!)
    this.matDiamondCoverRight = new THREE.MeshPhysicalMaterial({
      color: 0xdcf4ff,
      emissive: new THREE.Color(0x00f0ff),
      emissiveIntensity: 0.0,
      metalness: 0.06,
      roughness: 0.08,
      transparent: true,
      opacity: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
      envMapIntensity: 0.65,
      flatShading: true,
      depthWrite: false,
    });

    this.matDiamondCoverLeft = new THREE.MeshPhysicalMaterial({
      color: 0xffdcf4,
      emissive: new THREE.Color(0xff28a8),
      emissiveIntensity: 0.0,
      metalness: 0.06,
      roughness: 0.08,
      transparent: true,
      opacity: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.06,
      envMapIntensity: 0.65,
      flatShading: true,
      depthWrite: false,
    });

    this.matDiamondEdgeRight = new THREE.LineBasicMaterial({
      color: 0xe6f8ff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    this.matDiamondEdgeLeft = new THREE.LineBasicMaterial({
      color: 0xffe6f8,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });

    // Exact frosted milky translucent resin chest strap matching DriverModel.ts (opacity 0.58 unlit -> 0.84 lit!)
    this.matStrap = new THREE.MeshPhysicalMaterial({
      map: strapTex.colorTex,
      bumpMap: strapTex.bumpTex,
      bumpScale: 0.032,
      color: 0xe2eaf4,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0.0,
      metalness: 0.04,
      roughness: 0.28,
      transparent: true,
      opacity: 0.58,
      clearcoat: 0.86,
      clearcoatRoughness: 0.14,
      side: THREE.DoubleSide,
    });

    const matClearLensDome = new THREE.MeshPhysicalMaterial({
      color: 0x1c2a3a,
      metalness: 0.08,
      roughness: 0.04,
      transparent: true,
      opacity: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      depthWrite: false,
    });

    // 贴胸弧面变形工具：让装甲与金刃具有真实穿戴弧度
    const applyChestCurve = (geometry: THREE.BufferGeometry, amount = 0.028) => {
      const pos = geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        pos.setZ(i, z - x * x * amount - y * y * 0.012);
      }
      geometry.computeVertexNormals();
    };

    const curveGoldPt = (xy: [number, number], z: number): [number, number, number] => {
      const [x, y] = xy;
      return [x, y, z - x * x * 0.028 - y * y * 0.012];
    };

    // 自动强制 +Z 正面绕序，彻底杜绝背面剔除黑洞
    const pushFrontTri = (
      positions: number[],
      a: [number, number, number],
      b: [number, number, number],
      c: [number, number, number]
    ) => {
      const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (nz >= 0) {
        positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      } else {
        positions.push(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]);
      }
    };

    const pushSkirtQuad = (
      positions: number[],
      p0Top: [number, number, number],
      p1Top: [number, number, number],
      p0Bot: [number, number, number],
      p1Bot: [number, number, number]
    ) => {
      positions.push(
        p0Top[0], p0Top[1], p0Top[2], p0Bot[0], p0Bot[1], p0Bot[2], p1Bot[0], p1Bot[1], p1Bot[2],
        p0Top[0], p0Top[1], p0Top[2], p1Bot[0], p1Bot[1], p1Bot[2], p1Top[0], p1Top[1], p1Top[2]
      );
    };

    // --- 2. 泽兹发射器半透明银白胸带 ---
    const strapGroup = new THREE.Group();
    strapGroup.name = 'ChestStrap';
    {
      const segments = 96;
      const rx = 5.65;
      const rz = 3.95;
      const strapH = 1.74;
      const strapThick = 0.14;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segments; i++) {
        const t = (i / segments) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.sin(t) * rx, 0, (Math.cos(t) - 1) * rz - 0.34));
      }

      const positions: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      const addQuad = (
        a: THREE.Vector3,
        b: THREE.Vector3,
        c: THREE.Vector3,
        d: THREE.Vector3,
        ua: number,
        ub: number,
        va: number,
        vb: number
      ) => {
        const base = positions.length / 3;
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, d.x, d.y, d.z);
        uvs.push(ua, va, ub, va, ub, vb, ua, vb);
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      };

      for (let i = 0; i < segments; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const pPrev = pts[(i - 1 + segments) % segments];
        const pNext = pts[(i + 2) % segments];
        const tan0 = new THREE.Vector3().subVectors(p1, pPrev).normalize();
        const tan1 = new THREE.Vector3().subVectors(pNext, p0).normalize();
        const n0 = new THREE.Vector3(tan0.z, 0, -tan0.x).normalize();
        const n1 = new THREE.Vector3(tan1.z, 0, -tan1.x).normalize();

        const hh = strapH * 0.5;
        const ht = strapThick * 0.5;
        const o0T = new THREE.Vector3(p0.x + n0.x * ht, hh, p0.z + n0.z * ht);
        const o0B = new THREE.Vector3(p0.x + n0.x * ht, -hh, p0.z + n0.z * ht);
        const o1T = new THREE.Vector3(p1.x + n1.x * ht, hh, p1.z + n1.z * ht);
        const o1B = new THREE.Vector3(p1.x + n1.x * ht, -hh, p1.z + n1.z * ht);
        const i0T = new THREE.Vector3(p0.x - n0.x * ht, hh, p0.z - n0.z * ht);
        const i0B = new THREE.Vector3(p0.x - n0.x * ht, -hh, p0.z - n0.z * ht);
        const i1T = new THREE.Vector3(p1.x - n1.x * ht, hh, p1.z - n1.z * ht);
        const i1B = new THREE.Vector3(p1.x - n1.x * ht, -hh, p1.z - n1.z * ht);

        const u0 = i / segments;
        const u1 = (i + 1) / segments;
        addQuad(o0B, o1B, o1T, o0T, u0, u1, 0, 1);
        addQuad(i1B, i0B, i0T, i1T, u1, u0, 0, 1);
        addQuad(o0T, o1T, i1T, i0T, u0, u1, 0.96, 1);
        addQuad(i0B, i1B, o1B, o0B, u0, u1, 0, 0.04);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      strapGroup.add(new THREE.Mesh(geo, this.matStrap));

      const clasp = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.88, 0.36), matChassisBack);
      clasp.position.set(0, 0, -rz * 2 - 0.34);
      strapGroup.add(clasp);

      for (const dir of [-1, 1]) {
        const slider = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.84, 0.28), matBlackTrim);
        slider.position.set(dir * rx * 0.98, 0, -rz - 0.34);
        slider.rotation.y = dir * Math.PI * 0.5;
        strapGroup.add(slider);
      }
    }
    this.group.add(strapGroup);

    // --- 3. 背面深黑机械承重底座 ---
    const chassisGroup = new THREE.Group();
    chassisGroup.name = 'BackChassis';
    {
      const s = new THREE.Shape();
      s.moveTo(-3.25, 0.05);
      s.quadraticCurveTo(-2.1, 1.5, 0, 1.48);
      s.quadraticCurveTo(2.1, 1.5, 3.25, -0.05);
      s.quadraticCurveTo(2.1, -1.5, 0, -1.48);
      s.quadraticCurveTo(-2.1, -1.5, -3.25, 0.05);

      const geo = new THREE.ExtrudeGeometry(s, {
        depth: 0.42,
        bevelEnabled: true,
        bevelThickness: 0.09,
        bevelSize: 0.09,
        bevelSegments: 4,
        curveSegments: 28,
      });
      geo.translate(0, 0, -0.46);
      applyChestCurve(geo, 0.028);
      chassisGroup.add(new THREE.Mesh(geo, matChassisBack));

      for (const rot of [0, Math.PI]) {
        const g = new THREE.Group();
        g.rotation.z = rot;
        const sh = new THREE.Shape();
        sh.moveTo(-2.95, 0.85);
        sh.quadraticCurveTo(-2.2, 1.42, -1.45, 1.62);
        sh.lineTo(-1.35, 1.32);
        sh.quadraticCurveTo(-2.05, 1.15, -2.75, 0.65);
        sh.closePath();

        const shGeo = new THREE.ExtrudeGeometry(sh, {
          depth: 0.24,
          bevelEnabled: true,
          bevelThickness: 0.05,
          bevelSize: 0.04,
          bevelSegments: 3,
        });
        shGeo.translate(0, 0, -0.18);
        applyChestCurve(shGeo, 0.028);
        g.add(new THREE.Mesh(shGeo, matBlackTrim));
        chassisGroup.add(g);
      }
    }
    this.group.add(chassisGroup);

    // --- 4. 梦境脊（1:1 像素实测红色主装甲 + 竖直槽口 + 晶格透气窗 + 展开显露洋红紫 LED） ---
    const redArmorGroup = new THREE.Group();
    redArmorGroup.name = 'RedArmor';
    {
      const upperHalf: [number, number][] = [
        [3.84, 0.0], [3.35, 0.52], [2.82, 0.9], [2.26, 1.24],
        [1.72, 1.58], [1.46, 1.57], [1.15, 1.38], [0.56, 1.59],
        [0.26, 1.65], [-0.51, 1.86], [-0.55, 1.72], [-0.38, 1.54],
        [-0.76, 1.38], [-1.08, 1.34], [-1.53, 1.59], [-2.35, 1.24],
        [-3.12, 0.74],
      ];
      const fullPts: [number, number][] = upperHalf.concat(
        upperHalf.map(([x, y]) => [-x, -y] as [number, number])
      );

      const shape = new THREE.Shape();
      shape.moveTo(fullPts[0][0], fullPts[0][1]);
      for (let i = 1; i < fullPts.length; i++) {
        shape.lineTo(fullPts[i][0], fullPts[i][1]);
      }
      shape.closePath();

      const centerHole = new THREE.Path();
      centerHole.absarc(0, 0, 0.99, 0, Math.PI * 2, true);
      shape.holes.push(centerHole);

      const addAngledPillHole = (cx: number, cy: number, w: number, h: number, angleRad: number) => {
        const r = w * 0.5;
        const halfS = h * 0.5 - r;
        const pts: [number, number][] = [];
        for (let i = 0; i <= 10; i++) {
          const a = (i / 10) * Math.PI;
          pts.push([Math.cos(a) * r, halfS + Math.sin(a) * r]);
        }
        for (let i = 0; i <= 10; i++) {
          const a = Math.PI + (i / 10) * Math.PI;
          pts.push([Math.cos(a) * r, -halfS + Math.sin(a) * r]);
        }
        const ca = Math.cos(angleRad);
        const sa = Math.sin(angleRad);
        const p = new THREE.Path();
        pts.forEach(([px, py], idx) => {
          const rx = cx + px * ca - py * sa;
          const ry = cy + px * sa + py * ca;
          if (idx === 0) p.moveTo(rx, ry);
          else p.lineTo(rx, ry);
        });
        p.closePath();
        shape.holes.push(p);
      };

      addAngledPillHole(1.52, 1.12, 0.14, 0.66, -TILT_RAD);
      addAngledPillHole(-1.52, -1.12, 0.14, 0.66, -TILT_RAD);

      const armorGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.42,
        bevelEnabled: true,
        bevelThickness: 0.16,
        bevelSize: 0.095,
        bevelSegments: 5,
        curveSegments: 24,
      });
      armorGeo.translate(0, 0, -0.04);
      applyChestCurve(armorGeo, 0.028);
      redArmorGroup.add(new THREE.Mesh(armorGeo, matRedArmor));

      const collarGeo = new THREE.TorusGeometry(1.13, 0.15, 20, 64);
      collarGeo.scale(1.0, 1.0, 0.78);
      const collarMesh = new THREE.Mesh(collarGeo, matRedInner);
      collarMesh.position.z = 0.43;
      redArmorGroup.add(collarMesh);

      const pinGeo = new THREE.CylinderGeometry(0.072, 0.088, 0.12, 18);
      pinGeo.rotateX(Math.PI * 0.5);
      for (const [x, y] of [[0.65, 0.96], [-0.65, -0.96]] as [number, number][]) {
        const pin = new THREE.Mesh(pinGeo, matRedArmor);
        pin.position.set(x, y, 0.52);
        redArmorGroup.add(pin);
      }

      // Shared 10-vertex almond perimeter used for BOTH the recessed reflector basin AND
      // the protruding 3D diamond transparent cover so their outlines match 100.0% with ZERO gap!
      const sharedRimXY: [number, number][] = [
        [1.08, -0.34], // 0: inner left apex
        [1.36, 0.1],   // 1: upper-inner
        [1.82, 0.31],  // 2: upper-mid-1
        [2.38, 0.32],  // 3: upper-mid-2
        [2.94, 0.18],  // 4: upper-outer
        [3.36, -0.08], // 5: outer right apex
        [2.92, -0.38], // 6: lower-outer
        [2.34, -0.56], // 7: lower-mid-2
        [1.76, -0.6],  // 8: lower-mid-1
        [1.32, -0.52], // 9: lower-inner
      ];

      // 3 diamond peak centers (also used to align the 3 internal LEDs directly underneath each peak!)
      const peakXY: [number, number][] = [
        [1.58, -0.2],
        [2.14, -0.1],
        [2.72, -0.1],
      ];

      const buildProtrudingDiamondCover = () => {
        const positions: number[] = [];
        const zRim = 0.54;
        const zPeak = 0.79; // protrudes boldly outward in +Z!
        const zRidge = 0.72;

        const rimPts = sharedRimXY.map((p) => curveGoldPt(p, zRim));
        const P1 = curveGoldPt(peakXY[0], zRidge);
        const P2 = curveGoldPt(peakXY[1], zPeak);
        const P3 = curveGoldPt(peakXY[2], zRidge);

        const facets: [[number, number, number], [number, number, number], [number, number, number]][] = [
          [rimPts[0], rimPts[1], P1],
          [rimPts[1], rimPts[2], P1],
          [rimPts[0], P1, rimPts[9]],
          [rimPts[9], P1, rimPts[8]],
          [P1, rimPts[2], P2],
          [rimPts[2], rimPts[3], P2],
          [P1, P2, rimPts[8]],
          [rimPts[8], P2, rimPts[7]],
          [P2, rimPts[3], P3],
          [rimPts[3], rimPts[4], P3],
          [rimPts[4], rimPts[5], P3],
          [P2, P3, rimPts[7]],
          [rimPts[7], P3, rimPts[6]],
          [rimPts[6], P3, rimPts[5]],
        ];
        facets.forEach(([a, b, c]) => pushFrontTri(positions, a, b, c));

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.computeVertexNormals();
        return geo;
      };

      // Build the reflector basin from the EXACT SAME sharedRimXY vertices so it fits flush under the diamond cover!
      const basinShape = new THREE.Shape();
      basinShape.moveTo(sharedRimXY[0][0], sharedRimXY[0][1]);
      for (let i = 1; i < sharedRimXY.length; i++) {
        basinShape.lineTo(sharedRimXY[i][0], sharedRimXY[i][1]);
      }
      basinShape.closePath();

      const basinGeo = new THREE.ExtrudeGeometry(basinShape, {
        depth: 0.1,
        bevelEnabled: false,
      });
      basinGeo.translate(0, 0, 0.44);
      applyChestCurve(basinGeo, 0.028);

      const diamondCoverGeo = buildProtrudingDiamondCover();
      const diamondEdgesGeo = new THREE.EdgesGeometry(diamondCoverGeo, 8);
      const innerLedGeo = new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
      innerLedGeo.rotateX(Math.PI * 0.5);

      // Left & right wing light assemblies: flush-matched reflector basin + 3 aligned LEDs + protruding 3D diamond cover!
      for (const [idx, rot] of ([0, Math.PI] as const).entries()) {
        const g = new THREE.Group();
        g.rotation.z = rot;

        // 1. Recessed colored LED reflector basin (100% identical perimeter to cover!)
        const basinMat = idx === 0 ? this.matCrystalLensRight : this.matCrystalLensLeft;
        g.add(new THREE.Mesh(basinGeo, basinMat));

        // 2. 3 recessed internal LED domes aligned strictly beneath the 3 protruding diamond peaks!
        const ledMats = idx === 0 ? this.rightLedMats : this.leftLedMats;
        peakXY.forEach(([lx, ly], pIdx) => {
          const [cx, cy, cz] = curveGoldPt([lx, ly], 0.54);
          const led = new THREE.Mesh(innerLedGeo, ledMats[pIdx]);
          led.position.set(cx, cy, cz);
          g.add(led);
        });

        // 3. Protruding 3D Diamond-Faceted Glowing Translucent Lamp Cover welded flush to the basin rim!
        const coverMat = idx === 0 ? this.matDiamondCoverRight : this.matDiamondCoverLeft;
        const coverMesh = new THREE.Mesh(diamondCoverGeo, coverMat);
        coverMesh.renderOrder = 4;
        g.add(coverMesh);

        const edgeMat = idx === 0 ? this.matDiamondEdgeRight : this.matDiamondEdgeLeft;
        const edgeLines = new THREE.LineSegments(diamondEdgesGeo, edgeMat);
        edgeLines.renderOrder = 5;
        g.add(edgeLines);

        redArmorGroup.add(g);
      }
    }
    this.group.add(redArmorGroup);

    // Subtle localized wing lights centered on the prismatic crystal eye windows
    this.wingRightLight = new THREE.PointLight(0x88b4ff, 0, 4.8);
    this.wingRightLight.position.set(2.22, -0.06, 1.3);
    this.group.add(this.wingRightLight);

    this.wingLeftLight = new THREE.PointLight(0xff78c8, 0, 4.8);
    this.wingLeftLight.position.set(-2.22, 0.06, 1.3);
    this.group.add(this.wingLeftLight);

    // --- 5. 一体式 3D 折面金刃双翼（可独立展开/点击触发，180° 中心旋转对称） ---
    this.goldGroup.name = 'GoldBlades';
    {
      const buildUnifiedYChevronBlade = () => {
        const positions: number[] = [];
        const zBase = 0.62;
        const zBack = 0.42;

        const J = curveGoldPt([1.56, 0.36], 0.94);
        const A_tip = curveGoldPt([0.78, 0.84], 0.66);
        const A_out1 = curveGoldPt([1.38, 0.79], zBase);
        const A_in1 = curveGoldPt([1.14, 0.46], zBase);
        const A_ridge = curveGoldPt([1.16, 0.64], 0.86);

        const B_out1 = curveGoldPt([2.1, 0.69], zBase);
        const B_out2 = curveGoldPt([2.78, 0.51], zBase);
        const B_out3 = curveGoldPt([3.36, 0.29], zBase);
        const B_tip = curveGoldPt([3.78, 0.11], 0.64);
        const B_in3 = curveGoldPt([3.58, -0.15], zBase);
        const B_in2 = curveGoldPt([3.16, -0.1], zBase);
        const B_in1 = curveGoldPt([2.54, 0.04], zBase);
        const B_elbow = curveGoldPt([1.84, 0.07], zBase);
        const B_r1 = curveGoldPt([2.16, 0.39], 0.92);
        const B_r2 = curveGoldPt([2.76, 0.27], 0.88);
        const B_r3 = curveGoldPt([3.3, 0.1], 0.82);

        const C_in1 = curveGoldPt([1.3, 0.14], zBase);
        const C_in2 = curveGoldPt([1.32, -0.26], zBase);
        const C_tip = curveGoldPt([1.31, -0.82], 0.64);
        const C_out2 = curveGoldPt([1.56, -0.46], zBase);
        const C_out1 = curveGoldPt([1.74, -0.14], zBase);
        const C_r1 = curveGoldPt([1.52, -0.02], 0.88);
        const C_r2 = curveGoldPt([1.44, -0.4], 0.82);

        const tris: [[number, number, number], [number, number, number], [number, number, number]][] = [
          [A_tip, A_out1, A_ridge], [A_out1, J, A_ridge], [A_tip, A_ridge, A_in1], [A_in1, A_ridge, J],
          [A_out1, B_out1, J], [A_in1, C_in1, J], [J, B_elbow, C_r1], [J, C_r1, C_in1], [J, B_r1, B_elbow],
          [J, B_out1, B_r1], [B_out1, B_out2, B_r2], [B_out1, B_r2, B_r1],
          [B_out2, B_out3, B_r3], [B_out2, B_r3, B_r2], [B_out3, B_tip, B_r3],
          [B_r1, B_in1, B_elbow], [B_r1, B_r2, B_in1], [B_r2, B_in2, B_in1],
          [B_r2, B_r3, B_in2], [B_r3, B_in3, B_in2], [B_r3, B_tip, B_in3],
          [C_in1, C_r1, C_in2], [C_in2, C_r1, C_r2], [C_in2, C_r2, C_tip],
          [B_elbow, C_out1, C_r1], [C_out1, C_out2, C_r2], [C_out1, C_r2, C_r1], [C_out2, C_tip, C_r2],
        ];
        tris.forEach(([a, b, c]) => pushFrontTri(positions, a, b, c));

        const perimXY: [number, number][] = [
          [0.78, 0.84], [1.38, 0.79], [2.1, 0.69], [2.78, 0.51], [3.36, 0.29],
          [3.78, 0.11], [3.58, -0.15], [3.16, -0.1], [2.54, 0.04], [1.84, 0.07],
          [1.74, -0.14], [1.56, -0.46], [1.31, -0.82], [1.32, -0.26], [1.3, 0.14],
          [1.14, 0.46],
        ];
        const perimTop: [number, number, number][] = [
          A_tip, A_out1, B_out1, B_out2, B_out3, B_tip, B_in3, B_in2, B_in1,
          B_elbow, C_out1, C_out2, C_tip, C_in2, C_in1, A_in1,
        ];
        for (let i = 0; i < perimXY.length; i++) {
          const j = (i + 1) % perimXY.length;
          const b0 = curveGoldPt(perimXY[i], zBack);
          const b1 = curveGoldPt(perimXY[j], zBack);
          pushSkirtQuad(positions, perimTop[i], perimTop[j], b0, b1);
          pushSkirtQuad(positions, perimTop[j], perimTop[i], b1, b0);
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        // Add planar UVs so brushed champagne-gold & panel-seam textures map cleanly along the blade!
        const uvs: number[] = [];
        for (let i = 0; i < positions.length; i += 3) {
          uvs.push(positions[i] * 0.32, positions[i + 1] * 0.45 + 0.5);
        }
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        return geo;
      };

      const buildLowerCrescentBlade = () => {
        const stations: {
          outer: [number, number];
          ridge: [number, number];
          inner: [number, number];
          zBase: number;
          zRidge: number;
        }[] = [
          { outer: [0.86, -1.34], ridge: [0.95, -1.24], inner: [1.04, -1.14], zBase: 0.61, zRidge: 0.74 },
          { outer: [1.48, -1.2], ridge: [1.52, -0.98], inner: [1.55, -0.75], zBase: 0.62, zRidge: 0.9 },
          { outer: [2.16, -0.96], ridge: [2.12, -0.74], inner: [2.04, -0.52], zBase: 0.62, zRidge: 0.92 },
          { outer: [2.8, -0.66], ridge: [2.76, -0.47], inner: [2.7, -0.28], zBase: 0.61, zRidge: 0.88 },
          { outer: [3.32, -0.41], ridge: [3.24, -0.3], inner: [3.14, -0.22], zBase: 0.6, zRidge: 0.8 },
          { outer: [3.58, -0.22], ridge: [3.5, -0.18], inner: [3.42, -0.15], zBase: 0.59, zRidge: 0.7 },
        ];
        const zBack = 0.42;
        const positions: number[] = [];
        for (let i = 0; i < stations.length - 1; i++) {
          const s0 = stations[i];
          const s1 = stations[i + 1];
          const o0 = curveGoldPt(s0.outer, s0.zBase);
          const o1 = curveGoldPt(s1.outer, s1.zBase);
          const r0 = curveGoldPt(s0.ridge, s0.zRidge);
          const r1 = curveGoldPt(s1.ridge, s1.zRidge);
          const n0 = curveGoldPt(s0.inner, s0.zBase);
          const n1 = curveGoldPt(s1.inner, s1.zBase);
          const ob0 = curveGoldPt(s0.outer, zBack);
          const ob1 = curveGoldPt(s1.outer, zBack);
          const nb0 = curveGoldPt(s0.inner, zBack);
          const nb1 = curveGoldPt(s1.inner, zBack);

          pushFrontTri(positions, o0, r0, r1);
          pushFrontTri(positions, o0, r1, o1);
          pushFrontTri(positions, r0, n0, n1);
          pushFrontTri(positions, r0, n1, r1);

          pushSkirtQuad(positions, o0, o1, ob0, ob1);
          pushSkirtQuad(positions, o1, o0, ob1, ob0);
          pushSkirtQuad(positions, n0, n1, nb0, nb1);
          pushSkirtQuad(positions, n1, n0, nb1, nb0);
        }
        const f = stations[0];
        const l = stations[stations.length - 1];
        pushFrontTri(
          positions,
          curveGoldPt(f.outer, f.zBase),
          curveGoldPt(f.inner, f.zBase),
          curveGoldPt(f.ridge, f.zRidge)
        );
        pushFrontTri(
          positions,
          curveGoldPt(l.outer, l.zBase),
          curveGoldPt(l.ridge, l.zRidge),
          curveGoldPt(l.inner, l.zBase)
        );

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        const uvs: number[] = [];
        for (let i = 0; i < positions.length; i += 3) {
          uvs.push(positions[i] * 0.32, positions[i + 1] * 0.45 + 0.5);
        }
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        return geo;
      };

      const yGeo = buildUnifiedYChevronBlade();
      const lowGeo = buildLowerCrescentBlade();

      // Pivot the Y-chevron blade around its outer apex hinge [3.52, -0.02] so:
      // - Right Y-chevron swings UPWARD to expose the almond eye LED window (matching reference!)
      // - Left Y-chevron (180° symmetric) swings DOWNWARD symmetrically!
      // - Lower crescent blades (lowGeo) stay anchored along the red armor rim!
      const HINGE_X = 3.52;
      const HINGE_Y = -0.02;
      yGeo.translate(-HINGE_X, -HINGE_Y, 0);

      // Right wing (rot = 0)
      const rightWing = new THREE.Group();
      rightWing.add(new THREE.Mesh(lowGeo, this.matGoldBlade));
      this.rightYBladeHinge.position.set(HINGE_X, HINGE_Y, 0);
      this.rightYBladeHinge.add(new THREE.Mesh(yGeo, this.matGoldBlade));
      rightWing.add(this.rightYBladeHinge);
      this.goldGroup.add(rightWing);

      // Left wing (rot = PI, 180° point-symmetric)
      const leftWing = new THREE.Group();
      leftWing.rotation.z = Math.PI;
      leftWing.add(new THREE.Mesh(lowGeo, this.matGoldBlade));
      this.leftYBladeHinge.position.set(HINGE_X, HINGE_Y, 0);
      this.leftYBladeHinge.add(new THREE.Mesh(yGeo, this.matGoldBlade));
      leftWing.add(this.leftYBladeHinge);
      this.goldGroup.add(leftWing);
    }
    this.group.add(this.goldGroup);

    // --- 6. 中央梦胶囊反应器（薄荷绿环 + 28叶内普诺斯涡轮 + 卡槽 + 熏黑弧面罩镜） ---
    const coreGroup = new THREE.Group();
    coreGroup.name = 'CoreSocket';
    {
      const ringProfile = new THREE.Shape();
      ringProfile.absarc(0, 0, 1.01, 0, Math.PI * 2, false);
      const ringHole = new THREE.Path();
      ringHole.absarc(0, 0, 0.86, 0, Math.PI * 2, true);
      ringProfile.holes.push(ringHole);

      const ringGeo = new THREE.ExtrudeGeometry(ringProfile, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.03,
        bevelSegments: 4,
        curveSegments: 64,
      });
      const ringMesh = new THREE.Mesh(ringGeo, this.matEmeraldRing);
      ringMesh.position.z = 0.44;
      coreGroup.add(ringMesh);

      const innerBezel = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.042, 16, 64), matDarkChamber);
      innerBezel.position.z = 0.53;
      coreGroup.add(innerBezel);

      const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.87, 0.8, 0.7, 56, 1, true), matDarkChamber);
      wall.rotation.x = Math.PI * 0.5;
      wall.position.z = 0.16;
      coreGroup.add(wall);

      const back = new THREE.Mesh(new THREE.CircleGeometry(0.82, 56), matDarkChamber);
      back.position.z = -0.18;
      coreGroup.add(back);

      this.coreBacklightMat = new THREE.MeshBasicMaterial({
        color: 0x48fff0,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const backGlow = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.78, 48), this.coreBacklightMat);
      backGlow.position.z = -0.12;
      coreGroup.add(backGlow);

      [0.74, 0.56, 0.4].forEach((r, idx) => {
        const cr = new THREE.Mesh(new THREE.TorusGeometry(r, 0.02, 12, 56), this.matTurbineBlade);
        cr.position.z = -0.04 + idx * 0.045;
        coreGroup.add(cr);
      });

      this.turbineGroup.name = 'NepnosTurbine';
      const bladeGeo = new THREE.BoxGeometry(0.026, 0.36, 0.07);
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        const b = new THREE.Mesh(bladeGeo, this.matTurbineBlade);
        b.position.set(Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0.04);
        b.rotation.z = a + Math.PI * 0.5;
        b.rotation.y = 0.42;
        this.turbineGroup.add(b);
      }

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.14, 24), matDarkChamber);
      hub.rotation.x = Math.PI * 0.5;
      hub.position.z = 0.07;
      this.turbineGroup.add(hub);

      const hubCore = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 20), this.matTurbineBlade);
      hubCore.rotation.x = Math.PI * 0.5;
      hubCore.position.z = 0.07;
      this.turbineGroup.add(hubCore);
      coreGroup.add(this.turbineGroup);

      const latchRail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.17, 0.2), matBlackTrim);
      latchRail.position.set(0.16, -0.54, 0.28);
      latchRail.rotation.z = 0.12;
      coreGroup.add(latchRail);

      const domeGeo = new THREE.SphereGeometry(0.86, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.3);
      domeGeo.rotateX(Math.PI * 0.5);
      const domeMesh = new THREE.Mesh(domeGeo, matClearLensDome);
      domeMesh.position.z = -0.02;
      coreGroup.add(domeMesh);

      this.coreLight = new THREE.PointLight(0x48fff0, 0.45, 7.5);
      this.coreLight.position.set(0, 0, 1.4);
      coreGroup.add(this.coreLight);
    }
    this.group.add(coreGroup);

    // --- 7. 超梦胶囊（ExdreamCapsemMesh）中央装填位 ---
    this.capsemMountGroup.position.set(0, 0, 0.48);
    this.capsemMountGroup.add(this.mountedCapsem.group);
    this.group.add(this.capsemMountGroup);

    // --- 8. 1:1 原装泽兹驱动器左上弹出式翠绿扳机按钮（Lever） ---
    //     超梦配件套装在 DX 泽兹驱动器正面，左上翠绿透明扳机依然外露并作为核心触发按钮！
    this.leverPivot.position.set(-1.12, 1.54, 0.02);
    this.group.add(this.leverPivot);

    const leverShape = new THREE.Shape();
    leverShape.moveTo(0.06, 0.17);
    leverShape.bezierCurveTo(-0.34, 0.04, -0.86, -0.06, -1.36, 0.01);
    leverShape.quadraticCurveTo(-1.6, 0.05, -1.78, 0.1);
    leverShape.quadraticCurveTo(-1.82, 0.05, -1.71, -0.03);
    leverShape.bezierCurveTo(-1.52, -0.14, -1.3, -0.18, -1.12, -0.27);
    leverShape.quadraticCurveTo(-0.58, -0.22, 0.04, -0.12);
    leverShape.closePath();

    const leverGeo = new THREE.ExtrudeGeometry(leverShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.024,
      bevelSegments: 4,
      curveSegments: 32,
    });
    leverGeo.translate(0, 0, -0.12);

    this.leverFinMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ab48e,
      emissive: new THREE.Color(0x065c4a),
      emissiveIntensity: 0.16,
      roughness: 0.12,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.68,
    });
    this.leverPivot.add(new THREE.Mesh(leverGeo, this.leverFinMat));

    this.leverGripMat = new THREE.MeshStandardMaterial({
      color: 0x52f2d2,
      emissive: new THREE.Color(0x0fb896),
      emissiveIntensity: 0.34,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.85,
    });
    const edgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.03, 0.16, 0),
      new THREE.Vector3(-0.42, 0.02, 0),
      new THREE.Vector3(-0.92, -0.04, 0),
      new THREE.Vector3(-1.42, 0.02, 0),
      new THREE.Vector3(-1.76, 0.09, 0),
    ]);
    const edgeRimGeo = new THREE.TubeGeometry(edgeCurve, 24, 0.02, 8, false);
    edgeRimGeo.scale(1, 1, 5.0);
    this.leverPivot.add(new THREE.Mesh(edgeRimGeo, this.leverGripMat));

    // --- 9. 3D 交互命中区（中央超梦胶囊、左上翠绿扳机、右上卸下区） ---
    this.turbineHitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.18, 1.25, 24),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.turbineHitMesh.rotation.x = Math.PI * 0.5;
    this.turbineHitMesh.position.set(0, 0, 0.55);
    this.turbineHitMesh.userData.interactive = 'capsem';
    this.group.add(this.turbineHitMesh);

    this.leverHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.92, 0.95),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.leverHitMesh.position.set(-0.94, -0.04, 0.05);
    this.leverHitMesh.userData.interactive = 'lever';
    this.leverPivot.add(this.leverHitMesh);

    this.releaseHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.72, 0.85),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.releaseHitMesh.position.set(1.15, 1.54, 0.35);
    this.releaseHitMesh.userData.interactive = 'release';
    this.group.add(this.releaseHitMesh);
  }

  private syncFinishForPhase(phase?: DriverPhase): void {
    const isHeartTransformed =
      this.mountedVariantId === 'heart_of_impact' &&
      (phase === 'transformed' || phase === 'finisher_ready' || phase === 'super_finisher_ready');
    const wantAgentFinish = this.mountedVariantId === 'agent' || isHeartTransformed;
    if (wantAgentFinish !== this.agentFinishApplied) {
      this.agentFinishApplied = wantAgentFinish;
      this.applyFinish(wantAgentFinish);
    }
  }

  public setMountedCapsem(capsem: CapsemItem, phase?: DriverPhase): void {
    const targetId = capsem.id;
    const isAgent = targetId === 'agent';
    const isSphere = targetId !== 'exdream' && !isAgent;

    if (targetId === this.mountedVariantId) {
      if (isSphere && this.sphereCapsem) {
        this.sphereCapsem.applyCapsem(capsem);
      }
      this.syncFinishForPhase(phase);
      return;
    }

    this.setCapsemLoaded(false, true);
    if (isAgent) {
      if (!this.agentCapsem) {
        this.agentCapsem = new AgentCapsemMesh();
        this.capsemMountGroup.add(this.agentCapsem.group);
      }
      this.mountedCapsem = this.agentCapsem;
    } else if (isSphere) {
      if (!this.sphereCapsem) {
        this.sphereCapsem = new SphereCapsemMountAdapter(capsem);
        this.capsemMountGroup.add(this.sphereCapsem.group);
      } else {
        this.sphereCapsem.applyCapsem(capsem);
      }
      this.mountedCapsem = this.sphereCapsem;
    } else {
      this.mountedCapsem = this.exdreamCapsem;
    }

    this.mountedVariantId = targetId;
    this.spinVelocity = this.manualDragGlow = 0;
    this.agentFinishApplied = !isAgent; // force syncFinishForPhase to apply cleanly
    this.syncFinishForPhase(phase);
  }

  public isCapsemLoaded(): boolean {
    return this.capsemLoaded;
  }

  public setCapsemLoaded(loaded: boolean, instant = false): void {
    const changed = this.capsemLoaded !== loaded;
    this.capsemLoaded = loaded;
    if (loaded) {
      this.mountedCapsem.group.visible = true;
      if (instant) {
        this.capsemInsertAnim = 1.0;
      } else if (changed) {
        this.capsemInsertAnim = 0.0;
        this.manualWingsOpen = false;
        this.wingDeployAmount = 0.0;
        this.mountedCapsem.addSpinImpulse(-10.5);
      }
    } else {
      if (instant) {
        this.capsemInsertAnim = 0.0;
        this.mountedCapsem.group.visible = false;
        this.manualWingsOpen = false;
        this.wingDeployAmount = 0.0;
      } else if (changed) {
        this.manualWingsOpen = false;
      }
    }
  }

  public addSpinImpulse(vel: number): void {
    this.spinVelocity = THREE.MathUtils.clamp(this.spinVelocity + vel, -34, 34);
    if (this.capsemLoaded) {
      this.mountedCapsem.addSpinImpulse(vel * 0.95);
    }
  }

  public applyManualDragDelta(deltaRad: number): void {
    this.turbineGroup.rotation.z += deltaRad;
    this.manualDragGlow = Math.min(1.0, this.manualDragGlow + Math.abs(deltaRad) * 1.4);
    if (this.capsemLoaded) {
      this.mountedCapsem.applyManualDragDelta(deltaRad);
    }
  }

  /**
   * Clicking the gold decorative wings on the Exdream Driver actuates them!
   * (Exdream has no lever/扳机 — the gold trim wings themselves move & trigger!)
   */
  public triggerGoldWingActuate(): void {
    this.wingActuatePulse = 1.0;
    if (!this.capsemLoaded) {
      // Empty-socket Exdream Driver: clicking gold trim toggles wings open/closed cleanly!
      this.manualWingsOpen = !this.manualWingsOpen;
    }
    this.addSpinImpulse(-8.5);
  }

  public update(
    dt: number,
    phase: DriverPhase,
    audio: AudioEnergy,
    burstEnergy: number,
    rainbowLed: boolean
  ): void {
    if (!this.group.visible) return;
    this.syncFinishForPhase(phase);
    this.elapsed += dt;
    this.wingActuatePulse = Math.max(0, this.wingActuatePulse - dt * 3.4);
    this.manualDragGlow = Math.max(0, this.manualDragGlow - dt * 2.2);

    // 1. Graceful arc-docking animation for the 3D Exdream Capsem into the central socket
    if (this.capsemLoaded) {
      this.mountedCapsem.group.visible = true;
      this.capsemInsertAnim = Math.min(1.0, this.capsemInsertAnim + dt * 1.65);
      const t = this.capsemInsertAnim;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const dockBounce = t > 0.72 ? Math.sin(((t - 0.72) / 0.28) * Math.PI) * -0.07 : 0;
      const inv = 1 - easeOut;
      const px = inv * inv * -0.75 + 2 * inv * easeOut * -0.2;
      const py = inv * inv * 2.15 + 2 * inv * easeOut * 0.78;
      const pz = inv * inv * 3.25 + 2 * inv * easeOut * 1.35 + dockBounce;
      this.capsemMountGroup.position.set(px, py, 0.48 + pz);
      this.capsemMountGroup.scale.setScalar(0.58 + easeOut * 0.42);
      this.capsemMountGroup.rotation.set(inv * -0.35, 0, inv * 0.25);
    } else {
      this.capsemInsertAnim = Math.max(0.0, this.capsemInsertAnim - dt * 3.2);
      if (this.capsemInsertAnim < 0.02) {
        this.mountedCapsem.group.visible = false;
        this.capsemMountGroup.position.set(0, 0, 0.48);
        this.capsemMountGroup.scale.setScalar(1);
        this.capsemMountGroup.rotation.set(0, 0, 0);
      } else {
        const ease = 1 - this.capsemInsertAnim;
        this.capsemMountGroup.position.set(ease * 0.4, ease * 1.05, 0.48 + ease * 2.4);
        this.capsemMountGroup.scale.setScalar(1 - ease * 0.38);
      }
    }

    // 2. Pop-up Emerald Lever press animation + Articulated Gold Y-Chevron Hinge Deployment!
    const pressCurve = Math.sin(this.wingActuatePulse * Math.PI);
    this.leverPivot.rotation.z = pressCurve * 0.28;
    if (phase === 'finisher_ready') {
      const fPulse = 0.5 + 0.5 * Math.sin(this.elapsed * 9.5);
      this.leverFinMat.emissive.copy(this.leverFinMat.color).lerp(this.amberColor, fPulse);
      this.leverFinMat.emissiveIntensity = 0.18 + fPulse * 0.75;
      this.leverGripMat.emissive.copy(this.amberColor);
      this.leverGripMat.emissiveIntensity = 0.25 + fPulse * 0.9;
    } else {
      this.leverFinMat.emissive.setHex(0x065c4a);
      this.leverFinMat.emissiveIntensity = 0.14 + pressCurve * 0.42;
      this.leverGripMat.emissive.setHex(0x10c4a0);
      this.leverGripMat.emissiveIntensity = 0.34 + pressCurve * 0.55;
    }

    const isTransformedState =
      phase === 'transformed' ||
      phase === 'finisher_ready' ||
      phase === 'super_finisher_ready';
    const wingTarget = isTransformedState ? 1.0 : 0.0;
    this.wingDeployAmount = THREE.MathUtils.lerp(
      this.wingDeployAmount,
      wingTarget,
      Math.min(1, dt * 8.5)
    );

    const kick = burstEnergy * 0.06;
    const totalOpen = THREE.MathUtils.clamp(this.wingDeployAmount + kick, 0, 1.12);

    // Negative Z rotation around outer apex hinge swings right Y-chevron UP and left Y-chevron DOWN!
    const openAngleRad = -totalOpen * 0.52;
    this.rightYBladeHinge.rotation.z = openAngleRad;
    this.rightYBladeHinge.position.z = totalOpen * 0.06;
    this.leftYBladeHinge.rotation.z = openAngleRad;
    this.leftYBladeHinge.position.z = totalOpen * 0.06;

    // 3. Continuous subtle turbine & Capsem rotation + inertial spin burst
    const idleSpin =
      phase === 'transformed'
        ? -1.6
        : phase === 'henshin_ready' || phase === 'finisher_ready'
          ? -3.4
          : phase === 'super_finisher_ready'
            ? -6.5
            : -0.45;
    this.turbineGroup.rotation.z += (this.spinVelocity + idleSpin) * dt;
    this.spinVelocity *= Math.exp(-dt * 2.6);
    if (Math.abs(this.spinVelocity) < 0.02) this.spinVelocity = 0;

    this.mountedCapsem.update(dt, this.capsemLoaded ? idleSpin * 0.35 : 0);

    // 4. Phase-aware bloom-safe illumination (matches official Bandai photo!)
    const audioBoost = audio.overall * 0.5 + audio.bass * 0.35;
    let ringIntensity = 0.28;
    let strapLit = 0.0;
    let coreGlow = 0.12;
    let capsemGlow = 0.25;
    let activeColor = this.emeraldGlowColor;

    if (phase === 'inserted') {
      const wave = 0.5 + 0.5 * Math.sin(this.elapsed * 4.5);
      ringIntensity = 0.48 + wave * 0.28;
      coreGlow = 0.3 + wave * 0.2;
      capsemGlow = this.capsemLoaded ? 0.82 + wave * 0.22 : 0.2;
      strapLit = 0.0;
    } else if (phase === 'henshin_ready') {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 11.5);
      ringIntensity = 0.68 + pulse * 0.42;
      coreGlow = 0.42 + pulse * 0.28;
      capsemGlow = 0.92 + pulse * 0.26;
      strapLit = 0.25 * pulse;
    } else if (phase === 'transformed') {
      ringIntensity = 0.78 + burstEnergy * 0.48 + audioBoost * 0.3;
      coreGlow = 0.48 + burstEnergy * 0.28 + audioBoost * 0.2;
      capsemGlow = 1.05 + burstEnergy * 0.25 + audioBoost * 0.2;
      strapLit = 0.72 + burstEnergy * 0.28 + audioBoost * 0.2;
      if (rainbowLed) {
        const hue = (this.elapsed * 0.55) % 1;
        this.tempColor.setHSL(hue, 0.88, 0.56);
        activeColor = this.tempColor;
      }
    } else if (phase === 'finisher_ready') {
      const alt = 0.5 + 0.5 * Math.sin(this.elapsed * 13);
      this.tempColor.copy(this.emeraldGlowColor).lerp(this.amberColor, 0.7 * alt + 0.25);
      activeColor = this.tempColor;
      ringIntensity = 0.85 + alt * 0.35;
      coreGlow = 0.5 + alt * 0.25;
      capsemGlow = 1.0 + alt * 0.25;
      strapLit = 0.65 + alt * 0.28;
    } else if (phase === 'super_finisher_ready') {
      const hue = (this.elapsed * 1.4) % 1;
      this.tempColor.setHSL(hue, 0.94, 0.58);
      activeColor = this.tempColor;
      const strobe = 0.5 + 0.5 * Math.sin(this.elapsed * 20);
      ringIntensity = 0.95 + strobe * 0.4;
      coreGlow = 0.58 + strobe * 0.26;
      capsemGlow = 1.15 + strobe * 0.2;
      strapLit = 0.85 + strobe * 0.2;
    }

    // Center emerald ring & turbine
    if (phase === 'idle' || phase === 'inserted') {
      this.matEmeraldRing.emissive.copy(this.emeraldBaseColor).lerp(this.emeraldGlowColor, 0.55);
    } else {
      this.matEmeraldRing.emissive.copy(activeColor);
    }
    this.matEmeraldRing.emissiveIntensity = Math.min(1.25, ringIntensity);

    // Faceted Crystal Eye Lamp & Internal Multi-Color Alternating LED Illumination:
    // Noticeably brighter while spinning/dragging or transformed, alternating across 5 vivid Ex-Dream colors!
    const spinActivity = THREE.MathUtils.clamp(
      Math.abs(this.spinVelocity) / 6.5 + this.manualDragGlow,
      0,
      1.0
    );
    const audioBeat = THREE.MathUtils.clamp(
      audio.bass * 0.85 + audio.mid * 0.55 + audio.overall * 0.45,
      0,
      1.0
    );
    const wingOpenGlow = Math.max(
      THREE.MathUtils.smoothstep(this.wingDeployAmount + kick * 0.3, 0.08, 0.85),
      spinActivity
    );

    // Advance alternating multi-color phase faster while spinning or on strong audio beats!
    const cycleSpeed = 1.65 + spinActivity * 5.2 + audioBeat * 2.4 + (phase === 'super_finisher_ready' ? 3.5 : 0);
    this.colorPhase = (this.colorPhase + dt * cycleSpeed) % this.wingPalette.length;

    const samplePalette = (phaseVal: number, out: THREE.Color) => {
      const n = this.wingPalette.length;
      const wrapped = ((phaseVal % n) + n) % n;
      const i0 = Math.floor(wrapped);
      const i1 = (i0 + 1) % n;
      const frac = wrapped - i0;
      return out.copy(this.wingPalette[i0]).lerp(this.wingPalette[i1], frac);
    };

    // Opposite-phase multi-color alternation between right & left wings!
    samplePalette(this.colorPhase, this.tempWingRightCol);
    samplePalette(this.colorPhase + 2.2, this.tempWingLeftCol);

    const rhythmPulse = 0.88 + 0.14 * Math.sin(this.elapsed * 9.0) + audioBeat * 0.36;
    const spinBoost = spinActivity * 0.55;
    const lensGlowIntensity =
      0.04 + wingOpenGlow * (0.82 + spinBoost + burstEnergy * 0.28 + audioBeat * 0.28) * rhythmPulse;

    this.matCrystalLensRight.emissive.copy(this.tempWingRightCol);
    this.matCrystalLensLeft.emissive.copy(this.tempWingLeftCol);
    this.matCrystalLensRight.emissiveIntensity = Math.min(1.38, lensGlowIntensity);
    this.matCrystalLensLeft.emissiveIntensity = Math.min(1.38, lensGlowIntensity);

    // Protruding 3D diamond lamp covers glow with backlit multi-color light while staying semi-transparent (~0.34)
    // so the 3 internal LEDs & reflector chamber remain faintly visible underneath!
    const coverGlowInt = Math.min(1.05, wingOpenGlow * (0.62 + spinActivity * 0.42 + audioBeat * 0.24));
    const coverOpacity = 0.22 + wingOpenGlow * 0.16; // 0.22 unlit -> 0.38 lit translucent crystal
    this.matDiamondCoverRight.emissive.copy(this.tempWingRightCol);
    this.matDiamondCoverRight.emissiveIntensity = coverGlowInt;
    this.matDiamondCoverRight.opacity = coverOpacity;
    this.matDiamondEdgeRight.color.copy(this.tempWingRightCol).lerp(this.baseStrapColor, 0.45);
    this.matDiamondEdgeRight.opacity = 0.36 + wingOpenGlow * 0.38;

    this.matDiamondCoverLeft.emissive.copy(this.tempWingLeftCol);
    this.matDiamondCoverLeft.emissiveIntensity = coverGlowInt;
    this.matDiamondCoverLeft.opacity = coverOpacity;
    this.matDiamondEdgeLeft.color.copy(this.tempWingLeftCol).lerp(this.baseStrapColor, 0.45);
    this.matDiamondEdgeLeft.opacity = 0.36 + wingOpenGlow * 0.38;

    // Per-bead chasing multi-color LEDs directly under the 3 protruding diamond peaks!
    const baseLedInt = wingOpenGlow * (1.25 + spinActivity * 0.95 + audioBeat * 0.55 + burstEnergy * 0.35);
    for (let i = 0; i < 3; i++) {
      const chaseWave = 0.72 + 0.38 * (0.5 + 0.5 * Math.sin(this.elapsed * 12.0 - i * 1.4));
      samplePalette(this.colorPhase + i * 0.85, this.rightLedMats[i].emissive);
      this.rightLedMats[i].emissiveIntensity = Math.min(2.35, baseLedInt * chaseWave);

      samplePalette(this.colorPhase + 2.2 + i * 0.85, this.leftLedMats[i].emissive);
      this.leftLedMats[i].emissiveIntensity = Math.min(2.35, baseLedInt * chaseWave);
    }

    const wingLightInt = wingOpenGlow * (0.62 + spinActivity * 0.45 + audioBeat * 0.3 + burstEnergy * 0.2);
    this.wingRightLight.color.copy(this.tempWingRightCol);
    this.wingRightLight.intensity = wingLightInt;
    this.wingLeftLight.color.copy(this.tempWingLeftCol);
    this.wingLeftLight.intensity = wingLightInt;

    this.matTurbineBlade.emissive.copy(activeColor);
    this.matTurbineBlade.emissiveIntensity = Math.min(0.45, 0.08 + coreGlow * 0.3);

    this.matGoldBlade.emissiveIntensity = 0.05 + burstEnergy * 0.1;

    this.coreBacklightMat.color.copy(activeColor);
    this.coreBacklightMat.opacity = THREE.MathUtils.clamp(coreGlow * 0.65, 0.05, 0.42);

    // Keep front coreLight gentle when Capsem is loaded so it never overexposes the pixel-art dome!
    this.coreLight.color.copy(activeColor);
    this.coreLight.intensity = this.capsemLoaded ? 0.14 + audioBeat * 0.12 : Math.min(0.85, 0.25 + coreGlow * 0.7);
    if (this.agentFinishApplied) this.coreLight.intensity *= 0.16;

    // Docked Exdream Capsem gentle glow synced to spin + audio rhythm (bloom-safe so pixel art stays razor-sharp!)
    if (this.capsemLoaded) {
      const seatLit = THREE.MathUtils.smoothstep(this.capsemInsertAnim, 0.35, 0.95);
      const rhythmicCapsemGlow =
        0.18 + seatLit * (capsemGlow * 0.52 + audioBeat * 0.38 + spinActivity * 0.3);
      this.mountedCapsem.setGlow(
        rhythmicCapsemGlow,
        phase === 'transformed' || phase === 'super_finisher_ready' || phase === 'finisher_ready'
          ? activeColor
          : this.emeraldGlowColor
      );
    }

    // Agent & transformed Heart of Impact keep the pearl strap even during the rainbow super-finisher.
    if (strapLit > 0.02) {
      const strapCol = this.agentFinishApplied
        ? this.baseStrapColor
        : phase === 'super_finisher_ready' ? activeColor : this.crimsonStrapColor;
      this.matStrap.color.copy(strapCol).lerp(this.baseStrapColor, 0.22);
      this.matStrap.emissive.copy(strapCol);
      this.matStrap.emissiveIntensity = Math.min(0.88, strapLit * (this.agentFinishApplied ? 0.22 : 0.85));
      this.matStrap.opacity = THREE.MathUtils.clamp(0.64 + strapLit * 0.2, 0.58, 0.86);
    } else {
      this.matStrap.color.setHex(0xe2eaf4);
      this.matStrap.emissive.setHex(0x000000);
      this.matStrap.emissiveIntensity = 0.0;
      this.matStrap.opacity = 0.58;
    }
  }
}
