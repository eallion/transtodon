---
name: refactor-safely
description: 在重构 Transtodon（替换手写模块、调整适配器/控制器/引擎/设置/构建）时使用。先审计再替换，保持行为契约、权限红线与双平台构建可验证。
---

# Transtodon 安全重构

配套 skill：`refactor-bugfix`（重构中修 bug 的注意事项）。

## 先读

- `AGENTS.md`：行为约定、权限红线、修改检查清单。
- `PLAN.md`：组件选型、实施阶段与已知偏差。
- `CHANGELOG.md`：已经发生的替换、修复与版本变化。
- `README.md`「验证状态与已知限制」：哪些已真机验证、哪些仍是合成 fixture。

## 核心原则

1. **不推倒重来**：先审计现有 `src/`，列出手写实现清单，逐项标注「保留 / 替换 / 删除」，再动代码。
2. **用成熟组件拼装**：翻译引擎、语言检测、缓存、UI 组件优先用已有依赖；引入前查官方文档/GitHub，确认 API 与维护状态，查不到官方依据的不写进实现。
3. **先定行为契约**：`AGENTS.md` 的「必须保持的行为约定」是回归基线；默认值、选项顺序、按钮位置、呈现模式、语言规则、权限范围不能顺手改。
4. **小步分阶段**：审计/验证 → 引擎层 → DOM 注入 → 设置/UI/i18n → 构建/商店；每阶段跑对应测试，不把大改和无关清理混在一起。
5. **真实页面优先**：Mastodon DOM 没有稳定 API；优先用真实 DOM fixtures（`tests/fixtures/mastodon-v{4,5}-real.html`）和真实实例 E2E，合成 fixture 只作补充。
6. **守住红线**：不引入远程代码、遥测、广告、分析 SDK；不申请 `<all_urls>`、静态 `content_scripts`、`host_permissions`。

## 重构技巧（按层）

### 1. 引擎层

- 用 `FallbackEngine` 统一优先级与降级；结果的 `provider` 必须指向实际产出译文的引擎。
- `ModelDownloadConsentRequiredError` 必须原样向上抛，不能静默降级到第三方引擎；用户确认后才传 `allowDownload: true`。
- 本地引擎：Chrome Translator API 优先，失败/超时回退 bergamot；失败 pair 记入 `chromeFailedPairs`，避免反复卡住；不要缓存失败。
- 语言包：支持直接包或 `src → en → target` 经英语中转；一次 consent 报缺失包总大小；进度按缺失包计算；`meta` 最后写入作为完整标记；校验 SHA-256；不完整包视为未下载。
- 缓存 key 包含 `target + source + 引擎配置命名空间`（`engineOrder`、`server.baseUrl`、`ai.baseUrl`、`ai.model`），切换配置后不复用旧译文。
- 服务端/AI 配置用 getter 读取，选项页修改后无需重建整条链。

### 2. DOM 适配器与页面内容

- 只用语义结构定位：timestamp permalink、`<article>`/`[role=article]`、`[lang]`、`<details>/<summary>`、`aria-expanded`、poll label/role、`img[alt]`、button rows；**不依赖 CSS 类名**。
- 注册顺序很重要：更具体的 detector 在前。当前顺序：
  `glitch → akkoma → misskey → pixelfed → nodebb → lemmy → peertube → writefreely → friendica → mastodonV4 → mastodonV5`。
- `detectAdapter` 先跑帖子检测，再按适配器顺序尝试页面内容定位；页面内容定位把 Pixelfed 放最后，避免与 Mastodon 冲突。
- 嵌套 `<article>` 必须用 `isInsideNestedArticle` 限定作用域；Mastodon v5 外层 wrapper 不能当帖子。
- 官方翻译按钮只检测、不隐藏；检测时跳过 `[data-mt-host]` 与嵌套 article。
- 帖子控制器与页面内容控制器分开（`controller.ts` / `page-content-controller.ts`），复用引擎、缓存、占位符、按钮与译文块 UI，避免时间线逻辑被页面内容改动影响。
- 新增软件适配器时同时补 fixture、按钮样式变体、页面内容定位（如适用）与真实页面验证记录。

### 3. 控制器与 UI

