import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, DragEventHandler, ErrorInfo, ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import * as THREE from 'three';
import { useAudioBeat } from './audio/useAudioBeat';
import BlessingOverlay from './BlessingOverlay';
import CodeBackdrop from './components/CodeBackdrop';
import PhotoFocusOverlay from './components/PhotoFocusOverlay';
import SceneDock from './components/SceneDock';
import { extractDateFromFilename, FALLBACK_ASSET_PHOTOS, KIT_CONFIG, loadKitPhotos } from './config/kitConfig';
import GestureController from './gesture/GestureController';
import { pickNextPhotoIndex } from './gesture/handTracking';
import { compressPhoto } from './photoCompression';
import {
  clearStoredPhotos,
  deleteStoredAudioTrack,
  deleteStoredPhoto,
  loadStoredAudioTrack,
  loadStoredPhotos,
  saveStoredAudioTrack,
  saveStoredPhoto,
} from './photoStorage';
import type { StoredAudioTrack, StoredPhoto } from './photoStorage';
import TreeExperience from './scene/TreeExperience';
import {
  DEFAULT_SETTINGS,
  QUALITY_COUNTS,
  QUALITY_DPR,
  SCENE_PALETTES,
  isThemeId,
  loadBlessing,
  loadMusicVolume,
  loadSceneSettings,
  normalizeBlessing,
  saveBlessing,
  saveMusicVolume,
  saveSceneSettings,
} from './sceneSettings';
import type { BlessingConfig, Dpr, SceneSettings } from './sceneSettings';
import SettingsPanel from './SettingsPanel';
import type { HandMotionInput, PhotoEntry, PhotoFocus, SceneState } from './types/tree';

const supportsWebGL = () => {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!context) return false;
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
};

class SceneErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('3D scene failed:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={sceneFallbackStyle}>
          <p>3D 场景加载失败</p>
          <span>请刷新重试，或换用支持 WebGL 的浏览器。</span>
          <button type="button" onClick={() => window.location.reload()}>
            重新加载
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const sceneFallbackStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 12,
  color: '#f5e6b8',
  background: '#000300',
  fontFamily: 'system-ui, sans-serif',
};

const LoadingOverlay = () => {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 20,
        display: 'grid',
        placeItems: 'center',
        background: '#000300',
        color: '#d4af37',
        fontFamily: 'system-ui, sans-serif',
        fontSize: 12,
        letterSpacing: 3,
        pointerEvents: 'none',
      }}
    >
      正在加载回忆 · {Math.round(progress)}%
    </div>
  );
};

const isImageCandidate = (file: File) =>
  !file.name.startsWith('.') &&
  (file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name));

