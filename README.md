# @may-today/mbp

Mayday Blue 预设格式 MBP 1 的共享实现：类型、解析与序列化、文本修复、编辑操作、颜色名表和时间轴计算。小程序（含 `preset` 云函数）、mayday.blue 网页版和场控台都从这里取，不再各自复制。

**本包永远不放颜色包。** 颜色只有名字、预览色和不透明编号。真正的 16 字节颜色包和生成算法（小程序 `packets.wasm` 里的 `encryptBlock`）留在小程序仓库，场控台只带导出并混淆过的查表结果。`bun run check:dist` 会扫描将要发布的文件，出现 32 位十六进制、颜色包生成代码、引用 `lightstick` 或 `.wasm`，或 `dist` 以外的文件就失败；发布前和 CI 都会跑。

界面组件也不在这里：小程序用 Taro + Skyline，网页版用 React DOM，场控台用原生 DOM，各自实现方格、时间轴、光轨视图。

## 模块

| 导入路径 | 内容 |
| --- | --- |
| `@may-today/mbp` | 格式本身：`parsePreset`、`serializePreset`、`parseTime`、`formatTime`、`colorAt`、`presetStrip`、`isColorName` 等 |
| `@may-today/mbp/fix` | `fixPresetText`：修正全角标点、时间后的逗号、大写颜色名等笔误 |
| `@may-today/mbp/editor` | 编辑操作：`setColorAt`、`paintFrom`、`setTextAt`、`setSong` 等 |
| `@may-today/mbp/field-colors` | 颜色名表：`solidColumns`、`flashColors`、`specialColors` |
| `@may-today/mbp/playback` | 播放与视图计算：歌词合并 `presetLines`、`timelineRows`、`runsBetween`、`timelinePage` 等 |
| `@may-today/mbp/display` | 列表展示：`presetSwatch`、`formatDuration`、`stripRuns`、`songShelf` |

发布的是 `tsc` 编译后的 ESM 和 `.d.ts`，因为 Node 不对 `node_modules` 里的 `.ts` 做类型剥离，场控台的 `node --test` 读不了源码。

## 开发

```sh
bun install
bun test             # 单元测试
bun run typecheck
bun run build        # 输出到 dist/
bun run check:dist   # 检查将发布的文件里没有颜色包
```

改动后想先在某一端试用，可在那一端 `bun add file:../mbp`（路径按本地检出调整），试完改回版本号。

## 发布与升级

三端都锁定确切版本。凡是改变格式或校验规则的改动（例如新的 `@` 设置、时间精度、间隔规则），都按大版本发布，并在同一轮里升级小程序（含云函数）、网页版和场控台：云函数用本包校验上传的预设，几端规则不一致会让一端存下的预设在另一端打不开。

旧版小程序会在手机上留存一段时间，它把不认识的 `@` 设置当成错误。要给格式加新的头部字段，先发一个对未知设置只警告的版本，等它铺开后再用新字段。

```sh
npm version patch    # 或 minor / major
npm publish          # prepublishOnly 会先跑类型检查、测试、构建和发布内容检查
git push --follow-tags
```
