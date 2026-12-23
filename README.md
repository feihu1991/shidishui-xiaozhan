# 十滴水

经典 6×6「十滴水」抖音小站互动内容，竖屏 9:16，纯 Canvas 2D 绘制。

**试玩：** https://feihu1991.github.io/shidishui-xiaozhan/  
**直接进详情：** https://feihu1991.github.io/shidishui-xiaozhan/?scene=detail

![封面](docs/cover.png)

## 经典规则

- 棋盘 6×6，每格可能有 1~4 级绿水珠，也可能为空。
- 游戏开始给 10 滴水；每点一次格子消耗 1 滴，给该格加 1 级（空格变成 1 级）。
- 水珠满 4 级后再加水就会爆裂：自身清空，向上下左右各射出一颗飞溅水滴。
- 飞溅水滴穿过空格，碰到该方向上的第一颗水珠就让它升 1 级；升满爆裂后会继续连锁。
- 一次点击里每连爆 3 次奖励 1 滴水；清空棋盘过关，再奖励 1 滴水。
- 水用完且棋盘还没清空就结束；清空棋盘会自动进入下一关，盘面随机生成，越往后水珠越多。

## 画面与动画

- 6×6 玻璃棋盘，经典绿水珠按 1~4 级变大，带折射高光、内部小气泡和 4 级脉冲光环。
- 右上角大水滴是剩余水滴数；点格子时会有一滴小水珠从大水滴飞向格子。
- 加水有落水涟漪和果冻回弹；爆裂时有闪白、冲击环、水珠飞溅和轻微棋盘震动。
- 四向飞溅水滴带拖尾；连爆会实时显示「连爆 ×N」，每 3 连爆弹出奖励。
- 过关有「过关！」飘字与星光，下一关的水珠会错峰弹出；失败会显示「水用完了」和「再来一局」。
- 背景是流动的水光、气泡和光斑；音效为包内预制的 44.1kHz MP3，运行时用 Web Audio 解码播放。

更多截图：[详情页](docs/screenshot-detail.png) · [连爆瞬间](docs/screenshot-chain.png) · [过关](docs/screenshot-clear.png) · [失败](docs/screenshot-gameover.png)

## 抖音小站适配

- `scenes/feed.js` 与 `scenes/detail.js` 是两个独立场景，共用 `game/engine.js` 里的同一盘棋，进详情会接着 Feed 的进度。
- Feed 只使用独立单击，没有双击、连击计数或拖动判定。
- 入口用 `dy.deferFeedReady()` 上报首屏就绪；安全区用 `dy.watchSafeArea()`（兼容旧接口），切页/切后台统一用 `dy.onLifecycleChange()`。
- 最高关卡、静音偏好只通过 `dy.loadArchive()` / `dy.saveArchive()` 读写，首次读档成功后才保存。
- 按 720×1560 设计，所有布局和命中区在尺寸/安全区变化时重排；无外链、无外部网络请求。
- 中文字体打包为 `fonts/NotoSansSC-Subset.ttf` 与 `fonts/NotoSansSC-Bold-Subset.ttf`（SIL OFL 1.1，许可证在 `fonts/LICENSE`）。
- 帧率持续偏低时会自动逐档降低画布像素密度，保证低端机也能流畅运行。

> 当前仓库里的 `douyin-interact-bridge-sdk.js` 是**网页试玩模拟层**，提供 `dy.*` 接口和 Feed/详情切换。转到抖音小站时，官方 CLI 会替换成它自带的 SDK；业务代码只调用官方也提供的 `dy.*` 接口。

## 本地运行

```bash
python3 -m http.server 8766
```

打开 `http://127.0.0.1:8766/`；加 `?scene=detail` 可直接冷启动详情页。

规则测试：

```bash
node tools/engine-test.mjs
```

## 抖音小站上传状态

**尚未上传/投稿到抖音小站。** 官方 CLI 的 `template`、`check` 都需要先登录抖音并具备小站使用资格；当前执行会返回 `还没登录`。拿到资格并完成抖音扫码授权后：

1. 安装官方抖音小站 CLI 与 skill（官方安装指南）。
2. `douyin-interact-bridge-cli login --json` 完成抖音扫码授权，并核对 `auth status --require-access --json`。
3. `check . --json`、`preview . --no-open` 校验和试玩；按 `errors` 修正。
4. `upload . --title "十滴水" --cover docs/cover.png --json`，再 `publish . --json` 打开投稿页确认。

注意：**每个互动内容只投稿一次，投稿后不能再更新**；投稿前先在官方模拟器里完整试玩。

官方入口：[CLI 安装指南](https://creator.douyin.com/doubridge/interact_bridge_cli/install.md) · [创作手册](https://bytedance.larkoffice.com/wiki/P0Xpw9opjiWSTGkRJAwcQGHhneo) · [小站门户](https://creator.douyin.com/doubridge)

## 目录

```
index.html                    入口画布
main.js                       安全区、生命周期、场景切换、Ready、自适应分辨率
scenes/feed.js                推荐流场景（独立单击）
scenes/detail.js              详情页场景（含重开）
game/engine.js                经典十滴水规则、连锁、奖励、关卡生成
game/layout.js                720×1560 布局与点击命中
game/render.js                水珠、棋盘、飞溅、粒子、飘字、结算
game/audio.js                 包内 MP3 音效播放
game/font.js                  中文字体加载
game/progress.js              dy 云存档
douyin-interact-bridge-sdk.js 网页试玩 dy 模拟层
fonts/                        子集字体 + OFL 许可证
assets/audio/                 44.1kHz 单声道 MP3 音效
docs/                         截图、封面、作品说明
tools/engine-test.mjs         规则测试
openplay.json                 详情入口声明
```
