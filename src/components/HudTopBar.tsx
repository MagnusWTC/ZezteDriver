import React, { useEffect, useRef, useState } from 'react';
import {
  Clapperboard,
  Compass,
  Film,
  Gauge,
  Keyboard,
  Lock,
  MessageSquare,
  MessageSquareOff,
  Music,
  RotateCw,
  SlidersHorizontal,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { BeltOrientation, CameraPreset, QualityTier } from '../types/driver';

const QUALITY_LABELS: Record<QualityTier, string> = {
  eco: '省电',
  standard: '标准',
  ultra: '极致',
};

interface HudTopBarProps {
  isCompact: boolean;
  orientation: BeltOrientation;
  onToggleOrientation: () => void;
  isLandscapeMode: boolean;
  onToggleLandscape: () => void;
  qualityTier: QualityTier;
  onCycleQuality: () => void;
  cinematicEnabled: boolean;
  onToggleCinematic: () => void;
  cameraLocked: boolean;
  onToggleCameraLock: () => void;
  hintsEnabled: boolean;
  onToggleHints: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onOpenCombo: () => void;
  onOpenAudioHub: () => void;
  onOpenShortcuts: () => void;
  muted: boolean;
  onToggleMute: () => void;
  audioCoverage: { installed: number; expected: number };
  comboRunning: boolean;
  onStopCombo: () => void;
}

export const HudTopBar: React.FC<HudTopBarProps> = ({
  isCompact,
  orientation,
  onToggleOrientation,
  isLandscapeMode,
  onToggleLandscape,
  qualityTier,
  onCycleQuality,
  cinematicEnabled,
  onToggleCinematic,
  cameraLocked,
  onToggleCameraLock,
  hintsEnabled,
  onToggleHints,
  onCameraPreset,
  onOpenCombo,
  onOpenAudioHub,
  onOpenShortcuts,
  muted,
  onToggleMute,
  audioCoverage,
  comboRunning,
  onStopCombo,
}) => {
  const [toolsOpen, setToolsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toolsOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleClickOutside);
    return () => window.removeEventListener('pointerdown', handleClickOutside);
  }, [toolsOpen]);

  return (
    <header className={`hud-topbar ${isCompact ? 'compact' : 'desktop'}`}>
      <div className="hud-topbar-inner">
        {/* Left: Brand & Orientation Switcher */}
        <div className="hud-capsule brand-capsule">
          <span className="brand-dot" />
          <span className="brand-title">DX ZEZTZ</span>
          <button
            type="button"
            className="hud-chip"
            onClick={onToggleOrientation}
            title="切换胸戴斜跨角度 / 水平展示角度"
          >
            <Compass size={13} />
            <span>
              {isCompact
                ? orientation === 'diagonal'
                  ? '斜跨'
                  : '水平'
                : orientation === 'diagonal'
                  ? '斜跨胸戴'
                  : '水平展示'}
            </span>
          </button>
        </div>

        {/* Desktop Single-Row Controls (fits cleanly on 1280x800 without wrapping) */}
        {!isCompact ? (
          <div className="hud-desktop-group">
            <div className="hud-capsule">
              <button type="button" className="hud-chip" onClick={() => onCameraPreset('front')}>
                正面
              </button>
              <button type="button" className="hud-chip" onClick={() => onCameraPreset('angle45')}>
                45°
              </button>
              <button type="button" className="hud-chip" onClick={() => onCameraPreset('closeup')}>
                特写
              </button>
              <button
                type="button"
                className={`hud-chip ${cinematicEnabled ? 'active' : ''}`}
                onClick={onToggleCinematic}
                title="自动电影运镜（拖动视角即刻交还控制权）"
              >
                <Film size={14} />
                <span>运镜</span>
              </button>
              <button
                type="button"
                className={`hud-chip ${cameraLocked ? 'active' : ''}`}
                onClick={onToggleCameraLock}
                title={cameraLocked ? '解除视角锁定，恢复自由旋转缩放' : '锁定当前视角，防止操作腰带时误触旋转镜头'}
              >
                {cameraLocked ? <Lock size={13} /> : <Unlock size={13} />}
                <span>{cameraLocked ? '已锁定' : '锁视角'}</span>
              </button>
            </div>

            <div className="hud-capsule">
              {comboRunning ? (
                <button type="button" className="hud-chip danger" onClick={onStopCombo}>
                  <X size={14} />
                  <span>停止连招</span>
                </button>
              ) : (
                <button type="button" className="hud-chip" onClick={onOpenCombo}>
                  <Clapperboard size={14} />
                  <span>剧场</span>
                </button>
              )}
              <button type="button" className="hud-chip" onClick={onCycleQuality} title="切换渲染画质（省电/标准/极致）">
                <Gauge size={14} />
                <span>画质:{QUALITY_LABELS[qualityTier]}</span>
              </button>
              <button type="button" className="hud-chip" onClick={onOpenAudioHub}>
                <Music size={14} />
                <span>原声 {audioCoverage.installed}/{audioCoverage.expected}</span>
              </button>
              <button
                type="button"
                className={`hud-chip ${!hintsEnabled ? 'active' : ''}`}
                onClick={onToggleHints}
                title={hintsEnabled ? '关闭所有操作提示语与音效字幕' : '开启操作提示语与音效字幕'}
              >
                {hintsEnabled ? <MessageSquare size={14} /> : <MessageSquareOff size={14} />}
                <span>{hintsEnabled ? '提示' : '无提示'}</span>
              </button>
              <button
                type="button"
                className="hud-chip icon-only"
                onClick={onOpenShortcuts}
                title="快捷键一览 (?)"
                aria-label="快捷键一览"
              >
                <Keyboard size={15} />
              </button>
              <button
                type="button"
                className={`hud-chip icon-only ${muted ? 'danger' : ''}`}
                onClick={onToggleMute}
                aria-label={muted ? '取消静音' : '静音'}
              >
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            </div>
          </div>
        ) : (
          /* Compact / Mobile / Tablet Single Tools Popover Trigger */
          <div className="hud-compact-right" ref={popoverRef}>
            {comboRunning && (
              <button type="button" className="hud-chip danger" onClick={onStopCombo}>
                <X size={14} />
                <span>停止</span>
              </button>
            )}
            <button
              type="button"
              className={`hud-chip ${cameraLocked ? 'active' : ''}`}
              onClick={onToggleCameraLock}
              title={cameraLocked ? '解除视角锁定' : '锁定当前视角'}
            >
              {cameraLocked ? <Lock size={13} /> : <Unlock size={13} />}
              <span>{cameraLocked ? '已锁' : '锁视角'}</span>
            </button>
            <button
              type="button"
              className={`hud-chip ${isLandscapeMode ? 'active' : ''}`}
              onClick={onToggleLandscape}
              title="切换横屏/竖屏显示"
            >
              <RotateCw size={14} />
              <span>{isLandscapeMode ? '竖屏' : '横屏'}</span>
            </button>
            <button
              type="button"
              className={`hud-chip ${toolsOpen ? 'active' : ''}`}
              onClick={() => setToolsOpen((v) => !v)}
            >
              <SlidersHorizontal size={15} />
              <span>工具</span>
            </button>

            {toolsOpen && (
              <div className="tools-popover">
                <div className="tools-section-label">镜头预设</div>
                <div className="tools-grid-3">
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() => {
                      onCameraPreset('front');
                      setToolsOpen(false);
                    }}
                  >
                    正面
                  </button>
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() => {
                      onCameraPreset('angle45');
                      setToolsOpen(false);
                    }}
                  >
                    45°角
                  </button>
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() => {
                      onCameraPreset('closeup');
                      setToolsOpen(false);
                    }}
                  >
                    胶囊特写
                  </button>
                </div>

                <div className="tools-section-label">功能工具</div>
                <div className="tools-grid-2">
                  <button
                    type="button"
                    className={`tools-btn ${cameraLocked ? 'active' : ''}`}
                    onClick={onToggleCameraLock}
                  >
                    {cameraLocked ? <Lock size={14} /> : <Unlock size={14} />}
                    <span>锁定视角 {cameraLocked ? '开' : '关'}</span>
                  </button>
                  <button
                    type="button"
                    className={`tools-btn ${!hintsEnabled ? 'active' : ''}`}
                    onClick={onToggleHints}
                  >
                    {hintsEnabled ? <MessageSquare size={14} /> : <MessageSquareOff size={14} />}
                    <span>操作提示 {hintsEnabled ? '开' : '关'}</span>
                  </button>
                  <button
                    type="button"
                    className={`tools-btn ${cinematicEnabled ? 'active' : ''}`}
                    onClick={onToggleCinematic}
                  >
                    <Film size={14} />
                    <span>自动运镜 {cinematicEnabled ? '开' : '关'}</span>
                  </button>
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenCombo();
                    }}
                  >
                    <Clapperboard size={14} />
                    <span>一键剧场</span>
                  </button>
                  <button
                    type="button"
                    className={`tools-btn ${qualityTier === 'eco' ? 'active' : ''}`}
                    onClick={onCycleQuality}
                  >
                    <Gauge size={14} />
                    <span>画质：{QUALITY_LABELS[qualityTier]}</span>
                  </button>
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() => {
                      setToolsOpen(false);
                      onOpenAudioHub();
                    }}
                  >
                    <Music size={14} />
                    <span>台词 / BGM / 原声</span>
                  </button>
                </div>

                <button
                  type="button"
                  className={`tools-btn full ${muted ? 'danger' : ''}`}
                  onClick={onToggleMute}
                >
                  {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  <span>
                    {muted ? '已静音（点击恢复）' : `音效开启 (${audioCoverage.installed}/${audioCoverage.expected} 轨已载)`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
