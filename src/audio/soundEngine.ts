import { ACTOR_QUOTES, BGM_TRACKS, CAPSEMS, CORE_MECHANICAL_SOUNDS, getAllExpectedSoundSlots, getChargeFiles } from '../data/capsems';
import type { AudioEnergy, CapsemItem, SoundManifestFile } from '../types/driver';

const USE_COMPRESSED_MP3 = import.meta.env.VITE_BILIBILI_TOY === 'true';
const FETCH_TIMEOUT_MS = 12000;
/**
 * Tier-2 decoded PCM LRU cap: keeps memory well under iOS Safari's WebAudio ceiling
 * even if the user tries all 29 Capsems (200+ clips). Tier-1 compressed ArrayBuffers
 * stay cached so re-decoding an evicted clip takes <10ms with zero network I/O.
 */
const MAX_DECODED_PCM_BUFFERS = 48;
const PINNED_PCM_FILES = new Set<string>([
  ...Object.values(CORE_MECHANICAL_SOUNDS),
  ...getChargeFiles('impact'),
  'insert_standby_loop.mp3',
  'finisher_standby_loop.mp3',
  'over_finisher_standby_loop.mp3',
]);

// Original Gold takes contain the end of the preceding standby/charge.
// Match the uncut duration so a replacement recording is not trimmed twice.
const GOLD_CUES: Record<string, { duration: number; start: number }> = {
  'zeztz_gold_henshin.mp3': { duration: 27.82, start: 4.495 },
  'zeztz_gold_banish.mp3': { duration: 12, start: 2.284 },
  'zeztz_gold_over_banish.mp3': { duration: 14.5, start: 2.716 },
};

function cueRecording(ctx: AudioContext, file: string, source: AudioBuffer): AudioBuffer {
  const cue = GOLD_CUES[file];
  if (!cue || Math.abs(source.duration - cue.duration) > 0.06) return source;
  const offset = Math.round(cue.start * source.sampleRate);
  const result = ctx.createBuffer(source.numberOfChannels, source.length - offset, source.sampleRate);
  for (let ch = 0; ch < source.numberOfChannels; ch++) {
    result.getChannelData(ch).set(source.getChannelData(ch).subarray(offset));
  }
  return result;
}

export interface SequenceClip {
  file: string;
  overlap?: number;
  gain?: number;
}

export interface AudioPreloadProgress {
  loaded: number;
  total: number;
  percent: number;
  installedCount: number;
  expectedCount: number;
  statusText: string;
}

/**
 * Dual-Tier Web Audio Engine for DX Zeztz Driver.
 *
 * Plays local recordings only:
 * - Zero window.speechSynthesis (TTS)
 * - Zero fake oscillator/synth chimes
 * - Tier 1: rawBufferCache (compressed ArrayBuffer fetched without user gesture)
 * - Tier 2: bufferCache (decoded PCM AudioBuffer on unlock / on-demand <10ms)
 * - Zero-404 manifest indexing via public/sounds/manifest.json
 */
class ZeztzSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private sfxLimiter: DynamicsCompressorNode | null = null;
  private bgmGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;

  // Tier 1: compressed bytes (RAM-safe on iOS/Android)
  private rawBufferCache = new Map<string, ArrayBuffer>();
  private rawLoadingCache = new Map<string, Promise<ArrayBuffer | null>>();

  // Tier 2: decoded PCM AudioBuffers + active RMS loudness cache (matches mech_capsem_spin!)
  private bufferCache = new Map<string, AudioBuffer>();
  private bufferRmsCache = new Map<string, number>();
  private bufferPeakCache = new Map<string, number>();
  private referenceSfxRms = 0.17;
  private loadingCache = new Map<string, Promise<AudioBuffer | null>>();

  // Available files discovered via public/sounds/manifest.json (prevents 404 console spam)
  private availableFiles = new Set<string>();
  private hashedFiles = new Map<string, string>();
  private manifestLoaded = false;

  // Active playback tracking & monotonic cancellation tokens
  private sequenceToken = 0;
  private quoteToken = 0;
  private bgmToken = 0;
  private activeSfxNodes = new Set<AudioBufferSourceNode>();
  private standbyNode: AudioBufferSourceNode | null = null;
  private standbyPending = false;
  private bgmNode: AudioBufferSourceNode | null = null;
  private activeBgmId: string | null = null;
  private startupBgmId: string | null = null;
  private duckRestoreTimer: number | null = null;
  private bgmDuckFactor = 1.0;
  private gains = new WeakMap<AudioBufferSourceNode, GainNode>();
  private chargeQueue = Promise.resolve();
  private chargeSource: AudioBufferSourceNode | null = null;
  private nextPressTime = 0;
  private standbyToken = 0;
  private activeSequenceDonePromise: Promise<void> = Promise.resolve();
  private activeSequenceResolve: (() => void) | null = null;

  private muted = false;
  private masterVolume = 0.92;
  private bgmVolume = 0.46;

  private getBaseSoundUrl(filename: string): string {
    const mp3 = filename.replace(/\.wav$/i, '.mp3');
    const resolved = USE_COMPRESSED_MP3 && this.availableFiles.has(mp3) ? mp3 : filename;
    const physical = this.hashedFiles.get(resolved) ?? resolved;
    return `${import.meta.env.BASE_URL}sounds/${physical}`;
  }

  private resolveInstalledFilename(requested: string): string | null {
    if (this.availableFiles.has(requested)) return requested;
    const altWav = requested.replace(/\.mp3$/i, '.wav');
    if (this.availableFiles.has(altWav)) return altWav;
    const altMp3 = requested.replace(/\.wav$/i, '.mp3');
    if (this.availableFiles.has(altMp3)) return altMp3;
    return null;
  }

  public isSlotInstalled(requested: string): boolean {
    return this.resolveInstalledFilename(requested) !== null;
  }

  public getCoverageStats(): { installed: number; expected: number; installedFiles: string[] } {
    const expected = getAllExpectedSoundSlots();
    let installed = 0;
    for (const slot of expected) {
      if (this.isSlotInstalled(slot.file)) installed++;
    }
    return {
      installed,
      expected: expected.length,
      installedFiles: [...this.availableFiles],
    };
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.sfxLimiter = this.ctx.createDynamicsCompressor();
    this.bgmGain = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser();

    // Secondary protection when voices overlap; individual clips are peak-limited before mixing.
    this.sfxLimiter.threshold.value = -2.0;
    this.sfxLimiter.knee.value = 5.0;
    this.sfxLimiter.ratio.value = 14.0;
    this.sfxLimiter.attack.value = 0.002;
    this.sfxLimiter.release.value = 0.08;

    this.analyser.fftSize = 128;
    this.analyser.smoothingTimeConstant = 0.72;
    this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

    this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
    this.sfxGain.gain.value = 1.0;
    this.bgmGain.gain.value = this.bgmVolume;

    this.sfxGain.connect(this.sfxLimiter);
    this.sfxLimiter.connect(this.masterGain);
    this.bgmGain.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    return this.ctx;
  }

  private async fetchWithRetry(url: string): Promise<ArrayBuffer | null> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(url, { signal: controller.signal });
        window.clearTimeout(timeoutId);
        if (!res.ok) return null;
        return await res.arrayBuffer();
      } catch {
        window.clearTimeout(timeoutId);
      }
    }
    return null;
  }

  public async fetchRawAudio(requested: string): Promise<ArrayBuffer | null> {
    const installed = this.resolveInstalledFilename(requested);
    if (!installed) return null;

    const cached = this.rawBufferCache.get(installed);
    if (cached) return cached;

    const pending = this.rawLoadingCache.get(installed);
    if (pending) return pending;

    const promise = (async () => {
      const data = await this.fetchWithRetry(this.getBaseSoundUrl(installed));
      if (data) {
        this.rawBufferCache.set(installed, data);
      }
      this.rawLoadingCache.delete(installed);
      return data;
    })();

    this.rawLoadingCache.set(installed, promise);
    return promise;
  }

  /**
   * Computes active RMS loudness (ignoring silent padding below -42 dBFS) so every SFX
   * can be level-matched without amplifying silent sections.
   */
  private computeActiveRms(buffer: AudioBuffer): number {
    const chCount = buffer.numberOfChannels;
    let sumSq = 0;
    let activeCount = 0;
    const step = Math.max(1, Math.floor(buffer.length / 24000));
    for (let c = 0; c < chCount; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i += step) {
        const s = data[i];
        if (Math.abs(s) > 0.008) {
          sumSq += s * s;
          activeCount++;
        }
      }
    }
    if (activeCount === 0) return this.referenceSfxRms;
    return Math.sqrt(sumSq / activeCount);
  }

  private getNormalizedSfxGain(requested: string, baseGain = 1.0): number {
    const installed = this.resolveInstalledFilename(requested);
    if (!installed) return baseGain;
    const rms = this.bufferRmsCache.get(installed);
    if (!rms || rms <= 0.0005) return baseGain;
    // Leave headroom for codec overshoot and avoid driving hot recordings into the compressor.
    const ratio = this.referenceSfxRms / rms;
    const autoGain = Math.min(6.0, Math.max(0.48, ratio));
    const peak = this.bufferPeakCache.get(installed) ?? 1;
    return baseGain * Math.min(autoGain, 0.89 / Math.max(peak, 0.001));
  }

  private evictLruDecodedBuffers(): void {
    if (this.bufferCache.size <= MAX_DECODED_PCM_BUFFERS) return;
    const activeBgmFile = this.activeBgmId
      ? BGM_TRACKS.find((t) => t.id === this.activeBgmId)?.audioFile ?? null
      : null;

    for (const key of this.bufferCache.keys()) {
      if (this.bufferCache.size <= MAX_DECODED_PCM_BUFFERS) break;
      if (PINNED_PCM_FILES.has(key) || key === activeBgmFile) continue;
      this.bufferCache.delete(key);
    }
  }

  private async getDecodedBuffer(requested: string): Promise<AudioBuffer | null> {
    const installed = this.resolveInstalledFilename(requested);
    if (!installed) return null;

    const cached = this.bufferCache.get(installed);
    if (cached) {
      // Refresh LRU recency
      this.bufferCache.delete(installed);
      this.bufferCache.set(installed, cached);
      return cached;
    }

    const pending = this.loadingCache.get(installed);
    if (pending) return pending;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const promise = (async () => {
      const raw = await this.fetchRawAudio(installed);
      if (!raw) {
        this.loadingCache.delete(installed);
        return null;
      }
      try {
        // Clone ArrayBuffer so decodeAudioData never detaches Tier 1 cache
        const decoded = cueRecording(ctx, installed, await ctx.decodeAudioData(raw.slice(0)));
        this.bufferCache.set(installed, decoded);
        this.evictLruDecodedBuffers();
        const activeRms = this.computeActiveRms(decoded);
        this.bufferRmsCache.set(installed, activeRms);
        let peak = 0;
        for (let ch = 0; ch < decoded.numberOfChannels; ch++) {
          const data = decoded.getChannelData(ch);
          for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
        }
        this.bufferPeakCache.set(installed, peak);
        return decoded;
      } catch {
        return null;
      } finally {
        this.loadingCache.delete(installed);
      }
    })();

    this.loadingCache.set(installed, promise);
    return promise;
  }

  /**
   * Tier 1 Gesture-Free Core Preload (runs immediately on BootLoader mount).
   */
  public async preloadCoreAssets(onProgress?: (progress: AudioPreloadProgress) => void): Promise<void> {
    if (!this.manifestLoaded) {
      try {
        const manifestFile =
          (window as unknown as { __SOUND_MANIFEST_FILE__?: string }).__SOUND_MANIFEST_FILE__ || 'manifest.json';
        const res = await fetch(`${import.meta.env.BASE_URL}sounds/${manifestFile}`, { cache: 'no-cache' });
        if (res.ok) {
          const data = (await res.json()) as SoundManifestFile;
          this.availableFiles = new Set(data.availableFiles ?? []);
          this.hashedFiles = new Map(Object.entries(data.hashedFiles ?? {}));
        }
      } catch {
        this.availableFiles = new Set();
        this.hashedFiles = new Map();
      }
      this.manifestLoaded = true;
    }

    const coverage = this.getCoverageStats();
    const expectedCount = coverage.expected;
    const installedCount = coverage.installed;
    const startupBgm = this.getStartupBgmTrack();
    const impact = CAPSEMS[0];

    const coreCandidates = [
      ...(startupBgm ? [startupBgm.audioFile] : []),
      ...Object.values(CORE_MECHANICAL_SOUNDS),
      ...getChargeFiles(impact.id),
      ...Object.values(impact.audio),
      ...ACTOR_QUOTES.map((q) => q.audioFile),
    ];

    const coreInstalled = coreCandidates.filter((f) => this.isSlotInstalled(f));
    const total = Math.max(coreInstalled.length, 1);
    let loaded = 0;

    if (coreInstalled.length === 0) {
      onProgress?.({
        loaded: 1,
        total: 1,
        percent: 100,
        installedCount: 0,
        expectedCount,
        statusText: '3D 驱动内核就绪 · 原声槽位待接入',
      });
      return;
    }

    onProgress?.({
      loaded: 0,
      total,
      percent: 0,
      installedCount,
      expectedCount,
      statusText: `正在预载核心 DX 原声音轨 (0/${coreInstalled.length})...`,
    });

    const concurrency = 4;
    let cursor = 0;
    const worker = async () => {
      while (cursor < coreInstalled.length) {
        const file = coreInstalled[cursor++];
        await this.fetchRawAudio(file);
        loaded++;
        onProgress?.({
          loaded,
          total,
          percent: Math.round((loaded / total) * 100),
          installedCount,
          expectedCount,
          statusText: `正在预载核心 DX 原声音轨 (${loaded}/${coreInstalled.length})...`,
        });
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, coreInstalled.length) }, () => worker()));
  }

  /**
   * Unlocks Web Audio on BootLoader click, decodes core buffers immediately,
   * and starts low-concurrency background raw warmup for remaining installed files.
   */
  public async unlockAndWarmup(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume();
    }

    // Decode core mechanical clips immediately (<10ms each from Tier 1 cache)
    const coreMech = [...Object.values(CORE_MECHANICAL_SOUNDS), ...getChargeFiles('impact')].filter((f) => this.isSlotInstalled(f));
    await Promise.all(coreMech.map((f) => this.getDecodedBuffer(f)));

    // Pre-decode the randomly chosen startup BGM right away so playback starts instantaneously
    const startupBgm = this.getStartupBgmTrack();
    if (startupBgm && this.isSlotInstalled(startupBgm.audioFile)) {
      void this.getDecodedBuffer(startupBgm.audioFile);
    }

    // Play authentic boot-up chime if installed
    void this.playOneShot(CORE_MECHANICAL_SOUNDS.powerOn);

    // Background low-concurrency Tier-1 warmup for remaining installed files (no upfront decode!)
    // The local library also contains archived cuts. Only warm active mappings.
    const remaining = getAllExpectedSoundSlots()
      .map(({ file }) => this.resolveInstalledFilename(file))
      .filter((f): f is string => !!f && !this.rawBufferCache.has(f));
    if (remaining.length > 0) {
      let idx = 0;
      const bgWorker = async () => {
        while (idx < remaining.length) {
          const file = remaining[idx++];
          await this.fetchRawAudio(file);
        }
      };
      void Promise.all(Array.from({ length: Math.min(3, remaining.length) }, () => bgWorker()));
    }
  }

  /** Predictive prefetch when user hovers/selects a Capsem in the drawer. */
  public prefetchCapsem(capsem: CapsemItem, selected = false): void {
    const files = Object.values(capsem.audio);
    if (capsem.audio.abilityFallbackSfx) files.push(`${capsem.id}_effect.mp3`);
    const dualmare = capsem.modelType === 'dualmare';
    const presses = dualmare || capsem.audio.superFinisherSfx ? getChargeFiles(capsem.id) : [];
    files.push(...presses);
    for (const file of files) {
      if (this.isSlotInstalled(file)) void this.fetchRawAudio(file);
    }
    // Only an actual insertion (not a hover) warms the next transition in PCM.
    if (selected && this.ctx) {
      const { leverCallSfx, henshinStandbyLoop, henshinJingle } = capsem.audio;
      const next = [leverCallSfx, henshinStandbyLoop, henshinJingle];
      if (dualmare) next.push(...presses, capsem.audio.finisherStandbyLoop);
      for (const file of next) {
        if (file) void this.getDecodedBuffer(file);
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getActiveBgmId(): string | null {
    return this.activeBgmId;
  }

  /**
   * State-driven smart BGM ducking:
   * - Standby loop active or pending -> duck deeply (0.06x) so melodic standby loops NEVER clash with BGM!
   * - Foreground SFX / voice / henshin / finisher active -> duck strongly (0.12x) for crystal-clear audio!
   * - All SFX & standby finished -> smoothly swell BGM back to full bgmVolume over 0.55s!
   */
  private getTargetBgmDuckFactor(): number {
    if (this.standbyNode !== null || this.standbyPending) return 0.06;
    if (this.activeSfxNodes.size > 0) return 0.12;
    return 1.0;
  }

  private applyBgmGain(factor: number, rampSec: number): void {
    this.bgmDuckFactor = factor;
    if (!this.bgmGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    const target = this.bgmVolume * factor;
    if (this.bgmGain.gain.cancelAndHoldAtTime) {
      this.bgmGain.gain.cancelAndHoldAtTime(now);
    } else {
      const current = this.bgmGain.gain.value;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(current, now);
    }
    this.bgmGain.gain.linearRampToValueAtTime(target, now + rampSec);
  }

  private syncBgmDuckState(immediateDuck = false): void {
    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }

    const desired = this.getTargetBgmDuckFactor();
    if (desired < 1.0) {
      // Duck immediately whenever SFX or a standby loop starts/continues
      if (immediateDuck || desired < this.bgmDuckFactor) {
        this.applyBgmGain(desired, 0.12);
      }
      return;
    }

    // Small grace delay (180ms) before swelling BGM back up so chained clips never pump up and down
    this.duckRestoreTimer = window.setTimeout(() => {
      this.duckRestoreTimer = null;
      const recheck = this.getTargetBgmDuckFactor();
      if (recheck < 1.0) {
        this.applyBgmGain(recheck, 0.12);
      } else {
        this.applyBgmGain(1.0, 0.55);
      }
    }, 180);
  }

  private duckBgm(_durationSec?: number): void {
    if (!this.bgmGain || !this.ctx) return;
    const target = Math.min(this.getTargetBgmDuckFactor(), 0.12);
    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
      this.duckRestoreTimer = null;
    }
    this.applyBgmGain(target, 0.12);
  }

  private fadeOut(src: AudioBufferSourceNode, at: number): void {
    const gain = this.gains.get(src)?.gain;
    if (!gain || !this.ctx) return;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(at);
    else {
      const level = gain.value;
      gain.cancelScheduledValues(at);
      gain.setValueAtTime(level, at);
    }
    gain.linearRampToValueAtTime(0, at + 0.012);
    src.stop(at + 0.014);
  }

  public stopStandby(): void {
    this.standbyToken++;
    this.standbyPending = false;
    if (this.standbyNode && this.ctx) this.fadeOut(this.standbyNode, this.ctx.currentTime);
    this.standbyNode = null;
    this.syncBgmDuckState();
  }

  private resolveActiveSequence(): void {
    this.activeSequenceResolve?.();
    this.activeSequenceResolve = null;
  }

  private beginWait(): () => void {
    this.resolveActiveSequence();
    this.activeSequenceDonePromise = new Promise<void>(resolve => { this.activeSequenceResolve = resolve; });
    const resolve = this.activeSequenceResolve;
    return () => {
      if (this.activeSequenceResolve === resolve) this.resolveActiveSequence();
    };
  }

  public waitForActiveSequenceEnd(): Promise<void> {
    return this.activeSequenceDonePromise;
  }

  public async getClipDurationMs(file: string): Promise<number> {
    const buffer = await this.getDecodedBuffer(file);
    return buffer ? Math.round(buffer.duration * 1000) : 0;
  }

  public stopAllSequences(): void {
    this.sequenceToken++;
    this.quoteToken++;
    this.chargeQueue = Promise.resolve();
    this.chargeSource = null;
    this.nextPressTime = 0;
    if (this.ctx) {
      for (const node of this.activeSfxNodes) this.fadeOut(node, this.ctx.currentTime);
    }
    this.activeSfxNodes.clear();
    this.resolveActiveSequence();
    this.syncBgmDuckState();
  }

  private schedule(clip: SequenceClip, buffer: AudioBuffer, at: number,
    fadeIn = 0.004, fadeOut = 0.009, loop = false, done?: () => void): AudioBufferSourceNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    const level = this.getNormalizedSfxGain(clip.file, clip.gain ?? 1);
    const end = at + buffer.duration;
    src.buffer = buffer;
    src.loop = loop;
    src.connect(g);
    g.connect(this.sfxGain!);
    this.gains.set(src, g);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + Math.min(fadeIn, buffer.duration / 3));
    if (!loop) {
      g.gain.setValueAtTime(level, end - Math.min(fadeOut, buffer.duration / 3));
      g.gain.linearRampToValueAtTime(0, end);
      this.activeSfxNodes.add(src);
    }
    src.onended = () => {
      this.activeSfxNodes.delete(src);
      if (this.chargeSource === src) this.chargeSource = null;
      if (this.standbyNode === src) this.standbyNode = null;
      this.gains.delete(src);
      src.disconnect();
      g.disconnect();
      done?.();
      this.syncBgmDuckState();
    };
    src.start(at);
    return src;
  }

  public async playOneShot(file: string, gainVal = 1, duck = true): Promise<number> {
    const token = this.sequenceToken;
    const buffer = await this.getDecodedBuffer(file);
    if (!buffer || !this.ctx || !this.sfxGain || token !== this.sequenceToken) return 0;
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (token !== this.sequenceToken) return 0;
    this.schedule({ file, gain: gainVal }, buffer, this.ctx.currentTime);
    if (duck) this.syncBgmDuckState(true);
    return buffer.duration;
  }

  // Start decoding the loop alongside its intro. Slow downloads must never hold
  // up a click, and a late decode must not revive a replaced standby.
  private prepareLoop(file?: string): (at: number) => void {
    if (!file) return () => {};
    const token = this.sequenceToken;
    const standby = this.standbyToken;
    this.standbyPending = true;
    this.syncBgmDuckState(true);
    const pending = this.getDecodedBuffer(file);
    return at => {
      void pending.then(buffer => {
        if (!this.ctx || !buffer || token !== this.sequenceToken || standby !== this.standbyToken) {
          if (standby === this.standbyToken) {
            this.standbyPending = false;
            this.syncBgmDuckState();
          }
          return;
        }
        this.standbyPending = false;
        this.standbyNode = this.schedule({ file, gain: 0.81 }, buffer,
          Math.max(this.ctx.currentTime, at), 0.018, 0, true);
        this.syncBgmDuckState(true);
      });
    };
  }

  // Serialize scheduling, not playback: a fast tap interrupts only the previous
  // strike. Keep the same running loop on taps two and three, even on cold cache.
  public playCharge(step: number, file: string, loop?: string): void {
    if (step === 1) this.stopAllSequences();
    const token = this.sequenceToken;
    const done = this.beginWait();
    const changeLoop = step === 1 || step === 4;
    if (changeLoop) this.stopStandby();
    const scheduleLoop = this.prepareLoop(changeLoop ? loop : undefined);
    const pending = this.getDecodedBuffer(file);
    this.chargeQueue = this.chargeQueue.then(async () => {
      const buffer = await pending;
      if (token !== this.sequenceToken || !this.ctx) return done();
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      if (token !== this.sequenceToken) return done();
      const at = Math.max(this.ctx.currentTime + 0.008, this.nextPressTime);
      if (this.chargeSource) this.fadeOut(this.chargeSource, at);
      if (buffer) {
        this.nextPressTime = at + 0.085;
        this.chargeSource = this.schedule({ file }, buffer, at, 0.004, 0.012, false, done);
        this.duckBgm(buffer.duration);
      } else done();
      scheduleLoop(at + Math.max(0, (buffer?.duration ?? 0) - 0.012));
    }).catch(done);
  }

  public async playSequence(
    clips: SequenceClip[],
    options?: {
      duckBgm?: boolean;
      loopAfter?: string;
      onStarted?: (totalDurationSec: number) => void;
      onEnded?: () => void;
    }
  ): Promise<void> {
    this.stopAllSequences();
    this.stopStandby();
    const token = this.sequenceToken;
    const done = this.beginWait();
    const finish = () => {
      if (token !== this.sequenceToken) return;
      done();
      options?.onEnded?.();
    };
    const scheduleLoop = this.prepareLoop(options?.loopAfter);
    const decoded = await Promise.all(clips.map(async clip => ({ clip, buffer: await this.getDecodedBuffer(clip.file) })));
    if (token !== this.sequenceToken) return;
    const valid = decoded.filter((x): x is { clip: SequenceClip; buffer: AudioBuffer } => x.buffer !== null);
    if (!this.ctx || !this.sfxGain) return finish();
    if (this.ctx.state === 'suspended') {
      try { await this.ctx.resume(); } catch { return finish(); }
    }
    if (token !== this.sequenceToken) return;
    let at = this.ctx.currentTime + 0.009;
    if (!valid.length) {
      scheduleLoop(at);
      finish();
      return;
    }
    let fadeIn = 0.004;
    for (let i = 0; i < valid.length; i++) {
      const { clip, buffer } = valid[i];
      const next = valid[i + 1];
      const overlap = next ? Math.max(0, Math.min(next.clip.overlap ?? 0.018,
        buffer.duration / 4, next.buffer.duration / 4)) : 0;
      this.schedule(clip, buffer, at, fadeIn, overlap || 0.009, false, next ? undefined : finish);
      at += buffer.duration - overlap;
      fadeIn = overlap || 0.004;
    }
    scheduleLoop(at - 0.009);
    const duration = at - this.ctx.currentTime;
    if (options?.duckBgm !== false) this.syncBgmDuckState(true);
    options?.onStarted?.(duration);
  }

  public async playQuote(file: string): Promise<void> {
    const token = ++this.quoteToken;
    const buffer = await this.getDecodedBuffer(file);
    if (!buffer || !this.ctx || !this.sfxGain || token !== this.quoteToken) return;
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (token !== this.quoteToken) return;
    this.schedule({ file }, buffer, this.ctx.currentTime);
    this.duckBgm(buffer.duration);
  }

  /**
   * Picks one random installed BGM track for this session (instead of always loading a fixed default track).
   */
  public getStartupBgmTrack(): (typeof BGM_TRACKS)[number] | null {
    if (this.startupBgmId) {
      const cached = BGM_TRACKS.find((t) => t.id === this.startupBgmId);
      if (cached && this.isSlotInstalled(cached.audioFile)) return cached;
    }
    const installed = BGM_TRACKS.filter((t) => this.isSlotInstalled(t.audioFile));
    const pool = installed.length > 0 ? installed : BGM_TRACKS;
    if (pool.length === 0) return null;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    this.startupBgmId = picked.id;
    return picked;
  }

  public async toggleBgm(trackId: string): Promise<string | null> {
    if (this.activeBgmId === trackId) {
      this.stopBgm();
      return null;
    }

    this.stopBgm();
    const token = ++this.bgmToken;
    const track = BGM_TRACKS.find((t) => t.id === trackId);
    if (!track) return null;

    const buffer = await this.getDecodedBuffer(track.audioFile);
    if (!buffer || !this.ctx || !this.bgmGain || token !== this.bgmToken) {
      return null;
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.bgmGain);
    this.bgmNode = src;
    this.activeBgmId = trackId;
    // Match current duck state immediately (never burst loud if standby/SFX is already running!)
    const factor = this.getTargetBgmDuckFactor();
    this.bgmDuckFactor = factor;
    this.bgmGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.bgmGain.gain.setValueAtTime(this.bgmVolume * factor, this.ctx.currentTime);
    src.start();
    return trackId;
  }

  public stopBgm(): void {
    this.bgmToken++;
    if (this.bgmNode) {
      try {
        this.bgmNode.stop();
      } catch {
        // ignore
      }
      this.bgmNode.disconnect();
      this.bgmNode = null;
    }
    this.activeBgmId = null;
  }

  /**
   * 3-band normalized audio energy for reactive 3D floor halos, rim lights & bloom.
   */
  public getAudioEnergy(): AudioEnergy {
    if (!this.analyser || !this.freqData || !this.ctx || this.ctx.state !== 'running') {
      return { bass: 0, mid: 0, high: 0, overall: 0 };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const len = this.freqData.length;
    let bass = 0;
    let mid = 0;
    let high = 0;

    const bassEnd = Math.max(1, Math.floor(len * 0.2));
    const midEnd = Math.max(bassEnd + 1, Math.floor(len * 0.58));

    for (let i = 0; i < bassEnd; i++) bass += this.freqData[i];
    for (let i = bassEnd; i < midEnd; i++) mid += this.freqData[i];
    for (let i = midEnd; i < len; i++) high += this.freqData[i];

    const nBass = bass / (bassEnd * 255);
    const nMid = mid / ((midEnd - bassEnd) * 255);
    const nHigh = high / ((len - midEnd) * 255);
    return {
      bass: nBass,
      mid: nMid,
      high: nHigh,
      overall: nBass * 0.45 + nMid * 0.35 + nHigh * 0.2,
    };
  }
}

export const soundEngine = new ZeztzSoundEngine();
