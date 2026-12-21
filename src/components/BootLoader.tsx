import React, { useEffect, useState } from 'react';
import { Play, Power, Volume2 } from 'lucide-react';
import { type AudioPreloadProgress, soundEngine } from '../audio/soundEngine';

interface BootLoaderProps {
  onLaunch: (withBgm: boolean) => void;
}

export const BootLoader: React.FC<BootLoaderProps> = ({ onLaunch }) => {
  const [progress, setProgress] = useState<AudioPreloadProgress>({
    loaded: 0,
    total: 1,
    percent: 0,
    installedCount: 0,
    expectedCount: 44,
    statusText: '正在初始化 CODE 驱动器核心与 9-LED 渲染管线...',
  });
  const [ready, setReady] = useState(false);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    let active = true;
    void soundEngine.preloadCoreAssets((p) => {
      if (active) setProgress(p);
    }).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleStart = async (withBgm: boolean) => {
    if (!ready || launching) return;
    setLaunching(true);
    await soundEngine.unlockAndWarmup();
    onLaunch(withBgm);
  };

  return (
    <div className="boot-overlay" role="dialog" aria-modal="true" aria-label="DX Zeztz Driver 启动界面">
      <div className="boot-card">
        <div className="boot-badge">CODE // AGENT SEVEN HARDWARE</div>

        <div className="boot-emblem" aria-hidden="true">
          <div className="boot-ring outer" />
          <div className="boot-ring inner" />
          <div className="boot-core-dot" />
        </div>

        <h1 className="boot-title">DX ZEZTZ DRIVER</h1>
        <p className="boot-subtitle">假面骑士泽兹 3D 变身腰带 · 9-LED 超发光模拟器</p>

        {/* 9-LED visual preload indicator */}
        <div className="boot-led-strip" aria-hidden="true">
          {Array.from({ length: 9 }).map((_, idx) => {
            const threshold = ((idx + 1) / 9) * 100;
            const lit = progress.percent >= threshold || ready;
            return <span key={idx} className={`boot-led-dot ${lit ? 'lit' : ''} ${idx === 4 ? 'center' : ''}`} />;
          })}
        </div>

        <div className="boot-progress-row">
          <span>{progress.statusText}</span>
          <strong>{ready ? '100% READY' : `${progress.percent}%`}</strong>
        </div>

        <div className="boot-audio-note">
          <Volume2 size={14} />
          {progress.installedCount > 0 ? (
            <span>
              已识别 <strong>{progress.installedCount}</strong>/{progress.expectedCount} 个 DX 原声音轨（双层零延迟预载就绪）
            </span>
          ) : (
            <span>
              严格原声模式：0/{progress.expectedCount} 音轨（将 DX 原声放入 <code>public/sounds/</code> 并运行 <code>npm run sync-sounds</code> 即可自动发声）
            </span>
          )}
        </div>

        <div className="boot-actions">
          <button
            type="button"
            className="boot-btn primary"
            disabled={!ready || launching}
            onClick={() => void handleStart(false)}
          >
            <Power size={18} />
            <span>{launching ? '启动中...' : 'LAUNCH DRIVER · 启动变身器'}</span>
          </button>

          <button
            type="button"
            className="boot-btn secondary"
            disabled={!ready || launching}
            onClick={() => void handleStart(true)}
          >
            <Play size={16} />
            <span>LAUNCH + PLAY VISIONS</span>
          </button>
        </div>

        <p className="boot-hint">
          提示：点击 3D 触发杆按压蓄能，直接横向拖动 3D 胶囊或点击旋转按钮触发变身与必杀
        </p>
      </div>
    </div>
  );
};
