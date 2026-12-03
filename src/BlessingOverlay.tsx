import type { CSSProperties } from 'react';

const snow = Array.from({ length: 24 }, (_, index) => ({
  left: `${(index * 37) % 100}%`,
  animationDelay: `${-(index % 8) * 0.9}s`,
  animationDuration: `${8 + (index % 5)}s`,
  width: `${2 + (index % 3)}px`,
  height: `${2 + (index % 3)}px`,
}));

export default function BlessingOverlay({
  recipient,
  message,
  onOpen,
  onClose,
}: {
  recipient: string;
  message: string;
  onOpen: () => void;
  onClose: () => void;
}) {
  return (
    <div className="blessing-overlay" role="dialog" aria-modal="true" aria-labelledby="blessing-title">
      <div className="blessing-snow" aria-hidden="true">
        {snow.map((flake, index) => (
          <i key={index} style={flake as CSSProperties} />
        ))}
      </div>
      <div className="blessing-glow" aria-hidden="true" />
      <div className="blessing-content">
        <span className="eyebrow">一份小小的圣诞魔法</span>
        <h1 id="blessing-title">
          圣诞
          <br />
          <em>快乐</em>
        </h1>
        <div className="blessing-divider" aria-hidden="true">
          <span />
          <i>*</i>
          <span />
        </div>
        <p className="blessing-recipient">致 {recipient}</p>
        <p className="blessing-message">{message}</p>
        <button type="button" className="blessing-open" onClick={onOpen} autoFocus>
          打开你的圣诞树
        </button>
        <button type="button" className="blessing-back" onClick={onClose}>
          返回圣诞树
        </button>
      </div>
      <span className="blessing-date">12 月 25 日 · 满怀爱意</span>
    </div>
  );
}
