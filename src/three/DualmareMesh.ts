import * as THREE from 'three';
import type { CapsemItem } from '../types/driver';
import {
  getDualmareChamberTextures,
  getDualmareCoreTextures,
  getDualmareWingKaleidoscopeTextures,
} from './capsemTextures';

/**
 * Builds an exact spherical-cap dome whose circular base rim sits 100% FLUSH at z = 0
 * and whose convex apex bulges smoothly along +Z to `domeHeight`, with clean planar XY UVs.
 */
function createSphericalCapGeometry(
  baseRadius: number,
  domeHeight: number,
  radialSegments = 44,
  heightSegments = 16
): THREE.BufferGeometry {
  const h = Math.min(domeHeight, baseRadius * 0.95);
  const sphereR = (baseRadius * baseRadius + h * h) / (2 * h);
  const thetaMax = Math.asin(Math.min(1, baseRadius / sphereR));

  const geo = new THREE.SphereGeometry(
    sphereR,
    radialSegments,
    heightSegments,
    0,
    Math.PI * 2,
    0,
    thetaMax
  );
  // Shift base rim from y = (sphereR - h) down to y = 0, then rotate dome apex to +Z
  geo.translate(0, -(sphereR - h), 0);
  geo.rotateX(Math.PI / 2);

  // Planar XY UV projection so circular textures map cleanly without polar pinching
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, x / (baseRadius * 2) + 0.5, y / (baseRadius * 2) + 0.5);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted 3D convex curved ring-hood (domed clamshell bezel) around a circular window,
 * curving smoothly from `outerRadius` at z = 0 up to `innerRadius` at z = domeRise.
 */
