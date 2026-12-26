# Chrome Web Store 上架资料（Transtodon 1.0.1）

> 状态：**材料已按 1.0.1 核对，可提交**。尚未登录 Chrome Web Store 开发者账号、尚未提交。
> 本文件是 Chrome Web Store 的详细说明与核对清单；可直接复制/上传的提交包在 [`chrome/`](chrome/README.md)（产品详情、隐私权信息、图标、截图、宣传图块）。修改功能或权限时请同步更新两处。
> 提交前唯一需要所有者完成的外部动作：把 GitHub 仓库设为 public，使隐私政策 URL 可公开访问。

## 0. 提交信息速查

| 后台字段       | 填写内容                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| 名称           | `Transtodon`（与 manifest `name` 一致）                                                                         |
| 简短说明       | 见下方「简短说明」；中文或英文二选一，≤132 字符                                                                 |
| 详细说明       | 见下方「详细描述」；默认语言选 English 用英文，选 简体中文 用中文                                               |
| 类别           | 工具（Tools）                                                                                                   |
| 语言           | 建议 `English`（与 manifest `description` 一致）；如更希望中文默认，选 `简体中文` 并粘贴中文文案                |
| 图标           | `store/chrome/assets/icon-128.png`（128×128，与 `public/icons/icon-128.png` 一致）                              |
| 截图           | `store/chrome/assets/screenshot-1-1280x800.png`（1 张，1280×800；源：`store/screenshots/real-1-bilingual.png`） |
| 小型宣传图块   | `store/chrome/assets/small-promo-tile-440x280.png`（440×280）                                                   |
| 最大型宣传图块 | `store/chrome/assets/marquee-promo-tile-1400x560.png`（1400×560，可选）                                         |
| 首页 URL       | `https://github.com/eallion/transtodon`                                                                         |
| 支持 URL       | `https://github.com/eallion/transtodon/issues`                                                                  |
| 隐私政策 URL   | `https://github.com/eallion/transtodon/blob/main/PRIVACY.md`（仓库设为 public 后生效）                          |
| 版本           | `1.0.1`                                                                                                         |
| 远程代码       | 否（No, I am not using remote code）                                                                            |
| 单一用途       | 见下方「单一用途说明」                                                                                          |
| 权限说明       | 见下方「权限逐条说明」                                                                                          |
| 数据使用声明   | 见下方「数据使用声明」                                                                                          |
| 审核备注       | 见下方「审核备注（Notes for reviewers）」                                                                       |

> 说明：扩展的 10 种界面语言由扩展内自定义 i18n 实现，manifest 未使用 `_locales` 目录。
> Chrome Web Store 的本地化商店条目按 `_locales` 目录生成，因此后台可能只提供默认语言条目；
> 中英文两套文案均已准备，按默认语言选择对应版本即可，不要声称商店条目已本地化为 10 种语言。

## 1. 简短说明（≤132 字符）

中文（66 字）：

> 在 Mastodon 等联邦宇宙网页版翻译帖子：默认本地模型，内容不出设备；可选自配 LibreTranslate 或 AI 接口。

English（123 字符，与 manifest `description` 一致）：

> Local-first translation for Mastodon and the Fediverse. Translate posts on your device; optional self-hosted or AI engines.

## 2. 详细描述（中文）

Transtodon 为 Mastodon 与联邦宇宙网页版提供本地优先的帖子翻译。

默认在设备本地翻译：Chrome 优先使用浏览器内置 Translator API；不可用或失败时，自动回退到随扩展打包的 bergamot WASM 引擎（Mozilla Bergamot / Firefox Translations）+ Mozilla 官方语言包。语言包只在首次使用某语言对时、经你确认后从 Mozilla 官方存储下载到本机（约 30–70 MB/语言对；经英语中转的语言对会一次显示总大小），下载后可离线翻译，帖子内容不出设备。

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

权限最小化：不申请 `<all_urls>`，无静态 `content_scripts`、无 `host_permissions`。安装时只有 `storage`、`scripting`、`activeTab` 与 Chrome 本地引擎所需的 `offscreen`；只有你在弹窗或选项页主动启用某个实例域名时，才逐域名申请该站点与模型下载域名（`storage.googleapis.com`）的权限；批量添加/导入站点时在你点击确认时一次性申请这些新站点的权限。详见下方权限逐条说明与隐私政策。

## 3. Detailed description (English)

Transtodon brings local-first translation to Mastodon and other Fediverse web interfaces.

