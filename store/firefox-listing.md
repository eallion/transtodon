# Firefox Add-ons (AMO) 上架资料（Transtodon 1.0.1）

> 状态：**材料已按 1.0.1 核对，可提交**。尚未登录 AMO 账号、尚未提交。
> 本文件是 AMO 后台的唯一文案来源；后续修改直接改这里，再按文末清单重新打包。
> 提交前唯一需要所有者完成的外部动作：把 GitHub 仓库设为 public，使隐私政策 URL 可公开访问。

## 0. 提交信息速查

| AMO 字段                        | 填写内容                                                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Name                            | `Transtodon`                                                                                                                                |
| Add-on URL                      | 建议 `transtodon`（AMO 自动分配，可编辑；若被占用换一个，如 `transtodon-translate`）                                                        |
| Add-on ID                       | `transtodon@eallion.com`（manifest 已声明；上架后不可更改，提交前确认域名归属）                                                             |
| Version                         | `1.0.1`                                                                                                                                     |
| Summary                         | 见下方「摘要 Summary」；中文或英文，≤250 字符                                                                                               |
| Description                     | 见下方「描述 Description」；中文或英文                                                                                                      |
| Categories                      | Firefox：语言支持（Language Support）+ 其他（Other）；Firefox for Android：可不选或选语言支持                                               |
| Tags                            | `translation`, `mastodon`, `fediverse`, `privacy`, `local-first`, `bergamot`（按后台允许数量取舍）                                          |
| License                         | MIT（仓库根 `LICENSE`；随包 `@anylang/bergamot-wasm` 为 MPL-2.0，已在第三方声明注明）                                                       |
| Icon                            | `public/icons/icon-128.png`（128×128；官方 Mastodon 应用图标同款紫色渐变背景 + 大象头 + `文A`）                                             |
| Screenshots                     | `store/screenshots/real-1-bilingual.png`、`real-2-replace.png`、`real-3-options-engines.png`、`real-4-options-sites.png`（1280×800，4 张）  |
| Homepage                        | `https://github.com/eallion/transtodon`                                                                                                     |
| Support website                 | `https://github.com/eallion/transtodon/issues`                                                                                              |
| Support email                   | 填写你的 AMO 开发者账号邮箱（必填）                                                                                                         |
| Privacy policy                  | 勾选「This add-on has a privacy policy」；URL 填 `https://github.com/eallion/transtodon/blob/main/PRIVACY.md`，或直接粘贴 `PRIVACY.md` 全文 |
| Source code submission          | 是（Yes）；上传 `.output/transtodon-1.0.1-sources.zip`                                                                                      |
| Notes for Reviewers             | 见下方「审核备注」                                                                                                                          |
| Compatible platforms            | Firefox Desktop（`strict_min_version` 142.0）；Android 未验证，可不勾选                                                                     |
| Experimental / requires payment | 否 / 否                                                                                                                                     |

## 1. 摘要 Summary（≤250 字符）

中文：

> 在 Mastodon 等联邦宇宙网页版翻译帖子：默认本地 bergamot 模型，内容不出设备；可选自配 LibreTranslate 或 AI 接口。权限最小化，站点逐域名授权。

English:

> Translate posts in Mastodon and other Fediverse interfaces: local bergamot model by default, content stays on your device; optional self-hosted LibreTranslate or AI endpoint. Minimal permissions, per-domain site access.

## 2. 描述 Description（中文）

Transtodon 为 Mastodon 与联邦宇宙网页版提供本地优先的帖子翻译。

Firefox 版本地引擎基于 Mozilla Bergamot（Firefox Translations）WASM 引擎，随扩展打包；Mozilla 官方语言包经你确认后从官方存储下载到本机（约 30–70 MB/语言对；经英语中转的语言对会一次显示总大小），可在选项页查看与删除，下载后可离线翻译，帖子内容不出设备。

