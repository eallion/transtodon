# Changelog

## 1.0.1 — 2026-12-27

### 新增

- 实例自带翻译检测：通过 `GET /api/v2/instance` 的 `configuration.translation.enabled` 判断实例是否提供自带帖子翻译，并以页面上的官方翻译按钮作为 DOM 回退；检测结果在后台内存中短期缓存。
- 新增「强制使用插件翻译」设置（默认关闭）：默认在实例自带帖子翻译时不注入 Transtodon 的帖子翻译按钮，使用实例原翻译；开启后即使实例提供翻译也显示插件按钮。个人简介与实例 About 页仍由插件翻译（Mastodon 官方翻译不覆盖这些内容）。
- Chrome Web Store 提交包 `store/chrome/`：`product-details.md`、`privacy-practices.md`、`assets/icon-128.png`、`assets/screenshot-1-1280x800.png`、`assets/small-promo-tile-440x280.png`、`assets/marquee-promo-tile-1400x560.png`、`assets/SHA256SUMS`；`scripts/generate-chrome-assets.py` 可复现生成。
- 图标紫色背景改为 Mastodon 官方应用图标 1:1 复刻：全幅紫色渐变 `#6364FF → #563ACC`、官方大象头轮廓与投影；中央 `m` 仍替换为 `文A`。重新生成 16/32/48/128 PNG。

### 变更

- Chrome 商店截图改用 `https://mastodon.social/@Mastodon` 官方账号页面：`store/screenshots/real-1-bilingual.png`（双语简介）与 `real-2-replace.png`（替换简介），并同步 `store/chrome/assets/screenshot-1-1280x800.png`。
- 更新 `README.md`、`AGENTS.md`、`PRIVACY.md`、`store/README.md`、`store/chrome-listing.md`、`store/firefox-listing.md`、`store/manifest-audit.md`、`store/screenshots/README.md` 与第三方声明；隐私政策补充 `/api/v2/instance` 检测说明。
- `wxt.config.ts` 的 AMO 源码包排除 `release/**` 与 `store/screenshots/mock/**`，避免把发布包递归打包进源码包。
- 测试增至 26 个测试文件、198 个测试；新增 `tests/unit/instance-translation.test.ts` 与控制器实例翻译检测/强制插件测试。

## 1.0.0 — 2026-12-26

首个可发布版本（Chrome MV3 / Firefox MV3）。

### 新增

- 本地优先翻译：Chrome 优先使用内置 Translator API，失败/不可用时回退到随包分发的 bergamot WASM（`@anylang/bergamot-wasm`）+ Mozilla 官方语言包；Firefox 直接使用 bergamot WASM。
- 语言包按语言对经用户确认后下载（含经英语中转的 `src→en→zh` 路径，一次确认显示总大小），支持进度显示、SHA-256 校验、Cache Storage / IndexedDB 缓存、选项页删除。
- 可选 LibreTranslate 与 OpenAI 兼容（含流式解析）引擎；引擎优先级可排序，失败自动降级，归属小字显示实际引擎。
- Mastodon v4/v5、glitch-soc、Hometown 结构化适配器（不依赖类名），以及 Akkoma/Pleroma、Misskey/Sharkey/Firefish/Iceshrimp、Pixelfed、Lemmy/PieFed、PeerTube、WriteFreely、Friendica、NodeBB 适配器；支持嵌套 article、CW（details/summary、aria-expanded、Mastodon v5 Callout）、投票选项、图片 alt。
- 注入 UI：两种按钮位置（正文下方默认在左、正文上方在右）、替换原文（默认）/双语对照、三种装饰样式、源语言下拉重译；Shadow DOM 隔离样式；阻止点击/鼠标事件冒泡，避免 Mastodon 打开帖子详情。旧版本遗留的角落位置/操作栏配置自动回退为正文下方。
- 占位符保护：提及、话题、URL、自定义 emoji、代码、`<br>` 原样保留；HTML 模式 `<x id="n"></x>` 占位符 + 校验失败时按纯文本分段翻译回退。
- 语言检测：`franc` + 假名/谚文/汉字脚本启发式；语言判断跟随 Mastodon 官方规范（声明语言与客户端/目标语言或「我懂的语言」一致时不显示按钮）；声明 `zh`/`zh-*` 但正文大部分或全部为英文的帖子按实际内容识别源语言。
- 自动翻译：IntersectionObserver + 并发队列，可限制仅短帖（≤140 字）。
- 译文缓存：`lru-cache` + `storage.local`，7 天 TTL。
- 选项页与弹窗使用 React 19 + Cloudflare Kumo 组件库（10 种界面语言，跟随系统浅色/深色模式）：通用、翻译引擎、自动翻译、内容范围、站点管理（批量输入/导入导出/NodeInfo 识别）、关于；关于页以「图标 + 链接」显示 GitHub 仓库 `eallion/transtodon`、作者联邦账号 `@eallion@e5n.cc` 与隐私政策；首次启动（尚未启用站点）时在弹窗与选项页明显提示优先使用本地翻译 API。
- 语言包下载修复：`ja → zh-CN` 等需要经英语中转的语言对会一次下载 `ja-en` + `en-zh` 两个语言包，进度按缺失包总大小计算，选项页显示请求的 `ja-zh` 语言对；下载失败使用独立错误提示。
- 扩展图标更新为 Mastodon 官方应用图标同款紫色渐变全幅背景（`#6364FF → #563ACC`）+ 官方大象头轮廓与投影 1:1 复刻，中央 `m` 位置替换为经典 `文A` 翻译元素（按项目所有者要求）。`scripts/generate-icons.py` 可复现生成 16/32/48/128 PNG。
- 弹窗：当前站点启用（逐域名申请站点 + `storage.googleapis.com` 权限）、NodeInfo 实例信息、引擎快速切换、自动翻译开关。
- 权限最小化：无 `<all_urls>`、无静态 content_scripts、无 host_permissions；动态注册 content script。
- 测试：25 个测试文件、192 个测试；真实 Mastodon v4/v5 DOM fixtures 与新增联邦软件 fixtures；Chrome/Firefox 真机 E2E 验证脚本（仓库外 scratch）。
- 商店材料：Chrome/AMO 文案、隐私政策、manifest 审计、真实截图（1280×800）。

