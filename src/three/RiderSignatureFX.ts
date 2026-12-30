import * as THREE from 'three';
import type { AudioEnergy, CapsemItem } from '../types/driver';
import { CatastromMagmaFX } from './CatastromMagmaFX';
import { type RiderVfxArchetype, isZeztzFinisherEligible, resolveRiderVfxArchetype } from './CinematicDirector';
import type { BurstKind } from './DreamEnergyFX';
import { ExdreamPrismFX } from './ExdreamPrismFX';
import { OrdermCrystalFX } from './OrdermCrystalFX';
import { PlasmaStormFX } from './PlasmaStormFX';
import { ZeztzElementalStageFX } from './ZeztzElementalStageFX';
import { ZzzFinisherFX } from './ZzzFinisherFX';

// ============================================================================
// PROCEDURAL SHOW-ACCURATE TEXTURES (Cached once, zero external 404 risk)
// ============================================================================
const texCache = new Map<string, THREE.CanvasTexture>();

function getCachedTexture(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const existing = texCache.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}

/** Traces the 1:1 TV-accurate calligraphic Gothic-Blade "Z" glyph */
function traceZeztzZPath3D(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-88, -32);
  ctx.bezierCurveTo(-112, -32, -118, -68, -88, -82);
  ctx.bezierCurveTo(-60, -94, -22, -88, 96, -86);
  ctx.bezierCurveTo(64, -46, 26, -6, -12, 46);
  ctx.bezierCurveTo(32, 40, 74, 34, 114, 18);
  ctx.bezierCurveTo(88, 52, 48, 72, -10, 76);
  ctx.bezierCurveTo(-56, 79, -92, 86, -126, 98);
  ctx.bezierCurveTo(-96, 62, -62, 34, -46, 12);
  ctx.bezierCurveTo(-12, -28, 18, -56, 36, -64);
  ctx.bezierCurveTo(-18, -64, -56, -66, -74, -56);
  ctx.bezierCurveTo(-86, -50, -86, -38, -74, -36);
  ctx.bezierCurveTo(-66, -35, -62, -43, -70, -48);
  ctx.bezierCurveTo(-78, -52, -84, -42, -88, -32);
  ctx.closePath();
}

/** 1:1 TV-accurate calligraphic Gothic-Blade "Z" glyph for 3D Henshin & Kick afterimages */
function getZGlyphTexture(): THREE.CanvasTexture {
  return getCachedTexture('z_glyph_tv', 256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.scale(0.84, 0.84);
    ctx.rotate(-0.06);

    traceZeztzZPath3D(ctx);
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 24;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fill();

    ctx.shadowBlur = 8;
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.restore();
  });
}

/** 1:1 TV-accurate triple calligraphic "ZZZ" crest for 3D Henshin & Ex-Dream burst */
function getZzzStampTexture(): THREE.CanvasTexture {
  return getCachedTexture('zzz_stamp_tv', 512, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.save();

    const configs = [
      { x: 132, y: 274, sx: 0.56, sy: 0.54, rot: -0.075 },
      { x: 258, y: 254, sx: 0.64, sy: 0.62, rot: -0.065 },
      { x: 390, y: 234, sx: 0.72, sy: 0.68, rot: -0.055 },
    ];

    for (const c of configs) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(c.sx, c.sy);
      traceZeztzZPath3D(ctx);
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 26;
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.fill();
      ctx.shadowBlur = 8;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  });
}

/** Tactical sniper / tech lock-on reticle for Technolom & Nox Gun */
function getReticleTexture(): THREE.CanvasTexture {
  return getCachedTexture('reticle', 256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;

    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([14, 10]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();

    // Crosshair ticks
    const dirs = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
    ctx.lineWidth = 5;
    for (const a of dirs) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
      ctx.lineTo(Math.cos(a) * 116, Math.sin(a) * 116);
      ctx.stroke();
    }
    ctx.restore();
  });
}

/** Hexagonal psychic barrier gate texture for Esprim */
function getHexGateTexture(): THREE.CanvasTexture {
  return getCachedTexture('hex_gate', 256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;

    const drawHex = (r: number, lw: number) => {
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    drawHex(108, 7);
    drawHex(84, 3.5);
    drawHex(54, 4);

    // Connecting spokes
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 54, Math.sin(a) * 54);
      ctx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108);
      ctx.stroke();
    }
    ctx.restore();
  });
}

/** Regal geometric authority sigil for Load Three / Five / Six */
function getAuthoritySigilTexture(): THREE.CanvasTexture {
  return getCachedTexture('authority_sigil', 512, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.translate(s / 2, s / 2);
    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 14;

    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 224, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 198, 0, Math.PI * 2);
    ctx.stroke();

    // 8-pointed royal star polygon
    for (let rot = 0; rot < 2; rot++) {
      ctx.save();
      ctx.rotate((rot * Math.PI) / 4);
      ctx.lineWidth = 5;
      ctx.strokeRect(-140, -140, 280, 280);
      ctx.restore();
    }

    // Inner crown ring
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.stroke();

    // 12 authority radial notches
    ctx.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 198, Math.sin(a) * 198);
      ctx.lineTo(Math.cos(a) * 224, Math.sin(a) * 224);
      ctx.stroke();
    }
    ctx.restore();
  });
}

/** Digital erasure glitch bar texture for Nox */
function getGlitchBarTexture(): THREE.CanvasTexture {
  return getCachedTexture('glitch_bar', 256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      const h = 4 + ((y * 7) % 10);
      const x = ((y * 13) % 48) - 10;
      const w = s - Math.abs(x) * 1.4;
      ctx.fillStyle = y % 32 === 0 ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.55)';
      ctx.fillRect(x, y, w, h);
    }
  });
}

// ============================================================================
// DYNAMIC 3D FX PRIMITIVE INTERFACES
// ============================================================================
interface ActiveBillboard {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  startScale: number;
  endScale: number;
  spinZ: number;
  faceCamera: boolean;
  baseOpacity: number;
  velocity?: THREE.Vector3;
}

interface ActiveShard {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  duration: number;
  gravity: number;
  implode?: boolean;
}

interface ActivePathComet {
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  trailMesh: THREE.Mesh;
  trailGeo: THREE.TubeGeometry;
  trailMat: THREE.MeshBasicMaterial;
  headMat: THREE.MeshBasicMaterial;
  coneMat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
}

interface ActiveLightning {
  mesh: THREE.Mesh;
  geo: THREE.TubeGeometry;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  flickerPhase: number;
}

interface ActiveSlashArc {
  mesh: THREE.Mesh;
  geo: THREE.RingGeometry;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  sweepSpeed: number;
  startScale: number;
  endScale: number;
}

interface ActiveCylinderFx {
  mesh: THREE.Mesh;
  geo: THREE.BufferGeometry;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  spinY: number;
  scaleFrom: THREE.Vector3;
  scaleTo: THREE.Vector3;
  baseOpacity: number;
}

