---
name: refactor-bugfix
description: 在重构 Transtodon 过程中修复 bug、回归或行为差异时使用。先复现根因，再按项目的行为契约与真实 DOM/页面验证，避免把重构 bug 修成新的兼容性问题。
---

# 重构中修复 bug 的注意事项

配套 skill：`refactor-safely`（重构流程与技巧）。

## 处理顺序

1. **先判断是 bug 还是行为变化**：对照 `AGENTS.md`「必须保持的行为约定」与 `CHANGELOG.md`；若是行为变化，先更新测试/文档/商店文案，不要偷偷改默认值。
2. **最小复现**：用最小 fixture 或真实页面复现，记录输入、DOM、语言、设置、预期与实际。
3. **找根因**：是适配器定位、状态生命周期、语言判断、占位符、引擎回退、权限还是构建？不要用延时、重试或 CSS 掩盖。
4. **加回归测试**：优先在最近一层加单元 fixture 测试，再用真实页面 E2E 验证；不要只修代码不补测试。
5. **检查相邻行为**：官方按钮、虚拟滚动、双语/替换、短内容、i18n、权限、商店文案是否受影响。

## 高频坑与正确做法

### 虚拟滚动 / 节点复用

- **症状**：按钮错位、译文串帖、重复按钮、旧译文覆盖新帖。
- **做法**：`stateById` 按 `post.id` 恢复；绑定前校验 `post.id + contentElement + isConnected`；元素被复用给新帖时 `teardownBinding(..., false)` 不恢复新内容；`skipped` 用 `element → post.id`；异步 `detectLanguage` 前写 guard，回调检查 `destroyed`、`isConnected`、`post.id`。
- **测试**：`tests/unit/controller.test.ts` 的 virtual-list recycling / rebinds recycled element 用例。

### 嵌套 article / CW / poll / 官方按钮

- **症状**：Mastodon v5 外层 wrapper 被当成帖子、按钮重复、CW 文本被当正文、投票选项漏翻、官方按钮被隐藏。
- **做法**：所有结构 helper 用 `isInsideNestedArticle` 限定 container 自己的节点；`findOfficialButton` 跳过 `[data-mt-host]` 与嵌套 article；CW 支持 `details/summary`、`aria-expanded`、v5 Callout、v4 Show more；poll 支持 label + radio/checkbox 与 `role=option/radio`；官方按钮只检测不隐藏。
- **测试**：`tests/fixtures/mastodon-v5-real.html`、`mastodon-v4-real.html`、`mastodon-stage3.html`。

### 语言判断

- **症状**：该显示按钮不显示、同语言内容被翻译、中文标签英文帖源语言错、About 页被页尾法律文本带偏、短简介误判。
- **做法**：`needsTranslateButton` 先看声明 `lang` 再看 `effectiveLang`；`sameLanguage` 区分 `zh-Hans`/`zh-Hant`；`resolvePostLanguage` 处理 `zh` 标签但正文英文；短英文/荷兰文用函数词启发式；About 页取开头 600 字符；`forceShow` 时跳过隐藏；空内容跳过；同语言点击提示 `alreadyTargetLanguage` 而不调用引擎。
- **测试**：`tests/unit/language.test.ts`、`page-content.test.ts`、`controller.test.ts`。

### 占位符保护

- **症状**：@提及、#话题、URL、自定义 emoji、代码、`<br>` 丢失/被翻译，HTML 结构破坏。
- **做法**：`protectElement` 保护 `a`/`img`/`code`/`pre`/`br`/`translate="no"` 与裸 URL/@/#；纯文本用 `⟦n⟧`，HTML 模式用 `<x id="n"></x>`；`restore` 校验每个 token 恰好一次；失败时按 `parts` 分段纯文本翻译回退；缺失节点追加到末尾而不是丢失；转义文本块。
- **测试**：`tests/unit/placeholder.test.ts`、`controller-stage3.test.ts`。

### 语言包 / 引擎回退

- **症状**：`ja → zh` 只下载一个包、进度不对、未同意就下载、Chrome Translator 卡死、失败后反复卡同一 pair、本地失败静默走第三方。
- **做法**：经英语中转一次 consent 报缺失包总大小；进度按缺失包计算；`meta` 最后写；校验 SHA-256；不完整包视为未下载；Chrome Translator 15 秒空闲超时 + bergamot 回退；`chromeFailedPairs` 记住失败 pair；`ModelDownloadConsentRequiredError` 原样抛；不缓存失败；abort 信号优先。
- **测试**：`tests/unit/local-bergamot.test.ts`、`local-chrome.test.ts`、`fallback-chain.test.ts`。

### 实例自带翻译

- **症状**：实例有官方翻译仍注入插件按钮、强制开关无效、API `false` 覆盖页面官方按钮、个人简介被误跳过。
- **做法**：检测顺序 `officialButton → /api/v2/instance` 的 `configuration.translation.enabled`；后台缓存成功 24h / 失败 5min；`updateInstanceTranslation(false)` 不覆盖已检测到的 `true`；`forcePluginTranslation` 默认 `false`；切换时 teardown/rescan；个人简介与 About 页不受影响。
- **测试**：`tests/unit/instance-translation.test.ts`、`controller.test.ts`。

### 设置 / i18n / 权限 / 构建

- **设置**：`sanitizeSettings` 丢弃未知 key、非法值回退默认、旧 `buttonPosition` 回退 `below`、`engineOrder` 补齐去重；密钥只进 `storage.local`。
- **i18n**：新文案同步 10 个 locale；不要只改 `en`/`zh-CN`。
- **权限**：不要加 `host_permissions`、`<all_urls>`、静态 `content_scripts`；测试用预授权 `host_permissions` 的副本，不要改生产 manifest。
- **构建**：WASM 独立输出；Firefox 剔除 `offscreen`；sources zip 排除 `release/**` 与 `store/screenshots/mock/**`；`web-ext` 的 13 个 innerHTML warnings 是已知项，不要为消警告引入不安全改动。
- **商店/文档**：版本、权限、数据声明、截图、校验和、隐私政策必须与实现一致；Chrome 截图用 `mastodon.social/@Mastodon` 官方账号。

## 修复后验证

- 最小回归测试 + 相关既有测试；不要修改、削弱或删除现有测试来通过。
- `npm run typecheck && npm run lint && npm test`
- 涉及构建/权限/引擎时跑 `npm run build && npm run zip && npm run zip:firefox` 与 `web-ext lint`。
- 涉及真实 DOM/页面时用 Playwright Chromium/Firefox 真机 E2E 复验；记录已验证/未验证项，不把未验证说成已验证。
- 检查 `git diff` 只包含本次修复与必要文档/测试；不要顺手提交 `release/`、`.output/`、zip、日志、`__pycache__`。

## 常见错误做法

- 用 `setTimeout`/重试掩盖竞态；用 CSS 隐藏官方按钮；用类名选择器。
- 把 API `false` 当最终结论覆盖 DOM 检测；未同意就下载语言包；本地失败静默走服务端/AI。
- 为了过测试改测试；只改 `README.md` 不改商店/隐私声明；把未验证项写成已验证。
