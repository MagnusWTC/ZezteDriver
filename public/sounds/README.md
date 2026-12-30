# DX Zeztz Driver 原声音效素材放入指南

播放使用本地录音文件。部分音效由现有录音剪辑或暂用同一胶囊的唱名，未全部核实为独立实机原声。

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
- `mech_finisher_charge.mp3` — 虚空旧版第 3 次蓄能声
- `mech_overdrive_charge.mp3` — 虚空旧版第 4 次蓄能声

### 2. 四大基础胶囊音轨 (Capsem)
以 `impact`（冲击）、`stream`（激流）、`recovery`（治愈）、`wonder`（奇境）为前缀：
- `<id>_insert.mp3` — 装填识别音
- `<id>_standby.mp3` — 装填初始待机音
- `<id>_lever_call.mp3` — 压杆唱名（例：インパクト！）
- `<id>_mezamero_loop.mp3` — 变身待机循环（メツァメロ！メツァメロ！）
- `<id>_henshin.mp3` — 完整变身音（グッドモーニング！ライダー！ゼ・ゼ・ゼッツ！……）
- `<id>_ability.mp3` — 变身后旋转胶囊的能力技音效
- `zeztz_charge_loop.mp3`、`zeztz_over_loop.mp3` — 必杀、超必杀待机循环音
- `<id>_banish.mp3` — 3 连压杆必杀音（……バニッシュ！）
- `<id>_over_banish.mp3` — 4 连压杆超必杀音（……オーバーバニッシュ！）

### 3. 角色原声台词 & 处刑曲 BGM
- `quote_baku_henshin.mp3` — 万津莫变身台词
- `quote_baku_nightmare.mp3` — 万津莫战斗台词
- `quote_zero_activate.mp3` — CODE 司令官ゼロ语音
- `bgm_zeztz_main.mp3` — 主题曲（默认预载）
- `bgm_zeztz_battle.mp3` — 战斗处刑曲

### 4. SP-05 特工胶囊（Agent Capsem）

本地试听音源：Aseru Teru 3 在 YouTube 发布的《ゼッツエージェンドリーム 変身音&必殺音》（视频 ID：`gcfzTgU75Lk`）。这是第三方录音剪辑，不是官方分轨。音频仅供本地使用，不随代码提交，公开发布前需取得授权或替换素材。

下表为原视频时间（秒），文件名为 `agent_<后缀>.mp3`。剪辑后统一降低 11 dB，首尾短淡入淡出。

| 后缀 | 起止时间 | 用途 |
| --- | --- | --- |
| `insert` | 0.09–3.02 | 装填 |
| `standby` | 3.02–5.02 | 装填待机循环 |
| `lever_call` | 5.82–8.34 | 按杆唱名 |
| `mezamero_loop` | 8.34–15.39 | 变身待机循环 |
| `henshin` | 15.39–38.80 | 变身 |
| `ability` | 29.95–31.99 | 已停用：截自变身段 |
| `charge_loop` | 43.85–46.66 | 两种必杀共用的蓄力循环 |
| `banish` | 59.18–64.66 | 初版普通必杀（截自超必杀段） |
| `over_banish` | 49.59–67.49 | 超必杀 |

特工普通必杀恢复初版 `agent_banish.mp3`，旋转技能沿用超梦的 `exdream_ability.mp3`。旋转与超梦一样先播放 `mech_capsem_spin.mp3`，不再走单独的 Agent 唱名回退。装填、变身、按键、蓄力循环与超必杀仍用特工自己的音轨。

#### SP-04 黄金泽兹

恢复初版 `zeztz_gold_ability.mp3`、按键、两档必杀待机及低音量同步旋转声。初版技能本身与变身尾段相同，并非独立技能录音。初版发布包内的三条长音轨含有前一阶段的声音，保留原 MP3，在解码后、音量分析和特效计时前按下表截去片头。仅对时长与旧文件相符（±0.06 秒）的 MP3 生效。

