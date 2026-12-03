import { SCENE_PALETTES } from '../sceneSettings';
import type { SceneSettings } from '../sceneSettings';
import type { PhotoPickMode } from '../types/tree';

export default function SceneDock({
  settings,
  collapsed,
  tourActive,
  onToggleCollapse,
  onToggleTour,
  onReplayOpening,
  onChange,
  onReset,
  onRandomize,
  onExport,
}: {
  settings: SceneSettings;
  collapsed: boolean;
  tourActive: boolean;
  onToggleCollapse: () => void;
  onToggleTour: () => void;
  onReplayOpening: () => void;
  onChange: <K extends keyof SceneSettings>(key: K, value: SceneSettings[K]) => void;
  onReset: () => void;
  onRandomize: () => void;
  onExport: () => void;
}) {
  const themes = ['aurora', 'emerald', 'winter', 'crimson'] as const;

  if (collapsed) {
    return (
      <div className="scene-dock-pill">
        <button type="button" className="dock-pill-button" onClick={onToggleCollapse}>
          展开调校
        </button>
        <button
          type="button"
          className={`dock-pill-button${tourActive ? ' is-active' : ''}`}
          onClick={onToggleTour}
        >
          {tourActive ? '巡游中' : '巡游'}
        </button>
        <button type="button" className="dock-pill-button" onClick={onReplayOpening}>
          重播开场
        </button>
      </div>
    );
  }

  return (
    <aside className="scene-dock" aria-label="场景调校">
      <div className="scene-dock-header">
        <strong>场景调校</strong>
        <button type="button" className="dock-collapse-btn" onClick={onToggleCollapse}>
          收起
        </button>
      </div>
      <div className="dock-field">
        <span className="dock-label">主题</span>
        <div className="dock-themes">
          {themes.map((theme) => (
            <button
              key={theme}
              type="button"
              className={`dock-theme${settings.theme === theme ? ' is-active' : ''}`}
              onClick={() => onChange('theme', theme)}
            >
              {SCENE_PALETTES[theme].label}
            </button>
          ))}
        </div>
      </div>
      <label className="dock-field">
        <span className="dock-label">画质</span>
        <select
          className="dock-select"
          value={settings.quality}
          onChange={(event) => onChange('quality', event.target.value as SceneSettings['quality'])}
        >
          <option value="low">轻量</option>
          <option value="balanced">均衡</option>
          <option value="high">高画质</option>
        </select>
      </label>
      <label className="dock-field">
        <span className="dock-label">抓图方式</span>
        <select
          className="dock-select"
          value={settings.photoPickMode}
          onChange={(event) => onChange('photoPickMode', event.target.value as PhotoPickMode)}
        >
          <option value="shuffle">随机盲盒</option>
          <option value="nearest">正前方抓拍</option>
          <option value="sequence">顺序轮播</option>
        </select>
      </label>
      <label className="dock-field">
        <span className="dock-label">
          旋转速度 <em>{settings.rotationSpeed.toFixed(2)}</em>
        </span>
        <input
          className="dock-range"
          type="range"
          min={0.1}
          max={2}
          step={0.05}
          value={settings.rotationSpeed}
          onChange={(event) => onChange('rotationSpeed', Number(event.target.value))}
        />
      </label>
      <label className="dock-field">
        <span className="dock-label">
          雪量 <em>{Math.round(settings.snow * 100)}%</em>
        </span>
        <input
          className="dock-range"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={settings.snow}
          onChange={(event) => onChange('snow', Number(event.target.value))}
        />
      </label>
      <label className="dock-field">
        <span className="dock-label">
          辉光 <em>{settings.bloom.toFixed(2)}</em>
        </span>
        <input
          className="dock-range"
          type="range"
          min={0.2}
          max={3}
          step={0.05}
          value={settings.bloom}
          onChange={(event) => onChange('bloom', Number(event.target.value))}
        />
      </label>
      <div className="dock-field dock-row">
        <span className="dock-label">自动旋转</span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.autoRotate}
          className={`dock-toggle${settings.autoRotate ? ' is-on' : ''}`}
          onClick={() => onChange('autoRotate', !settings.autoRotate)}
        >
          <span />
        </button>
      </div>
      <div className="dock-field dock-row">
        <span className="dock-label">手势控制</span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.gestures}
          className={`dock-toggle${settings.gestures ? ' is-on' : ''}`}
          onClick={() => onChange('gestures', !settings.gestures)}
        >
          <span />
        </button>
      </div>
      {settings.gestures && (
        <label className="dock-field">
          <span className="dock-label">
            手势灵敏度 <em>{settings.gestureSensitivity.toFixed(2)}×</em>
          </span>
          <input
            className="dock-range"
            type="range"
            min={0.3}
            max={1.5}
            step={0.05}
            value={settings.gestureSensitivity}
            onChange={(event) => onChange('gestureSensitivity', Number(event.target.value))}
          />
        </label>
      )}
      <div className="dock-field dock-row">
        <span className="dock-label">代码氛围</span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.codeBackdrop}
          className={`dock-toggle${settings.codeBackdrop ? ' is-on' : ''}`}
          onClick={() => onChange('codeBackdrop', !settings.codeBackdrop)}
        >
          <span />
        </button>
      </div>
      <div className="dock-field dock-row">
        <span className="dock-label">回忆巡游</span>
        <button
          type="button"
          role="switch"
          aria-checked={tourActive}
          className={`dock-toggle${tourActive ? ' is-on' : ''}`}
          onClick={onToggleTour}
        >
          <span />
        </button>
      </div>
      <div className="dock-actions">
        <button type="button" className="dock-button" onClick={onReset}>
          重置
        </button>
        <button type="button" className="dock-button" onClick={onRandomize}>
          随机
        </button>
        <button type="button" className="dock-button" onClick={onExport}>
          截图
        </button>
        <button type="button" className="dock-button" onClick={onReplayOpening}>
          重播开场
        </button>
      </div>
    </aside>
  );
}
