import * as THREE from 'three';

let emblemTexturesCache: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null = null;

/**
 * Draws the 1:1 authentic Bandai DX Ex-Dream Rise Capsem internal pixel-art pattern
 * (verified against official DX photo & Kodansha reference):
 * - Stepped pixel-mosaic radial sunburst (alternating golden-yellow, crisp white, dark charcoal)
 * - Central pixel-art Kamen Rider Zeztz Ex-Dream head/bust crest:
 *   dark indigo-charcoal helmet, crimson-vermilion spiky crown & V-antennae,
 *   and glowing turquoise-teal compound eyes & collar accents.
 */
export function drawExdreamCapsemEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  isEmissive: boolean
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  // Render on an authentic 40x40 pixel grid then stamp crisply onto the circular face
  const grid = 40;
  const cell = (radius * 2) / grid;
  const originX = cx - radius;
  const originY = cy - radius;

  const setPx = (gx: number, gy: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(
      Math.floor(originX + gx * cell),
      Math.floor(originY + gy * cell),
      Math.ceil(cell),
      Math.ceil(cell)
    );
  };

  // 1. Stepped pixel-art radial sunburst background (charcoal / golden-yellow / crisp white)
  const half = grid / 2;
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      const dx = gx + 0.5 - half;
      const dy = gy + 0.5 - half;
      const dist = Math.hypot(dx, dy);
      if (dist > half + 0.8) continue;

      const angle = Math.atan2(dy, dx); // -PI..PI
      const sector = Math.floor(((angle + Math.PI) / (Math.PI * 2)) * 24) % 24;
      const mod = sector % 3;

      let col: string;
      if (mod === 0) {
        col = isEmissive ? '#e0b818' : '#e8be1c'; // golden-yellow pixel ray
      } else if (mod === 1) {
        col = isEmissive ? '#242934' : '#323640'; // dark charcoal pixel ray
      } else {
        col = isEmissive ? '#d8dcd6' : '#f0efe6'; // crisp white pixel ray
      }

      // Inner dark halo ring around the Rider silhouette so the character pops cleanly
      if (dist < 11.2 && dist > 8.6 && (gx + gy) % 2 === 0) {
        col = isEmissive ? '#1c2430' : '#2a2e38';
      }
      setPx(gx, gy, col);
    }
  }

  // 2. Central Pixel-Art Kamen Rider Zeztz Ex-Dream Head & Shoulder Crest (1:1 matching close-up!)
  // Palette codes:
  // K = dark charcoal/indigo armor, S = slate metallic highlight,
  // R = crimson red crest/crown, O = vermilion orange flare,
  // T = turquoise-teal compound eyes & chest wings, W = bright specular pixel
  const pal: Record<string, string> = isEmissive
    ? {
        K: '#202636',
        S: '#4e5a74',
        R: '#e01c28',
        O: '#f05c20',
        T: '#10c4c8',
        W: '#ffe8b0',
      }
    : {
        K: '#2c303e',
        S: '#5a647a',
        R: '#d81e2a',
        O: '#f26224',
        T: '#14aeb8',
        W: '#fff0c4',
      };

  // 22x22 pixel sprite centered at (9, 9) -> (31, 31)
  const sprite = [
    '.........R..R.........',
    '........RR..RR........',
    '.......RRO..ORR.......',
    '....R..RRO..ORR..R....',
    '...RR..RRRWWWRR..RR...',
    '...RRO.RRRRRRRR.ORR...',
    '....RROKRRRRRRKORR....',
    '..TT.RRKKRRRRKKRR.TT..',
    '.TTTT.KKKRRRRKKK.TTTT.',
    '.TTKT.KTTKKKKTTK.TKTT.',
    '..KKK.KTTKSSKTTK.KKK..',
    '....KKKSSKSSKSSKKK....',
    '....KKKSSSSSSSSKKK....',
    '...TKKKSKRRRRKSKKKT...',
    '..TTKKKKKRRRRKKKKKTT..',
    '..TTKKSSKKKKKKSSKKTT..',
    '...KKKSSKTTTTKSSKKK...',
    '....KKKSKTTTTKSKKK....',
    '.....KKKKSSSSKKKK.....',
    '......KKKKKKKKKK......',
    '.......KKK..KKK.......',
    '......................',
  ];

  const offX = 9;
  const offY = 9;
  for (let sy = 0; sy < sprite.length; sy++) {
    const row = sprite[sy];
    for (let sx = 0; sx < row.length; sx++) {
      const ch = row[sx];
      if (ch !== '.' && pal[ch]) {
        setPx(offX + sx, offY + sy, pal[ch]);
      }
    }
  }

  ctx.restore();
}

function getExdreamEmblemTextures(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  if (emblemTexturesCache) return emblemTexturesCache;
  const size = 256;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  drawExdreamCapsemEmblem(albedoCanvas.getContext('2d')!, size / 2, size / 2, size * 0.48, false);

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = size;
  emisCanvas.height = size;
  drawExdreamCapsemEmblem(emisCanvas.getContext('2d')!, size / 2, size / 2, size * 0.48, true);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emisCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;

  emblemTexturesCache = { map, emissiveMap };
  return emblemTexturesCache;
}

