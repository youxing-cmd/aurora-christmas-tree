import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const SUPPORTED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac']);

const printUsage = () => {
  console.log(`用法：
  npm run import:photos -- <照片文件夹路径> [选项]
  npm run import:photos -- --optimize-existing

选项：
  --out <目录>          输出目录（默认：public/memories，已被 .gitignore 忽略）
  --max <像素>          大图最大边长（默认：1000）
  --thumb <像素>        树身缩略图最大边长（默认：320）
  --quality <1-100>     JPEG 压缩质量（默认：78）
  --optimize-existing   基于已有 public/memories 批量生成缩略图并补全 manifest 元数据
  --music <音频路径>    可选：同步拷贝一首背景音乐到 public/user-audio/（已被忽略）
  --to <收件人>         可选：写入 kit.custom.json 默认收件人
  --message <祝福语>    可选：写入 kit.custom.json 默认祝福语
  --theme <主题>        可选：emerald | winter | crimson
`);
};

const parseArgs = (argv) => {
  const result = {
    source: '',
    out: 'public/memories',
    maxEdge: 1000,
    thumbEdge: 320,
    quality: 78,
    optimizeExisting: false,
    music: '',
    to: '',
    message: '',
    theme: '',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else if (arg === '--optimize-existing') {
      result.optimizeExisting = true;
    } else if (arg === '--out' && argv[i + 1]) {
      result.out = argv[++i];
    } else if (arg === '--max' && argv[i + 1]) {
      result.maxEdge = Math.max(400, Number(argv[++i]) || 1000);
    } else if (arg === '--thumb' && argv[i + 1]) {
      result.thumbEdge = Math.max(160, Number(argv[++i]) || 320);
    } else if (arg === '--quality' && argv[i + 1]) {
      result.quality = Math.min(95, Math.max(40, Number(argv[++i]) || 78));
    } else if (arg === '--music' && argv[i + 1]) {
      result.music = argv[++i];
    } else if (arg === '--to' && argv[i + 1]) {
      result.to = argv[++i];
    } else if (arg === '--message' && argv[i + 1]) {
      result.message = argv[++i];
    } else if (arg === '--theme' && argv[i + 1]) {
      result.theme = argv[++i];
    } else if (!arg.startsWith('-') && !result.source) {
      result.source = arg;
    }
  }
  return result;
};

const extractDateFromName = (filename) => {
  const match = filename.match(/(20\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])/);
  if (match) return `${match[1]}.${match[2]}.${match[3]}`;
  const tsMatch = filename.match(/\b(1[5-9]\d{11})\b/);
  if (tsMatch) {
    const date = new Date(Number(tsMatch[1]));
    if (!Number.isNaN(date.getTime())) {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return `${y}.${m}.${d}`;
    }
  }
  return '';
};

const commandExists = (cmd) => {
  const check = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], {
    stdio: 'ignore',
  });
  return check.status === 0;
};

const detectProcessor = async () => {
  try {
    const mod = await import('sharp');
    const sharp = mod.default;
    return async (src, dest, maxEdge, quality) => {
      await sharp(src)
        .rotate()
        .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality, mozjpeg: true })
        .toFile(dest);
    };
  } catch {
    // Fallback to native CLI tools below
  }

  if (process.platform === 'darwin' && commandExists('sips')) {
    return async (src, dest, maxEdge, quality) => {
      execFileSync(
        'sips',
        ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(quality), '-Z', String(maxEdge), src, '--out', dest],
        { stdio: 'ignore' },
      );
    };
  }

  if (commandExists('magick')) {
    return async (src, dest, maxEdge, quality) => {
      execFileSync(
        'magick',
        [src, '-auto-orient', '-resize', `${maxEdge}x${maxEdge}>`, '-quality', String(quality), dest],
        { stdio: 'ignore' },
      );
    };
  }

  if (commandExists('python3')) {
    const hasPil = spawnSync('python3', ['-c', 'import PIL.Image'], { stdio: 'ignore' }).status === 0;
    if (hasPil) {
      return async (src, dest, maxEdge, quality) => {
        execFileSync(
          'python3',
          [
            '-c',
            'import sys; from PIL import Image, ImageOps; im=ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB"); im.thumbnail((int(sys.argv[3]), int(sys.argv[3]))); im.save(sys.argv[2], "JPEG", quality=int(sys.argv[4]), optimize=True)',
            src,
            dest,
            String(maxEdge),
            String(quality),
          ],
          { stdio: 'ignore' },
        );
      };
    }
  }

  throw new Error(
    '未找到可用的图片压缩工具。请在当前环境安装 sharp（npm i -D sharp）或 ImageMagick / Python Pillow。',
  );
};

const collectImagesRoundRobin = (rootDir) => {
  const groups = new Map();
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'thumbs') continue;
        walk(fullPath);
      } else if (SUPPORTED_EXTS.has(path.extname(entry.name).toLowerCase())) {
        const relDir = path.relative(rootDir, dir) || '回忆';
        if (!groups.has(relDir)) groups.set(relDir, []);
        groups.get(relDir).push({
          fullPath,
          name: entry.name,
          group: relDir === '.' ? '' : relDir.trim(),
          date: extractDateFromName(entry.name),
        });
      }
    }
  };
  walk(rootDir);

  const buckets = [...groups.keys()]
    .sort()
    .map((key) => groups.get(key).sort((a, b) => a.name.localeCompare(b.name)));
  const ordered = [];
  while (buckets.some((bucket) => bucket.length > 0)) {
    for (const bucket of buckets) {
      if (bucket.length > 0) ordered.push(bucket.shift());
    }
  }
  return ordered;
};

const runPool = async (items, concurrency, worker) => {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
};

