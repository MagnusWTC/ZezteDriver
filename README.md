# DX ZEZTZ DRIVER // 仮面ライダーゼッツ 3D 变身器

基于 **React + TypeScript + Three.js + Web Audio API**、严格参照万代官方 **「変身ベルト DXゼッツドライバー」** 实物图与说明书开发的 1:1 PBR 3D 变身器模拟器。

## 核心亮点
- **1:1 胸戴斜跨 3D 建模与 9-LED 超发光**：还原 21° 斜跨胸戴姿态（可切换水平展示）、熏黑透明扣盖、标志性青绿中央环、涡轮反射罩、左肩弹出式青绿触发杆 (`レバー`)、右肩退弹键、透明软质发光带 (`透明の軟質パーツ`) 与背面可调胸带。
- **可旋转 Capsem 胶囊与 4 帧像素走马灯动画**：内置 4 款基础系胶囊（`Impact / Stream / Recovery / Wonder`），支持直接在 3D 画面上横向拖动旋转胶囊中环，驱动内部 4 帧像素走马灯动画并点亮全 9 颗超发光 LED。
- **完整官方发声时序与双层零延迟音频引擎**：遵循 **100% TV/DX 原声、零 AI TTS、零假合成音** 规范；内置双层缓存 (`rawBufferCache` + 按需 PCM 解码)、BGM 智能闪避 (30%)、3 频段音频响应灯光与 `BootLoader` 无手势预载解锁。
- **手机 / 平板 / 桌面全端适配与防缩放加固**：自动识别触屏与平板 (`<= 1180px` / `pointer: coarse`)、动态 `hFOV` 防裁切镜头、全局上滑胶囊 2D→3D 抛入动效、搜索框防 iOS 缩放与软键盘高度变化防误缩放加固。
- **高光玩法**：一键经典变身剧场、CODE 主题拍照模式、3D 胶囊全息检视器、手机震动触觉反馈。

## 本地开发
```bash
npm install
npm run dev
```

## 接入 DX 原声音效（零 404 / 零假合成音）
1. 按 [public/sounds/README.md](public/sounds/README.md) 中的文件名清单，将采集到的 DX / TV 原声 `.mp3` 或 `.wav` 放入 `public/sounds/`；
2. 运行索引脚本更新清单：
   ```bash
   npm run sync-sounds
   npm run audit:assets
   ```
3. 重新启动或构建即可自动激活双层预加载与全部原声联动。

## Web 多端免费发布指南

### 渠道 A：GitHub Pages（全球免费托管）
项目已内置 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)：
1. 将代码推送至 GitHub 仓库的 `main` 分支；
2. GitHub Actions 会自动编译 `dist/` 并发布到 `gh-pages` 分支；
3. 在仓库 `Settings → Pages` 中将 Source 设为 `Deploy from a branch` → `gh-pages` `/ (root)` 即可访问。

### 渠道 B：Cloudflare Pages（国内直连自定义子域名）
项目已配置 `base: './'` 相对路径与 [public/_headers](public/_headers)：
1. 在 Cloudflare Pages 关联 GitHub 仓库的 **`main`** 分支（勿选 `gh-pages`）；
2. 构建命令填 `npm run build`，输出目录填 `dist`，环境变量建议设置 `NODE_VERSION=20`；
3. 在 DNSPod / 阿里云 DNS 为未使用的子域名（如 `zeztz.yourdomain.com`）添加一条 `CNAME` 指向 `<project>.pages.dev`（精确子域名 CNAME 优先级高于泛解析 `*`，不影响主站）；
4. 如家庭路由器/旁路由开启了泛域名内网回环重写，请使用 **4G/5G 移动流量** 校验公网 HTTPS 生效情况。