/**
 * 1:1 3D Bandai DX Ex-Dream Capsem (エクスドリームカプセム) matching the official product photo:
 * - Wide mint-turquoise UFO/saucer stepped outer ring (R = 1.18) with concentric bevel grooves & 6 side directional ridges
 * - Prominent 3D diamond-faceted clear hemispherical mirror-ball crystal dome protruding boldly forward
 * - Fluted radial crystal collar & rotating prismatic rainbow mirror-ball core inside
 */
export class ExdreamCapsemMesh {
  public readonly group = new THREE.Group();
  private readonly rotorGroup = new THREE.Group();

  private readonly matOuterShell: THREE.MeshPhysicalMaterial;
  private readonly matCrystalDome: THREE.MeshPhysicalMaterial;
  private readonly matCrystalCollar: THREE.MeshPhysicalMaterial;
  private readonly matEmblem: THREE.MeshStandardMaterial;
  private readonly matCoreGlow: THREE.MeshBasicMaterial;
  private readonly centerLight: THREE.PointLight;

  private spinVelocity = 0;
  private elapsed = 0;
  private readonly defaultGlowColor = new THREE.Color(0x52fff0);

  constructor() {
    this.group.name = 'ExdreamCapsemMesh';
    this.group.visible = false;

    // 1. Official Bandai Mint-Turquoise / Emerald-Teal Saucer Body Material
    this.matOuterShell = new THREE.MeshPhysicalMaterial({
      color: 0x22a69c,
      emissive: new THREE.Color(0x0a4a44),
      emissiveIntensity: 0.14,
      metalness: 0.12,
      roughness: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.2,
    });

    const matRimAccent = new THREE.MeshPhysicalMaterial({
      color: 0x168078,
      metalness: 0.16,
      roughness: 0.3,
      clearcoat: 0.72,
    });

    // Main wide turquoise saucer flange (R = 1.16, overlaps central red collar 1:1 like Bandai photo!)
    const saucerProfile = new THREE.Shape();
    saucerProfile.absarc(0, 0, 1.15, 0, Math.PI * 2, false);
    const saucerHole = new THREE.Path();
    saucerHole.absarc(0, 0, 0.74, 0, Math.PI * 2, true);
    saucerProfile.holes.push(saucerHole);

    const saucerGeo = new THREE.ExtrudeGeometry(saucerProfile, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.095,
      bevelSize: 0.055,
      bevelSegments: 5,
      curveSegments: 64,
    });
    saucerGeo.translate(0, 0, -0.14);
    this.group.add(new THREE.Mesh(saucerGeo, this.matOuterShell));

