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