Translation runs on your device by default: Chrome's built-in Translator API is tried first; if it is unavailable or fails, Transtodon falls back to the bundled bergamot WASM engine (Mozilla Bergamot / Firefox Translations) with Mozilla's official language packs. Language packs are downloaded from Mozilla's official storage only after your confirmation, on first use of a language pair (about 30–70 MB per pair; pairs that pivot through English show the total size in one prompt). Once downloaded they work offline and post text never leaves your device.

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

Minimal permissions: no `<all_urls>`, no static `content_scripts`, no `host_permissions`. Install-time permissions are only `storage`, `scripting`, `activeTab`, and `offscreen` (needed to host the on-device engines in Chrome). Host access is requested per domain only when you enable a site in the popup or options page (the site origin plus `storage.googleapis.com` for Mozilla language packs); bulk add/import requests permission for the new sites together when you click confirm. See the per-permission justifications below and the privacy policy.

## 4. 单一用途说明（Single purpose）

中文：本扩展的单一用途是在联邦宇宙（Mastodon 等）网页界面中翻译帖子、个人简介与实例 About 页内容。所有功能——本地/服务器/AI 翻译引擎、按钮位置与呈现模式、按钮显示两态、内容范围开关、自动翻译、译文缓存、站点启用与实例识别——都直接服务于这一用途，不包含与翻译无关的功能。

English: The single purpose of this extension is to translate posts, profile bios and instance About pages in Fediverse (Mastodon and similar) web interfaces. Every feature — local/server/AI translation engines, button placement and display modes, button visibility modes, content-scope toggles, auto-translate, translation cache, site enablement and instance identification — directly serves that purpose. There are no unrelated features.

## 5. 权限逐条说明（Permission justifications）

| 权限          | 类型           | 用途（中文）                                                                                                                                                            | Justification (EN)                                                                                                                                                                                                                     |
| ------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`     | 必需           | 保存设置：普通设置存 `storage.sync`；API Key、服务器地址、已启用站点、NodeInfo 缓存与译文缓存只存 `storage.local`。                                                     | Persist settings: ordinary preferences in `storage.sync`; API keys, server addresses, enabled sites, NodeInfo cache and translation cache only in `storage.local`.                                                                     |
| `scripting`   | 必需           | 在用户逐域名授权的实例站点上动态注册 content script（注入翻译按钮与译文），不预置任何站点匹配。                                                                         | Dynamically register the content script (translate button + translation UI) only on instance domains the user authorized one by one. No site matches are pre-declared.                                                                 |
| `activeTab`   | 必需           | 弹窗读取当前标签页的 origin，以显示「在当前站点启用」并据此逐域名申请主机权限；不读取页面内容。                                                                         | Lets the popup read the current tab's origin to offer "enable on this site" and request that single domain. Page content is not read via this permission.                                                                              |
| `offscreen`   | 必需（Chrome） | 在 offscreen document 中运行 Chrome Translator API 与随包分发的 bergamot WASM worker；MV3 service worker 无法创建专用 worker，也不暴露 Translator API。                 | Hosts the on-device translation engines (Chrome Translator API and the bundled bergamot WASM worker) in an offscreen document, because MV3 service workers cannot create dedicated workers or access the Translator API.               |
| `https://*/*` | 可选主机权限   | 仅在用户主动启用某实例域名、或配置 https 的翻译服务器/AI 接口时，按该单一域名（`origin/*`）申请；从不整段申请、从不后台申请。                                           | Optional host permission, requested per single origin (`origin/*`) only when the user enables an instance domain or configures an https translation/AI endpoint. Never requested wholesale or in the background.                       |
| `http://*/*`  | 可选主机权限   | 仅为局域网自建服务预留：用户自配的 http 翻译服务器（如本地 LibreTranslate），同样逐域名、由用户在选项页操作时申请。扩展不主动连接任何 http 地址，实例站点默认走 https。 | Optional host permission reserved for LAN self-hosted translation servers (e.g. a local LibreTranslate), requested per origin from the options page. The extension never contacts http endpoints on its own; instance sites use https. |

补充说明（审核备注可用）：

