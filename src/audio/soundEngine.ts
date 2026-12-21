import { ACTOR_QUOTES, BGM_TRACKS, CAPSEMS, CORE_MECHANICAL_SOUNDS, getAllExpectedSoundSlots } from '../data/capsems';
import type { AudioEnergy, CapsemItem, SoundManifestFile } from '../types/driver';

const USE_COMPRESSED_MP3 = import.meta.env.VITE_BILIBILI_TOY === 'true';
const FETCH_TIMEOUT_MS = 12000;
/**
 * Tier-2 decoded PCM LRU cap: keeps memory well under iOS Safari's WebAudio ceiling
 * even if the user tries all 28 Capsems (200+ clips). Tier-1 compressed ArrayBuffers
 * stay cached so re-decoding an evicted clip takes <10ms with zero network I/O.
 */
const MAX_DECODED_PCM_BUFFERS = 48;
const PINNED_PCM_FILES = new Set<string>([
  ...Object.values(CORE_MECHANICAL_SOUNDS),
  'insert_standby_loop.mp3',
  'finisher_standby_loop.mp3',
  'over_finisher_standby_loop.mp3',
]);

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
 * Strictly adheres to the 100% authentic TV/DX audio policy:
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
  private referenceSfxRms = 0.26;
  private loadingCache = new Map<string, Promise<AudioBuffer | null>>();

  // Available files discovered via public/sounds/manifest.json (prevents 404 console spam)
  private availableFiles = new Set<string>();
  private manifestLoaded = false;

  // Active playback tracking & monotonic cancellation tokens
  private sequenceToken = 0;
  private quoteToken = 0;
  private bgmToken = 0;
  private activeSfxNodes = new Set<AudioBufferSourceNode>();
  private standbyNode: AudioBufferSourceNode | null = null;
  private bgmNode: AudioBufferSourceNode | null = null;
  private activeBgmId: string | null = null;
  private duckRestoreTimer: number | null = null;
  private sequenceTimers: number[] = [];
  private activeSequenceDonePromise: Promise<void> = Promise.resolve();
  private activeSequenceResolve: (() => void) | null = null;

  private muted = false;
  private masterVolume = 0.92;
  private bgmVolume = 0.56;

  private getBaseSoundUrl(filename: string): string {
    const resolved = USE_COMPRESSED_MP3 ? filename.replace(/\.wav$/i, '.mp3') : filename;
    return `${import.meta.env.BASE_URL}sounds/${resolved}`;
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

    // Brickwall transparent limiter so RMS-matched SFX match capsem_spin loudness with zero clipping!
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
   * automatically matches the perceived loudness of mech_capsem_spin.mp3.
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
    // Match the active RMS of mech_capsem_spin.mp3 (clamped safely; brickwall limiter prevents clipping)
    const ratio = this.referenceSfxRms / rms;
    const autoGain = Math.min(6.0, Math.max(0.48, ratio));
    return baseGain * autoGain;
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
        const decoded = await ctx.decodeAudioData(raw.slice(0));
        this.bufferCache.set(installed, decoded);
        this.evictLruDecodedBuffers();
        const activeRms = this.computeActiveRms(decoded);
        this.bufferRmsCache.set(installed, activeRms);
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
        const res = await fetch(`${import.meta.env.BASE_URL}sounds/manifest.json`, { cache: 'no-cache' });
        if (res.ok) {
          const data = (await res.json()) as SoundManifestFile;
          this.availableFiles = new Set(data.availableFiles ?? []);
        }
      } catch {
        this.availableFiles = new Set();
      }
      this.manifestLoaded = true;
    }

    const coverage = this.getCoverageStats();
    const expectedCount = coverage.expected;
    const installedCount = coverage.installed;
    const defaultBgm = BGM_TRACKS.find((t) => t.isDefault);
    const impact = CAPSEMS[0];

    const coreCandidates = [
      ...Object.values(CORE_MECHANICAL_SOUNDS),
      impact.audio.insertSfx,
      impact.audio.standbyLoop,
      impact.audio.leverCallSfx,
      impact.audio.henshinStandbyLoop,
      impact.audio.henshinJingle,
      impact.audio.abilitySfx,
      impact.audio.finisherStandbyLoop,
      impact.audio.superFinisherStandbyLoop,
      impact.audio.finisherSfx,
      impact.audio.superFinisherSfx,
      ...ACTOR_QUOTES.map((q) => q.audioFile),
      ...(defaultBgm ? [defaultBgm.audioFile] : []),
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
    const coreMech = Object.values(CORE_MECHANICAL_SOUNDS).filter((f) => this.isSlotInstalled(f));
    await Promise.all(coreMech.map((f) => this.getDecodedBuffer(f)));

    // Play authentic boot-up chime if installed
    void this.playOneShot(CORE_MECHANICAL_SOUNDS.powerOn);

    // Background low-concurrency Tier-1 warmup for remaining installed files (no upfront decode!)
    const remaining = [...this.availableFiles].filter((f) => !this.rawBufferCache.has(f));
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
  public prefetchCapsem(capsem: CapsemItem): void {
    const files = Object.values(capsem.audio);
    for (const file of files) {
      if (this.isSlotInstalled(file)) {
        void this.fetchRawAudio(file);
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

  private duckBgm(durationSec: number): void {
    if (!this.bgmGain || !this.ctx || !this.bgmNode) return;
    const now = this.ctx.currentTime;
    const duckedVol = this.bgmVolume * 0.3;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
    this.bgmGain.gain.linearRampToValueAtTime(duckedVol, now + 0.15);

    if (this.duckRestoreTimer !== null) {
      window.clearTimeout(this.duckRestoreTimer);
    }
    this.duckRestoreTimer = window.setTimeout(() => {
      if (!this.bgmGain || !this.ctx) return;
      const t = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(t);
      this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, t);
      this.bgmGain.gain.linearRampToValueAtTime(this.bgmVolume, t + 0.35);
      this.duckRestoreTimer = null;
    }, Math.max(durationSec, 0.5) * 1000 + 220);
  }

  public stopStandby(): void {
    if (this.standbyNode) {
      try {
        this.standbyNode.stop();
      } catch {
        // already stopped
      }
      this.standbyNode.disconnect();
      this.standbyNode = null;
    }
  }

  private resolveActiveSequence(): void {
    if (this.activeSequenceResolve) {
      const fn = this.activeSequenceResolve;
      this.activeSequenceResolve = null;
      fn();
    }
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
    for (const id of this.sequenceTimers) {
      window.clearTimeout(id);
    }
    this.sequenceTimers = [];
    for (const node of this.activeSfxNodes) {
      try {
        node.stop();
      } catch {
        // ignore
      }
      node.disconnect();
    }
    this.activeSfxNodes.clear();
    this.resolveActiveSequence();
  }

  public async playOneShot(file: string, gainVal = 1.0, duck = false): Promise<number> {
    const buffer = await this.getDecodedBuffer(file);
    if (!buffer || !this.ctx || !this.sfxGain) return 0;

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = this.getNormalizedSfxGain(file, gainVal);
    src.connect(g);
    g.connect(this.sfxGain);

    this.activeSfxNodes.add(src);
    src.onended = () => {
      this.activeSfxNodes.delete(src);
      src.disconnect();
      g.disconnect();
    };
    if (duck) {
      this.duckBgm(buffer.duration);
    }
    src.start();
    return buffer.duration;
  }

  public async startStandbyLoop(file: string, gainVal = 0.88): Promise<void> {
    const myToken = this.sequenceToken;
    this.stopStandby();
    const buffer = await this.getDecodedBuffer(file);
    if (!buffer || !this.ctx || !this.sfxGain || myToken !== this.sequenceToken) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = this.getNormalizedSfxGain(file, gainVal);
    src.connect(g);
    g.connect(this.sfxGain);
    this.standbyNode = src;
    src.start();
  }

  /**
   * Seamless chained playback with MP3 padding overlap trimming and onEnded callback.
   */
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

    this.activeSequenceDonePromise = new Promise<void>((resolve) => {
      this.activeSequenceResolve = resolve;
    });

    const decodedList = await Promise.all(
      clips.map(async (clip) => ({
        clip,
        buffer: await this.getDecodedBuffer(clip.file),
      }))
    );

    if (token !== this.sequenceToken) return;

    const valid = decodedList.filter(
      (item): item is { clip: SequenceClip; buffer: AudioBuffer } => item.buffer !== null
    );

    if (valid.length === 0 || !this.ctx || !this.sfxGain) {
      if (options?.loopAfter) {
        void this.startStandbyLoop(options.loopAfter);
      }
      options?.onEnded?.();
      this.resolveActiveSequence();
      return;
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    let offset = this.ctx.currentTime + 0.015;
    let totalDuration = 0;

    for (let i = 0; i < valid.length; i++) {
      const { clip, buffer } = valid[i];
      const overlap = i > 0 ? Math.min(clip.overlap ?? 0.04, buffer.duration * 0.25) : 0;
      const startAt = Math.max(this.ctx.currentTime + 0.01, offset - overlap);

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const g = this.ctx.createGain();
      g.gain.value = this.getNormalizedSfxGain(clip.file, clip.gain ?? 1.0);
      src.connect(g);
      g.connect(this.sfxGain);

      this.activeSfxNodes.add(src);
      src.onended = () => {
        this.activeSfxNodes.delete(src);
        src.disconnect();
        g.disconnect();
      };

      src.start(startAt);
      offset = startAt + buffer.duration;
      totalDuration = Math.max(totalDuration, offset - this.ctx.currentTime);
    }

    if (options?.duckBgm) {
      this.duckBgm(totalDuration);
    }

    options?.onStarted?.(totalDuration);

    const endTimer = window.setTimeout(() => {
      if (token !== this.sequenceToken) return;
      if (options?.loopAfter) {
        void this.startStandbyLoop(options.loopAfter);
      }
      options?.onEnded?.();
      this.resolveActiveSequence();
    }, Math.max(totalDuration * 1000 - 30, 0));
    this.sequenceTimers.push(endTimer);
  }

  public async playQuote(file: string): Promise<void> {
    const token = ++this.quoteToken;
    const buffer = await this.getDecodedBuffer(file);
    if (!buffer || !this.ctx || !this.sfxGain || token !== this.quoteToken) return;

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = this.getNormalizedSfxGain(file, 1.0);
    src.connect(g);
    g.connect(this.sfxGain);
    this.activeSfxNodes.add(src);
    src.onended = () => {
      this.activeSfxNodes.delete(src);
      src.disconnect();
      g.disconnect();
    };
    this.duckBgm(buffer.duration);
    src.start();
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
