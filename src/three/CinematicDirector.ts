import * as THREE from 'three';
import type { CameraPreset, CapsemItem } from '../types/driver';

export interface CameraShot {
  position: THREE.Vector3;
  target: THREE.Vector3;
  speed: number;
}

export interface CameraKeyframe {
  /** Seconds from sequence start when this keyframe activates */
  atSec: number;
  position: THREE.Vector3;
  target: THREE.Vector3;
  speed: number;
  /** Optional subtle continuous orbit angular speed (rad/s) while holding this keyframe */
  orbitSpeed?: number;
  /** Optional camera impact shake triggered upon entering this keyframe */
  shakeIntensity?: number;
  shakeDuration?: number;
}

export type RiderVfxArchetype =
  | 'zeztz_physicam'
  | 'zeztz_technolom'
  | 'zeztz_esprim'
  | 'zeztz_paradigm'
  | 'zeztz_plasma'
  | 'zeztz_catastrom'
  | 'zeztz_orderm'
  | 'zeztz_exdream'
  | 'nox_shadow'
  | 'nox_gun'
  | 'nox_wolf'
  | 'dawn'
  | 'load';

export function isZeztzFinisherEligible(capsem: CapsemItem): boolean {
  // Only Zeztz (all non-rival forms) and Dark/Black Zeztz (darkness) get finisher VFX
  return capsem.category !== 'rival' || capsem.id === 'darkness';
}

export function resolveRiderVfxArchetype(capsem: CapsemItem): RiderVfxArchetype {
  switch (capsem.id) {
    case 'plasma':
    case 'booster':
      return 'zeztz_plasma';
    case 'catastrom':
      return 'zeztz_catastrom';
    case 'orderm':
      return 'zeztz_orderm';
    case 'agent':
    case 'exdream':
      return 'zeztz_exdream';
    case 'gun':
      return 'nox_gun';
    case 'wolf':
      return 'nox_wolf';
    case 'punish':
      return 'dawn';
    case 'extra':
    case 'shock':
    case 'panic':
      return 'load';
    case 'erase':
    case 'void':
    case 'shadow':
    case 'midnight_shadow':
    case 'darkness':
      return 'nox_shadow';
    default:
      break;
  }

  switch (capsem.category) {
    case 'technolom':
      return 'zeztz_technolom';
    case 'esprim':
      return 'zeztz_esprim';
    case 'paradigm':
      return 'zeztz_paradigm';
    case 'rival':
      return 'nox_shadow';
    case 'physicam':
    case 'upgrade':
    default:
      return 'zeztz_physicam';
  }
}

/**
 * Automatic Cinematic Camera Director with:
 * - Multi-stage choreographed keyframe sequences synced to Rider-specific Henshin & Finisher VFX
 * - Impact camera shake (Rider Kick shatter, Dawn void-tear, Load authority slam)
 * - Instant user-drag yield on OrbitControls interaction
 * - Portrait dynamic hFOV minimum distance floor enforcement
 */
export class CinematicDirector {
  private enabled = true;
  private activeShot: CameraShot | null = null;
  private userOverrideUntil = 0;

  // Multi-stage choreographed sequence state
  private sequence: CameraKeyframe[] = [];
  private sequenceElapsed = 0;
  private sequenceIndex = -1;
  private activeOrbitSpeed = 0;

  // Camera impact shake state (applied cleanly and reversed next frame so OrbitControls never drifts)
  private shakeIntensity = 0;
  private shakeDuration = 0;
  private shakeElapsed = 0;
  private lastShakeOffset = new THREE.Vector3();

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.activeShot = null;
      this.sequence = [];
      this.sequenceIndex = -1;
      this.activeOrbitSpeed = 0;
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isChoreographyActive(): boolean {
    return this.enabled && this.sequence.length > 0 && performance.now() >= this.userOverrideUntil;
  }

  /** Instantly yields control whenever the user grabs OrbitControls. */
  public onUserInteract(): void {
    this.activeShot = null;
    this.sequence = [];
    this.sequenceIndex = -1;
    this.activeOrbitSpeed = 0;
    this.userOverrideUntil = performance.now() + 2600;
  }

