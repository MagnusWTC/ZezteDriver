# DX Zeztz Driver 原声音效素材放入指南

遵循 `kamen-rider-driver-dev` 规范，本项目**绝不使用 AI TTS 或假合成音效**，所有发声均绑定 100% TV / DX 原声录音文件。

## 使用方法
1. 将采集到的 DX ゼッツドライバー / TV 原声 `.mp3`（或 `.wav`）按下方文件名放入本目录 `public/sounds/`；
2. 在项目根目录运行：
   ```bash
   npm run sync-sounds
   ```
   脚本会自动扫描本目录并更新 `public/sounds/manifest.json`（确保浏览器零 `404` 报错，且自动启用双层零延迟预加载 + BGM 智能闪避 + 3 频段音频响应灯光）；
3. 可运行 `npm run audit:assets` 检查已接入与待补充的音轨覆盖率。

## 音轨槽位清单

### 1. 机械音效 (Mechanical)
- `mech_power_on.mp3` — 电源启动音（ゼッツドライバー！）
- `mech_capsem_insert.mp3` — 胶囊装填卡扣声
- `mech_lever_pop.mp3` — 触发杆弹出声
- `mech_lever_press.mp3` — 触发杆按压声
- `mech_capsem_spin.mp3` — 胶囊旋转棘轮声
- `mech_capsem_release.mp3` — 胶囊退弹释放声
- `mech_finisher_charge.mp3` — 必杀技 3 连击蓄能声
- `mech_overdrive_charge.mp3` — 超必杀 4 连击蓄能声

### 2. 四大基础胶囊音轨 (Capsem)
以 `impact`（冲击）、`stream`（激流）、`recovery`（治愈）、`wonder`（奇境）为前缀：
- `<id>_insert.mp3` — 装填识别音
- `<id>_standby.mp3` — 装填初始待机音
- `<id>_lever_call.mp3` — 压杆唱名（例：インパクト！）
- `<id>_mezamero_loop.mp3` — 变身待机循环（メツァメロ！メツァメロ！）
- `<id>_henshin.mp3` — 完整变身音（グッドモーニング！ライダー！ゼ・ゼ・ゼッツ！……）
- `<id>_ability.mp3` — 变身后旋转胶囊的能力技音效
- `finisher_standby_loop.mp3` — 必杀待机循环音
- `<id>_banish.mp3` — 3 连压杆必杀音（……バニッシュ！）
- `<id>_over_banish.mp3` — 4 连压杆超必杀音（……オーバーバニッシュ！）

### 3. 角色原声台词 & 处刑曲 BGM
- `quote_baku_henshin.mp3` — 万津莫变身台词
- `quote_baku_nightmare.mp3` — 万津莫战斗台词
- `quote_zero_activate.mp3` — CODE 司令官ゼロ语音
- `bgm_zeztz_main.mp3` — 主题曲（默认预载）
- `bgm_zeztz_battle.mp3` — 战斗处刑曲