| 文件 | 原始时长（秒） | 起播点（秒） | 播放时长（秒） |
| --- | ---: | ---: | ---: |
| `zeztz_gold_henshin` | 27.820 | 4.495 | 23.325 |
| `zeztz_gold_banish` | 12.000 | 2.284 | 9.716 |
| `zeztz_gold_over_banish` | 14.500 | 2.716 | 11.784 |

### 5. UP-02 Booster 胶囊（泽兹驱动器）

泽兹驱动器实机演示（YouTube 视频 ID：`XRbk5ciH2Ds`），仅供本地试听。`booster_insert.mp3` 取自 10.750–12.960 秒，`booster_standby.mp3` 取自 12.960–16.966 秒。其余六段沿用本地 Booster 录音，与演示中的唱名、变身待机、变身、能力技、必杀及超必杀逐段比对。未使用领主三号版本。

### 6. Invoker 装填待机（第一段）

- `lord_invoker_standby.mp3`：领主三号、五号、六号共用，来自本地 `lord.251.webm` 的压杆前循环（2.680–6.176 秒，48 kHz，167800 采样点，42 ms 交叉淡化）。这是第三方参考剪辑，不是厂商独立分轨。
- `knight_invoker_standby.mp3`：特殊战士 NOX（抹除）专用，当前仍缺少能确认无机械杂音的独立装填待机音源。缺失时只播装填声，不用领主或暗影音频代替。
- 压杆后领主使用各自 `<id>_mezamero_loop.mp3`，抹除使用 `knight_transform_loop.mp3`；暗影、枪械、狂狼使用 `nox_transform_loop.mp3`，午夜暗影使用 `midnight_transform_loop.mp3`。

### 7. NOX 与骑士唤临器：录音剪辑及待补项

虚空（DK-02）按原版本保留，不套用 NOX 单档必杀规则：装填后使用 `nox_standby.mp3`，压杆后使用 `void_lever_call.mp3` 和 `void_mezamero_loop.mp3`，变身、能力技及两档必杀也保留原文件。

暗影、枪械、狂狼和午夜暗影的装填/解锁流程已经改为独立单轨：装填后循环 `nox_rotation_loop.mp3`，解锁后分别进入 `nox_transform_loop.mp3` / `midnight_transform_loop.mp3`。新增循环来自公开音效合集的电子扫描片段，做了 55 ms 接缝淡化；它不使用带胶囊转动机械噪声的实机长录音。

| 新文件 | 来源与剪辑范围 | 用途 |
| --- | --- | --- |
| `nox_rotation_loop` | `BV1uokjBqE1U`，源片段约 4.33 秒起，裁出 4.02127 秒，接缝相关系数约 0.996 | 暗影、枪械、狂狼、午夜暗影装填后循环 |
| `nox_transform_loop` | `shadow_mezamero_loop` 从 0.450 起取 3.097 秒 | 暗影、枪械、狂狼变身待机 |
| `midnight_transform_loop` | 午夜暗影待机从 0.380 起取 3.094 秒 | 午夜暗影变身待机 |
| `midnight_shadow_insert` | `BV14i7a6SEfq` 0.168–3.815 | 午夜暗影装填，去除旧版两处撞击 |
| `midnight_shadow_lever_call` | `BV14i7a6SEfq` 9.521–11.874 | 午夜暗影连接唱名 |
| `shadow_skill`、`gun_skill`、`wolf_skill` | `BV1uokjBqE1U` 37.048–43.660、108.397–116.120、163.941–171.770 | 滑动、唱名、效果完整技能单轨 |
| `shadow_banish`、`gun_banish`、`wolf_banish` | 同上 62.983–76.790、117.733–131.100、173.692–187.420 | 对应必杀单轨 |
| `knight_transform_loop` | `erase_mezamero_loop` 从 0.180 起取 6.297 秒 | 抹除变身待机 |
| `nox_finisher_loop` | `midnight_shadow_over_banish` 从 0.450 起取 3.013 秒 | 四种 NOX 形态暂共用必杀待机 |
| `gun_transform`、`midnight_transform` | `gun_henshin` 从 0.600、`midnight_shadow_henshin` 从 0.390 至末尾 | 枪械、午夜暗影变身 |
| `midnight_shadow_skill`、`midnight_nova_blaze` | `BV14i7a6SEfq` 49.835–54.770、65.379–80.170 | 午夜暗影能力技、必杀 |

