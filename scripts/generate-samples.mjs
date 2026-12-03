import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUTPUT_DIR = path.resolve(process.cwd(), 'public/sample-memories');
const WIDTH = 480;
const HEIGHT = 600;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (buffer) => {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const makeChunk = (type, data) => {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuffer, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
};

const encodePng = (width, height, rgba) => {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
};

const seeded = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
};

const clampByte = (value) => Math.max(0, Math.min(255, Math.round(value)));
const mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (edge0, edge1, x) => {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

const distToSegment = (px, py, ax, ay, bx, by) => {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
};

const THEMES = [
  {
    top: [5, 28, 19],
    bottom: [20, 76, 50],
    accent: [255, 215, 110],
    secondary: [130, 232, 180],
    date: '12 月 · 示例回忆',
    group: '翡翠圣诞夜',
  },
  {
    top: [5, 14, 38],
    bottom: [22, 68, 134],
    accent: [195, 236, 255],
    secondary: [165, 182, 255],
    date: '12 月 · 示例回忆',
    group: '极光初雪夜',
  },
  {
    top: [30, 6, 14],
    bottom: [118, 26, 48],
    accent: [255, 210, 135],
    secondary: [255, 146, 150],
    date: '12 月 · 示例回忆',
    group: '暖炉平安夜',
  },
  {
    top: [14, 12, 5],
    bottom: [62, 46, 18],
    accent: [255, 228, 140],
    secondary: [255, 175, 102],
    date: '12 月 · 示例回忆',
    group: '流金星愿夜',
  },
];

const MOTIFS = [
  { kind: 'pine', label: '松林星光' },
  { kind: 'snowflake', label: '雪花结晶' },
  { kind: 'bauble', label: '晶莹彩球' },
  { kind: 'gift', label: '惊喜礼盒' },
  { kind: 'candle', label: '圣诞烛光' },
  { kind: 'aurora_moon', label: '极光新月' },
  { kind: 'snowman', label: '冬日雪人' },
  { kind: 'shooting_star', label: '星愿流星' },
];

const applyMotifPixel = (motifKind, x, y, r, g, b, theme) => {
  const cx = WIDTH * 0.5;
  const cy = HEIGHT * 0.5;

  if (motifKind === 'pine') {
    const baseY = HEIGHT * 0.8;
    const h = HEIGHT * 0.46;
    const halfW = WIDTH * 0.25;
    const dy = y - (baseY - h);
    if (dy >= 0 && dy <= h) {
      const tierT = dy / h;
      const tierWave = 0.78 + 0.22 * ((tierT * 4) % 1);
      const w = halfW * tierT * tierWave;
      const dx = Math.abs(x - cx);
      if (dx < w) {
        const edge = smoothstep(w - 14, w, dx);
        r = mix(r * 0.4 + theme.top[0] * 0.45, theme.accent[0], edge * 0.65);
        g = mix(g * 0.4 + theme.top[1] * 0.45, theme.accent[1], edge * 0.65);
        b = mix(b * 0.4 + theme.top[2] * 0.45, theme.accent[2], edge * 0.65);
      }
    }
    const starDist = Math.hypot(x - cx, y - (baseY - h - 10));
    if (starDist < 34) {
      const halo = Math.pow(1 - starDist / 34, 2.4);
      r += theme.accent[0] * halo;
      g += theme.accent[1] * halo;
      b += theme.accent[2] * halo;
    }
    return [r, g, b];
  }

  if (motifKind === 'bauble') {
    const radius = 92;
    const by = cy + 20;
    const d = Math.hypot(x - cx, y - by);
    if (Math.abs(x - cx) < 2.2 && y >= 0 && y < by - radius - 10) {
      r = mix(r, theme.accent[0], 0.75);
      g = mix(g, theme.accent[1], 0.75);
      b = mix(b, theme.accent[2], 0.75);
    }
    if (Math.abs(x - cx) < 18 && y >= by - radius - 16 && y <= by - radius + 4) {
      r = mix(r, theme.accent[0], 0.85);
      g = mix(g, theme.accent[1], 0.85);
      b = mix(b, theme.accent[2], 0.85);
    }
    if (d < radius) {
      const nx = (x - cx) / radius;
      const ny = (y - by) / radius;
      const spec = Math.exp(-((nx + 0.35) ** 2 + (ny + 0.35) ** 2) * 7.5);
      const rim = Math.pow(d / radius, 2.6);
      const band = Math.exp(-Math.pow((y - by - Math.sin(nx * 5) * 8) / 7, 2));
      r = mix(theme.secondary[0] * 0.72, theme.accent[0], rim * 0.65 + band * 0.55) + 255 * spec * 0.7;
      g = mix(theme.secondary[1] * 0.72, theme.accent[1], rim * 0.65 + band * 0.55) + 255 * spec * 0.7;
      b = mix(theme.secondary[2] * 0.72, theme.accent[2], rim * 0.65 + band * 0.55) + 255 * spec * 0.7;
    } else if (d < radius + 28) {
      const glow = Math.pow(1 - (d - radius) / 28, 2.2) * 0.45;
      r += theme.accent[0] * glow;
      g += theme.accent[1] * glow;
      b += theme.accent[2] * glow;
    }
    return [r, g, b];
  }

  if (motifKind === 'snowflake') {
    const px = x - cx;
    const py = y - cy;
    const radius = 112;
    let minLine = 999;
    for (let k = 0; k < 6; k += 1) {
      const angle = (k * Math.PI) / 3;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      minLine = Math.min(minLine, distToSegment(px, py, 0, 0, cos * radius, sin * radius));
      for (const dist of [44, 78]) {
        const bx = cos * dist;
        const by = sin * dist;
        const arm = dist * 0.36;
        for (const sign of [-1, 1]) {
          const bAngle = angle + sign * (Math.PI / 3.4);
          minLine = Math.min(
            minLine,
            distToSegment(px, py, bx, by, bx + Math.cos(bAngle) * arm, by + Math.sin(bAngle) * arm),
          );
        }
      }
    }
    const lineGlow = Math.exp(-(minLine * minLine) / 14);
    const centerGlow = Math.exp(-((px * px + py * py) / 900)) * 0.5;
    r += (theme.accent[0] * 0.5 + 128) * lineGlow + theme.secondary[0] * centerGlow;
    g += (theme.accent[1] * 0.5 + 128) * lineGlow + theme.secondary[1] * centerGlow;
    b += (theme.accent[2] * 0.5 + 128) * lineGlow + theme.secondary[2] * centerGlow;
    return [r, g, b];
  }

  if (motifKind === 'gift') {
    const boxLeft = cx - 86;
    const boxRight = cx + 86;
    const boxTop = cy - 40;
    const boxBottom = cy + 120;
    const inBox = x >= boxLeft && x <= boxRight && y >= boxTop && y <= boxBottom;
    const inLid = x >= boxLeft - 10 && x <= boxRight + 10 && y >= boxTop - 28 && y <= boxTop + 10;
    if (inBox || inLid) {
      const shade = 0.55 + 0.45 * (1 - (x - boxLeft) / (boxRight - boxLeft));
      r = theme.secondary[0] * shade * 0.85;
      g = theme.secondary[1] * shade * 0.85;
      b = theme.secondary[2] * shade * 0.85;
      const inRibbon = Math.abs(x - cx) < 16 || (inBox && Math.abs(y - (boxTop + 72)) < 16);
      if (inRibbon) {
        r = theme.accent[0];
        g = theme.accent[1];
        b = theme.accent[2];
      }
    }
    const bowLeft = Math.hypot((x - (cx - 26)) * 0.8, y - (boxTop - 44));
    const bowRight = Math.hypot((x - (cx + 26)) * 0.8, y - (boxTop - 44));
    if (bowLeft < 24 || bowRight < 24) {
      const ring = Math.min(Math.abs(bowLeft - 15), Math.abs(bowRight - 15));
      const glow = smoothstep(10, 0, ring);
      r = mix(r, theme.accent[0], glow * 0.9);
      g = mix(g, theme.accent[1], glow * 0.9);
      b = mix(b, theme.accent[2], glow * 0.9);
    }
    return [r, g, b];
  }

  if (motifKind === 'candle') {
    const bodyW = 36;
    const bodyTop = cy - 20;
    const bodyBottom = cy + 128;
    const flameCx = cx;
    const flameCy = cy - 58;
    const flameDist = Math.hypot(x - flameCx, (y - flameCy) * 0.68);
    const halo = Math.exp(-((x - flameCx) ** 2 + (y - flameCy) ** 2) / 5200);
    r += theme.accent[0] * halo * 0.58;
    g += theme.accent[1] * halo * 0.48;
    b += theme.accent[2] * halo * 0.28;

    if (Math.abs(x - cx) < bodyW && y >= bodyTop && y <= bodyBottom) {
      const shade = 0.72 + 0.28 * (1 - Math.abs(x - cx) / bodyW);
      const topWaxGlow = Math.exp(-(y - bodyTop) / 28);
      r = 235 * shade + topWaxGlow * 45;
      g = 222 * shade + topWaxGlow * 35;
      b = 198 * shade;
    }
    if (flameDist < 22) {
      const core = smoothstep(22, 4, flameDist);
      r = mix(r, 255, core);
      g = mix(g, 232, core);
      b = mix(b, 140, core);
    }
    return [r, g, b];
  }

  if (motifKind === 'aurora_moon') {
    const hillY = HEIGHT * 0.74 + Math.sin(x * 0.015) * 26;
    if (y > hillY) {
      const snowShade = 0.55 + 0.35 * smoothstep(HEIGHT, hillY, y);
      return [
        mix(theme.top[0], 225, snowShade * 0.6),
        mix(theme.top[1], 238, snowShade * 0.68),
        mix(theme.top[2], 255, snowShade * 0.78),
      ];
    }
    const moonX = WIDTH * 0.56;
    const moonY = HEIGHT * 0.34;
    const dOuter = Math.hypot(x - moonX, y - moonY);
    const dCut = Math.hypot(x - (moonX + 26), y - (moonY - 12));
    if (dOuter < 56 && dCut > 46) {
      r = mix(r, 255, 0.92);
      g = mix(g, 240, 0.92);
      b = mix(b, 190, 0.92);
    } else if (dOuter < 88) {
      const halo = Math.pow(1 - dOuter / 88, 2.5) * 0.38;
      r += theme.accent[0] * halo;
      g += theme.accent[1] * halo;
      b += theme.accent[2] * halo;
    }
    return [r, g, b];
  }

  if (motifKind === 'snowman') {
    const bodyD = Math.hypot(x - cx, y - (cy + 74));
    const headD = Math.hypot(x - cx, y - (cy - 18));
    if (bodyD < 68 || headD < 46) {
      const isHead = headD < 46;
      const dist = isHead ? headD / 46 : bodyD / 68;
      const shade = 0.72 + 0.28 * (1 - dist * dist);
      r = 232 * shade;
      g = 240 * shade;
      b = 250 * shade;
      if (Math.abs(y - (cy + 18)) < 9 && Math.abs(x - cx) < 42) {
        r = theme.secondary[0];
        g = theme.secondary[1];
        b = theme.secondary[2];
      }
      if (isHead && Math.abs(y - (cy - 24)) < 3.8 && (Math.abs(x - (cx - 14)) < 4 || Math.abs(x - (cx + 14)) < 4)) {
        r = 30;
        g = 36;
        b = 44;
      }
    }
    const brim = Math.abs(x - cx) < 44 && Math.abs(y - (cy - 60)) < 5;
    const crown = Math.abs(x - cx) < 28 && y >= cy - 104 && y <= cy - 60;
    if (brim || crown) {
      r = theme.top[0] + 24;
      g = theme.top[1] + 24;
      b = theme.top[2] + 30;
    }
    return [r, g, b];
  }

  // shooting_star
  const starX = WIDTH * 0.62;
  const starY = HEIGHT * 0.36;
  const trail = distToSegment(x, y, WIDTH * 0.22, HEIGHT * 0.68, starX, starY);
  const along = Math.max(0, 1 - Math.hypot(x - starX, y - starY) / 260);
  const streak = Math.exp(-(trail * trail) / 24) * along;
  const dx = Math.abs(x - starX);
  const dy = Math.abs(y - starY);
  const crossGlow =
    Math.exp(-(dx * dx) / 28 - (dy * dy) / 2600) +
    Math.exp(-(dy * dy) / 28 - (dx * dx) / 2600);
  const coreGlow = Math.exp(-((dx * dx + dy * dy) / 420));
  r += theme.accent[0] * (streak + crossGlow * 0.7) + 255 * coreGlow;
  g += theme.accent[1] * (streak + crossGlow * 0.7) + 246 * coreGlow;
  b += theme.accent[2] * (streak + crossGlow * 0.7) + 210 * coreGlow;
  return [r, g, b];
};

const renderCard = (index) => {
  const theme = THEMES[index % THEMES.length];
  const motif = MOTIFS[index % MOTIFS.length];
  const rand = seeded(20261203 + index * 997);
  const rgba = Buffer.alloc(WIDTH * HEIGHT * 4);

  const circles = Array.from({ length: 14 }, () => ({
    x: rand() * WIDTH,
    y: rand() * HEIGHT * 0.88,
    r: 16 + rand() * 58,
    alpha: 0.06 + rand() * 0.18,
    useSecondary: rand() > 0.55,
  }));

  const stars = Array.from({ length: 38 }, () => ({
    x: rand() * WIDTH,
    y: rand() * HEIGHT * 0.85,
    r: 1.1 + rand() * 2.8,
    bright: 0.45 + rand() * 0.55,
  }));

  const phase = rand() * Math.PI * 2;

  for (let y = 0; y < HEIGHT; y += 1) {
    const ny = y / HEIGHT;
    const baseR = mix(theme.top[0], theme.bottom[0], Math.pow(ny, 0.9));
    const baseG = mix(theme.top[1], theme.bottom[1], Math.pow(ny, 0.9));
    const baseB = mix(theme.top[2], theme.bottom[2], Math.pow(ny, 0.9));

    for (let x = 0; x < WIDTH; x += 1) {
      const nx = x / WIDTH;
      const aurora =
        0.5 +
        0.5 *
          Math.sin(nx * 4.2 + ny * 2.5 + phase) *
          Math.cos(ny * 3.1 - nx * 1.4 + phase * 0.7);
      let r = baseR + theme.secondary[0] * aurora * 0.07;
      let g = baseG + theme.secondary[1] * aurora * 0.07;
      let b = baseB + theme.secondary[2] * aurora * 0.07;

      for (const circle of circles) {
        const dist = Math.hypot(x - circle.x, y - circle.y);
        if (dist < circle.r) {
          const glow = Math.pow(1 - dist / circle.r, 2.2) * circle.alpha;
          const col = circle.useSecondary ? theme.secondary : theme.accent;
          r += col[0] * glow;
          g += col[1] * glow;
          b += col[2] * glow;
        }
      }

      [r, g, b] = applyMotifPixel(motif.kind, x, y, r, g, b, theme);

      for (const star of stars) {
        const d = Math.hypot(x - star.x, y - star.y);
        if (d < star.r * 2.4) {
          const sGlow = Math.exp(-(d * d) / (star.r * star.r)) * star.bright;
          r += 255 * sGlow * 0.8;
          g += 248 * sGlow * 0.8;
          b += 235 * sGlow * 0.8;
        }
      }

      const vx = (nx - 0.5) * 2;
      const vy = (ny - 0.5) * 2;
      const vignette = 1 - Math.min(0.4, (vx * vx + vy * vy) * 0.2);

      const offset = (y * WIDTH + x) * 4;
      rgba[offset] = clampByte(r * vignette);
      rgba[offset + 1] = clampByte(g * vignette);
      rgba[offset + 2] = clampByte(b * vignette);
      rgba[offset + 3] = 255;
    }
  }

  return { png: encodePng(WIDTH, HEIGHT, rgba), theme, motif };
};

fs.mkdirSync(OUTPUT_DIR, { recursive: true });
for (const file of fs.readdirSync(OUTPUT_DIR)) {
  if (file.endsWith('.png') || file.endsWith('.jpg') || file === 'manifest.json') {
    fs.unlinkSync(path.join(OUTPUT_DIR, file));
  }
}

const manifest = [];
const COUNT = 16;
for (let i = 0; i < COUNT; i += 1) {
  const file = `${String(i + 1).padStart(2, '0')}.png`;
  const { png, theme, motif } = renderCard(i);
  fs.writeFileSync(path.join(OUTPUT_DIR, file), png);
  manifest.push({
    file,
    thumb: file,
    date: theme.date,
    group: `${theme.group} · ${motif.label}`,
  });
}

fs.writeFileSync(
  path.join(OUTPUT_DIR, 'manifest.json'),
  `${JSON.stringify({ version: 2, photos: manifest }, null, 2)}\n`,
  'utf8',
);

console.log(`Generated ${manifest.length} varied festive sample cards in ${OUTPUT_DIR}`);
