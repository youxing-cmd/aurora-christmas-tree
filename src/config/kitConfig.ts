import type { KitConfig, PhotoEntry, PhotoPickMode } from '../types/tree';

declare const __HAS_PRIVATE_MEMORIES__: boolean | undefined;

const kitModules = import.meta.glob(['/kit.config.json', '/kit.custom.json'], {
  eager: true,
}) as Record<string, { default?: Partial<KitConfig> } | Partial<KitConfig>>;

const assetPhotoModules = import.meta.glob('../assets/photos/*.{jpg,jpeg,png,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const FALLBACK_KIT_CONFIG: KitConfig = {
  title: '圣诞树 · 极光回忆',
  defaultTheme: 'aurora',
  defaultQuality: 'balanced',
  autoFormOnStart: true,
  photoPickMode: 'shuffle',
  defaultRecipient: '你',
  defaultMessage: '愿这个冬天，极光与星辰都如约而至。愿你的每一份回忆，都在这棵树上闪闪发光。',
};

const readConfigModule = (keySuffix: string): Partial<KitConfig> => {
  const entry = Object.entries(kitModules).find(([key]) => key.endsWith(keySuffix));
  if (!entry) return {};
  const raw = entry[1];
  return 'default' in raw && raw.default ? raw.default : (raw as Partial<KitConfig>);
};

const baseKit = readConfigModule('kit.config.json');
const customKit = readConfigModule('kit.custom.json');

const isPickMode = (value: unknown): value is PhotoPickMode =>
  value === 'shuffle' || value === 'nearest' || value === 'sequence';

const isTheme = (value: unknown): value is KitConfig['defaultTheme'] =>
  value === 'aurora' || value === 'emerald' || value === 'winter' || value === 'crimson';

const isQuality = (value: unknown): value is KitConfig['defaultQuality'] =>
  value === 'low' || value === 'balanced' || value === 'high';

const merged = { ...FALLBACK_KIT_CONFIG, ...baseKit, ...customKit };

export const KIT_CONFIG: KitConfig = {
  title: typeof merged.title === 'string' && merged.title.trim() ? merged.title.trim() : FALLBACK_KIT_CONFIG.title,
  defaultTheme: isTheme(merged.defaultTheme) ? merged.defaultTheme : FALLBACK_KIT_CONFIG.defaultTheme,
  defaultQuality: isQuality(merged.defaultQuality) ? merged.defaultQuality : FALLBACK_KIT_CONFIG.defaultQuality,
  autoFormOnStart:
    typeof merged.autoFormOnStart === 'boolean'
      ? merged.autoFormOnStart
      : FALLBACK_KIT_CONFIG.autoFormOnStart,
  photoPickMode: isPickMode(merged.photoPickMode)
    ? merged.photoPickMode
    : FALLBACK_KIT_CONFIG.photoPickMode,
  defaultRecipient:
    typeof merged.defaultRecipient === 'string' && merged.defaultRecipient.trim()
      ? merged.defaultRecipient.trim()
      : FALLBACK_KIT_CONFIG.defaultRecipient,
  defaultMessage:
    typeof merged.defaultMessage === 'string' && merged.defaultMessage.trim()
      ? merged.defaultMessage.trim()
      : FALLBACK_KIT_CONFIG.defaultMessage,
  defaultMusic:
    typeof merged.defaultMusic === 'string' && merged.defaultMusic.trim()
      ? merged.defaultMusic.trim()
      : undefined,
};

export const TREE_DIMENSIONS = {
  height: 22,
  radius: 9,
} as const;

const photoName = (path: string) => path.split('/').pop()?.toLowerCase() ?? '';

export const FALLBACK_ASSET_PHOTOS: PhotoEntry[] = Object.entries(assetPhotoModules)
  .sort(([left], [right]) => {
    const leftName = photoName(left);
    const rightName = photoName(right);
    if (leftName === 'top.jpg') return -1;
    if (rightName === 'top.jpg') return 1;
    return leftName.localeCompare(rightName, undefined, { numeric: true, sensitivity: 'base' });
  })
  .map(([, url], index) => ({
    id: `asset-${index}`,
    url,
    thumbUrl: url,
  }));

export const extractDateFromFilename = (filename: string) => {
  const match = filename.match(/(20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])/);
  if (match) return `${match[1]}.${match[2]}.${match[3]}`;
  return undefined;
};

type ManifestRecord = {
  file: string;
  thumb?: string;
  date?: string;
  group?: string;
};

const normalizeManifestItems = (
  payload: unknown,
  baseFolder: string,
): PhotoEntry[] => {
  const rawList = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { photos?: unknown }).photos)
      ? (payload as { photos: unknown[] }).photos
      : [];

  const entries: PhotoEntry[] = [];
  rawList.forEach((item, index) => {
    if (typeof item === 'string' && item.trim()) {
      const file = item.trim();
      entries.push({
        id: `${baseFolder}-${index}-${file}`,
        url: `${baseFolder}${file}`,
        thumbUrl: `${baseFolder}${file}`,
        date: extractDateFromFilename(file),
      });
      return;
    }

    if (item && typeof item === 'object' && typeof (item as ManifestRecord).file === 'string') {
      const record = item as ManifestRecord;
      const file = record.file.trim();
      if (!file) return;
      const thumb = typeof record.thumb === 'string' && record.thumb.trim() ? record.thumb.trim() : file;
      entries.push({
        id: `${baseFolder}-${index}-${file}`,
        url: `${baseFolder}${file}`,
        thumbUrl: `${baseFolder}${thumb}`,
        date: record.date || extractDateFromFilename(file),
        group: record.group || undefined,
      });
    }
  });
  return entries;
};

const fetchManifest = async (folder: string): Promise<PhotoEntry[]> => {
  const baseFolder = `${import.meta.env.BASE_URL}${folder}/`;
  const response = await fetch(`${baseFolder}manifest.json`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Manifest not found: ${folder}`);
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('json')) {
    throw new Error(`Manifest non-JSON fallback: ${folder}`);
  }
  const payload = (await response.json()) as unknown;
  const parsed = normalizeManifestItems(payload, baseFolder);
  if (parsed.length === 0) throw new Error(`Manifest empty: ${folder}`);
  return parsed;
};

export const loadKitPhotos = async (): Promise<{
  entries: PhotoEntry[];
  source: 'memories' | 'sample' | 'asset';
}> => {
  const shouldTryPrivate =
    import.meta.env.DEV || (typeof __HAS_PRIVATE_MEMORIES__ !== 'undefined' && __HAS_PRIVATE_MEMORIES__);

  if (shouldTryPrivate) {
    try {
      const privateEntries = await fetchManifest('memories');
      return { entries: privateEntries, source: 'memories' };
    } catch {
      // Fall back to open-source sample deck
    }
  }

  try {
    const sampleEntries = await fetchManifest('sample-memories');
    return { entries: sampleEntries, source: 'sample' };
  } catch {
    return { entries: FALLBACK_ASSET_PHOTOS, source: 'asset' };
  }
};