interface ActiveRibbon {
  mesh: THREE.Mesh;
  geo: THREE.TubeGeometry;
  mat: THREE.MeshBasicMaterial;
  age: number;
  duration: number;
  spinVel: THREE.Vector3;
  maxScale: number;
}

interface ScheduledPulse {
  delay: number;
  strength: number;
}

const RAINBOW_HEX = ['#ff3868', '#ff9824', '#ffe830', '#38f088', '#30e8ff', '#6c68ff', '#e050ff'];

/**
 * Rider-Differentiated Show-Accurate 3D Signature VFX Engine.
 *
 * Dynamically choreographs multi-stage 3D VFX in sync with CinematicDirector:
 * - Zeztz (ZZZ) Physicam/Base: Glowing 7/Z trajectory Rider Kick dive + triple Z afterimages + 3D dream-glass shatter + ZZZ impact stamp
 * - Zeztz Technolom: Holographic data cylinder, sniper reticle lock & cyan photon-stream Rider Kick
 * - Zeztz Esprim: Blooming emerald hexagonal psychic dome & sequential hex-prism gates shattered by Rider Kick
 * - Zeztz Paradigm: Violet gravity singularity implosion -> explosive spatial inversion & monolith shards
 * - Zeztz Plasma / Booster: Multi-branch 3D golden high-voltage lightning bolts & thunderbolt Z-kick
 * - Zeztz Catastrom: Volcanic crimson/gold twin-wing fiery X-slash & magma shard eruption
 * - Zeztz Orderm: Ice-blue crystalline astrolabe & precision orbital laser lattice
 * - Zeztz Ex-Dream: Iridescent mirror-ball rainbow light shafts & prismatic crystal shatter Rider Kick
 * - Nox (Erase / Void / Shadow / Gun / Wolf / Midnight Shadow): Glitch erasure bars, sniper railgun bolts, triple wolf-claw slashes & shadow rift
 * - Kamen Rider Dawn (Punish): Coiled crimson-purple 3D energy dragon ribbons, dark lightning & void-tear slash
 * - Load Three / Five / Six: Regal golden authority sigils & descending orbital authority light pillar
 */
export class RiderSignatureFX {
  public readonly root = new THREE.Group();

  private readonly billboards: ActiveBillboard[] = [];
  private readonly shards: ActiveShard[] = [];
  private readonly comets: ActivePathComet[] = [];
  private readonly bolts: ActiveLightning[] = [];
  private readonly slashes: ActiveSlashArc[] = [];
  private readonly cylinders: ActiveCylinderFx[] = [];
  private readonly ribbons: ActiveRibbon[] = [];
  private readonly scheduledPulses: ScheduledPulse[] = [];

