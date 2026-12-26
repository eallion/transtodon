# AGENTS.md

本文件是给在本仓库工作的 AI / 自动化 agent 的项目入口。先读本文件，再按需读 `README.md`、`PLAN.md`、`PRIVACY.md` 与 `store/`。

## 项目一句话

**Transtodon**：面向 Mastodon 与联邦宇宙（Fediverse）网页版的本地优先翻译浏览器扩展，支持 Chrome MV3 与 Firefox MV3。技术栈：WXT 0.21 + React 19 + Cloudflare Kumo + TypeScript + Vitest。

当前版本：`1.0.1`（2026-12-27）。商店上架材料在 `store/`，尚未登录商店账号或提交。

## 常用命令

```bash
npm ci
npm run dev            # Chrome 开发
npm run dev:firefox    # Firefox 开发
npm run build          # 双平台构建
npm run build:chrome   # .output/chrome-mv3
npm run build:firefox  # .output/firefox-mv3
npm run zip            # .output/transtodon-1.0.1-chrome.zip
npm run zip:firefox    # .output/transtodon-1.0.1-firefox.zip + -sources.zip
npm run typecheck
npm run lint           # ESLint + Prettier
npm test               # Vitest
npx web-ext@latest lint --source-dir .output/firefox-mv3
```

环境：Node.js 20+、npm（以 `package-lock.json` 为准）。

## 架构速查

- `src/entrypoints/`：`background.ts`、`content.ts`、`offscreen/`（Chrome 专用）、`options/`、`popup/`
- `src/engines/`：本地引擎（Chrome Translator API → bergamot WASM 回退）、LibreTranslate、OpenAI 兼容接口、FallbackEngine、语言包存储
- `src/adapters/`：结构化 DOM 适配器（不依赖 CSS 类名）；注册顺序很重要：
  `glitch` → `akkoma` → `misskey` → `pixelfed` → `nodebb` → `lemmy` → `peertube` → `writefreely` → `friendica` → `mastodonV4` → `mastodonV5`；`page-content.ts` 提供个人简介/About 页定位，`detectAdapter` 先跑帖子检测，再按适配器顺序尝试页面内容定位（Pixelfed 放最后避免与 Mastodon 冲突）
- `src/content/`：`controller.ts`（帖子注入、虚拟滚动、自动翻译、占位符保护）、`page-content-controller.ts`（个人简介/About 页注入、替换/双语、逐块译文与开关）、`auto-translate.ts`、`short-content.ts`
- `src/ui/`：`translate-button.ts`、`button-style.ts`、`translation-block.ts`（原生 DOM + Shadow DOM）
- `src/settings/`：`schema.ts`（默认值/校验）、`store.ts`、`wxt-store.ts`
- `src/i18n/`：`index.ts` + `locales/`（10 种界面语言）
- `src/utils/`：`language.ts`、`site.ts`、`nodeinfo.ts`、`instance-translation.ts`、`cache.ts`、`placeholder.ts`
- `tests/unit/`：26 个测试文件、198 个测试；`tests/fixtures/` 含真实 Mastodon v4/v5 DOM 与合成 fixtures
- `store/`：Chrome / Firefox 上架资料、Chrome 提交包 `store/chrome/`、manifest 审计、真实截图；`PRIVACY.md` 在仓库根

## 必须保持的行为约定