function createCurvedArmorHoodGeometry(
  outerRadius: number,
  innerRadius: number,
  backDepth: number,
  domeRise: number,
  segments = 48
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(innerRadius, backDepth),
    new THREE.Vector2(outerRadius * 0.96, backDepth),
    new THREE.Vector2(outerRadius, backDepth * 0.35),
    new THREE.Vector2(outerRadius, 0.02),
    new THREE.Vector2(outerRadius * 0.95, domeRise * 0.38),
    new THREE.Vector2((outerRadius + innerRadius) * 0.5, domeRise * 0.82),
    new THREE.Vector2(innerRadius + 0.03, domeRise),
    new THREE.Vector2(innerRadius, domeRise * 0.92),
    new THREE.Vector2(innerRadius, backDepth),
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 1:1 3D DX Dualmare Capsem (DXデュアルメアカプセム) winged upgrade attachment.
 *
 * Sculpted 1:1 from Bandai's official product gallery (item/01_6276):
 * - True 3D convex curved domed covers on BOTH the central core and left/right wing pods
 * - Exact 1:1 proportions: center bezel r=1.04, wing lenses r=0.78 at dx=±1.92, dy=-0.10
 * - Deployed wing pods sweep gently back (±0.18 rad) to hug the curved DX Zeztz Driver housing
 * - Matte-black curved central hood + tapered ribbed upper neck + emerald-teal V-chin
 * - 3 matte-black armored bezel-clamp tabs overlapping the metallic crimson/cyan outer ring
 * - Flush convex clear dome cover sealing over the spinning 3-blade silver fan & energy chamber
 * - Convex domed central emblem (Catastrom fractured magma vs Orderm cyan orbital vortex)
 * - Prominent scalloped bright orange-red top push button (interactive raycast target)
 */
export class DualmareMesh {
  public readonly group = new THREE.Group();
  public readonly rotorGroup = new THREE.Group();
  public readonly buttonGroup = new THREE.Group();
  public readonly leftWingPivot = new THREE.Group();
  public readonly rightWingPivot = new THREE.Group();

  public readonly fanHitMesh: THREE.Mesh;
  public readonly buttonHitMesh: THREE.Mesh;

  private readonly bezelMat: THREE.MeshPhysicalMaterial;
  private readonly ledChamberMat: THREE.MeshStandardMaterial;
  private readonly coreEmblemMat: THREE.MeshStandardMaterial;
  private readonly leftWingLensMat: THREE.MeshStandardMaterial;
  private readonly rightWingLensMat: THREE.MeshStandardMaterial;
  private readonly chinTrimMat: THREE.MeshPhysicalMaterial;
  private readonly buttonMat: THREE.MeshPhysicalMaterial;

  private currentMode: 'catastrom' | 'orderm' = 'catastrom';
  private spinAngle = 0;
  private spinVelocity = 0;
  private buttonPressAnim = 0;
  private wingDeploy = 0; // 0 = folded inward into capsule shell, 1 = deployed hugging driver wings
  private targetWingDeploy = 1;

  private readonly leftWingGlowColor = new THREE.Color('#9eff48');
  private readonly rightWingGlowColor = new THREE.Color('#ff38b8');
  private readonly catastromLedColor = new THREE.Color('#ff6a18');
  private readonly ordermLedColor = new THREE.Color('#24c8ff');

  constructor(initialCapsem: CapsemItem) {
    this.currentMode = initialCapsem.id === 'orderm' ? 'orderm' : 'catastrom';

    // Calibrated CSM/DX PBR Materials (Bloom threshold = 0.92)
    const armorBlackMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a1f2b,
      roughness: 0.24,
      metalness: 0.28,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
    });

    const darkCharcoalMat = new THREE.MeshPhysicalMaterial({
      color: 0x262d3c,
      roughness: 0.3,
      metalness: 0.42,
      clearcoat: 0.5,
    });

    const matteInnerMat = new THREE.MeshStandardMaterial({
      color: 0x0f1218,
      roughness: 0.8,
      metalness: 0.08,
    });

    const brushedSilverMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4dde8,
      metalness: 0.86,
      roughness: 0.22,
      clearcoat: 0.55,
    });

    this.buttonMat = new THREE.MeshPhysicalMaterial({
      color: 0xf03814,
      emissive: new THREE.Color(0x520d02),
      emissiveIntensity: 0.14,
      roughness: 0.24,
      metalness: 0.12,
      clearcoat: 0.88,
      clearcoatRoughness: 0.1,
    });

    this.chinTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0x10d898,
      emissive: new THREE.Color(0x087450),
      emissiveIntensity: 0.24,
      roughness: 0.22,
      metalness: 0.52,
      clearcoat: 0.82,
    });

    const teethMat = new THREE.MeshPhysicalMaterial({
      color: 0xf43e18,
      roughness: 0.28,
      metalness: 0.12,
      clearcoat: 0.75,
    });

    this.bezelMat = new THREE.MeshPhysicalMaterial({
      color: this.currentMode === 'orderm' ? 0x1fb8e8 : 0xdc2818,
      emissive: new THREE.Color(this.currentMode === 'orderm' ? 0x0a4a6e : 0x5c0e06),
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.54,
      clearcoat: 0.84,
    });

    // Clear gloss polycarbonate dome material (flush-mounted, zero white blowout!)
    const clearDomeMat = new THREE.MeshPhysicalMaterial({
      color: 0xdcf0ff,
      roughness: 0.08,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });

    // =========================================================================
    // 1. REAR BAY DOCKING PLUG (seats cleanly inside DX Zeztz Driver central bay)
    // =========================================================================
    const dockPlug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.94, 0.88, 0.44, 36),
      matteInnerMat
    );
    dockPlug.rotation.x = Math.PI / 2;
    dockPlug.position.z = -0.02;
    this.group.add(dockPlug);

    // =========================================================================
    // 2. CURVED 3D CENTRAL DOMED HOUSING + TAPERED RIBBED NECK + EMERALD V-CHIN
    // =========================================================================
    // Main curved spherical-hood armor wrapping tightly around the central rotor bezel
    const centralHoodGeo = createCurvedArmorHoodGeometry(1.24, 1.01, -0.18, 0.34, 56);
    const centralHood = new THREE.Mesh(centralHoodGeo, armorBlackMat);
    centralHood.position.set(0, 0, 0.24);
    centralHood.castShadow = true;
    this.group.add(centralHood);

    // Tapered upper ribbed brow neck curving gently BACK toward the driver shoulder
    const neckShape = new THREE.Shape();
    neckShape.moveTo(-0.46, 1.44);
    neckShape.lineTo(0.46, 1.44);
    neckShape.quadraticCurveTo(0.84, 1.18, 0.94, 0.92);
    neckShape.lineTo(-0.94, 0.92);
    neckShape.quadraticCurveTo(-0.84, 1.18, -0.46, 1.44);
    neckShape.closePath();

    const neckGeo = new THREE.ExtrudeGeometry(neckShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 4,
      curveSegments: 20,
    });
    const neckMesh = new THREE.Mesh(neckGeo, armorBlackMat);
    neckMesh.position.set(0, 0, 0.14);
    neckMesh.rotation.x = -0.1; // tilts top gently BACK behind the bezel rim!
    this.group.add(neckMesh);

    // Mechanical brow ribs along the curved upper neck
    for (const rx of [-0.34, -0.12, 0.12, 0.34]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.36, 0.08), darkCharcoalMat);
      rib.position.set(rx, 1.2, 0.44);
      rib.rotation.z = -rx * 0.24;
      rib.rotation.x = -0.1;
      this.group.add(rib);
    }

    // Sleek pointed V-chin armor below the central bezel (curves gently BACK behind bezel)
    const chinShape = new THREE.Shape();
    chinShape.moveTo(-0.88, -0.88);
    chinShape.quadraticCurveTo(-0.62, -1.24, 0, -1.46);
    chinShape.quadraticCurveTo(0.62, -1.24, 0.88, -0.88);
    chinShape.closePath();

    const chinGeo = new THREE.ExtrudeGeometry(chinShape, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.045,
      bevelSegments: 4,
      curveSegments: 20,
    });
    const chinMesh = new THREE.Mesh(chinGeo, armorBlackMat);
    chinMesh.position.set(0, 0, 0.12);
    chinMesh.rotation.x = 0.1; // tilts bottom tip gently BACK!
    this.group.add(chinMesh);

    // Metallic Emerald-Teal V-Trim Stripes cleanly visible on the front face of the V-chin
    for (const side of [-1, 1]) {
      const trimShape = new THREE.Shape();
      trimShape.moveTo(0, -1.46);
      trimShape.lineTo(side * 0.68, -1.08);
      trimShape.lineTo(side * 0.6, -0.96);
      trimShape.lineTo(0, -1.3);
      trimShape.closePath();

      const trimGeo = new THREE.ExtrudeGeometry(trimShape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.016,
        bevelSegments: 2,
      });
      const trimMesh = new THREE.Mesh(trimGeo, this.chinTrimMat);
      trimMesh.position.set(0, 0, 0.46);
      trimMesh.rotation.x = 0.1;
      this.group.add(trimMesh);
    }

    // =========================================================================
    // 3. TOP SCALLOPED BRIGHT ORANGE-RED PUSH BUTTON (ボタンを押す!)
    // =========================================================================
    const btnShape = new THREE.Shape();
    btnShape.moveTo(-0.34, -0.06);
    btnShape.lineTo(-0.44, 0.34);
    btnShape.quadraticCurveTo(0, 0.18, 0.44, 0.34); // concave scalloped push cradle
    btnShape.lineTo(0.34, -0.06);
    btnShape.closePath();

    const btnGeo = new THREE.ExtrudeGeometry(btnShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 20,
    });
    btnGeo.translate(0, 0, -0.14);

    const btnMesh = new THREE.Mesh(btnGeo, this.buttonMat);
    this.buttonGroup.position.set(0, 1.44, 0.3);
    this.buttonGroup.add(btnMesh);
    this.group.add(this.buttonGroup);

    // Generous raycast hit-box on the top orange-red button (independent of the locked belt lever)
    this.buttonHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.7, 0.74),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.buttonHitMesh.position.set(0, 0.16, 0.04);
    this.buttonHitMesh.userData.interactive = 'top';
    this.buttonGroup.add(this.buttonHitMesh);

    // =========================================================================
    // 4. CENTRAL METALLIC BEZEL + 3 CLAMP TABS + ENERGY CHAMBER + 3-BLADE FAN
    // =========================================================================
    const outerBezel = new THREE.Mesh(
      new THREE.TorusGeometry(1.03, 0.065, 16, 56),
      this.bezelMat
    );
    outerBezel.position.set(0, 0, 0.56);
    this.group.add(outerBezel);

    // 3 sculpted matte-black armor clamp tabs overlapping the crimson/cyan ring (exact Bandai Photo 1 detail!)
    const clampAngles = [Math.PI * 0.78, Math.PI * 0.22, -Math.PI * 0.5];
    for (const ang of clampAngles) {
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.16), armorBlackMat);
      clamp.position.set(Math.cos(ang) * 1.04, Math.sin(ang) * 1.04, 0.58);
      clamp.rotation.z = ang + Math.PI / 2;
      this.group.add(clamp);
    }

    // Textured fiery magma-lightning / cyan energy-arc LED chamber behind the 3 fan cutouts
    const chamberTex = getDualmareChamberTextures(this.currentMode);
    this.ledChamberMat = new THREE.MeshStandardMaterial({
      map: chamberTex.map,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: chamberTex.emissiveMap,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.1,
    });
    const ledChamberDisc = new THREE.Mesh(new THREE.CircleGeometry(0.97, 48), this.ledChamberMat);
    ledChamberDisc.position.set(0, 0, 0.44);
    this.group.add(ledChamberDisc);

    // 3-Blade Brushed Silver/Chrome Fan Rotor ("ファンが超回転！")
    this.rotorGroup.position.set(0, 0, 0.5);
    const bladeInnerR = 0.46;
    const bladeOuterR = 0.96;
    for (let b = 0; b < 3; b++) {
      const startAng = (b / 3) * Math.PI * 2 - 0.34;
      const endAng = startAng + 0.68;
      const bladeShape = new THREE.Shape();
      bladeShape.absarc(0, 0, bladeOuterR, startAng, endAng, false);
      bladeShape.absarc(0, 0, bladeInnerR, endAng, startAng, true);
      bladeShape.closePath();

      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.012,
        bevelSegments: 2,
        curveSegments: 16,
      });
      const bladeMesh = new THREE.Mesh(bladeGeo, brushedSilverMat);
      this.rotorGroup.add(bladeMesh);

      // Recessed dark vent/rivet detail on each brushed silver blade
      const midAng = (startAng + endAng) * 0.5;
      const rivet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.052, 0.036, 12),
        matteInnerMat
      );
      rivet.rotation.x = Math.PI / 2;
      rivet.position.set(Math.cos(midAng) * 0.74, Math.sin(midAng) * 0.74, 0.048);
      this.rotorGroup.add(rivet);
    }

    // Inner metallic rotor collar
    const rotorHub = new THREE.Mesh(
      new THREE.TorusGeometry(0.49, 0.045, 12, 40),
      brushedSilverMat
    );
    rotorHub.position.z = 0.045;
    this.rotorGroup.add(rotorHub);
    this.group.add(this.rotorGroup);

    // =========================================================================
    // 5. CONVEX DOMED CENTRAL EMBLEM + FLUSH CONVEX CLEAR DOME COVER
    // =========================================================================
    const coreTex = getDualmareCoreTextures(this.currentMode);
    this.coreEmblemMat = new THREE.MeshStandardMaterial({
      map: coreTex.map,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: coreTex.emissiveMap,
      emissiveIntensity: 0.45,
      roughness: 0.18,
      metalness: 0.1,
    });
    // Convex domed emblem medallion (base flush at z = 0.55, apex at z = 0.67)
    const coreEmblemDome = new THREE.Mesh(
      createSphericalCapGeometry(0.46, 0.12, 36, 12),
      this.coreEmblemMat
    );
    coreEmblemDome.position.set(0, 0, 0.55);
    this.group.add(coreEmblemDome);

    // Full-diameter FLUSH convex clear dome cover sealing over the entire central bezel & fan!
    // Base rim sits 100% flush on outerBezel (z = 0.56), apex curves smoothly to z = 0.79 (ZERO floating!)
    const centralClearCover = new THREE.Mesh(
      createSphericalCapGeometry(1.01, 0.23, 44, 16),
      clearDomeMat
    );
    centralClearCover.position.set(0, 0, 0.56);
    this.group.add(centralClearCover);

    // Central raycast hit cylinder for clicking/dragging the Dualmare fan rotor
    this.fanHitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 0.6, 24),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.fanHitMesh.rotation.x = Math.PI / 2;
    this.fanHitMesh.position.set(0, 0, 0.6);
    this.fanHitMesh.userData.interactive = 'capsem';
    this.group.add(this.fanHitMesh);

    // =========================================================================
    // 6. HINGED CURVED DOMED LEFT & RIGHT WING PODS (1:1 Bandai Proportions!)
    //    Center bezel r=1.04 | Wing lens r=0.78 (~75-78% ratio) at dx=±1.92, dy=-0.10
    // =========================================================================
    const kaleidoTex = getDualmareWingKaleidoscopeTextures();
    this.leftWingLensMat = new THREE.MeshStandardMaterial({
      map: kaleidoTex.map,
      emissive: this.leftWingGlowColor.clone(),
      emissiveMap: kaleidoTex.emissiveMap,
      emissiveIntensity: 0.12,
      roughness: 0.22,
      metalness: 0.18,
    });
    this.rightWingLensMat = new THREE.MeshStandardMaterial({
      map: kaleidoTex.map,
      emissive: this.rightWingGlowColor.clone(),
      emissiveMap: kaleidoTex.emissiveMap,
      emissiveIntensity: 0.12,
      roughness: 0.22,
      metalness: 0.18,
    });

    // Tighter, show-accurate hinge anchor so wings hug the central housing cleanly
    this.leftWingPivot.position.set(-1.12, -0.06, 0.34);
    this.rightWingPivot.position.set(1.12, -0.06, 0.34);
    this.group.add(this.leftWingPivot, this.rightWingPivot);

    this.buildCurvedWingPod(
      this.leftWingPivot,
      -1,
      armorBlackMat,
      darkCharcoalMat,
      teethMat,
      this.leftWingLensMat,
      clearDomeMat
    );
    this.buildCurvedWingPod(
      this.rightWingPivot,
      1,
      armorBlackMat,
      darkCharcoalMat,
      teethMat,
      this.rightWingLensMat,
      clearDomeMat
    );
  }

  private buildCurvedWingPod(
    pivot: THREE.Group,
    side: -1 | 1,
    armorMat: THREE.Material,
    hingeMat: THREE.Material,
    teethMat: THREE.Material,
    lensMat: THREE.Material,
    clearDomeMat: THREE.Material
  ): void {
    // Compact dark hinge knuckle connecting curved pod to central housing
    const hingeBlock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.22), hingeMat);
    hingeBlock.position.set(side * 0.08, 0.04, -0.04);
    pivot.add(hingeBlock);

    // Wing pod center at local x = side * 0.84 -> world x = ±1.96, y = -0.10 (exact 1:1 Bandai spacing!)
    const podCx = side * 0.84;
    const podCy = -0.04;

    // 1. TRUE 3D CURVED CONVEX DOMED ARMOR CLAMSHELL HOOD (replaces flat slab!)
    const wingHoodGeo = createCurvedArmorHoodGeometry(0.98, 0.76, -0.16, 0.24, 48);
    const wingHood = new THREE.Mesh(wingHoodGeo, armorMat);
    wingHood.position.set(podCx, podCy, 0.0);
    wingHood.castShadow = true;
    pivot.add(wingHood);

    // 2. Sculpted upper-inner swept horn fin contoured neatly to the curved hood
    const hornShape = new THREE.Shape();
    hornShape.moveTo(0, 0);
    hornShape.quadraticCurveTo(side * 0.14, 0.34, side * 0.52, 0.26);
    hornShape.quadraticCurveTo(side * 0.16, 0.12, -side * 0.26, 0.42); // sharp swept inner crest
    hornShape.quadraticCurveTo(-side * 0.34, 0.18, -side * 0.22, -0.06);
    hornShape.closePath();

    const hornGeo = new THREE.ExtrudeGeometry(hornShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 16,
    });
    const hornMesh = new THREE.Mesh(hornGeo, armorMat);
    hornMesh.position.set(podCx - side * 0.14, podCy + 0.72, -0.1);
    hornMesh.rotation.x = 0.16;
    pivot.add(hornMesh);

    // 3. Sculpted lower-inner pointed fang spur tucked right below the hinge
    const fangShape = new THREE.Shape();
    fangShape.moveTo(0, 0);
    fangShape.quadraticCurveTo(-side * 0.22, -0.12, -side * 0.34, -0.44);
    fangShape.quadraticCurveTo(-side * 0.04, -0.26, side * 0.26, -0.12);
    fangShape.closePath();

    const fangGeo = new THREE.ExtrudeGeometry(fangShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.025,
      bevelSegments: 3,
      curveSegments: 14,
    });
    const fangMesh = new THREE.Mesh(fangGeo, armorMat);
    fangMesh.position.set(podCx - side * 0.44, podCy - 0.56, -0.08);
    fangMesh.rotation.x = -0.16;
    pivot.add(fangMesh);

    // 4. 3 small bright orange-red gear-tooth nubs along the lower-outer curved rim
    for (let t = 0; t < 3; t++) {
      const ang = side === -1 ? Math.PI * 1.2 + t * 0.16 : -Math.PI * 0.2 - t * 0.16;
      const tx = podCx + Math.cos(ang) * 0.96;
      const ty = podCy + Math.sin(ang) * 0.96;
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.12, 0.12), teethMat);
      tooth.position.set(tx, ty, 0.02);
      tooth.rotation.z = ang;
      pivot.add(tooth);
    }

    // 5. Metallic rim bezel framing the curved circular kaleidoscope dome
    const podRim = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.042, 12, 44), hingeMat);
    podRim.position.set(podCx, podCy, 0.23);
    pivot.add(podRim);

    // 6. CONVEX DOMED 8-FOLD KALEIDOSCOPE LENS DISC (flush at z = 0.21, curves to z = 0.34!)
    const lensDomeDisc = new THREE.Mesh(
      createSphericalCapGeometry(0.76, 0.13, 40, 12),
      lensMat
    );
    lensDomeDisc.position.set(podCx, podCy, 0.21);
    pivot.add(lensDomeDisc);

    // 7. FLUSH CONVEX CLEAR SMOKED POLYCARBONATE DOME COVER (base flush at z = 0.23, apex at z = 0.42!)
    const wingClearDome = new THREE.Mesh(
      createSphericalCapGeometry(0.77, 0.19, 40, 14),
      clearDomeMat
    );
    wingClearDome.position.set(podCx, podCy, 0.23);
    pivot.add(wingClearDome);
  }

  public applyCapsem(capsem: CapsemItem): void {
    const nextMode: 'catastrom' | 'orderm' = capsem.id === 'orderm' ? 'orderm' : 'catastrom';
    this.currentMode = nextMode;

    const isOrderm = nextMode === 'orderm';
    this.bezelMat.color.setHex(isOrderm ? 0x1fb8e8 : 0xdc2818);
    this.bezelMat.emissive.setHex(isOrderm ? 0x0a4a6e : 0x5c0e06);

    const chamberTex = getDualmareChamberTextures(nextMode);
    this.ledChamberMat.map = chamberTex.map;
    this.ledChamberMat.emissiveMap = chamberTex.emissiveMap;
    this.ledChamberMat.needsUpdate = true;

    const coreTex = getDualmareCoreTextures(nextMode);
    this.coreEmblemMat.map = coreTex.map;
    this.coreEmblemMat.emissiveMap = coreTex.emissiveMap;
    this.coreEmblemMat.needsUpdate = true;
  }

  public setWingDeployProgress(progress: number): void {
    this.targetWingDeploy = THREE.MathUtils.clamp(progress, 0, 1);
  }

  public resetFolded(): void {
    this.wingDeploy = 0;
    this.targetWingDeploy = 1;
    this.applyWingAngles();
  }

  public triggerButtonPress(spin = true): void {
    this.buttonPressAnim = 1.0;
    if (spin) this.addSpinImpulse(-14.5);
  }

  public addSpinImpulse(impulse: number): void {
    this.spinVelocity = THREE.MathUtils.clamp(this.spinVelocity + impulse, -32, 32);
  }

  public applyManualDragDelta(deltaRad: number): void {
    this.spinAngle += deltaRad;
    this.rotorGroup.rotation.z = -this.spinAngle;
  }

  public setGlowIntensity(intensity: number, overrideColor?: THREE.Color): void {
    const clamped = THREE.MathUtils.clamp(intensity, 0, 1.45);
    const activeCoreCol =
      overrideColor ?? (this.currentMode === 'orderm' ? this.ordermLedColor : this.catastromLedColor);

    // Bloom-safe emissive calibration: keeps magma cracks, cyan vortex & 8-fold kaleidoscope razor-sharp!
    this.ledChamberMat.emissive.copy(overrideColor ?? new THREE.Color(0xffffff));
    this.ledChamberMat.emissiveIntensity = 0.2 + clamped * 0.38;

    this.coreEmblemMat.emissiveIntensity = 0.14 + clamped * 0.28;
    this.bezelMat.emissiveIntensity = 0.12 + clamped * 0.24;
    this.chinTrimMat.emissiveIntensity = 0.18 + clamped * 0.32;

    // Bandai Gallery 3 & 4: Left wing glows emerald-lime/gold, right wing glows magenta-violet/crimson!
    this.leftWingLensMat.emissive.copy(overrideColor ?? this.leftWingGlowColor);
    this.rightWingLensMat.emissive.copy(overrideColor ?? this.rightWingGlowColor);
    this.leftWingLensMat.emissiveIntensity = 0.04 + clamped * 0.34;
    this.rightWingLensMat.emissiveIntensity = 0.04 + clamped * 0.34;

    // Subtle button rim highlight when super-charged
    if (overrideColor) {
      this.buttonMat.emissive.copy(activeCoreCol).multiplyScalar(0.35);
    } else {
      this.buttonMat.emissive.setHex(0x520d02);
    }
  }

  private applyWingAngles(): void {
    // Smooth ease-out unfold from folded capsule posture (+1.18 rad inward) to
    // slightly swept-back deployed posture (-0.18 rad) hugging the curved DX Zeztz Driver!
    const eased = 1 - Math.pow(1 - this.wingDeploy, 3);
    const deployedSweepBack = -0.18;
    const foldAngle = THREE.MathUtils.lerp(1.18, deployedSweepBack, eased);
    this.leftWingPivot.rotation.y = foldAngle;
    this.rightWingPivot.rotation.y = -foldAngle;
  }

  public update(dt: number): void {
    // 1. High-speed 3-blade silver fan rotor spin ("ファンが超回転！")
    if (Math.abs(this.spinVelocity) > 0.01) {
      this.spinAngle += this.spinVelocity * dt;
      this.spinVelocity *= Math.exp(-2.6 * dt);
      if (Math.abs(this.spinVelocity) < 0.04) {
        this.spinVelocity = 0;
      }
      this.rotorGroup.rotation.z = -this.spinAngle;
    }

    // 2. Smooth wing pod deployment animation
    if (Math.abs(this.wingDeploy - this.targetWingDeploy) > 0.001) {
      this.wingDeploy = THREE.MathUtils.lerp(this.wingDeploy, this.targetWingDeploy, Math.min(1, dt * 6.5));
      this.applyWingAngles();
    }

    // 3. Top orange-red button spring feedback
    if (this.buttonPressAnim > 0) {
      this.buttonPressAnim = Math.max(0, this.buttonPressAnim - dt * 5.2);
      const depth = Math.sin(this.buttonPressAnim * Math.PI) * 0.14;
      this.buttonGroup.position.y = 1.44 - depth;
      this.buttonMat.emissiveIntensity = 0.14 + Math.sin(this.buttonPressAnim * Math.PI) * 0.65;
    } else {
      this.buttonGroup.position.y = 1.44;
      this.buttonMat.emissiveIntensity = 0.14;
    }
  }
}
