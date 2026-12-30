import * as THREE from 'three';
import { CAPSEMS } from '../data/capsems';
import type { AudioEnergy, BeltOrientation, CapsemItem, DriverPhase } from '../types/driver';
import { BreakamDawnModel, BREAKAM_DAWN_SPECS } from './BreakamDawnModel';
import { CapsemMesh } from './CapsemMesh';
import { DualmareMesh } from './DualmareMesh';
import { EXDREAM_SPECS, ExdreamDriverModel } from './ExdreamDriverModel';
import { KnightInvokerBuckleMesh } from './KnightInvokerBuckleMesh';
import { LORD_INVOKER_SPECS, LordInvokerModel } from './LordInvokerModel';
import { NOX_DRIVER_SPECS, NoxDriverModel } from './NoxDriverModel';
import { getWingCircuitTexture } from './capsemTextures';

let softGlowTexture: THREE.CanvasTexture | null = null;
let strapEmissiveMaskTex: THREE.CanvasTexture | null = null;
let strapRibBumpTex: THREE.CanvasTexture | null = null;

function getSoftLedHaloTexture(): THREE.CanvasTexture {
  if (softGlowTexture) return softGlowTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 2, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.78)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.24)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  softGlowTexture = new THREE.CanvasTexture(canvas);
  return softGlowTexture;
}

/**
 * Generates a seamless UV light-pipe emissive mask along the entire chest strap loop.
 * u = 0.0 (left buckle socket) -> 0.5 (rear center) -> 1.0 (right buckle socket)
 * v = 0.0..1.0 across strap height (with 4 crisp longitudinal light-pipe ribs).
 */
