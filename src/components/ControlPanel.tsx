import React, { useRef } from 'react';
import { ArrowUpFromLine, ChevronsUp, Disc3, HandMetal, Sparkles } from 'lucide-react';
import type { CapsemItem, DriverPhase } from '../types/driver';
import { haptics } from '../utils/haptics';
import { clientToStagePoint } from '../utils/orientation';

interface ControlPanelProps {
  isCompact: boolean;
  forcedLandscape?: boolean;
  phase: DriverPhase;
  activeCapsem: CapsemItem | null;
  leverPressCount: number;
  hoverPart: 'lever' | 'capsem' | 'release' | null;
  onPressLever: () => void;
  onSpinCapsem: () => void;
  onReleaseCapsem: () => void;
  onOpenDrawer: () => void;
}

const PHASE_LABEL: Record<DriverPhase, { title: string; stepHint: string }> = {
  idle: {
    title: 'STANDBY // 未装填胶囊',
    stepHint: '① 从下方选择或上滑装填一枚 Capsem 胶囊',
  },
  inserted: {
    title: 'CAPSEM LOADED // 7灯待机',
    stepHint: '② 触发杆已弹出！点击【按压触发杆】进入觉醒待机',
  },
  henshin_ready: {
    title: 'MEZAMERO // 变身就绪',
    stepHint: '③ 横向拖动 3D 胶囊或点击【旋转胶囊】触发 9-LED 超发光变身！',
  },
  transformed: {
    title: 'SUPER ILLUMINATION // 变身完了',
    stepHint: '旋转胶囊发动能力技 · 触发杆按 3 次必杀 / 4 次超必杀',
  },
  finisher_ready: {
    title: 'BANISH CHARGE // 必杀蓄能',
    stepHint: '旋转胶囊发动必杀技，或继续按压至 4 次超必杀！',
  },
  super_finisher_ready: {
    title: 'OVER BANISH // 超必杀就绪',
    stepHint: '9-LED 全频过载！立即旋转胶囊释放超必杀！',
  },
};