  public triggerShake(intensity: number, duration = 0.38): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
    this.shakeElapsed = 0;
  }

  public moveToPreset(preset: CameraPreset, minFramingDist: number): void {
    const baseDist = Math.max(10.8, minFramingDist);
    const shots: Record<CameraPreset, CameraShot> = {
      front: {
        position: new THREE.Vector3(0, 0.15, baseDist),
        target: new THREE.Vector3(0, -0.35, 0),
        speed: 5.5,
      },
      angle45: {
        position: new THREE.Vector3(baseDist * 0.56, baseDist * 0.22, baseDist * 0.82),
        target: new THREE.Vector3(0, -0.3, -0.2),
        speed: 5.0,
      },
      closeup: {
        position: new THREE.Vector3(-0.35, 0.15, Math.max(6.2, minFramingDist * 0.78)),
        target: new THREE.Vector3(0, 0, 0.25),
        speed: 5.8,
      },
      side: {
        position: new THREE.Vector3(-baseDist * 0.82, 0.65, baseDist * 0.56),
        target: new THREE.Vector3(0, -0.2, -0.4),
        speed: 5.0,
      },
    };
    this.userOverrideUntil = 0;
    this.sequence = [];
    this.sequenceIndex = -1;
    this.activeOrbitSpeed = 0;
    this.activeShot = shots[preset];
  }

  public triggerEventShot(
    event: 'insert' | 'lever' | 'henshin' | 'ability' | 'finisher' | 'superFinisher' | 'release',
    minFramingDist: number,
    capsem?: CapsemItem | null
  ): void {
    if (!this.enabled) return;
    // Deliberate climax triggers (henshin / finisher / superFinisher) always play their choreography
    // (user can still grab OrbitControls mid-sequence to immediately yield control).
    const isClimax = event === 'henshin' || event === 'finisher' || event === 'superFinisher';
    if (isClimax) {
      this.userOverrideUntil = 0;
    } else if (performance.now() < this.userOverrideUntil) {
      return;
    }
    const d = Math.max(10.6, minFramingDist);

    // Simple single-shot events
    if (event === 'insert') {
      this.startSingleShot(new THREE.Vector3(0.95, 0.45, Math.max(9.6, d)), new THREE.Vector3(0, -0.3, 0.15), 4.6);
      return;
    }
    if (event === 'lever') {
      this.startSingleShot(new THREE.Vector3(-2.15, 0.95, Math.max(9.2, d)), new THREE.Vector3(-0.3, -0.15, 0.1), 5.2);
      return;
    }
    if (event === 'release') {
      this.startSingleShot(new THREE.Vector3(0, 0.15, d), new THREE.Vector3(0, -0.35, 0), 4.5);
      return;
    }

    const archetype = capsem ? resolveRiderVfxArchetype(capsem) : 'zeztz_physicam';

    if (event === 'ability') {
      this.startSequence([
        {
          atSec: 0,
          position: new THREE.Vector3(d * 0.34, 0.45, d * 0.95),
          target: new THREE.Vector3(0, -0.2, 0.1),
          speed: 5.8,
          orbitSpeed: -0.24,
          shakeIntensity: 0.12,
          shakeDuration: 0.22,
        },
        {
          atSec: 1.05,
          position: new THREE.Vector3(0, 0.15, d * 1.02),
          target: new THREE.Vector3(0, -0.3, 0),
          speed: 3.4,
          orbitSpeed: 0,
        },
      ]);
      return;
    }

    if (event === 'henshin') {
      this.startSequence(this.buildHenshinSequence(archetype, d));
      return;
    }

    // Finisher & Super Finisher choreographed camera sequences (ZZZ & Dark ZZZ only!)
    if (capsem && !isZeztzFinisherEligible(capsem)) {
      this.startSingleShot(new THREE.Vector3(0, 0.15, d * 1.04), new THREE.Vector3(0, -0.35, 0), 4.2);
      return;
    }
    const isSuper = event === 'superFinisher';
    this.startSequence(this.buildFinisherSequence(archetype, d, isSuper));
  }

  private startSingleShot(position: THREE.Vector3, target: THREE.Vector3, speed: number): void {
    this.sequence = [];
    this.sequenceIndex = -1;
    this.activeOrbitSpeed = 0;
    this.activeShot = { position, target, speed };
  }

  private startSequence(keyframes: CameraKeyframe[]): void {
    this.sequence = keyframes;
    this.sequenceElapsed = 0;
    this.sequenceIndex = -1;
    this.activeOrbitSpeed = 0;
    this.activeShot = null;
  }

  private buildHenshinSequence(archetype: RiderVfxArchetype, d: number): CameraKeyframe[] {
    switch (archetype) {
      case 'dawn':
        // Majestic low-angle ascent showcasing coiled crimson-purple dragon ribbons
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(-d * 0.28, -1.25, d * 0.88),
            target: new THREE.Vector3(0, 0.1, 0.2),
            speed: 5.2,
            orbitSpeed: 0.36,
          },
          {
            atSec: 0.72,
            position: new THREE.Vector3(d * 0.44, -0.65, d * 1.08),
            target: new THREE.Vector3(0, -0.05, 0),
            speed: 4.4,
            orbitSpeed: 0.22,
            shakeIntensity: 0.18,
            shakeDuration: 0.3,
          },
          {
            atSec: 1.85,
            position: new THREE.Vector3(0, 0.1, d * 1.05),
            target: new THREE.Vector3(0, -0.3, 0),
            speed: 3.2,
          },
        ];

      case 'load':
        // High regal downward authority angle -> heroic front lock
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(d * 0.24, 2.35, d * 0.94),
            target: new THREE.Vector3(0, -0.2, 0),
            speed: 4.8,
            orbitSpeed: -0.28,
          },
          {
            atSec: 0.85,
            position: new THREE.Vector3(-d * 0.32, 0.75, d * 1.12),
            target: new THREE.Vector3(0, -0.2, 0),
            speed: 4.2,
            shakeIntensity: 0.16,
            shakeDuration: 0.28,
          },
          {
            atSec: 1.9,
            position: new THREE.Vector3(0, 0.15, d * 1.04),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 3.2,
          },
        ];

      case 'nox_shadow':
      case 'nox_gun':
      case 'nox_wolf':
        // Stealthy low-side whip pan with glitch snap
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(-d * 0.55, -0.35, d * 0.84),
            target: new THREE.Vector3(0, -0.1, 0.15),
            speed: 6.2,
            orbitSpeed: 0.42,
          },
          {
            atSec: 0.65,
            position: new THREE.Vector3(d * 0.36, 0.35, d * 1.02),
            target: new THREE.Vector3(0, -0.2, 0),
            speed: 5.5,
            shakeIntensity: 0.16,
            shakeDuration: 0.26,
          },
          {
            atSec: 1.75,
            position: new THREE.Vector3(0, 0.15, d * 1.04),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 3.4,
          },
        ];

      case 'zeztz_exdream':
      case 'zeztz_catastrom':
      case 'zeztz_orderm':
      case 'zeztz_plasma':
        // Grand upgrade 3/4 orbit showcasing wings / lightning / rainbow prism rays
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(-d * 0.18, 0.25, Math.max(7.6, d * 0.84)),
            target: new THREE.Vector3(0, 0, 0.25),
            speed: 5.8,
          },
          {
            atSec: 0.55,
            position: new THREE.Vector3(d * 0.54, 0.55, d * 1.06),
            target: new THREE.Vector3(0, -0.15, 0),
            speed: 4.5,
            orbitSpeed: -0.35,
            shakeIntensity: 0.18,
            shakeDuration: 0.32,
          },
          {
            atSec: 1.85,
            position: new THREE.Vector3(0, 0.15, d * 1.08),
            target: new THREE.Vector3(0, -0.32, 0),
            speed: 3.2,
          },
        ];

      default:
        // Classic Zeztz (Physicam / Technolom / Esprim / Paradigm): tight spin -> 3/4 showcase of ZZZ crest & dream ribbons -> hero front
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(0.25, 0.2, Math.max(7.8, d * 0.85)),
            target: new THREE.Vector3(0, 0, 0.2),
            speed: 5.6,
          },
          {
            atSec: 0.52,
            position: new THREE.Vector3(-d * 0.44, 0.45, d * 1.02),
            target: new THREE.Vector3(0, -0.15, 0.1),
            speed: 4.6,
            orbitSpeed: 0.32,
            shakeIntensity: 0.14,
            shakeDuration: 0.26,
          },
          {
            atSec: 1.65,
            position: new THREE.Vector3(0, 0.15, d * 1.04),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 3.3,
          },
        ];
    }
  }

  private buildFinisherSequence(archetype: RiderVfxArchetype, d: number, isSuper: boolean): CameraKeyframe[] {
    const shakeBoost = isSuper ? 1.45 : 1.0;

    switch (archetype) {
      case 'dawn':
        // Punish Shoot The End: low charge -> sweep across dragon void-tear -> massive impact shake
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(-d * 0.34, -0.95, Math.max(8.2, d * 0.88)),
            target: new THREE.Vector3(0, 0.05, 0.2),
            speed: 5.8,
            orbitSpeed: 0.34,
          },
          {
            atSec: 0.62,
            position: new THREE.Vector3(d * 0.52, -0.45, d * 1.12),
            target: new THREE.Vector3(0, 0.1, 0.2),
            speed: 5.4,
            orbitSpeed: -0.25,
            shakeIntensity: 0.18 * shakeBoost,
            shakeDuration: 0.28,
          },
          {
            atSec: 1.05,
            position: new THREE.Vector3(-d * 0.2, -0.6, d * 1.24),
            target: new THREE.Vector3(0, -0.1, 0),
            speed: 7.2,
            shakeIntensity: 0.48 * shakeBoost,
            shakeDuration: 0.58,
          },
          {
            atSec: 2.55,
            position: new THREE.Vector3(0, 0.15, d * 1.06),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 3.0,
          },
        ];

      case 'load':
        // Authority Crush: high downward lock -> orbital sweep around descending beam -> seismic slam
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(0.4, 2.6, d * 0.96),
            target: new THREE.Vector3(0, -0.1, 0),
            speed: 5.5,
            orbitSpeed: -0.35,
          },
          {
            atSec: 0.68,
            position: new THREE.Vector3(-d * 0.48, 1.3, d * 1.12),
            target: new THREE.Vector3(0, 0.0, 0),
            speed: 5.0,
            orbitSpeed: -0.2,
          },
          {
            atSec: 1.05,
            position: new THREE.Vector3(d * 0.18, -0.75, d * 1.22),
            target: new THREE.Vector3(0, -0.25, 0),
            speed: 7.4,
            shakeIntensity: 0.5 * shakeBoost,
            shakeDuration: 0.6,
          },
          {
            atSec: 2.55,
            position: new THREE.Vector3(0, 0.15, d * 1.05),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 3.0,
          },
        ];

      case 'nox_gun':
        // Sniper lock-on zoom -> recoil pull-back with rapid-fire micro-shakes
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(d * 0.36, 0.35, Math.max(7.8, d * 0.84)),
            target: new THREE.Vector3(0, 0, 0.3),
            speed: 6.5,
          },
          {
            atSec: 0.58,
            position: new THREE.Vector3(-d * 0.46, 0.15, d * 1.12),
            target: new THREE.Vector3(0, 0, 0.4),
            speed: 6.8,
            shakeIntensity: 0.24 * shakeBoost,
            shakeDuration: 0.35,
          },
          {
            atSec: 1.05,
            position: new THREE.Vector3(d * 0.22, -0.25, d * 1.2),
            target: new THREE.Vector3(0, -0.15, 0),
            speed: 6.8,
            shakeIntensity: 0.42 * shakeBoost,
            shakeDuration: 0.48,
          },
          {
            atSec: 2.35,
            position: new THREE.Vector3(0, 0.15, d * 1.04),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 3.1,
          },
        ];

      case 'nox_wolf':
      case 'nox_shadow':
        // Stealth side dash -> violent cross-slash / erasure rift whip -> shadow shatter
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(-d * 0.5, -0.25, Math.max(8.2, d * 0.88)),
            target: new THREE.Vector3(0, -0.05, 0.2),
            speed: 6.2,
            orbitSpeed: 0.4,
          },
          {
            atSec: 0.62,
            position: new THREE.Vector3(d * 0.48, 0.45, d * 1.08),
            target: new THREE.Vector3(0, 0, 0.1),
            speed: 6.5,
            shakeIntensity: 0.22 * shakeBoost,
            shakeDuration: 0.3,
          },
          {
            atSec: 1.05,
            position: new THREE.Vector3(-d * 0.26, -0.45, d * 1.22),
            target: new THREE.Vector3(0, -0.2, 0),
            speed: 7.2,
            shakeIntensity: 0.48 * shakeBoost,
            shakeDuration: 0.55,
          },
          {
            atSec: 2.45,
            position: new THREE.Vector3(0, 0.15, d * 1.05),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 3.0,
          },
        ];

      case 'zeztz_catastrom':
        // Catastrom Crush: Dramatic low-angle upward surge -> high-side volcanic slash whip-pan -> heavy tremor pullback!
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(-d * 0.36, -d * 0.3, d * 0.78),
            target: new THREE.Vector3(0, 0.25, 0.1),
            speed: 7.2,
            orbitSpeed: -0.55,
            shakeIntensity: 0.18 * shakeBoost,
            shakeDuration: 0.32,
          },
          {
            atSec: 0.44,
            position: new THREE.Vector3(d * 0.68, d * 0.24, d * 0.96),
            target: new THREE.Vector3(0, 0.05, 0.2),
            speed: 7.5,
            orbitSpeed: 0.85,
            shakeIntensity: 0.28 * shakeBoost,
            shakeDuration: 0.3,
          },
          {
            atSec: 1.05,
            position: new THREE.Vector3(-d * 0.38, -d * 0.26, d * 1.28),
            target: new THREE.Vector3(0, -0.1, 0.1),
            speed: 9.0,
            shakeIntensity: 0.82 * shakeBoost,
            shakeDuration: 0.75,
          },
          {
            atSec: 2.9,
            position: new THREE.Vector3(0, 0.15, d * 1.06),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 2.6,
          },
        ];

      case 'zeztz_orderm':
        // Orderm Pierce: Fast ceremonial 3D orbital sweep showcasing triple astrolabe & laser lattice -> crisp dead-center lock-in!
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(d * 0.74, d * 0.18, d * 0.78),
            target: new THREE.Vector3(0, 0, 0.1),
            speed: 6.4,
            orbitSpeed: -1.45,
          },
          {
            atSec: 0.54,
            position: new THREE.Vector3(-d * 0.68, d * 0.28, d * 0.92),
            target: new THREE.Vector3(0, 0.05, 0.25),
            speed: 6.8,
            orbitSpeed: 1.15,
          },
          {
            atSec: 1.05,
            position: new THREE.Vector3(0.0, -d * 0.06, d * 1.22),
            target: new THREE.Vector3(0, -0.1, 0.15),
            speed: 9.2,
            shakeIntensity: 0.48 * shakeBoost,
            shakeDuration: 0.36,
          },
          {
            atSec: 2.85,
            position: new THREE.Vector3(0, 0.15, d * 1.06),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 2.8,
          },
        ];

      case 'zeztz_exdream':
        // Ex-Dream Grand Banish: Extreme hero close-up into 28-blade turbine & gold wings -> sweeping wide panoramic orbit for 4-orb resonance -> climax dive!
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(-d * 0.14, -d * 0.06, Math.max(5.6, d * 0.58)),
            target: new THREE.Vector3(0, 0.02, 0.25),
            speed: 7.4,
            orbitSpeed: 0.65,
          },
          {
            atSec: 0.44,
            position: new THREE.Vector3(d * 0.72, d * 0.32, d * 1.24),
            target: new THREE.Vector3(0, 0.1, 0.1),
            speed: 6.2,
            orbitSpeed: -1.1,
            shakeIntensity: 0.2 * shakeBoost,
            shakeDuration: 0.28,
          },
          {
            atSec: 1.05,
            position: new THREE.Vector3(-d * 0.34, -d * 0.24, d * 1.34),
            target: new THREE.Vector3(0, -0.1, 0.15),
            speed: 8.8,
            shakeIntensity: 0.74 * shakeBoost,
            shakeDuration: 0.72,
          },
          {
            atSec: 3.1,
            position: new THREE.Vector3(0, 0.15, d * 1.06),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 2.5,
          },
        ];

      default:
        // Zeztz (ZZZ) Signature Rider Kick Choreography (Physicam / Technolom / Esprim / Paradigm / Plasma / Dualmare / Ex-Dream):
        // Stage 0 (0.00s): Tight energy-lock charge at driver bay
        // Stage 1 (0.48s): Elevated 3/4 diagonal tracking shot showcasing the blazing "7/Z" Rider Kick trajectory dive!
        // Stage 2 (1.05s): Dramatic low-angle wide hero shot + heavy impact shake synced to screen glass shatter & ZZZ particles!
        // Stage 3 (2.65s): Smooth return to balanced showcase angle
        return [
          {
            atSec: 0,
            position: new THREE.Vector3(-d * 0.22, -0.2, Math.max(7.6, d * 0.84)),
            target: new THREE.Vector3(0, 0, 0.25),
            speed: 6.2,
            orbitSpeed: 0.3,
          },
          {
            atSec: 0.48,
            position: new THREE.Vector3(d * 0.54, 1.25, d * 1.04),
            target: new THREE.Vector3(0, 0.15, 0.35),
            speed: 6.0,
            orbitSpeed: -0.38,
            shakeIntensity: 0.18 * shakeBoost,
            shakeDuration: 0.24,
          },
          {
            atSec: 1.05,
            position: new THREE.Vector3(-d * 0.24, -0.58, d * 1.24),
            target: new THREE.Vector3(0, -0.15, 0.1),
            speed: 7.8,
            shakeIntensity: 0.54 * shakeBoost,
            shakeDuration: 0.62,
          },
          {
            atSec: 2.65,
            position: new THREE.Vector3(0, 0.15, d * 1.06),
            target: new THREE.Vector3(0, -0.35, 0),
            speed: 2.8,
          },
        ];
    }
  }

  public update(dt: number, camera: THREE.PerspectiveCamera, target: THREE.Vector3): boolean {
    // Undo previous frame's camera shake offset before computing smooth trajectory
    if (this.lastShakeOffset.lengthSq() > 0) {
      camera.position.sub(this.lastShakeOffset);
      target.sub(this.lastShakeOffset);
      this.lastShakeOffset.set(0, 0, 0);
    }

    let moved = false;

    // 1. Advance multi-stage choreographed sequence if active
    if (this.enabled && this.sequence.length > 0 && performance.now() >= this.userOverrideUntil) {
      this.sequenceElapsed += dt;
      while (
        this.sequenceIndex + 1 < this.sequence.length &&
        this.sequenceElapsed >= this.sequence[this.sequenceIndex + 1].atSec
      ) {
        this.sequenceIndex++;
        const kf = this.sequence[this.sequenceIndex];
        this.activeShot = {
          position: kf.position.clone(),
          target: kf.target.clone(),
          speed: kf.speed,
        };
        this.activeOrbitSpeed = kf.orbitSpeed ?? 0;
        if (kf.shakeIntensity && kf.shakeIntensity > 0) {
          this.triggerShake(kf.shakeIntensity, kf.shakeDuration ?? 0.38);
        }
      }

      // Gently orbit the active keyframe target position for live cinema camera motion
      if (this.activeShot && Math.abs(this.activeOrbitSpeed) > 0.001) {
        const rel = this.activeShot.position.clone().sub(this.activeShot.target);
        const angle = this.activeOrbitSpeed * dt;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const nx = rel.x * cosA - rel.z * sinA;
        const nz = rel.x * sinA + rel.z * cosA;
        this.activeShot.position.set(this.activeShot.target.x + nx, this.activeShot.position.y, this.activeShot.target.z + nz);
      }

      // End sequence cleanly once final keyframe has settled
      if (this.sequenceIndex === this.sequence.length - 1 && this.activeShot) {
        if (
          camera.position.distanceTo(this.activeShot.position) < 0.05 &&
          target.distanceTo(this.activeShot.target) < 0.05
        ) {
          this.sequence = [];
          this.sequenceIndex = -1;
          this.activeOrbitSpeed = 0;
          this.activeShot = null;
        }
      }
    }

    // 2. Smoothly interpolate camera toward activeShot
    if (this.activeShot) {
      const alpha = 1 - Math.exp(-this.activeShot.speed * dt);
      camera.position.lerp(this.activeShot.position, alpha);
      target.lerp(this.activeShot.target, alpha);
      moved = true;

      if (
        this.sequence.length === 0 &&
        camera.position.distanceTo(this.activeShot.position) < 0.04 &&
        target.distanceTo(this.activeShot.target) < 0.04
      ) {
        this.activeShot = null;
      }
    }

    // 3. Apply decaying camera impact shake (works cleanly even during free OrbitControls!)
    if (this.shakeIntensity > 0.002 && this.shakeElapsed < this.shakeDuration) {
      this.shakeElapsed += dt;
      const progress = Math.min(1, this.shakeElapsed / Math.max(0.05, this.shakeDuration));
      const decay = Math.pow(1 - progress, 2);
      const amp = this.shakeIntensity * decay;
      const t = this.shakeElapsed * 55;
      this.lastShakeOffset.set(
        (Math.sin(t * 1.13) + Math.cos(t * 2.31)) * 0.5 * amp,
        (Math.cos(t * 1.47) - Math.sin(t * 1.91)) * 0.5 * amp,
        Math.sin(t * 0.89) * 0.25 * amp
      );
      camera.position.add(this.lastShakeOffset);
      target.add(this.lastShakeOffset);
      moved = true;
    } else {
      this.shakeIntensity = 0;
    }

    return moved;
  }
}