    // Concentric stepped front bevel rings (gives the exact sleek concentric turquoise bands in front view!)
    const outerGrooveRing = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.032, 12, 64), matRimAccent);
    outerGrooveRing.position.z = 0.18;
    this.group.add(outerGrooveRing);

    const midStepRing = new THREE.Mesh(new THREE.TorusGeometry(0.91, 0.048, 14, 64), this.matOuterShell);
    midStepRing.scale.set(1, 1, 0.7);
    midStepRing.position.z = 0.21;
    this.group.add(midStepRing);

    const innerCollarRing = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.038, 12, 64), matRimAccent);
    innerCollarRing.position.z = 0.23;
    this.group.add(innerCollarRing);

    // 6 Sculpted Directional Side-Skirt Ridges around the UFO rim (matching the 3/4 Bandai inset!)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pivot = new THREE.Group();
      pivot.rotation.z = a;

      const lugShape = new THREE.Shape();
      lugShape.moveTo(1.05, -0.18);
      lugShape.quadraticCurveTo(1.22, 0.04, 1.18, 0.24);
      lugShape.lineTo(1.09, 0.22);
      lugShape.quadraticCurveTo(1.08, 0.0, 1.0, -0.16);
      lugShape.closePath();

      const lugGeo = new THREE.ExtrudeGeometry(lugShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      lugGeo.translate(0, 0, -0.12);
      pivot.add(new THREE.Mesh(lugGeo, this.matOuterShell));
      this.group.add(pivot);
    }

    // Rear cylindrical locking barrel seating solidly into the driver socket
    const rearBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.74, 0.4, 40),
      matRimAccent
    );
    rearBarrel.rotation.x = Math.PI * 0.5;
    rearBarrel.position.z = -0.26;
    this.group.add(rearBarrel);

    // 2. Rotating Mirror-Ball Crystal Dome Assembly
    this.rotorGroup.name = 'ExdreamCapsemRotor';
    this.group.add(this.rotorGroup);

    // Clear fluted radial crystal base collar around the hemisphere base (R = 0.64..0.79)
    this.matCrystalCollar = new THREE.MeshPhysicalMaterial({
      color: 0x86a8b8,
      emissive: new THREE.Color(0x28c8c0),
      emissiveIntensity: 0.18,
      metalness: 0.12,
      roughness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.65,
      flatShading: true,
    });
    const collarGeo = new THREE.TorusGeometry(0.71, 0.088, 6, 20);
    collarGeo.scale(1.0, 1.0, 0.75);
    const collarMesh = new THREE.Mesh(collarGeo, this.matCrystalCollar);
    collarMesh.position.z = 0.24;
    this.rotorGroup.add(collarMesh);

    // Inner backlit pixel-art Rider disc (matte printed lenticular surface so there is ZERO specular glare hotspot!)
    const { map, emissiveMap } = getExdreamEmblemTextures();
    this.matEmblem = new THREE.MeshStandardMaterial({
      color: 0xccd4de,
      map,
      emissiveMap,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.28,
      roughness: 0.78,
      metalness: 0.0,
    });
    const innerCoreDomeGeo = new THREE.SphereGeometry(0.62, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.46);
    innerCoreDomeGeo.rotateX(Math.PI * 0.5);
    innerCoreDomeGeo.scale(1.0, 1.0, 0.28);
    const innerCoreMesh = new THREE.Mesh(innerCoreDomeGeo, this.matEmblem);
    innerCoreMesh.position.z = 0.22;
    this.rotorGroup.add(innerCoreMesh);

    // Flat circular base disc right behind the core so there are zero dark gaps from any angle
    const coreBackDisc = new THREE.Mesh(new THREE.CircleGeometry(0.64, 48), this.matEmblem);
    coreBackDisc.position.z = 0.215;
    this.rotorGroup.add(coreBackDisc);

    // Prominent 3D Diamond-Faceted Mirror-Ball Clear Hemisphere Dome (crystal-clear, zero white glare washout!)
    const domeGeo = new THREE.SphereGeometry(0.71, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
    domeGeo.rotateX(Math.PI * 0.5);
    domeGeo.scale(1.0, 1.0, 0.78);
    this.matCrystalDome = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0.0,
      metalness: 0.02,
      roughness: 0.12,
      transparent: true,
      opacity: 0.12,
      clearcoat: 0.5,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.35,
      flatShading: true,
      depthWrite: false,
    });
    const domeMesh = new THREE.Mesh(domeGeo, this.matCrystalDome);
    domeMesh.position.z = 0.22;
    this.rotorGroup.add(domeMesh);

    // Subtle outer rim glow only (never covers the center rainbow emblem!)
    this.matCoreGlow = new THREE.MeshBasicMaterial({
      color: 0x38d8d0,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowDisc = new THREE.Mesh(new THREE.RingGeometry(0.64, 0.78, 36), this.matCoreGlow);
    glowDisc.position.z = 0.25;
    this.rotorGroup.add(glowDisc);

    // Gentle center point light (never washes out the dome face)
    this.centerLight = new THREE.PointLight(0x48e8e0, 0.22, 4.5);
    this.centerLight.position.set(0, 0, 1.25);
    this.group.add(this.centerLight);
  }

  public addSpinImpulse(vel: number): void {
    this.spinVelocity = THREE.MathUtils.clamp(this.spinVelocity + vel, -32, 32);
  }

  public applyManualDragDelta(deltaRad: number): void {
    this.rotorGroup.rotation.z += deltaRad;
  }

  public setGlow(intensity: number, color?: THREE.Color): void {
    const col = color ?? this.defaultGlowColor;
    const clamped = THREE.MathUtils.clamp(intensity, 0.15, 1.15);

    this.matCrystalCollar.emissive.copy(col);
    this.matCrystalCollar.emissiveIntensity = Math.min(0.42, clamped * 0.32);

    this.matCrystalDome.emissiveIntensity = 0.0;

    // Gentle audio/spin rhythmic glow on the pixel-art emblem (strictly below whitewash threshold!)
    this.matEmblem.emissiveIntensity = Math.min(0.42, 0.14 + clamped * 0.24);

    this.matCoreGlow.color.copy(col);
    this.matCoreGlow.opacity = THREE.MathUtils.clamp(clamped * 0.14, 0.04, 0.18);

    this.matOuterShell.emissive.copy(col).multiplyScalar(0.18);
    this.matOuterShell.emissiveIntensity = Math.min(0.26, clamped * 0.18);

    this.centerLight.color.copy(col);
    this.centerLight.intensity = Math.min(0.32, 0.1 + clamped * 0.18);
  }

  public update(dt: number, idleSpinSpeed = 0): void {
    if (!this.group.visible) return;
    this.elapsed += dt;
    this.rotorGroup.rotation.z += (this.spinVelocity + idleSpinSpeed) * dt;
    this.spinVelocity *= Math.exp(-dt * 2.8);
    if (Math.abs(this.spinVelocity) < 0.02) this.spinVelocity = 0;
  }
}
