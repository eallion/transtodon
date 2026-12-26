# Chrome Web Store 隐私权相关信息（Transtodon 1.0.1）

> 直接复制到 Chrome Web Store Developer Dashboard → **Privacy practices**。
> 完整说明与核对清单见 [`../chrome-listing.md`](../chrome-listing.md)；产品详情见 [`product-details.md`](product-details.md)。

## 隐私政策 URL

`https://github.com/eallion/transtodon/blob/main/PRIVACY.md`

> 提交前需将 GitHub 仓库设为 public，确认该 URL 可匿名访问。仓库根 [`PRIVACY.md`](../../PRIVACY.md) 为中英双语。

## 单一用途（Single purpose）

**中文：** 本扩展的单一用途是在联邦宇宙（Mastodon 等）网页界面中翻译帖子、个人简介与实例 About 页内容。所有功能——本地/服务器/AI 翻译引擎、按钮位置与呈现模式、按钮显示两态、内容范围开关、自动翻译、译文缓存、站点启用与实例识别——都直接服务于这一用途，不包含与翻译无关的功能。

**English:** The single purpose of this extension is to translate posts, profile bios and instance About pages in Fediverse (Mastodon and similar) web interfaces. Every feature — local/server/AI translation engines, button placement and display modes, button visibility modes, content-scope toggles, auto-translate, translation cache, site enablement and instance identification — directly serves that purpose. There are no unrelated features.

## 数据使用声明（User Data Policy）

Chrome Web Store 的 User Data Policy 要求即使数据只在本地处理也要披露。建议按以下口径填写：

- **是否向开发者收集数据**：否。开发者不运营任何服务器，不接收、不出售、不共享任何用户数据；无分析、无遥测、无广告、无追踪。
- **Website content（网站内容）**：扩展在本地读取帖子文本用于翻译；默认本地引擎处理，不外发。仅当用户主动配置并启用 LibreTranslate 或 OpenAI 兼容引擎时，待译文本才发送到**用户自己配置的地址**（其自建服务器或其选择的 AI 服务商），开发者无法访问该流量。
- **Authentication information（认证信息）**：用户填写的 API Key 只保存在本机 `storage.local`，仅发送给用户配置的对应服务用于鉴权，不发送给开发者，不进入浏览器同步，不导出。
- **Web browsing activity（浏览活动）**：仅在用户打开弹窗时读取当前标签页 origin，用于显示「在当前站点启用」；启用后该 origin 保存在本机 `storage.local`，不发送给开发者。不读取浏览历史。扩展会向已启用实例请求 `/api/v2/instance` 检测是否自带帖子翻译（`configuration.translation.enabled`），结果仅在本机内存中短期缓存。
- **设置同步**：普通设置经浏览器账号同步（Google 账号，浏览器厂商通道）；API Key、服务器地址、已启用站点、缓存只存本机。
- **勾选项建议**：按后台表单要求勾选 `Website content` 与 `Authentication information`（如表单把本地处理也计入），并勾选「不将数据出售/转让给第三方、不用于与单一用途无关的目的、不用于信用/借贷判定」三项承诺；不要勾选广告/追踪用途。若后台允许注明「仅本地处理 / 仅发送到用户配置的地址」，请在说明中写明。

### 可直接粘贴的英文说明（Data usage / Privacy practices notes）

```text
Transtodon does not collect, sell, or share user data with the developer. The developer operates no server and receives no posts, settings, or usage records. No analytics, telemetry, ads, or tracking.

Website content: post text, content warnings, poll options, and image alt text are read locally to produce translations. In the default local mode, text is processed on-device and never sent to any server. Only if the user configures and enables a LibreTranslate or OpenAI-compatible engine is the text being translated sent to the endpoint the user configured; the developer cannot access that traffic.

Authentication information: API keys are stored only in local storage.local and sent only to the user-configured service for authentication. They are never sent to the developer, never synced, and never exported.

Web browsing activity: the current tab origin is read only when the popup is opened, to offer "enable on this site"; enabled site origins are stored locally. Browsing history is not read.

Settings: ordinary preferences sync through the browser vendor's sync channel; API keys, server addresses, enabled sites, NodeInfo cache, and translation cache stay local.

Instance capability: the extension requests /api/v2/instance from enabled instances to detect built-in post translation (configuration.translation.enabled); no post content is sent.

Data deletion: users can remove sites, clear the translation cache, and delete downloaded language packs in the options page, or remove the extension to delete its local data.
```

## 权限逐条说明（Permission justifications）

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

## 远程代码（Remote code）

**No, I am not using remote code.**

全部 JavaScript 与 `bergamot-translator-worker.wasm` 随扩展打包；运行时从 `storage.googleapis.com` 下载的只有 Mozilla 官方语言包数据文件（`models.json`、模型/词表/短列表），不是可执行代码。CSP：`script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`。

## 审核备注（Notes for reviewers）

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

## 数据删除与联系

- 用户可在选项页移除站点、清空译文缓存、删除已下载语言包；卸载扩展会删除其本地数据。
- 开发者不收集数据，因此不存在开发者侧的数据删除请求；问题反馈通过 `https://github.com/eallion/transtodon/issues` 或商店页面联系。
- 隐私政策全文：[`../../PRIVACY.md`](../../PRIVACY.md)（中英双语）。