- **按钮位置**：`BUTTON_POSITIONS = ['below', 'above']`，默认 `below`（正文下方）；选项顺序为「正文下方 / 正文上方」。
- **译文呈现**：默认 `replace`（替换原文），可选 `bilingual`（双语对照，译文追加在原文下方）。
- **语言判断**：跟随 Mastodon 官方规范。`needsTranslateButton()` 在声明语言或实际检测语言命中目标语言/已知语言时隐藏按钮；`resolvePostLanguage()` 仍用于实际内容源语言检测（例如 `zh` 标签的英文帖在非中文/非英文目标下按 `en` 翻译）；空内容帖子跳过。短英文/荷兰文简介使用函数词启发式；About 页取开头 600 字符采样，避免页尾其他语言法律文本干扰。
- **按钮显示两态**：`buttonVisibility` 默认 `'language'`（仅非我熟悉的语言）；可选 `'always'`（始终显示）。「始终显示」模式下跳过语言隐藏与短内容悬停隐藏，同语言内容点击后提示 `alreadyTargetLanguage` 而不调用引擎。
- **实例自带翻译检测**：默认优先使用实例自带帖子翻译。检测顺序：页面帖子上的官方翻译按钮（`officialButton`）→ 后台请求 `GET /api/v2/instance` 读取 `configuration.translation.enabled`（内存缓存 24h，失败 5min）；`forcePluginTranslation` 默认 `false`，为 `true` 时即使实例自带翻译也注入插件帖子按钮。个人简介与 About 页不受此开关影响，仍由插件翻译（Mastodon 官方翻译不覆盖这些内容）。
- **短内容**：空白折叠后 ≤20 个 Unicode 码点的短帖默认隐藏按钮（`data-mt-short`），帖子 `mouseenter`/`focusin` 显示、`mouseleave`/`focusout` 隐藏；触屏 `@media (hover: none)` 始终显示；「始终显示」模式下不受此限制。
- **按钮样式**：静止状态必须有图标（`文A`）、强调色描边、浅色底、胶囊/圆角；对比度保持克制（约 7% 强调色底、24% 描边、86% 强调色文字）；按联邦软件提供 `buttonStyle` 变体（mastodon/misskey/pixelfed/pleroma/lemmy/peertube/writefreely/friendica/nodebb/default）。
- **个人简介与 About 页**：`translateProfileBio` / `translateAboutPage` 默认 `true`，在「内容范围」可开关；支持 Mastodon/glitch-soc、Misskey/Sharkey、Pixelfed、Akkoma/Pleroma、PeerTube、WriteFreely、Friendica、NodeBB 的 About 页，以及 Mastodon、Misskey、Pixelfed、Akkoma/Pleroma、Lemmy/PieFed、PeerTube、Friendica、NodeBB 的个人简介；About 页双语模式按段落追加无标题译文块，替换模式恢复原文；Lemmy 无标准 `/about` 路由、WriteFreely 个人页是博客流、NodeBB `/about` 404 时不注入。
- **站点管理**：支持常用站点 `mastodon.social` / `e5n.cc` 一键添加、批量输入、导出 `transtodon-sites.json`、导入 JSON/纯文本并合并启用/停用状态；默认站点是「一键建议」而非自动启用。
- **i18n**：10 种界面语言（`zh-CN`, `zh-TW`, `en`, `ja`, `ko`, `de`, `fr`, `es`, `pt`, `ru`）+ `auto`；新增 UI 文案必须同步加入全部 locale 文件，`t()` 回退英文。manifest 未使用 `_locales`。
- **图标**：关于页 GitHub / Mastodon 图标使用 Simple Icons（`simple-icons`，CC0-1.0）；扩展图标为 Mastodon 官方应用图标同款紫色渐变全幅背景（`#6364FF → #563ACC`）+ 官方大象头轮廓与投影 1:1 复刻，中央 `m` 替换为 `文A`；已在 `public/licenses/THIRD_PARTY_NOTICES.txt` 注明来源与商标归属。
- **隐私政策**：仓库根 `PRIVACY.md`（中英双语）；公开仓库后的链接为 `https://github.com/eallion/transtodon/blob/main/PRIVACY.md`。不要恢复旧 HTML 隐私政策。

## 安全、权限与隐私红线

- 不申请 `<all_urls>`、不添加静态 `content_scripts`、不添加 `host_permissions`；主机权限只通过 `optional_host_permissions` 在用户操作时逐 origin 申请。
- 无远程代码：全部 JS 与 `bergamot-translator-worker.wasm` 随包；运行时只从 `storage.googleapis.com` 下载 Mozilla 语言包数据（经用户确认），不是可执行代码。
- 本地优先：默认本地引擎处理，帖子内容不出设备；只有用户主动配置并启用 LibreTranslate / OpenAI 兼容接口时才发送到用户配置的地址。
- API Key、服务器地址、已启用站点、缓存只存 `storage.local`，不进入 `storage.sync`、不导出、不记录日志。
- 无遥测、无分析、无广告、无追踪、无云同步。
- 不提交任何密钥或真实凭据；测试使用 mock 服务器或占位值。

## 范围外 / 不要添加

- 不做云同步（WebDAV / S3 / Git）、账号系统、DeepL、自定义服务端协议。
- 不做划词翻译、整页翻译、发帖翻译、移动端 / Safari。
- 不引入远程代码、遥测、广告、分析 SDK。
- 不重复造轮子：翻译模型/引擎、语言检测、缓存、UI 组件优先用成熟第三方组件（当前：WXT、React、Kumo、Phosphor、Simple Icons、bergamot-wasm、franc、lru-cache 等）。
- 不引入与项目无关的第三方品牌名称、素材或引用。
- 不把 `store/screenshots/mock/` 旧示意图上传到商店；商店截图使用 `store/screenshots/real-*.png`（Chrome 提交包使用其副本 `store/chrome/assets/screenshot-1-1280x800.png`）。
- 不修改、削弱或删除现有测试来让代码通过；行为变化时更新测试并保留覆盖。
- 未经明确要求，不 commit、不 push、不开 PR；保留工作树改动。