- 虚拟滚动：译文状态按 `post.id` 存 `stateById`；绑定前校验 `post.id + contentElement + isConnected`；节点被复用给新帖时 teardown 旧绑定但不恢复新内容；`skipped` 用 `element → post.id` 防重复与异步竞态。
- `MutationObserver` 150ms 防抖；`updateSettings` 时 teardown + rescan；`generation` 计数丢弃过期异步结果；`destroy` 清理 observer/timer/bindings。
- 异步 `detectLanguage` 前先写 `skipped` guard，回调里检查 `destroyed`、`isConnected`、`post.id` 未变。
- Shadow DOM 隔离样式；按钮/译文块阻止 `click`/`pointer`/`touch` 冒泡，避免宿主打开帖子详情或重渲染。
- 短内容（空白折叠后少于 20 个 Unicode 码点，`SHORT_CONTENT_MAX_CHARS = 20` 且 `isShortContent` 用 `<`）默认 `data-mt-short` 悬停显示；触屏 `hover: none` 始终显示；`buttonVisibility: 'always'` 时跳过语言隐藏与短内容限制。
- 按钮静止态必须有 `文A` 图标、强调色描边、浅色底、胶囊/圆角；对比度约 7% 强调色底、24% 描边、86% 强调色文字；按联邦软件提供 `buttonStyle` 变体。

### 4. 设置、i18n 与隐私

- 新设置加到 `Settings` + `DEFAULT_SETTINGS` + `sanitizeSettings`；未知/非法值回退默认；旧值迁移（如旧 `buttonPosition` 回退 `below`）；`engineOrder` 去重并补齐全部引擎。
- 密钥、服务器地址、已启用站点、缓存只进 `storage.local`；`Settings`（`storage.sync`）绝不能出现密钥；`sanitizeSettings` 丢弃未知 key。
- 新 UI 文案同步 10 个 locale（`zh-CN`, `zh-TW`, `en`, `ja`, `ko`, `de`, `fr`, `es`, `pt`, `ru`）；`t()` 回退英文；manifest 不使用 `_locales`。
- 隐私政策/商店文案涉及网络请求时同步说明（如 `/api/v2/instance`、NodeInfo、语言包下载）。

### 5. 权限与构建

- 主机权限只走 `optional_host_permissions`，用户操作时逐 origin 申请；动态注册 content script；构建 hook 删除 WXT 自动加的 `host_permissions`。
- Chrome 专用 `offscreen` 入口在 Firefox 构建中剔除；WASM 通过 `build:publicAssets` 独立输出，避免 Vite 内联导致 Firefox worker 超过 5 MB 被 AMO linter 拒绝。
- AMO 源码包排除 `release/**` 与 `store/screenshots/mock/**`；不要把 zip/发布包递归打进去。
- 版本号改动同步 `package.json`/`package-lock.json`、manifest（由 package.json 生成）、`README.md`、`AGENTS.md`、`CHANGELOG.md`、`store/` 材料与 `PRIVACY.md` 生效日期。

## 完成前验证

1. `npm run typecheck && npm run lint && npm test`
2. `npm run build && npm run zip && npm run zip:firefox`
3. `npx web-ext@latest lint --source-dir .output/firefox-mv3`（当前基线：0 errors / 13 个 `UNSAFE_VAR_ASSIGNMENT` innerHTML warnings）
4. 检查 `.output/transtodon-<version>-{chrome,firefox,sources}.zip` 的 manifest 版本与大小
5. 真实页面 E2E：至少覆盖改动涉及的实例/页面；记录已验证与未验证项
6. 行为变化同步 `tests/unit/`、`README.md`、`CHANGELOG.md`、`store/chrome/`、`store/chrome-listing.md`、`store/firefox-listing.md`
7. 未经明确要求不 commit、不 push、不开 PR；保留工作树改动

## 不要做

- 不要为了通过测试而修改、削弱或删除现有测试；行为变化时更新测试并保留覆盖。
- 不要隐藏官方翻译按钮来「解决冲突」；用检测 + `forcePluginTranslation` 开关。
- 不要用 CSS 类名或固定 DOM 路径做适配器。
- 不要在本地语言包未获同意时静默走服务端/AI。
- 不要把 `release/`、`.output/`、`.wxt/`、`node_modules/`、zip、日志、`__pycache__` 提交进仓库。
