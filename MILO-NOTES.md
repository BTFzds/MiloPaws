# Milo 花色改动说明

本仓库由 <https://github.com/7wdn/7paws> v0.6.0 源码复制而来，作为独立项目维护。
在原有 13 种内置花色之外，新增了一个内置花色 **Milo**（黑白奶牛配色，参考用户提供的 Milo 照片）。

## 效果

- 黑色头脸 / 背部 / 尾巴，白色胸兜（bib）、白色口鼻、鼻梁上一条白色"开脸"竖纹、四只白袜子、金色眼睛、黑色鼻头。
- 预览：`pnpm dev` 后访问 `http://localhost:1420/?previewCoat=milo`
- 设置面板「外观」里会多出一个 Milo 按钮，和内置花色一起切换。

## 改了哪些文件

| 文件 | 改动 |
| --- | --- |
| `public/vendor/7paws.js` | ① `COATS` 数组末尾新增 `milo` 条目（配色 + `pattern: 'tuxedo'` + 袜子 `leg`/`legFade`）；② `paintCoat()` 新增 `tuxedo` 绘制分支：白色胸兜（贝塞尔平滑面板）+ 白色口鼻 + 鼻梁开脸；③ 新增鼻子贴片 `M.nose`，让黑白脸不至于读成"空白脸"；④ 花色贴图分辨率 `TEX` 256 → 512，边缘更干净。 |
| `src/pet/coats.ts` | `CoatPattern` 增加 `"tuxedo"`；`COATS` 末尾新增 Milo 条目（供设置面板色块与 `?previewCoat=` 校验使用）。 |
| `src/settings.ts` | 花色色块新增 `tuxedo` 配色（黑底 + 白色胸兜的 radial-gradient）。 |
| `src/i18n.ts` | 三种界面语言各新增一条 `coat.milo`（统一显示为 "Milo"）。 |
| `src-tauri/src/config.rs` | `COATS` 白名单加入 `"milo"`，保证设置里能持久化该花色、且不会被当成非法值回退。 |

> 说明：渲染器 `public/vendor/7paws.js` 是 `scripts/gen-cat3d.py` 从 `scripts/cat3d-source.html` 生成的产物，
> 但这两个生成器脚本不在发布包里，所以本次直接改的是产物文件（文件头注释也写了 "Do not edit"，
> 如果你之后拿到生成器，应把同样的改动搬回 `cat3d-source.html` 再重新生成）。

## 花色参数（`COATS` 里的 milo 条目）

```js
{ id: 'milo', name: 'Milo', pattern: 'tuxedo',
  fur: '#1a1b1e',        // 黑色主体
  patch: '#fbf8f1',      // 白色：胸兜 / 口鼻 / 袜子 / 脚掌
  line: '#8b8f86',       // 轮廓与尾端
  eye: '#d2ad3c',        // 金琥珀色眼睛
  whisker: '#fbf8f1', whiskerOut: '#e9e5da',
  stripe: '#1a1b1e', inner: '#2b2622',
  leg: '#fbf8f1', legFade: [0.52, 0.58] }   // 袜子高度
```

绘制坐标约定（`paintCoat`）：u 绕身体一圈，`0.25` 是正对镜头，`0.75` 是背面；v 从下到上 `0..1`。

- 胸兜面板：`panel(b, 0.25, vTop=0.88, vBot=0.40, wTop=0.055, wMid=0.135, wBot=0.105)`
- 口鼻：头部椭圆 `x=0.25, y=0.225, rx=0.108, ry=0.075`
- 开脸竖纹：从 `y=0.265` 到 `y=0.47`，底部半宽 `0.030`、顶部 `0.012`

调整建议：想更"白"，加大 `wMid/wBot` 或把 `vBot` 调小；想要更小的白爪子，把 `legFade` 两个值调大。

## 另一种不需要重新编译的用法（已在你的电脑上生效）

7paws 自带「我的猫」自定义花色：`%APPDATA%\7paws\cats.json` 是一个数组，App 每 400ms 检查 mtime 并热加载。
本次已往里面追加了一只 `milo` 自定义猫（黑底 + 白色胸兜/口鼻/开脸 spot + 金眼），并把 `settings.json` 的 `coat` 切成 `milo`。
它的限制是：自定义猫不能给腿加"袜子"（腿色跟随 `fur`），所以只有白脚掌；内置版才有完整白袜子。

