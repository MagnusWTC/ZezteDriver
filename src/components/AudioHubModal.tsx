import React, { useState } from 'react';
import { CheckCircle2, CircleDashed, MessageSquareQuote, Music, Pause, Play, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ACTOR_QUOTES, BGM_TRACKS, getAllExpectedSoundSlots } from '../data/capsems';
import type { ActorQuote } from '../types/driver';

interface AudioHubModalProps {
  open: boolean;
  onClose: () => void;
  activeBgmId: string | null;
  onToggleBgm: (trackId: string) => void;
  onPlayQuote: (quote: ActorQuote) => void;
}

export const AudioHubModal: React.FC<AudioHubModalProps> = ({
  open,
  onClose,
  activeBgmId,
  onToggleBgm,
  onPlayQuote,
}) => {
  const [tab, setTab] = useState<'bgm' | 'quotes' | 'slots'>('bgm');

  if (!open) return null;

  const allSlots = getAllExpectedSoundSlots();
  const coverage = soundEngine.getCoverageStats();

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card audio-hub-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="modal-kicker">AUTHENTIC TV / DX AUDIO CENTER</span>
            <h3>
              <Music size={18} /> 原声中心
            </h3>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="hub-tabs">
          <button type="button" className={`hub-tab ${tab === 'bgm' ? 'active' : ''}`} onClick={() => setTab('bgm')}>
            <Music size={14} /> BGM
          </button>
          <button
            type="button"
            className={`hub-tab ${tab === 'quotes' ? 'active' : ''}`}
            onClick={() => setTab('quotes')}
          >
            <MessageSquareQuote size={14} /> 角色台词
          </button>
          <button
            type="button"
            className={`hub-tab ${tab === 'slots' ? 'active' : ''}`}
            onClick={() => setTab('slots')}
          >
            音轨清单 ({coverage.installed}/{coverage.expected})
          </button>
        </div>

        <div className="hub-body">
          {tab === 'bgm' && (
            <div className="hub-list">
              {BGM_TRACKS.map((track) => {
                const playing = activeBgmId === track.id;
                const installed = soundEngine.isSlotInstalled(track.audioFile);
                return (
                  <button
                    key={track.id}
                    type="button"
                    className={`hub-row-btn ${playing ? 'active' : ''}`}
                    onClick={() => onToggleBgm(track.id)}
                  >
                    <div>
                      <strong>
                        {track.titleZh}
                        {track.isDefault && <em className="tag-badge">推荐预载</em>}
                      </strong>
                      <span>
                        {track.titleJa} · {installed ? '原声就绪' : `待放入 public/sounds/${track.audioFile}`}
                      </span>
                    </div>
                    <span className="hub-action-pill">
                      {playing ? <Pause size={14} /> : <Play size={14} />}
                      {playing ? '停止' : '播放'}
                    </span>
                  </button>
                );
              })}
              <p className="hub-footnote">
                支持 BGM 智能闪避（触发变身唱名、必杀技与角色台词时 BGM 自动平滑压低至 30%，播完自动回升）。
              </p>
            </div>
          )}

          {tab === 'quotes' && (
            <div className="hub-list">
              {ACTOR_QUOTES.map((q) => {
                const installed = soundEngine.isSlotInstalled(q.audioFile);
                return (
                  <button
                    key={q.id}
                    type="button"
                    className="hub-row-btn"
                    onClick={() => onPlayQuote(q)}
                  >
                    <div>
                      <strong>{q.speaker} · {q.textZh}</strong>
                      <span>
                        {installed ? '原声就绪' : `待放入 ${q.audioFile}（点击可预览同步字幕）`}
                      </span>
                    </div>
                    <span className="hub-action-pill">
                      <Play size={14} /> 播放
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'slots' && (
            <div className="slots-wrap">
              <div className="slots-banner">
                严格遵守「100% TV/DX 原声、零 AI TTS / 零假合成音」策略。将音频放入 <code>public/sounds/</code> 后执行{' '}
                <code>npm run sync-sounds</code> 即可无刷新激活对应槽位。
              </div>
              <div className="slots-list">
                {allSlots.map((slot) => {
                  const ok = soundEngine.isSlotInstalled(slot.file);
                  return (
                    <div key={slot.file} className={`slot-item ${ok ? 'installed' : 'pending'}`}>
                      {ok ? <CheckCircle2 size={15} /> : <CircleDashed size={15} />}
                      <div className="slot-meta">
                        <code>{slot.file}</code>
                        <span>{slot.label}</span>
                      </div>
                      <span className="slot-state">{ok ? '已接入' : '待放入'}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