function getStrapEmissiveMaskTexture(): THREE.CanvasTexture {
  if (strapEmissiveMaskTex) return strapEmissiveMaskTex;
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Lengthwise edge-lit light-pipe intensity: blazing bright near both buckle sockets,
  // tapering smoothly into a continuous luminous glow around the entire chest loop.
  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    const distFromEnd = Math.min(u, 1 - u); // 0 at buckle tips, 0.5 at rear center
    const nearWing = Math.exp(-Math.pow(distFromEnd / 0.17, 1.55));
    const rearGlow = 0.28 + 0.1 * Math.cos(distFromEnd * Math.PI * 2);
    const lenFactor = THREE.MathUtils.clamp(nearWing * 0.92 + rearGlow * (1 - nearWing * 0.5), 0.24, 1.0);

    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      // 4 bright longitudinal molded light-pipe channels + glowing upper/lower rim edges
      const ribCenters = [0.2, 0.4, 0.6, 0.8];
      let ribBoost = 0;
      for (const rc of ribCenters) {
        ribBoost += Math.exp(-Math.pow((v - rc) / 0.052, 2));
      }
      const edgeRim = Math.exp(-Math.pow(Math.min(v, 1 - v) / 0.06, 2)) * 0.58;
      const val = THREE.MathUtils.clamp(lenFactor * (0.34 + 0.54 * ribBoost + 0.34 * edgeRim), 0, 1);
      const byte = Math.round(val * 255);
      ctx.fillStyle = `rgb(${byte},${byte},${byte})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  strapEmissiveMaskTex = new THREE.CanvasTexture(canvas);
  strapEmissiveMaskTex.wrapS = THREE.ClampToEdgeWrapping;
  strapEmissiveMaskTex.wrapT = THREE.ClampToEdgeWrapping;
  return strapEmissiveMaskTex;
}

/**
 * Generates subtle molded longitudinal rib bump relief for the translucent frosted-white strap.
 */
function getStrapRibBumpTexture(): THREE.CanvasTexture {
  if (strapRibBumpTex) return strapRibBumpTex;
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#505050';
  ctx.fillRect(0, 0, w, h);

  const ribCenters = [0.2, 0.4, 0.6, 0.8];
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    let bump = 0.25;
    for (const rc of ribCenters) {
      bump += 0.65 * Math.exp(-Math.pow((v - rc) / 0.048, 2));
    }
    // Slight raised outer border edges
    bump += 0.3 * Math.exp(-Math.pow(Math.min(v, 1 - v) / 0.055, 2));
    const byte = Math.round(THREE.MathUtils.clamp(bump, 0, 1) * 255);
    ctx.fillStyle = `rgb(${byte},${byte},${byte})`;
    ctx.fillRect(0, y, w, 1);
  }

  strapRibBumpTex = new THREE.CanvasTexture(canvas);
  strapRibBumpTex.wrapS = THREE.RepeatWrapping;
  strapRibBumpTex.wrapT = THREE.ClampToEdgeWrapping;
  return strapRibBumpTex;
}

interface LedNode {
  coreMesh: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
}

/**
 * 1:1 PBR 3D DX Zeztz Driver (変身ベルト DXゼッツドライバー)
 *
 * Built directly from Bandai's official product gallery & instruction manual:
 * - Diagonal chest-sling orientation (~22° slant, switchable to level showcase)
 * - Sleek beveled almond/eye piano-black & metallic charcoal housing
 * - Translucent smoked-clear Buckle Cover over engraved gunmetal wing housings
 * - Signature metallic teal-cyan circular bezel around deep turbine-reflector Capsem bay
 * - 9-LED Super Illumination: 1 center bay LED + 3 left wing + 3 right wing + 2 side-strap LEDs
 * - Left & right translucent ribbed soft light-pipe strap wings + black adjustable rear harness
 * - Pop-up translucent emerald-teal Lever (upper-left) & Capsem Release Button (upper-right)
 * - Interactive rotatable 3D Capsem inside gimmickMountGroup
 */
export class DriverModel {
  public readonly root = new THREE.Group();
  public readonly beltStrapGroup = new THREE.Group();
  public readonly beltBaseGroup = new THREE.Group();
  public readonly movableCoreGroup = new THREE.Group();
  public readonly gimmickSlotGroup = new THREE.Group();
  public readonly gimmickMountGroup = new THREE.Group();

  public readonly leverHitMesh: THREE.Mesh;
  public readonly releaseHitMesh: THREE.Mesh;
  public readonly capsemMesh: CapsemMesh;
  public readonly dualmareMesh: DualmareMesh;
  public readonly knightInvokerBuckle: KnightInvokerBuckleMesh;
  public readonly exdreamModel: ExdreamDriverModel;
  public readonly noxModel: NoxDriverModel;
  public readonly lordInvokerModel: LordInvokerModel;
  public readonly breakamDawnModel: BreakamDawnModel;

  private readonly smokedCoverGroup = new THREE.Group();

  private readonly leverPivot = new THREE.Group();
  private readonly leverFinMat: THREE.MeshPhysicalMaterial;
  private readonly leverGripMat: THREE.MeshStandardMaterial;
  private readonly releaseButtonGroup = new THREE.Group();
  private readonly centerBayLed: LedNode;
  private readonly wingLeds: LedNode[] = []; // 0..2 left wing (inner->outer), 3..5 right wing (inner->outer)
  private readonly wingGlowMat: THREE.MeshBasicMaterial;
  private readonly continuousStrapMat: THREE.MeshPhysicalMaterial;
  private readonly strapEdgeGlowMat: THREE.MeshBasicMaterial;
  private readonly sideTipLedMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly turbineReflectorMat: THREE.MeshStandardMaterial;
  private readonly bezelRingMat: THREE.MeshPhysicalMaterial;

  private readonly centerPointLight: THREE.PointLight;
  private readonly leftStrapLight: THREE.PointLight;
  private readonly rightStrapLight: THREE.PointLight;

  // Rig & animation state
  private phase: DriverPhase = 'idle';
  private dualmareStep = 0;
  private activeCapsem: CapsemItem | null = null;
  private orientation: BeltOrientation = 'diagonal';
  private targetTiltZ = THREE.MathUtils.degToRad(21);
  private currentTiltZ = THREE.MathUtils.degToRad(21);

  private leverPopAmount = 0.72; // 0.72 = resting visible in idle, 1 = popped up ready
  private leverPressAnim = 0; // 0 = released, 1 = pressed down
  private releasePressAnim = 0;
  private capsemInsertAnim = 0; // 0 = outside/hidden, 1 = seated in bay
  private burstEnergy = 0;
  private elapsed = 0;
  private currentFade = 1;
  private fadeCache = new WeakMap<THREE.Material, { opacity: number; transparent: boolean }>();

  private readonly themeColor = new THREE.Color('#18d4c4');
  private readonly accentColor = new THREE.Color('#4cf8e8');
  private readonly strapColor = new THREE.Color('#18d4c4');
  private readonly amberColor = new THREE.Color('#ffbe24');
  private readonly tempColor = new THREE.Color();

  constructor() {
    // Strict modular hierarchy per kamen-rider-driver-dev
    this.root.add(this.beltStrapGroup);
    this.root.add(this.beltBaseGroup);
    this.root.add(this.movableCoreGroup);
    this.exdreamModel = new ExdreamDriverModel();
    this.root.add(this.exdreamModel.group);
    this.noxModel = new NoxDriverModel();
    this.root.add(this.noxModel.group);
    this.lordInvokerModel = new LordInvokerModel();
    this.root.add(this.lordInvokerModel.group);
    this.breakamDawnModel = new BreakamDawnModel();
    this.root.add(this.breakamDawnModel.group);

    this.gimmickSlotGroup.position.set(0, 0, 0.34);
    this.gimmickSlotGroup.add(this.gimmickMountGroup);
    this.movableCoreGroup.add(this.gimmickSlotGroup);

    // Calibrated CSM/DX PBR Materials (Bloom threshold = 0.88)
    // Rich studio piano-black & charcoal with crisp clearcoat so bevels pop cleanly off the backdrop
    const pianoBlackMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a202d,
      roughness: 0.16,
      metalness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    const charcoalShellMat = new THREE.MeshPhysicalMaterial({
      color: 0x2d3648,
      roughness: 0.26,
      metalness: 0.44,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
    });

    const matteGrooveMat = new THREE.MeshPhysicalMaterial({
      color: 0x101319,
      roughness: 0.78,
      metalness: 0.05,
      clearcoat: 0,
    });

    const gunmetalPlateMat = new THREE.MeshPhysicalMaterial({
      color: 0x768499,
      map: getWingCircuitTexture(),
      roughness: 0.28,
      metalness: 0.68,
      clearcoat: 0.45,
    });

    this.bezelRingMat = new THREE.MeshPhysicalMaterial({
      color: 0x14b4a6,
      roughness: 0.24,
      metalness: 0.42,
      clearcoat: 0.78,
      emissive: new THREE.Color(0x0c7870),
      emissiveIntensity: 0.18,
    });

    // =========================================================================
    // 1. MAIN ALMOND / EYE-SHAPED BUCKLE CHASSIS (beltBaseGroup)
    // =========================================================================
    const mainChassisShape = this.createAlmondShape(3.62, 1.56, 1.44);
    const mainChassisGeo = new THREE.ExtrudeGeometry(mainChassisShape, {
      depth: 0.78,
      bevelEnabled: true,
      bevelThickness: 0.18,
      bevelSize: 0.14,
      bevelSegments: 5,
      curveSegments: 36,
    });
    mainChassisGeo.center();
    const mainChassis = new THREE.Mesh(mainChassisGeo, pianoBlackMat);
    mainChassis.position.z = -0.22;
    mainChassis.castShadow = true;
    mainChassis.receiveShadow = true;
    this.beltBaseGroup.add(mainChassis);

    // Sculpted rear casing shell (gives realistic depth when orbited to 45° / side)
    const rearHousingShape = this.createAlmondShape(3.38, 1.42, 1.32);
    const rearHousingGeo = new THREE.ExtrudeGeometry(rearHousingShape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 4,
      curveSegments: 28,
    });
    rearHousingGeo.center();
    const rearHousing = new THREE.Mesh(rearHousingGeo, charcoalShellMat);
    rearHousing.position.z = -0.74;
    this.beltBaseGroup.add(rearHousing);

    // Recessed inner wing mechanical plates (engraved gunmetal under smoked cover)
    const innerWingShape = this.createAlmondShape(3.42, 1.3, 1.24);
    const innerWingGeo = new THREE.ExtrudeGeometry(innerWingShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 3,
      curveSegments: 32,
    });
    innerWingGeo.center();
    const innerWingMesh = new THREE.Mesh(innerWingGeo, gunmetalPlateMat);
    innerWingMesh.position.z = 0.2;
    this.beltBaseGroup.add(innerWingMesh);

    // Recessed dark groove channels flanking the LED domes
    for (const side of [-1, 1]) {
      const channelShape = new THREE.Shape();
      channelShape.moveTo(side * 1.18, 0.56);
      channelShape.quadraticCurveTo(side * 2.35, 0.44, side * 3.16, 0.08);
      channelShape.quadraticCurveTo(side * 3.24, 0, side * 3.16, -0.08);
      channelShape.quadraticCurveTo(side * 2.35, -0.44, side * 1.18, -0.56);
      channelShape.closePath();

      const channelGeo = new THREE.ExtrudeGeometry(channelShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 2,
      });
      const channelMesh = new THREE.Mesh(channelGeo, matteGrooveMat);
      channelMesh.position.z = 0.28;
      this.beltBaseGroup.add(channelMesh);
    }

    // =========================================================================
    // 2. CENTRAL CAPSEM BAY + TEAL-CYAN BEZEL + TURBINE REFLECTOR + 3 PINS
    // =========================================================================
    // Outer black collar framing central bay
    const outerCollar = new THREE.Mesh(
      new THREE.TorusGeometry(1.26, 0.15, 20, 64),
      pianoBlackMat
    );
    outerCollar.position.z = 0.36;
    this.beltBaseGroup.add(outerCollar);

    // Signature metallic Teal-Cyan Ring (distinctive DX Zeztz accent!)
    const tealBezel = new THREE.Mesh(
      new THREE.TorusGeometry(1.13, 0.068, 18, 64),
      this.bezelRingMat
    );
    tealBezel.position.z = 0.48;
    this.beltBaseGroup.add(tealBezel);

    // Deep recessed dark circular bay cylinder
    const bayWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.02, 0.72, 48, 1, true),
      matteGrooveMat
    );
    bayWall.rotation.x = Math.PI / 2;
    bayWall.position.z = 0.08;
    this.beltBaseGroup.add(bayWall);

    const bayBack = new THREE.Mesh(new THREE.CircleGeometry(1.03, 48), matteGrooveMat);
    bayBack.position.z = -0.26;
    this.beltBaseGroup.add(bayBack);

    // Radial turbine reflector blades inside central bay (visible in Bandai slide 2!)
    this.turbineReflectorMat = new THREE.MeshStandardMaterial({
      color: 0x627082,
      metalness: 0.85,
      roughness: 0.22,
      emissive: new THREE.Color(0x18d4c4),
      emissiveIntensity: 0.15,
    });
    const turbineRing = new THREE.Group();
    turbineRing.position.z = -0.21;
    const bladeGeo = new THREE.BoxGeometry(0.32, 0.048, 0.04);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, this.turbineReflectorMat);
      blade.position.set(Math.cos(ang) * 0.42, Math.sin(ang) * 0.42, 0);
      blade.rotation.z = ang + 0.25;
      turbineRing.add(blade);
    }
    const innerReflectorRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.032, 10, 48),
      this.turbineReflectorMat
    );
    turbineRing.add(innerReflectorRim);
    this.beltBaseGroup.add(turbineRing);

    // 3 rectangular pin-reader contacts at bottom of central bay
    const pinMat = new THREE.MeshPhysicalMaterial({
      color: 0x262d38,
      metalness: 0.72,
      roughness: 0.3,
    });
    for (let p = -1; p <= 1; p++) {
      const pinHousing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), pinMat);
      pinHousing.position.set(p * 0.22, -0.78, -0.02);
      this.beltBaseGroup.add(pinHousing);
    }

    // LED #1: Central Bay Emitter Dome
    this.centerBayLed = this.createLedNode(0.22, 0.65);
    this.centerBayLed.coreMesh.position.set(0, 0, -0.17);
    this.centerBayLed.haloMesh.position.set(0, 0, -0.12);
    this.beltBaseGroup.add(this.centerBayLed.coreMesh, this.centerBayLed.haloMesh);

    // =========================================================================
    // 3. 6 FRONT WING LED DOMES (LED #2-#4 LEFT, LED #5-#7 RIGHT)
    // =========================================================================
    const leftPositions: [number, number, number][] = [
      [-1.58, -0.02, 0.36],
      [-2.14, -0.02, 0.35],
      [-2.7, -0.02, 0.34],
    ];
    const rightPositions: [number, number, number][] = [
      [1.58, 0.02, 0.36],
      [2.14, 0.02, 0.35],
      [2.7, 0.02, 0.34],
    ];

    for (const [lx, ly, lz] of [...leftPositions, ...rightPositions]) {
      const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.21, 0.028, 10, 24),
        charcoalShellMat
      );
      bezel.position.set(lx, ly, lz - 0.01);
      this.beltBaseGroup.add(bezel);

      const led = this.createLedNode(0.17, 0.86);
      led.coreMesh.position.set(lx, ly, lz);
      led.haloMesh.position.set(lx, ly, lz + 0.06);
      this.beltBaseGroup.add(led.coreMesh, led.haloMesh);
      this.wingLeds.push(led);
    }

    // Soft wedge reflector diffusion sheet behind smoked cover (matches Bandai's luminous wing gradient!)
    this.wingGlowMat = new THREE.MeshBasicMaterial({
      color: 0x18d4c4,
      map: getSoftLedHaloTexture(),
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const side of [-1, 1]) {
      const wedgeGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 1.48), this.wingGlowMat);
      wedgeGlow.position.set(side * 2.18, 0, 0.38);
      this.beltBaseGroup.add(wedgeGlow);
    }

    // =========================================================================
    // 4. TRANSLUCENT SMOKED-CLEAR BUCKLE COVER (バックルカバー, ZERO Z-FIGHTING!)
    // =========================================================================
    const smokedCoverMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a202c,
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });

    for (const side of [-1, 1]) {
      const wingCoverShape = new THREE.Shape();
      wingCoverShape.moveTo(side * 1.08, 0.96);
      wingCoverShape.quadraticCurveTo(side * 2.45, 0.78, side * 3.55, 0.16);
      wingCoverShape.quadraticCurveTo(side * 3.74, 0, side * 3.55, -0.16);
      wingCoverShape.quadraticCurveTo(side * 2.45, -0.78, side * 1.08, -0.96);
      wingCoverShape.absarc(0, 0, 1.32, side === 1 ? -0.82 : Math.PI + 0.82, side === 1 ? 0.82 : Math.PI - 0.82, side === -1);

      const coverGeo = new THREE.ExtrudeGeometry(wingCoverShape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 3,
        curveSegments: 24,
      });
      const coverMesh = new THREE.Mesh(coverGeo, smokedCoverMat);
      // >= 0.08 Z clearance over wing LED domes & inner plate
      coverMesh.position.z = 0.48;
      this.smokedCoverGroup.add(coverMesh);
    }
    this.beltBaseGroup.add(this.smokedCoverGroup);

    // DX Knight Invoker Buckle (replaces smoked cover when Erase / Void Capsem is loaded)
    this.knightInvokerBuckle = new KnightInvokerBuckleMesh();
    this.beltBaseGroup.add(this.knightInvokerBuckle.group);

    // Upper-Right Capsem Release Button (カプセム取り外しボタン — ~1 o'clock on top crown rim)
    const releaseMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b4454,
      roughness: 0.28,
      metalness: 0.56,
      clearcoat: 0.7,
    });
    const releaseTabShape = new THREE.Shape();
    releaseTabShape.moveTo(-0.28, -0.06);
    releaseTabShape.quadraticCurveTo(-0.26, 0.12, -0.1, 0.13);
    releaseTabShape.lineTo(0.16, 0.11);
    releaseTabShape.quadraticCurveTo(0.3, 0.09, 0.28, -0.06);
    releaseTabShape.closePath();
    const releaseTabGeo = new THREE.ExtrudeGeometry(releaseTabShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.025,
      bevelSegments: 3,
      curveSegments: 16,
    });
    releaseTabGeo.center();

    this.releaseButtonGroup.position.set(1.08, 1.28, 0.04);
    this.releaseButtonGroup.rotation.z = -0.34;
    const releaseTabMesh = new THREE.Mesh(releaseTabGeo, releaseMat);
    this.releaseButtonGroup.add(releaseTabMesh);

    // Subtle machined grip line on top of release button
    const releaseRidgeMat = new THREE.MeshStandardMaterial({
      color: 0x76859b,
      roughness: 0.32,
      metalness: 0.65,
    });
    for (let g = -1; g <= 1; g++) {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.28), releaseRidgeMat);
      ridge.position.set(g * 0.11, 0.1, 0);
      this.releaseButtonGroup.add(ridge);
    }
    this.beltBaseGroup.add(this.releaseButtonGroup);

    this.releaseHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.56, 0.76),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.releaseHitMesh.position.copy(this.releaseButtonGroup.position);
    this.releaseHitMesh.rotation.copy(this.releaseButtonGroup.rotation);
    this.releaseHitMesh.userData.interactive = 'release';
    this.beltBaseGroup.add(this.releaseHitMesh);

    // =========================================================================
    // 5. 1:1 POP-UP TRANSLUCENT EMERALD-TEAL FINISHER LEVER (レバー / 必杀按钮)
    //    Sculpted 1:1 from user's official product reference photo:
    //    - Sleek dark curved shoulder hinge cowl seamlessly blending into upper-left collar
    //    - Translucent emerald-teal swept fin with a CONCAVE outer top-left edge
    //    - Flared, sharp, pointed horizontal-left tip with crisp notched underside overhang
    //    - Thickened bright translucent outer rim + 4 diagonal transverse structural ribs
    //    - Pressing depresses the outer left tip cleanly inward toward the housing
    // =========================================================================
    // Dark contoured shoulder hinge cowl (blends central bay collar into lever root)
    const hingeHoodMat = new THREE.MeshPhysicalMaterial({
      color: 0x12161f,
      roughness: 0.24,
      metalness: 0.32,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
    });
    const hingeCowlShape = new THREE.Shape();
    hingeCowlShape.moveTo(0.28, -0.26);
    hingeCowlShape.quadraticCurveTo(0.18, 0.18, -0.14, 0.24);
    hingeCowlShape.quadraticCurveTo(-0.36, 0.22, -0.44, 0.04);
    hingeCowlShape.quadraticCurveTo(-0.24, -0.14, 0.06, -0.3);
    hingeCowlShape.closePath();
    const hingeCowlGeo = new THREE.ExtrudeGeometry(hingeCowlShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.045,
      bevelSegments: 4,
      curveSegments: 20,
    });
    hingeCowlGeo.translate(0, 0, -0.22);
    const hingeHood = new THREE.Mesh(hingeCowlGeo, hingeHoodMat);
    hingeHood.position.set(-0.98, 1.46, 0.08);
    this.beltBaseGroup.add(hingeHood);

    // Recessed dark slot channel hugging the upper-left outer rim underneath the fin
    const slotCollarShape = new THREE.Shape();
    slotCollarShape.moveTo(0.04, 0.02);
    slotCollarShape.quadraticCurveTo(-0.62, -0.14, -1.36, -0.46);
    slotCollarShape.lineTo(-1.28, -0.62);
    slotCollarShape.quadraticCurveTo(-0.56, -0.32, 0.1, -0.18);
    slotCollarShape.closePath();
    const slotCollarGeo = new THREE.ExtrudeGeometry(slotCollarShape, {
      depth: 0.38,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    slotCollarGeo.translate(0, 0, -0.19);
    const slotCollar = new THREE.Mesh(slotCollarGeo, matteGrooveMat);
    slotCollar.position.set(-1.08, 1.48, 0.08);
    this.beltBaseGroup.add(slotCollar);

    // Lever pivot anchored inside the upper-left shoulder hinge cowl (-1.08, 1.48)
    // Local blade sweeps left (-X) with a graceful CONCAVE upper edge flaring to a sharp tip!
    this.leverPivot.position.set(-1.08, 1.48, 0.1);
    this.movableCoreGroup.add(this.leverPivot);

    // 1:1 silhouette matched directly to user's reference photo:
    // - Emerges from hinge root at (0.06, 0.17)
    // - Top edge sweeps left-down in a crisp CONCAVE arc through (-0.86, -0.05)
    // - Flares outward to the sharp pointed swept-left tip at (-1.78, 0.10)
    // - Crisp narrow beveled nose -> slightly arched underside overhang returning
    //   into the upper-left black housing shoulder at (-1.12, -0.27) -> hinge root
    const leverShape = new THREE.Shape();
    leverShape.moveTo(0.06, 0.17);
    leverShape.bezierCurveTo(-0.34, 0.04, -0.86, -0.06, -1.36, 0.01); // crisp concave upper sweep
    leverShape.quadraticCurveTo(-1.60, 0.05, -1.78, 0.10); // sharp outward-flaring tip crest
    leverShape.quadraticCurveTo(-1.82, 0.05, -1.71, -0.03); // crisp pointed tip nose
    leverShape.bezierCurveTo(-1.52, -0.14, -1.30, -0.18, -1.12, -0.27); // notched underside overhang
    leverShape.quadraticCurveTo(-0.58, -0.22, 0.04, -0.12); // hugs black shoulder back into hinge
    leverShape.closePath();

    const leverGeo = new THREE.ExtrudeGeometry(leverShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.024,
      bevelSegments: 4,
      curveSegments: 36,
    });
    leverGeo.translate(0, 0, -0.12);

    this.leverFinMat = new THREE.MeshPhysicalMaterial({
      color: 0x0ab48e,
      emissive: new THREE.Color(0x065c4a),
      emissiveIntensity: 0.16,
      roughness: 0.1,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.56,
    });
    const leverFin = new THREE.Mesh(leverGeo, this.leverFinMat);
    this.leverPivot.add(leverFin);

    // Crisp translucent emerald-cyan internal structural ribs & outer rim refraction highlights
    this.leverGripMat = new THREE.MeshStandardMaterial({
      color: 0x52f2d2,
      emissive: new THREE.Color(0x0fb896),
      emissiveIntensity: 0.36,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.82,
    });

    // 4 diagonal transverse internal structural ribs strictly inside the clear fin Z-envelope (zero bevel poke-through!)
    const ribConfigs: { pts: [number, number][]; radius: number }[] = [
      { pts: [[-0.24, -0.12], [-0.30, -0.02], [-0.38, 0.06]], radius: 0.015 },
      { pts: [[-0.54, -0.17], [-0.64, -0.08], [-0.76, -0.02]], radius: 0.016 },
      { pts: [[-0.86, -0.21], [-1.00, -0.11], [-1.16, -0.01]], radius: 0.016 },
      { pts: [[-1.14, -0.22], [-1.36, -0.10], [-1.58, 0.04]], radius: 0.014 },
    ];
    for (const rc of ribConfigs) {
      const curve = new THREE.CatmullRomCurve3(
        rc.pts.map(([x, y]) => new THREE.Vector3(x, y, 0))
      );
      const ribGeo = new THREE.TubeGeometry(curve, 16, rc.radius, 6, false);
      ribGeo.scale(1, 1, 5.4); // stays cleanly inside ±0.12 clear resin core
      const ribMesh = new THREE.Mesh(ribGeo, this.leverGripMat);
      this.leverPivot.add(ribMesh);
    }

    // Thickened bright translucent rim tracing the entire concave pressing edge & sharp tip
    const edgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.03, 0.16, 0),
      new THREE.Vector3(-0.42, 0.02, 0),
      new THREE.Vector3(-0.92, -0.04, 0),
      new THREE.Vector3(-1.42, 0.02, 0),
      new THREE.Vector3(-1.76, 0.09, 0),
    ]);
    const edgeRimGeo = new THREE.TubeGeometry(edgeCurve, 28, 0.02, 8, false);
    edgeRimGeo.scale(1, 1, 5.0);
    const edgeRimMesh = new THREE.Mesh(edgeRimGeo, this.leverGripMat);
    this.leverPivot.add(edgeRimMesh);

    // Subtle secondary rim along the underside overhang notch for crisp clear-plastic edge refraction
    const underCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.72, -0.02, 0),
      new THREE.Vector3(-1.40, -0.15, 0),
      new THREE.Vector3(-1.12, -0.25, 0),
    ]);
    const underRimGeo = new THREE.TubeGeometry(underCurve, 16, 0.015, 6, false);
    underRimGeo.scale(1, 1, 4.8);
    const underRimMesh = new THREE.Mesh(underRimGeo, this.leverGripMat);
    this.leverPivot.add(underRimMesh);

    // Generous invisible raycast hit-box centered over the swept pressable fin
    this.leverHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.15, 0.88, 0.9),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.leverHitMesh.position.set(-0.94, -0.05, 0.02);
    this.leverHitMesh.userData.interactive = 'lever';
    this.leverPivot.add(this.leverHitMesh);

    // =========================================================================
    // 6. SEAMLESS TRANSLUCENT FROSTED-WHITE CHEST STRAP LOOP (beltStrapGroup)
    //    Continuous single-piece ribbed light-pipe loop plugging straight into
    //    both left and right buckle housing sockets — zero gaps, zero step joints,
    //    and full-loop illumination during transformation!
    // =========================================================================
    // Left & right sculpted buckle end-socket collars where the strap emerges cleanly
    for (const side of [-1, 1]) {
      const socketCollar = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 1.26, 0.68),
        charcoalShellMat
      );
      socketCollar.position.set(side * 3.16, 0, -0.22);
      socketCollar.rotation.y = -side * 0.18;
      this.beltBaseGroup.add(socketCollar);

      // LED #8 & #9: Side-tip outward-firing emitters recessed inside buckle sockets (zero overhang)
      const tipLedMat = new THREE.MeshStandardMaterial({
        color: 0xeef6ff,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0,
        roughness: 0.16,
      });
      this.sideTipLedMaterials.push(tipLedMat);

      const tipLed = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.22), tipLedMat);
      tipLed.position.set(side * 3.04, 0, -0.22);
      tipLed.rotation.y = -side * 0.18;
      this.beltBaseGroup.add(tipLed);
    }

    // Smooth closed-arc chest-hugging spline: starts deep INSIDE left buckle socket,
    // sweeps naturally around wearer's chest & back, and plugs deep INSIDE right buckle socket.
    const strapPoints = [
      new THREE.Vector3(-2.52, 0.0, -0.26), // deep inside left socket (no pinch!)
      new THREE.Vector3(-3.48, 0.0, -0.32), // left translucent wing emergence
      new THREE.Vector3(-4.58, 0.02, -0.86), // wrapping softly around chest side
      new THREE.Vector3(-5.18, 0.06, -1.98), // outer left curve
      new THREE.Vector3(-4.68, 0.12, -3.55), // back-left shoulder arc
      new THREE.Vector3(-2.85, 0.16, -4.78), // rear left
      new THREE.Vector3(0.0, 0.18, -5.18),   // rear center
      new THREE.Vector3(2.85, 0.16, -4.78),  // rear right
      new THREE.Vector3(4.68, 0.12, -3.55),  // back-right shoulder arc
      new THREE.Vector3(5.18, 0.06, -1.98),  // outer right curve
      new THREE.Vector3(4.58, 0.02, -0.86),  // wrapping softly around chest side
      new THREE.Vector3(3.48, 0.0, -0.32),   // right translucent wing emergence
      new THREE.Vector3(2.52, 0.0, -0.26),   // deep inside right socket (no pinch!)
    ];
    const strapCurve = new THREE.CatmullRomCurve3(strapPoints, false, 'centripetal', 0.4);

    // Build custom flat ergonomic ribbed light-pipe ribbon geometry with exact (u, v) UVs
    const strapGeo = this.createRibbonBandGeometry(strapCurve, 128, 0.56, 0.15, 4);
    const strapGlowMask = getStrapEmissiveMaskTexture();
    const strapBump = getStrapRibBumpTexture();

    this.continuousStrapMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2eaf4, // authentic frosted milky translucent white unlit
      roughness: 0.28,
      metalness: 0.03,
      clearcoat: 0.86,
      clearcoatRoughness: 0.14,
      bumpMap: strapBump,
      bumpScale: 0.032,
      emissive: new THREE.Color(0x000000),
      emissiveMap: strapGlowMask,
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
    });
    const continuousStrapMesh = new THREE.Mesh(strapGeo, this.continuousStrapMat);
    this.beltStrapGroup.add(continuousStrapMesh);

    // Thin additive edge-lit core layer slightly wrapped around the strap for crisp volumetric glow during henshin
    const strapCoreGeo = this.createRibbonBandGeometry(strapCurve, 96, 0.585, 0.175, 0);
    this.strapEdgeGlowMat = new THREE.MeshBasicMaterial({
      color: 0x18d4c4,
      alphaMap: strapGlowMask,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const strapCoreGlow = new THREE.Mesh(strapCoreGeo, this.strapEdgeGlowMat);
    this.beltStrapGroup.add(strapCoreGlow);

    // Rear hardware: length adjuster (ベルト留め) & breakaway safety clasp (ジョイント部分)
    // Uses exact orthonormal Frenet-like frame matching createRibbonBandGeometry so zero slivers/clipping!
    const claspMat = new THREE.MeshPhysicalMaterial({
      color: 0x262e3d,
      roughness: 0.34,
      metalness: 0.48,
      clearcoat: 0.45,
    });
    const hwUp = new THREE.Vector3(0, 1, 0);
    const hwNormal = new THREE.Vector3();
    const hwBinormal = new THREE.Vector3();
    const hwBasis = new THREE.Matrix4();
    const attachHardwareAt = (t: number, width: number, height: number, depth: number, mat: THREE.Material) => {
      const pt = strapCurve.getPointAt(t);
      const tan = strapCurve.getTangentAt(t).normalize();
      hwNormal.crossVectors(hwUp, tan).normalize();
      hwBinormal.crossVectors(tan, hwNormal).normalize();
      hwBasis.makeBasis(tan, hwBinormal, hwNormal);

      const hw = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
      hw.position.copy(pt);
      hw.quaternion.setFromRotationMatrix(hwBasis);
      this.beltStrapGroup.add(hw);
    };

    attachHardwareAt(0.36, 0.68, 1.18, 0.34, charcoalShellMat);
    attachHardwareAt(0.62, 0.96, 1.22, 0.36, claspMat);

    // =========================================================================
    // 7. 3D CAPSEM & DX DUALMARE WINGED ATTACHMENT (inside gimmickMountGroup)
    // =========================================================================
    this.capsemMesh = new CapsemMesh(CAPSEMS[0]);
    this.capsemMesh.group.visible = false;
    this.gimmickMountGroup.add(this.capsemMesh.group);

    this.dualmareMesh = new DualmareMesh(CAPSEMS.find((c) => c.modelType === 'dualmare') ?? CAPSEMS[0]);
    this.dualmareMesh.group.visible = false;
    this.gimmickMountGroup.add(this.dualmareMesh.group);

    // =========================================================================
    // 8. DYNAMIC 9-LED POINT LIGHTS (illuminate surroundings & translucent straps)
    // =========================================================================
    this.centerPointLight = new THREE.PointLight(0x18d4c4, 0.65, 10, 1.8);
    this.centerPointLight.position.set(0, 0.3, 2.35);
    this.root.add(this.centerPointLight);

    this.leftStrapLight = new THREE.PointLight(0xff2438, 0, 7.5, 1.8);
    this.leftStrapLight.position.set(-4.1, 0, 0.6);
    this.root.add(this.leftStrapLight);

    this.rightStrapLight = new THREE.PointLight(0xff2438, 0, 7.5, 1.8);
    this.rightStrapLight.position.set(4.1, 0, 0.6);
    this.root.add(this.rightStrapLight);

    // Initialize diagonal chest-sling angle
    this.root.rotation.z = this.currentTiltZ;
  }

  /**
   * Builds a smooth, continuous, flat ergonomic ribbon band with optional longitudinal
   * molded light-pipe ribs swept cleanly along a 3D CatmullRomCurve3.
   */
  private createRibbonBandGeometry(
    curve: THREE.CatmullRomCurve3,
    lengthSegments: number,
    halfHeight: number,
    thickness: number,
    ribCount: number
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

    // Closed rounded-rectangle cross section around (binormal = height, normal = thickness)
    const profile: { x: number; y: number; v: number }[] = [];
    for (let j = 0; j <= profileSegments; j++) {
      const theta = (j / profileSegments) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      // Superellipse squaring gives a sleek flat strap cross-section with soft rounded edges
      const yVal = Math.sign(sinT) * Math.pow(Math.abs(sinT), 0.36) * halfHeight;
      let xVal = Math.sign(cosT) * Math.pow(Math.abs(cosT), 0.45) * (thickness * 0.5);

      // Add subtle longitudinal molded light-pipe ribs on both outer & inner faces
      if (ribCount > 0 && Math.abs(cosT) > 0.22) {
        const vNorm = (yVal / halfHeight) * 0.5 + 0.5;
        let ribHeight = 0;
        for (let r = 0; r < ribCount; r++) {
          const rc = (r + 1) / (ribCount + 1);
          ribHeight += Math.exp(-Math.pow((vNorm - rc) / 0.055, 2));
        }
        xVal += Math.sign(cosT) * ribHeight * 0.028;
      }

      const vUv = (yVal / halfHeight) * 0.5 + 0.5;
      profile.push({ x: xVal, y: yVal, v: THREE.MathUtils.clamp(vUv, 0, 1) });
    }

    for (let i = 0; i <= lengthSegments; i++) {
      const u = i / lengthSegments;
      curve.getPointAt(u, pt);
      curve.getTangentAt(u, tangent).normalize();
      normal.crossVectors(worldUp, tangent).normalize();
      binormal.crossVectors(tangent, normal).normalize();

      // Slight graceful taper at the back of the chest sling (1.0 near buckle wings -> 0.84 behind back)
      const endDist = Math.min(u, 1 - u);
      const taper = THREE.MathUtils.lerp(1.06, 0.84, Math.min(1, endDist / 0.28));

      for (let j = 0; j <= profileSegments; j++) {
        const p = profile[j];
        const vx = pt.x + normal.x * p.x + binormal.x * p.y * taper;
        const vy = pt.y + normal.y * p.x + binormal.y * p.y * taper;
        const vz = pt.z + normal.z * p.x + binormal.z * p.y * taper;
        positions.push(vx, vy, vz);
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
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private createAlmondShape(halfW: number, centerH: number, shoulderH: number): THREE.Shape {
    const s = new THREE.Shape();
    s.moveTo(-halfW, 0);
    s.bezierCurveTo(-halfW * 0.96, shoulderH * 0.46, -1.45, centerH, 0, centerH);
    s.bezierCurveTo(1.45, centerH, halfW * 0.96, shoulderH * 0.46, halfW, 0);
    s.bezierCurveTo(halfW * 0.96, -shoulderH * 0.46, 1.45, -centerH, 0, -centerH);
    s.bezierCurveTo(-1.45, -centerH, -halfW * 0.96, -shoulderH * 0.46, -halfW, 0);
    s.closePath();
    return s;
  }

  private createLedNode(coreRadius: number, haloRadius: number): LedNode {
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xeaf4ff,
      emissive: new THREE.Color(0x18d4c4),
      emissiveIntensity: 0.4,
      roughness: 0.16,
      metalness: 0.05,
    });
    const coreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(coreRadius, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      coreMat
    );
    coreMesh.rotation.x = Math.PI / 2;

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x18d4c4,
      map: getSoftLedHaloTexture(),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const haloMesh = new THREE.Mesh(new THREE.PlaneGeometry(haloRadius * 2, haloRadius * 2), haloMat);

    return { coreMesh, coreMat, haloMesh, haloMat };
  }

  public setOrientation(mode: BeltOrientation): void {
    this.orientation = mode;
    this.updateTargetTilt();
  }

  private updateTargetTilt(): void {
    if (this.orientation === 'level') {
      this.targetTiltZ = 0;
    } else {
      this.targetTiltZ = this.isExdreamActive()
        ? THREE.MathUtils.degToRad(EXDREAM_SPECS.tiltDeg)
        : this.isNoxActive()
          ? THREE.MathUtils.degToRad(NOX_DRIVER_SPECS.tiltDeg)
          : this.isLordInvokerActive()
            ? THREE.MathUtils.degToRad(LORD_INVOKER_SPECS.tiltDeg)
            : this.isBreakamDawnActive()
              ? THREE.MathUtils.degToRad(BREAKAM_DAWN_SPECS.tiltDeg)
              : THREE.MathUtils.degToRad(21);
    }
  }

  public getOrientation(): BeltOrientation {
    return this.orientation;
  }

  public getTiltZ(): number {
    return this.currentTiltZ;
  }

  public isDualmareActive(): boolean {
    return this.activeCapsem?.modelType === 'dualmare';
  }

  public canSpinDualmare(): boolean {
    return this.isDualmareActive() && this.phase === 'transformed';
  }

  public isExdreamActive(): boolean {
    return this.activeCapsem?.modelType === 'exdream';
  }

  public isNoxActive(): boolean {
    return this.activeCapsem?.modelType === 'nox';
  }

  public isKnightInvokerActive(): boolean {
    return this.activeCapsem?.modelType === 'knight_invoker';
  }

  public isLordInvokerActive(): boolean {
    return this.activeCapsem?.modelType === 'lord_invoker';
  }

  public isBreakamDawnActive(): boolean {
    return this.activeCapsem?.modelType === 'breakam_dawn';
  }

  public setState(phase: DriverPhase, capsem: CapsemItem | null, chargeStep = 0): void {
    const prevCapsemId = this.activeCapsem?.id ?? null;
    const prevWasDualmare = this.activeCapsem?.modelType === 'dualmare';
    const prevWasExdream = this.activeCapsem?.modelType === 'exdream';
    const prevWasNox = this.activeCapsem?.modelType === 'nox';
    const prevWasLord = this.activeCapsem?.modelType === 'lord_invoker';
    const prevWasDawn = this.activeCapsem?.modelType === 'breakam_dawn';
    const releasing = this.phase === 'finisher_ready' && phase === 'transformed' && prevCapsemId === capsem?.id;
    this.dualmareStep = capsem?.modelType === 'dualmare' ? (releasing ? 3 : chargeStep) : 0;
    this.phase = phase;
    this.activeCapsem = capsem;
    if (this.isDualmareActive()) this.leverPressAnim = 0;

    const isExdream = capsem?.modelType === 'exdream';
    const isNox = capsem?.modelType === 'nox';
    const isKnight = capsem?.modelType === 'knight_invoker';
    const isLord = capsem?.modelType === 'lord_invoker';
    const isDawn = capsem?.modelType === 'breakam_dawn';
    const isStandaloneRig = isExdream || isNox || isLord || isDawn;

    if (prevWasExdream && !isExdream) this.exdreamModel.setCapsemLoaded(false, true);
    if (prevWasNox && !isNox) this.noxModel.applyCapsem(null, 'idle', true);
    if (prevWasLord && !isLord) this.lordInvokerModel.applyCapsem(null, 'idle', true);
    if (prevWasDawn && !isDawn) this.breakamDawnModel.applyCapsem(null, 'idle', true);

    this.exdreamModel.group.visible = isExdream;
    this.noxModel.group.visible = isNox;
    this.lordInvokerModel.group.visible = isLord;
    this.breakamDawnModel.group.visible = isDawn;
    this.beltStrapGroup.visible = !isStandaloneRig;
    this.beltBaseGroup.visible = !isStandaloneRig;
    this.movableCoreGroup.visible = !isStandaloneRig;
    this.smokedCoverGroup.visible = !isKnight;
    this.knightInvokerBuckle.group.visible = isKnight;
    this.updateTargetTilt();

    if (capsem) {
      if (isLord) {
        this.capsemMesh.group.visible = false;
        this.dualmareMesh.group.visible = false;
        this.themeColor.set(capsem.ledColor);
        this.accentColor.set(capsem.accentColor);
        this.strapColor.set(capsem.strapGlowColor);
        const instantSeat = phase !== 'inserted' && prevCapsemId !== capsem.id;
        this.lordInvokerModel.applyCapsem(capsem, phase, instantSeat);
        return;
      }
      if (isDawn) {
        this.capsemMesh.group.visible = false;
        this.dualmareMesh.group.visible = false;
        this.themeColor.set(capsem.ledColor);
        this.accentColor.set(capsem.accentColor);
        this.strapColor.set(capsem.strapGlowColor);
        const instantSeat = phase !== 'inserted' && prevCapsemId !== capsem.id;
        this.breakamDawnModel.applyCapsem(capsem, phase, instantSeat);
        return;
      }
      if (isNox) {
        this.capsemMesh.group.visible = false;
        this.dualmareMesh.group.visible = false;
        this.themeColor.set(capsem.ledColor);
        this.accentColor.set(capsem.accentColor);
        this.strapColor.set(capsem.strapGlowColor);
        const instantSeat = phase !== 'inserted' && prevCapsemId !== capsem.id;
        this.noxModel.applyCapsem(capsem, phase, instantSeat);
        return;
      }
      if (isExdream) {
        this.capsemMesh.group.visible = false;
        this.dualmareMesh.group.visible = false;
        this.themeColor.set(capsem.ledColor);
        this.accentColor.set(capsem.accentColor);
        this.strapColor.set(capsem.strapGlowColor);
        const instantSeat = phase !== 'inserted' && prevCapsemId !== capsem.id;
        this.exdreamModel.setMountedCapsem(capsem, phase);
        this.exdreamModel.setCapsemLoaded(true, instantSeat);
        if (prevCapsemId !== capsem.id && !prevWasExdream) {
          this.exdreamModel.addSpinImpulse(-11.0);
        }
        return;
      }

      const isDualmare = capsem.modelType === 'dualmare';
      if (isDualmare) {
        this.dualmareMesh.applyCapsem(capsem);
        this.dualmareMesh.group.visible = true;
        this.capsemMesh.group.visible = false;
      } else {
        this.capsemMesh.applyCapsem(capsem);
        this.capsemMesh.group.visible = true;
        this.dualmareMesh.group.visible = false;
      }
      this.themeColor.set(capsem.ledColor);
      this.accentColor.set(capsem.accentColor);
      this.strapColor.set(capsem.strapGlowColor);
      if (prevCapsemId !== capsem.id) {
        if (isDualmare && prevWasDualmare) {
          // Switching between Catastrom <-> Orderm modes rotates the central dial in-place!
          this.dualmareMesh.addSpinImpulse(-15.0);
        } else if (phase !== 'inserted') {
          // Restoring an already-armed/transformed state (e.g. after remount/HMR): seat immediately!
          this.capsemInsertAnim = 1.0;
          if (isDualmare) {
            this.dualmareMesh.setWingDeployProgress(1.0);
          }
        } else {
          this.capsemInsertAnim = 0.0;
          if (isDualmare) {
            this.dualmareMesh.resetFolded();
            this.dualmareMesh.addSpinImpulse(-9.5);
          } else {
            this.capsemMesh.addSpinImpulse(-6.8);
          }
        }
      }
    } else {
      this.themeColor.set('#18d4c4');
      this.accentColor.set('#4cf8e8');
      this.strapColor.set('#18d4c4');
    }
  }

  public triggerLeverPressAnim(): void {
    if (this.isDualmareActive()) return;
    this.leverPressAnim = 1.0;
    if (this.isExdreamActive()) {
      this.exdreamModel.triggerGoldWingActuate();
    } else if (this.isNoxActive()) {
      this.noxModel.triggerHalfRotation(1.0, 1);
    } else if (this.isLordInvokerActive()) {
      this.lordInvokerModel.triggerPumpPress();
    } else if (this.isBreakamDawnActive()) {
      this.breakamDawnModel.triggerAttackRecoil();
    }
  }

  public triggerNoxHalfRotation(strength = 1.0, direction: 1 | -1 = 1): void {
    if (this.isNoxActive()) {
      this.noxModel.triggerHalfRotation(strength, direction);
    }
  }

  public triggerReleaseAnim(): void {
    this.releasePressAnim = 1.0;
    if (this.isLordInvokerActive()) {
      this.lordInvokerModel.triggerReleaseAnim();
    } else if (this.isBreakamDawnActive()) {
      this.breakamDawnModel.triggerReleaseAnim();
    }
  }

  public triggerSpinBurst(strength = 1.0, direction: 1 | -1 = -1): void {
    if (this.isNoxActive()) {
      this.noxModel.triggerFullRotation(strength, direction);
    } else if (this.isExdreamActive()) {
      this.exdreamModel.addSpinImpulse(20.0 * strength * direction);
    } else if (this.isLordInvokerActive()) {
      this.lordInvokerModel.addSpinImpulse(17.0 * strength * direction);
    } else if (this.isBreakamDawnActive()) {
      this.breakamDawnModel.addSpinImpulse(17.5 * strength * direction);
      this.breakamDawnModel.triggerAttackRecoil();
    } else if (this.isDualmareActive()) {
      this.dualmareMesh.addSpinImpulse(21.0 * strength * direction);
    } else {
      this.capsemMesh.addSpinImpulse(16.5 * strength * direction);
    }
    this.burstEnergy = Math.max(this.burstEnergy, strength);
  }

  public getSlotWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    this.gimmickSlotGroup.updateWorldMatrix(true, false);
    return this.gimmickSlotGroup.getWorldPosition(out);
  }

  /**
   * Single unified fade state machine for 4-stage zero-pop transitions.
   */
  public applyRigFade(fade: number): void {
    const clamped = THREE.MathUtils.clamp(fade, 0, 1);
    this.currentFade = clamped;
    this.root.visible = clamped > 0.005;

    this.root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (
        obj === this.leverHitMesh ||
        obj === this.releaseHitMesh ||
        obj === this.capsemMesh.hitMesh ||
        obj === this.dualmareMesh.fanHitMesh ||
        obj === this.dualmareMesh.buttonHitMesh ||
        obj === this.exdreamModel.turbineHitMesh ||
        obj === this.exdreamModel.leverHitMesh ||
        obj === this.exdreamModel.releaseHitMesh ||
        obj === this.noxModel.rotorHitMesh ||
        obj === this.noxModel.releaseHitMesh ||
        obj === this.lordInvokerModel.leverHitMesh ||
        obj === this.lordInvokerModel.releaseHitMesh ||
        obj === this.lordInvokerModel.capsemMesh.hitMesh ||
        obj === this.breakamDawnModel.leverHitMesh ||
        obj === this.breakamDawnModel.releaseHitMesh ||
        obj === this.breakamDawnModel.capsemMesh.hitMesh
      )
        return;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of materials) {
        if (!this.fadeCache.has(mat)) {
          this.fadeCache.set(mat, { opacity: mat.opacity, transparent: mat.transparent });
        }
        const orig = this.fadeCache.get(mat)!;
        mat.transparent = orig.transparent || clamped < 0.995;
        mat.opacity = orig.opacity * clamped;
      }
    });
  }

  public getCurrentFade(): number {
    return this.currentFade;
  }

  public getHalfWidth(): number {
    if (this.isExdreamActive()) {
      return this.orientation === 'diagonal' ? 5.65 : 5.85;
    }
    if (this.isNoxActive()) {
      return this.orientation === 'diagonal' ? 5.45 : 5.65;
    }
    if (this.isLordInvokerActive()) {
      return this.orientation === 'diagonal' ? 5.6 : 5.8;
    }
    if (this.isBreakamDawnActive()) {
      return 6.35;
    }
    // Full width including glowing translucent soft strap wings
    return this.orientation === 'diagonal' ? 5.25 : 5.45;
  }

  public update(dt: number, audio: AudioEnergy): void {
    this.elapsed += dt;
    this.burstEnergy = Math.max(0, this.burstEnergy - dt * 1.45);
    if (this.dualmareStep === 3 && !this.burstEnergy) this.dualmareStep = 0;

    // 1. Smooth diagonal / level orientation interpolation
    this.currentTiltZ = THREE.MathUtils.lerp(this.currentTiltZ, this.targetTiltZ, Math.min(1, dt * 7));
    this.root.rotation.z = this.currentTiltZ;

    // DX NOX Driver Attachment Mode: drive the dedicated 1:1 DX NOX Driver rig
    if (this.isNoxActive()) {
      this.noxModel.update(dt, this.phase, audio, this.burstEnergy);
      return;
    }

    // DX Lord Invoker Belt Mode
    if (this.isLordInvokerActive()) {
      this.lordInvokerModel.update(dt, this.phase, audio, this.burstEnergy);
      return;
    }

    // DX Breakam Dawn 2-Mode Weapon Driver
    if (this.isBreakamDawnActive()) {
      this.breakamDawnModel.update(dt, this.phase, audio, this.burstEnergy);
      return;
    }

    // Ex-Dream Belt Attachment Mode: drive the dedicated 1:1 Exdream Driver rig
    if (this.isExdreamActive()) {
      this.exdreamModel.update(
        dt,
        this.phase,
        audio,
        this.burstEnergy,
        Boolean(this.activeCapsem?.rainbowLed)
      );
      return;
    }

    // 2. Pop-up Lever kinematics (pivots from RIGHT/inner hinge; LEFT tip presses DOWN/IN!)
    //    Matches reference silhouette when popped up (loaded = 1.0, resting idle = 0.80).
    const targetPop = this.activeCapsem ? 1.0 : 0.8;
    this.leverPopAmount = THREE.MathUtils.lerp(this.leverPopAmount, targetPop, Math.min(1, dt * 10));
    this.leverPressAnim = Math.max(0, this.leverPressAnim - dt * 4.8);
    const pressCurve = Math.sin(this.leverPressAnim * Math.PI);

    // Positive rotation.z swings the LEFT blade tip DOWNWARD into the housing (pressed!)
    // At loaded rest (effectiveLift = 1.0, pressCurve = 0): rotation.z = 0.0 (exact 1:1 silhouette!)
    // Dualmare physically holds the lever at the bottom of its normal stroke.
    const locked = this.isDualmareActive();
    const stroke = locked ? 1 : pressCurve;
    const effectiveLift = Math.max(0.15, (locked ? 1 : this.leverPopAmount) - stroke * 0.82);
    this.leverPivot.position.set(-1.08, 1.48, 0.1);
    this.leverPivot.rotation.z = (1 - effectiveLift) * 0.24 + stroke * 0.12;

    // 3. Release button spring feedback
    this.releasePressAnim = Math.max(0, this.releasePressAnim - dt * 5.2);
    const relDepth = Math.sin(this.releasePressAnim * Math.PI) * 0.1;
    this.releaseButtonGroup.position.set(1.08 - relDepth * 0.34, 1.28 - relDepth * 0.94, 0.04);

    // 4. Graceful continuous 3D Capsem / Dualmare arc-insertion animation into the driver bay
    if (this.activeCapsem) {
      const isDualmare = this.activeCapsem.modelType === 'dualmare';
      this.capsemMesh.group.visible = !isDualmare;
      this.dualmareMesh.group.visible = isDualmare;
      this.capsemInsertAnim = Math.min(1.0, this.capsemInsertAnim + dt * 1.48);
      const t = this.capsemInsertAnim;
      // Smooth cubic ease-out for position arc
      const easeOut = 1 - Math.pow(1 - t, 3);
      // Gentle magnetic dock snap-in right at the end (t: 0.72 -> 1.0)
      const dockBounce = t > 0.72 ? Math.sin(((t - 0.72) / 0.28) * Math.PI) * -0.09 : 0;

      // Quadratic arc gliding gracefully from upper-front-left straight into the teal bay
      const startX = -0.85;
      const startY = 2.45;
      const startZ = 3.85;
      const ctrlX = -0.22;
      const ctrlY = 0.92;
      const ctrlZ = 1.65;
      const inv = 1 - easeOut;
      const px = inv * inv * startX + 2 * inv * easeOut * ctrlX;
      const py = inv * inv * startY + 2 * inv * easeOut * ctrlY;
      const pz = inv * inv * startZ + 2 * inv * easeOut * ctrlZ + dockBounce;

      this.gimmickMountGroup.position.set(px, py, pz);
      const scale = 0.56 + easeOut * 0.44 + (dockBounce * -0.35);
      this.gimmickMountGroup.scale.setScalar(scale);
      this.gimmickMountGroup.rotation.set(inv * -0.42, 0, inv * 0.28);

      if (isDualmare) {
        // Unfold the Dualmare's left & right kaleidoscope wing pods as it docks onto the belt!
        const deployFrac = THREE.MathUtils.clamp((t - 0.22) / 0.72, 0, 1);
        this.dualmareMesh.setWingDeployProgress(deployFrac);
      }
    } else {
      this.capsemInsertAnim = Math.max(0.0, this.capsemInsertAnim - dt * 2.8);
      if (this.capsemInsertAnim < 0.02) {
        this.capsemMesh.group.visible = false;
        this.dualmareMesh.group.visible = false;
        this.gimmickMountGroup.rotation.set(0, 0, 0);
      } else {
        const ease = 1 - this.capsemInsertAnim;
        this.gimmickMountGroup.position.set(ease * 0.45, ease * 1.15, ease * 2.65);
        this.gimmickMountGroup.scale.setScalar(1.0 - ease * 0.38);
        this.gimmickMountGroup.rotation.set(ease * -0.25, 0, ease * -0.18);
        if (this.dualmareMesh.group.visible) {
          this.dualmareMesh.setWingDeployProgress(Math.max(0, 1 - ease * 1.5));
        }
      }
    }
    this.capsemMesh.update(dt);
    this.dualmareMesh.update(dt);

    // 5. 9-LED Super Illumination State Machine ("超発光")
    const audioBoost = audio.overall * 0.65 + audio.bass * 0.45;
    const burst = this.burstEnergy;

    let frontBaseIntensity = 0.25;
    let strapLitFactor = 0.0; // Strictly OFF until Transformed / Finisher (matches Bandai 7+2 LED spec!)
    let activeWingColor = this.themeColor;
    let activeStrapColor = this.strapColor;

    if (this.phase === 'idle') {
      const breathe = 0.5 + 0.5 * Math.sin(this.elapsed * 2.4);
      frontBaseIntensity = 0.2 + breathe * 0.42;
      strapLitFactor = 0.0;
    } else if (this.phase === 'inserted') {
      // 7 Front LEDs lit cleanly in standby wave; side straps stay crystal clear
      frontBaseIntensity = 0.95 + 0.35 * Math.sin(this.elapsed * 5.2);
      strapLitFactor = 0.0;
    } else if (this.phase === 'henshin_ready') {
      // Lever pressed ("メツァメロ!"): intense rhythmic front pulse
      frontBaseIntensity = 1.25 + 0.65 * (0.5 + 0.5 * Math.sin(this.elapsed * 11.5));
      strapLitFactor = 0.16 * (0.5 + 0.5 * Math.sin(this.elapsed * 11.5));
    } else if (this.phase === 'transformed') {
      // ALL 9 LEDs SUPER ILLUMINATION! (Ex-Dream Rise triggers official rainbow mirror-ball LED!)
      frontBaseIntensity = 1.75 + burst * 1.15 + audioBoost * 0.7;
      strapLitFactor = 1.0 + burst * 0.65 + audioBoost * 0.35;
      if (this.dualmareStep === 3 && burst > 0) {
        activeWingColor = activeStrapColor = this.amberColor;
      } else if (this.activeCapsem?.rainbowLed) {
        const hue = (this.elapsed * 0.65) % 1;
        this.tempColor.setHSL(hue, 0.92, 0.56);
        activeWingColor = this.tempColor;
        activeStrapColor = this.tempColor;
      }
    } else if (this.phase === 'finisher_ready') {
      // 3-press Finisher Standby: golden-amber & theme alternating surge on outer wings & straps!
      const alt = 0.5 + 0.5 * Math.sin(this.elapsed * 13);
      frontBaseIntensity = 1.65 + alt * 0.65 + audioBoost * 0.5;
      strapLitFactor = 0.92 + alt * 0.45;
      if (locked) {
        // Dualmare confirms the first press in violet and the second in blue.
        activeWingColor = this.tempColor.setHex(this.dualmareStep === 2 ? 0x50acff : 0xb289ff);
      } else {
        this.tempColor.copy(this.themeColor).lerp(this.amberColor, 0.72 * alt + 0.2);
      }
      activeStrapColor = this.tempColor;
    } else if (this.phase === 'super_finisher_ready') {
      // 4+ press Over Banish Overdrive: blazing prismatic strobe across all 9 LEDs!
      const hue = (this.elapsed * 1.4) % 1;
      this.tempColor.setHSL(hue, 0.95, 0.58);
      activeWingColor = this.tempColor;
      activeStrapColor = this.tempColor;
      frontBaseIntensity = 2.0 + 0.6 * Math.sin(this.elapsed * 22);
      strapLitFactor = 1.35 + 0.35 * Math.sin(this.elapsed * 22);
    }

    // Update Center Bay LED (#1)
    const centerIntensity = frontBaseIntensity * (this.phase === 'idle' ? 1.45 : 0.92);
    this.centerBayLed.coreMat.emissive.copy(activeWingColor);
    this.centerBayLed.coreMat.emissiveIntensity = Math.min(1.4, centerIntensity);
    this.centerBayLed.haloMat.color.copy(activeWingColor);
    const capsemHaloDamp = this.activeCapsem ? 0.42 : 1.0;
    this.centerBayLed.haloMat.opacity = THREE.MathUtils.clamp(centerIntensity * 0.24 * capsemHaloDamp, 0.06, 0.65);
    this.turbineReflectorMat.emissive.copy(activeWingColor);
    this.turbineReflectorMat.emissiveIntensity = 0.14 + centerIntensity * 0.38;
    this.bezelRingMat.emissiveIntensity = 0.18 + Math.min(0.65, centerIntensity * 0.2);

    // Update 6 Wing LEDs (#2..#7) with subtle outward traveling chase ripple
    for (let i = 0; i < this.wingLeds.length; i++) {
      const led = this.wingLeds[i];
      const rank = i % 3; // 0 = inner, 1 = mid, 2 = outer
      const wave =
        this.phase === 'idle'
          ? 0.35 + 0.35 * Math.sin(this.elapsed * 2.4 - rank * 0.65)
          : 0.78 + 0.28 * Math.sin(this.elapsed * 9.5 - rank * 0.95);

      const ledColor =
        !locked && this.phase === 'finisher_ready' && rank === 2 ? this.amberColor : activeWingColor;
      const intensity = frontBaseIntensity * wave;
      led.coreMat.emissive.copy(ledColor);
      led.coreMat.emissiveIntensity = intensity;
      led.haloMat.color.copy(ledColor);
      led.haloMat.opacity = THREE.MathUtils.clamp(intensity * 0.3, 0.04, 0.82);
    }

    // Update front wing reflector diffusion sheet (soft Bandai wedge glow behind smoked cover)
    this.wingGlowMat.color.copy(activeWingColor);
    this.wingGlowMat.opacity = THREE.MathUtils.clamp(frontBaseIntensity * 0.24, 0.05, 0.56);

    // Update Lever (Triggam) status glow — distinct bright emerald-to-amber pulse during Finisher charge!
    if (!locked && this.phase === 'finisher_ready') {
      const fPulse = 0.5 + 0.5 * Math.sin(this.elapsed * 9.5);
      this.leverFinMat.emissive.copy(this.leverFinMat.color).lerp(this.amberColor, fPulse);
      this.leverFinMat.emissiveIntensity = 0.18 + fPulse * 1.15;
      this.leverGripMat.emissive.copy(this.amberColor);
      this.leverGripMat.emissiveIntensity = 0.25 + fPulse * 1.55;
    } else if (this.phase === 'super_finisher_ready') {
      const sPulse = 0.5 + 0.5 * Math.sin(this.elapsed * 18);
      this.leverFinMat.emissive.copy(activeWingColor);
      this.leverFinMat.emissiveIntensity = 0.65 + sPulse * 0.85;
      this.leverGripMat.emissive.copy(activeWingColor);
      this.leverGripMat.emissiveIntensity = 0.9 + sPulse * 1.1;
    } else {
      this.leverFinMat.emissive.setHex(0x065c4a);
      this.leverFinMat.emissiveIntensity = 0.12 + pressCurve * 0.55;
      this.leverGripMat.emissive.setHex(0x10c4a0);
      this.leverGripMat.emissiveIntensity = 0.36 + pressCurve * 0.72;
    }

    // Update Side-Strap LEDs (#8 & #9) & Seamless Translucent-White Chest Strap Loop!
    for (let s = 0; s < 2; s++) {
      const tipMat = this.sideTipLedMaterials[s];
      if (strapLitFactor > 0.01) {
        tipMat.emissive.copy(activeStrapColor);
        tipMat.emissiveIntensity = strapLitFactor * 2.1;
      } else {
        tipMat.emissive.setHex(0x000000);
        tipMat.emissiveIntensity = 0;
      }
    }

    if (strapLitFactor > 0.01) {
      // Whole translucent-white chest strap lights up with rich saturated light-pipe color (zero pastel washout!)
      this.continuousStrapMat.color.copy(activeStrapColor).lerp(new THREE.Color(0xeef4fc), 0.2);
      this.continuousStrapMat.emissive.copy(activeStrapColor);
      this.continuousStrapMat.emissiveIntensity = strapLitFactor * 0.92;
      this.continuousStrapMat.opacity = THREE.MathUtils.clamp(0.64 + strapLitFactor * 0.22, 0.58, 0.9);

      this.strapEdgeGlowMat.color.copy(activeStrapColor);
      this.strapEdgeGlowMat.opacity = THREE.MathUtils.clamp(strapLitFactor * 0.24, 0.0, 0.36);
    } else {
      // Unlit frosted milky translucent white soft resin look (clean & pure in idle/standby!)
      this.continuousStrapMat.color.setHex(0xe2eaf4);
      this.continuousStrapMat.emissive.setHex(0x000000);
      this.continuousStrapMat.emissiveIntensity = 0;
      this.continuousStrapMat.opacity = 0.58;

      this.strapEdgeGlowMat.opacity = 0.0;
    }

    // Backlight the inserted 3D Capsem or Dualmare attachment (bloom-safe!)
    if (this.activeCapsem) {
      const capGlow =
        this.phase === 'transformed' || this.phase === 'super_finisher_ready'
          ? 0.85 + burst * 0.32 + audioBoost * 0.22
          : this.phase === 'finisher_ready'
            ? 0.78
            : 0.48;
      if (this.activeCapsem.modelType === 'dualmare') {
        this.dualmareMesh.setGlowIntensity(
          capGlow,
          this.phase === 'finisher_ready' || (this.dualmareStep === 3 && burst > 0) ? activeWingColor : undefined
        );
      } else {
        this.capsemMesh.setGlowIntensity(
          capGlow,
          this.phase === 'super_finisher_ready' ? activeWingColor : undefined
        );
      }
    }

    if (this.isKnightInvokerActive()) {
      this.knightInvokerBuckle.updateGlow(activeWingColor, frontBaseIntensity);
    }

    // Dynamic Scene Point Lights (capped so center bay never overexposes Capsem face!)
    this.centerPointLight.color.copy(activeWingColor);
    this.centerPointLight.intensity = Math.min(1.05, 0.32 + frontBaseIntensity * 0.28);

    const sideLightInt = strapLitFactor * 2.2;
    this.leftStrapLight.color.copy(activeStrapColor);
    this.leftStrapLight.intensity = sideLightInt;
    this.rightStrapLight.color.copy(activeStrapColor);
    this.rightStrapLight.intensity = sideLightInt;
  }
}
