import React, { useState } from 'react';
import { Disc3, Lock, Sparkles, X } from 'lucide-react';
import { getCapsemThumbnailUrl } from '../three/capsemTextures';
import type { CapsemItem } from '../types/driver';

interface CapsemInspectorModalProps {
  capsem: CapsemItem | null;
  locked?: boolean;
  onClose: () => void;
  onInsert: (capsem: CapsemItem) => void;
}

export const CapsemInspectorModal: React.FC<CapsemInspectorModalProps> = ({
  capsem,
  locked = false,
  onClose,
  onInsert,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, foilX: 50, foilY: 50 });
  const [flipped, setFlipped] = useState(false);

  if (!capsem) return null;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - ny) * 24,
      ry: (nx - 0.5) * 28,
      foilX: nx * 100,
      foilY: ny * 100,
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="modal-card inspector-modal"
        style={{ ['--accent' as string]: capsem.ledColor }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="modal-kicker">{capsem.code} · {capsem.categoryLabelZh}</span>
            <h3>{capsem.nameZh}</h3>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="inspector-body">
          {/* Interactive 3D tilt + holographic foil sweep */}
          <div
            className={`inspector-stage ${flipped ? 'flipped' : ''}`}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setTilt({ rx: 0, ry: 0, foilX: 50, foilY: 50 })}
            onClick={() => setFlipped((f) => !f)}
            title="拖动倾斜反光 · 点击翻转查看胶囊规格背面"
          >
            <div
              className="inspector-card-3d"
              style={{
                transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry + (flipped ? 180 : 0)}deg)`,
              }}
            >
              <div className="inspector-face front">
                <img src={getCapsemThumbnailUrl(capsem)} alt={capsem.nameZh} draggable={false} />
                <div
                  className="holo-foil"
                  style={{
                    background: `radial-gradient(circle at ${tilt.foilX}% ${tilt.foilY}%, rgba(255,255,255,0.55), ${capsem.accentColor}44 38%, transparent 70%)`,
                  }}
                />
                <div className="inspector-front-caption">
                  <strong>{capsem.formNameZh}</strong>
                  <span>{capsem.formNameEn}</span>
                </div>
              </div>

              <div className="inspector-face back">
                <div className="spec-title">CODE HARDWARE SPEC</div>
                <div className="spec-row">
                  <span>胶囊编号</span>
                  <strong>{capsem.code}</strong>
                </div>
                <div className="spec-row">
                  <span>变身唱名</span>
                  <strong>{capsem.callouts.henshin}</strong>
                </div>
                <div className="spec-row">
                  <span>必杀技</span>
                  <strong>{capsem.callouts.finisher}</strong>
                </div>
                {capsem.callouts.superFinisher && (
                  <div className="spec-row">
                    <span>超必杀</span>
                    <strong>{capsem.callouts.superFinisher}</strong>
                  </div>
                )}
              </div>
            </div>
          </div>

          <p className="inspector-desc">{capsem.descriptionZh}</p>

          <div className="inspector-actions">
            <button type="button" className="modal-btn secondary" onClick={() => setFlipped((f) => !f)}>
              <Disc3 size={15} />
              <span>{flipped ? '翻回正面' : '翻转查看声光档案'}</span>
            </button>
            <button
              type="button"
              className="modal-btn primary"
              onClick={() => {
                onInsert(capsem);
                onClose();
              }}
            >
              {locked ? <Lock size={15} /> : <Sparkles size={15} />}
              <span>
                {locked
                  ? '关注作者解锁装填'
                  : capsem.modelType === 'exdream'
                    ? (capsem.id === 'agent'
                      ? '装填特工胶囊'
                      : capsem.id === 'heart_of_impact'
                      ? '装填冲击之心胶囊'
                      : '切换超梦驱动器形态')
                    : capsem.modelType === 'dualmare'
                      ? '装备翼装配件'
                      : '装填此胶囊'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
