import { useId } from 'react';
import {
  QUALITY_COUNTS,
  SCENE_PALETTES,
  type BlessingConfig,
  type QualityId,
  type SceneSettings,
  type ThemeId,
} from './sceneSettings';
import type { PhotoPickMode } from './types/tree';

type SettingsPanelProps = {
  settings: SceneSettings;
  blessing: BlessingConfig;
  photoCount: number;
  musicName: string;
  musicStatus: string;
  isMusicPlaying: boolean;
  musicVolume: number;
  shareStatus: string;
  onSettingsChange: (patch: Partial<SceneSettings>) => void;
  onBlessingChange: (patch: Partial<BlessingConfig>) => void;
  onClose: () => void;
  onMusicFile: (file: File) => void;
  onToggleMusic: () => void;
  onClearMusic: () => void;
  onMusicVolumeChange: (volume: number) => void;
  onPreviewBlessing: () => void;
  onShare: () => void;
  onOpenPhotos: () => void;
  onOpenFolderPhotos: () => void;
  onRestoreSamples: () => void;
  photoSourceKind: 'uploaded' | 'memories' | 'sample' | 'asset';
  totalActivePhotos: number;
};

const RangeField = ({
  label,
  value,
  min,
  max,
  step,
  display,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) => {
  const id = useId();
  return (
    <div className="range-field">
      <div className="field-heading">
        <label htmlFor={id}>{label}</label>
        <span>{display}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
      />
    </div>
  );
};

const ToggleField = ({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <div className="toggle-field">
    <div>
      <span className="field-label">{label}</span>
      <small>{description}</small>
    </div>
    <button
      type="button"
      className={`toggle-switch${checked ? ' is-on' : ''}`}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  </div>
);

export default function SettingsPanel({
  settings,
  blessing,
  photoCount,
  musicName,
  musicStatus,
  isMusicPlaying,
  musicVolume,
  shareStatus,
  onSettingsChange,
  onBlessingChange,
  onClose,
  onMusicFile,
  onToggleMusic,
  onClearMusic,
  onMusicVolumeChange,
  onPreviewBlessing,
  onShare,
  onOpenPhotos,
  onOpenFolderPhotos,
  onRestoreSamples,
  photoSourceKind,
  totalActivePhotos,
}: SettingsPanelProps) {
  return (
    <div
      className="settings-backdrop"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose();
      }}
    >
      <aside className="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="settings-header">
          <div>
            <span className="eyebrow">打造你的圣诞树</span>
            <h2 id="settings-title">圣诞树设置</h2>
          </div>
          <button type="button" className="close-button" aria-label="关闭设置" onClick={onClose}>
            ×
          </button>
        </header>

        <div className="settings-scroll">
          <section className="settings-section">
            <h3>场景</h3>
            <div className="theme-grid" aria-label="主题">
              {(Object.keys(SCENE_PALETTES) as ThemeId[]).map((themeId) => {
                const palette = SCENE_PALETTES[themeId];
                const selected = settings.theme === themeId;
                return (
                  <button
                    type="button"
                    key={themeId}
                    className={`theme-option${selected ? ' is-selected' : ''}`}
                    aria-pressed={selected}
                    onClick={() => onSettingsChange({ theme: themeId })}
                  >
                    <span className="theme-swatches">
                      <i style={{ background: palette.foliage }} />
                      <i style={{ background: palette.gold }} />
                      <i style={{ background: palette.accent }} />
                    </span>
                    <span>{palette.label}</span>
                  </button>
                );
              })}
            </div>

            <label className="select-field">
              <span className="field-label">画质</span>
              <select
                value={settings.quality}
                onChange={(event) =>
                  onSettingsChange({ quality: event.currentTarget.value as QualityId })
                }
              >
                <option value="low">轻量 · {QUALITY_COUNTS.low.foliage / 1000}K 粒子</option>
                <option value="balanced">均衡 · {QUALITY_COUNTS.balanced.foliage / 1000}K 粒子</option>
                <option value="high">高画质 · {QUALITY_COUNTS.high.foliage / 1000}K 粒子</option>
              </select>
            </label>

            <label className="select-field">
              <span className="field-label">捏合抓图方式</span>
              <select
                value={settings.photoPickMode}
                onChange={(event) =>
                  onSettingsChange({ photoPickMode: event.currentTarget.value as PhotoPickMode })
                }
              >
                <option value="shuffle">随机盲盒（不重复洗牌）</option>
                <option value="nearest">正前方抓拍（跟随旋转视角）</option>
                <option value="sequence">顺序轮播（第 1 张起）</option>
              </select>
            </label>

            <RangeField
              label="自动旋转速度"
              min={0.1}
              max={2}
              step={0.1}
              value={settings.rotationSpeed}
              display={`${settings.rotationSpeed.toFixed(1)}×`}
              disabled={!settings.autoRotate}
              onChange={(rotationSpeed) => onSettingsChange({ rotationSpeed })}
            />
            <ToggleField
              label="缓慢旋转"
              description="让聚合后的圣诞树缓缓转动。"
              checked={settings.autoRotate}
              onChange={(autoRotate) => onSettingsChange({ autoRotate })}
            />
            <RangeField
              label="雪量"
              min={0}
              max={1}
              step={0.05}
              value={settings.snow}
              display={`${Math.round(settings.snow * 100)}%`}
              onChange={(snow) => onSettingsChange({ snow })}
            />
            <RangeField
              label="金色辉光"
              min={0.2}
              max={3}
              step={0.1}
              value={settings.bloom}
              display={`${settings.bloom.toFixed(1)}×`}
              onChange={(bloom) => onSettingsChange({ bloom })}
            />
            <ToggleField
              label="手势控制"
              description="摄像头与本地 AI 仅在此设备处理。"
              checked={settings.gestures}
              onChange={(gestures) => onSettingsChange({ gestures })}
            />
            <RangeField
              label="手势旋转灵敏度"
              min={0.3}
              max={1.5}
              step={0.05}
              value={settings.gestureSensitivity}
              display={`${settings.gestureSensitivity.toFixed(2)}×`}
              disabled={!settings.gestures}
              onChange={(gestureSensitivity) => onSettingsChange({ gestureSensitivity })}
            />
            <ToggleField
              label="左侧代码氛围"
              description="在画面左侧呈现微弱极光星尘代码诗行。"
              checked={settings.codeBackdrop}
              onChange={(codeBackdrop) => onSettingsChange({ codeBackdrop })}
            />
          </section>

          <section className="settings-section">
            <h3>音乐盒</h3>
            <input
              id="music-file-input"
              className="visually-hidden"
              type="file"
              accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4,audio/aac,audio/flac,.mp3,.wav,.ogg,.m4a,.aac,.flac"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) onMusicFile(file);
                event.currentTarget.value = '';
              }}
            />
            <div className="music-track">
              <div>
                <span className="field-label">当前曲目</span>
                <strong title={musicName}>{musicName || '尚未加载音频'}</strong>
              </div>
              <button type="button" className="small-button" onClick={() => document.getElementById('music-file-input')?.click()}>
                加载音频
              </button>
            </div>
            <div className="music-controls">
              <button
                type="button"
                className="music-play"
                disabled={!musicName}
                onClick={onToggleMusic}
                aria-label={isMusicPlaying ? '暂停音乐' : '播放音乐'}
              >
                {isMusicPlaying ? '暂停' : '播放'}
              </button>
              <input
                type="range"
                aria-label="音乐音量"
                min={0}
                max={1}
                step={0.05}
                value={musicVolume}
                disabled={!musicName}
                onChange={(event) => onMusicVolumeChange(Number(event.currentTarget.value))}
              />
              <button type="button" className="text-button" disabled={!musicName} onClick={onClearMusic}>
                移除
              </button>
            </div>
            <p className="settings-status" aria-live="polite">
              {musicStatus || '音频保存在本地，单首最大 20 MB。'}
            </p>
          </section>

          <section className="settings-section">
            <h3>祝福</h3>
            <label className="text-field">
              <span className="field-label">收件人</span>
              <input
                value={blessing.recipient}
                maxLength={40}
                placeholder="输入一个特别的人"
                onChange={(event) => onBlessingChange({ recipient: event.currentTarget.value })}
              />
            </label>
            <label className="text-field">
              <span className="field-label">祝福语</span>
              <textarea
                value={blessing.message}
                maxLength={240}
                rows={4}
                placeholder="写下你的圣诞祝福..."
                onChange={(event) => onBlessingChange({ message: event.currentTarget.value })}
              />
              <small>{blessing.message.length}/240</small>
            </label>
            <div className="button-pair">
              <button type="button" className="small-button" onClick={onPreviewBlessing}>
                预览
              </button>
              <button type="button" className="small-button" onClick={onShare}>
                复制分享链接
              </button>
            </div>
            {shareStatus && (
              <p className="settings-status" aria-live="polite">
                {shareStatus}
              </p>
            )}
          </section>

          <section className="settings-section">
            <h3>回忆照片</h3>
            <p className="section-copy">
              {photoCount > 0
                ? `已在当前浏览器保存 ${photoCount} 张个人照片（仅本地保存）。`
                : photoSourceKind === 'memories'
                  ? `已加载本地私有回忆库（${totalActivePhotos} 张，已被 .gitignore 保护隔离）。`
                  : `正在使用内置开源示例卡片（${totalActivePhotos} 张）。可拖拽图片到窗口，或用 npm run import:photos 导入大相册。`}
            </p>
            <div className="button-pair">
              <button type="button" className="small-button" onClick={onOpenPhotos}>
                选择照片
              </button>
              <button type="button" className="small-button" onClick={onOpenFolderPhotos}>
                导入文件夹
              </button>
            </div>
            <div className="button-pair">
              <button type="button" className="small-button" disabled={photoCount === 0} onClick={onRestoreSamples}>
                恢复默认相册
              </button>
            </div>
          </section>
        </div>

        <footer className="settings-footer">设置会自动保存在此设备</footer>
      </aside>
    </div>
  );
}