const updateCustomConfig = (options, musicFile) => {
  const customPath = path.resolve(process.cwd(), 'kit.custom.json');
  let current = {};
  if (fs.existsSync(customPath)) {
    try {
      current = JSON.parse(fs.readFileSync(customPath, 'utf8'));
    } catch {
      current = {};
    }
  }
  if (options.to) current.defaultRecipient = options.to;
  if (options.message) current.defaultMessage = options.message;
  if (['aurora', 'emerald', 'winter', 'crimson'].includes(options.theme)) {
    current.defaultTheme = options.theme;
  }
  if (musicFile) current.defaultMusic = musicFile;

  if (Object.keys(current).length > 0) {
    fs.writeFileSync(customPath, `${JSON.stringify(current, null, 2)}\n`, 'utf8');
    console.log(`Updated private config ${customPath} (ignored by git)`);
  }
};

const main = async () => {
  const options = parseArgs(process.argv.slice(2));
  const outDir = path.resolve(process.cwd(), options.out);
  const thumbDir = path.join(outDir, 'thumbs');
  const processImage = await detectProcessor();

  let copiedMusicPath = '';
  if (options.music) {
    const srcMusic = path.resolve(options.music);
    if (!fs.existsSync(srcMusic)) throw new Error(`找不到音频文件：${srcMusic}`);
    const ext = path.extname(srcMusic).toLowerCase();
    if (!AUDIO_EXTS.has(ext)) throw new Error(`不支持的音频格式：${ext}`);
    const audioDir = path.resolve(process.cwd(), 'public/user-audio');
    fs.mkdirSync(audioDir, { recursive: true });
    const targetName = `bgm${ext}`;
    fs.copyFileSync(srcMusic, path.join(audioDir, targetName));
    copiedMusicPath = `user-audio/${targetName}`;
    console.log(`Copied private audio to public/${copiedMusicPath}`);
  }

  updateCustomConfig(options, copiedMusicPath);

  if (options.optimizeExisting) {
    if (!fs.existsSync(outDir)) {
      throw new Error(`未找到已有目录：${outDir}`);
    }
    fs.mkdirSync(thumbDir, { recursive: true });
    const files = fs
      .readdirSync(outDir)
      .filter((name) => SUPPORTED_EXTS.has(path.extname(name).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    let existingMeta = new Map();
    const manifestPath = path.join(outDir, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.photos) ? parsed.photos : [];
        for (const item of list) {
          if (item && typeof item === 'object' && item.file) {
            existingMeta.set(item.file, item);
          }
        }
      } catch {
        existingMeta = new Map();
      }
    }

    let generated = 0;
    const manifestPhotos = await runPool(files, 6, async (file) => {
      const src = path.join(outDir, file);
      const thumbRel = `thumbs/${file.replace(/\.[^.]+$/, '.jpg')}`;
      const thumbDest = path.join(outDir, thumbRel);
      if (!fs.existsSync(thumbDest) || fs.statSync(thumbDest).size === 0) {
        try {
          await processImage(src, thumbDest, options.thumbEdge, 72);
          generated += 1;
        } catch {
          return { file, thumb: file, ...existingMeta.get(file) };
        }
      }
      const prev = existingMeta.get(file) ?? {};
      return {
        file,
        thumb: thumbRel,
        ...(prev.date ? { date: prev.date } : extractDateFromName(file) ? { date: extractDateFromName(file) } : {}),
        ...(prev.group ? { group: prev.group } : {}),
      };
    });

    fs.writeFileSync(
      manifestPath,
      `${JSON.stringify({ version: 2, photos: manifestPhotos }, null, 2)}\n`,
      'utf8',
    );
    console.log(
      `Optimized ${manifestPhotos.length} existing photos (created ${generated} new thumbs) in ${outDir}`,
    );
    return;
  }

  if (!options.source) {
    if (copiedMusicPath || options.to || options.message || options.theme) return;
    printUsage();
    process.exit(1);
  }

  const sourceDir = path.resolve(options.source);
  if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
    throw new Error(`找不到照片目录：${sourceDir}`);
  }

  const items = collectImagesRoundRobin(sourceDir);
  if (items.length === 0) {
    throw new Error(`目录中未找到支持的图片文件：${sourceDir}`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(thumbDir, { recursive: true });

  for (const name of fs.readdirSync(outDir)) {
    const full = path.join(outDir, name);
    if (name === 'thumbs') {
      for (const t of fs.readdirSync(full)) fs.unlinkSync(path.join(full, t));
    } else if (SUPPORTED_EXTS.has(path.extname(name).toLowerCase()) || name === 'manifest.json') {
      fs.unlinkSync(full);
    }
  }

  const width = Math.max(4, String(items.length).length);
  const results = await runPool(items, 4, async (item, index) => {
    const file = `${String(index + 1).padStart(width, '0')}.jpg`;
    const thumb = `thumbs/${file}`;
    const fullDest = path.join(outDir, file);
    const thumbDest = path.join(outDir, thumb);
    try {
      await processImage(item.fullPath, fullDest, options.maxEdge, options.quality);
      await processImage(item.fullPath, thumbDest, options.thumbEdge, 72);
      if (fs.existsSync(fullDest) && fs.statSync(fullDest).size > 0) {
        return {
          file,
          thumb: fs.existsSync(thumbDest) ? thumb : file,
          ...(item.date ? { date: item.date } : {}),
          ...(item.group ? { group: item.group } : {}),
        };
      }
    } catch {
      return null;
    }
    return null;
  });

  const valid = results.filter(Boolean);
  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    `${JSON.stringify({ version: 2, photos: valid }, null, 2)}\n`,
    'utf8',
  );
  console.log(`Imported ${valid.length}/${items.length} photos into ${outDir} (with thumbs/)`);
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