### 第二轮调整（2026-12-26）

- 按钮位置选项顺序改为「正文下方（默认）/正文上方」，译文呈现默认「替换原文」。
- 语言判断跟随 Mastodon 官方规范：声明语言与客户端/目标语言（或「我懂的语言」）一致时不显示按钮；实际内容检测仍用于选择翻译源语言。
- 翻译按钮静止状态改为带 `文A` 图标、强调色描边与浅色底的胶囊/圆角按钮；按 Mastodon/glitch-soc、Misskey/Sharkey、Pixelfed、Akkoma/Pleroma、Lemmy/PieFed、PeerTube、WriteFreely、Friendica、NodeBB 提供样式变体。
- 短内容（空白折叠后少于 20 个 Unicode 码点）默认不占位显示按钮，悬停/聚焦帖子时显示、移走后隐藏；触屏设备始终显示。
- 站点管理新增批量输入、JSON 导出、JSON/纯文本导入（合并并应用启用/停用状态）；默认提供 `mastodon.social` 与 `e5n.cc` 一键添加。
- 新增 Lemmy/PieFed、PeerTube、WriteFreely、Friendica、NodeBB 适配器；PeerTube/WriteFreely/Friendica/NodeBB 已在真实页面验证按钮注入。
- 界面语言扩展到 10 种：简体中文、繁體中文、English、日本語、한국어、Deutsch、Français、Español、Português、Русский。
- 隐私政策改为仓库根 `PRIVACY.md`，所有文档与关于页链接指向 `https://github.com/eallion/transtodon/blob/main/PRIVACY.md`；删除旧 `store/privacy-policy.html`。

### 第三轮调整（2026-12-26）

- 首发版本号定为 `1.0.0`（package.json、manifest、CHANGELOG、README 与商店材料同步）。
- 关于页 GitHub / Mastodon 图标改用 Simple Icons（`simple-icons` 16.41.0，CC0-1.0），并补充第三方声明。
- 重写 Chrome Web Store 与 Firefox AMO 上架资料为可直接复制到后台的提交文案，补充审核备注、数据使用声明、提交步骤与核对清单。

### 第四轮调整（2026-12-26）

