import { KIT_CONFIG } from './config/kitConfig';
import type { PhotoPickMode } from './types/tree';

export type ThemeId = 'aurora' | 'emerald' | 'winter' | 'crimson';
export type QualityId = 'low' | 'balanced' | 'high';
export type Dpr = number | [number, number];

export type ScenePalette = {
  label: string;
  needleLabel: string;
  background: string;
  skyTop: string;
  skyHorizon: string;
  auroraPrimary: string;
  auroraSecondary: string;
  mountainColor: string;
  lakeBase: string;
  foliage: string;
  foliageTip: string;
  ribbonColor: string;
  gold: string;
  silver: string;
  warmLight: string;
  accent: string;
  accentSoft: string;
  lights: string[];
  borders: string[];
  baubleColors: string[];
  giftColors: string[];
  candyColors: string[];
};

export type SceneCounts = {
  foliage: number;
  ornaments: number;
  elements: number;
  lights: number;
  stars: number;
  sparkles: number;
};

export type SceneSettings = {
  theme: ThemeId;
  quality: QualityId;
  autoRotate: boolean;
  rotationSpeed: number;
  snow: number;
  bloom: number;
  gestures: boolean;
  gestureSensitivity: number;
  codeBackdrop: boolean;
  photoPickMode: PhotoPickMode;
};

export type BlessingConfig = {
  recipient: string;
  message: string;
};

const borders = ['#FFFAF0', '#E8F4FF', '#E6E6FA', '#FFE4EC', '#DCFCE7', '#E0F2FE', '#FEF3C7'];

export const SCENE_PALETTES: Record<ThemeId, ScenePalette> = {
  aurora: {
    label: '极光银',
    needleLabel: '星霜银松针',
    background: '#020713',
    skyTop: '#010510',
    skyHorizon: '#091b33',
    auroraPrimary: '#1ee6a8',
    auroraSecondary: '#b44cff',
    mountainColor: '#13283d',
    lakeBase: '#051120',
    foliage: '#7eb8da',
    foliageTip: '#e8f6ff',
    ribbonColor: '#eaf6ff',
    gold: '#F5D27A',
    silver: '#F4F8FF',
    warmLight: '#DCEBFF',
    accent: '#D8F1FF',
    accentSoft: 'rgba(216, 241, 255, 0.14)',
    lights: ['#FFFFFF', '#8FE3FF', '#F8D47A', '#FF6B7A'],
    borders,
    baubleColors: ['#D93848', '#EAB34B', '#2CA871', '#E2EBF5'],
    giftColors: ['#D93848', '#EAB34B', '#3B82F6', '#E2EBF5'],
    candyColors: ['#FFFFFF', '#FF6B7A'],
  },
  emerald: {
    label: '翡翠绿',
    needleLabel: '翡翠绿松针',
    background: '#010806',
    skyTop: '#000504',
    skyHorizon: '#072219',
    auroraPrimary: '#24e599',
    auroraSecondary: '#65b8ff',
    mountainColor: '#0e2820',
    lakeBase: '#04140f',
    foliage: '#0b6e44',
    foliageTip: '#92f0c4',
    ribbonColor: '#ffe799',
    gold: '#FFD700',
    silver: '#ECEFF1',
    warmLight: '#FFD54F',
    accent: '#FFD700',
    accentSoft: 'rgba(255, 215, 0, 0.14)',
    lights: ['#FF4242', '#39E68B', '#5CA8FF', '#FFE66D'],
    borders,
    baubleColors: ['#D93848', '#FFD700', '#2E9B63', '#ECEFF1'],
    giftColors: ['#D32F2F', '#FFD700', '#1976D2', '#2E7D32'],
    candyColors: ['#FF4242', '#FFFFFF'],
  },
  winter: {
    label: '冬日蓝',
    needleLabel: '霜白松针',
    background: '#010611',
    skyTop: '#01040c',
    skyHorizon: '#0b2244',
    auroraPrimary: '#5cd6ff',
    auroraSecondary: '#9f85ff',
    mountainColor: '#122949',
    lakeBase: '#051226',
    foliage: '#1c5ec4',
    foliageTip: '#d8efff',
    ribbonColor: '#dceeff',
    gold: '#E8F1FF',
    silver: '#FFFFFF',
    warmLight: '#A8D8FF',
    accent: '#BFE3FF',
    accentSoft: 'rgba(191, 227, 255, 0.14)',
    lights: ['#FFFFFF', '#9BD7FF', '#C4B5FD', '#FFD6E8'],
    borders: ['#FFFFFF', '#D9F0FF', '#D8D8F0', '#E6E6FA', '#EAF4FF'],
    baubleColors: ['#DCEBFF', '#5B8DEF', '#C4B5FD', '#F7B2D9'],
    giftColors: ['#DCEBFF', '#5B8DEF', '#B8C7FF', '#7C3AED'],
    candyColors: ['#FFFFFF', '#BFE3FF'],
  },
  crimson: {
    label: '绯红',
    needleLabel: '绯红松针',
    background: '#0B0105',
    skyTop: '#060004',
    skyHorizon: '#290b19',
    auroraPrimary: '#ff7096',
    auroraSecondary: '#ffbe6b',
    mountainColor: '#2a121f',
    lakeBase: '#12060d',
    foliage: '#8a1630',
    foliageTip: '#ffd2c8',
    ribbonColor: '#ffe0ba',
    gold: '#FFD27D',
    silver: '#FFE4E6',
    warmLight: '#FF9A8B',
    accent: '#FFB4A2',
    accentSoft: 'rgba(255, 180, 162, 0.14)',
    lights: ['#FF3B5C', '#FFD166', '#FFFFFF', '#C77DFF'],
    borders: ['#FFF5F0', '#FFE0D1', '#FFDAB9', '#FFC8DD', '#FFF0C2'],
    baubleColors: ['#D93848', '#F6C453', '#FFF5F0', '#9D4EDD'],
    giftColors: ['#B42318', '#F6C453', '#7A1F3D', '#FFFFFF'],
    candyColors: ['#FFFFFF', '#E63946'],
  },
};