- manifest **无 `host_permissions`、无 `<all_urls>`、无静态 `content_scripts` 匹配**；content script 全部经 `scripting.registerContentScripts` 在用户授权域名上动态注册，撤销站点即注销。
- 远程代码：**无**。全部 JS 与 bergamot WASM 二进制打包在扩展内；CSP 为 `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`（`wasm-unsafe-eval` 仅用于编译随包 WASM）。运行时从 `storage.googleapis.com` 下载的只有 Mozilla 语言包数据文件（`models.json` 与模型/词表/短列表），不是可执行代码。
- 网络请求只发往：用户启用的实例域名（content script 注入、NodeInfo 识别与 `/api/v2/instance` 自带翻译检测）、`storage.googleapis.com`（Mozilla 语言包，经用户授权）、用户自配的服务器/AI 地址。本地模式零网络发送帖子内容。
- 权限申请时机：弹窗勾选「在当前站点启用」时申请站点 origin + `storage.googleapis.com`；选项页批量添加/导入站点时在点击确认时申请新站点 origin + `storage.googleapis.com`；下载语言包时申请 `storage.googleapis.com`；测试连接时申请用户填写的服务器 origin。全部由用户点击触发。

## 6. 数据使用声明（Privacy practices 填写建议）

Chrome Web Store 的 User Data Policy 要求即使数据只在本地处理也要披露。建议按以下口径填写：

- **是否向开发者收集数据**：否。开发者不运营任何服务器，不接收、不出售、不共享任何用户数据；无分析、无遥测、无广告、无追踪。
- **Website content（网站内容）**：扩展在本地读取帖子文本用于翻译；默认本地引擎处理，不外发。仅当用户主动配置并启用 LibreTranslate 或 OpenAI 兼容引擎时，待译文本才发送到**用户自己配置的地址**（其自建服务器或其选择的 AI 服务商），开发者无法访问该流量。
- **Authentication information（认证信息）**：用户填写的 API Key 只保存在本机 `storage.local`，仅发送给用户配置的对应服务用于鉴权，不发送给开发者，不进入浏览器同步，不导出。
- **Web browsing activity（浏览活动）**：仅在用户打开弹窗时读取当前标签页 origin，用于显示「在当前站点启用」；启用后该 origin 保存在本机 `storage.local`，不发送给开发者。不读取浏览历史。
- **设置同步**：普通设置经浏览器账号同步（Google 账号，浏览器厂商通道）；API Key、服务器地址、已启用站点、缓存只存本机。
- **勾选项建议**：按后台表单要求勾选 `Website content` 与 `Authentication information`（如表单把本地处理也计入），并勾选「不将数据出售/转让给第三方、不用于与单一用途无关的目的、不用于信用/借贷判定」三项承诺；不要勾选广告/追踪用途。若后台允许注明「仅本地处理 / 仅发送到用户配置的地址」，请在说明中写明。

## 7. 审核备注（Notes for reviewers）

可直接粘贴到后台的审核备注字段：

```text
Transtodon translates posts in Fediverse web interfaces (Mastodon, glitch-soc, Misskey, Pixelfed, Lemmy, PeerTube, WriteFreely, Friendica, NodeBB).

No account, login, or test credentials are required to review the extension.

How to test:
1. Install the extension and open a public Mastodon instance, for example https://mastodon.social/explore or https://hachyderm.io/explore.
2. Click the Transtodon toolbar icon and enable the current site. The extension requests only that site's origin plus storage.googleapis.com (for Mozilla language packs) at this moment.
3. Reload the page and click the "Translate" button on a post. The local engine runs on-device: Chrome Translator API is tried first, with the bundled bergamot WASM engine as fallback. On first use of a language pair, the extension asks for confirmation before downloading Mozilla's official language pack (about 30-70 MB) from storage.googleapis.com. No post text leaves the device in local mode.
4. Profile bios and instance About pages are translated the same way, for example https://mastodon.social/@Mastodon and https://mastodon.social/about. On instances with built-in post translation (e.g. mastodon.social), the extension uses the instance translation by default and does not inject its own post button; the General settings offer "Force plugin translation" (off by default) to override this. The General settings also offer "Only for unfamiliar languages" (default) and "Always show"; the Content scope section has toggles for profile bios and About pages.
5. Optional LibreTranslate / OpenAI-compatible engines are off by default and only send text to the endpoint the user explicitly configures.

Permissions:
- storage: settings, local API keys, enabled sites, NodeInfo cache, translation cache.
- scripting: dynamically registers the content script only on user-enabled origins; no static content_scripts and no host_permissions in the manifest.
- activeTab: reads the current tab origin when the popup opens so the user can enable that site.
- offscreen: hosts the on-device translation engines (Chrome Translator API and bundled bergamot WASM worker) outside the MV3 service worker.
- Optional host permissions (https://*/*, http://*/*): requested per single origin only after a user action; http is reserved for LAN self-hosted translation servers.

Remote code: No. All JavaScript and the bergamot WASM binary are bundled in the package. The only runtime download from storage.googleapis.com is Mozilla language-pack data (models.json, model/vocabulary/shortlist files), not executable code. CSP is script-src 'self' 'wasm-unsafe-eval'; object-src 'self'.

Privacy: The developer operates no server and receives no user data. See https://github.com/eallion/transtodon/blob/main/PRIVACY.md.
```