## 修改时的检查清单

1. 行为/功能变化：同步更新 `tests/unit/`、`README.md`、`CHANGELOG.md`；若影响上架文案，更新 `store/chrome/`、`store/chrome-listing.md` 与 `store/firefox-listing.md`。
2. 新增 UI 文案：更新 `src/i18n/locales/` 下全部 10 个 locale。
3. 新增依赖：确认许可证与维护状态，更新 `README.md` 第三方组件表与 `public/licenses/THIRD_PARTY_NOTICES.txt`；检查包体积。
4. 运行：`npm run typecheck && npm run lint && npm test && npm run build`；Firefox 改动再跑 `npx web-ext@latest lint --source-dir .output/firefox-mv3`。
5. 打包：`npm run zip && npm run zip:firefox`；确认 `.output/transtodon-1.0.1-{chrome,firefox,sources}.zip` 与 manifest 版本一致。
6. 商店材料：`store/chrome/` 是 Chrome 可直接复制/上传的提交包（产品详情、隐私权信息、图标、截图、宣传图块），`store/chrome-listing.md` 保留详细说明与核对清单；`store/firefox-listing.md` 是 AMO 单一文案来源。版本号、权限、数据声明、审核备注、已知限制必须与实现一致。

## 验证状态与已知限制

已验证：

- `npm run typecheck`、`npm run lint`、`npm test`（26 文件 / 198 测试）通过。
- `npm run build`、`npm run zip`、`npm run zip:firefox` 通过；Chrome 约 7.16 MB、Firefox 约 6.91 MB；zip 约 2.63 / 2.51 / 1.37 MB。
- `web-ext lint`：0 errors / 13 warnings（均为 `UNSAFE_VAR_ASSIGNMENT` innerHTML：11 个 content script + 2 个 React DOM 内部实现）/ 0 notices。
- Playwright Chromium E2E：选项页、弹窗、Chrome 加载、round2 全流程（默认值/语言规则/短帖悬停/站点导入导出/新按钮样式/本地 bergamot 翻译）；新增个人简介/About 页真实页面 E2E（Mastodon、Misskey、Pixelfed、Akkoma/Pleroma、PeerTube、WriteFreely、Friendica、NodeBB、Lemmy）、始终显示、内容开关、双语 About/简介与 9 种按钮计算样式。
- Firefox 153.9.0esr E2E：临时加载 `.output/firefox-mv3`，hachyderm.io、mastodon.social、e5n.cc 三个真实实例的 bergamot 翻译与 Kumo 选项页正常（本轮改动后已复跑）。
- 真实页面：Mastodon v4/v5/glitch-soc（hachyderm.io、mastodon.social、e5n.cc）；PeerTube、WriteFreely、Friendica、NodeBB 按钮注入；个人简介/About 页覆盖上述 9 种软件。

未验证 / 限制：

- Chrome Translator API 实际模型下载未在本机品牌版 Chrome 验证（`Translator.create()` 挂起）；已覆盖超时与 bergamot 回退。
- Akkoma/Pleroma、Misskey/Sharkey/Firefish/Iceshrimp、Pixelfed、Lemmy/PieFed 的时间线帖子适配器仍以合成 fixtures 为主；个人简介/About 页已在真实页面验证。Lemmy 无标准 `/about` 路由（404 不注入）；WriteFreely 个人页是博客流；NodeBB 仅在存在非 404 About 页时注入；Friendica About 页可能混入其他语言法律文本。
- 原生权限弹窗需人工点击确认；自动化测试使用预授权 `host_permissions` 的测试副本。
- 实例自带翻译检测已在真实 `mastodon.social/@Mastodon` 页面验证：默认跳过帖子插件按钮，个人简介仍由插件翻译；强制模式已在 `hachyderm.io/explore` 验证（官方按钮与插件按钮共存，注入 2 个插件帖子按钮）。
- 10 种界面语言为人工编写，未做母语审校；Chrome 商店条目本地化受 `_locales` 限制，后台可能只提供默认语言条目。
- Firefox Android、Safari、性能基准未验证。
- 商店未提交；仓库需设为 public 后隐私政策 URL 才可匿名访问；Chrome/AMO 开发者账号与提交由所有者完成。
- `npm audit` 的 4 个 high 来自 WXT 构建链 dev 依赖（`linkedom`/`htmlparser2`/`domutils`），不进入扩展产物。