export const QUALITY_COUNTS: Record<QualityId, SceneCounts> = {
  low: { foliage: 6000, ornaments: 24, elements: 150, lights: 240, stars: 450, sparkles: 180 },
  balanced: { foliage: 10000, ornaments: 36, elements: 240, lights: 420, stars: 750, sparkles: 320 },
  high: { foliage: 15000, ornaments: 48, elements: 320, lights: 560, stars: 1100, sparkles: 500 },
};

export const QUALITY_DPR: Record<QualityId, Dpr> = {
  low: 1,
  balanced: [1, 1.25],
  high: [1, 1.5],
};

export const DEFAULT_SETTINGS: SceneSettings = {
  theme: KIT_CONFIG.defaultTheme,
  quality: KIT_CONFIG.defaultQuality,
  autoRotate: true,
  rotationSpeed: 0.45,
  snow: 0.55,
  bloom: 1.25,
  gestures: true,
  gestureSensitivity: 0.9,
  codeBackdrop: true,
  photoPickMode: KIT_CONFIG.photoPickMode,
};

export const DEFAULT_BLESSING: BlessingConfig = {
  recipient: KIT_CONFIG.defaultRecipient,
  message: KIT_CONFIG.defaultMessage,
};

const SETTINGS_KEY = 'christmas-tree-scene-settings-v2';
const BLESSING_KEY = 'christmas-tree-blessing';
const VOLUME_KEY = 'christmas-tree-music-volume';

const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  if (value === null || value === undefined || value === '') return fallback;
  const numeric = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(numeric) ? Math.min(max, Math.max(min, numeric)) : fallback;
};

const readStorage = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeStorage = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    return;
  }
};

export const isThemeId = (value: string | null): value is ThemeId =>
  value === 'aurora' || value === 'emerald' || value === 'winter' || value === 'crimson';

export const isQualityId = (value: string | null): value is QualityId =>
  value === 'low' || value === 'balanced' || value === 'high';

export const isPhotoPickMode = (value: unknown): value is PhotoPickMode =>
  value === 'shuffle' || value === 'nearest' || value === 'sequence';

export const loadSceneSettings = (): SceneSettings => {
  const stored = readStorage(SETTINGS_KEY);
  if (!stored) return DEFAULT_SETTINGS;

  try {
    const value = JSON.parse(stored) as Partial<SceneSettings>;
    const theme = value.theme ?? null;
    const quality = value.quality ?? null;
    return {
      theme: isThemeId(theme) ? theme : DEFAULT_SETTINGS.theme,
      quality: isQualityId(quality) ? quality : DEFAULT_SETTINGS.quality,
      autoRotate:
        typeof value.autoRotate === 'boolean' ? value.autoRotate : DEFAULT_SETTINGS.autoRotate,
      rotationSpeed: clamp(value.rotationSpeed, 0.1, 2, DEFAULT_SETTINGS.rotationSpeed),
      snow: clamp(value.snow, 0, 1, DEFAULT_SETTINGS.snow),
      bloom: clamp(value.bloom, 0.2, 3, DEFAULT_SETTINGS.bloom),
      gestures: typeof value.gestures === 'boolean' ? value.gestures : DEFAULT_SETTINGS.gestures,
      gestureSensitivity: clamp(
        value.gestureSensitivity,
        0.3,
        1.8,
        DEFAULT_SETTINGS.gestureSensitivity,
      ),
      codeBackdrop:
        typeof value.codeBackdrop === 'boolean' ? value.codeBackdrop : DEFAULT_SETTINGS.codeBackdrop,
      photoPickMode: isPhotoPickMode(value.photoPickMode)
        ? value.photoPickMode
        : DEFAULT_SETTINGS.photoPickMode,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

export const saveSceneSettings = (settings: SceneSettings) => {
  writeStorage(SETTINGS_KEY, JSON.stringify(settings));
};

export const normalizeBlessing = (value: Partial<BlessingConfig>): BlessingConfig => ({
  recipient: (value.recipient || DEFAULT_BLESSING.recipient).trim().slice(0, 40) || DEFAULT_BLESSING.recipient,
  message: (value.message || DEFAULT_BLESSING.message).trim().slice(0, 240) || DEFAULT_BLESSING.message,
});

export const loadBlessing = (): BlessingConfig => {
  const stored = readStorage(BLESSING_KEY);
  if (!stored) return DEFAULT_BLESSING;
  try {
    return normalizeBlessing(JSON.parse(stored) as Partial<BlessingConfig>);
  } catch {
    return DEFAULT_BLESSING;
  }
};

export const saveBlessing = (blessing: BlessingConfig) => {
  writeStorage(BLESSING_KEY, JSON.stringify(blessing));
};

export const loadMusicVolume = () => clamp(readStorage(VOLUME_KEY), 0, 1, 0.65);

export const saveMusicVolume = (volume: number) => {
  writeStorage(VOLUME_KEY, String(volume));
};