- 新增个人简介与实例 About 页翻译：Mastodon/glitch-soc、Misskey/Sharkey、Pixelfed、Akkoma/Pleroma、PeerTube、WriteFreely、Friendica、NodeBB 的 About 页，以及 Mastodon、Misskey、Pixelfed、Akkoma/Pleroma、Lemmy/PieFed、PeerTube、Friendica、NodeBB 的个人简介；About 页双语模式按段落追加无标题译文块，替换模式可恢复原文；Lemmy 无标准 `/about` 路由、WriteFreely 个人页是博客流、NodeBB `/about` 404 时不注入。
- 「内容范围」新增「翻译个人简介」「翻译实例关于页」两个开关（默认开启），可实时开关。
- 「通用」新增「翻译按钮显示」两态设置：默认「仅非我熟悉的语言」，可选「始终显示」；「始终显示」模式下同语言内容与短帖也显示按钮，同语言内容点击后提示「内容已是目标语言」而不调用引擎。
- 按钮样式降低对比度（约 7% 强调色底、24% 描边、86% 强调色文字），保留各联邦软件圆角/字重/强调色变体；补充 pointer/touch 事件阻止冒泡，避免宿主页面重渲染。
- 语言检测增强：短英文/荷兰文简介使用函数词启发式，减少 `franc` 对短文本的误判；About 页取开头 600 字符采样，避免页尾其他语言法律文本干扰；Misskey 关于页定位在替换译文后保持稳定；Friendica 页面不再被 Misskey 适配器误判。
- 测试增至 25 个测试文件、192 个测试；新增 `tests/unit/page-content.test.ts` 覆盖定位、替换/双语、开关、始终显示、按钮样式与混合语言采样。
- 真实页面 E2E 覆盖 Mastodon、Misskey、Pixelfed、Akkoma/Pleroma、PeerTube、WriteFreely、Friendica、NodeBB、Lemmy 的个人简介/About 页；NodeBB/Lemmy `/about` 404 不注入；验证始终显示、两个内容开关、双语 About/简介与 9 种按钮计算样式。

### 第五轮调整（2026-12-27）

- 图标紫色背景改为 Mastodon 官方应用图标 1:1 复刻：全幅紫色渐变 `#6364FF → #563ACC`、官方大象头轮廓与投影；中央 `m` 仍替换为 `文A`。重新生成 16/32/48/128 PNG。
- 新增 Chrome Web Store 提交包 `store/chrome/`：`product-details.md`（产品详情）、`privacy-practices.md`（隐私权相关信息）、`assets/icon-128.png`、`assets/screenshot-1-1280x800.png`（1 张 1280×800 真实截图）、`assets/small-promo-tile-440x280.png`、`assets/marquee-promo-tile-1400x560.png`、`assets/SHA256SUMS`。
- 新增 `scripts/generate-chrome-assets.py` 可复现生成 Chrome 图标副本、截图副本与两张宣传图块；更新 `store/README.md`、`store/chrome-listing.md`、`store/manifest-audit.md`、`README.md`、`AGENTS.md` 与第三方声明。
- 修正英文商店文案中按钮显示两态标签为 `Only for unfamiliar languages` / `Always show`。

### 变更（相对旧骨架）

- 项目更名为 **Transtodon**（gecko id `transtodon@eallion.com`）。
- 移除云同步（WebDAV / S3 / Git）、DeepL 与自定义服务端协议；服务端引擎仅保留 LibreTranslate + OpenAI 兼容。
- 默认按钮位置为正文下方，默认呈现为替换原文（可切换双语对照）；不再隐藏 Mastodon 官方翻译按钮。
- UI 从 Preact 迁移到 React 19 + Cloudflare Kumo（移除 `preact` 与 `@preact/preset-vite`）。
- 本地引擎从手写 WASM/模型代码替换为 `@anylang/bergamot-wasm` + Mozilla models.json。
- 缓存从手写实现替换为 `lru-cache` + WXT storage。
- Firefox 最低版本 142.0；`data_collection_permissions` 声明 `websiteContent`、`authenticationInfo`（本地模式不传输；可选服务器/AI 模式会发送到用户配置的地址）。
- Firefox 构建排除 Chrome 专用 offscreen 入口，WASM 作为独立文件分发（不再内联进 worker JS）。

### 已知限制

- Chrome Translator API 实际模型下载未在本机品牌版 Chrome 上验证（`create()` 挂起）；已覆盖超时与 bergamot 回退。
- Akkoma/Pleroma/Misskey/Pixelfed/Lemmy 适配器仅合成 fixtures 验证，未在真实前端验证；PeerTube/WriteFreely/Friendica/NodeBB 已验证按钮注入。
- 官方翻译按钮共存仅合成 fixture 验证。
- 原生权限弹窗、Firefox Android、性能基准未自动化验证。
