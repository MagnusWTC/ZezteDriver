import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { AudioHubModal } from './components/AudioHubModal';
import { BeltGestureHint, type BeltSlotAnchor } from './components/BeltGestureHint';
import { BootLoader } from './components/BootLoader';
import { CapsemDrawer } from './components/CapsemDrawer';
import { CapsemInspectorModal } from './components/CapsemInspectorModal';
import { ComboTheaterMenu } from './components/ComboTheaterMenu';
import { ControlPanel } from './components/ControlPanel';
import { FinisherScreenFXOverlay, type FinisherScreenFXHandle } from './components/FinisherScreenFXOverlay';
import { HudTopBar } from './components/HudTopBar';
import { ShortcutHelpModal } from './components/ShortcutHelpModal';
import { ACTOR_QUOTES, BGM_TRACKS, CAPSEMS, CORE_MECHANICAL_SOUNDS, getCapsemById } from './data/capsems';
import { getCapsemThumbnailUrl } from './three/capsemTextures';
import { DriverScene } from './three/DriverScene';
import type {
  ActorQuote,
  BeltOrientation,
  CameraPreset,
  CapsemItem,
  ComboScript,
  DriverPhase,
  QualityTier,
  SubtitleState,
} from './types/driver';
import { haptics } from './utils/haptics';
import { type ScreenOrientationPref, tryLockOrientation } from './utils/orientation';

const BASE_FOUR_CAPSEM_IDS = ['impact', 'stream', 'recovery', 'wonder'] as const;
const QUALITY_CYCLE: QualityTier[] = ['eco', 'standard', 'ultra'];
const QUALITY_STORAGE_KEY = 'zeztz_quality_v1';

function detectCompactLayout(): boolean {
  const isNativeCapacitor = Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  );
  const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
  return isNativeCapacitor || isCoarsePointer || window.innerWidth <= 1180;
}

const FAV_STORAGE_KEY = 'zeztz_favorites_v1';
const RECENT_STORAGE_KEY = 'zeztz_recent_v1';

