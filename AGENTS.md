# AGENTS.md — AI 自动化接入指南

本仓库是一个**开源 3D 极光圣诞回忆树套件**。任何 AI 编程助手（Antigravity、Claude Code、Codex、Cursor、Qoder 等）在协助用户**替换照片、定制配乐与祝福语、构建预览或推送代码**时，请严格遵循以下约定：

---

## 1. 隐私红线（最重要）

1. **绝不提交私人媒体到 Git 仓库**：
   - `.gitignore` 已强制忽略以下路径：
     - `public/memories/`（用户私人照片与缩略图）
     - `public/user-audio/`（用户私人背景音乐）
     - `kit.custom.json`（包含收件人/祝福语/音乐路径的本地私有覆写配置）
   - 若用户要求将修改推送到公开 GitHub 仓库，**必须先运行**：
     ```bash
     npm run check:privacy
     ```
     确保暂存区与跟踪列表里只包含源码与 `public/sample-memories/` 开源示例卡片，且提交历史中不含私人图片/音频。
2. **`public/sample-memories/` 仅保留通用开源示例**，切勿把用户提供的私人照片写入 `public/sample-memories/`、`public/photos/` 或 `src/assets/`。

---

## 2. 一键完成用户定制（推荐工作流）

当用户说“帮我把某个文件夹的照片/这首歌放进圣诞树并改一下祝福语”时，无需手动修改 TSX 代码：

1. 安装依赖（如尚未安装）：
   ```bash
   npm ci
   ```
2. 运行跨平台照片导入脚本（支持递归扫描子目录、自动按目录交错排序、提取日期与目录分组、生成 `320px` 挂件缩略图 + `1000px` 高清预览图）：
   ```bash
   npm run import:photos -- "<用户照片文件夹绝对路径>" \
     --music "<可选音频路径>" \
     --to "<可选收件人>" \
     --message "<可选祝福语>" \
     --theme "aurora"
   ```
   - 可选主题为：`aurora`（极光银，默认）、`emerald`（翡翠绿）、`winter`（冬日蓝）、`crimson`（绯红）。
   - 若当前环境没有 `sips`（macOS）或 `magick` / Python `Pillow`，可临时安装 `npm i -D sharp` 或引导用户使用页面直接拖拽/导入文件夹。
   - 若用户本机已有旧版 `public/memories/` 仅有大图没有 `thumbs/`，可执行：
     ```bash
     npm run import:photos -- --optimize-existing
     ```
3. 核验构建与隐私状态：
   ```bash
   npm run lint
   npm run build
   npm run check:privacy
   ```
4. 启动开发/预览服务：
   ```bash
   npm run dev
   ```

---

## 3. 代码结构速查

- `kit.config.json`：开源默认套件配置（标题、默认主题 `aurora`、均衡画质、开场自动聚拢、默认抓图方式、默认祝福语）。
- `kit.custom.json`：本地私有覆写配置（被 `.gitignore` 忽略，优先于 `kit.config.json`）。
- `src/config/kitConfig.ts`：配置合并与运行期相册加载逻辑（优先 `public/memories/manifest.json`，缺失时自动回退 `public/sample-memories/manifest.json`）。
- `src/scene/`：Three.js 3D 极光场景模块：
  - `AuroraBackdrop.tsx`：无接缝极光天幕与球面星空背景着色器。
  - `SnowMountains.tsx`：360° 极地低多边形雪山轮廓环。
  - `IceLakeGround.tsx`：单遍极光倒影冰湖与三层地面星尘涟漪圈。
  - `CrystalTopStar.tsx`：切面晶体树顶星与八芒衍射星芒着色器。
  - `SpiralRibbon.tsx`：开场螺旋引导光带，散开时顶点变形为双圈星环。
  - `TreeFoliage.tsx`：分层松针粒子着色器（支持波浪点亮与三旋臂星云爆开态）。
  - `TreeOrnaments.tsx`：GPU 实例化金属球/水晶棱柱/礼物盒 + 金色线框铃铛与雪花。
  - `ParticleDecorations.tsx`：彩灯、极光散景与星尘颗粒着色器。
  - `PolaroidOrnaments.tsx`：拍立得挂件（`cover` 比例裁剪、近景候选追踪与爆开环形画廊）。
  - `Snowfall.tsx`：飘雪粒子着色器。
  - `TreeExperience.tsx`：四阶段开场编排、极地视角控制、手掌轨道跟转与后处理 Bloom。
- `src/gesture/`：
  - `handTracking.ts`：关键点几何分析、单手/双手角色锁定、防握拳误触捏合阈值、`shuffle`/`nearest`/`sequence` 选图策略。
  - `GestureController.tsx`：本地 MediaPipe WASM 推理、手掌跟转与惯性控制、平滑双指捏合缩放 ref 输出。
- `src/components/`：
  - `CodeBackdrop.tsx`：左侧半透明诗意代码氛围层。
  - `SceneDock.tsx`：默认收起的可折叠场景调校面板（4 主题、画质、代码氛围开关、重播开场、巡游、截图）。
  - `PhotoFocusOverlay.tsx`：照片预览弹层（手势捏合态为 1/4 精致悬浮卡片 + 60fps `requestAnimationFrame` 阻尼缩放；点击/巡游态支持大图交互与键盘/滑动切图）。
- `scripts/generate-samples.mjs`：零依赖重新生成 `public/sample-memories/` 开源示例卡片。
- `scripts/check-privacy.mjs`：发布前 `.gitignore` 与暂存区隐私检查脚本。
