# 隐私政策 — Transtodon

生效日期：2026-12-27 · 适用于 Chrome 与 Firefox 版本 · [English version below](#privacy-policy--transtodon)

## 一句话版本

Transtodon **不向开发者收集、发送或出售任何用户数据**。开发者不运营任何服务器，收不到你的帖子、设置或使用记录；无分析、无遥测、无广告、无追踪。默认的本地翻译在你的设备内完成，内容不出设备；只有你主动配置并启用服务器或 AI 引擎时，待译文本才会发送到**你自己配置的地址**。

## 扩展在设备上处理哪些数据

- **帖子文本（网站内容）**：在你启用翻译的联邦宇宙实例页面上读取帖子正文、内容警告、投票选项与图片 alt 文本，用于生成译文。默认本地模式只在设备内处理，不发送到任何服务器。
- **认证信息（API Key）**：仅当你配置 LibreTranslate 或 OpenAI 兼容引擎时填写；只保存在本机 `storage.local`，仅随请求发送给你配置的对应服务用于鉴权，不发送给开发者，不进入浏览器同步，不导出。
- **当前标签页 origin**：仅当你打开扩展弹窗时读取，用于显示「在当前站点启用」；启用后该站点 origin 保存在本机 `storage.local`，不发送给开发者，不读取浏览历史。
- **站点列表与导入/导出文件**：你在选项页批量输入、导入或导出的实例列表只在本机处理；导出文件由浏览器保存到你选择的位置，扩展不会上传它。
- **设置与缓存**：按钮位置、呈现模式、目标语言、界面语言等普通设置存于 `storage.sync`（若你登录浏览器账号并开启同步，经浏览器厂商通道同步）；已启用站点、NodeInfo 实例信息缓存与译文缓存（7 天过期）只存于本机 `storage.local`。

## 本地翻译模式（默认）

Chrome 版优先使用浏览器内置的 Translator API；不可用或失败时回退到随扩展打包的 bergamot WASM 引擎（Mozilla Bergamot / Firefox Translations）。Firefox 版直接使用随扩展打包的 bergamot WASM 引擎。待译文本只在设备内处理，不发送到任何服务器。

首次使用某语言对时，扩展会先征得你的确认，然后从 Mozilla 官方存储（`storage.googleapis.com`）下载语言包数据文件（模型、词表、短列表）。该下载只获取模型文件，不包含帖子内容或用户标识。已下载的语言包存于本机 Cache Storage / IndexedDB，可在选项页查看与删除。

## 服务器 / AI 翻译模式（可选，用户自配）

只有当你主动在选项页配置并启用 LibreTranslate 或 OpenAI 兼容引擎时，待译文本才会发送到**你自己配置的地址**（你自建的 LibreTranslate 服务，或你选择的 OpenAI 兼容服务商），并按该服务的隐私政策处理。开发者无法访问这些请求，也不会收到副本。API Key 只保存在你设备的 `storage.local` 中，仅随请求发送给对应服务本身用于鉴权。

## 站点访问权限与实例识别

扩展不申请 `<all_urls>`，无静态 content script 匹配、无安装时主机权限。只有当你在弹窗或选项页主动启用某个联邦宇宙实例域名时，才逐域名申请该站点的主机权限，并仅在该站点注入翻译按钮与译文；撤销启用即注销注入。批量添加或导入站点时，扩展会在你点击确认时一次性申请这些新站点的主机权限；你拒绝授权则不会添加。启用站点时会同时申请 `storage.googleapis.com` 权限，用于下载 Mozilla 语言包。

扩展会向你启用的实例请求标准 NodeInfo 端点（`/.well-known/nodeinfo`）以识别软件与版本，并请求 `/api/v2/instance` 检测实例是否提供自带帖子翻译（`configuration.translation.enabled`），用于默认优先使用实例自带翻译；检测结果仅在本机内存中短期缓存。可选的 http 主机权限仅为你自配的局域网翻译服务预留，同样逐域名、由你的操作触发申请。

## 支持的联邦软件

Transtodon 通过结构化 DOM 适配器支持 Mastodon、glitch-soc、Hometown、Akkoma、Pleroma、Misskey、Sharkey、Firefish、Iceshrimp、Pixelfed、Lemmy、PieFed、PeerTube、WriteFreely、Friendica、NodeBB 等联邦宇宙网页界面。适配器只读取当前页面中帖子/内容区域的文本与语言标记，不读取登录凭据、私信列表或浏览历史。

## 数据出售与共享

开发者不收集数据，因此不出售、不转让、不共享任何用户数据，也不将数据用于与翻译这一单一用途无关的目的，不用于信用、借贷或广告判定。

## 政策变更与联系

本政策如有变更，将更新本页并注明生效日期。问题反馈请通过扩展商店页面或项目仓库的 issue 渠道联系开发者。

---

# Privacy Policy — Transtodon

Effective: 2026-12-27 · Applies to the Chrome and Firefox versions

## In one sentence

Transtodon **does not collect, send, or sell any user data to the developer**. The developer operates no servers and receives none of your posts, settings, or usage records. No analytics, no telemetry, no ads, no tracking. Default local translation happens entirely on your device; only if you configure and enable a server or AI engine is the text being translated sent to **the address you configured**.

## Data the extension handles on your device

- **Post text (website content)**: on Fediverse instances where you enable translation, the extension reads post bodies, content warnings, poll options, and image alt text to produce a translation. In the default local mode this is processed on-device only and never sent to any server.
- **Authentication information (API keys)**: entered only if you configure a LibreTranslate or OpenAI-compatible engine; stored only in local `storage.local` and sent solely to the service you configured for authentication. Never sent to the developer, never synced, never exported.
- **Current tab origin**: read only when you open the extension popup, to offer "enable on this site"; if you enable it, the site origin is stored locally in `storage.local`. Never sent to the developer; browsing history is not read.
- **Site list and import/export files**: instance lists you enter, import, or export in the options page are processed locally; exported files are saved by the browser wherever you choose, and the extension never uploads them.
- **Settings and cache**: ordinary preferences (button position, display mode, target language, UI language, etc.) live in `storage.sync` (synced through the browser vendor's channel if you are signed in with sync on); enabled sites, NodeInfo cache, and the translation cache (7-day expiry) live only in local `storage.local`.

## Local translation (default)

On Chrome, the extension tries the browser's built-in Translator API first and falls back to the bundled bergamot WASM engine (Mozilla Bergamot / Firefox Translations) when it is unavailable or fails. On Firefox, the bundled bergamot WASM engine is used directly. Text is processed on-device only and is never sent to any server.

On first use of a language pair, the extension asks for your confirmation and then downloads language-pack data files (model, vocabularies, shortlist) from Mozilla's official storage (`storage.googleapis.com`). That download fetches model files only and contains no post content or user identifiers. Downloaded language packs are stored locally in Cache Storage / IndexedDB and can be reviewed and deleted in the options page.

## Server / AI translation (optional, user-configured)

Only if you configure and enable a LibreTranslate or OpenAI-compatible engine in the options page is the text being translated sent to **the address you configured** (your own LibreTranslate service or an OpenAI-compatible provider you chose), where that service's privacy policy applies. The developer cannot access these requests and receives no copy. API keys are kept only in `storage.local` on your device and are sent solely to the corresponding service for authentication.

## Site access and instance identification

The extension does not request `<all_urls>` and has no static content-script matches or install-time host permissions. Host permission is requested per domain only when you enable a Fediverse instance in the popup or options page, and the translate UI is injected only on that site. Disabling a site unregisters the injection. When you add or import sites in bulk, the extension requests host permission for those new sites together when you click confirm; if you decline, nothing is added. Enabling a site also requests permission for `storage.googleapis.com` to download Mozilla language packs.

The extension requests the standard NodeInfo endpoint (`/.well-known/nodeinfo`) from instances you enabled to identify the software and version, and requests `/api/v2/instance` to detect whether the instance offers built-in post translation (`configuration.translation.enabled`), so the instance translation is preferred by default; the detection result is cached in memory on your device for a short time. The optional http host permission exists solely for LAN translation servers you configure yourself, likewise requested per domain by your action.

## Supported Fediverse software

Transtodon uses structural DOM adapters to support Mastodon, glitch-soc, Hometown, Akkoma, Pleroma, Misskey, Sharkey, Firefish, Iceshrimp, Pixelfed, Lemmy, PieFed, PeerTube, WriteFreely, Friendica, NodeBB and similar Fediverse web interfaces. Adapters only read text and language markers in post/content regions of the current page; they do not read login credentials, private message lists, or browsing history.

## Sale and sharing of data

The developer collects no data, and therefore sells, transfers, and shares no user data, and uses no data for purposes unrelated to the single purpose of translation, or for credit, lending, or advertising decisions.

## Changes and contact

Changes to this policy will be posted on this page with a new effective date. Questions: contact the developer via the store listing or the project repository's issue tracker.
