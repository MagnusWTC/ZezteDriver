import React from 'react';
import type { CapsemItem, DriverPhase } from '../types/driver';

export interface BeltSlotAnchor {
  x: number;
  y: number;
  tiltDeg: number;
}

interface BeltGestureHintProps {
  visible: boolean;
  isCompact: boolean;
  anchor: BeltSlotAnchor | null;
  phase: DriverPhase;
  activeCapsem: CapsemItem | null;
  dragCapsem: { capsem: CapsemItem; ready: boolean } | null;
  isSpinDragging: boolean;
}

/**
 * Diegetic On-Belt Gesture Hint Overlay (pointer-events: none):
 * 1. When dragging a Capsem up from the drawer -> glowing holographic drop reticle right on the belt slot.
 * 2. When ready to spin (henshin_ready / finisher_ready / super_finisher_ready, or Ex-Dream inserted) ->
 *    tilted directional swipe arrows directly across the central Capsem.
 * 3. On touch devices when inserted -> subtle left-shoulder lever downward-flick/tap hint.
 */
export const BeltGestureHint: React.FC<BeltGestureHintProps> = ({
  visible,
  isCompact,
  anchor,
  phase,
  activeCapsem,
  dragCapsem,
  isSpinDragging,
}) => {
  if (!visible || !anchor) return null;

  // Priority 1: Dragging a Capsem from the drawer toward the belt
  if (dragCapsem) {
    const accent = dragCapsem.capsem.ledColor;
    return (
      <div
        className={`belt-gesture-overlay drop-mode ${dragCapsem.ready ? 'ready' : ''}`}
        style={{
          left: `${anchor.x}px`,
          top: `${anchor.y}px`,
          ['--hint-accent' as string]: accent,
        }}
        aria-hidden="true"
      >
        <div className="belt-drop-ring">
          <span className="belt-drop-ring-inner" />
        </div>
        <div className="belt-hint-pill">
          {dragCapsem.ready ? `松手装填 · ${dragCapsem.capsem.nameZh}` : '↑ 拖至腰带中央槽装填'}
        </div>
      </div>
    );
  }

  // Hide spin/lever guides while actively dragging or when no Capsem is loaded
  // Dualmare already has a subtitle and thumb control. Leave its small top button unobstructed.
  if (isSpinDragging || !activeCapsem || activeCapsem.modelType === 'dualmare') return null;

  const accent = activeCapsem.ledColor;
  const isExdream = activeCapsem.modelType === 'exdream';
  const isNox = activeCapsem.modelType === 'nox';
  const showSpinHint =
    phase === 'henshin_ready' ||
    phase === 'finisher_ready' ||
    phase === 'super_finisher_ready' ||
    (phase === 'inserted' && (isExdream || isNox));

  if (showSpinHint) {
    const label =
      phase === 'super_finisher_ready'
        ? '滑动胶囊 · 发动超必杀!'
        : phase === 'finisher_ready'
          ? isNox
            ? '↻ 继续拖动旋转 360° · 发动必杀!'
            : '滑动胶囊 · 发动必杀!'
          : isNox
            ? phase === 'inserted'
              ? '↻ 拖动旋转驱动器 180° · 进入待机'
              : '↻ 继续拖动旋转 360° · 展开变身!'
          : isExdream
            ? (activeCapsem.id === 'agent'
              ? '滑动旋转 · 展开蓝色双翼!'
              : activeCapsem.id === 'heart_of_impact'
              ? '左右滑动 · 旋转冲击之心展开双翼!'
              : '滑动旋转 · 展开超梦双翼!')
            : '左右滑动 · 旋转胶囊变身';

    return (
      <div
        className="belt-gesture-overlay spin-mode"
        style={{
          marginTop: activeCapsem.id === 'agent' ? (isCompact ? 110 : -184) : undefined,
          left: `${anchor.x}px`,
          top: `${anchor.y}px`,
          ['--hint-accent' as string]: accent,
          ['--belt-tilt' as string]: `${anchor.tiltDeg.toFixed(1)}deg`,
        }}
        aria-hidden="true"
      >
        <div className="belt-swipe-track">
          <span className="swipe-chev left">‹‹</span>
          <span className="swipe-spark-dot" />
          <span className="swipe-chev right">››</span>
        </div>
        <div className="belt-hint-pill">{label}</div>
      </div>
    );
  }

  // Priority 3: Mobile/touch lever flick hint right after inserting a standard Capsem (never shown on NOX!)
  if (isCompact && phase === 'inserted' && !isNox) {
    return (
      <div
        className="belt-gesture-overlay lever-mode"
        style={{
          left: `${anchor.x}px`,
          top: `${anchor.y}px`,
          ['--hint-accent' as string]: accent,
        }}
        aria-hidden="true"
      >
        <div className="belt-lever-badge">
          <span className="lever-arrow-down">↓</span>
          <span>点击 / 下滑左侧触发杆</span>
        </div>
      </div>
    );
  }

  return null;
};