export const App: React.FC = () => {
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<DriverScene | null>(null);
  const finisherFxRef = useRef<FinisherScreenFXHandle>(null);

  const [launched, setLaunched] = useState(false);
  const [isCompact, setIsCompact] = useState<boolean>(() => detectCompactLayout());
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => !detectCompactLayout());
  const [viewportSize, setViewportSize] = useState(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }));
  const [orientationPref, setOrientationPref] = useState<ScreenOrientationPref>('auto');
  const [qualityTier, setQualityTier] = useState<QualityTier>(() => {
    try {
      const saved = localStorage.getItem(QUALITY_STORAGE_KEY) as QualityTier | null;
      if (saved === 'eco' || saved === 'standard' || saved === 'ultra') return saved;
    } catch {
      // ignore
    }
    return detectCompactLayout() ? 'standard' : 'ultra';
  });

  const forcedLandscape = isCompact && orientationPref === 'landscape' && viewportSize.w < viewportSize.h;
  const isLandscapeMode = orientationPref === 'landscape' || viewportSize.w > viewportSize.h;

  const [phase, setPhase] = useState<DriverPhase>('idle');
  const [activeCapsem, setActiveCapsem] = useState<CapsemItem | null>(null);
  const [leverPressCount, setLeverPressCount] = useState(0);
  const [orientation, setOrientation] = useState<BeltOrientation>('diagonal');
  const [cinematicEnabled, setCinematicEnabled] = useState(true);
  const [muted, setMuted] = useState(false);
  const [activeBgmId, setActiveBgmId] = useState<string | null>(null);
  const [hoverPart, setHoverPart] = useState<'lever' | 'capsem' | 'release' | null>(null);
  const [subtitle, setSubtitle] = useState<SubtitleState | null>(null);

  // Modals & Showcase states
  const [inspectedCapsem, setInspectedCapsem] = useState<CapsemItem | null>(null);
  const [comboModalOpen, setComboModalOpen] = useState(false);
  const [audioHubOpen, setAudioHubOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [comboRunning, setComboRunning] = useState(false);

  // On-belt swipe/drop gesture hint state
  const [dragCapsem, setDragCapsem] = useState<{ capsem: CapsemItem; ready: boolean } | null>(null);
  const [isSpinDragging, setIsSpinDragging] = useState(false);
  const [slotAnchor, setSlotAnchor] = useState<BeltSlotAnchor | null>(null);

  // Flying 2D-to-3D handoff capsule animation
  const [flyingCapsule, setFlyingCapsule] = useState<{
    capsem: CapsemItem;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    flying: boolean;
  } | null>(null);

  // Favorites & Recent persistence
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(FAV_STORAGE_KEY) || '["impact"]');
    } catch {
      return ['impact'];
    }
  });
  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });

  // Refs synced to latest state for Three.js & combo callbacks
  const phaseRef = useRef(phase);
  const activeCapsemRef = useRef(activeCapsem);
  const leverPressRef = useRef(leverPressCount);
  const launchedRef = useRef(launched);
  const orientationRef = useRef(orientation);
  const cinematicRef = useRef(cinematicEnabled);
  const comboTimersRef = useRef<number[]>([]);
  const comboRunTokenRef = useRef(0);
  const subtitleTimerRef = useRef<number | null>(null);

  phaseRef.current = phase;
  activeCapsemRef.current = activeCapsem;
  leverPressRef.current = leverPressCount;
  launchedRef.current = launched;
  orientationRef.current = orientation;
  cinematicRef.current = cinematicEnabled;

  const showSubtitle = useCallback((textJa: string, textZh: string | undefined, accentColor: string, durationMs = 3400) => {
    if (subtitleTimerRef.current !== null) {
      window.clearTimeout(subtitleTimerRef.current);
    }
    setSubtitle({
      textJa,
      textZh,
      accentColor,
      expiresAt: Date.now() + durationMs,
    });
    subtitleTimerRef.current = window.setTimeout(() => {
      setSubtitle(null);
      subtitleTimerRef.current = null;
    }, durationMs);
  }, []);

  const pushRecent = useCallback((id: string) => {
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((item) => item !== id)].slice(0, 6);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((id: string) => {
    haptics.tap();
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const stopCombo = useCallback(() => {
    comboRunTokenRef.current++;
    for (const id of comboTimersRef.current) {
      window.clearTimeout(id);
    }
    comboTimersRef.current = [];
    setComboRunning(false);
  }, []);

  // =========================================================================
  // CORE DX ZEZTZ DRIVER STATE MACHINE ACTIONS
  // =========================================================================
  const performInsertCapsem = useCallback(
    (capsem: CapsemItem) => {
      haptics.capsemInsert();
      finisherFxRef.current?.cancelActive();
      pushRecent(capsem.id);

      const prevWasExdream = activeCapsemRef.current?.modelType === 'exdream';
      const isExdream = capsem.modelType === 'exdream';

      const applyLoadedState = () => {
        activeCapsemRef.current = capsem;
        phaseRef.current = 'inserted';
        leverPressRef.current = 0;
        setActiveCapsem(capsem);
        setPhase('inserted');
        setLeverPressCount(0);
        sceneRef.current?.setDriverState('inserted', capsem);
        sceneRef.current?.triggerCinematicEvent('insert');
      };

      // Use 4-stage zero-pop transition curtain when switching between standard driver <-> Ex-Dream belt!
      if (isExdream !== prevWasExdream && sceneRef.current) {
        sceneRef.current.transitionToCapsem(capsem, applyLoadedState);
      } else {
        applyLoadedState();
      }

      // Auto-collapse drawer on compact/mobile so the 3D driver stays 100% unobstructed
      if (isCompact) {
        setDrawerOpen(false);
      }

      showSubtitle(
        isExdream
          ? `${capsem.nameZh} 切换完成 · 超梦胶囊已装填！`
          : `${capsem.nameZh} 装填完成！`,
        isExdream
          ? '当前为未旋转闭合形态 · 旋转中央超梦胶囊即可展开两侧金色饰条并点亮洋红翼灯！'
          : `装填 ${capsem.nameZh} · 触发杆已弹出，7 颗正面 LED 点亮`,
        capsem.ledColor,
        3000
      );

      void soundEngine.playSequence(
        [{ file: capsem.audio.insertSfx }],
        {
          duckBgm: true,
          loopAfter: capsem.audio.standbyLoop,
        }
      );
    },
    [isCompact, pushRecent, showSubtitle]
  );

  const performPressLever = useCallback(() => {
    const capsem = activeCapsemRef.current;
    const curPhase = phaseRef.current;

    sceneRef.current?.driver.triggerLeverPressAnim();

    if (!capsem) {
      haptics.tap();
      void soundEngine.playOneShot(CORE_MECHANICAL_SOUNDS.noCapsem);
      showSubtitle(
        '未装填胶囊 · 触发杆空按',
        '当前未插入胶囊 · 请从下方选择或上滑一枚 Capsem 胶囊装填',
        '#18d4c4',
        2200
      );
      return;
    }

    const isExdreamBelt = capsem.modelType === 'exdream';

    if (curPhase === 'inserted') {
      haptics.leverPress();
      leverPressRef.current = 1;
      phaseRef.current = 'henshin_ready';
      setLeverPressCount(1);
      setPhase('henshin_ready');
      sceneRef.current?.setDriverState('henshin_ready', capsem);
      sceneRef.current?.triggerCinematicEvent('lever');

      showSubtitle(
        capsem.callouts.lever,
        isExdreamBelt
          ? '扳机触发 · 旋转中央超梦胶囊展开金色双翼并发动虹彩超发光变身！'
          : '待机音切换 · 旋转胶囊发动 9-LED 超发光变身！',
        capsem.ledColor,
        3600
      );

      void soundEngine.playSequence(
        [{ file: capsem.audio.leverCallSfx }],
        {
          duckBgm: true,
          loopAfter: capsem.audio.henshinStandbyLoop,
        }
      );
      return;
    }

    if (curPhase === 'henshin_ready') {
      // Pressing lever again while already armed replays tactile feedback cleanly
      haptics.leverPress();
      void soundEngine.playOneShot(CORE_MECHANICAL_SOUNDS.leverPress);
      return;
    }

    // Transformed -> Finisher (1-3 presses) -> Super Finisher (4+ presses)
    // Update refs synchronously so rapid 4x taps never drop or miscount before React re-renders.
    const nextCount = curPhase === 'transformed' ? 1 : leverPressRef.current + 1;
    leverPressRef.current = nextCount;
    setLeverPressCount(nextCount);

    if (nextCount >= 4) {
      haptics.leverCharge();
      phaseRef.current = 'super_finisher_ready';
      setPhase('super_finisher_ready');
      sceneRef.current?.setDriverState('super_finisher_ready', capsem);
      sceneRef.current?.triggerCinematicEvent('lever');
      showSubtitle(
        `触发杆 ${nextCount} 次输入！超必杀待机！`,
        `超必杀蓄能完成 · 立即旋转胶囊发动 ${capsem.callouts.superFinisher}`,
        '#ffe066',
        3800
      );
      void soundEngine.playSequence(
        [{ file: CORE_MECHANICAL_SOUNDS.overdriveCharge }],
        {
          duckBgm: true,
          loopAfter: capsem.audio.superFinisherStandbyLoop,
        }
      );
    } else {
      haptics.leverPress();
      phaseRef.current = 'finisher_ready';
      setPhase('finisher_ready');
      sceneRef.current?.setDriverState('finisher_ready', capsem);
      sceneRef.current?.triggerCinematicEvent('lever');
      showSubtitle(
        `触发杆 ${nextCount}/3 次输入 · 必杀技蓄能`,
        nextCount >= 3
          ? `必杀蓄能完成（再按第 4 次升级超必杀）· 旋转胶囊发动 ${capsem.callouts.finisher}`
          : `必杀蓄能中 (${nextCount}/3) · 可直接旋转发动或继续按压升级超必杀`,
        '#ffbe24',
        2600
      );
      void soundEngine.playSequence(
        [
          {
            file:
              nextCount === 3
                ? CORE_MECHANICAL_SOUNDS.finisherCharge
                : CORE_MECHANICAL_SOUNDS.leverPress,
          },
        ],
        {
          duckBgm: nextCount === 3,
          loopAfter: capsem.audio.finisherStandbyLoop,
        }
      );
    }
  }, [showSubtitle]);

  const performSpinCapsem = useCallback(
    (strength = 1.0, direction: 1 | -1 = -1) => {
      const capsem = activeCapsemRef.current;
      const curPhase = phaseRef.current;
      if (!capsem) return;

      if (curPhase === 'inserted' || curPhase === 'henshin_ready') {
        // Transform! Ignite all 9 LEDs (7 front + 2 side-strap wings)
        haptics.henshinBurst();
        phaseRef.current = 'transformed';
        leverPressRef.current = 0;
        setPhase('transformed');
        setLeverPressCount(0);
        sceneRef.current?.driver.triggerSpinBurst(1.25 * strength, direction);
        sceneRef.current?.setDriverState('transformed', capsem);
        sceneRef.current?.triggerBurstVfx('henshin', capsem, direction);
        sceneRef.current?.triggerCinematicEvent('henshin', capsem);

        showSubtitle(
          capsem.callouts.henshin,
          `变身完了 · 假面骑士 Zeztz ${capsem.formNameZh} (9-LED 超发光全亮!)`,
          capsem.ledColor,
          4800
        );

        void soundEngine.playSequence(
          [{ file: capsem.audio.henshinJingle }],
          { duckBgm: true }
        );
        void soundEngine.playOneShot(CORE_MECHANICAL_SOUNDS.capsemSpin, 0.35);
        return;
      }

      if (curPhase === 'transformed') {
        // Ability Skill (能力技)
        haptics.abilityBurst();
        sceneRef.current?.driver.triggerSpinBurst(1.1 * strength, direction);
        sceneRef.current?.triggerBurstVfx('ability', capsem, direction);
        sceneRef.current?.triggerCinematicEvent('ability', capsem);

        showSubtitle(capsem.callouts.ability, `能力技发动 · ${capsem.nameZh} 固有能力解放！`, capsem.accentColor, 3000);

        void soundEngine.playSequence(
          [{ file: capsem.audio.abilitySfx }],
          { duckBgm: true }
        );
        void soundEngine.playOneShot(CORE_MECHANICAL_SOUNDS.capsemSpin, 0.35);
        return;
      }

      if (curPhase === 'finisher_ready') {
        // Finisher (Banish!)
        haptics.finisherBurst();
        phaseRef.current = 'transformed';
        leverPressRef.current = 0;
        setPhase('transformed');
        setLeverPressCount(0);
        sceneRef.current?.driver.triggerSpinBurst(1.45 * strength, direction);
        sceneRef.current?.setDriverState('transformed', capsem);
        sceneRef.current?.triggerBurstVfx('finisher', capsem, direction);
        sceneRef.current?.triggerCinematicEvent('finisher', capsem);

        showSubtitle(capsem.callouts.finisher, `必杀技发动 · ${capsem.formNameZh}`, '#ffbe24', 4400);

        const fxRunId = finisherFxRef.current?.triggerFinisher(capsem, false);
        void soundEngine.playSequence(
          [{ file: capsem.audio.finisherSfx }],
          {
            duckBgm: true,
            onStarted: (durSec) => finisherFxRef.current?.syncAudioDuration(fxRunId, durSec),
            onEnded: () => finisherFxRef.current?.onAudioEnded(fxRunId),
          }
        );
        void soundEngine.playOneShot(CORE_MECHANICAL_SOUNDS.capsemSpin, 0.35);
        return;
      }

      if (curPhase === 'super_finisher_ready') {
        // Super Finisher (Over Banish!)
        haptics.superFinisherBurst();
        phaseRef.current = 'transformed';
        leverPressRef.current = 0;
        setPhase('transformed');
        setLeverPressCount(0);
        sceneRef.current?.driver.triggerSpinBurst(1.85 * strength, direction);
        sceneRef.current?.setDriverState('transformed', capsem);
        sceneRef.current?.triggerBurstVfx('superFinisher', capsem, direction);
        sceneRef.current?.triggerCinematicEvent('superFinisher', capsem);

        showSubtitle(
          capsem.callouts.superFinisher,
          `超必杀发动 · ${capsem.formNameZh}`,
          '#ff5277',
          5000
        );

        const fxRunId = finisherFxRef.current?.triggerFinisher(capsem, true);
        void soundEngine.playSequence(
          [{ file: capsem.audio.superFinisherSfx }],
          {
            duckBgm: true,
            onStarted: (durSec) => finisherFxRef.current?.syncAudioDuration(fxRunId, durSec),
            onEnded: () => finisherFxRef.current?.onAudioEnded(fxRunId),
          }
        );
        void soundEngine.playOneShot(CORE_MECHANICAL_SOUNDS.capsemSpin, 0.35);
      }
    },
    [showSubtitle]
  );

  const performReleaseCapsem = useCallback(() => {
    if (!activeCapsemRef.current) {
      haptics.tap();
      void soundEngine.playOneShot(CORE_MECHANICAL_SOUNDS.noCapsem, 0.55);
      return;
    }
    haptics.release();
    finisherFxRef.current?.cancelActive();
    soundEngine.stopAllSequences();
    soundEngine.stopStandby();
    void soundEngine.playOneShot(CORE_MECHANICAL_SOUNDS.capsemRelease);

    const prevCapsem = activeCapsemRef.current;
    const wasExdream = prevCapsem?.modelType === 'exdream';
    const applyReleaseState = () => {
      activeCapsemRef.current = null;
      phaseRef.current = 'idle';
      leverPressRef.current = 0;
      setActiveCapsem(null);
      setPhase('idle');
      setLeverPressCount(0);
      sceneRef.current?.setDriverState('idle', null);
      sceneRef.current?.triggerCinematicEvent('release');
    };

    sceneRef.current?.driver.triggerReleaseAnim();
    if (wasExdream && prevCapsem && sceneRef.current) {
      sceneRef.current.transitionToCapsem(prevCapsem, applyReleaseState);
    } else {
      applyReleaseState();
    }
    showSubtitle(
      wasExdream ? '超梦配件已卸下 · 形态解除' : '变身解除 · 胶囊退弹',
      wasExdream ? '已恢复标准 DX 泽兹驱动器' : '已退弹胶囊 · 触发杆复位',
      '#18d4c4',
      2200
    );
  }, [showSubtitle]);

  // 2D-to-3D Screen-Space Projection Swipe-Up Handoff
  const handleSwipeInsertCapsem = useCallback(
    (capsem: CapsemItem, releaseX: number, releaseY: number) => {
      if (isCompact) setDrawerOpen(false);
      const slotPos = sceneRef.current?.projectSlotToViewport() ?? {
        x: window.innerWidth * 0.5,
        y: window.innerHeight * 0.48,
      };
      setFlyingCapsule({
        capsem,
        fromX: releaseX,
        fromY: releaseY,
        toX: slotPos.x,
        toY: slotPos.y,
        flying: false,
      });

      window.requestAnimationFrame(() => {
        setFlyingCapsule((prev) => (prev ? { ...prev, flying: true } : null));
      });

      window.setTimeout(() => {
        setFlyingCapsule(null);
        performInsertCapsem(capsem);
      }, 270);
    },
    [isCompact, performInsertCapsem]
  );

  // Keep latest action callbacks in refs so DriverScene never tears down & recreates on re-renders
  const actionsRef = useRef({
    performPressLever,
    performReleaseCapsem,
    performSpinCapsem,
  });
  actionsRef.current = {
    performPressLever,
    performReleaseCapsem,
    performSpinCapsem,
  };

  const forcedLandscapeRef = useRef(forcedLandscape);
  const qualityTierRef = useRef(qualityTier);
  forcedLandscapeRef.current = forcedLandscape;
  qualityTierRef.current = qualityTier;

  // =========================================================================
  // THREE.JS STAGE MOUNT & LIFECYCLE
  // =========================================================================
  useEffect(() => {
    if (!stageRef.current) return;
    const driverScene = new DriverScene(
      stageRef.current,
      {
        onLeverClick: () => {
          if (!launchedRef.current) return;
          actionsRef.current.performPressLever();
        },
        onReleaseClick: () => {
          if (!launchedRef.current) return;
          actionsRef.current.performReleaseCapsem();
        },
        onCapsemSpinTrigger: (strength, direction) => {
          if (!launchedRef.current) return;
          actionsRef.current.performSpinCapsem(strength, direction);
        },
        onHoverPartChange: (part) => setHoverPart(part),
        onSpinDragStateChange: (dragging) => setIsSpinDragging(dragging),
      },
      qualityTierRef.current
    );
    sceneRef.current = driverScene;

    // Immediately restore live React state into Three.js (prevents Capsem disappearing on HMR / remount!)
    driverScene.setOrientation(orientationRef.current);
    driverScene.director.setEnabled(cinematicRef.current);
    driverScene.setForcedLandscape(forcedLandscapeRef.current);
    if (activeCapsemRef.current) {
      driverScene.setDriverState(phaseRef.current, activeCapsemRef.current);
    }

    return () => {
      driverScene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Sync forcedLandscape & qualityTier to Three.js scene
  useEffect(() => {
    sceneRef.current?.setForcedLandscape(forcedLandscape);
  }, [forcedLandscape]);

  useEffect(() => {
    sceneRef.current?.setQualityTier(qualityTier);
  }, [qualityTier]);

  // Live slot anchor tracker for diegetic on-belt swipe/drop gesture hints
  const shouldTrackSlotAnchor =
    launched &&
    !comboRunning &&
    !comboModalOpen &&
    !audioHubOpen &&
    !shortcutsOpen &&
    !inspectedCapsem &&
    (Boolean(dragCapsem) ||
      (!isSpinDragging &&
        Boolean(activeCapsem) &&
        !(isCompact && drawerOpen) &&
        (phase === 'henshin_ready' ||
          phase === 'finisher_ready' ||
          phase === 'super_finisher_ready' ||
          (phase === 'inserted' && (isCompact || activeCapsem?.modelType === 'exdream')))));

  useEffect(() => {
    if (!shouldTrackSlotAnchor) return;
    let rafId = 0;
    let lastX = -1;
    let lastY = -1;
    let lastTilt = -999;

    const tick = () => {
      const info = sceneRef.current?.getSlotOverlayInfo();
      if (info) {
        if (
          Math.abs(info.x - lastX) > 0.75 ||
          Math.abs(info.y - lastY) > 0.75 ||
          Math.abs(info.tiltDeg - lastTilt) > 0.25
        ) {
          lastX = info.x;
          lastY = info.y;
          lastTilt = info.tiltDeg;
          setSlotAnchor(info);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [shouldTrackSlotAnchor]);

  // Width-Breakpoint-Only Resize Guard (never collapses drawer when mobile soft keyboard shrinks height!)
  useEffect(() => {
    let prevCompact = detectCompactLayout();
    const handleResize = () => {
      setViewportSize({ w: window.innerWidth, h: window.innerHeight });
      const nextCompact = detectCompactLayout();
      if (nextCompact !== prevCompact) {
        prevCompact = nextCompact;
        setIsCompact(nextCompact);
        setDrawerOpen(!nextCompact);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Keyboard shortcuts (gated by BootLoader launch & never fires while typing in search input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!launched) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (e.key === 'Escape' && shortcutsOpen) {
        setShortcutsOpen(false);
        return;
      }

      if (e.key >= '1' && e.key <= '4') {
        const baseId = BASE_FOUR_CAPSEM_IDS[Number(e.key) - 1];
        const cap = getCapsemById(baseId);
        if (cap) performInsertCapsem(cap);
      } else if (e.key === 'q' || e.key === 'Q' || e.key === '[') {
        const curIdx = activeCapsemRef.current
          ? CAPSEMS.findIndex((c) => c.id === activeCapsemRef.current?.id)
          : 0;
        const prevIdx = (curIdx - 1 + CAPSEMS.length) % CAPSEMS.length;
        performInsertCapsem(CAPSEMS[prevIdx]);
      } else if (e.key === 'e' || e.key === 'E' || e.key === ']') {
        const curIdx = activeCapsemRef.current
          ? CAPSEMS.findIndex((c) => c.id === activeCapsemRef.current?.id)
          : -1;
        const nextIdx = (curIdx + 1) % CAPSEMS.length;
        performInsertCapsem(CAPSEMS[nextIdx]);
      } else if (e.key === 'l' || e.key === 'L') {
        performPressLever();
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        performSpinCapsem(1.0);
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'Backspace') {
        performReleaseCapsem();
      } else if (e.key === 'v' || e.key === 'V') {
        setOrientation((prev) => {
          const next = prev === 'diagonal' ? 'level' : 'diagonal';
          sceneRef.current?.setOrientation(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [launched, shortcutsOpen, performInsertCapsem, performPressLever, performReleaseCapsem, performSpinCapsem]);

  // =========================================================================
  // COMBO THEATER & SECONDARY CONTROLS
  // =========================================================================
  const handlePlayQuote = useCallback(
    (quote: ActorQuote) => {
      haptics.tap();
      showSubtitle(`${quote.speaker}：${quote.textZh}`, undefined, '#28f0dc', quote.durationMs);
      void soundEngine.playQuote(quote.audioFile);
    },
    [showSubtitle]
  );

  const handleToggleBgm = useCallback(async (trackId: string) => {
    haptics.tap();
    const active = await soundEngine.toggleBgm(trackId);
    setActiveBgmId(active);
  }, []);

  const handleRunCombo = useCallback(
    (script: ComboScript) => {
      stopCombo();
      const runToken = ++comboRunTokenRef.current;
      setComboRunning(true);
      if (isCompact) setDrawerOpen(false);

      const sleep = (ms: number) =>
        new Promise<boolean>((resolve) => {
          if (comboRunTokenRef.current !== runToken) {
            resolve(false);
            return;
          }
          const id = window.setTimeout(() => {
            resolve(comboRunTokenRef.current === runToken);
          }, ms);
          comboTimersRef.current.push(id);
        });

      void (async () => {
        for (const step of script.steps) {
          if (comboRunTokenRef.current !== runToken) return;

          if (step.action === 'quote' && step.targetId) {
            const q = ACTOR_QUOTES.find((item) => item.id === step.targetId);
            if (q) {
              handlePlayQuote(q);
              const dur = (await soundEngine.getClipDurationMs(q.audioFile)) || q.durationMs;
              if (!(await sleep(dur + 450))) return;
            }
          } else if (step.action === 'insert' && step.targetId) {
            const cap = getCapsemById(step.targetId);
            if (cap) {
              performInsertCapsem(cap);
              await soundEngine.waitForActiveSequenceEnd();
              if (!(await sleep(1100))) return;
            }
          } else if (step.action === 'lever') {
            const presses = step.pressCount ?? 1;
            for (let i = 0; i < presses; i++) {
              if (comboRunTokenRef.current !== runToken) return;
              performPressLever();
              if (i < presses - 1) {
                if (!(await sleep(280))) return;
              }
            }
            await soundEngine.waitForActiveSequenceEnd();
            const standbyBeatMs = presses >= 3 ? 1900 : 2100;
            if (!(await sleep(standbyBeatMs))) return;
          } else if (step.action === 'spin') {
            performSpinCapsem(1.2);
            await soundEngine.waitForActiveSequenceEnd();
            if (!(await sleep(750))) return;
          } else if (step.action === 'release') {
            performReleaseCapsem();
            if (!(await sleep(1100))) return;
          } else if (step.action === 'camera' && step.cameraPreset) {
            sceneRef.current?.setCameraPreset(step.cameraPreset);
            if (!(await sleep(450))) return;
          }
        }

        if (comboRunTokenRef.current === runToken) {
          setComboRunning(false);
        }
      })();
    },
    [handlePlayQuote, isCompact, performInsertCapsem, performPressLever, performReleaseCapsem, performSpinCapsem, stopCombo]
  );

  const handleLaunch = useCallback(
    (withBgm: boolean) => {
      setLaunched(true);
      if (withBgm) {
        const defBgm = BGM_TRACKS.find((t) => t.isDefault);
        if (defBgm) {
          void handleToggleBgm(defBgm.id);
        }
      }
      // Subtle showcase welcome cue
      showSubtitle(
        'Zeztz 驱动器启动完成',
        '选择或上滑一枚 Capsem 胶囊装填至胸戴驱动器中央',
        '#18d4c4',
        3600
      );
    },
    [handleToggleBgm, showSubtitle]
  );

  const handleToggleLandscape = useCallback(() => {
    haptics.tap();
    setOrientationPref((prev) => {
      const next: ScreenOrientationPref = prev === 'landscape' ? 'auto' : 'landscape';
      void tryLockOrientation(next);
      return next;
    });
  }, []);

  const handleCycleQuality = useCallback(() => {
    haptics.tap();
    setQualityTier((prev) => {
      const next = QUALITY_CYCLE[(QUALITY_CYCLE.indexOf(prev) + 1) % QUALITY_CYCLE.length];
      try {
        localStorage.setItem(QUALITY_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      const label = next === 'eco' ? '省电流畅模式' : next === 'standard' ? '标准平衡画质' : 'CSM 极致画质';
      showSubtitle(`渲染画质已切换：${label}`, undefined, '#18d4c4', 1800);
      return next;
    });
  }, [showSubtitle]);

  const audioCoverage = soundEngine.getCoverageStats();

  return (
    <div className={`app-shell ${forcedLandscape ? 'forced-landscape' : ''}`}>
      {/* Fullscreen Three.js WebGL Stage */}
      <div ref={stageRef} className="webgl-stage" aria-label="DX Zeztz Driver 3D 渲染舞台" />

      {/* Diegetic On-Belt Swipe & Drop Gesture Hint */}
      <BeltGestureHint
        visible={shouldTrackSlotAnchor}
        isCompact={isCompact}
        anchor={slotAnchor}
        phase={phase}
        activeCapsem={activeCapsem}
        dragCapsem={dragCapsem}
        isSpinDragging={isSpinDragging}
      />

      {/* Fullscreen Explosive Finisher Overlay: Glass Shatter Cracks + Audio-Synced ZZZ Particle Matrix */}
      <FinisherScreenFXOverlay ref={finisherFxRef} />

      {/* Top HUD Bar */}
      <HudTopBar
        isCompact={isCompact}
        orientation={orientation}
        onToggleOrientation={() => {
          haptics.tap();
          const next: BeltOrientation = orientation === 'diagonal' ? 'level' : 'diagonal';
          setOrientation(next);
          sceneRef.current?.setOrientation(next);
        }}
        isLandscapeMode={isLandscapeMode}
        onToggleLandscape={handleToggleLandscape}
        qualityTier={qualityTier}
        onCycleQuality={handleCycleQuality}
        cinematicEnabled={cinematicEnabled}
        onToggleCinematic={() => {
          haptics.tap();
          const next = !cinematicEnabled;
          setCinematicEnabled(next);
          sceneRef.current?.director.setEnabled(next);
        }}
        onCameraPreset={(preset: CameraPreset) => {
          haptics.tap();
          sceneRef.current?.setCameraPreset(preset);
        }}
        onOpenCombo={() => setComboModalOpen(true)}
        onOpenAudioHub={() => setAudioHubOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        muted={muted}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          soundEngine.setMuted(next);
        }}
        audioCoverage={{ installed: audioCoverage.installed, expected: audioCoverage.expected }}
        comboRunning={comboRunning}
        onStopCombo={stopCombo}
      />

      {/* Live Show-Accurate Voice & Transformation Subtitle Banner */}
      {launched && subtitle && (
        <div
          className="subtitle-banner"
          style={{ ['--sub-accent' as string]: subtitle.accentColor }}
          aria-live="polite"
        >
          <div className="subtitle-ja">{subtitle.textJa}</div>
          {subtitle.textZh && <div className="subtitle-zh">{subtitle.textZh}</div>}
        </div>
      )}

      {/* Desktop Telemetry Dock / Compact Slim Thumb Bar */}
      <ControlPanel
        isCompact={isCompact}
        forcedLandscape={forcedLandscape}
        phase={phase}
        activeCapsem={activeCapsem}
        leverPressCount={leverPressCount}
        hoverPart={hoverPart}
        onPressLever={performPressLever}
        onSpinCapsem={() => performSpinCapsem(1.0)}
        onReleaseCapsem={performReleaseCapsem}
        onOpenDrawer={() => setDrawerOpen(true)}
      />

      {/* Collapsible Capsem Tray + Global Touch Swipe-Up Insertion */}
      <CapsemDrawer
        isCompact={isCompact}
        forcedLandscape={forcedLandscape}
        isOpen={drawerOpen}
        onToggleOpen={setDrawerOpen}
        activeCapsemId={activeCapsem?.id ?? null}
        favorites={favorites}
        recentIds={recentIds}
        onToggleFavorite={toggleFavorite}
        onSelectCapsem={performInsertCapsem}
        onSwipeInsertCapsem={handleSwipeInsertCapsem}
        onDragCapsemStateChange={setDragCapsem}
        onInspectCapsem={(c) => setInspectedCapsem(c)}
      />

      {/* 2D-to-3D Arc Flying Capsule Handoff */}
      {flyingCapsule && (
        <div
          className="flying-capsem-handoff"
          style={{
            left: `${flyingCapsule.flying ? flyingCapsule.toX : flyingCapsule.fromX}px`,
            top: `${flyingCapsule.flying ? flyingCapsule.toY : flyingCapsule.fromY}px`,
            transform: flyingCapsule.flying
              ? 'translate(-50%, -50%) scale(0.45) rotate(180deg)'
              : 'translate(-50%, -50%) scale(1.05) rotate(-14deg)',
            opacity: flyingCapsule.flying ? 0.15 : 1,
          }}
        >
          <img src={getCapsemThumbnailUrl(flyingCapsule.capsem)} alt="" />
        </div>
      )}

      {/* Modals */}
      <CapsemInspectorModal
        capsem={inspectedCapsem}
        onClose={() => setInspectedCapsem(null)}
        onInsert={performInsertCapsem}
      />

      <ComboTheaterMenu
        open={comboModalOpen}
        onClose={() => setComboModalOpen(false)}
        onRunCombo={handleRunCombo}
      />

      <AudioHubModal
        open={audioHubOpen}
        onClose={() => setAudioHubOpen(false)}
        activeBgmId={activeBgmId}
        onToggleBgm={(id) => void handleToggleBgm(id)}
        onPlayQuote={handlePlayQuote}
      />

      <ShortcutHelpModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {/* Gesture-Free Preload & Audio Unlock Gate */}
      {!launched && <BootLoader onLaunch={handleLaunch} />}
    </div>
  );
};

export default App;
