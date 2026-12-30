import * as THREE from 'three';
import { CAPSEMS } from '../data/capsems';
import type { AudioEnergy, CapsemItem, DriverPhase } from '../types/driver';
import { CapsemMesh } from './CapsemMesh';

export const BREAKAM_DAWN_SPECS = {
  tiltDeg: 14,
};

function applyDawnStudioShader(
  mat: THREE.MeshPhysicalMaterial,
  options: { rimColorHex: number; rimStrength: number; cavityDarken: number; key: string }
): void {
  const rimCol = new THREE.Color(options.rimColorHex);
  mat.customProgramCacheKey = () => `dawn_1to1_v5_${options.key}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDRimColor = { value: rimCol };
    shader.uniforms.uDRimStrength = { value: options.rimStrength };
    shader.uniforms.uDCavityDarken = { value: options.cavityDarken };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform vec3 uDRimColor;
        uniform float uDRimStrength;
        uniform float uDCavityDarken;
        `
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        vec3 dViewDir = normalize(vViewPosition + vec3(1e-6));
        float dNdotV = clamp(dot(normalize(normal + vec3(1e-6)), dViewDir), 0.0001, 0.9999);
        float dContrast = mix(1.0 - uDCavityDarken, 1.08, sqrt(dNdotV));
        gl_FragColor.rgb *= dContrast;
        float dInv = 1.0 - dNdotV;
        float dFresnel = dInv * dInv * dInv;
        gl_FragColor.rgb += uDRimColor * dFresnel * uDRimStrength;
        #include <dithering_fragment>
        `
      );
  };
  mat.needsUpdate = true;
}

let crystalRibMapsCache: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let pinkEnergyMapsCache: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let violetArmorMapsCache: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;

/**
 * Generates high-detail molded translucent lavender-amethyst crystal blade albedo + bump maps
 * with fine parallel crystal striations, faceted spine bevel & sharp internal specular ribs.
 */
function getCrystalRibMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (crystalRibMapsCache) return crystalRibMapsCache;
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

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#b284f2');
  grad.addColorStop(0.35, '#d8bcff');
  grad.addColorStop(0.7, '#c298f8');
  grad.addColorStop(1, '#9868e0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, w, h);

  // Fine molded crystal flute ribs matching Bandai DX clear purple ABS
  for (let x = 0; x < w; x += 16) {
    ctx.strokeStyle = 'rgba(255, 248, 255, 0.58)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 20, h);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(92, 48, 165, 0.44)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x + 6, 0);
    ctx.lineTo(x + 26, h);
    ctx.stroke();

    bctx.strokeStyle = '#f0f0f0';
    bctx.lineWidth = 4.5;
    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.lineTo(x + 20, h);
    bctx.stroke();

    bctx.strokeStyle = '#1e1e1e';
    bctx.lineWidth = 3.5;
    bctx.beginPath();
    bctx.moveTo(x + 7, 0);
    bctx.lineTo(x + 27, h);
    bctx.stroke();
  }

  // Crisp double longitudinal crystal edge bevel highlights
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.28);
  ctx.lineTo(w, h * 0.28);
  ctx.moveTo(0, h * 0.74);
  ctx.lineTo(w, h * 0.74);
  ctx.stroke();

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(0.55, 0.55);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(0.55, 0.55);

  crystalRibMapsCache = { map, bumpMap };
  return crystalRibMapsCache;
}

/**
 * High-contrast 1024×256 molded translucent neon-pink/magenta blade graphic + bump map.
 * Recreates the exact Bandai DX Breakam Dawn internal relief artwork:
 * - Left: dragon-fang/trident silhouette
 * - Mid-left: detailed toothed cyber gear wheel
 * - Mid-right: bold angled frame blocks, diagonal lightning veins & flame tongues
 * Calibrated for rich magenta depth without blowing out to solid white!
 */
function getDawnPinkBladeMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (pinkEnergyMapsCache) return pinkEnergyMapsCache;
  const w = 1024;
  const h = 256;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = w;
  b.height = h;
  const bctx = b.getContext('2d')!;

  // Rich saturated magenta-pink base (deep enough so white relief linework pops crisply!)
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#f258c8');
  grad.addColorStop(0.28, '#dd22a0');
  grad.addColorStop(0.58, '#e834b0');
  grad.addColorStop(0.85, '#c8188c');
  grad.addColorStop(1, '#8c1064');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#505050';
  bctx.fillRect(0, 0, w, h);

  // Localized inner LED diffusion glow spots (matches real photo's 2 LED bulbs behind plastic)
  for (const [hx, r] of [
    [w * 0.36, 150],
    [w * 0.68, 140],
  ] as const) {
    const spot = ctx.createRadialGradient(hx, h * 0.48, 8, hx, h * 0.48, r);
    spot.addColorStop(0, 'rgba(255, 224, 250, 0.56)');
    spot.addColorStop(0.5, 'rgba(255, 110, 220, 0.22)');
    spot.addColorStop(1, 'rgba(220, 30, 160, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, w, h);
  }

  const drawArtwork = (target: CanvasRenderingContext2D, strokeCol: string, fillCol: string, lw: number) => {
    target.strokeStyle = strokeCol;
    target.fillStyle = fillCol;
    target.lineWidth = lw;
    target.lineJoin = 'miter';

    // 1. Left sculpted dragon-trident flame emblem near blade tip
    target.beginPath();
    target.moveTo(42, h * 0.46);
    target.lineTo(198, h * 0.2);
    target.lineTo(170, h * 0.42);
    target.lineTo(238, h * 0.48);
    target.lineTo(168, h * 0.58);
    target.lineTo(205, h * 0.8);
    target.lineTo(118, h * 0.64);
    target.closePath();
    target.fill();
    target.stroke();

    // 2. Intricate toothed cyber gear wheel (mid-left)
    const gx = 325;
    const gy = h * 0.52;
    target.beginPath();
    target.arc(gx, gy, 54, 0, Math.PI * 2);
    target.stroke();
    target.beginPath();
    target.arc(gx, gy, 28, 0, Math.PI * 2);
    target.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      target.beginPath();
      target.moveTo(gx + Math.cos(a) * 52, gy + Math.sin(a) * 52);
      target.lineTo(gx + Math.cos(a) * 74, gy + Math.sin(a) * 74);
      target.stroke();
    }

    // 3. Bold angled open-frame cyber blocks & diagonal energy rails (mid-right)
    const drawFrame = (x0: number, width: number) => {
      target.beginPath();
      target.moveTo(x0, 26);
      target.lineTo(x0 + width, 26);
      target.lineTo(x0 + width - 58, h - 26);
      target.lineTo(x0 - 58, h - 26);
      target.closePath();
      target.stroke();
      // Inner smaller window cutout
      target.beginPath();
      target.moveTo(x0 + 18, 56);
      target.lineTo(x0 + width - 22, 56);
      target.lineTo(x0 + width - 64, h - 56);
      target.lineTo(x0 - 24, h - 56);
      target.closePath();
      target.fill();
      target.stroke();
    };
    drawFrame(470, 128);
    drawFrame(645, 136);
    drawFrame(825, 118);

    // 4. Sweeping flame-wave contour along bottom & top border
    target.beginPath();
    target.moveTo(22, 22);
    target.lineTo(w - 22, 22);
    target.lineTo(w - 22, h - 22);
    target.lineTo(22, h - 22);
    target.closePath();
    target.stroke();
  };

  // Shadow pass for engraved depth
  ctx.save();
  ctx.translate(3, 3);
  drawArtwork(ctx, 'rgba(92, 8, 64, 0.65)', 'rgba(130, 14, 92, 0.25)', 8);
  ctx.restore();

  // Crisp bright pink-white molded relief lines
  drawArtwork(ctx, '#ffe8fa', 'rgba(255, 210, 245, 0.28)', 5.5);
  // Matching high-relief bump map
  drawArtwork(bctx, '#f2f2f2', '#a8a8a8', 7);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(b);
  pinkEnergyMapsCache = { map, bumpMap };
  return pinkEnergyMapsCache;
}

/**
 * Metallic deep pearl-violet armor panel-line & micro-flake albedo + bump texture.
 * Adds crisp recessed mechanical seams & specular edge catch-lines across the body & grip!
 */
function getVioletArmorMaps(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (violetArmorMapsCache) return violetArmorMapsCache;
  const s = 512;

  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const b = document.createElement('canvas');
  b.width = s;
  b.height = s;
  const bctx = b.getContext('2d')!;

  // Rich metallic pearl-violet base with subtle sheen gradient
  const grad = ctx.createLinearGradient(0, 0, s, s);
  grad.addColorStop(0, '#46387a');
  grad.addColorStop(0.45, '#3b2e68');
  grad.addColorStop(1, '#2f2454');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, s, s);

  // Subtle metallic micro-flake texture
  for (let i = 0; i < 650; i++) {
    const x = (i * 197) % s;
    const y = (i * 353) % s;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(195, 185, 255, 0.08)' : 'rgba(20, 14, 48, 0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Crisp angled mechanical panel-line seams + thin bright silver-lavender edge catch-lines
  for (let y = 64; y < s; y += 128) {
    ctx.strokeStyle = '#1d1638';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(s * 0.35, y);
    ctx.lineTo(s * 0.5, y + 36);
    ctx.lineTo(s, y + 36);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(205, 198, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y + 3);
    ctx.lineTo(s * 0.35, y + 3);
    ctx.lineTo(s * 0.5, y + 39);
    ctx.lineTo(s, y + 39);
    ctx.stroke();

    bctx.strokeStyle = '#181818';
    bctx.lineWidth = 6;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(s * 0.35, y);
    bctx.lineTo(s * 0.5, y + 36);
    bctx.lineTo(s, y + 36);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(0.32, 0.32);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(0.32, 0.32);

  violetArmorMapsCache = { map, bumpMap };
  return violetArmorMapsCache;
}

/**
 * 1:1 Precision PBR 3D DX Breakam Dawn (DXブレイカムドォーン) — Kamen Rider Dawn 2-Mode Weapon
 *
 * Proportions & multi-tier sculpted details verified millimeter-by-millimeter against real toy close-ups:
 * - Elongated, sleek horizontal-swept silhouette (Main Blade reaches x = -6.15, Grip tapers sleekly to +4.25)
 * - MAIN SWORD (Upper):
 *   - Long, sharp-pointed metallic pearl-violet inner frame wrapping the full-length glowing magenta graphic window
 *   - Razor-sharp stepped dragon-claw dorsal spine + sculpted bevel ribs & rivet bosses
 *   - Sweeping upturned translucent lavender crystal razor tip + 6 swept shark-fin lower crystal serrations
 *   - Slim 270° brushed silver Capsem ring + 7-fin front dark shroud, chamfered hot-pink slotted rotary boss,
 *     3-tube vertical pink manifold clamp & 3 pink dorsal nubs
 *   - Sleekly tapered ergonomic metallic-violet grip with recessed geometric armor lines, screw bosses & silver trigger
 * - SUB-BLADE (Lower / Front Sheath Cover Blade):
 *   - Elongated razor-tipped metallic-violet skeleton blade with raised 3D beveled truss ribs, bolt bosses,
 *     2 TRUE cutout polygonal windows spanned by 3 & 4 diagonal louver bars, and tall sharp dorsal peak
 *   - Deep hollow-walled semicircular U-cradle with stepped internal mechanical ribs + tall slender right guard horn
 *   - Gracefully upturned right pommel handle with deep thumb notch & ribbed translucent lavender crystal tail
 */
export class BreakamDawnModel {
  public readonly group = new THREE.Group();
  public readonly leverHitMesh: THREE.Mesh;
  public readonly releaseHitMesh: THREE.Mesh;
  public readonly capsemMesh: CapsemMesh;

  private readonly weaponRoot = new THREE.Group();
  private readonly mainSwordGroup = new THREE.Group();
  private readonly subBladeGroup = new THREE.Group();
  private readonly triggerGroup = new THREE.Group();
  private readonly releaseGroup = new THREE.Group();
  private readonly capsemMountGroup = new THREE.Group();

  private readonly crystalBladeMat: THREE.MeshPhysicalMaterial;
  private readonly pinkBladePanelMat: THREE.MeshStandardMaterial;
  private readonly magentaMechMat: THREE.MeshPhysicalMaterial;
  private readonly centerLight: THREE.PointLight;

  private activeCapsem: CapsemItem | null = null;
  private capsemInsertAnim = 0;
  private splitProgress = 0; // 0 = Great Sword (Sub-Blade docked flush), 1 = Dual Sword (split!)
  private triggerPressAnim = 0;
  private slashRecoilAnim = 0;
  private releasePressAnim = 0;
  private elapsed = 0;

  private readonly themeColor = new THREE.Color('#ff38be');
  private readonly accentColor = new THREE.Color('#ffa8f4');
  private readonly tempColor = new THREE.Color();

  constructor() {
    this.group.add(this.weaponRoot);
    this.weaponRoot.add(this.mainSwordGroup);
    this.weaponRoot.add(this.subBladeGroup);

    const crystalMaps = getCrystalRibMaps();
    const pinkMaps = getDawnPinkBladeMaps();
    const armorMaps = getVioletArmorMaps();

    // Rich metallic deep pearl-violet ABS (matches close-up toy plastic!)
    const metallicVioletMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: armorMaps.map,
      bumpMap: armorMaps.bumpMap,
      bumpScale: 0.018,
      roughness: 0.24,
      metalness: 0.46,
      clearcoat: 0.88,
      clearcoatRoughness: 0.11,
    });
    applyDawnStudioShader(metallicVioletMat, {
      rimColorHex: 0xc2b6ff,
      rimStrength: 0.36,
      cavityDarken: 0.34,
      key: 'metallic_violet',
    });

    // Lighter metallic lavender-indigo for raised truss borders, bevel steps & grip highlight plates
    const violetTrussMat = new THREE.MeshPhysicalMaterial({
      color: 0x4c3e84,
      roughness: 0.22,
      metalness: 0.52,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    });
    applyDawnStudioShader(violetTrussMat, {
      rimColorHex: 0xd8ceff,
      rimStrength: 0.34,
      cavityDarken: 0.28,
      key: 'violet_truss',
    });

    // Deep recessed charcoal-indigo for inner sockets, cooling louvers & bolt recesses
    const deepIndigoMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d1638,
      roughness: 0.44,
      metalness: 0.3,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
    });
    applyDawnStudioShader(deepIndigoMat, {
      rimColorHex: 0x8e82d8,
      rimStrength: 0.2,
      cavityDarken: 0.38,
      key: 'deep_indigo',
    });

    // Brushed metallic satin silver Capsem bezel ring, trigger & crisp accent trims
    const brushedSilverMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd2de,
      roughness: 0.2,
      metalness: 0.9,
      clearcoat: 0.75,
    });
    applyDawnStudioShader(brushedSilverMat, {
      rimColorHex: 0xffffff,
      rimStrength: 0.24,
      cavityDarken: 0.26,
      key: 'brushed_silver',
    });

    // Vivid hot-pink/magenta mechanical rotary boss, 3-bar manifold & dorsal nubs
    this.magentaMechMat = new THREE.MeshPhysicalMaterial({
      color: 0xea1e84,
      roughness: 0.22,
      metalness: 0.32,
      clearcoat: 0.88,
      clearcoatRoughness: 0.1,
      emissive: new THREE.Color('#480828'),
      emissiveIntensity: 0.14,
    });
    applyDawnStudioShader(this.magentaMechMat, {
      rimColorHex: 0xffa6de,
      rimStrength: 0.28,
      cavityDarken: 0.28,
      key: 'magenta_mech',
    });

    // Translucent lavender-amethyst ribbed crystal blades
    this.crystalBladeMat = new THREE.MeshPhysicalMaterial({
      color: 0xcda8ff,
      map: crystalMaps.map,
      bumpMap: crystalMaps.bumpMap,
      bumpScale: 0.036,
      roughness: 0.12,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.72,
      emissive: new THREE.Color('#8e48f8'),
      emissiveIntensity: 0.16,
      depthWrite: false,
    });

    // Main Sword's full-length backlit molded pink/magenta graphic blade window (zero white blowout!)
    this.pinkBladePanelMat = new THREE.MeshStandardMaterial({
      map: pinkMaps.map,
      bumpMap: pinkMaps.bumpMap,
      bumpScale: 0.025,
      emissive: new THREE.Color('#e82cb0'),
      emissiveMap: pinkMaps.map,
      emissiveIntensity: 0.44,
      roughness: 0.2,
      metalness: 0.1,
    });

    const addRivetBoss = (parent: THREE.Group, x: number, y: number, z: number, r = 0.055) => {
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, 0.06, 12), violetTrussMat);
      boss.rotation.x = Math.PI / 2;
      boss.position.set(x, y, z);
      parent.add(boss);
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.45, 0.07, 10), deepIndigoMat);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(x, y, z + 0.005);
      parent.add(hole);
    };

    // =========================================================================
    // 1. MAIN SWORD (UPPER) — ELONGATED 1:1 PROPORTIONS (x = -6.15 .. +4.25)
    // =========================================================================
    // Sleek dark metallic-violet inner blade frame wrapping cleanly around the long pink graphic panel
    const mainFrameShape = new THREE.Shape();
    mainFrameShape.moveTo(-1.02, 0.68);
    // Razor-sharp stepped dragon-claw dorsal spine (NOT rounded humps!)
    mainFrameShape.lineTo(-1.82, 0.78);
    mainFrameShape.lineTo(-2.12, 0.62); // Concave notch 1
    mainFrameShape.lineTo(-2.82, 0.72); // Sharp rear-pointing dorsal claw
    mainFrameShape.lineTo(-3.16, 0.58); // Concave notch 2
    mainFrameShape.lineTo(-4.72, 0.52); // Sleek straight upper bevel
    mainFrameShape.lineTo(-5.26, 0.42); // Sharp arrow-pointed inner tip!
    mainFrameShape.lineTo(-4.48, -0.36);
    mainFrameShape.quadraticCurveTo(-3.1, -0.52, -1.04, -0.44);
    mainFrameShape.closePath();

    const mainFrameGeo = new THREE.ExtrudeGeometry(mainFrameShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.052,
      bevelSize: 0.042,
      bevelSegments: 3,
      curveSegments: 24,
    });
    mainFrameGeo.translate(0, 0, -0.13);
    const mainFrameMesh = new THREE.Mesh(mainFrameGeo, metallicVioletMat);
    mainFrameMesh.castShadow = true;
    mainFrameMesh.receiveShadow = true;
    this.mainSwordGroup.add(mainFrameMesh);

    // Raised stepped aerodynamic dorsal armor rib running along top edge of main blade
    const dorsalRibShape = new THREE.Shape();
    dorsalRibShape.moveTo(-1.14, 0.68);
    dorsalRibShape.lineTo(-1.88, 0.84);
    dorsalRibShape.lineTo(-2.22, 0.62);
    dorsalRibShape.lineTo(-2.96, 0.76);
    dorsalRibShape.lineTo(-3.34, 0.56);
    dorsalRibShape.lineTo(-4.52, 0.5);
    dorsalRibShape.lineTo(-4.22, 0.36);
    dorsalRibShape.lineTo(-1.26, 0.38);
    dorsalRibShape.closePath();
    const dorsalRibGeo = new THREE.ExtrudeGeometry(dorsalRibShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.024,
      bevelSegments: 3,
    });
    dorsalRibGeo.translate(0, 0, -0.17);
    this.mainSwordGroup.add(new THREE.Mesh(dorsalRibGeo, violetTrussMat));

    // Raised lower bevel rail framing the bottom of the pink graphic window
    const lowerRailShape = new THREE.Shape();
    lowerRailShape.moveTo(-1.16, -0.28);
    lowerRailShape.lineTo(-4.42, -0.28);
    lowerRailShape.lineTo(-4.52, -0.4);
    lowerRailShape.lineTo(-1.14, -0.44);
    lowerRailShape.closePath();
    const lowerRailGeo = new THREE.ExtrudeGeometry(lowerRailShape, {
      depth: 0.32,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    lowerRailGeo.translate(0, 0, -0.16);
    this.mainSwordGroup.add(new THREE.Mesh(lowerRailGeo, violetTrussMat));

    // Molded rivet/bolt detail bosses on the Main Sword dorsal armor
    addRivetBoss(this.mainSwordGroup, -1.52, 0.54, 0.19, 0.06);
    addRivetBoss(this.mainSwordGroup, -2.55, 0.52, 0.19, 0.05);

    // FULL-LENGTH GLOWING PINK/MAGENTA MOLDED GRAPHIC WINDOW (x = -4.92 .. -1.24!)
    const pinkWinShape = new THREE.Shape();
    pinkWinShape.moveTo(-1.24, 0.32);
    pinkWinShape.lineTo(-4.92, 0.34); // Extends cleanly into the sharp arrow tip!
    pinkWinShape.lineTo(-4.24, -0.24);
    pinkWinShape.lineTo(-1.22, -0.24);
    pinkWinShape.closePath();

    const pinkWinGeo = new THREE.ShapeGeometry(pinkWinShape);
    const uvAttr = pinkWinGeo.attributes.uv;
    const posAttr = pinkWinGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      uvAttr.setXY(i, (px - -4.92) / (-1.22 - -4.92), (py - -0.24) / (0.34 - -0.24));
    }
    uvAttr.needsUpdate = true;

    const pinkWinFront = new THREE.Mesh(pinkWinGeo, this.pinkBladePanelMat);
    pinkWinFront.position.z = 0.192;
    this.mainSwordGroup.add(pinkWinFront);

    const pinkWinBack = new THREE.Mesh(pinkWinGeo, this.pinkBladePanelMat);
    pinkWinBack.position.z = -0.192;
    pinkWinBack.rotation.y = Math.PI;
    this.mainSwordGroup.add(pinkWinBack);

    // Sweeping upturned translucent lavender crystal razor tip + 6 sleek shark-fin lower serrations!
    const mainCrystalShape = new THREE.Shape();
    mainCrystalShape.moveTo(-4.25, 0.54);
    mainCrystalShape.lineTo(-4.96, 0.82); // Crisp upper crystal shoulder peak
    mainCrystalShape.quadraticCurveTo(-5.58, 0.64, -6.18, 0.68); // Upturned sweeping scimitar crystal tip!
    mainCrystalShape.quadraticCurveTo(-5.45, -0.24, -4.08, -0.84); // Swept broad crystal belly beak
    mainCrystalShape.lineTo(-4.26, -0.56); // Sharp front crystal barb
    // 6 sleek rearward shark-fin crystal teeth along the entire bottom edge (exact Photo 1!)
    const teethX = [-3.82, -3.32, -2.82, -2.32, -1.82, -1.34];
    for (const tx of teethX) {
      mainCrystalShape.lineTo(tx, -0.66);
      mainCrystalShape.lineTo(tx + 0.18, -0.5);
    }
    mainCrystalShape.lineTo(-1.12, -0.4);
    mainCrystalShape.lineTo(-4.48, -0.36);
    mainCrystalShape.lineTo(-5.26, 0.42);
    mainCrystalShape.closePath();

    const mainCrystalGeo = new THREE.ExtrudeGeometry(mainCrystalShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.052,
      bevelSize: 0.034,
      bevelSegments: 3,
      curveSegments: 22,
    });
    mainCrystalGeo.translate(0, 0, -0.055);
    this.mainSwordGroup.add(new THREE.Mesh(mainCrystalGeo, this.crystalBladeMat));

    // =========================================================================
    // 2. CENTRAL CAPSEM HUB, SLIM TWO-TONE SILVER RING & TOP MAGENTA MECHANISM
    // =========================================================================
    const mainHub = new THREE.Mesh(
      new THREE.CylinderGeometry(1.32, 1.32, 0.56, 48),
      metallicVioletMat
    );
    mainHub.rotation.x = Math.PI / 2;
    mainHub.position.z = -0.04;
    this.mainSwordGroup.add(mainHub);

    // Sleek stepped dark-violet outer collar framing the silver bezel
    const outerCollar = new THREE.Mesh(
      new THREE.TorusGeometry(1.27, 0.065, 14, 56),
      deepIndigoMat
    );
    outerCollar.position.z = 0.22;
    this.mainSwordGroup.add(outerCollar);

    // Slim, crisp 270° brushed metallic silver bezel ring (matches Photo 1 thickness!)
    const silverArcRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.16, 0.095, 18, 60, Math.PI * 1.52),
      brushedSilverMat
    );
    silverArcRing.position.z = 0.26;
    silverArcRing.rotation.z = Math.PI * 0.44;
    this.mainSwordGroup.add(silverArcRing);

    const darkArcRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.16, 0.092, 16, 32, Math.PI * 0.54),
      deepIndigoMat
    );
    darkArcRing.position.z = 0.25;
    darkArcRing.rotation.z = -Math.PI * 0.1;
    this.mainSwordGroup.add(darkArcRing);

    const bayWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1.04, 1.0, 0.56, 48, 1, true),
      deepIndigoMat
    );
    bayWall.rotation.x = Math.PI / 2;
    bayWall.position.z = 0.04;
    this.mainSwordGroup.add(bayWall);

    const bayBack = new THREE.Mesh(new THREE.CircleGeometry(1.01, 48), deepIndigoMat);
    bayBack.position.z = -0.23;
    this.mainSwordGroup.add(bayBack);

    // TOP MAGENTA MECHANISM (Exact Photo 1 at 11–1 o'clock):
    // a) Sleek dark-violet cowling with 7 sharp horizontal front cooling fins
    const cowlShape = new THREE.Shape();
    cowlShape.moveTo(-1.06, 0.84);
    cowlShape.lineTo(-0.74, 1.58);
    cowlShape.quadraticCurveTo(-0.32, 1.82, 0.36, 1.44);
    cowlShape.lineTo(0.44, 1.02);
    cowlShape.closePath();
    const cowlGeo = new THREE.ExtrudeGeometry(cowlShape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.036,
      bevelSize: 0.028,
      bevelSegments: 3,
    });
    cowlGeo.translate(0, 0, -0.18);
    this.mainSwordGroup.add(new THREE.Mesh(cowlGeo, deepIndigoMat));

    for (let r = 0; r < 7; r++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.046, 0.41), violetTrussMat);
      fin.position.set(-0.88 + r * 0.038, 0.96 + r * 0.09, 0);
      fin.rotation.z = -0.26;
      this.mainSwordGroup.add(fin);
    }

    // b) Chamfered Hot-Pink Circular Rotary Boss with raised rim + recessed diagonal screw bar
    const pinkBoss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.31, 0.5, 28),
      this.magentaMechMat
    );
    pinkBoss.rotation.x = Math.PI / 2;
    pinkBoss.position.set(-0.46, 1.28, 0.08);
    this.mainSwordGroup.add(pinkBoss);

    const bossRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.25, 0.035, 10, 28),
      this.magentaMechMat
    );
    bossRim.position.set(-0.46, 1.28, 0.335);
    this.mainSwordGroup.add(bossRim);

    const bossSlot = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.075, 0.05), deepIndigoMat);
    bossSlot.position.set(-0.46, 1.28, 0.34);
    bossSlot.rotation.z = -0.68;
    this.mainSwordGroup.add(bossSlot);

    // c) Horizontal pink link + 3-tube vertical pink manifold clamp with crisp dark separation
    const pinkLink = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.3), this.magentaMechMat);
    pinkLink.position.set(-0.08, 1.26, 0.1);
    this.mainSwordGroup.add(pinkLink);

    for (let m = 0; m < 3; m++) {
      const tube = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.24, 6, 12), this.magentaMechMat);
      tube.position.set(0.11 + m * 0.125, 1.3 - m * 0.04, 0.14);
      tube.rotation.z = -0.18;
      this.mainSwordGroup.add(tube);
    }

    // d) 3 small rounded pink dorsal nubs peeking above the top fin
    for (let n = 0; n < 3; n++) {
      const nub = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.11, 6, 10), this.magentaMechMat);
      nub.position.set(-0.38 + n * 0.21, 1.72 - n * 0.08, 0.0);
      nub.rotation.z = -0.35;
      this.mainSwordGroup.add(nub);
    }

    // Embedded 1:1 spherical CapsemMesh
    this.capsemMesh = new CapsemMesh(CAPSEMS.find((c) => c.id === 'punish') ?? CAPSEMS[0]);
    this.capsemMesh.group.visible = false;
    this.capsemMountGroup.position.set(0, 0, 0.32);
    this.capsemMountGroup.add(this.capsemMesh.group);
    this.mainSwordGroup.add(this.capsemMountGroup);

    // =========================================================================
    // 3. SLEEK TAPERED ERGONOMIC GRIP (Exact Photo 1 Tapered Pommel & Panel Lines!)
    // =========================================================================
    const gripShape = new THREE.Shape();
    gripShape.moveTo(0.84, 0.86);
    gripShape.quadraticCurveTo(1.42, 0.82, 1.92, 1.08); // Ergonomic upper shoulder hump
    gripShape.bezierCurveTo(2.68, 1.12, 3.55, 0.72, 4.32, 0.08); // Sleek downward taper to pommel!
    gripShape.lineTo(4.12, -0.34); // Narrow angled pommel heel (NOT a fat vertical block!)
    gripShape.lineTo(3.52, -0.16);
    // 3 gentle realistic ergonomic finger scallops along lower edge
    gripShape.quadraticCurveTo(3.12, 0.08, 2.74, -0.02);
    gripShape.quadraticCurveTo(2.36, 0.24, 2.02, 0.14);
    gripShape.quadraticCurveTo(1.68, 0.36, 1.32, 0.16);
    gripShape.lineTo(1.06, -0.32);
    gripShape.closePath();

    const gripGeo = new THREE.ExtrudeGeometry(gripShape, {
      depth: 0.4,
      bevelEnabled: true,
      bevelThickness: 0.085,
      bevelSize: 0.068,
      bevelSegments: 4,
      curveSegments: 24,
    });
    gripGeo.translate(0, 0, -0.2);
    const gripMesh = new THREE.Mesh(gripGeo, metallicVioletMat);
    gripMesh.castShadow = true;
    this.mainSwordGroup.add(gripMesh);

    // Stepped sculpted side grip-scale armor overlay + angular rear pommel recess (exact Photo 1!)
    const scaleShape = new THREE.Shape();
    scaleShape.moveTo(1.88, 0.88);
    scaleShape.bezierCurveTo(2.58, 0.88, 3.28, 0.56, 3.92, 0.06);
    scaleShape.lineTo(3.68, -0.06);
    scaleShape.quadraticCurveTo(2.88, 0.4, 2.04, 0.54);
    scaleShape.closePath();
    const scaleGeo = new THREE.ExtrudeGeometry(scaleShape, {
      depth: 0.48,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.022,
      bevelSegments: 3,
    });
    scaleGeo.translate(0, 0, -0.24);
    this.mainSwordGroup.add(new THREE.Mesh(scaleGeo, violetTrussMat));

    // Recessed angled dark pommel detail slot & 2 molded circular screw bosses on the grip (Photo 1!)
    const pommelRecess = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.5), deepIndigoMat);
    pommelRecess.position.set(3.54, 0.16, 0);
    pommelRecess.rotation.z = -0.68;
    this.mainSwordGroup.add(pommelRecess);

    addRivetBoss(this.mainSwordGroup, 2.52, 0.54, 0.255, 0.055);
    addRivetBoss(this.mainSwordGroup, 3.24, 0.28, 0.255, 0.05);

    // Metallic silver-indigo curved trigger tucked inside the front finger-well
    this.triggerGroup.position.set(1.66, 0.2, 0);
    const trigShape = new THREE.Shape();
    trigShape.moveTo(-0.08, 0.12);
    trigShape.lineTo(0.14, 0.08);
    trigShape.quadraticCurveTo(0.06, -0.14, 0.22, -0.24);
    trigShape.lineTo(0.02, -0.28);
    trigShape.quadraticCurveTo(-0.14, -0.1, -0.08, 0.12);
    trigShape.closePath();
    const trigGeo = new THREE.ExtrudeGeometry(trigShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.016,
      bevelSegments: 2,
    });
    trigGeo.translate(0, 0, -0.08);
    this.triggerGroup.add(new THREE.Mesh(trigGeo, brushedSilverMat));
    this.mainSwordGroup.add(this.triggerGroup);

    // Generous invisible raycast hit-box over the grip & trigger (maps to 'lever' action!)
    this.leverHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 1.75, 1.15),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.leverHitMesh.position.set(2.55, 0.32, 0.15);
    this.leverHitMesh.userData = { interactive: 'lever' };
    this.mainSwordGroup.add(this.leverHitMesh);

    // Upper-Right Capsem Release Button
    this.releaseGroup.position.set(0.84, 1.1, 0.16);
    this.releaseGroup.rotation.z = -0.38;
    this.releaseGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.26), deepIndigoMat));
    this.mainSwordGroup.add(this.releaseGroup);

    this.releaseHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.56, 0.72),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.releaseHitMesh.position.set(0.84, 1.12, 0.2);
    this.releaseHitMesh.userData = { interactive: 'release' };
    this.mainSwordGroup.add(this.releaseHitMesh);

    // =========================================================================
    // 4. SUB-BLADE (LOWER / FRONT SHEATH COVER BLADE — 1:1 SCULPTED TRUSS!)
    //    Matches Photo 1 bottom piece: razor-tipped blade, raised 3D beveled truss frame,
    //    2 TRUE polygonal cutout windows (3 & 4 louver bars), tall dorsal peak,
    //    hollow ribbed U-cradle, tall guard horn & upturned crystal-edged pommel grip!
    // =========================================================================
    const subShape = new THREE.Shape();
    subShape.moveTo(-4.62, -0.24); // Razor-sharp elongated dark-violet blade tip!
    subShape.lineTo(-3.45, 0.22);
    subShape.lineTo(-2.12, 0.52);
    subShape.lineTo(-1.42, 0.74); // Tall sharp pointed dragon-fin peak before U-cradle!
    subShape.lineTo(-1.14, 0.24);
    // Deep semicircular U-shaped cradle hugging bottom half of Capsem hub
    subShape.bezierCurveTo(-0.74, -0.84, 0.74, -0.84, 1.14, -0.06);
    subShape.lineTo(1.16, 0.42); // Tall slender forward-hooked guard horn (exact Photo 1!)
    subShape.lineTo(1.38, 0.36);
    subShape.quadraticCurveTo(1.48, -0.14, 1.72, -0.26);
    // Gracefully upturned right off-hand pommel handle (matches Photo 1 bottom-right!)
    subShape.quadraticCurveTo(2.45, -0.26, 3.32, 0.04);
    subShape.quadraticCurveTo(3.72, 0.14, 3.88, -0.12);
    subShape.quadraticCurveTo(3.45, -0.34, 2.74, -0.58);
    // Deep semicircular finger-hook cutout underneath sub-blade handle!
    subShape.quadraticCurveTo(2.26, -0.62, 1.98, -0.94);
    subShape.quadraticCurveTo(1.74, -0.78, 1.48, -1.04);
    subShape.quadraticCurveTo(0.28, -1.36, -0.98, -0.82);
    subShape.lineTo(-1.46, -0.44);
    subShape.lineTo(-4.46, -0.48);
    subShape.closePath();

    // TRUE CUTOUT WINDOW #1 (Left tilted polygonal window — 3 louver bars!)
    const win1 = new THREE.Path();
    win1.moveTo(-3.84, -0.08);
    win1.lineTo(-3.04, 0.2);
    win1.lineTo(-2.82, -0.26);
    win1.lineTo(-3.68, -0.34);
    win1.closePath();
    subShape.holes.push(win1);

    // TRUE CUTOUT WINDOW #2 (Right larger curved-top trapezoid window — 4 louver bars!)
    const win2 = new THREE.Path();
    win2.moveTo(-2.58, 0.28);
    win2.lineTo(-1.66, 0.48);
    win2.lineTo(-1.48, -0.18);
    win2.lineTo(-2.42, -0.26);
    win2.closePath();
    subShape.holes.push(win2);

    const subGeo = new THREE.ExtrudeGeometry(subShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.044,
      bevelSize: 0.032,
      bevelSegments: 3,
      curveSegments: 24,
    });
    subGeo.translate(0, 0, -0.1);
    const subArmorMesh = new THREE.Mesh(subGeo, metallicVioletMat);
    subArmorMesh.castShadow = true;
    subArmorMesh.receiveShadow = true;
    this.subBladeGroup.add(subArmorMesh);

    // Raised 3D beveled diagonal structural truss rib between Window #1 and Window #2 + lower spine
    const trussBar1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, 0.27), violetTrussMat);
    trussBar1.position.set(-2.72, 0.02, 0.01);
    trussBar1.rotation.z = 0.28;
    this.subBladeGroup.add(trussBar1);

    const trussSpine = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.13, 0.26), violetTrussMat);
    trussSpine.position.set(-2.98, -0.38, 0.01);
    trussSpine.rotation.z = 0.02;
    this.subBladeGroup.add(trussSpine);

    // Sculpted raised bevel rim curving along the bottom of the U-cradle & right pommel spine
    const cradleRimPts = [
      new THREE.Vector3(-1.35, -0.44, 0.11),
      new THREE.Vector3(-0.62, -0.92, 0.12),
      new THREE.Vector3(0.48, -1.04, 0.12),
      new THREE.Vector3(1.56, -0.82, 0.12),
      new THREE.Vector3(2.48, -0.36, 0.11),
      new THREE.Vector3(3.48, -0.06, 0.1),
    ];
    const cradleRimTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cradleRimPts), 24, 0.052, 8, false),
      violetTrussMat
    );
    this.subBladeGroup.add(cradleRimTube);

    // 3 diagonal louver bars across Window #1 & 4 diagonal louver bars across Window #2
    for (const bx of [-3.54, -3.32, -3.1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.44, 0.2), violetTrussMat);
      bar.position.set(bx, -0.1, 0.01);
      bar.rotation.z = 0.44;
      this.subBladeGroup.add(bar);
    }
    for (const bx of [-2.34, -2.14, -1.94, -1.74]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.62, 0.2), violetTrussMat);
      bar.position.set(bx, 0.08, 0.01);
      bar.rotation.z = 0.44;
      this.subBladeGroup.add(bar);
    }

    // Molded rivet/bolt detail bosses on the Sub-Blade truss junctions (exact Photo 1!)
    addRivetBoss(this.subBladeGroup, -4.18, -0.28, 0.145, 0.045);
    addRivetBoss(this.subBladeGroup, -2.74, 0.24, 0.145, 0.055);
    addRivetBoss(this.subBladeGroup, -1.48, 0.48, 0.145, 0.05);
    addRivetBoss(this.subBladeGroup, 1.32, -0.56, 0.145, 0.055);

    // Molded internal dark-indigo mechanical ribs inside the concave U-cradle
    for (let k = -3; k <= 3; k++) {
      const ang = -Math.PI * 0.5 + k * 0.28;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.22, 0.24), deepIndigoMat);
      rib.position.set(Math.cos(ang) * 0.96, Math.sin(ang) * 0.96 - 0.1, -0.02);
      rib.rotation.z = ang;
      this.subBladeGroup.add(rib);
    }

    // Translucent lavender fluted crystal lower blade on Sub-Blade + sharp rearward barb tooth (Photo 1!)
    const subCrystalShape = new THREE.Shape();
    subCrystalShape.moveTo(-4.62, -0.34);
    subCrystalShape.lineTo(-5.08, -0.56); // Sharp crystal front tip
    subCrystalShape.quadraticCurveTo(-4.12, -0.94, -3.02, -0.96); // Deep faceted crystal belly
    subCrystalShape.lineTo(-1.38, -0.66);
    subCrystalShape.lineTo(-1.02, -0.84); // Sharp rearward crystal triangle barb!
    subCrystalShape.lineTo(-1.32, -0.4);
    subCrystalShape.lineTo(-4.46, -0.44);
    subCrystalShape.closePath();

    const subCrystalGeo = new THREE.ExtrudeGeometry(subCrystalShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.046,
      bevelSize: 0.032,
      bevelSegments: 3,
      curveSegments: 20,
    });
    subCrystalGeo.translate(0, 0, -0.055);
    this.subBladeGroup.add(new THREE.Mesh(subCrystalGeo, this.crystalBladeMat));

    // Translucent lavender ribbed crystal tail along bottom-right of Sub-Blade pommel handle!
    const pommelCrystalShape = new THREE.Shape();
    pommelCrystalShape.moveTo(2.26, -0.64);
    pommelCrystalShape.quadraticCurveTo(3.15, -0.46, 3.84, -0.14);
    pommelCrystalShape.lineTo(4.06, -0.34);
    pommelCrystalShape.quadraticCurveTo(3.26, -0.78, 2.38, -0.86);
    pommelCrystalShape.closePath();
    const pommelCrystalGeo = new THREE.ExtrudeGeometry(pommelCrystalShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.028,
      bevelSegments: 3,
    });
    pommelCrystalGeo.translate(0, 0, -0.05);
    this.subBladeGroup.add(new THREE.Mesh(pommelCrystalGeo, this.crystalBladeMat));

    // Docked flush in front of Main Sword's pink blade face (Great Sword Mode!)
    this.subBladeGroup.position.set(0, -0.14, 0.25);

    // =========================================================================
    // 5. DYNAMIC LIGHTING
    // =========================================================================
    this.centerLight = new THREE.PointLight(0xff3ec4, 1.25, 9.5, 1.8);
    this.centerLight.position.set(-0.6, 0.2, 2.4);
    this.weaponRoot.add(this.centerLight);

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
          this.capsemMesh.addSpinImpulse(-7.5);
        }
      }
      if (instant) {
        const wantSplit =
          phase === 'transformed' || phase === 'finisher_ready' || phase === 'super_finisher_ready';
        this.splitProgress = wantSplit ? 1.0 : 0.0;
      }
    } else {
      this.capsemMesh.group.visible = false;
      this.capsemInsertAnim = 0;
      if (instant) this.splitProgress = 0;
    }
  }

  public triggerAttackRecoil(): void {
    this.triggerPressAnim = 1.0;
    this.slashRecoilAnim = 1.0;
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

    // 1. Trigger pull & crisp slash recoil
    this.triggerPressAnim = Math.max(0, this.triggerPressAnim - dt * 5.2);
    this.slashRecoilAnim = Math.max(0, this.slashRecoilAnim - dt * 3.4);
    this.triggerGroup.rotation.z = Math.sin(this.triggerPressAnim * Math.PI) * 0.34;

    const recoilAngle = Math.sin(this.slashRecoilAnim * Math.PI) * 0.08;
    this.weaponRoot.rotation.z = recoilAngle;
    this.weaponRoot.position.y = Math.sin(this.elapsed * 1.8) * 0.03;

    // 2. Release button micro-recoil
    this.releasePressAnim = Math.max(0, this.releasePressAnim - dt * 5.0);
    this.releaseGroup.position.y = 1.1 - Math.sin(this.releasePressAnim * Math.PI) * 0.08;

    // 3. Great Sword (0: Sub-Blade docked flush) <-> Dual Sword (1: Photo 1 showcase split!)
    const wantSplit =
      phase === 'transformed' || phase === 'finisher_ready' || phase === 'super_finisher_ready';
    const targetSplit = wantSplit ? 1.0 : 0.0;
    this.splitProgress = THREE.MathUtils.lerp(this.splitProgress, targetSplit, Math.min(1, dt * 6.5));
    const sp = this.splitProgress;
    const hoverBob = sp > 0.08 ? Math.sin(this.elapsed * 3.0) * 0.04 * sp : 0;

    this.mainSwordGroup.position.set(0, 0.62 * sp, 0);
    this.subBladeGroup.position.set(0.36 * sp, -0.14 - 1.56 * sp + hoverBob, 0.25 + 0.14 * sp);
    this.subBladeGroup.rotation.z = -0.05 * sp;

    // 4. Capsem insertion arc
    if (this.activeCapsem) {
      this.capsemInsertAnim = Math.min(1.0, this.capsemInsertAnim + dt * 1.55);
      const t = this.capsemInsertAnim;
      const ease = 1 - Math.pow(1 - t, 3);
      this.capsemMountGroup.position.set(0, (1 - ease) * 1.4, 0.32 + (1 - ease) * 2.1);
      this.capsemMountGroup.scale.setScalar(0.84 + 0.16 * ease);
    }
    this.capsemMesh.update(dt);

    // 5. Bloom-Safe Backlit Molded Pink Graphic Panel & Lavender Crystal LED State Machine
    const audioBoost = audio.overall * 0.4 + audio.bass * 0.3;
    const pulseFast = 0.5 + 0.5 * Math.sin(this.elapsed * 14);
    const pulseSlow = 0.5 + 0.5 * Math.sin(this.elapsed * 3.5);

    let glow = 0.25;
    if (phase === 'inserted') {
      glow = 0.44 + pulseSlow * 0.18;
    } else if (phase === 'henshin_ready') {
      glow = 0.56 + pulseFast * 0.22;
    } else if (phase === 'transformed') {
      glow = 0.64 + burst * 0.24 + audioBoost * 0.18;
    } else if (phase === 'finisher_ready' || phase === 'super_finisher_ready') {
      glow = 0.72 + pulseFast * 0.24 + audioBoost * 0.22;
    }

    this.tempColor.copy(this.themeColor).lerp(this.accentColor, 0.14 * pulseFast);
    this.pinkBladePanelMat.emissive.copy(this.themeColor);
    // Strictly below bloom blowout so the intricate dragon/gear/frame linework stays razor-sharp!
    this.pinkBladePanelMat.emissiveIntensity = Math.min(0.62, 0.24 + glow * 0.44);

    this.crystalBladeMat.emissive.copy(this.tempColor);
    this.crystalBladeMat.emissiveIntensity = Math.min(0.5, 0.1 + glow * 0.34);

    this.magentaMechMat.emissive.copy(this.themeColor).multiplyScalar(0.22);
    this.magentaMechMat.emissiveIntensity = Math.min(0.32, 0.08 + glow * 0.16);

    this.centerLight.color.copy(this.tempColor);
    this.centerLight.intensity = Math.min(2.1, 0.55 + glow * 0.95 + burst * 0.6);

    if (this.activeCapsem) {
      const capGlow =
        phase === 'transformed' || phase === 'super_finisher_ready'
          ? 0.88 + burst * 0.26
          : phase === 'henshin_ready' || phase === 'finisher_ready'
            ? 0.74 + pulseFast * 0.18
            : 0.48;
      this.capsemMesh.setGlowIntensity(capGlow);
    }
  }
}