也可以自行配置 LibreTranslate 或 OpenAI 兼容接口；只有你主动配置并启用时，待译文本才会发送到你自己配置的地址。引擎按你设置的优先级降级，译文旁的归属小字会标明实际使用的引擎。

功能：

- 在帖子正文下方（默认）或正文上方注入「翻译」按钮，默认替换原文，可切换为双语对照（原文下方追加译文）；Mastodon 官方翻译按钮保持原样共存
- 实例自带翻译检测：默认优先使用实例自带帖子翻译（页面官方翻译按钮 + `GET /api/v2/instance` 的 `configuration.translation.enabled`）；实例提供翻译时不注入插件帖子按钮。通用设置新增「强制使用插件翻译」（默认关闭），开启后即使实例自带翻译也显示插件按钮；个人简介与 About 页仍由插件翻译
- 支持个人简介与实例 About 页翻译：Mastodon/glitch-soc、Misskey/Sharkey、Pixelfed、Akkoma/Pleroma、PeerTube、WriteFreely、Friendica、NodeBB 的 About 页，以及 Mastodon、Misskey、Pixelfed、Akkoma/Pleroma、Lemmy/PieFed、PeerTube、Friendica、NodeBB 的个人简介；About 页双语模式按段落追加无标题译文块，替换模式可恢复原文；Lemmy 无标准 `/about` 路由、WriteFreely 个人页是博客流、NodeBB `/about` 404 时不注入
- 按钮静止状态为带图标、强调色描边与浅色底的胶囊/圆角按钮，并按 Mastodon/glitch-soc、Misskey/Sharkey、Pixelfed、Akkoma/Pleroma、Lemmy/PieFed、PeerTube、WriteFreely、Friendica、NodeBB 提供样式变体；对比度保持克制（约 7% 强调色底、24% 描边、86% 强调色文字）
- 语言判断跟随 Mastodon 官方规范：声明语言与客户端/目标语言或「我懂的语言」一致时不显示按钮；无 `lang` 属性的帖子用 `franc` + 文字脚本启发式检测（支持日文、韩文、中文混合文本，以及短英文/荷兰文简介的函数词启发式）；About 页取开头 600 字符采样，避免页尾其他语言法律文本干扰；声明为 `zh`/`zh-*` 但正文大部分或全部是英文的帖子仍按实际内容识别源语言
- 通用设置提供「翻译按钮显示」两态：默认「仅非我熟悉的语言」，可选「始终显示」（同语言内容与短帖也显示按钮；同语言内容点击后提示「内容已是目标语言」而不调用引擎）
- 过于简短的内容（空白折叠后少于 20 个 Unicode 码点）默认不占位显示按钮，鼠标悬停/键盘聚焦帖子时显示、移走后隐藏；触屏设备始终显示；「始终显示」模式下不受此限制
- 双语对照支持左侧竖线 / 浅色背景 / 无装饰；可下拉修改源语言并立即重译
- 内容范围可开关：翻译内容警告（CW）、投票选项、图片 alt 文本，以及「翻译个人简介」「翻译实例关于页」（后两项默认开启）
- 提及、话题、URL、自定义 emoji、代码与换行原样保留
- 自动翻译（默认关闭）：仅翻译滚动进入视口的帖子，可限制仅短帖（≤140 字），并发上限可调
- 译文缓存：内存 LRU + 本机 `storage.local`，7 天过期
- 站点管理：批量输入实例列表、导出 JSON、导入 JSON/纯文本并应用启用/停用状态；默认提供 `mastodon.social` 与 `e5n.cc` 一键添加
- 选项页与弹窗使用 React 19 + Cloudflare Kumo 组件库，支持 10 种界面语言（简体中文、繁體中文、English、日本語、한국어、Deutsch、Français、Español、Português、Русский），跟随系统浅色/深色模式；首次启动（尚未启用任何站点）时在弹窗与选项页明显提示优先使用本地翻译 API；弹窗显示当前站点、NodeInfo 实例识别（如 `Mastodon 4.7.10`）、站点启用开关、引擎快速切换与自动翻译开关；关于页以 Simple Icons 图标 + 链接显示 GitHub 仓库 `eallion/transtodon`、作者联邦账号 `@eallion@e5n.cc` 与隐私政策