暗影、枪械、狂狼在装填时播放各自的 `*_lever_call.mp3`；午夜暗影先播装填，再播连接唱名。解锁后直接进入变身待机。抹除装填使用通用装填音，压杆才播唱名，保留两档必杀。操作顺序参考万代说明书 2811664、2812230、2783127 第 4 页，不能据此确认每段录音的内容。

### 8. 按键、能力技与必杀分轨

下列时间单位为秒，文件名省略 `.mp3`。旧文件可能仍在磁盘上，应以 `src/data/capsems.ts` 的播放映射为准。

| 文件 | 来源及时间（秒） |
| --- | --- |
| `zeztz_press_1` 至 `_4` | `BV15Wa4zeEB8` 第 2P，三连按 0.068–1.042、1.042–2.002、2.002–2.974；第四下单取四连按 20.354–21.335，音色与第三下接近，不包含后续待机 |
| `zeztz_swipe`、`zeztz_charge_loop`、`zeztz_over_loop` | `std.251.webm`，56.765–57.275；64.173 起取 3.4264；93.303 起取 3.426 |
| `lord_press_1` 至 `_4` | `lord.251.webm` 连按分界 66.394、67.743、69.102、70.457、72.345；原录音音色接近 |
| `lord_insert`、`lord_charge_loop`、`lord_over_loop` | 同上，0.065–2.625；46.690 起取 3.3238；72.530 起取 4.190 |
| `lord_execution`、`lord_verdict`、`lord_over_execution` | 同上，60.750–65.550、79.847–81.032、84.650–90.800；仅在各自完整录音缺失时回退，不含 Booster 唱名 |
| `agent_press_1` 至 `_4`、`agent_name` | `hq.251.webm` 连按分界 39.680、40.730、41.730、42.756、43.770；装填时的 Agent 唱名 1.655–2.590，不使用压杆 Full Rise |
| `code_cat_name`、`zeztz_gold_name` | 各自 `_lever_call`，1.054–1.971、1.120–2.260 |
| `punish_over_loop` | 原 `punish_over_banish` 从 0.520 起取 2.75867；超必杀释放另见第 10 节 |
| `orderm_henshin_nr`、`catastrom_henshin_nr` | 本地 `_henshin` 做低频清理、保守频谱降噪及侧声道衰减，可能仍有背景声；非无背景分轨 |

### 9. 灾厄和秩序：顶部按钮与待机

按万代说明书 2811921 第 4–6 页，装填后扳机保持下压。装填唱名沿用本地 `<id>_lever_call`（历史文件名），直接进入各自的 `<id>_awaken_loop`，按顶部变身。变身后短按顶部三次：前两次分别播放电子确认音，随后进入必杀待机；第三次停止循环，播放确认音和对应模式的释放唱名及效果。旋转不能提前释放。长按顶部 3 秒后松开为能力技。

按压和必杀待机改用独立音效视频，不混入旧实机演示的按键和风扇录音，也不叠加通用旋转声。两种模式共用相同的按压音色；第一、二次取自不同视频，并非两种不同的唱名。第三次仅取各自必杀视频的释放段，排除视频开头连续按压的声音。以下时间为 B 站视频时间（秒），非官方分轨。旧的 1.347 秒 `_over_loop` 和两种 `_over_release` 不再用于双魇梦。

