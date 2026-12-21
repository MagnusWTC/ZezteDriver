import React from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutHelpModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: { keys: string[]; desc: string }[] = [
  { keys: ['1', '2', '3', '4'], desc: '快速装填四系基础胶囊（冲击 / 激流 / 恢复 / 奇迹）' },
  { keys: ['Q', 'E'], desc: '切换上一枚 / 下一枚 Capsem 胶囊' },
  { keys: ['L'], desc: '按压触发杆（1次觉醒待机 · 3次必杀 · 4次超必杀）' },
  { keys: ['Space', 'Enter'], desc: '旋转中央胶囊（变身 / 能力技 / 发动必杀）' },
  { keys: ['R', 'Backspace'], desc: '退弹胶囊 · 解除变身' },
  { keys: ['V'], desc: '切换腰带姿态（斜跨胸戴 ↔ 水平展示）' },
  { keys: ['?'], desc: '打开 / 关闭快捷键一览' },
];

export const ShortcutHelpModal: React.FC<ShortcutHelpModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="快捷键一览">
      <div className="modal-card shortcut-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="modal-kicker">CODE TACTICAL CONTROLS</span>
            <h3>
              <Keyboard size={18} /> 键盘快捷键一览
            </h3>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="shortcut-list">
          {SHORTCUTS.map((item) => (
            <div key={item.desc} className="shortcut-row">
              <div className="shortcut-keys">
                {item.keys.map((k) => (
                  <kbd key={k} className="shortcut-kbd">
                    {k}
                  </kbd>
                ))}
              </div>
              <span className="shortcut-desc">{item.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