适配器：Mastodon v4/v5 与 glitch-soc 已在真实实例验证（hachyderm.io 4.7.10、mastodon.social 5.0.4、e5n.cc 5.0.4+glitch）；PeerTube、WriteFreely、Friendica、NodeBB 已在真实页面验证按钮注入；个人简介/About 页已在 Mastodon、Misskey、Pixelfed、Akkoma/Pleroma、PeerTube、WriteFreely、Friendica、NodeBB、Lemmy 的真实页面验证（Lemmy 无标准 `/about` 路由，NodeBB `/about` 404 时不注入）；时间线帖子适配器仍以合成 fixtures 为主，欢迎反馈真实前端差异。

权限最小化：不申请 `<all_urls>`，无静态 `content_scripts`、无 `host_permissions`。安装时只有 `storage`、`scripting`、`activeTab`；只有你在弹窗或选项页主动启用某个实例域名时，才逐域名申请该站点与模型下载域名（`storage.googleapis.com`）的权限；批量添加/导入站点时在你点击确认时一次性申请这些新站点的权限。详见下方权限说明与隐私政策。

## 3. Description (English)

Transtodon brings local-first translation to Mastodon and other Fediverse web interfaces.

On Firefox, the local engine is Mozilla's Bergamot (Firefox Translations) WASM engine bundled with the extension. Mozilla's official language packs are downloaded to your device only after your confirmation (about 30–70 MB per pair; pairs that pivot through English show the total size in one prompt), can be reviewed and deleted in the options page, and work offline once downloaded. Post text never leaves your device in local mode.

You can optionally configure a LibreTranslate server or an OpenAI-compatible endpoint. Only when you configure and enable one of them is the text being translated sent to the address you configured. Engines are tried in the priority order you set, and an attribution line shows which engine actually translated.

Features:

- Adds a Translate button below (default) or above post text; by default the translation replaces the original, with a switch to bilingual mode (translation appended below the original). Mastodon's own translate button is left untouched.
- Instance translation detection: uses the instance's built-in post translation by default (official translate button in the page plus `GET /api/v2/instance` `configuration.translation.enabled`); no plugin post button is injected when the instance offers translation. The General settings add "Force plugin translation" (off by default) to show the plugin button even when the instance translates; profile bios and About pages are still translated by the extension.
- Translates profile bios and instance About pages: About pages for Mastodon/glitch-soc, Misskey/Sharkey, Pixelfed, Akkoma/Pleroma, PeerTube, WriteFreely, Friendica and NodeBB, and profile bios for Mastodon, Misskey, Pixelfed, Akkoma/Pleroma, Lemmy/PieFed, PeerTube, Friendica and NodeBB. About pages use per-paragraph untitled translation blocks in bilingual mode and restore the original in replace mode; no button is injected on Lemmy's missing `/about` route, WriteFreely's blog-stream profile, or NodeBB's 404 `/about` page.
- The button is a real pill/rounded button at rest (translate icon, accent border and tinted background) with per-software variants for Mastodon/glitch-soc, Misskey/Sharkey, Pixelfed, Akkoma/Pleroma, Lemmy/PieFed, PeerTube, WriteFreely, Friendica and NodeBB; contrast is kept restrained (about 7% accent background, 24% border, 86% accent text).
- Language visibility follows Mastodon's official rule: no button when the declared status language matches the viewer's target language or "languages I understand" list; posts without a `lang` attribute are detected with `franc` plus script heuristics (including mixed Japanese/Korean/Chinese text and short English/Dutch bio function-word hints); About pages sample the first 600 characters so legal text in another language at the bottom does not skew the source language; posts tagged `zh`/`zh-*` whose text is mostly or entirely English still use actual content detection for the source language.
- The General settings offer two button-visibility modes: "Only for unfamiliar languages" (default) and "Always show" (same-language content and short posts also get a button; clicking same-language content reports "Content is already in the target language" without calling an engine).
- Very short posts (fewer than 20 Unicode code points after whitespace collapsing) hide the button until the status is hovered or focused; touch devices always show it; "Always show" bypasses this limit.
- Bilingual mode supports left border / light background / no decoration; change the detected source language from a dropdown to re-translate immediately.
- Content scope toggles: content warnings (CW), poll options, image alt text, "Translate profile bios" and "Translate instance about pages" (the last two are on by default).
- Mentions, hashtags, URLs, custom emoji, code and line breaks are preserved verbatim.
- Optional auto-translate (off by default): only posts scrolled into view, optionally short posts only (≤140 chars), with a configurable concurrency cap.
- Translation cache: in-memory LRU + local `storage.local`, 7-day expiry.
- Site management: bulk instance input, JSON export, JSON/plain-text import with enabled/disabled states, and one-click suggestions for `mastodon.social` and `e5n.cc`.
- Options page and popup built with React 19 + Cloudflare Kumo in 10 UI languages (简体中文, 繁體中文, English, 日本語, 한국어, Deutsch, Français, Español, Português, Русский), following system light/dark mode; on first run (before any site is enabled) the popup and options page prominently note that local translation APIs are preferred; popup shows the current site, NodeInfo instance identification (e.g. `Mastodon 4.7.10`), a site enable toggle, quick engine switch, and auto-translate toggle; the About page shows Simple Icons brand icons and links to the GitHub repository `eallion/transtodon`, the author's Fediverse account `@eallion@e5n.cc`, and the privacy policy.

