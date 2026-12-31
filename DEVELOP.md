# 开发文档

面向贡献者的技术说明。普通用户请看 [README.md](./README.md)。

## 这是什么

一个**油猴脚本（Tampermonkey / Greasemonkey userscript）**，用来「净化」抖音网页版（短视频播放器 + 直播间增强）。

项目使用 **Preact + `@preact/signals` + TypeScript + Vite**（直接内联打包，无外部 CDN `@require`），通过 `vite-plugin-monkey` 打包为完全自包含的单文件 `.user.js`。脚本仅注入 `douyin.com`、`www.douyin.com` 和 `live.douyin.com` 的顶层页面。构建和运行时共用 `src/core/hosts.ts` 中的域名列表。

## 环境与命令

使用 **pnpm** 和 Node.js，CI 使用 Node.js 22。

```bash
pnpm install
pnpm dev         # Vite 开发服务器；普通浏览器下无 GM API，配置回退到 localStorage（见 src/config/storage.ts）
pnpm check       # tsc -b 类型检查和源码回归测试，无需构建产物
pnpm build       # 仅执行 Vite 构建，产物输出到 dist/
pnpm check:dist  # 检查已构建的脚本语法并运行产物测试（含无 @require 校验）
pnpm changelog   # 使用 changelogen 生成/更新 CHANGELOG.md
pnpm preview     # 预览构建产物
```

`pnpm check` 使用 Node 内置测试运行器。测试通过可控的计时器、DOM 接口和 GM 存储模拟换片、误跳、任务取消、重试、配置同步和面板边界。`pnpm check:dist` 读取现有产物，检查版本、权限、匹配范围、无外部 CDN 依赖和重复注入行为。测试不启动浏览器，无法验证线上抖音选择器和真实脚本管理器的兼容性。

开发服务器监听 `127.0.0.1:5173`，跨源响应头在 `vite.config.ts` 的 `server.headers` 中配置。生产产物无需开发服务器。

发布流程采用「发版 PR → 合并 → 打 tag 发布」：准备发版时在分支上更新 `package.json` 版本号并运行 `pnpm changelog` 更新 `CHANGELOG.md`，通过 PR 合并到 `main` 后打 `v<version>` 标签推送。标签工作流依次执行 `pnpm check`、`pnpm build`、`pnpm check:dist`，用 `changelogen` 生成本次版本的 release notes，并上传产物与更新说明到 GitHub Release（不反向修改 `main`）。

## 架构

### Schema 驱动的配置（核心模式）

`src/config/schema.ts` 是**唯一的事实来源**。持久化的数据结构、默认值、面板里的每一行 UI —— 全部由 `SCHEMA` 数组推导。

> **新增一个可配置功能 = 往 `SCHEMA` 对应分组里加一个 `ConfigItem`**：一个带类型、带默认值、会持久化的开关，以及面板里对应的一行，都会自动出现。不要在别处手动添加标志位。

配置数据流：

- `schema.ts` —— 声明分组（`video`、`live`）与各项；`createDefaultConfig()` 据此构建默认值。
- `schema.ts` 中的 `normalizeConfig()` 按已知键合并默认值，统一校验类型、范围和步长。配置类型由 `SCHEMA` 推导。
- `store.ts` 的 `startConfigSync()` 启动持久化和跨标签监听。写入前只把本页改动的字段合并到最新快照，避免旧标签页覆盖其他字段。底层存储没有原子事务，同时写入仍可能冲突。
- `storage.ts` —— `loadValue` / `saveValue` 优先用 `GM_getValue` / `GM_setValue`，回退到 `localStorage`。所有持久化都走这里。

持久化键：配置存于 `fd_config`，悬浮按钮位置存于 `fd_fab_pos`。**`ConfigItem.key` 会被持久化，不要随意重命名。**

### 功能落地层

- `src/features/index.ts` 按域名启动视频或直播功能，返回统一的清理函数。总开关关闭时撤销净化样式、停止检测，页面隐藏时暂停自动操作。
- `src/core/player.ts` 结合卡片标记、可见面积和播放状态定位活动播放器。媒体事件和局部 DOM 监听触发更新，低频检查兜底。跳过、画质和侧栏样式共享该播放器。
- `src/features/skip.ts` 仅检查当前卡片，保留用户的浏览方向，并在确认卡片变化后提示。`quality.ts` 在换片或停用时中断旧任务。
- `src/features/live.ts` 按房间和设置项管理有限重试。`live/settings.ts` 负责识别控件并再次确认开关状态。脚本不会反向修改用户已经应用的原生设置。
- 站点结构变更时，优先检查 `src/core/selectors.ts`、`qualitySelectors.ts` 和 `liveSelectors.ts`。`diagnostics.ts` 保存当前页面的失败信息，面板按需展示。

### UI 与响应式

- 响应式状态由 `@preact/signals` 驱动（`signal`、`effect`、`batch`）：`store.ts` 为 `SCHEMA` 中的每个配置项创建信号并挂载在 `config` 上，供各功能引擎与 TSX 组件直接读取。
- `src/main.ts` —— 使用 Preact `render()` 将应用挂载到追加在 `<body>` 上的 `<div id="fd-root-box">`。样式通过 `GM_addStyle` 全页注入。
- **样式隔离是刻意且关键的**：所有 token、reset 和组件样式都限定在 `.fd-root` 作用域内（见 `src/style.css`）。**没有全局 reset** —— 面板样式只作用于面板。功能所需的宿主页面样式由 `syncStyle()` 单独管理，停用时移除。
- `src/App.tsx` —— 持有右下角的悬浮「dock」：一个可拖拽的 `FloatButton` + 按需挂载的 `ConfigPanel`。
- `useDraggable.ts`（`src/composables/`）—— 启动器的拖拽 / 边界钳制 / 持久化；用移动阈值区分拖拽与点击（`wasDragged()`），`placement` 报告面板朝哪个角展开。
- `src/components/ConfigPanel.tsx` —— 完全根据 `SCHEMA` 渲染标签页、可折叠分组、2 列紧凑卡片与 `ToggleRow` / `FdSwitch`，直接绑定到 `config[group][key]`。

### 图标

`src/components/icons.ts` 只内联了 UI 用到的 Remix Icon SVG 路径。在 `schema.ts` 里引用新的 `icon` 名称时，记得把对应的内层 SVG 标记也加到 `ICON_PATHS`。

### 其他约定

- `@/` 别名指向 `src/`（在 `vite.config.ts` 与各 tsconfig 中配置）。
- **零外部 CDN `@require`**：`preact` 与 `@preact/signals` 直接打包进 `.user.js`，产物完全自包含。
- **样式是手写的纯 CSS**，全部位于 `src/style.css`（限定在 `.fd-root`）。没有 Tailwind、没有 CSS 框架，不要重新引入。