export default function GrandTreeApp() {
  const [settings, setSettings] = useState<SceneSettings>(() => {
    const stored = loadSceneSettings();
    const theme = new URLSearchParams(window.location.search).get('theme');
    return isThemeId(theme) ? { ...stored, theme } : stored;
  });
  const [blessing, setBlessing] = useState<BlessingConfig>(() => {
    const stored = loadBlessing();
    const params = new URLSearchParams(window.location.search);
    return normalizeBlessing({
      recipient: params.get('to') ?? stored.recipient,
      message: params.get('message') ?? stored.message,
    });
  });
  const [showBlessing, setShowBlessing] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('blessing') === '1' || params.has('to') || params.has('message');
  });
  const [sceneState, setSceneState] = useState<SceneState>(() =>
    showBlessing ? 'CHAOS' : 'FORMED',
  );
  const [openingReplayKey, setOpeningReplayKey] = useState(0);
  const [skipOpening, setSkipOpening] = useState(false);
  const [openingTitleVisible, setOpeningTitleVisible] = useState(false);
  const [aiStatus, setAiStatus] = useState('初始化中...');
  const [debugMode, setDebugMode] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(true);
  const [tourActive, setTourActive] = useState(false);
  const [dpr, setDpr] = useState<Dpr>(() => QUALITY_DPR[settings.quality]);
  const [uploadedPhotos, setUploadedPhotos] = useState<StoredPhoto[]>([]);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [kitPhotos, setKitPhotos] = useState<PhotoEntry[]>(FALLBACK_ASSET_PHOTOS);
  const [kitSourceKind, setKitSourceKind] = useState<'memories' | 'sample' | 'asset'>('sample');
  const [photoStatus, setPhotoStatus] = useState('');
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [musicLabel, setMusicLabel] = useState('');
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [musicStatus, setMusicStatus] = useState('');
  const [musicVolume, setMusicVolume] = useState(loadMusicVolume);
  const [shareStatus, setShareStatus] = useState('');
  const [photoFocus, setPhotoFocus] = useState<PhotoFocus | null>(null);

  const handMotionRef = useRef<HandMotionInput>({
    pendingDeltaAzimuth: 0,
    inertiaSpeed: 0,
    edgeHoldSpeed: 0,
    pitchTarget: null,
    handVisible: false,
  });
  const gestureZoomRef = useRef(1);
  const nearestSourceIndexRef = useRef(0);
  const capturePendingRef = useRef<((dataUrl: string) => void) | null>(null);
  const photoFocusRef = useRef<PhotoFocus | null>(null);
  const manualShuffleBagRef = useRef<number[]>([]);
  const tourShuffleBagRef = useRef<number[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const photoUrlsRef = useRef<string[]>([]);
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioUrlRef = useRef('');

  const { energyRef: audioEnergyRef, sampleBeat } = useAudioBeat(audioRef, isMusicPlaying);

  useEffect(() => {
    photoFocusRef.current = photoFocus;
  }, [photoFocus]);

  useEffect(() => {
    document.title = KIT_CONFIG.title;
  }, []);

  const palette = SCENE_PALETTES[settings.theme];
  const counts = QUALITY_COUNTS[settings.quality];
  const shellStyle = {
    '--accent': palette.accent,
    '--accent-soft': palette.accentSoft,
    backgroundColor: palette.background,
  } as CSSProperties;
  const webglAvailable = useMemo(supportsWebGL, []);

  const applyPhotoUrls = useCallback((photos: StoredPhoto[]) => {
    photoUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    const urls = photos.map((photo) => URL.createObjectURL(photo.blob));
    photoUrlsRef.current = urls;
    setPhotoUrls(urls);
  }, []);

  const applyAudioTrack = useCallback((track: StoredAudioTrack | null, staticUrl?: string) => {
    const audio = audioRef.current;
    audio?.pause();
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = '';
    setIsMusicPlaying(false);

    if (track) {
      const url = URL.createObjectURL(track.blob);
      audioUrlRef.current = url;
      setMusicLabel(track.name);
      if (audio) {
        audio.src = url;
        audio.load();
      }
      setMusicStatus('曲目已就绪 · 点击播放');
      return;
    }

    if (staticUrl) {
      const label = staticUrl.split('/').pop() || '默认配乐';
      setMusicLabel(label);
      if (audio) {
        audio.src = staticUrl;
        audio.load();
      }
      setMusicStatus('默认配乐已就绪 · 点击播放');
      return;
    }

    setMusicLabel('');
    audio?.removeAttribute('src');
    audio?.load();
    setMusicStatus('');
  }, []);

  useEffect(() => saveSceneSettings(settings), [settings]);
  useEffect(() => saveBlessing(blessing), [blessing]);
  useEffect(() => saveMusicVolume(musicVolume), [musicVolume]);
  useEffect(() => setDpr(QUALITY_DPR[settings.quality]), [settings.quality]);
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = musicVolume;
  }, [musicVolume]);

  useEffect(() => {
    if (!settings.gestures) {
      handMotionRef.current = {
        pendingDeltaAzimuth: 0,
        inertiaSpeed: 0,
        edgeHoldSpeed: 0,
        pitchTarget: null,
        handVisible: false,
      };
      gestureZoomRef.current = 1;
      setPhotoFocus((current) => (current?.source === 'gesture' ? null : current));
      setAiStatus('手动模式 · 手势控制已关闭');
    }
  }, [settings.gestures]);

  useEffect(() => {
    let cancelled = false;
    loadKitPhotos().then(({ entries, source }) => {
      if (cancelled) return;
      setKitPhotos(entries);
      setKitSourceKind(source);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadStoredPhotos()
      .then((photos) => {
        if (cancelled) return;
        setUploadedPhotos(photos);
        applyPhotoUrls(photos);
      })
      .catch(() => {
        if (!cancelled) setPhotoStatus('本地照片存储不可用');
      });
    return () => {
      cancelled = true;
      photoUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      photoUrlsRef.current = [];
    };
  }, [applyPhotoUrls]);

  useEffect(() => {
    let cancelled = false;
    loadStoredAudioTrack()
      .then((track) => {
        if (cancelled) return;
        if (track) {
          applyAudioTrack(track);
        } else if (KIT_CONFIG.defaultMusic) {
          applyAudioTrack(null, `${import.meta.env.BASE_URL}${KIT_CONFIG.defaultMusic}`);
        } else {
          applyAudioTrack(null);
        }
      })
      .catch(() => {
        if (!cancelled) setMusicStatus('本地音频存储不可用');
      });
    return () => {
      cancelled = true;
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = '';
    };
  }, [applyAudioTrack]);

  const photoEntries = useMemo<PhotoEntry[]>(() => {
    if (photoUrls.length > 0) {
      return uploadedPhotos.map((photo, index) => ({
        id: photo.id,
        url: photoUrls[index] ?? '',
        thumbUrl: photoUrls[index] ?? '',
        date: photo.date ?? extractDateFromFilename(photo.name),
        group: '本地相册',
      }));
    }
    return kitPhotos;
  }, [kitPhotos, photoUrls, uploadedPhotos]);

  const photoSourceKind = uploadedPhotos.length > 0 ? 'uploaded' : kitSourceKind;

  useEffect(() => {
    manualShuffleBagRef.current = [];
    tourShuffleBagRef.current = [];
  }, [photoEntries]);

  // Auto-Tour loop: slowly displays memories one by one with pauses to admire the tree
  useEffect(() => {
    if (!tourActive || photoEntries.length === 0) return;

    setSceneState('FORMED');
    setSkipOpening(true);
    let cancelled = false;
    let timer = 0;

    const scheduleNext = (delayMs: number) => {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        const lastIndex = photoFocusRef.current?.index ?? -1;
        const nextIndex = pickNextPhotoIndex(
          'shuffle',
          photoEntries.length,
          lastIndex,
          nearestSourceIndexRef.current,
          tourShuffleBagRef.current,
        );
        setPhotoFocus({ index: nextIndex, zoom: 1.04, source: 'tour' });
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setPhotoFocus((current) => (current?.source === 'tour' ? null : current));
          scheduleNext(1400);
        }, 3200);
      }, delayMs);
    };

    scheduleNext(650);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setPhotoFocus((current) => (current?.source === 'tour' ? null : current));
    };
  }, [tourActive, photoEntries.length]);

  const updateSettings = useCallback((patch: Partial<SceneSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
  }, []);

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || isProcessingPhotos) return;
    const candidates = Array.from(files).filter(isImageCandidate);
    if (candidates.length === 0) {
      setPhotoStatus('未找到支持的 JPG / PNG / WebP / HEIC 图片');
      return;
    }

    const availableSlots = Math.max(0, 60 - uploadedPhotos.length);
    if (availableSlots === 0) {
      setPhotoStatus('浏览器本地缓存上限 60 张；大相册请用 npm run import:photos');
      return;
    }

    const batch = candidates.slice(0, availableSlots);
    setIsProcessingPhotos(true);
    setPhotoStatus(`正在处理 ${batch.length} 张照片...`);
    try {
      const processed = await Promise.all(batch.map(compressPhoto));
      const next = [...uploadedPhotos, ...processed];
      await Promise.all(processed.map(saveStoredPhoto));
      setUploadedPhotos(next);
      applyPhotoUrls(next);
      const clippedHint =
        candidates.length > batch.length
          ? `（已截取前 ${batch.length} 张；海量照片推荐 CLI 导入）`
          : '';
      setPhotoStatus(`${next.length} 张个人照片已保存到本地${clippedHint}`);
      setShowSettings(false);
    } catch (error) {
      setPhotoStatus(error instanceof Error ? error.message : '照片处理失败');
    } finally {
      setIsProcessingPhotos(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (folderInputRef.current) folderInputRef.current.value = '';
    }
  };

  const handleDeletePhoto = async (id: string) => {
    const next = uploadedPhotos.filter((photo) => photo.id !== id);
    try {
      await deleteStoredPhoto(id);
      setUploadedPhotos(next);
      applyPhotoUrls(next);
      setPhotoStatus(next.length ? `${next.length} 张个人照片已保存到本地` : '已恢复默认相册');
    } catch {
      setPhotoStatus('删除失败，请重试');
    }
  };

  const handleClearPhotos = async () => {
    try {
      await clearStoredPhotos();
      setUploadedPhotos([]);
      applyPhotoUrls([]);
      setPhotoStatus('已恢复默认相册');
    } catch {
      setPhotoStatus('清除失败，请重试');
    }
  };

  const handleMusicFile = async (file: File) => {
    const audioExtension = /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name);
    if (!file.type.startsWith('audio/') && !audioExtension) {
      setMusicStatus('请选择音频文件');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setMusicStatus('音频文件不能超过 20 MB');
      return;
    }

    setMusicStatus('正在保存音频到本地...');
    const track: StoredAudioTrack = { id: 'current', name: file.name, blob: file };
    let persisted = true;
    try {
      await saveStoredAudioTrack(track);
    } catch {
      persisted = false;
    }
    applyAudioTrack(track);
    setMusicStatus(persisted ? '音频已保存到本地 · 点击播放' : '音频已就绪 · 仅本次会话有效');
  };

  const toggleMusic = useCallback(async () => {
    const audio = audioRef.current;
    if (!musicLabel || !audio) {
      setShowSettings(true);
      setMusicStatus('请先加载音频文件');
      return;
    }
    if (!audio.paused) {
      audio.pause();
      setMusicStatus(`已暂停 · ${musicLabel}`);
      return;
    }
    try {
      await audio.play();
      setMusicStatus(`正在播放 · ${musicLabel}`);
    } catch {
      setMusicStatus('浏览器阻止了自动播放 · 请再次点击播放');
    }
  }, [musicLabel]);

  const handleClearMusic = async () => {
    applyAudioTrack(null);
    try {
      await deleteStoredAudioTrack();
      setMusicStatus('音频已移除');
    } catch {
      setMusicStatus('音频已从本次会话移除');
    }
  };

  const handleShare = useCallback(async () => {
    const url = new URL(window.location.href);
    const sharedBlessing = normalizeBlessing(blessing);
    url.search = '';
    url.searchParams.set('to', sharedBlessing.recipient);
    url.searchParams.set('message', sharedBlessing.message);
    url.searchParams.set('theme', settings.theme);
    url.searchParams.set('blessing', '1');

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url.toString());
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = url.toString();
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        textarea.remove();
        if (!copied) throw new Error('copy failed');
      }
      setShareStatus('分享链接已复制 · 个人照片仍只保存在此设备');
    } catch {
      setShareStatus('复制失败 · 请允许剪贴板权限后重试');
    }
  }, [blessing, settings.theme]);

  const previewBlessing = () => {
    setBlessing(normalizeBlessing(blessing));
    setShowSettings(false);
    setShowBlessing(true);
  };

  const updateSetting = useCallback(
    <K extends keyof SceneSettings>(key: K, value: SceneSettings[K]) => {
      setSettings((current) => ({ ...current, [key]: value }));
    },
    [],
  );

  const resetSettings = useCallback(() => setSettings(DEFAULT_SETTINGS), []);

  const randomizeSettings = useCallback(() => {
    const themes = ['aurora', 'emerald', 'winter', 'crimson'] as const;
    setSettings((current) => ({
      ...current,
      theme: themes[Math.floor(Math.random() * themes.length)],
      rotationSpeed: Number((0.2 + Math.random() * 1.4).toFixed(2)),
      snow: Number(Math.random().toFixed(2)),
      bloom: Number((0.6 + Math.random() * 1.8).toFixed(2)),
      autoRotate: Math.random() > 0.25,
    }));
  }, []);

  const exportScene = useCallback(() => {
    capturePendingRef.current = (dataUrl: string) => {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = 'christmas-tree.png';
      link.click();
    };
  }, []);

  const handleSelectPhotoFromTree = useCallback((sourceIndex: number) => {
    setTourActive(false);
    setPhotoFocus({ index: sourceIndex, zoom: 1, source: 'click' });
  }, []);

  const handleStepPhoto = useCallback(
    (delta: number) => {
      const total = photoEntries.length;
      if (total === 0) return;
      setTourActive(false);
      setPhotoFocus((current) => {
        const base = current?.index ?? 0;
        const nextIndex = (((base + delta) % total) + total) % total;
        return { index: nextIndex, zoom: 1, source: 'click' };
      });
    },
    [photoEntries.length],
  );

  const handleRandomPhoto = useCallback(() => {
    const total = photoEntries.length;
    if (total === 0) return;
    setTourActive(false);
    const currentIdx = photoFocusRef.current?.index ?? -1;
    const nextIndex = pickNextPhotoIndex(
      'shuffle',
      total,
      currentIdx,
      nearestSourceIndexRef.current,
      manualShuffleBagRef.current,
    );
    setPhotoFocus({ index: nextIndex, zoom: 1, source: 'click' });
  }, [photoEntries.length]);

  const handleGesturePhotoFocus = useCallback((focus: PhotoFocus | null) => {
    if (focus) {
      setTourActive(false);
      setPhotoFocus(focus);
      return;
    }
    setPhotoFocus((current) => (current?.source === 'gesture' ? null : current));
  }, []);

  const handleGestureStateChange = useCallback((next: SceneState) => {
    setSkipOpening(true);
    setSceneState(next);
  }, []);

  const handleToggleSceneState = useCallback(() => {
    setSkipOpening(true);
    setSceneState((current) => (current === 'CHAOS' ? 'FORMED' : 'CHAOS'));
  }, []);

  const handleReplayOpening = useCallback(() => {
    setTourActive(false);
    setPhotoFocus(null);
    setSceneState('FORMED');
    setSkipOpening(false);
    setOpeningTitleVisible(false);
    setOpeningReplayKey((current) => current + 1);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }

      if (event.key === 'Escape') {
        if (photoFocus) {
          setTourActive(false);
          setPhotoFocus(null);
        } else if (showSettings) setShowSettings(false);
        else if (showBlessing) setShowBlessing(false);
        else if (uiHidden) setUiHidden(false);
        return;
      }

      if (photoFocus) {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          handleStepPhoto(-1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          handleStepPhoto(1);
        } else if (event.key.toLowerCase() === 'r') {
          event.preventDefault();
          handleRandomPhoto();
        }
        return;
      }

      if (showSettings || showBlessing || event.repeat) return;
      if (event.code === 'Space') {
        event.preventDefault();
        handleToggleSceneState();
      } else if (event.key.toLowerCase() === 'h') {
        setUiHidden((current) => !current);
      } else if (event.key.toLowerCase() === 'm') {
        void toggleMusic();
      } else if (event.key.toLowerCase() === 't') {
        setTourActive((current) => !current);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleRandomPhoto,
    handleStepPhoto,
    handleToggleSceneState,
    photoFocus,
    showBlessing,
    showSettings,
    toggleMusic,
    uiHidden,
  ]);

  const handleDragOver: DragEventHandler<HTMLDivElement> = (event) => {
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
      setIsDragOver(true);
    }
  };

  const handleDragLeave: DragEventHandler<HTMLDivElement> = (event) => {
    if (event.currentTarget === event.target) {
      setIsDragOver(false);
    }
  };

  const handleDrop: DragEventHandler<HTMLDivElement> = (event) => {
    event.preventDefault();
    setIsDragOver(false);
    void handleFiles(event.dataTransfer.files);
  };

  const sourceHint =
    photoSourceKind === 'uploaded'
      ? '本地上传'
      : photoSourceKind === 'memories'
        ? '私有相册'
        : '开源示例';

  return (
    <div
      className={`app-shell${isDragOver ? ' is-drag-over' : ''}`}
      style={shellStyle}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="scene-layer">
        <SceneErrorBoundary>
          {webglAvailable ? (
            <Canvas
              dpr={dpr}
              gl={{
                toneMapping: THREE.ReinhardToneMapping,
                antialias: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: false,
              }}
              fallback={<div aria-hidden="true" style={sceneFallbackStyle}>当前浏览器不支持 WebGL</div>}
            >
              <TreeExperience
                sceneState={sceneState}
                openingReplayKey={openingReplayKey}
                skipOpening={skipOpening}
                handMotionRef={handMotionRef}
                capturePendingRef={capturePendingRef}
                photoEntries={photoEntries}
                settings={settings}
                palette={palette}
                counts={counts}
                tourActive={tourActive}
                nearestSourceIndexRef={nearestSourceIndexRef}
                audioEnergyRef={audioEnergyRef}
                onSampleBeat={sampleBeat}
                onOpeningTitleChange={setOpeningTitleVisible}
                onSelectPhoto={handleSelectPhotoFromTree}
                onDprChange={setDpr}
              />
            </Canvas>
          ) : (
            <div className="webgl-fallback" role="alert">
              <p>3D 场景需要 WebGL</p>
              <span>请启用浏览器硬件加速，或换用支持 WebGL 的浏览器。</span>
              <button type="button" onClick={() => window.location.reload()}>
                重新加载
              </button>
            </div>
          )}
        </SceneErrorBoundary>
        <LoadingOverlay />
      </div>

      {settings.gestures && (
        <GestureController
          sceneState={sceneState}
          photoFocusOpen={photoFocus !== null}
          sensitivity={settings.gestureSensitivity}
          handMotionRef={handMotionRef}
          gestureZoomRef={gestureZoomRef}
          onGesture={handleGestureStateChange}
          onStatus={setAiStatus}
          onPhotoFocus={handleGesturePhotoFocus}
          photoCount={photoEntries.length}
          photoPickMode={settings.photoPickMode}
          nearestSourceIndexRef={nearestSourceIndexRef}
          debugMode={debugMode}
        />
      )}

      <input
        ref={fileInputRef}
        className="visually-hidden"
        type="file"
        aria-label="上传个人照片"
        accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
        multiple
        disabled={isProcessingPhotos}
        onChange={(event) => void handleFiles(event.currentTarget.files)}
      />
      <input
        ref={folderInputRef}
        className="visually-hidden"
        type="file"
        aria-label="选择整个照片文件夹"
        multiple
        disabled={isProcessingPhotos}
        onChange={(event) => void handleFiles(event.currentTarget.files)}
        {...({ webkitdirectory: '' } as Record<string, string>)}
      />
      <audio
        ref={audioRef}
        preload="metadata"
        onPlay={() => setIsMusicPlaying(true)}
        onPause={() => setIsMusicPlaying(false)}
        onEnded={() => {
          setIsMusicPlaying(false);
          setMusicStatus('播放结束 · 点击再次播放');
        }}
        onError={() => setMusicStatus('音频无法播放')}
      />

      <CodeBackdrop visible={!uiHidden && settings.codeBackdrop && !showBlessing} />

      <h1
        className={`merry-christmas-title${
          openingTitleVisible && !photoFocus && !showBlessing ? ' is-visible' : ''
        }`}
        aria-hidden={!openingTitleVisible}
      >
        Merry Christmas
      </h1>

      {!uiHidden && (
        <>
          <div className="top-actions">
            <button type="button" className="quiet-button" onClick={handleReplayOpening}>
              重播开场
            </button>
            <button type="button" className="quiet-button" onClick={() => setUiHidden(true)} title="隐藏界面（H）">
              隐藏界面
            </button>
          </div>

          <div className="stats-panel">
            <div className="stat-block">
              <span className="stat-label">回忆 · {sourceHint}</span>
              <strong>
                {photoEntries.length.toLocaleString()} <small>张照片（树身 {counts.ornaments} 挂件）</small>
              </strong>
            </div>
            <div className="stat-block">
              <span className="stat-label">树身</span>
              <strong>
                {(counts.foliage / 1000).toFixed(0)}K <small>{palette.needleLabel}</small>
              </strong>
            </div>
          </div>

          {uploadedPhotos.length > 0 && (
            <div className="memory-panel">
              <div className="memory-header">本地上传 · {uploadedPhotos.length}</div>
              <div className="memory-list">
                {uploadedPhotos.map((photo, index) => (
                  <div className="memory-thumb" key={photo.id}>
                    <img src={photoUrls[index]} alt={photo.name} />
                    <button
                      type="button"
                      aria-label={`删除 ${photo.name}`}
                      onClick={() => void handleDeletePhoto(photo.id)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="text-button" onClick={() => void handleClearPhotos()}>
                恢复默认相册
              </button>
            </div>
          )}

          {musicLabel && (
            <div className="music-indicator" aria-live="polite">
              <span className={isMusicPlaying ? 'playing-dot is-playing' : 'playing-dot'} />
              <span>{isMusicPlaying ? '正在播放' : '音乐已就绪'}</span>
              <strong>{musicLabel}</strong>
            </div>
          )}

          <div className="action-bar">
            <button
              type="button"
              className="action-button"
              disabled={isProcessingPhotos}
              onClick={() => fileInputRef.current?.click()}
            >
              {isProcessingPhotos ? '处理中...' : `添加照片${uploadedPhotos.length ? ` · ${uploadedPhotos.length}` : ''}`}
            </button>
            <button
              type="button"
              className={`action-button${tourActive ? ' is-active' : ''}`}
              onClick={() => setTourActive((current) => !current)}
              title="自动巡游回忆（T）"
            >
              {tourActive ? '停止巡游' : '巡游'}
            </button>
            <button type="button" className="action-button" onClick={previewBlessing}>
              祝福
            </button>
            <button
              type="button"
              className={`action-button${isMusicPlaying ? ' is-active' : ''}`}
              onClick={() => void toggleMusic()}
            >
              {isMusicPlaying ? '暂停音乐' : musicLabel ? '播放音乐' : '音乐'}
            </button>
            <button type="button" className="action-button" onClick={() => setShowSettings(true)}>
              设置
            </button>
            <button
              type="button"
              className={`action-button${debugMode ? ' is-active' : ''}`}
              onClick={() => setDebugMode((current) => !current)}
            >
              {debugMode ? '隐藏调试' : '调试'}
            </button>
            <button
              type="button"
              className="action-button action-primary"
              onClick={handleToggleSceneState}
            >
              {sceneState === 'CHAOS' ? '聚合圣诞树' : '散开'}
            </button>
          </div>

          {(photoStatus || musicStatus) && (
            <div className="status-pill" aria-live="polite">
              {musicStatus || photoStatus}
            </div>
          )}
          <div className={`ai-status${aiStatus.startsWith('手动模式') ? ' is-manual' : ''}`}>
            {aiStatus}
          </div>
        </>
      )}

      {uiHidden && (
        <button type="button" className="show-ui-button" onClick={() => setUiHidden(false)}>
          显示界面
        </button>
      )}

      {showSettings && (
        <SettingsPanel
          settings={settings}
          blessing={blessing}
          photoCount={uploadedPhotos.length}
          photoSourceKind={photoSourceKind}
          totalActivePhotos={photoEntries.length}
          musicName={musicLabel}
          musicStatus={musicStatus}
          isMusicPlaying={isMusicPlaying}
          musicVolume={musicVolume}
          shareStatus={shareStatus}
          onSettingsChange={updateSettings}
          onBlessingChange={(patch) => {
            setBlessing((current) => ({ ...current, ...patch }));
            setShareStatus('');
          }}
          onClose={() => setShowSettings(false)}
          onMusicFile={(file) => void handleMusicFile(file)}
          onToggleMusic={() => void toggleMusic()}
          onClearMusic={() => void handleClearMusic()}
          onMusicVolumeChange={setMusicVolume}
          onPreviewBlessing={previewBlessing}
          onShare={() => void handleShare()}
          onOpenPhotos={() => fileInputRef.current?.click()}
          onOpenFolderPhotos={() => folderInputRef.current?.click()}
          onRestoreSamples={() => void handleClearPhotos()}
        />
      )}

      {!uiHidden && (
        <SceneDock
          settings={settings}
          collapsed={dockCollapsed}
          tourActive={tourActive}
          onToggleCollapse={() => setDockCollapsed((current) => !current)}
          onToggleTour={() => setTourActive((current) => !current)}
          onReplayOpening={handleReplayOpening}
          onChange={updateSetting}
          onReset={resetSettings}
          onRandomize={randomizeSettings}
          onExport={exportScene}
        />
      )}

      <PhotoFocusOverlay
        focus={photoFocus}
        entries={photoEntries}
        gestureZoomRef={gestureZoomRef}
        onStep={handleStepPhoto}
        onRandom={handleRandomPhoto}
        onClose={() => {
          setTourActive(false);
          setPhotoFocus(null);
        }}
      />

      {showBlessing && (
        <BlessingOverlay
          recipient={blessing.recipient.trim() || KIT_CONFIG.defaultRecipient}
          message={blessing.message.trim() || KIT_CONFIG.defaultMessage}
          onOpen={() => {
            setSkipOpening(false);
            setOpeningTitleVisible(false);
            setSceneState('FORMED');
            setShowBlessing(false);
          }}
          onClose={() => setShowBlessing(false)}
        />
      )}
    </div>
  );
}
