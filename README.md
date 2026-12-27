# Transtodon

面向 Mastodon 与联邦宇宙（Fediverse）网页版的**本地优先**翻译浏览器扩展，支持 Chrome MV3 与 Firefox MV3。

- 默认在设备本地翻译：Chrome 优先使用浏览器内置 **Translator API**，不可用或失败时回退到随扩展打包的 **bergamot WASM**（Mozilla Bergamot / Firefox Translations 引擎）+ Mozilla 官方语言包；Firefox 直接使用 bergamot WASM。
- 可选配置 **LibreTranslate** 或 **OpenAI 兼容** 服务端/AI 引擎；只有你主动配置并启用时，待译文本才会发送到**你自己配置的地址**。
- 不申请 `<all_urls>`：安装时只有 `storage`、`scripting`、`activeTab`（Chrome 另有 `offscreen`）；站点与模型下载域名均按需逐域名授权。
- 无遥测、无分析、无广告、无云同步；API Key 只保存在本机 `storage.local`。

当前版本：`1.0.1`（2026-12-27）。商店上架材料见 [`store/`](store/README.md)。

## 安装

[![Get it on Chrome Web Store](https://img.shields.io/badge/Get%20it%20on-Chrome%20Web%20Store-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/transtodon/afaedlmobknlablolmeiphehdbepjoih)
[![Get it on Firefox Add-ons](https://img.shields.io/badge/Get%20it%20on-Firefox%20Add--ons-FF7139?style=for-the-badge&logo=firefoxbrowser&logoColor=white)](https://addons.mozilla.org/zh-CN/firefox/addon/transtodon/)

也可以从源码构建并在本地加载，见[本地加载测试](#本地加载测试)。

## 功能

- 在帖子正文下方（默认，选项左侧）或正文上方（选项右侧）注入「翻译」按钮；默认替换原文，可切换为双语对照（原文下方追加译文）；Mastodon 官方翻译按钮保持原样共存。
- 实例自带翻译检测：默认优先使用实例自带帖子翻译（通过页面官方翻译按钮与 `GET /api/v2/instance` 的 `configuration.translation.enabled` 判断）；实例提供翻译时不注入插件帖子按钮。通用设置新增「强制使用插件翻译」（默认关闭），开启后即使实例自带翻译也显示插件按钮；个人简介与 About 页仍由插件翻译。
- 支持个人简介与实例 About 页翻译：Mastodon/glitch-soc、Misskey/Sharkey、Pixelfed、Akkoma/Pleroma、PeerTube、WriteFreely、Friendica、NodeBB 的 About 页，以及 Mastodon、Misskey、Pixelfed、Akkoma/Pleroma、Lemmy/PieFed、PeerTube、Friendica、NodeBB 的个人简介；About 页在双语模式下按段落追加无标题译文块，替换模式可恢复原文；Lemmy 无标准 `/about` 路由、WriteFreely 个人页是博客流、NodeBB `/about` 404 时不注入。
- 按钮在静止状态即为带图标、强调色描边与浅色底的胶囊/圆角按钮（不再像纯文本链接）；按宿主软件默认风格提供 Mastodon/glitch-soc、Misskey/Sharkey、Pixelfed、Akkoma/Pleroma、Lemmy/PieFed、PeerTube、WriteFreely、Friendica、NodeBB 变体；静止/悬停对比度已压低（约 7% 强调色底、24% 描边、86% 强调色文字），避免与实例主题明显冲突。
- 语言判断跟随 Mastodon 官方规范：帖子声明的 `lang` 与客户端/目标语言（或「我懂的语言」）一致时不显示按钮；无 `lang` 属性的帖子用 `franc` + 文字脚本启发式检测（含日文假名、韩文、中文混合文本，以及短英文/荷兰文简介的函数词启发式）；About 页取开头 600 字符采样，避免页尾其他语言的法律文本干扰源语言判断；声明为 `zh`/`zh-*` 但正文大部分或全部是英文（或其他语言）的帖子仍按实际内容识别源语言，在非中文/非英文目标语言下正常翻译。
- 通用设置提供「翻译按钮显示」两态：默认「仅非我熟悉的语言」（声明/检测语言命中目标语言或「我懂的语言」时隐藏）；可选「始终显示」（所有非空内容都显示按钮，包括同语言内容与短帖；同语言内容点击后提示「内容已是目标语言」而不调用引擎）。
- 过于简短的内容（空白折叠后少于 20 个 Unicode 码点，如「ok」「👍」「谢谢」）默认不占位显示翻译按钮；鼠标悬停（或键盘聚焦）该帖子时显示，移走后隐藏；触屏设备（`hover: none`）始终显示；「始终显示」模式下不受短内容限制。
- 双语对照模式支持左侧竖线 / 浅色背景 / 无装饰；可下拉修改源语言并立即重译。
- 内容范围可开关：翻译内容警告（CW）、投票选项、图片 alt 文本，以及「翻译个人简介」「翻译实例关于页」（后两项默认开启）；提及、话题、URL、自定义 emoji、代码、`<br>` 原样保留。
- 自动翻译（默认关闭）：仅翻译滚动进入视口的帖子，可限制仅短帖（≤140 字），并发上限可调。
- 译文缓存：`lru-cache` 内存 LRU + `storage.local` 持久化，7 天过期，key 为 `target + source + 引擎配置命名空间 + text` 的 SHA-256（切换引擎或服务端地址后不会误用旧译文）。
- 引擎降级链可排序：本地模型 → LibreTranslate → AI API；归属小字显示实际使用的引擎。
- 站点管理：支持一个输入框批量输入实例列表（换行/逗号/空格分隔）、导出 JSON 站点列表、导入 JSON 或纯文本列表（合并站点并应用启用/停用状态）；默认提供 `mastodon.social` 与 `e5n.cc` 一键添加；批量添加/导入在用户点击确认时一次性申请新站点与模型下载域名权限。
- 联邦软件适配器：Mastodon v4/v5、glitch-soc、Hometown（Mastodon 结构）、Akkoma/Pleroma、Misskey/Sharkey/Firefish/Iceshrimp、Pixelfed、Lemmy/PieFed、PeerTube、WriteFreely、Friendica、NodeBB；结构化定位，不依赖 CSS 类名。
- 选项页与弹窗使用 React 19 + Cloudflare Kumo 组件库，支持 10 种界面语言（简体中文、繁體中文、English、日本語、한국어、Deutsch、Français、Español、Português、Русский），跟随系统浅色/深色模式；首次启动（尚未启用任何站点）时在弹窗与选项页明显提示优先使用本地翻译 API；弹窗显示当前站点、NodeInfo 实例识别（如 `Mastodon 4.7.10`）、站点启用开关、引擎快速切换与自动翻译开关；关于页以「Simple Icons 图标 + 链接」显示 GitHub 仓库 `eallion/transtodon`、作者联邦账号 `@eallion@e5n.cc` 与隐私政策 `PRIVACY.md`。
- 语言包下载支持经英语中转的语言对：例如 `ja → zh-CN` 会一次下载 `ja-en` + `en-zh` 两个语言包，进度按缺失包总大小计算，选项页显示请求的 `ja-zh` 语言对；下载失败与连接失败使用不同提示。
- 扩展图标：官方 Mastodon 应用图标同款紫色渐变全幅背景（`#6364FF → #563ACC`）+ 官方大象头轮廓与投影 1:1 复刻，中央 `m` 位置替换为经典 `文A` 翻译元素（按项目所有者要求）；由 `scripts/generate-icons.py` 生成 16/32/48/128 PNG。Mastodon 大象头与紫色背景来自 Mastodon 官方应用图标，商标归 Mastodon gGmbH 所有。
- 隐私政策以 Markdown 维护在仓库根 [`PRIVACY.md`](PRIVACY.md)，公开仓库后可用的链接为 `https://github.com/eallion/transtodon/blob/main/PRIVACY.md`。

## 架构

```mermaid
flowchart LR
  subgraph Page["Mastodon / Fediverse 页面"]
    CS["content script<br/>适配器 + 控制器 + Shadow DOM UI"]
  end
  subgraph Ext["扩展"]
    BG["background<br/>引擎链 + 缓存 + 权限/注册 + NodeInfo/实例检测"]
    OFF["Chrome offscreen document<br/>Chrome Translator API + bergamot worker"]
    FW["Firefox background event page<br/>bergamot worker"]
    OPT["options / popup<br/>React 19 + Kumo"]
  end
  CS <-->|"@webext-core/messaging"| BG
  BG <-->|"offscreen messaging (Chrome)"| OFF
  BG -->|"直接调用 (Firefox)"| FW
  OPT <--> BG
  OFF -->|"Mozilla models.json + 语言包"| CDN["storage.googleapis.com"]
  FW -->|"Mozilla models.json + 语言包"| CDN
  BG -->|"可选，用户配置"| SRV["LibreTranslate / OpenAI 兼容接口"]
```

关键目录：

- `src/entrypoints/`：`background.ts`、`content.ts`、`offscreen/`（Chrome）、`options/`、`popup/`
- `src/engines/`：`local.ts`（Chrome Translator → bergamot 回退）、`local-chrome.ts`、`local-bergamot.ts`、`bergamot-worker.ts`、`bergamot-runtime.ts`、`host.ts`（Chrome offscreen / Firefox 直接宿主）、`server.ts`、`ai-api.ts`、`index.ts`（FallbackEngine）
- `src/adapters/`：`structure.ts`（结构化定位，不依赖类名）、`page-content.ts`（个人简介/About 页定位）、`mastodon.ts`、`glitch.ts`、`akkoma.ts`、`misskey.ts`、`pixelfed.ts`、`lemmy.ts`、`peertube.ts`、`writefreely.ts`、`friendica.ts`、`nodebb.ts`
- `src/content/`：`controller.ts`（帖子注入、虚拟滚动、自动翻译、占位符保护与回退）、`page-content-controller.ts`（个人简介/About 页注入与逐块译文）、`auto-translate.ts`、`short-content.ts`
- `src/i18n/`：`index.ts` + `locales/`（10 种界面语言）
- `src/utils/`：`language.ts`、`nodeinfo.ts`、`cache.ts`、`placeholder.ts`、`site.ts`
- `src/ui/`：`translate-button.ts`、`button-style.ts`、`translation-block.ts`（原生 DOM + Shadow DOM）
- `tests/unit/`：26 个测试文件、198 个测试；`tests/fixtures/` 含真实抓取的 Mastodon v4/v5 DOM 与合成 fixtures

## 第三方组件与许可证

| 组件                                                                                                             | 版本       | 用途                                                                     | 许可证                 |
| ---------------------------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------ | ---------------------- |
| [WXT](https://wxt.dev/)                                                                                          | 0.21.5     | 扩展框架与双平台构建                                                     | MIT                    |
| [React](https://react.dev/) / [React DOM](https://react.dev/)                                                    | 19.3.1     | options / popup UI                                                       | MIT                    |
| [Cloudflare Kumo](https://github.com/cloudflare/kumo)                                                            | 2.22.0     | options / popup UI 组件库（Button/Input/Select/Switch/Radio/Banner 等）  | MIT                    |
| [@phosphor-icons/react](https://github.com/phosphor-icons/react)                                                 | 2.1.10     | 选项页/弹窗图标                                                          | MIT                    |
| [simple-icons](https://github.com/simple-icons/simple-icons)                                                     | 16.41.0    | 关于页 GitHub / Mastodon 品牌图标                                        | CC0-1.0                |
| [@base-ui/react](https://github.com/mui/base-ui)                                                                 | 1.10.0     | Kumo 底层无障碍组件原语（传递依赖）                                      | MIT                    |
| [@anylang/bergamot-wasm](https://www.npmjs.com/package/@anylang/bergamot-wasm)                                   | 1.0.0      | Mozilla Bergamot WASM 引擎（`bergamot-translator-worker.wasm` 随包分发） | MPL-2.0                |
| [@webext-core/messaging](https://webext-core.aklinker1.io/)                                                      | 4.0.2      | 类型安全扩展消息                                                         | MIT                    |
| [franc](https://github.com/wooorm/franc)                                                                         | 6.2.0      | 语言检测兜底                                                             | MIT                    |
| [lru-cache](https://github.com/isaacs/node-lru-cache)                                                            | 11.6.6     | 译文内存 LRU                                                             | ISC                    |
| [Vitest](https://vitest.dev/) / [happy-dom](https://github.com/capricorn86/happy-dom)                            | 5.1.2 / 21 | 单元测试                                                                 | MIT                    |
| [ESLint](https://eslint.org/) / [Prettier](https://prettier.io/) / [TypeScript](https://www.typescriptlang.org/) | 10 / 3 / 6 | 代码质量与类型检查                                                       | MIT / MIT / Apache-2.0 |

Mozilla 语言包（`models.json` 与模型文件）不打包进扩展，首次使用某语言对时经用户同意从 Mozilla 官方存储下载并缓存到本机（Cache Storage / IndexedDB）。语言包来源：`https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json`。

第三方许可证文本随扩展分发于 `public/licenses/`：`THIRD_PARTY_NOTICES.txt` 与 `bergamot-wasm-MPL-2.0.txt`（MPL-2.0 全文）。

## 开发与构建

环境：Node.js 20+（开发环境 24.x）、npm。

```bash
npm ci
npm run dev            # Chrome 开发
npm run dev:firefox    # Firefox 开发
npm run build:chrome   # 产物 .output/chrome-mv3
npm run build:firefox  # 产物 .output/firefox-mv3
npm run zip            # Chrome zip：.output/transtodon-1.0.1-chrome.zip
npm run zip:firefox    # Firefox zip + 源码包：.output/transtodon-1.0.1-firefox.zip、-sources.zip
npm run typecheck
npm run lint
npm test
```

构建说明：

- `wxt.config.ts` 在构建时通过 `build:publicAssets` 把 `node_modules/@anylang/bergamot-wasm/build/bergamot-translator-worker.wasm` 复制为产物根目录的 `bergamot-translator-worker.wasm`，避免 Vite 在 lib 模式下把 WASM 内联进 worker JS（否则 Firefox worker 会超过 AMO linter 的 5 MB 解析上限）。
- Firefox 构建通过 `entrypoints:found` hook 排除 Chrome 专用的 `offscreen` 入口，因此 Firefox 包不含重复的 WASM 资源。
- 构建产物：Chrome 约 7.16 MB，Firefox 约 6.91 MB（其中 WASM 5.18 MB；Kumo 预编译样式约 182 KB 由 options/popup 共享；10 种界面语言使 options chunk 增至约 120 KB）。
- 发布用商店资产可复制到 `release/`（已 gitignore）：Chrome 商店包、Firefox 商店包与 AMO 源码包；`npm run zip` / `npm run zip:firefox` 仍输出到 `.output/`。

## 本地加载测试

### Chrome

1. `npm run build:chrome`
2. 打开 `chrome://extensions`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择 `.output/chrome-mv3`。
3. 打开任意 Mastodon 实例（如 `https://hachyderm.io/explore`），点击工具栏的 Transtodon 图标，在弹窗中勾选「在当前站点启用」并允许站点 + `storage.googleapis.com` 权限。
4. 刷新页面，点击帖子正文下方（或选项页设置的正文上方）的「翻译」。首次使用会弹出语言包下载确认（约 30–70 MB/语言对，经英语中转的语言对会显示总大小）。

> 注意：Chrome 137+ 的品牌版 Chrome 可能忽略命令行 `--load-extension`，请使用 `chrome://extensions` 的「加载已解压的扩展程序」或 Chromium/Playwright Chromium 做自动化测试。

### Firefox

1. `npm run build:firefox`
2. 打开 `about:debugging#/runtime/this-firefox`，点击「临时载入附加组件」，选择 `.output/firefox-mv3/manifest.json`。
3. 同样在弹窗中启用站点并授权；Firefox 的本地引擎直接运行在 MV3 background event page 中。

## 权限说明

| 权限                                                    | 平台   | 用途                                                                                                                                                |
| ------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                                               | 双平台 | 普通设置存 `storage.sync`；API Key、服务器地址、已启用站点、NodeInfo 缓存、译文缓存存 `storage.local`。                                             |
| `scripting`                                             | 双平台 | 仅在用户逐域名授权的实例上动态注册 content script；manifest 无静态 `content_scripts`、无 `host_permissions`。                                       |
| `activeTab`                                             | 双平台 | 弹窗读取当前标签页 origin，用于显示「在当前站点启用」并申请该域名权限。                                                                             |
| `offscreen`                                             | Chrome | 在 offscreen document 中运行 Chrome Translator API 与 bergamot WASM worker（service worker 无法创建专用 worker，也不暴露 Translator API）。         |
| `optional_host_permissions` `https://*/*`、`http://*/*` | 双平台 | 仅在用户操作时按单一 origin 申请：实例域名、模型下载域名 `storage.googleapis.com`、用户配置的 LibreTranslate/AI 地址；`http` 仅用于局域网自建服务。 |

CSP：`script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`。`wasm-unsafe-eval` 仅用于编译随包分发的 bergamot WASM；无远程代码，远程下载的只有 Mozilla 语言包数据文件。

## Firefox 源码包与可复现构建（AMO）

AMO 要求提交可复现构建的源码包。`npm run zip:firefox` 会由 WXT 自动生成 `.output/transtodon-1.0.1-sources.zip`：

- 包含：`src/`、`tests/`、`public/`、`scripts/`、`store/`、`wxt.config.ts`、`package.json`、`package-lock.json`、`tsconfig.json`、`vitest.config.ts`、`eslint.config.js`、`README.md`、`AGENTS.md`、`CHANGELOG.md`、`PLAN.md`、`LICENSE`。
- 排除：`node_modules/`、`.output/`、`.wxt/`、`coverage/`、`release/`、`*.zip`、`*.log`、`*.tsbuildinfo`、`.DS_Store`、`Thumbs.db` 以及 `.gitignore`、`.prettierrc.json` 等点文件（构建不需要这些点文件；如需完整仓库快照可另行 `git archive`）。

复现步骤：

```bash
npm ci
npm run build:firefox
# 可选：npm run zip:firefox 生成上传用 zip 与源码包
#   .output/transtodon-1.0.1-firefox.zip
#   .output/transtodon-1.0.1-sources.zip
```

- 构建仅依赖 `package-lock.json` 锁定的 npm 包；无远程代码生成、无构建期网络请求（`npm ci` 除外）。
- `bergamot-translator-worker.wasm` 从 `node_modules/@anylang/bergamot-wasm/build/` 原样复制，可在产物根目录核对 SHA-256。
- 产物 `.output/firefox-mv3/` 可与提交 zip 逐文件比对（构建时间戳等元数据除外）。

## 验证状态（2026-12-27）

已实际执行并通过：

- **单元测试**：26 个测试文件、198 个测试通过（`npm test`）；`npm run typecheck`、`npm run lint`（ESLint + Prettier）通过。
- **构建**：`npm run build:chrome`、`npm run build:firefox` 成功；Chrome 7.16 MB、Firefox 6.91 MB；`npm run zip` / `npm run zip:firefox` 生成 Chrome 2.63 MB、Firefox 2.51 MB、sources 1.37 MB。
- **AMO linter**：`npx web-ext lint --source-dir .output/firefox-mv3` → **0 errors**，13 个 `UNSAFE_VAR_ASSIGNMENT`（innerHTML）警告（11 个来自 content script 原文/译文 innerHTML，2 个来自 React DOM 内部实现），详见 `store/manifest-audit.md`。
- **Chrome 真机 E2E**（Playwright Chromium 1260 加载扩展，真实鼠标点击）：
  - `hachyderm.io`（Mastodon 4.7.10）、`mastodon.social`（Mastodon 5.0.4）、`e5n.cc`（Mastodon 5.0.4+glitch）：按钮注入、点击不导航、语言包下载确认、bergamot 翻译出中文、链接/话题/代码/`<br>`/图片占位保留。
  - 本地合成页面：HTML 占位符模式、替换原文/恢复原文、自动翻译（仅短帖 → 全部）、日文混合帖无 `lang` 时检测为 `ja` 并经英语中转（`ja-en` + `en-zh`，一次确认显示总大小 98.6 MB）。
  - 新 UI 与语言规则：按钮位置顺序为「正文下方（默认）/正文上方」，译文呈现顺序为「替换原文（默认）/双语对照」；声明 `zh-CN` 的英文帖在中文客户端下不显示按钮（Mastodon 官方规则），切换到日文目标语言后显示按钮并按实际内容以英语为源语言翻译；无 `lang` 的帖子仍自动检测。
  - 按钮样式与短内容：静止状态为带 `文A` 图标、强调色描边/浅色底的胶囊按钮（Mastodon 变体计算样式：`border-radius: 999px`、1px 边框、非透明背景）；短帖（如「ok」）按钮默认 `display:none`，悬停帖子显示、移走隐藏；长帖始终显示。
  - 站点管理：默认提供 `mastodon.social` 与 `e5n.cc` 一键添加；批量输入多个实例并授权添加；导出 JSON 站点列表；导入 JSON 并应用启用/停用状态；首次启动本地翻译提示在未启用站点时显示。
  - 选项页：10 种界面语言切换（验证日文界面导航与切回中文）；关于页 GitHub / 联邦账号 / 隐私政策链接；LibreTranslate 与 OpenAI 兼容接口 mock 服务器测试连接（含 API Key 请求头）、语言包下载/删除、`ja → zh-CN` 经英语中转一次下载 `ja-en` + `en-zh` 两个语言包并显示 `ja-zh` 成功状态、站点 NodeInfo 识别（`Mastodon 4.7.10`）。
  - 弹窗：通过 CDP 打开真实 action popup，真实鼠标点击启用站点、申请权限、保存站点并识别 NodeInfo；引擎切换与自动翻译开关持久化。
  - 新联邦软件适配器（真实页面注入验证）：PeerTube（`peertube.tv`）、WriteFreely（`read.write.as`）、Friendica（`libranet.de`）、NodeBB（`community.windy.com`）均注入对应样式按钮；Lemmy/PieFed 因 `lemmy.ml` 的 Anubis 反爬未在真实页面验证，使用本地 fixture 在扩展中验证按钮注入与翻译。
  - 个人简介与 About 页（真实页面 + 本地 bergamot 翻译）：Mastodon（`mastodon.social/@Mastodon`、`/about`）、Misskey（`misskey.io/@syuilo`、`/about`）、Pixelfed（`pixelfed.social/@dansup`、`/site/about`）、Akkoma/Pleroma（`pleroma.envs.net/users/creme`、`/about`）、PeerTube（`peertube.tv/a/nja`、`/about`）、WriteFreely（`read.write.as/about`）、Friendica（`libranet.de/profile/alfred`、`/about`）、NodeBB（`community.nodebb.org/user/julian`）、Lemmy（`lemmy.dbzer0.com/u/db0`）均注入对应样式按钮并验证翻译流程；NodeBB/Lemmy 的 `/about` 404 页面不注入按钮；Misskey 关于页替换后定位仍稳定；Friendica About 页按开头 600 字符采样识别源语言。
  - 新设置与交互：通用页「翻译按钮显示」默认「仅非我熟悉的语言」，切换「始终显示」后同语言简介/帖子也显示按钮并提示「内容已是目标语言」；内容范围「翻译个人简介」「翻译实例关于页」可实时开关；Mastodon About 页双语模式按段落追加无标题译文块并可隐藏/显示，个人简介双语块带源语言下拉；9 种软件按钮计算样式确认低对比度（7% 强调色底、24% 描边、86% 强调色文字）与各自圆角/字重。
  - 实例自带翻译检测：`mastodon.social/@Mastodon`（Mastodon 5.0.4，`configuration.translation.enabled=true`）默认不注入帖子插件按钮，个人简介仍由插件翻译；`hachyderm.io/explore` 默认 0 个插件帖子按钮，开启 `forcePluginTranslation` 后注入 2 个；`e5n.cc`（`configuration.translation.enabled=false`）默认注入插件按钮；Chrome 商店截图已改用 `mastodon.social/@Mastodon` 官方账号页面（双语简介与替换简介）。
- **Firefox 真机 E2E**（Firefox 153.9.0esr headless + geckodriver 0.37.1，临时加载 `.output/firefox-mv3`；本轮改动后已复跑）：
  - `hachyderm.io`、`mastodon.social`、`e5n.cc`：background event page 直接创建 bergamot worker、下载 WASM 与语言包、翻译出中文、点击不导航；Kumo 选项页正常渲染并显示已下载 `en-zh` 语言包。
- **真实 DOM fixtures**：`tests/fixtures/mastodon-v5-real.html`（mastodon.social 5.0.4 投票帖，含嵌套 article）与 `mastodon-v4-real.html`（hachyderm.io 4.7.10）。

未验证 / 已知限制：

- **Chrome Translator API 实际下载**：本机品牌版 Chrome 159 暴露 `Translator`，`availability` 为 `downloadable`，但 `Translator.create()` 在当前环境挂起无法下载模型；已通过单元测试覆盖 15 秒空闲超时与 bergamot 回退。真实 Chrome 中 Translator API 可用时会优先使用；若挂起/失败则回退 bergamot。
- **Akkoma / Pleroma / Misskey / Pixelfed / Lemmy 真实前端**：个人简介与 About 页已在真实页面验证（见上）；时间线帖子适配器仍以合成 fixtures 为主，未逐一在登录态真实时间线验证。Mastodon v4/v5 与 glitch-soc 已真机验证；PeerTube、WriteFreely、Friendica、NodeBB 已在真实页面验证按钮注入；Lemmy/PieFed 的 `/about` 没有标准路由（404 时不注入），个人简介已验证。
- **About 页覆盖范围**：Lemmy UI 当前没有标准 `/about` 路由；WriteFreely 个人页是博客流而非简介；NodeBB 仅在存在非 404 的 About 页面时注入；Friendica About 页可能混入其他语言的法律文本，源语言按开头 600 字符采样判断。
- **官方翻译按钮共存**：实例自带翻译检测已在真实 `mastodon.social/@Mastodon` 页面验证（默认跳过帖子插件按钮，个人简介仍由插件翻译）；强制模式已在 `hachyderm.io/explore` 真实页面验证（官方按钮与插件按钮同时存在，注入 2 个插件帖子按钮）。
- **原生权限弹窗**：自动化测试使用预授权 host_permissions 的测试构建；真实 Chrome/Firefox 的权限确认弹窗需人工点击一次。
- **Firefox Android / Safari / 移动端**：不在 v1 范围。
- **性能基准**：未测量时间线滚动帧率与内存占用。
- **商店提交**：未登录任何商店账号、未提交；仓库 public 与隐私政策 URL、开发者账号、最终提交由项目所有者完成。
- **npm audit**：报告 4 个 high 均来自 WXT 构建链的 `linkedom`/`htmlparser2`/`domutils`（dev 依赖，不进入扩展产物；WXT 上游暂无修复版本）。

## 商店材料

- [`store/README.md`](store/README.md)：上架材料清单与提交前检查
- [`store/chrome/`](store/chrome/README.md)：Chrome Web Store 提交包（产品详情、隐私权信息、图标、1 张 1280×800 截图、440×280 小型宣传图块、1400×560 最大型宣传图块）
- [`store/chrome-listing.md`](store/chrome-listing.md)：Chrome Web Store 详细文案、权限说明、数据使用声明与核对清单
- [`store/firefox-listing.md`](store/firefox-listing.md)：AMO 文案、数据收集声明、审核备注、源码包说明
- [`PRIVACY.md`](PRIVACY.md)：中英双语隐私政策（公开仓库链接：`https://github.com/eallion/transtodon/blob/main/PRIVACY.md`）
- [`store/manifest-audit.md`](store/manifest-audit.md)：双平台 manifest 与 linter 校验记录
- [`store/screenshots/`](store/screenshots/README.md)：真实截图（1280×800）

## 许可证

[MIT License](LICENSE) © 2026 Charles Chin。随包分发的 `@anylang/bergamot-wasm` 为 MPL-2.0；其他第三方组件许可证见上表。