export const ControlPanel: React.FC<ControlPanelProps> = ({
  isCompact,
  forcedLandscape = false,
  phase,
  activeCapsem,
  leverPressCount,
  hoverPart,
  onPressLever,
  onSpinCapsem,
  onReleaseCapsem,
  onOpenDrawer,
}) => {
  const info = PHASE_LABEL[phase];
  const accent = activeCapsem?.ledColor ?? '#18d4c4';
  const isExdreamBelt = activeCapsem?.modelType === 'exdream';
  const strapLit = phase === 'transformed' || phase === 'finisher_ready' || phase === 'super_finisher_ready';
  const frontLit = phase !== 'idle';

  const swipeOpenedRef = useRef(false);

  // Compact / Mobile / Tablet: Slim single-row unobstructed bottom thumb bar + swipe-up handle
  if (isCompact) {
    const primaryLabel = !activeCapsem
      ? '上滑选胶囊'
      : phase === 'inserted'
        ? '按压触发杆'
        : phase === 'henshin_ready'
          ? '旋转变身!'
          : phase === 'finisher_ready'
            ? '发动必杀!'
            : phase === 'super_finisher_ready'
              ? '超必杀!'
              : '旋转能力技';

    const handlePrimary = () => {
      if (swipeOpenedRef.current) {
        swipeOpenedRef.current = false;
        return;
      }
      if (!activeCapsem) {
        onOpenDrawer();
      } else if (phase === 'inserted') {
        onPressLever();
      } else {
        onSpinCapsem();
      }
    };

    const startSwipeUpTrack = (clientX: number, clientY: number) => {
      swipeOpenedRef.current = false;
      const startPt = clientToStagePoint(clientX, clientY, forcedLandscape);

      const onMove = (me: PointerEvent) => {
        const curPt = clientToStagePoint(me.clientX, me.clientY, forcedLandscape);
        const dy = startPt.y - curPt.y;
        const dx = Math.abs(curPt.x - startPt.x);
        if (dy > 26 && dy > dx * 0.9) {
          swipeOpenedRef.current = true;
          cleanup();
          haptics.tap();
          onOpenDrawer();
        }
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', cleanup);
        window.removeEventListener('pointercancel', cleanup);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', cleanup);
      window.addEventListener('pointercancel', cleanup);
    };

    return (
      <div
        className="mobile-thumb-dock"
        onPointerDown={(e) => {
          startSwipeUpTrack(e.clientX, e.clientY);
        }}
      >
        {/* Dedicated Swipe-Up Handle & Visual Hint */}
        <button
          type="button"
          className="mobile-swipe-up-hint"
          onClick={() => {
            if (swipeOpenedRef.current) {
              swipeOpenedRef.current = false;
              return;
            }
            haptics.tap();
            onOpenDrawer();
          }}
          aria-label="上滑弹出胶囊库"
        >
          <span className="swipe-up-pill-bar" aria-hidden="true" />
          <span className="swipe-up-hint-row">
            <ChevronsUp size={14} className="swipe-up-chev" />
            <span>上滑弹出胶囊库</span>
            {activeCapsem && <span className="swipe-up-current">· {activeCapsem.nameZh}</span>}
          </span>
        </button>

        <div className="mobile-thumb-bar">
          <div className="thumb-actions full">
            {activeCapsem && phase !== 'inserted' && (
              <button
                type="button"
                className="thumb-btn secondary"
                onClick={onPressLever}
                title="按压触发杆"
              >
                <HandMetal size={15} />
                <span>压杆{leverPressCount > 0 ? `×${leverPressCount}` : ''}</span>
              </button>
            )}

            <button
              type="button"
              className="thumb-btn primary flex-grow"
              style={{ ['--accent' as string]: accent }}
              onClick={handlePrimary}
            >
              <Sparkles size={15} />
              <span>{primaryLabel}</span>
            </button>

            {activeCapsem && (
              <button
                type="button"
                className="thumb-btn icon"
                onClick={onReleaseCapsem}
                aria-label="退弹胶囊"
                title="退弹"
              >
                <ArrowUpFromLine size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Desktop Left Telemetry & Tactile Action Dock
  return (
    <aside className="desktop-control-panel" style={{ ['--accent' as string]: accent }}>
      <div className="panel-header">
        <div className="panel-code">{activeCapsem ? activeCapsem.code : 'ZZZ-00'}</div>
        <div className="panel-form-name">
          {activeCapsem ? activeCapsem.formNameZh : 'DX ZEZTZ DRIVER'}
        </div>
        <div className="panel-form-sub">
          {activeCapsem ? `${activeCapsem.nameZh} · ${activeCapsem.categoryLabelZh}` : '胸戴超发光变身腰带'}
        </div>
      </div>

      {/* 9-LED Live Telemetry Monitor (7 front + 2 side-strap wings) */}
      <div className="led-telemetry-box">
        <div className="led-telemetry-label">
          <span>9-LED 超发光矩阵</span>
          <span>{strapLit ? '9/9 全亮' : frontLit ? '7/9 正面亮' : '待机呼吸'}</span>
        </div>
        <div className="led-telemetry-row">
          <span className={`tele-strap ${strapLit ? 'lit' : ''}`} title="左软质发光带 (LED #8)" />
          <span className={`tele-dot ${frontLit ? 'lit' : ''}`} />
          <span className={`tele-dot ${frontLit ? 'lit' : ''}`} />
          <span className={`tele-dot ${frontLit ? 'lit' : ''}`} />
          <span className={`tele-dot center ${frontLit || phase === 'idle' ? 'lit' : ''}`} />
          <span className={`tele-dot ${frontLit ? 'lit' : ''}`} />
          <span className={`tele-dot ${frontLit ? 'lit' : ''}`} />
          <span className={`tele-dot ${frontLit ? 'lit' : ''}`} />
          <span className={`tele-strap ${strapLit ? 'lit' : ''}`} title="右软质发光带 (LED #9)" />
        </div>
      </div>

      <div className="phase-status-box">
        <div className="phase-badge">{info.title}</div>
        <p className="phase-hint">{info.stepHint}</p>
        {hoverPart && (
          <div className="hover-part-pill">
            当前指向 3D 部件：
            {hoverPart === 'lever'
              ? activeCapsem?.modelType === 'dualmare'
                ? '橙红顶部按钮 / 触发杆 (点击按压变身)'
                : '触发杆 / 扳机 (点击按压)'
              : hoverPart === 'capsem'
                ? activeCapsem?.modelType === 'dualmare'
                  ? '中央三叶银扇 (拖动或点击旋转)'
                  : isExdreamBelt
                    ? '中央超梦胶囊 (拖动或点击旋转)'
                    : '胶囊转轮 (拖动或点击旋转)'
                : '退弹按钮 (点击卸下配件)'}
          </div>
        )}
      </div>

      <div className="panel-action-stack">
        <button
          type="button"
          className={`action-btn ${phase === 'inserted' ? 'highlight' : ''}`}
          onClick={onPressLever}
        >
          <HandMetal size={16} />
          <span>
            {activeCapsem
              ? `按压触发杆 (Lever)${leverPressCount > 0 ? ` · 已按 ${leverPressCount} 次` : ''}`
              : '空按触发杆 (未插胶囊)'}
          </span>
          <kbd>L</kbd>
        </button>

        <button
          type="button"
          className={`action-btn ${
            phase === 'henshin_ready' || phase === 'finisher_ready' || phase === 'super_finisher_ready'
              ? 'highlight'
              : ''
          }`}
          disabled={!activeCapsem}
          onClick={onSpinCapsem}
        >
          <Disc3 size={16} />
          <span>
            {phase === 'henshin_ready'
              ? '旋转胶囊 · 发动变身!'
              : phase === 'finisher_ready'
                ? '旋转胶囊 · 发动必杀!'
                : phase === 'super_finisher_ready'
                  ? '旋转胶囊 · 发动超必杀!'
                  : '旋转胶囊 (Spin / 能力技)'}
          </span>
          <kbd>Space</kbd>
        </button>

        <button
          type="button"
          className="action-btn subtle"
          disabled={!activeCapsem}
          onClick={onReleaseCapsem}
        >
          <ArrowUpFromLine size={16} />
          <span>
            {isExdreamBelt
              ? '卸下超梦配件 (Release)'
              : '卸下胶囊 (Release)'}
          </span>
          <kbd>R</kbd>
        </button>
      </div>
    </aside>
  );
};
