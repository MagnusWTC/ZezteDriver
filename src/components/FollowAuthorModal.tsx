import { CAPSEMS } from '../data/capsems';
import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Lock, RefreshCw, Sparkles, UserPlus, X } from 'lucide-react';
import {
  type FollowGateResult,
  openBilibiliAuthorSpace,
} from '../utils/bilibiliToy';

interface FollowAuthorModalProps {
  open: boolean;
  gate: FollowGateResult;
  targetLabel?: string;
  onClose: () => void;
  onRecheck: () => Promise<FollowGateResult>;
}

export const FollowAuthorModal: React.FC<FollowAuthorModalProps> = ({
  open,
  gate,
  targetLabel,
  onClose,
  onRecheck,
}) => {
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        void onRecheck();
      }
    };
    const handleFocus = () => {
      void onRecheck();
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleFocus);
    };
  }, [open, onRecheck]);

  if (!open) return null;

  const isUnlocked = gate.status === 'unlocked' || gate.status === 'bypassed';

  const handleGoFollow = () => {
    void openBilibiliAuthorSpace(gate.authorMid);
  };

  const handleManualRecheck = async () => {
    if (checking) return;
    setChecking(true);
    try {
      await onRecheck();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="关注作者解锁全部形态">
      <div className="modal-card follow-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="modal-kicker">BILIBILI TOY · 粉丝专属解锁</span>
            <h3>
              {isUnlocked ? <CheckCircle2 size={18} /> : <Lock size={18} />}
              <span>{isUnlocked ? '已解锁全部形态！' : `关注作者解锁全部 ${CAPSEMS.length} 种形态`}</span>
            </h3>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="follow-modal-body">
          {targetLabel && (
            <div className="follow-target-pill">
              <Sparkles size={13} />
              <span>即将解锁：{targetLabel}</span>
            </div>
          )}

          <div className="follow-author-card">
            {gate.authorFace ? (
              <img src={gate.authorFace} alt={gate.authorName} className="follow-author-avatar" />
            ) : (
              <div className="follow-author-avatar fallback" aria-hidden="true">
                <UserPlus size={20} />
              </div>
            )}
            <div className="follow-author-meta">
              <strong>{gate.authorName}</strong>
              <span>B站 UP 主 · UID {gate.authorMid}</span>
            </div>
          </div>

          <p className="follow-modal-desc">
            当前可免费完整试玩基础形态 <strong>「物理冲击形态（冲击胶囊 CP-01）」</strong>。
            关注 UP 主 <strong>{gate.authorName}</strong> 后返回此页面，将自动解锁全部{' '}
            <strong>{CAPSEMS.length} 款胶囊形态</strong>（含强化、最终极梦、暗黑敌役及全套变身剧场）！
          </p>

          {gate.message && (
            <div className={`follow-status-banner ${gate.status}`}>
              <span>{gate.message}</span>
            </div>
          )}

          <div className="follow-modal-actions">
            <button type="button" className="modal-btn primary follow-cta-btn" onClick={handleGoFollow}>
              <ExternalLink size={15} />
              <span>前往 B 站关注 {gate.authorName}</span>
            </button>

            <button
              type="button"
              className="modal-btn secondary"
              disabled={checking || gate.status === 'checking'}
              onClick={() => void handleManualRecheck()}
            >
              <RefreshCw size={15} className={checking || gate.status === 'checking' ? 'spin-icon' : ''} />
              <span>{checking || gate.status === 'checking' ? '正在验证关注状态...' : '我已关注，刷新解锁'}</span>
            </button>

            <button type="button" className="follow-dismiss-link" onClick={onClose}>
              暂不关注，继续试玩基础形态（物理冲击）
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
