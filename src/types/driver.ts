export type CapsemCategory =
  | 'physicam'
  | 'technolom'
  | 'esprim'
  | 'paradigm'
  | 'upgrade'
  | 'rival'
  | 'legend';

export type DriverPhase =
  | 'idle'
  | 'inserted'
  | 'henshin_ready'
  | 'transformed'
  | 'finisher_ready'
  | 'super_finisher_ready';

export type BeltOrientation = 'diagonal' | 'level';

export type QualityTier = 'eco' | 'standard' | 'ultra';

export type CameraPreset = 'front' | 'angle45' | 'closeup' | 'side';

export type PixelAnimKind =
  | 'impact'
  | 'transform'
  | 'wing'
  | 'stream'
  | 'machinery'
  | 'projection'
  | 'recovery'
  | 'barrier'
  | 'wonder'
  | 'gravity'
  | 'plasma'
  | 'booster'
  | 'catastrom'
  | 'orderm'
  | 'exdream'
  | 'code'
  | 'dark'
  | 'gun'
  | 'wolf'
  | 'dragon'
  | 'heart_of_impact';

export type DriverPart = 'lever' | 'top' | 'capsem' | 'release';

export interface CapsemAudioMap {
  insertSfx: string;
  standbyLoop: string;
  /** NOX calls the name on insertion; Midnight has a second half to attach. */
  insertFollowupSfx?: string;
  leverCallSfx?: string;
  henshinStandbyLoop: string;
  henshinJingle: string;
  abilitySfx: string;
  abilityFallbackSfx?: string;
  finisherStandbyLoop: string;
  superFinisherStandbyLoop?: string;
  finisherSfx: string;
  finisherFallbackSfx?: string;
  superFinisherFallbackIntro?: string;
  superFinisherFallbackSfx?: string;
  superFinisherSfx?: string;
}

export interface CapsemItem {
  id: string;
  code: string;
  nameJa: string;
  nameZh: string;
  nameEn: string;
  formNameJa: string;
  formNameZh: string;
  formNameEn: string;
  category: CapsemCategory;
  categoryLabelZh: string;
  descriptionZh: string;
  /** Primary cap plastic tint (hex) */
  shellColor: string;
  /** Emissive LED core color (hex) */
  ledColor: string;
  /** Secondary highlight / aura color (hex) */
  accentColor: string;
  /** Strap light-pipe glow tint (hex) */
  strapGlowColor: string;
  /** Zoetrope 4-frame pixel art style */
  pixelAnim: PixelAnimKind;
  /** Physical 3D/2D form factor: spherical Capsem, winged DX Dualmare, Ex-Dream belt, DX NOX, Knight Invoker Buckle, Lord Invoker, or Breakam Dawn */
  modelType?: 'sphere' | 'dualmare' | 'exdream' | 'nox' | 'knight_invoker' | 'lord_invoker' | 'breakam_dawn';
  /** Official Ex-Dream mirror-ball rainbow LED illumination */
  rainbowLed?: boolean;
  callouts: {
    lever: string;
    henshin: string;
    ability: string;
    finisher: string;
    superFinisher?: string;
  };
  audio: CapsemAudioMap;
}

export interface ActorQuote {
  id: string;
  speaker: string;
  textJa: string;
  textZh: string;
  audioFile: string;
  durationMs: number;
}

export interface BgmTrack {
  id: string;
  titleJa: string;
  titleZh: string;
  subtitle: string;
  audioFile: string;
  isDefault?: boolean;
}

export interface ComboStep {
  delayMs: number;
  action: 'quote' | 'bgm' | 'insert' | 'lever' | 'top' | 'spin' | 'release' | 'camera';
  targetId?: string;
  pressCount?: number;
  cameraPreset?: CameraPreset;
  caption?: string;
}

export interface ComboScript {
  id: string;
  titleZh: string;
  subtitleZh: string;
  accentColor: string;
  capsemId: string;
  steps: ComboStep[];
}

export interface AudioEnergy {
  bass: number;
  mid: number;
  high: number;
  overall: number;
}

export interface SoundManifestFile {
  version: number;
  updatedAt: string;
  availableFiles: string[];
  hashedFiles?: Record<string, string>;
}

export interface SoundSlotDescriptor {
  file: string;
  category: 'mechanical' | 'capsem' | 'quote' | 'bgm';
  label: string;
  required: boolean;
}

export interface SubtitleState {
  textJa: string;
  textZh?: string;
  accentColor: string;
  expiresAt: number;
}