## 构建

前端：`pnpm install && pnpm build`
桌面端可用：`pnpm tauri:build`（需要 Rust 工具链 + MSVC C++ 生成工具 + WebView2）。
本机当前没有装 Rust 与 MSVC C++ 组件，所以本次没有产出 exe；改动已通过 `pnpm build` 的 `tsc` 类型检查与浏览器预览验证。

---

## 第三轮：按内置 schema 从照片重新取色（2026-12-11）

用 `get_cat_schema` 的口径（fur / patch / accent / eye + spots）对三张 Milo 照片做了像素统计（黑毛/白毛按明度分层，虹膜按色相筛金黄像素，鼻头取面部中央暗部），得到：

| 部位 | 实测值 | 用到的值 | 说明 |
| --- | --- | --- | --- |
| 主体黑毛 `fur` | `#111011`（milo2）/ `#0d0d0a`（正脸） | `#141314` | 原本 `#1a1b1e` 偏灰，压暗后黑得更干净 |
| 白毛 `patch` | `#f7f6f5`（剪影）/ `#dddbd0`（室内） | `#f8f5ee` | 取两者之间偏亮，屏幕小尺寸下不发灰 |
| 虹膜 `eye` | 最亮 1/3 平均 `#ab8f52`，峰值 `#ba9d5b` | `#c8a94a` | 照片偏低饱和，卡通化时提了一点饱和 |
| 鼻头 `nose` | 面部中央暗部 `#14140f` | `#2b2321` | 纯黑会糊成一片，留一点暖棕 |
| 耳内 `inner` | 玫瑰色像素均值 `#776867` | `#8f7370` | 提亮以便在黑耳上看得见 |
| 袜子/爪子 `leg` | 同白毛 | `#f8f5ee` | 前腿从肩部就转白（照片里前腿整条是白的） |

同时调整了形状：胸兜上窄下宽（throat 0.042 → chest 0.118 → belly 0.100），白口鼻略放大，鼻梁开脸从 `y 0.265` 到 `0.47`，`legFade` 改成 `[0.08, 0.16]` 让前腿整条变白。

`src/settings.ts` 里 9 个调色槽的「还原默认值」也同步成了实测色，改乱了点一下就能回到这个状态。

另外把 `src-tauri/src/mcp.rs` 的 `get_cat_schema` 补上了 `builtin_coat_parts` 段：说明内置花色按部位取色，以及 `settings.coatTuning` 的存储格式——这样 AI 客户端读 schema 时也知道这些部位能调。

取色脚本留在 `tools/measure_milo.py`，换成新照片可直接重跑。

### 增加白面积（同日第二轮）

用户反馈「肚子和脸的白太少」，形状按照片重排：

- 胸兜面板 `panel(b, 0.25, vTop=0.94, vBot=0.10, wTop=0.048, wMid=0.132, wBot=0.140)`：胸口略收（露出黑色肩线），肚子放宽到 `0.140`，一直白到腹部下缘
- 白口鼻椭圆 `rx 0.150 / ry 0.098 @ v 0.230`：白从眼睛下方一直铺到下巴，两侧仍留黑色脸颊
- 开脸竖纹加宽到 `wN 0.027`，从鼻头 `y 0.275` 拉到 `0.485`
- 前腿整条白（`legFade [0.08, 0.16]`），与胸兜连成一片，和照片里"白胸+白前腿"一致

### 手绘花色烘焙（2026-12-11）

- 用户导出的 `milo-paint.json` 由 `tools/bake_paint.py` 烘焙成 `public/coats/milo-head.png` / `milo-body.png`：
  - 身体层：`v < 0.42` 的白全部剪掉（肚子白收小），两侧 `|u-0.25| > 0.20` 收边（两侧保持黑）
  - 两层都过 1.3px 高斯，和程序化毛色的羽化边一致
- 渲染器：`paintCoat()` 在 tuxedo 分支里先盖手绘层、再画开脸，所以开脸永远是最清晰的那一层
- `main.ts`：启动时若没有用户手绘（localStorage 空），自动加载这套烘焙贴图
- 想换一版：重新导出手绘 → `python tools/bake_paint.py` → 刷新
