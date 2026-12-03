export type SceneState = 'CHAOS' | 'FORMED';
export type ElementKind = 0 | 1 | 2;
export type PhotoPickMode = 'shuffle' | 'nearest' | 'sequence';

export type PhotoEntry = {
  id: string;
  url: string;
  thumbUrl: string;
  date?: string;
  group?: string;
};

export type PhotoFocus = {
  index: number;
  zoom: number;
  source?: 'gesture' | 'click' | 'tour';
};

export type HandMotionInput = {
  pendingDeltaAzimuth: number;
  inertiaSpeed: number;
  edgeHoldSpeed: number;
  pitchTarget: number | null;
  handVisible: boolean;
};

export type KitConfig = {
  title: string;
  defaultTheme: 'aurora' | 'emerald' | 'winter' | 'crimson';
  defaultQuality: 'low' | 'balanced' | 'high';
  autoFormOnStart: boolean;
  photoPickMode: PhotoPickMode;
  defaultRecipient: string;
  defaultMessage: string;
  defaultMusic?: string;
};
