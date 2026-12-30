import React, { useRef } from 'react';
import { ArrowUpFromLine, ChevronsUp, Disc3, HandMetal, Sparkles } from 'lucide-react';
import type { CapsemItem, DriverPart, DriverPhase } from '../types/driver';
import { haptics } from '../utils/haptics';
import { clientToStagePoint } from '../utils/orientation';

interface ControlPanelProps {
  isCompact: boolean;
  forcedLandscape?: boolean;
  drawerOpen?: boolean;
  hintsEnabled?: boolean;
  phase: DriverPhase;
  activeCapsem: CapsemItem | null;
  leverPressCount: number;
  hoverPart: DriverPart | null;
  onPressLever: () => void;
  onPressTop: () => void;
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
  drawerOpen = false,
  hintsEnabled = true,
  phase,
  activeCapsem,
  leverPressCount,
  hoverPart,
  onPressLever,
  onPressTop,
  onSpinCapsem,
  onReleaseCapsem,
  onOpenDrawer,
}) => {
  const singleFinisher = activeCapsem && !activeCapsem.audio.superFinisherSfx;
  const dualmare = activeCapsem?.modelType === 'dualmare';
  const isNox = activeCapsem?.modelType === 'nox';
  const isMidnight = activeCapsem?.id === 'midnight_shadow';
  const topLabel = phase === 'inserted' ? '按胶囊顶部变身'
    : `按压胶囊顶部 · ${leverPressCount}/3`;
  const info = dualmare && phase === 'inserted'
    ? { title: 'DUALMARE // 变身待机', stepHint: '腰带扳机已锁定 · 按胶囊顶部变身' }
    : dualmare && phase === 'transformed'
    ? { title: 'DUALMARE // 变身完了', stepHint: '按胶囊顶部三次发动必杀 · 长按模型顶部 3 秒发动能力技' }
    : dualmare && phase === 'finisher_ready'
      ? { title: `DUALMARE // 必杀待机 ${leverPressCount}/3`, stepHint: `再按胶囊顶部 ${3 - leverPressCount} 次发动必杀` }
    : isNox && phase === 'inserted'
      ? { title: 'NOX // 已装填 · 待旋转', stepHint: '① 拖动或点击驱动器旋转 180° 进入变身待机（无点按开关，全程旋转操控）' }
    : isNox && phase === 'henshin_ready'
      ? { title: 'NOX // 180° 变身待机', stepHint: isMidnight ? '② 继续旋转完成 360° 大旋转，双陀螺高速联动变身！' : '② 继续旋转完成 360° 大旋转，胶囊展开变身！' }
    : isNox && phase === 'transformed'
      ? { title: 'NOX // 变身完了', stepHint: `再次旋转驱动器 180° → 360° 发动必杀 ${activeCapsem.callouts.finisher}` }
    : isNox && phase === 'finisher_ready'
      ? { title: 'NOX // 180° 必杀待机', stepHint: `继续旋转完成 360° 大旋转，发动 ${activeCapsem.callouts.finisher}！` }
    : singleFinisher && phase === 'transformed'
    ? { title: 'NOX // 变身完了', stepHint: '旋转发动能力技 · 按顶部解锁键进入必杀待机' }
    : singleFinisher && phase === 'finisher_ready'
      ? { title: 'NOX // 必杀待机', stepHint: `旋转发动 ${activeCapsem.callouts.finisher}` }
      : PHASE_LABEL[phase];
  const accent = activeCapsem?.ledColor ?? '#18d4c4';
  const isExdreamBelt = activeCapsem?.modelType === 'exdream';
  const strapLit = phase === 'transformed' || phase === 'finisher_ready' || phase === 'super_finisher_ready';
  const frontLit = phase !== 'idle';

  const swipeOpenedRef = useRef(false);

  // Compact / Mobile / Tablet: Slim single-row unobstructed bottom thumb bar + swipe-up handle
  if (isCompact) {
    const primaryLabel = dualmare ? topLabel : !activeCapsem
      ? '上滑选胶囊'
      : isNox
        ? phase === 'inserted'
          ? '旋转 180° 待机'
          : phase === 'henshin_ready'
            ? '旋转 360° 变身!'
            : phase === 'finisher_ready'
              ? '旋转 360° 必杀!'
              : '旋转 180° 必杀待机'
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
      } else if (dualmare) {
        onPressTop();
      } else if (isNox) {
        onSpinCapsem();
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
        className={`mobile-thumb-dock ${drawerOpen ? 'hidden' : ''}`}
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
          {hintsEnabled && (
            <span className="swipe-up-hint-row">
              <ChevronsUp size={14} className="swipe-up-chev" />
              <span>上滑弹出胶囊库</span>
              {activeCapsem && <span className="swipe-up-current">· {activeCapsem.nameZh}</span>}
            </span>
          )}
        </button>

        <div className="mobile-thumb-bar">
          <div className="thumb-actions full">
            {dualmare && phase === 'transformed' && (
              <button type="button" className="thumb-btn secondary" onClick={onSpinCapsem}>能力技</button>
            )}
            {isNox && phase === 'transformed' && (
              <button type="button" className="thumb-btn secondary" onClick={onPressTop}>能力技</button>
            )}
            {activeCapsem && !dualmare && !isNox && phase !== 'inserted' && (
              <button
                type="button"
                className="thumb-btn secondary"
                onClick={onPressLever}
                title="按压触发杆"
              >
                <HandMetal size={15} />
                <span>{`压杆${leverPressCount > 0 ? `×${leverPressCount}` : ''}`}</span>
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
        {hintsEnabled && <p className="phase-hint">{info.stepHint}</p>}
        {hintsEnabled && hoverPart && (
          <div className="hover-part-pill">
            当前指向 3D 部件：
            {hoverPart === 'top'
              ? topLabel
              : hoverPart === 'lever'
                ? '触发杆 / 扳机 (点击按压)'
              : hoverPart === 'capsem'
                ? activeCapsem?.modelType === 'dualmare'
                  ? '中央三叶银扇 (拖动或点击旋转)'
                  : isNox
                    ? isMidnight
                      ? '双联陀螺旋转体 (拖动或点击旋转)'
                      : 'NOX 旋转本体 (拖动或点击旋转)'
                  : isExdreamBelt
                    ? `中央${activeCapsem.id === 'agent' ? '特工' : activeCapsem.id === 'heart_of_impact' ? '冲击之心' : '超梦'}胶囊 (拖动或点击旋转)`
                    : '胶囊转轮 (拖动或点击旋转)'
                : '退弹按钮 (点击卸下配件)'}
          </div>
        )}
      </div>

      <div className="panel-action-stack">
        {!isNox && (
          <button
            type="button"
            className={`action-btn ${dualmare || phase === 'inserted' ? 'highlight' : ''}`}
            onClick={dualmare ? onPressTop : onPressLever}
          >
            <HandMetal size={16} />
            <span>
              {dualmare ? topLabel : activeCapsem
                ? `按压触发杆 (Lever)${leverPressCount > 0 ? ` · 已按 ${leverPressCount} 次` : ''}`
                : '空按触发杆 (未插胶囊)'}
            </span>
            {!dualmare && <kbd>L</kbd>}
          </button>
        )}

        <button
          type="button"
          className={`action-btn ${
            isNox || (!dualmare && (phase === 'henshin_ready' || phase === 'finisher_ready' || phase === 'super_finisher_ready'))
              ? 'highlight'
              : ''
          }`}
          disabled={!activeCapsem || (dualmare && phase !== 'transformed')}
          onClick={onSpinCapsem}
        >
          <Disc3 size={16} />
          <span>
            {dualmare ? '旋转风扇 · 能力技' : isNox
              ? phase === 'inserted'
                ? '旋转驱动器 (180°) · 变身待机'
                : phase === 'henshin_ready'
                  ? '继续旋转 (360°) · 发动变身!'
                  : phase === 'finisher_ready'
                    ? '继续旋转 (360°) · 发动必杀!'
                    : '旋转驱动器 (180°) · 必杀待机'
              : phase === 'henshin_ready'
                ? '旋转胶囊 · 发动变身!'
                : phase === 'finisher_ready'
                  ? '旋转胶囊 · 发动必杀!'
                  : phase === 'super_finisher_ready'
                    ? '旋转胶囊 · 发动超必杀!'
                    : '旋转胶囊 (Spin / 能力技)'}
          </span>
          <kbd>Space</kbd>
        </button>

        {isNox && phase === 'transformed' && (
          <button
            type="button"
            className="action-btn"
            onClick={onPressTop}
          >
            <Sparkles size={16} />
            <span>{isMidnight ? '双陀螺能力技 (Skill)' : '胶囊能力技 (Skill)'}</span>
          </button>
        )}

        <button
          type="button"
          className="action-btn subtle"
          disabled={!activeCapsem}
          onClick={onReleaseCapsem}
        >
          <ArrowUpFromLine size={16} />
          <span>
            {isExdreamBelt
              ? `卸下${activeCapsem.id === 'agent' ? '特工胶囊' : activeCapsem.id === 'heart_of_impact' ? '冲击之心胶囊' : '超梦配件'} (Release)`
              : '卸下胶囊 (Release)'}
          </span>
          <kbd>R</kbd>
        </button>
      </div>
    </aside>
  );
};
