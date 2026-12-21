import * as THREE from 'three';
import type { CapsemItem } from '../types/driver';
import { type RiderVfxArchetype, isZeztzFinisherEligible, resolveRiderVfxArchetype } from './CinematicDirector';
import type { BurstKind } from './DreamEnergyFX';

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
  private readonly scheduledHitStops: { delay: number; duration: number; timeScale: number }[] = [];

  // Shared lightweight geometries
  private readonly planeGeo = new THREE.PlaneGeometry(1, 1);
  private readonly shardGeo = new THREE.OctahedronGeometry(0.24, 0);
  private readonly hexShardGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.04, 6);
  private readonly sphereGeo = new THREE.SphereGeometry(0.32, 14, 12);
  private readonly coneGeo = new THREE.ConeGeometry(0.46, 1.55, 14, 1, true);

  private currentImpactBoost = 0;
  private hitStopRemaining = 0;
  private hitStopScale = 1.0;
  private finisherDimElapsed = -1;
  private finisherDimDuration = 1.85;

  public getImpactBoost(): number {
    return this.currentImpactBoost;
  }

  /** Returns 0..1 dramatic backdrop dimming intensity during finisher climax */
  public getFinisherDimFactor(): number {
    if (this.finisherDimElapsed < 0 || this.finisherDimElapsed >= this.finisherDimDuration) return 0;
    const t = this.finisherDimElapsed / this.finisherDimDuration;
    if (t < 0.16) return t / 0.16;
    if (t < 0.68) return 1.0;
    return Math.max(0, 1 - (t - 0.68) / 0.32);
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
      this.spawnLightningCluster(4, col, acc, 0, 0.65);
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
        // High-voltage golden lightning arcs crackling across the stage + glowing Z bolt
        this.spawnLightningCluster(8, col, acc, 0.05, 1.25);
        this.spawnLightningCluster(6, '#ffffff', col, 0.55, 0.95);
        this.spawnBillboard(getZGlyphTexture(), col, new THREE.Vector3(0, 0, 1.9), 0.45, 1.2, 1.1, 4.2, 0.15, true, 0.95);
        this.scheduledPulses.push({ delay: 0.55, strength: 0.55 });
        break;
      }

      case 'zeztz_catastrom': {
        // Dualmare Catastrom: Volcanic magma flame ribbons + twin fiery wing slashes
        this.spawnDreamRibbons(6, col, acc, 0.0, 1.45, dir);
        this.spawnSlashArc(col, 0.35, 1.05, -0.65, 2.2, 5.4, 0.4);
        this.spawnSlashArc(acc, 0.45, 1.05, 0.65, 2.2, 5.4, -0.4);
        this.spawnShatterBurst(22, col, acc, 0.55, 1.2, false, false);
        this.scheduledPulses.push({ delay: 0.55, strength: 0.58 });
        break;
      }

      case 'zeztz_orderm': {
        // Dualmare Orderm: Ice-blue crystalline astrolabe & geometric reconstruction lattice
        this.spawnHoloCylinder(col, 0.0, 1.5, 3.0, 5.6, true);
        this.spawnBillboard(getAuthoritySigilTexture(), acc, new THREE.Vector3(0, 0, 1.75), 0.25, 1.35, 1.6, 4.8, 1.4, true, 0.88);
        this.spawnShatterBurst(18, col, '#ffffff', 0.55, 1.2, true, false);
        this.scheduledPulses.push({ delay: 0.55, strength: 0.52 });
        break;
      }

      case 'zeztz_exdream': {
        // Final Form Ex-Dream: Iridescent rainbow mirror-ball volumetric rays + prismatic ZZZ crest
        this.spawnRainbowMirrorRays(10, 0.05, 1.65);
        this.spawnBillboard(getZzzStampTexture(), '#ffffff', new THREE.Vector3(0, 0, 1.8), 0.45, 1.35, 1.5, 5.0, 0.85, true, 0.94);
        this.spawnRainbowShatterBurst(26, 0.55, 1.35);
        this.scheduledPulses.push({ delay: 0.55, strength: 0.62 });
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

    // Trigger dramatic studio dimming + tokusatsu Hit-Stop right at the 1.04s impact frame!
    this.finisherDimElapsed = 0;
    this.finisherDimDuration = isSuper ? 2.25 : 1.85;
    this.scheduledHitStops.push({
      delay: 1.04,
      duration: isSuper ? 0.11 : 0.088,
      timeScale: 0.14,
    });

    switch (archetype) {
      case 'zeztz_physicam': {
        // SHOW-ACCURATE ZEZTZ (ZZZ) RIDER KICK!
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_technolom': {
        // Tech-Stream Rider Kick: Holo tunnel + lock-on reticle + cyan Z-kick dive + digital shatter
        this.spawnHoloCylinder(col, 0.0, 1.45, 2.8, 5.4, true);
        this.spawnBillboard(getReticleTexture(), acc, new THREE.Vector3(0, 0, 2.1), 0.05, 1.18, 3.6, 1.3, 2.8, true, 0.92);
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_esprim': {
        // Esprim Harmonic Banish Kick: Sequential emerald hex-prism gates pierced by Z-kick -> crystal petal shatter!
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
        // Paradigm Gravity Collapse Kick: Singularity implosion -> Z-kick inversion blast!
        this.spawnGravityWell(col, acc, 0.0, 1.18, Math.round(24 * mult));
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_plasma': {
        // Inazuma Plasma Thunderbolt Rider Kick: Crackling 3D golden lightning + hyper-speed Z-kick!
        this.spawnLightningCluster(Math.round(8 * mult), col, acc, 0.05, 1.15);
        this.spawnLightningCluster(Math.round(10 * mult), '#ffffff', col, 1.18, 1.25);
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_catastrom': {
        // Catastrom Crush: Twin 3D volcanic flame wings + magma fissure eruption + triple X-slashes + obsidian shatter!
        this.spawnCatastromVolcanicWings(col, acc, isSuper);
        this.spawnSlashArc(col, 0.32, 0.85, -0.78, 2.2, 6.2, 0.25);
        this.spawnSlashArc(acc, 0.50, 0.85, 0.78, 2.4, 6.4, -0.25);
        this.spawnSlashArc('#ff5518', 0.70, 0.92, 0.0, 2.8, 7.2, 0.08);
        this.spawnShatterBurst(Math.round(22 * mult), '#ff2214', '#ffb830', 1.06, 1.35, false, false);
        this.scheduledPulses.push({ delay: 0.52, strength: 0.52 }, { delay: 1.06, strength: 0.92 });
        this.spawnZeztzRiderKick(col, acc, isSuper, false, false);
        break;
      }

      case 'zeztz_orderm': {
        // Orderm Pierce: Triple counter-rotating 3D ice-blue astrolabe + converging orbital judgment laser cage + crystal prism shatter!
        this.spawnOrdermAstrolabeMatrix(col, acc, isSuper);
        this.scheduledPulses.push({ delay: 0.48, strength: 0.46 }, { delay: 1.06, strength: 0.86 });
        this.spawnZeztzRiderKick(col, acc, isSuper, true, false);
        break;
      }

      case 'zeztz_exdream': {
        // Final Form Ex-Dream Grand Banish: 4-Base Capsem Resonance Orbs + 7 Rainbow Aurora Ribbons + Mirror-Ball Dome + Prismatic Z-Kick!
        this.spawnExdreamFourFormResonance(isSuper);
        this.spawnRainbowMirrorRays(isSuper ? 14 : 10, 0.08, 2.35);
        this.scheduledPulses.push({ delay: 0.62, strength: 0.62 }, { delay: 1.06, strength: 1.0 });
        this.spawnZeztzRiderKick('#48fff0', '#ff64c8', isSuper, false, true);
        if (isSuper) {
          this.spawnShatterBurst(32, '#ffe878', '#48fff0', 1.24, 1.55, true, true);
        }
        break;
      }

      case 'nox_shadow': {
        // Dark Zeztz (darkness) uses Zeztz Rider Kick with dark-abyss energy palette!
        if (capsem.id === 'darkness') {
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

    // Glowing pre-lock Z vector line (bloom-safe opacity)
    const guideGeo = new THREE.TubeGeometry(zCurve, 44, isSuper ? 0.068 : 0.048, 8, false);
    const guideMat = new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const guideMesh = new THREE.Mesh(guideGeo, guideMat);
    guideMesh.renderOrder = 27;
    this.root.add(guideMesh);
    this.ribbons.push({
      mesh: guideMesh,
      geo: guideGeo,
      mat: guideMat,
      age: 0,
      duration: 1.15,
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

  private spawnRainbowMirrorRays(count: number, delay: number, duration: number): void {
    for (let i = 0; i < count; i++) {
      const color = RAINBOW_HEX[i % RAINBOW_HEX.length];
      const geo = new THREE.ConeGeometry(0.45, 7.5, 10, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const ang = (i / count) * Math.PI * 2;
      mesh.position.set(0, 0, 0.3);
      mesh.rotation.set(Math.sin(ang) * 0.95, Math.cos(ang) * 0.55, ang);
      mesh.visible = false;
      mesh.renderOrder = 21;
      this.root.add(mesh);

      this.cylinders.push({
        mesh,
        geo,
        mat,
        age: -delay - (i % 3) * 0.04,
        duration,
        spinY: (i % 2 === 0 ? 1 : -1) * 1.4,
        scaleFrom: new THREE.Vector3(0.4, 0.25, 0.4),
        scaleTo: new THREE.Vector3(1.2, 1.15, 1.2),
        baseOpacity: 0.36,
      });
    }
  }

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

  /** Catastrom: Sculpted 3D twin volcanic crimson/gold blade-wings + rising magma fissure pillar */
  private spawnCatastromVolcanicWings(col: string, acc: string, isSuper: boolean): void {
    const featherCount = isSuper ? 6 : 4;
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < featherCount; i++) {
        const t = i / Math.max(1, featherCount - 1);
        const span = 3.2 + t * 2.4;
        const lift = 2.1 - t * 2.5;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.65, 0.1 - t * 0.35, -0.65),
          new THREE.Vector3(side * (span * 0.48), lift * 0.65 + 0.45, -1.15 - t * 0.25),
          new THREE.Vector3(side * span, lift, -0.45 - t * 0.3),
        ]);
        const geo = new THREE.TubeGeometry(curve, 24, 0.095 - t * 0.015, 7, false);
        const mat = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? col : acc,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.renderOrder = 26;
        this.root.add(mesh);
        this.ribbons.push({
          mesh,
          geo,
          mat,
          age: -0.04 * i,
          duration: isSuper ? 1.75 : 1.45,
          spinVel: new THREE.Vector3(0, 0, side * (0.06 - t * 0.04)),
          maxScale: 1.24,
        });
      }
    }

    // Rising molten fissure pillar erupting behind the belt
    const fissureGeo = new THREE.CylinderGeometry(0.95, 2.2, 8.5, 16, 1, true);
    const fissureMat = new THREE.MeshBasicMaterial({
      color: '#ff3410',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fissure = new THREE.Mesh(fissureGeo, fissureMat);
    fissure.position.set(0, -0.4, -1.35);
    fissure.renderOrder = 23;
    this.root.add(fissure);
    this.cylinders.push({
      mesh: fissure,
      geo: fissureGeo,
      mat: fissureMat,
      age: -0.05,
      duration: 1.45,
      scaleFrom: new THREE.Vector3(0.45, 0.25, 0.45),
      scaleTo: new THREE.Vector3(1.65, 1.3, 1.65),
      spinY: 2.2,
      baseOpacity: 0.38,
    });
  }

  /** Orderm: Triple counter-rotating 3D ice-blue astrolabe + converging orbital judgment lasers */
  private spawnOrdermAstrolabeMatrix(col: string, acc: string, isSuper: boolean): void {
    // 3 staggered counter-rotating astrolabe & hex-prism layers
    const layerDefs = [
      { z: -0.9, s0: 2.2, s1: 5.4, spin: 1.45, delay: 0.0, tex: getAuthoritySigilTexture(), c: col },
      { z: 0.65, s0: 4.8, s1: 2.2, spin: -2.1, delay: 0.12, tex: getHexGateTexture(), c: acc },
      { z: 1.95, s0: 1.6, s1: 4.2, spin: 2.6, delay: 0.24, tex: getAuthoritySigilTexture(), c: '#ffffff' },
    ];
    for (const l of layerDefs) {
      this.spawnBillboard(
        l.tex,
        l.c,
        new THREE.Vector3(0, 0, l.z),
        l.delay,
        isSuper ? 1.55 : 1.32,
        l.s0,
        l.s1,
        l.spin,
        true,
        0.84
      );
    }

    // Converging orbital judgment laser lattice (6–8 precision beams slicing into the center!)
    const beamCount = isSuper ? 8 : 6;
    for (let i = 0; i < beamCount; i++) {
      const angle = (i / beamCount) * Math.PI * 2 + Math.PI / beamCount;
      const beamGeo = new THREE.CylinderGeometry(0.032, 0.032, 9.6, 8, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#d8f6ff' : col,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(Math.cos(angle) * 2.1, Math.sin(angle) * 2.1, 0.85);
      beam.rotation.z = angle + Math.PI / 2;
      beam.rotation.x = 0.22;
      beam.renderOrder = 27;
      this.root.add(beam);
      this.cylinders.push({
        mesh: beam,
        geo: beamGeo,
        mat: beamMat,
        age: -(0.22 + i * 0.045),
        duration: 1.05,
        scaleFrom: new THREE.Vector3(0.4, 0.15, 0.4),
        scaleTo: new THREE.Vector3(1.5, 1.15, 1.5),
        spinY: 0,
        baseOpacity: 0.72,
      });
    }
  }

  /** Ex-Dream: 4-Base Capsem Resonance Orbs spiraling into core + 7 flowing rainbow aurora ribbons */
  private spawnExdreamFourFormResonance(isSuper: boolean): void {
    const baseFour = [
      { color: '#ff2438', accent: '#ff8a70', angle: 0 }, // Impact
      { color: '#22a6ff', accent: '#7cf2ff', angle: Math.PI * 0.5 }, // Stream
      { color: '#1ee880', accent: '#a8ffd0', angle: Math.PI }, // Recovery
      { color: '#a84cff', accent: '#e0a8ff', angle: Math.PI * 1.5 }, // Wonder
    ];

    // 4-category resonance orbs orbiting & converging into the central Ex-Dream core (0.0 -> 0.68s)
    for (let i = 0; i < baseFour.length; i++) {
      const f = baseFour[i];
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 10; s++) {
        const u = s / 10;
        const radius = THREE.MathUtils.lerp(4.4, 0.15, Math.pow(u, 1.35));
        const ang = f.angle + u * Math.PI * 2.6;
        const z = THREE.MathUtils.lerp(-1.2, 0.85, u);
        pts.push(new THREE.Vector3(Math.cos(ang) * radius, Math.sin(ang) * radius * 0.72, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      this.spawnPathComet(curve, f.color, f.accent, 0.02 + i * 0.05, 0.68);
    }

    // 7 flowing 3D Rainbow Aurora Ribbons sweeping around the Ex-Dream belt
    const rainbow = ['#ff3868', '#ff9824', '#ffe830', '#38f088', '#30e8ff', '#6c68ff', '#e050ff'];
    for (let i = 0; i < rainbow.length; i++) {
      const phase = (i / rainbow.length) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 12; s++) {
        const u = s / 12;
        const ang = phase + u * Math.PI * 1.45;
        const rad = 2.6 + Math.sin(u * Math.PI) * (isSuper ? 2.4 : 1.7);
        const y = (u - 0.5) * 4.4 + Math.sin(ang * 2) * 0.55;
        pts.push(new THREE.Vector3(Math.cos(ang) * rad, y, Math.sin(ang) * rad * 0.55 - 0.4));
      }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, isSuper ? 0.068 : 0.05, 7, false);
      const mat = new THREE.MeshBasicMaterial({
        color: rainbow[i],
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 26;
      this.root.add(mesh);
      this.ribbons.push({
        mesh,
        geo,
        mat,
        age: -0.06 * i,
        duration: isSuper ? 2.15 : 1.75,
        spinVel: new THREE.Vector3(0.18, 0.85, 0.25),
        maxScale: 1.32,
      });
    }
  }

  // ==========================================================================
  // PER-FRAME UPDATE (Dynamically oriented to live camera!)
  // ==========================================================================
  public update(rawDt: number, camera: THREE.Camera): void {
    // 0. Dramatic finisher dim envelope & tokusatsu Hit-Stop time-dilation
    if (this.finisherDimElapsed >= 0) {
      this.finisherDimElapsed += rawDt;
      if (this.finisherDimElapsed >= this.finisherDimDuration) {
        this.finisherDimElapsed = -1;
      }
    }

    for (let i = this.scheduledHitStops.length - 1; i >= 0; i--) {
      const hs = this.scheduledHitStops[i];
      hs.delay -= rawDt;
      if (hs.delay <= 0) {
        this.hitStopRemaining = Math.max(this.hitStopRemaining, hs.duration);
        this.hitStopScale = hs.timeScale;
        this.scheduledHitStops.splice(i, 1);
      }
    }

    let dt = rawDt;
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - rawDt);
      dt = rawDt * this.hitStopScale;
    }

    // 0b. Process scheduled impact bloom/rim light pulses
    this.currentImpactBoost = Math.max(0, this.currentImpactBoost - rawDt * 2.4);
    for (let i = this.scheduledPulses.length - 1; i >= 0; i--) {
      const p = this.scheduledPulses[i];
      p.delay -= rawDt;
      if (p.delay <= 0) {
        this.currentImpactBoost = Math.max(this.currentImpactBoost, p.strength);
        this.scheduledPulses.splice(i, 1);
      }
    }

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
      r.mat.opacity = Math.sin(norm * Math.PI) * 0.9;
    }
  }
}