  // Shared lightweight geometries
  private readonly planeGeo = new THREE.PlaneGeometry(1, 1);
  private readonly shardGeo = new THREE.OctahedronGeometry(0.24, 0);
  private readonly hexShardGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.04, 6);
  private readonly sphereGeo = new THREE.SphereGeometry(0.32, 14, 12);
  private readonly coneGeo = new THREE.ConeGeometry(0.46, 1.55, 14, 1, true);

  private readonly catastromMagma = new CatastromMagmaFX();
  private readonly exdreamPrism = new ExdreamPrismFX();
  private readonly ordermCrystal = new OrdermCrystalFX();
  private readonly plasmaStorm = new PlasmaStormFX();
  private readonly elementalStage = new ZeztzElementalStageFX();
  private readonly zzzFinisher = new ZzzFinisherFX();

  private currentImpactBoost = 0;
  private finisherDimElapsed = -1;
  private finisherDimDuration = 1.85;

  constructor() {
    this.root.add(this.catastromMagma.root);
    this.root.add(this.exdreamPrism.root);
    this.root.add(this.ordermCrystal.root);
    this.root.add(this.plasmaStorm.root);
    this.root.add(this.elementalStage.root);
    this.root.add(this.zzzFinisher.root);
  }

  /** Precompile all dedicated GLSL signature FX shaders at startup to avoid first-finisher hitching. */
  public precompile(renderer: THREE.WebGLRenderer, camera: THREE.Camera): void {
    const engines = [
      this.catastromMagma.root,
      this.exdreamPrism.root,
      this.ordermCrystal.root,
      this.plasmaStorm.root,
      this.elementalStage.root,
      this.zzzFinisher.root,
    ];
    const prevVis = engines.map((g) => g.visible);
    const zzzChildVis: boolean[] = [];
    this.zzzFinisher.root.children.forEach((c) => {
      zzzChildVis.push(c.visible);
      c.visible = true;
    });
    for (const g of engines) g.visible = true;
    try {
      renderer.compile(this.root, camera);
    } catch {
      // ignore if WebGL context is still warming up
    }
    engines.forEach((g, i) => {
      g.visible = prevVis[i];
    });
    this.zzzFinisher.root.children.forEach((c, i) => {
      c.visible = zzzChildVis[i];
    });
  }

  public getImpactBoost(): number {
    return Math.max(this.currentImpactBoost, this.zzzFinisher.getImpactBoost());
  }

  /** Returns 0..1 dramatic backdrop dimming intensity during finisher climax */
  public getFinisherDimFactor(): number {
    let baseDim = 0;
    if (this.finisherDimElapsed >= 0 && this.finisherDimElapsed < this.finisherDimDuration) {
      const t = this.finisherDimElapsed / this.finisherDimDuration;
      if (t < 0.16) baseDim = t / 0.16;
      else if (t < 0.68) baseDim = 1.0;
      else baseDim = Math.max(0, 1 - (t - 0.68) / 0.32);
    }
    return Math.max(baseDim, this.zzzFinisher.getDimBoost());
  }

  public syncFinisherAudioDuration(totalDurationSec: number): void {
    this.zzzFinisher.syncAudioDuration(totalDurationSec);
  }

  public onFinisherAudioEnded(): void {
    this.zzzFinisher.onAudioEnded();
  }

  public cancelFinisher(): void {
    this.zzzFinisher.cancel();
  }

  public triggerSignature(kind: BurstKind, capsem: CapsemItem, direction: 1 | -1 = -1): void {
    const archetype = resolveRiderVfxArchetype(capsem);
    const isSuper = kind === 'superFinisher';
    const isFinisher = kind === 'finisher' || isSuper;

    if (kind === 'ability') {
      this.spawnAbilitySignature(archetype, capsem, direction);
      return;
    }

    if (kind === 'henshin') {
      this.spawnHenshinSignature(archetype, capsem, direction);
      return;
    }

    if (isFinisher) {
      if (!isZeztzFinisherEligible(capsem)) return;
      this.zzzFinisher.trigger(capsem, isSuper);
      this.spawnFinisherSignature(archetype, capsem, isSuper, direction);
    }
  }

  // ==========================================================================
  // ABILITY SIGNATURES (Compact, punchy per-archetype flourish)
  // ==========================================================================
  private spawnAbilitySignature(archetype: RiderVfxArchetype, capsem: CapsemItem, dir: 1 | -1): void {
    const col = capsem.ledColor;
    const acc = capsem.accentColor;

    if (archetype === 'zeztz_plasma') {
      this.plasmaStorm.trigger('ability');
      this.spawnLightningCluster(4, col, acc, 0, 0.65);
    } else if (archetype === 'zeztz_catastrom') {
      this.catastromMagma.trigger('ability');
      this.spawnSlashArc('#ff5a14', 0.04, 0.62, -0.5, 2.0, 4.6, 0.14);
    } else if (archetype === 'zeztz_orderm') {
      this.ordermCrystal.trigger('ability');
    } else if (archetype === 'zeztz_exdream') {
      this.exdreamPrism.trigger('ability');
      this.spawnBillboard(getZzzStampTexture(), '#ffe898', new THREE.Vector3(0, 0, 1.85), 0.06, 0.92, 1.4, 3.6, 0.45, true, 0.85);
    } else if (archetype === 'nox_wolf') {
      this.spawnSlashArc(col, 0, 0.55, -0.4, 2.2, 4.4, 0.12);
      this.spawnSlashArc(acc, 0.08, 0.55, 0.4, 2.0, 4.2, -0.18);
    } else if (archetype === 'nox_gun') {
      this.spawnBillboard(getReticleTexture(), col, new THREE.Vector3(0, 0, 1.8), 0, 0.75, 1.4, 2.8, 2.2, true, 0.9);
    } else if (archetype === 'dawn') {
      this.spawnCoiledDragon(col, acc, 0, 0.95, 2, dir);
    } else if (archetype === 'load') {
      this.spawnBillboard(getAuthoritySigilTexture(), acc, new THREE.Vector3(0, 0, 1.65), 0, 0.85, 2.2, 4.0, 1.6, true, 0.85);
    } else {
      this.spawnBillboard(getZGlyphTexture(), col, new THREE.Vector3(0, 0, 1.75), 0, 0.78, 1.5, 3.2, dir * 0.4, true, 0.85);
    }
  }

  // ==========================================================================
  // HENSHIN SIGNATURES (Show-Accurate Per-Rider Transformation VFX)
  // ==========================================================================
  private spawnHenshinSignature(archetype: RiderVfxArchetype, capsem: CapsemItem, dir: 1 | -1): void {
    const col = capsem.ledColor;
    const acc = capsem.accentColor;

    switch (archetype) {
      case 'zeztz_physicam': {
        // Dream-dimension neon ribbons + floating glowing "Z" crest assembling in front of belt
        this.spawnDreamRibbons(4, col, acc, 0.05, 1.35, dir);
        this.spawnBillboard(getZGlyphTexture(), col, new THREE.Vector3(0, 0.05, 1.8), 0.15, 1.25, 0.7, 3.8, dir * 0.25, true, 0.92);
        this.spawnBillboard(getZzzStampTexture(), acc, new THREE.Vector3(0, 0.05, 1.5), 0.52, 1.15, 2.0, 4.8, -dir * 0.6, true, 0.78);
        this.spawnShatterBurst(14, col, acc, 0.55, 1.0, false, false);
        this.scheduledPulses.push({ delay: 0.52, strength: 0.45 });
        break;
      }

      case 'zeztz_technolom': {
        // Holographic wireframe data cylinder + sweeping scan ring + cyan Z-crest
        this.spawnHoloCylinder(col, 0.0, 1.45, 2.6, 5.2, true);
        this.spawnBillboard(getReticleTexture(), acc, new THREE.Vector3(0, 0, 1.85), 0.2, 1.2, 1.4, 4.0, 1.8, true, 0.85);
        this.spawnBillboard(getZGlyphTexture(), col, new THREE.Vector3(0, 0, 2.0), 0.52, 1.05, 1.2, 3.4, 0, true, 0.9);
        this.scheduledPulses.push({ delay: 0.52, strength: 0.42 });
        break;
      }

      case 'zeztz_esprim': {
        // Blooming emerald hexagonal psychic dome + rising harmonic hex gate
        this.spawnHexDome(col, 0.0, 1.45, 3.8);
        this.spawnBillboard(getHexGateTexture(), acc, new THREE.Vector3(0, 0, 1.75), 0.25, 1.25, 1.2, 4.4, 1.1, true, 0.9);
        this.spawnShatterBurst(16, col, acc, 0.52, 1.15, true, false);
        this.scheduledPulses.push({ delay: 0.52, strength: 0.4 });
        break;
      }

      case 'zeztz_paradigm': {
        // Violet gravity singularity + orbiting floating monolith shards
        this.spawnGravityWell(col, acc, 0.0, 1.45, 18);
        this.spawnBillboard(getZGlyphTexture(), acc, new THREE.Vector3(0, 0, 1.85), 0.52, 1.1, 1.0, 3.8, -0.5, true, 0.9);
        this.scheduledPulses.push({ delay: 0.52, strength: 0.45 });
        break;
      }

      case 'zeztz_plasma': {
        // High-voltage golden lightning storm + crackling arcs + glowing Z bolt
        this.plasmaStorm.trigger('henshin');
        this.spawnLightningCluster(8, col, acc, 0.05, 1.25);
        this.spawnLightningCluster(6, '#ffffff', col, 0.55, 0.95);
        this.spawnBillboard(getZGlyphTexture(), col, new THREE.Vector3(0, 0, 1.9), 0.45, 1.2, 1.1, 4.2, 0.15, true, 0.95);
        this.scheduledPulses.push({ delay: 0.55, strength: 0.55 });
        break;
      }

      case 'zeztz_catastrom': {
        // Dualmare Catastrom: Photorealistic GLSL volcanic caldera crust fissure + sculpted molten lava wings + pyroclastic plume & basalt bombs!
        this.finisherDimElapsed = 0;
        this.finisherDimDuration = 1.62;
        this.catastromMagma.trigger('henshin');
        this.spawnSlashArc('#ff4410', 0.36, 0.92, -0.68, 2.2, 5.6, 0.35);
        this.spawnSlashArc('#ffc438', 0.46, 0.92, 0.68, 2.2, 5.6, -0.35);
        this.scheduledPulses.push({ delay: 0.14, strength: 0.42 }, { delay: 0.52, strength: 0.72 });
        break;
      }

      case 'zeztz_orderm': {
        // Dualmare Orderm: Photorealistic GLSL glacial Voronoi floor + refractive crystal wings + polar astrolabe!
        this.finisherDimElapsed = 0;
        this.finisherDimDuration = 1.62;
        this.ordermCrystal.trigger('henshin');
        this.scheduledPulses.push({ delay: 0.16, strength: 0.42 }, { delay: 0.52, strength: 0.72 });
        break;
      }

      case 'zeztz_exdream': {
        // Final Form Ex-Dream: Celestial Aurora Horizon + Sculpted Champagne-Gold & Diamond Wings +
        // Optical Prism Halos + Thin-Film Iridescent Shock-Dome + Cut Diamond Dispersion Crystals + Mirror-Ball God-Rays!
        this.finisherDimElapsed = 0;
        this.finisherDimDuration = 1.92;
        this.exdreamPrism.trigger('henshin');
        this.spawnBillboard(getZzzStampTexture(), '#fff2c2', new THREE.Vector3(0, 0, 1.85), 0.46, 1.4, 1.6, 5.2, 0.52, true, 0.92);
        this.scheduledPulses.push({ delay: 0.16, strength: 0.42 }, { delay: 0.48, strength: 0.78 });
        break;
      }

      case 'nox_shadow':
      case 'nox_gun':
      case 'nox_wolf': {
        // Nox: Digital erasure glitch slabs + dark nightmare eclipse + weapon flourish
        this.spawnGlitchSlabs(8, col, acc, 0.0, 1.25);
        this.spawnDreamRibbons(4, col, '#1c1030', 0.1, 1.35, -dir as 1 | -1);
        if (archetype === 'nox_gun') {
          this.spawnBillboard(getReticleTexture(), col, new THREE.Vector3(0, 0, 1.9), 0.45, 1.15, 1.5, 3.9, 2.0, true, 0.92);
        } else if (archetype === 'nox_wolf') {
          this.spawnSlashArc(col, 0.45, 0.95, -0.5, 2.0, 4.8, 0.35);
          this.spawnSlashArc(acc, 0.55, 0.95, -0.5, 1.8, 4.5, 0.0);
          this.spawnSlashArc(col, 0.65, 0.95, -0.5, 1.6, 4.2, -0.35);
        } else {
          this.spawnLightningCluster(5, col, acc, 0.55, 0.95);
        }
        this.scheduledPulses.push({ delay: 0.62, strength: 0.48 });
        break;
      }

      case 'dawn': {
        // Kamen Rider Dawn: Coiled crimson-purple 3D energy dragon ribbons + nightmare thunder
        this.spawnCoiledDragon(col, acc, 0.0, 1.65, 4, dir);
        this.spawnLightningCluster(6, col, acc, 0.62, 1.05);
        this.spawnShatterBurst(20, col, acc, 0.72, 1.2, false, false);
        this.scheduledPulses.push({ delay: 0.72, strength: 0.58 });
        break;
      }

      case 'load': {
        // Load Three / Five / Six: Descending golden authority light pillar + regal seal sigils
        this.spawnAuthorityPillar(col, acc, 0.0, 1.65);
        this.spawnBillboard(getAuthoritySigilTexture(), acc, new THREE.Vector3(0, 0, 1.75), 0.35, 1.4, 2.0, 4.9, 1.1, true, 0.9);
        this.scheduledPulses.push({ delay: 0.82, strength: 0.5 });
        break;
      }
    }
  }

  // ==========================================================================
  // FINISHER / SUPER FINISHER SIGNATURES (Synced to CinematicDirector keyframes!)
  // Stage 0 (0.00s): Charge / Lock
  // Stage 1 (0.58s): Signature Trajectory / Attack Sweep
  // Stage 2 (1.22s): Climax Impact + Shatter + Camera Shake!
  // ==========================================================================
  private spawnFinisherSignature(
    archetype: RiderVfxArchetype,
    capsem: CapsemItem,
    isSuper: boolean,
    _dir: 1 | -1
  ): void {
    const col = capsem.ledColor;
    const acc = capsem.accentColor;
    const mult = isSuper ? 1.35 : 1.0;

    // Trigger dramatic studio dimming during finisher climax
    this.finisherDimElapsed = 0;
    this.finisherDimDuration = isSuper ? 2.35 : 1.95;

    switch (archetype) {
      case 'zeztz_physicam': {
        // SHOW-ACCURATE ZEZTZ (ZZZ) RIDER KICK + Crimson kinetic shockwave floor & Mach shell!
        this.elementalStage.trigger('physicam', col, acc, isSuper);
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_technolom': {
        // Tech-Stream Rider Kick: Cyber-matrix GLSL floor + holo tunnel + lock-on reticle + cyan Z-kick dive!
        this.elementalStage.trigger('technolom', col, acc, isSuper);
        this.spawnHoloCylinder(col, 0.0, 1.45, 2.8, 5.4, true);
        this.spawnBillboard(getReticleTexture(), acc, new THREE.Vector3(0, 0, 2.1), 0.05, 1.18, 3.6, 1.3, 2.8, true, 0.92);
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_esprim': {
        // Esprim Harmonic Banish Kick: Emerald hex-harmonic GLSL floor + prism gates + crystal petal shatter!
        this.elementalStage.trigger('esprim', col, acc, isSuper);
        for (let i = 0; i < 3; i++) {
          this.spawnBillboard(
            getHexGateTexture(),
            i % 2 === 0 ? col : acc,
            new THREE.Vector3(0, 0, 1.0 + i * 0.9),
            0.08 + i * 0.16,
            1.2,
            1.4 + i * 0.35,
            3.8 + i * 0.5,
            (i % 2 === 0 ? 1 : -1) * 1.4,
            true,
            0.82
          );
        }
        this.spawnZeztzRiderKick(col, acc, isSuper, true, false);
        break;
      }

      case 'zeztz_paradigm': {
        // Paradigm Gravity Collapse Kick: Singularity accretion GLSL floor + gravity implosion + Z-kick inversion blast!
        this.elementalStage.trigger('paradigm', col, acc, isSuper);
        this.spawnGravityWell(col, acc, 0.0, 1.18, Math.round(24 * mult));
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_plasma': {
        // Inazuma Plasma Thunderbolt Rider Kick: GLSL Ionized Storm + Corona Dome + crackling 3D golden lightning + Z-kick!
        this.plasmaStorm.trigger(isSuper ? 'superFinisher' : 'finisher');
        this.spawnLightningCluster(Math.round(8 * mult), col, acc, 0.05, 1.15);
        this.spawnLightningCluster(Math.round(10 * mult), '#ffffff', col, 1.18, 1.25);
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_catastrom': {
        // Catastrom Crush: Photorealistic GLSL volcanic caldera eruption + molten basalt wings + pyroclastic smoke + magma bombs & lava spatters!
        this.catastromMagma.trigger(isSuper ? 'superFinisher' : 'finisher');
        this.spawnSlashArc('#ff3a0c', 0.32, 0.85, -0.78, 2.2, 6.2, 0.25);
        this.spawnSlashArc('#ffb830', 0.50, 0.85, 0.78, 2.4, 6.4, -0.25);
        this.spawnSlashArc('#ff5518', 0.70, 0.92, 0.0, 2.8, 7.2, 0.08);
        this.scheduledPulses.push({ delay: 0.52, strength: 0.56 }, { delay: 1.04, strength: 0.95 });
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_orderm': {
        // Orderm Pierce: Photorealistic GLSL glacial Voronoi floor + refractive crystal wings + 3-layer polar astrolabe + judgment lasers!
        this.ordermCrystal.trigger(isSuper ? 'superFinisher' : 'finisher');
        this.scheduledPulses.push({ delay: 0.48, strength: 0.52 }, { delay: 1.04, strength: 0.92 });
        this.spawnZeztzRiderKick(col, acc, isSuper, true, false);
        break;
      }

      case 'zeztz_exdream': {
        // Final Form Ex-Dream Grand Banish: 4-Base Capsem Resonance Orbs + Optical GLSL Aurora/Golden-Crystal Wings/Prism Shock-Dome/Cut Diamonds + Prismatic Z-Kick!
        this.exdreamPrism.trigger(isSuper ? 'superFinisher' : 'finisher');
        this.spawnExdreamFourFormResonance();
        this.scheduledPulses.push({ delay: 0.48, strength: 0.56 }, { delay: 1.04, strength: 0.98 });
        this.spawnZeztzRiderKick('#48fff0', '#ffe898', isSuper, false, true);
        break;
      }

      case 'nox_shadow': {
        // Dark Zeztz (darkness) uses Zeztz Rider Kick + abyssal nightmare rift GLSL stage!
        if (capsem.id === 'darkness') {
          this.elementalStage.trigger('darkness', col, acc, isSuper);
          this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        }
        break;
      }

      case 'nox_gun':
      case 'nox_wolf':
      case 'dawn':
      case 'load':
        // Other riders' finisher effects removed per user request
        break;
    }
  }

  // ==========================================================================
  // CORE SHOW-ACCURATE ZEZTZ (ZZZ) RIDER KICK SEQUENCE
  // ==========================================================================
  private spawnZeztzRiderKick(
    colorHex: string,
    accentHex: string,
    isSuper: boolean,
    hexShards: boolean,
    rainbow: boolean
  ): void {
    const mult = isSuper ? 1.35 : 1.0;

    // Stage 0 (0.00–0.48s): Vector Lock & "7 / Z" Trajectory Guide carving through 3D space straight toward the lens!
    const zCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.4, 2.6, 0.8),
      new THREE.Vector3(3.1, 2.45, 1.45),
      new THREE.Vector3(0.4, 0.55, 2.2),
      new THREE.Vector3(-2.4, -1.75, 2.6),
      new THREE.Vector3(0.0, -0.05, 5.2), // Lunges right into the camera lens at 1.05s to shatter the screen!
    ]);

    // Glowing pre-lock Z vector line with GLSL flowing plasma energy bands & Fresnel edge glow!
    const guideGeo = new THREE.TubeGeometry(zCurve, 56, isSuper ? 0.085 : 0.062, 10, false);
    const guideMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 0.9 },
        uColorA: { value: new THREE.Color(colorHex) },
        uColorB: { value: new THREE.Color(accentHex) },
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
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          float flow = 0.5 + 0.5 * sin(vUv.x * 46.0 - uTime * 24.0 + vUv.y * 6.28318);
          float pulseHead = exp(-pow((vUv.x - fract(uTime * 1.45)) / 0.14, 2.0));
          vec3 col = mix(uColorA, uColorB, flow * 0.75);
          col += vec3(1.0) * (pow(flow, 3.0) * 0.55 + pulseHead * 0.85);
          float edgeFade = sin(vUv.x * 3.14159265);
          gl_FragColor = vec4(col, uAlpha * edgeFade * (0.55 + 0.45 * flow + pulseHead * 0.35));
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const guideMesh = new THREE.Mesh(guideGeo, guideMat);
    guideMesh.renderOrder = 27;
    this.root.add(guideMesh);
    this.ribbons.push({
      mesh: guideMesh,
      geo: guideGeo,
      mat: guideMat as unknown as THREE.MeshBasicMaterial,
      age: 0,
      duration: 1.18,
      spinVel: new THREE.Vector3(0, 0, 0),
      maxScale: 1.06,
    });

    // Stage 1 (0.45–1.05s): High-speed blazing Rider Kick energy comet racing along the Z-trajectory straight at the screen!
    this.spawnPathComet(zCurve, colorHex, accentHex, 0.45, 0.62);
    if (isSuper) {
      // Twin parallel hyper-kick comet for Super Finisher (Over Banish!)
      const zCurve2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(3.6, 2.9, 0.9),
        new THREE.Vector3(-2.9, 2.2, 1.6),
        new THREE.Vector3(2.4, -1.6, 2.6),
        new THREE.Vector3(0.0, -0.05, 5.2),
      ]);
      this.spawnPathComet(zCurve2, accentHex, '#ffffff', 0.5, 0.56);
    }

    // 3 staggered glowing "Z · Z · Z" afterimage glyphs left along the kick path!
    const zStops = [
      new THREE.Vector3(-2.3, 1.9, 1.4),
      new THREE.Vector3(2.1, 1.65, 1.8),
      new THREE.Vector3(-1.4, -1.1, 2.1),
    ];
    zStops.forEach((pos, idx) => {
      const glyphColor = rainbow ? RAINBOW_HEX[(idx * 2) % RAINBOW_HEX.length] : idx === 1 ? accentHex : colorHex;
      this.spawnBillboard(
        getZGlyphTexture(),
        glyphColor,
        pos,
        0.48 + idx * 0.16,
        0.95,
        0.85,
        2.35,
        (idx % 2 === 0 ? 1 : -1) * 0.35,
        true,
        0.58
      );
    });

    // Stage 2 (1.05s): CLIMAX IMPACT — 3D Dream-Glass Shatter Explosion synced to Screen Crack & Central ZZZ Particles!
    if (rainbow) {
      this.spawnRainbowShatterBurst(Math.round(48 * mult), 1.05, 1.65);
    } else {
      this.spawnShatterBurst(Math.round(42 * mult), colorHex, accentHex, 1.05, 1.6, hexShards, false);
    }

    this.scheduledPulses.push(
      { delay: 0.48, strength: 0.5 },
      { delay: 1.05, strength: 0.98 * mult }
    );
  }

  // ==========================================================================
  // 3D FX PRIMITIVE SPAWNERS
  // ==========================================================================
  private spawnBillboard(
    map: THREE.Texture,
    colorHex: string,
    pos: THREE.Vector3,
    delay: number,
    duration: number,
    startScale: number,
    endScale: number,
    spinZ: number,
    faceCamera: boolean,
    baseOpacity: number,
    velocity?: THREE.Vector3
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      map,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.planeGeo, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(startScale);
    mesh.visible = delay <= 0;
    mesh.renderOrder = 30;
    this.root.add(mesh);

    this.billboards.push({
      mesh,
      mat,
      age: -delay,
      duration,
      startScale,
      endScale,
      spinZ,
      faceCamera,
      baseOpacity,
      velocity,
    });
  }

  private spawnPathComet(
    curve: THREE.CatmullRomCurve3,
    colorHex: string,
    accentHex: string,
    delay: number,
    duration: number
  ): void {
    const group = new THREE.Group();
    const headMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const headMesh = new THREE.Mesh(this.sphereGeo, headMat);
    group.add(headMesh);

    const coneMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coneMesh = new THREE.Mesh(this.coneGeo, coneMat);
    coneMesh.rotation.x = Math.PI / 2;
    coneMesh.position.z = -0.65;
    group.add(coneMesh);

    group.visible = false;
    group.renderOrder = 33;
    this.root.add(group);

    const trailGeo = new THREE.TubeGeometry(curve, 36, 0.11, 8, false);
    const trailMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trailMesh = new THREE.Mesh(trailGeo, trailMat);
    trailMesh.visible = false;
    trailMesh.renderOrder = 29;
    this.root.add(trailMesh);

    this.comets.push({
      group,
      curve,
      trailMesh,
      trailGeo,
      trailMat,
      headMat,
      coneMat,
      age: -delay,
      duration,
    });
  }

  private spawnShatterBurst(
    count: number,
    colorHex: string,
    accentHex: string,
    delay: number,
    duration: number,
    useHex: boolean,
    implode: boolean
  ): void {
    const geo = useHex ? this.hexShardGeo : this.shardGeo;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? colorHex : accentHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        wireframe: i % 5 === 0,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      const speed = 3.2 + Math.random() * 5.8;
      const dir = new THREE.Vector3(
        Math.cos(theta) * Math.cos(phi),
        Math.sin(phi),
        Math.sin(theta) * Math.cos(phi) * 0.65 + 0.3
      ).normalize();

      if (implode) {
        mesh.position.copy(dir).multiplyScalar(3.2 + Math.random() * 2.0);
      } else {
        mesh.position.set((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, 1.45 + (Math.random() - 0.5) * 0.6);
      }

      const sx = 0.5 + Math.random() * 1.1;
      const sy = 0.4 + Math.random() * 1.4;
      mesh.scale.set(sx, sy, 0.35 + Math.random() * 0.5);
      mesh.visible = false;
      mesh.renderOrder = 31;
      this.root.add(mesh);

      this.shards.push({
        mesh,
        mat,
        vel: implode ? dir.multiplyScalar(-speed * 0.55) : dir.multiplyScalar(speed),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11,
          (Math.random() - 0.5) * 11
        ),
        age: -delay - Math.random() * 0.06,
        duration: duration * (0.75 + Math.random() * 0.45),
        gravity: implode ? 0 : -2.6,
        implode,
      });
    }
  }

  private spawnRainbowShatterBurst(count: number, delay: number, duration: number): void {
    for (let i = 0; i < count; i++) {
      const hex = RAINBOW_HEX[i % RAINBOW_HEX.length];
      this.spawnShatterBurst(1, hex, '#ffffff', delay, duration, i % 2 === 0, false);
    }
  }

  private spawnLightningCluster(count: number, colorHex: string, accentHex: string, delay: number, duration: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const pts: THREE.Vector3[] = [];
      const segs = 9;
      const reach = 3.8 + Math.random() * 2.4;
      for (let k = 0; k <= segs; k++) {
        const t = k / segs;
        const r = 0.4 + t * reach;
        const jitter = k === 0 || k === segs ? 0 : 0.48;
        pts.push(
          new THREE.Vector3(
            Math.cos(ang) * r + (Math.random() - 0.5) * jitter,
            Math.sin(ang) * r + (Math.random() - 0.5) * jitter,
            1.15 + Math.sin(t * Math.PI) * 0.8 + (Math.random() - 0.5) * jitter
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 18, 0.036 + Math.random() * 0.025, 5, false);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorHex : accentHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 32;
      this.root.add(mesh);

      this.bolts.push({
        mesh,
        geo,
        mat,
        age: -delay - Math.random() * 0.18,
        duration: duration * (0.65 + Math.random() * 0.45),
        flickerPhase: Math.random() * 20,
      });
    }
  }

  private spawnSlashArc(
    colorHex: string,
    delay: number,
    duration: number,
    tiltZ: number,
    startScale: number,
    endScale: number,
    yOffset: number
  ): void {
    const geo = new THREE.RingGeometry(0.76, 1.0, 32, 1, -Math.PI * 0.35, Math.PI * 0.7);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, yOffset, 1.65);
    mesh.rotation.set(0.28, 0.15, tiltZ);
    mesh.scale.setScalar(startScale);
    mesh.visible = false;
    mesh.renderOrder = 31;
    this.root.add(mesh);

    this.slashes.push({
      mesh,
      geo,
      mat,
      age: -delay,
      duration,
      sweepSpeed: tiltZ >= 0 ? -4.8 : 4.8,
      startScale,
      endScale,
    });
  }

  private spawnDreamRibbons(
    count: number,
    colorHex: string,
    accentHex: string,
    delay: number,
    duration: number,
    dir: 1 | -1
  ): void {
    for (let i = 0; i < count; i++) {
      const baseA = (i / count) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 24; k++) {
        const t = k / 24;
        const r = 1.6 + Math.sin(t * Math.PI) * 2.2;
        const a = baseA + dir * t * Math.PI * 2.2;
        const y = (t - 0.5) * 4.4;
        pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r * 0.65 + 0.5));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 36, 0.055, 6, false);
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? colorHex : accentHex,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 26;
      this.root.add(mesh);

      this.ribbons.push({
        mesh,
        geo,
        mat,
        age: -delay - i * 0.04,
        duration,
        spinVel: new THREE.Vector3(0.4, dir * 3.2, dir * 1.4),
        maxScale: 1.35,
      });
    }
  }

  private spawnCoiledDragon(
    colorHex: string,
    accentHex: string,
    delay: number,
    duration: number,
    strands: number,
    dir: 1 | -1
  ): void {
    for (let s = 0; s < strands; s++) {
      const offsetA = (s / strands) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 30; k++) {
        const t = k / 30;
        const r = 2.8 - t * 1.3 + Math.sin(t * Math.PI * 3) * 0.45;
        const a = offsetA + dir * t * Math.PI * 3.0;
        const y = -2.4 + t * 4.8;
        pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r * 0.8 + t * 1.6));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 44, s % 2 === 0 ? 0.11 : 0.065, 7, false);
      const mat = new THREE.MeshBasicMaterial({
        color: s % 2 === 0 ? colorHex : accentHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 28;
      this.root.add(mesh);

      this.ribbons.push({
        mesh,
        geo,
        mat,
        age: -delay - s * 0.05,
        duration,
        spinVel: new THREE.Vector3(0.3, dir * 3.8, dir * 0.9),
        maxScale: 1.42,
      });
    }
  }

  private spawnHoloCylinder(
    colorHex: string,
    delay: number,
    duration: number,
    radius: number,
    height: number,
    wireframe: boolean
  ): void {
    const geo = new THREE.CylinderGeometry(radius, radius, height, 20, 6, true);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0, 0.2);
    mesh.visible = false;
    mesh.renderOrder = 22;
    this.root.add(mesh);

    this.cylinders.push({
      mesh,
      geo,
      mat,
      age: -delay,
      duration,
      spinY: 2.2,
      scaleFrom: new THREE.Vector3(0.65, 0.2, 0.65),
      scaleTo: new THREE.Vector3(1.22, 1.15, 1.22),
      baseOpacity: 0.52,
    });
  }

  private spawnHexDome(colorHex: string, delay: number, duration: number, radius: number): void {
    const geo = new THREE.IcosahedronGeometry(radius, 1);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0, 0.25);
    mesh.visible = false;
    mesh.renderOrder = 23;
    this.root.add(mesh);

    this.cylinders.push({
      mesh,
      geo,
      mat,
      age: -delay,
      duration,
      spinY: 1.5,
      scaleFrom: new THREE.Vector3(0.35, 0.35, 0.35),
      scaleTo: new THREE.Vector3(1.25, 1.25, 1.25),
      baseOpacity: 0.62,
    });
  }

  private spawnGravityWell(colorHex: string, accentHex: string, delay: number, duration: number, shardCount: number): void {
    const geo = new THREE.TorusGeometry(2.6, 0.08, 10, 48);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.set(Math.PI * 0.42, 0.25, 0);
    mesh.position.set(0, 0, 0.4);
    mesh.visible = false;
    mesh.renderOrder = 24;
    this.root.add(mesh);

    this.cylinders.push({
      mesh,
      geo,
      mat,
      age: -delay,
      duration,
      spinY: -3.2,
      scaleFrom: new THREE.Vector3(1.6, 1.6, 1.6),
      scaleTo: new THREE.Vector3(0.35, 0.35, 0.35),
      baseOpacity: 0.78,
    });

    this.spawnShatterBurst(shardCount, colorHex, accentHex, delay, duration, false, true);
  }

  private spawnAuthorityPillar(colorHex: string, accentHex: string, delay: number, duration: number): void {
    // Outer translucent golden-authority shaft
    const outerGeo = new THREE.CylinderGeometry(1.85, 2.25, 11.5, 24, 1, true);
    const outerMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.position.set(0, 0.5, 0.25);
    outerMesh.visible = false;
    outerMesh.renderOrder = 22;
    this.root.add(outerMesh);

    this.cylinders.push({
      mesh: outerMesh,
      geo: outerGeo,
      mat: outerMat,
      age: -delay,
      duration,
      spinY: 1.6,
      scaleFrom: new THREE.Vector3(0.25, 1.0, 0.25),
      scaleTo: new THREE.Vector3(1.35, 1.05, 1.35),
      baseOpacity: 0.42,
    });

    // Bright central energy core shaft
    const coreGeo = new THREE.CylinderGeometry(0.55, 0.75, 11.5, 16, 1, true);
    const coreMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(0, 0.5, 0.25);
    coreMesh.visible = false;
    coreMesh.renderOrder = 23;
    this.root.add(coreMesh);

    this.cylinders.push({
      mesh: coreMesh,
      geo: coreGeo,
      mat: coreMat,
      age: -delay - 0.08,
      duration: duration * 0.92,
      spinY: -2.4,
      scaleFrom: new THREE.Vector3(0.15, 1.0, 0.15),
      scaleTo: new THREE.Vector3(1.15, 1.05, 1.15),
      baseOpacity: 0.65,
    });
  }

  // Ex-Dream volumetric mirror-ball prism rays are driven by the dedicated GLSL engine in ExdreamPrismFX.ts

  private spawnGlitchSlabs(count: number, colorHex: string, accentHex: string, delay: number, duration: number): void {
    const tex = getGlitchBarTexture();
    for (let i = 0; i < count; i++) {
      const y = (Math.random() - 0.5) * 4.2;
      const x = (Math.random() - 0.5) * 3.4;
      this.spawnBillboard(
        tex,
        i % 2 === 0 ? colorHex : accentHex,
        new THREE.Vector3(x, y, 1.7 + Math.random() * 0.7),
        delay + Math.random() * 0.45,
        duration * (0.45 + Math.random() * 0.45),
        1.8 + Math.random() * 1.8,
        2.6 + Math.random() * 2.2,
        0,
        true,
        0.78,
        new THREE.Vector3((Math.random() - 0.5) * 3.8, 0, 0)
      );
    }
  }

  // ==========================================================================
  // BOSS / UPGRADE / FINAL FORM BESPOKE 3D FINISHER SPECTACLES
  // ==========================================================================

  // Catastrom volcanic magma & Orderm glacial crystal effects are driven by dedicated GLSL engines
  // in CatastromMagmaFX.ts and OrdermCrystalFX.ts respectively.

  /** Ex-Dream: 4-Base Capsem Resonance Orbs (Impact / Stream / Recovery / Wonder) spiraling gracefully into core */
  private spawnExdreamFourFormResonance(): void {
    const baseFour = [
      { color: '#ff2438', accent: '#ff9078', angle: 0 }, // Impact
      { color: '#22b8ff', accent: '#8cf8ff', angle: Math.PI * 0.5 }, // Stream
      { color: '#1ee880', accent: '#b4ffd8', angle: Math.PI }, // Recovery
      { color: '#b45cff', accent: '#e4b8ff', angle: Math.PI * 1.5 }, // Wonder
    ];

    // 4-category resonance orbs orbiting & converging into the central Ex-Dream mirror-ball core (0.0 -> 0.72s)
    for (let i = 0; i < baseFour.length; i++) {
      const f = baseFour[i];
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 12; s++) {
        const u = s / 12;
        const radius = THREE.MathUtils.lerp(4.6, 0.14, Math.pow(u, 1.35));
        const ang = f.angle + u * Math.PI * 2.65;
        const z = THREE.MathUtils.lerp(-1.25, 0.85, u);
        pts.push(new THREE.Vector3(Math.cos(ang) * radius, Math.sin(ang) * radius * 0.72, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      this.spawnPathComet(curve, f.color, f.accent, 0.02 + i * 0.05, 0.72);
    }
  }

  // ==========================================================================
  // PER-FRAME UPDATE (Dynamically oriented to live camera!)
  // ==========================================================================
  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    audio: AudioEnergy = { bass: 0, mid: 0, high: 0, overall: 0 }
  ): void {
    // 0. Dramatic finisher dim envelope
    if (this.finisherDimElapsed >= 0) {
      this.finisherDimElapsed += dt;
      if (this.finisherDimElapsed >= this.finisherDimDuration) {
        this.finisherDimElapsed = -1;
      }
    }

    // 0b. Process scheduled impact bloom/rim light pulses
    this.currentImpactBoost = Math.max(0, this.currentImpactBoost - dt * 2.4);
    for (let i = this.scheduledPulses.length - 1; i >= 0; i--) {
      const p = this.scheduledPulses[i];
      p.delay -= dt;
      if (p.delay <= 0) {
        this.currentImpactBoost = Math.max(this.currentImpactBoost, p.strength);
        this.scheduledPulses.splice(i, 1);
      }
    }

    // 0c. Update dedicated GLSL signature VFX engines
    this.catastromMagma.update(dt);
    this.exdreamPrism.update(dt);
    this.ordermCrystal.update(dt, camera);
    this.plasmaStorm.update(dt);
    this.elementalStage.update(dt);
    this.zzzFinisher.update(dt, camera, audio);

    // 1. Update camera-aware billboards (ZZZ glyphs, reticles, hex gates, authority sigils, glitch slabs)
    for (let i = this.billboards.length - 1; i >= 0; i--) {
      const b = this.billboards[i];
      b.age += dt;
      if (b.age < 0) {
        b.mesh.visible = false;
        continue;
      }
      const norm = b.age / b.duration;
      if (norm >= 1) {
        this.root.remove(b.mesh);
        b.mat.dispose();
        this.billboards.splice(i, 1);
        continue;
      }
      b.mesh.visible = true;
      const easeOut = 1 - Math.pow(1 - norm, 3);
      b.mesh.scale.setScalar(THREE.MathUtils.lerp(b.startScale, b.endScale, easeOut));
      if (b.velocity) {
        b.mesh.position.addScaledVector(b.velocity, dt);
      }
      if (b.faceCamera) {
        b.mesh.quaternion.copy(camera.quaternion);
        b.mesh.rotateZ(b.spinZ * b.age);
      } else {
        b.mesh.rotation.x = -Math.PI / 2;
        b.mesh.rotation.z += b.spinZ * dt;
      }
      const env = Math.sin(Math.min(1, norm * 4.5) * (Math.PI / 2)) * (1 - Math.pow(norm, 2.2));
      b.mat.opacity = b.baseOpacity * env;
    }

    // 2. Update 3D Path Comets (Zeztz Rider Kick dive / Nox Gun railgun bolts)
    for (let i = this.comets.length - 1; i >= 0; i--) {
      const c = this.comets[i];
      c.age += dt;
      if (c.age < 0) {
        c.group.visible = false;
        c.trailMesh.visible = false;
        continue;
      }
      const norm = c.age / c.duration;
      if (norm >= 1) {
        this.root.remove(c.group);
        this.root.remove(c.trailMesh);
        c.trailGeo.dispose();
        c.trailMat.dispose();
        c.headMat.dispose();
        c.coneMat.dispose();
        this.comets.splice(i, 1);
        continue;
      }
      c.group.visible = true;
      c.trailMesh.visible = true;
      const pos = c.curve.getPointAt(Math.min(1, norm));
      const lookPos = c.curve.getPointAt(Math.min(1, norm + 0.02));
      c.group.position.copy(pos);
      c.group.lookAt(lookPos);

      const pulse = 1.0 + Math.sin(norm * Math.PI) * 0.45;
      c.group.scale.setScalar(pulse);
      c.headMat.opacity = (1 - Math.pow(norm, 3)) * 0.98;
      c.coneMat.opacity = (1 - Math.pow(norm, 2.5)) * 0.88;
      c.trailMat.opacity = Math.sin(norm * Math.PI) * 0.82;
    }

    // 3. Update 3D Dream-Glass / Crystal / Monolith Shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.age += dt;
      if (s.age < 0) {
        s.mesh.visible = false;
        continue;
      }
      const norm = s.age / s.duration;
      if (norm >= 1) {
        this.root.remove(s.mesh);
        s.mat.dispose();
        this.shards.splice(i, 1);
        continue;
      }
      s.mesh.visible = true;
      s.vel.y += s.gravity * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      s.mat.opacity = (1 - Math.pow(norm, 1.8)) * 0.92;
    }

    // 4. Update 3D Procedural Lightning Bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.age += dt;
      if (b.age < 0) {
        b.mesh.visible = false;
        continue;
      }
      const norm = b.age / b.duration;
      if (norm >= 1) {
        this.root.remove(b.mesh);
        b.geo.dispose();
        b.mat.dispose();
        this.bolts.splice(i, 1);
        continue;
      }
      const flicker = Math.sin(b.age * 68 + b.flickerPhase) > -0.25;
      b.mesh.visible = flicker;
      b.mat.opacity = (1 - norm) * 0.95;
    }

    // 5. Update 3D Crescent Slash Arcs
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.age += dt;
      if (s.age < 0) {
        s.mesh.visible = false;
        continue;
      }
      const norm = s.age / s.duration;
      if (norm >= 1) {
        this.root.remove(s.mesh);
        s.geo.dispose();
        s.mat.dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      s.mesh.visible = true;
      const ease = 1 - Math.pow(1 - norm, 3);
      s.mesh.scale.setScalar(THREE.MathUtils.lerp(s.startScale, s.endScale, ease));
      s.mesh.rotation.z += s.sweepSpeed * dt;
      s.mat.opacity = Math.sin(norm * Math.PI) * 0.95;
    }

    // 6. Update 3D Cylinders / Hex Domes / Authority Pillars / Rainbow Mirror Rays
    for (let i = this.cylinders.length - 1; i >= 0; i--) {
      const c = this.cylinders[i];
      c.age += dt;
      if (c.age < 0) {
        c.mesh.visible = false;
        continue;
      }
      const norm = c.age / c.duration;
      if (norm >= 1) {
        this.root.remove(c.mesh);
        c.geo.dispose();
        c.mat.dispose();
        this.cylinders.splice(i, 1);
        continue;
      }
      c.mesh.visible = true;
      const ease = 1 - Math.pow(1 - norm, 2.6);
      c.mesh.scale.lerpVectors(c.scaleFrom, c.scaleTo, ease);
      c.mesh.rotation.y += c.spinY * dt;
      c.mat.opacity = Math.sin(norm * Math.PI) * c.baseOpacity;
    }

    // 7. Update 3D Ribbons / Coiled Dragons / Vector Guides
    for (let i = this.ribbons.length - 1; i >= 0; i--) {
      const r = this.ribbons[i];
      r.age += dt;
      if (r.age < 0) {
        r.mesh.visible = false;
        continue;
      }
      const norm = r.age / r.duration;
      if (norm >= 1) {
        this.root.remove(r.mesh);
        r.geo.dispose();
        r.mat.dispose();
        this.ribbons.splice(i, 1);
        continue;
      }
      r.mesh.visible = true;
      const ease = 1 - Math.pow(1 - norm, 2.5);
      r.mesh.scale.setScalar(0.8 + ease * (r.maxScale - 0.8));
      r.mesh.rotation.x += r.spinVel.x * dt;
      r.mesh.rotation.y += r.spinVel.y * dt;
      r.mesh.rotation.z += r.spinVel.z * dt;
      const envOpacity = Math.sin(norm * Math.PI) * 0.9;
      if (r.mat instanceof THREE.ShaderMaterial) {
        if (r.mat.uniforms.uTime) r.mat.uniforms.uTime.value = r.age;
        if (r.mat.uniforms.uAlpha) r.mat.uniforms.uAlpha.value = envOpacity;
      } else {
        r.mat.opacity = envOpacity;
      }
    }
  }
}
