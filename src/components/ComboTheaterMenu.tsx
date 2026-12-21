import React from 'react';
import { Clapperboard, Play, X } from 'lucide-react';
import { COMBO_SCRIPTS } from '../data/capsems';
import type { ComboScript } from '../types/driver';

interface ComboTheaterMenuProps {
  open: boolean;
  onClose: () => void;
  onRunCombo: (script: ComboScript) => void;
}

export const ComboTheaterMenu: React.FC<ComboTheaterMenuProps> = ({
  open,
  onClose,
  onRunCombo,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card combo-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="modal-kicker">ONE-CLICK SHOWCASE</span>
            <h3>
              <Clapperboard size={18} /> 一键经典变身剧场
            </h3>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <p className="modal-lead">
          自动按 TV 官方节奏编排装填胶囊、按压触发杆、旋转变身、自动电影运镜与必杀演武，适合直接录屏展示。
        </p>

        <div className="combo-list">
          {COMBO_SCRIPTS.map((script) => (
            <button
              key={script.id}
              type="button"
              className="combo-item"
              style={{ ['--combo-accent' as string]: script.accentColor }}
              onClick={() => {
                onRunCombo(script);
                onClose();
              }}
            >
              <div className="combo-item-text">
                <strong>{script.titleZh}</strong>
                <span>{script.subtitleZh}</span>
              </div>
              <span className="combo-play-pill">
                <Play size={14} /> 播放
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
