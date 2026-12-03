import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const REQUIRED_IGNORES = ['public/memories/', 'public/user-audio/', 'kit.custom.json'];
const PRIVATE_PREFIXES = ['public/memories/', 'public/user-audio/', 'kit.custom.json', 'dist/'];
const ALLOWED_LARGE_PREFIXES = ['public/models/', 'public/mediapipe/'];
const MAX_TRACKED_MEDIA_BYTES = 1024 * 1024; // 1 MB

const errors = [];
const warnings = [];

const gitignorePath = path.resolve(process.cwd(), '.gitignore');
if (!fs.existsSync(gitignorePath)) {
  errors.push('缺少 .gitignore 文件');
} else {
  const gitignore = fs.readFileSync(gitignorePath, 'utf8');
  for (const rule of REQUIRED_IGNORES) {
    if (!gitignore.split(/\r?\n/).some((line) => line.trim() === rule)) {
      errors.push(`.gitignore 缺少隐私保护规则：${rule}`);
    }
  }
}

try {
  const tracked = execSync('git ls-files', { encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);
  const staged = execSync('git diff --cached --name-only', { encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);

  const combined = new Set([...tracked, ...staged]);
  for (const file of combined) {
    if (PRIVATE_PREFIXES.some((prefix) => file === prefix.replace(/\/$/, '') || file.startsWith(prefix))) {
      errors.push(`检测到私人或敏感路径被 Git 跟踪/暂存：${file}`);
      continue;
    }

    const fullPath = path.resolve(process.cwd(), file);
    if (
      fs.existsSync(fullPath) &&
      fs.statSync(fullPath).isFile() &&
      /\.(jpe?g|png|webp|heic|mp3|wav|m4a|mp4|mov)$/i.test(file) &&
      !ALLOWED_LARGE_PREFIXES.some((prefix) => file.startsWith(prefix)) &&
      !file.startsWith('public/sample-memories/')
    ) {
      const size = fs.statSync(fullPath).size;
      if (size > MAX_TRACKED_MEDIA_BYTES) {
        warnings.push(`仓库内存在较大媒体文件（${(size / 1024 / 1024).toFixed(2)} MB）：${file}`);
      } else {
        warnings.push(`仓库内包含非 sample-memories 的媒体文件：${file}`);
      }
    }
  }
} catch {
  warnings.push('当前目录尚未初始化 Git 仓库或无法读取 git 状态，已跳过暂存区扫描');
}

if (warnings.length > 0) {
  console.log('隐私提醒：');
  for (const warning of warnings) console.log(`  - ${warning}`);
}

if (errors.length > 0) {
  console.error('隐私检查未通过，请勿直接推送到 GitHub：');
  for (const error of errors) console.error(`  ✗ ${error}`);
  process.exit(1);
}

console.log('✓ 隐私检查通过：私人照片、音频与自定义配置均与 GitHub 隔离。');