Adapters: Mastodon v4/v5 and glitch-soc are verified on real instances (hachyderm.io 4.7.10, mastodon.social 5.0.4, e5n.cc 5.0.4+glitch); PeerTube, WriteFreely, Friendica and NodeBB are verified for button injection on live pages; profile bios and About pages are verified on live pages for Mastodon, Misskey, Pixelfed, Akkoma/Pleroma, PeerTube, WriteFreely, Friendica, NodeBB and Lemmy (Lemmy has no standard `/about` route; NodeBB's 404 `/about` is skipped). Timeline post adapters for the newer platforms are still tested mainly against synthetic fixtures; feedback on real-frontend differences is welcome.

Minimal permissions: no `<all_urls>`, no static `content_scripts`, no `host_permissions`. Install-time permissions are only `storage`, `scripting`, and `activeTab`. Host access is requested per domain only when you enable a site in the popup or options page (the site origin plus `storage.googleapis.com` for Mozilla language packs); bulk add/import requests permission for the new sites together when you click confirm. See the permission notes below and the privacy policy.

## 4. 数据收集声明（Data collection）

manifest 声明：

```json
"data_collection_permissions": {
  "required": ["websiteContent", "authenticationInfo"]
}
```

说明：

- 默认本地模式：帖子文本只在设备内处理，不发送到任何服务器；语言包下载请求只获取 Mozilla 官方模型文件，不含帖子内容或用户标识。扩展会向已启用实例请求 NodeInfo 与 `/api/v2/instance` 检测实例是否自带帖子翻译，不发送帖子内容。
- 可选服务器/AI 模式：只有用户主动配置并启用 LibreTranslate 或 OpenAI 兼容引擎时，待译文本才会发送到**用户自己配置的地址**；用户填写的 API Key 只保存在本机 `storage.local`，仅发送给该服务用于鉴权。
- 开发者不运营服务器、不接收任何数据、无分析/遥测/广告/追踪，不出售或共享任何用户数据。
- 因此声明 `websiteContent`（帖子文本）与 `authenticationInfo`（用户配置的 API Key）；未声明 `none`，因为可选服务器/AI 模式会把数据发送到用户配置的地址。完整口径见仓库根 `PRIVACY.md`。

AMO 后台若要求填写数据收集说明，可直接使用：

```text
The add-on processes website content (post text) locally on the user's device for translation. In local mode, no post text is transmitted anywhere. If the user explicitly configures and enables a LibreTranslate or OpenAI-compatible endpoint, the text being translated is sent only to that user-configured endpoint. API keys entered by the user are stored locally in storage.local and sent only to the endpoint the user configured for authentication. The developer operates no server and receives no user data. No analytics, telemetry, advertising, or tracking.
```

## 5. 权限说明（AMO 审核备注 / Notes for reviewers 草稿）

- `storage`：设置分层存储（sync 普通设置 / local 凭据、站点、NodeInfo 缓存、译文缓存）。
- `scripting`：在用户逐域名授权的实例上动态注册 content script；manifest 无静态 `content_scripts`、无 `host_permissions`。
- `activeTab`：弹窗读取当前站点 origin 以逐域名申请授权。
- `optional_host_permissions` `https://*/*` + `http://*/*`：仅按用户操作逐 origin 申请（实例域名、`storage.googleapis.com` 模型下载、自配服务器/AI 地址；http 仅为局域网自建服务预留）。
- CSP `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`：`wasm-unsafe-eval` 为编译随包分发的 bergamot WASM 所需；无远程代码，全部 JS 与 WASM 在包内。
- 后台：Firefox MV3 `background.scripts`（event page），直接创建 bergamot worker 并运行 WASM；Chrome 为 service worker + offscreen document，同一源码双平台构建（WXT）。Firefox 构建不包含 Chrome 专用的 offscreen 入口。
- 远程下载：仅从 `storage.googleapis.com` 下载 Mozilla 官方语言包数据文件（`models.json`、模型、词表、短列表），不是可执行代码；下载前经用户确认并已获得该域名主机权限。
- `web-ext lint` 结果：**0 errors**，13 个 `UNSAFE_VAR_ASSIGNMENT`（innerHTML）警告：11 个来自 content script（帖子与个人简介/About 页原文 HTML 的保存/恢复，以及占位符还原后的译文 HTML；引擎输出已转义，提及/话题/链接节点原样拼回），2 个来自 React DOM 内部 `dangerouslySetInnerHTML` 实现（Transtodon 未使用该 API）；不注入远程或未转义的第三方标记。源码见 `src/content/controller.ts`、`src/content/page-content-controller.ts`、`src/ui/translation-block.ts`、`src/utils/placeholder.ts`。
- 已在 Firefox 153.9.0esr 真机验证：hachyderm.io（Mastodon 4.7.10）、mastodon.social（5.0.4）、e5n.cc（5.0.4+glitch）按钮注入、点击不导航、语言包下载确认、bergamot 翻译、Kumo 选项页正常渲染并显示已下载 `en-zh` 语言包。
- 适配器：Mastodon v4/v5/glitch-soc 真机验证；PeerTube、WriteFreely、Friendica、NodeBB 真实页面验证按钮注入；个人简介/About 页在 Mastodon、Misskey、Pixelfed、Akkoma/Pleroma、PeerTube、WriteFreely、Friendica、NodeBB、Lemmy 真实页面验证；时间线帖子适配器仍以合成 fixtures 为主。

可直接粘贴到 AMO「Notes for Reviewers」：

```text
No account, login, or test credentials are required to review this add-on.

How to test:
1. Install the add-on and open a public Mastodon instance, for example https://mastodon.social/explore or https://hachyderm.io/explore.
2. Click the Transtodon toolbar icon and enable the current site. The add-on requests only that site's origin plus storage.googleapis.com (for Mozilla language packs) at this moment.
3. Reload the page and click the "Translate" button on a post. On Firefox the local engine is the bundled Mozilla Bergamot WASM engine. On first use of a language pair, the add-on asks for confirmation before downloading Mozilla's official language pack (about 30-70 MB) from storage.googleapis.com. No post text leaves the device in local mode.
4. Profile bios and instance About pages are translated the same way, for example https://mastodon.social/@Mastodon and https://mastodon.social/about. On instances with built-in post translation (e.g. mastodon.social), the extension uses the instance translation by default and does not inject its own post button; the General settings offer "Force plugin translation" (off by default) to override this. The General settings also offer "Only for unfamiliar languages" (default) and "Always show"; the Content scope section has toggles for profile bios and About pages.
5. Optional LibreTranslate / OpenAI-compatible engines are off by default and only send text to the endpoint the user explicitly configures.

Permissions:
- storage: settings, local API keys, enabled sites, NodeInfo cache, translation cache.
- scripting: dynamically registers the content script only on user-enabled origins; no static content_scripts and no host_permissions in the manifest.
- activeTab: reads the current tab origin when the popup opens so the user can enable that site.
- Optional host permissions (https://*/*, http://*/*): requested per single origin only after a user action; http is reserved for LAN self-hosted translation servers.

Remote code: No. All JavaScript and the bergamot WASM binary are bundled in the package. The only runtime download from storage.googleapis.com is Mozilla language-pack data (models.json, model/vocabulary/shortlist files), not executable code. CSP is script-src 'self' 'wasm-unsafe-eval'; object-src 'self'.

The 13 UNSAFE_VAR_ASSIGNMENT warnings reported by web-ext lint are innerHTML assignments: 11 in the content script (saving/restoring the page's own original HTML for posts and profile/About content, and writing escaped translation HTML with protected original nodes reinserted) and 2 inside React DOM's internal implementation (the add-on does not use dangerouslySetInnerHTML). No remote or untrusted third-party markup is injected.

Source code: A reproducible source package is provided. Build with Node.js 20+ and npm: npm ci && npm run build:firefox. The output is .output/firefox-mv3/. See README.md "Firefox 源码包与可复现构建".

Privacy: The developer operates no server and receives no user data. See https://github.com/eallion/transtodon/blob/main/PRIVACY.md.
```

## 6. 源码包提交说明（Source code submission）

AMO 要求提交可复现构建的源码包。构建步骤已写入仓库根 `README.md`「Firefox 源码包与可复现构建」一节，要点：

1. 源码包内容：`npm run zip:firefox` 生成的 `.output/transtodon-1.0.1-sources.zip` 包含 `src/`、`tests/`、`public/`、`scripts/`、`store/`、`wxt.config.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`vitest.config.ts`、`eslint.config.js`、`README.md`、`AGENTS.md`、`CHANGELOG.md`、`PLAN.md`、`PRIVACY.md`、`LICENSE`；排除 `node_modules/`、`.output/`、`.wxt/`、`coverage/`、`release/`、`store/screenshots/mock/`、`*.zip`、`*.log`、`*.tsbuildinfo`、`.DS_Store`、`Thumbs.db` 及点文件（构建不需要）。
2. 环境：Node.js 20+（开发环境 24.x）、npm（以 `package-lock.json` 锁定版本，`npm ci` 安装）。
3. 构建命令：`npm ci && npm run build:firefox`，产物 `.output/firefox-mv3/`；打包上传可用 `npm run zip:firefox`（生成 `.output/transtodon-1.0.1-firefox.zip` 与 `.output/transtodon-1.0.1-sources.zip`）。
4. 构建无网络依赖（除 `npm ci` 拉取依赖外）、无代码生成黑盒：WXT/Vite 标准构建；`bergamot-translator-worker.wasm` 从 `node_modules/@anylang/bergamot-wasm/build/` 原样复制，可在产物根目录核对 SHA-256；产物可与提交包逐文件比对（构建时间戳等元数据除外）。
5. 第三方代码：运行时依赖 React 19 / React DOM（MIT）、`@cloudflare/kumo` 2.22（MIT）、`@phosphor-icons/react`（MIT）、`simple-icons` 16.41（CC0-1.0，关于页 GitHub/Mastodon 图标）、`@base-ui/react`（MIT，传递依赖）、`@anylang/bergamot-wasm` 1.0.0（MPL-2.0，WASM 二进制随包）、`@webext-core/messaging`（MIT）、`franc`（MIT）、`lru-cache`（ISC）；完整列表与许可证见 README「第三方组件与许可证」与 `public/licenses/THIRD_PARTY_NOTICES.txt`。
6. 测试：`npm test`（26 个测试文件、198 个测试）、`npm run typecheck`、`npm run lint` 均通过。

给审核员的复现说明可直接引用 README 对应章节。

## 7. 提交步骤

1. 把 GitHub 仓库设为 public，确认 `https://github.com/eallion/transtodon/blob/main/PRIVACY.md` 可匿名打开。
2. 运行 `npm ci && npm test && npm run typecheck && npm run lint && npm run build && npm run zip:firefox`，确认 `.output/transtodon-1.0.1-firefox.zip` 与 `.output/transtodon-1.0.1-sources.zip` 存在。
3. 登录 AMO Developer Hub，选择 **Submit a New Add-on** → **On this site**，上传 `.output/transtodon-1.0.1-firefox.zip`。
4. 在源码提交步骤选择 **Yes**，上传 `.output/transtodon-1.0.1-sources.zip`。
5. 在 **Describe Add-on** 填写名称、Add-on URL、摘要、描述、类别、支持邮箱/网站、许可证、隐私政策，并粘贴「Notes for Reviewers」。
6. 选择兼容平台 Firefox Desktop；提交版本。
7. 审核通过后先在自己的 Firefox 中从 AMO 安装一次，确认原生权限弹窗与翻译流程，再公开上架。

## 8. 提交前核对（文案与实现一致性）

- [x] 版本号 `1.0.1` 与 manifest、package.json、CHANGELOG 一致。
- [x] 名称、摘要、描述与 manifest/实际功能一致；无关键词堆砌、无未验证的适配器声明。
- [x] 4 张 1280×800 真实截图（`store/screenshots/real-*.png`）；`screenshots/mock/` 不上传。
- [x] 128×128 图标（`public/icons/icon-128.png`）。
- [x] 隐私政策 `PRIVACY.md` 覆盖本地处理、可选服务器/AI 数据去向、API Key 存储、权限与删除方式。
- [x] 权限最小化：无 `<all_urls>`、无静态 `content_scripts`、无 `host_permissions`；可选主机权限逐域名申请。
- [x] 远程代码：无；WASM 随包；语言包为数据文件。
- [x] 关于页 GitHub / Mastodon 图标使用 Simple Icons（CC0-1.0），第三方声明已更新。
- [x] `web-ext lint`：0 errors / 13 warnings（均为 `UNSAFE_VAR_ASSIGNMENT`，已在审核备注解释）。
- [ ] 所有者：仓库设为 public，隐私政策 URL 可匿名访问。
- [ ] 所有者：确认 gecko id `transtodon@eallion.com` 的域名归属（上架后不可更改）。
- [ ] 所有者：AMO 账号与提交。
- [ ] 所有者：在真实 Firefox 中人工确认一次原生权限弹窗（自动化测试使用预授权 host_permissions 的测试构建）。

## 9. 已知限制（描述中已如实注明）

- Akkoma/Pleroma、Misskey/Sharkey/Firefish/Iceshrimp、Pixelfed、Lemmy/PieFed 的时间线帖子适配器仍以合成 fixtures 为主；个人简介/About 页已在真实页面验证。Lemmy 无标准 `/about` 路由；WriteFreely 个人页是博客流；NodeBB 仅在存在非 404 About 页时注入；Friendica About 页可能混入其他语言法律文本，源语言按开头 600 字符采样判断。
- Firefox Android 未验证，提交时不勾选 Android 平台。
- 原生权限弹窗需人工点击确认；自动化测试使用预授权 host_permissions 的测试构建。
- 10 种界面语言为人工编写，未做母语审校；AMO 条目本地化按后台可用语言填写。