| 文件 | 来源与剪辑 |
| --- | --- |
| `catastrom_top_1`、`orderm_top_1` | `BV1BeZFBGEBg` 0.039–2.1695 |
| `dualmare_top_2` | `BV16vPTzjEdo` 1.202–3.2905，连按中的第二下 |
| `dualmare_charge_loop` | `BV1BeZFBGEBg` 4.9225 起取 132562 个采样点，55 ms 接缝淡化 |
| `catastrom_crusher` | `BV1BeZFBGEBg` 0.039–2.177 + `BV1zDc6zeEu4` 69.883–83.140 |
| `orderm_ender` | `BV1BeZFBGEBg` 0.039–2.177 + `BV1EDc6zeEy3` 62.411–74.100 |
| `catastrom_awaken_loop`、`orderm_awaken_loop` | 各自 `*_mezamero_loop` 开头约 3.421 / 3.461 秒，50 ms 接缝淡化 |

### 10. 其他能力技与必杀补录、质量审计

下表按 B 站视频时间（秒）标记，Code Cat 另列。第 7–10 节的参考片段不是厂商无损分轨。完整技能含滑动、唱名和效果，直接播放单轨，不再叠加通用机械声。Booster 沿用 `booster_ability`。

| 文件前缀 | 视频 ID | `_skill`、`_name` | `_execution`、`_over_execution` |
| --- | --- | --- | --- |
| `extra` | `BV1mbwczuEYh` | 47.045–54.720、49.312–50.618 | 64.437–77.270、85.886–100.180 |
| `shock` | `BV1wJwFztEuc` | 46.122–53.970、48.388–49.755 | 64.437–77.360、85.886–100.360 |
| `panic` | `BV11vwczNEVc` | 45.587–55.050、47.842–49.240 | 64.437–77.360、85.886–100.360 |

| 文件 | 来源及时间（秒） |
| --- | --- |
| `erase_skill`、`erase_name`、`erase_banish`、`erase_over_banish` | `BV1Ut2fBwEUn` 34.895–40.065、36.780–37.746、47.659–57.730、65.300–76.120 |
| `punish_ability`、`punish_normal`、`punish_over_release` | `BV1eKoTBDEVs` 42.060–53.980、64.575–76.985、89.355–101.050 |
| `darkness_lever_call` | `BV1wxuw6iE8j` 4.900–6.935 |
| `code_cat_skill` | 本地 `zeztz_swipe` 0–0.510 接既有 YouTube `3y62rP6akEs` 410.590–414.920 的唱名和效果，移除原风扇前段，仍非独立高清音源 |

**筛查方法与已知限制**

- 将非 BGM、非台词文件解码至 48 kHz，对比峰值、频谱和开头 2.5 秒的高频脉冲（20 ms 窗、5 ms 步进、9 kHz 以上幅度和，突出度至少 10 dB，间隔至少 20 ms）。领主六技能、普通和超必杀分别从 47、43、39 降至 1、1、1；领主三技能 34→2，领主五 20→1，抹除 29→2。电子音也会产生脉冲，计数不是噪声百分比，不能代替逐段听审。
- 仅修正增益、不重新编码：`booster_mezamero_loop` 约 -3.01 dB；惩戒的 `henshin`、`insert`、`lever_call`、`mezamero_loop`、`standby` 以及停用的 `banish`、`over_banish` 约 -9.03 dB。降低解码峰值不等于恢复原来失真的细节。
- 黑暗星闪变身、两档必杀的 99.9% 累积能量频率约 4.9 kHz，技能未核实为独立音源。通用 `zeztz_swipe` 和两档必杀待机、Booster 部分旧录音也仍偏窄带。虚空按要求保留原版。上述均未以提高编码码率冒充换源。
- 当前映射仍缺 `knight_invoker_standby`。特工使用超梦的旋转和初版普通必杀，黄金使用初版技能，不再要求额外的独立文件。

补录后运行 `npm run sync-sounds` 和 `npm run audit:assets` 并刷新页面。审计检查路由及文件重复；本地音频受 Git 忽略规则约束，发布前应确认第三方素材授权。