## 8. 提交步骤

1. 把 GitHub 仓库设为 public，确认 `https://github.com/eallion/transtodon/blob/main/PRIVACY.md` 可匿名打开。
2. 运行 `npm ci && npm test && npm run typecheck && npm run lint && npm run build && npm run zip`，确认 `.output/transtodon-1.0.1-chrome.zip` 存在。
3. 登录 Chrome Web Store Developer Dashboard，创建新条目并上传 `.output/transtodon-1.0.1-chrome.zip`。
4. 在 **Store listing** 填写：名称、简短说明、详细说明、类别、语言、首页 URL、支持 URL；上传 `store/chrome/assets/icon-128.png`、`screenshot-1-1280x800.png`、`small-promo-tile-440x280.png`，可选上传 `marquee-promo-tile-1400x560.png`。可直接复制 [`chrome/product-details.md`](chrome/product-details.md)。
5. 在 **Privacy practices** 填写：单一用途、逐条权限说明、远程代码选 **No**、数据使用勾选与承诺、隐私政策 URL；可直接复制 [`chrome/privacy-practices.md`](chrome/privacy-practices.md)。
6. 在 **Distribution** 选择所有地区、免费、无应用内购买；按需选择延迟发布。
7. 提交审核。审核通过后先在自己的 Chrome 中从商店安装一次，确认原生权限弹窗与翻译流程，再公开上架。

## 9. 提交前核对（文案与实现一致性）

- [x] 版本号 `1.0.1` 与 manifest、package.json、CHANGELOG 一致。
- [x] 名称、简短说明、详细描述与 manifest/实际功能一致；无关键词堆砌、无未验证的适配器声明。
- [x] 1 张 1280×800 真实截图（`store/chrome/assets/screenshot-1-1280x800.png`，源 `store/screenshots/real-1-bilingual.png`）；`screenshots/mock/` 不上传。
- [x] 128×128 图标（`store/chrome/assets/icon-128.png`，与 `public/icons/icon-128.png` 一致；官方 Mastodon 应用图标同款紫色渐变背景 + 大象头 + `文A`）。
- [x] 小型宣传图块 440×280（`store/chrome/assets/small-promo-tile-440x280.png`）。
- [x] 最大型宣传图块 1400×560（`store/chrome/assets/marquee-promo-tile-1400x560.png`，可选）。
- [x] Chrome 提交包 `store/chrome/`（产品详情、隐私权信息、图标、截图、宣传图块、校验和）。
- [x] 隐私政策 `PRIVACY.md` 覆盖本地处理、可选服务器/AI 数据去向、API Key 存储、权限与删除方式。
- [x] 权限最小化：无 `<all_urls>`、无静态 `content_scripts`、无 `host_permissions`；可选主机权限逐域名申请。
- [x] 远程代码：无；WASM 随包；语言包为数据文件。
- [x] 关于页 GitHub / Mastodon 图标使用 Simple Icons（CC0-1.0），第三方声明已更新。
- [ ] 所有者：仓库设为 public，隐私政策 URL 可匿名访问。
- [ ] 所有者：Chrome Web Store 开发者账号与提交。
- [ ] 所有者：在真实 Chrome 中人工确认一次原生权限弹窗与 Chrome Translator API 行为（本机品牌版 Chrome 无法加载未打包扩展，Translator API `create()` 挂起；已覆盖超时回退）。

## 10. 已知限制（描述中已如实注明）

- Chrome Translator API 实际模型下载未在本机品牌版 Chrome 验证；本地 bergamot WASM 翻译链路已实测通过。
- Akkoma/Pleroma、Misskey/Sharkey/Firefish/Iceshrimp、Pixelfed、Lemmy/PieFed 的时间线帖子适配器仍以合成 fixtures 为主；个人简介/About 页已在真实页面验证。Lemmy 无标准 `/about` 路由；WriteFreely 个人页是博客流；NodeBB 仅在存在非 404 About 页时注入；Friendica About 页可能混入其他语言法律文本，源语言按开头 600 字符采样判断。
- 原生权限弹窗需人工点击确认；自动化测试使用预授权 host_permissions 的测试构建。
- 10 种界面语言为人工编写，未做母语审校；商店条目本地化受 `_locales` 限制，见第 0 节说明。
