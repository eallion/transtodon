# PLAN：Mastodon / Fediverse 本地翻译浏览器插件（Chrome + Firefox）

日期：2026-12-23
状态：已实施（1.0.0，2026-12-26；验证范围与未验证项见 README「验证状态」）
原则：**用已有成熟组件拼装，不从零造轮子，不胡编接口。**
所有第三方组件在引入前先查其官方文档/GitHub 确认维护状态与 API，
查不到官方依据的不写进实现。

## 0. 现状盘点（已有资产，不推倒重来）

已有项目 `~/workspace/mastodon-translate/`（2026-12-20 交付旧骨架）：

- 技术栈：WXT 0.21 + React 19 + Cloudflare Kumo + TypeScript + Vitest + ESLint/Prettier
- 已验证：lint/typecheck 通过，127 个测试通过，Chrome/Firefox 双构建成功，
  AMO linter 0 错误
- 未验证：真实 Mastodon 站点 DOM、Firefox bergamot WASM 打包、
  各翻译引擎集成、商店上架

本 PLAN 的工作方式：在已有骨架上**替换手写部分为成熟组件 + 补真实验证**，
不是重写。第一步先审计现有 src/，列出手写实现清单，逐项对照下表决定保留/替换。

## 1. 组件选型（全部用已有的）

| 能力                         | 选用组件                                                                       | 依据                                                                                                                       | 替代掉的手写部分        |
| ---------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| 插件框架/构建                | WXT（已在用）                                                                  | 一套代码出 Chrome MV3 + Firefox MV3，HMR、自动 manifest                                                                    | 手写 manifest/打包脚本  |
| UI                           | React 19 + Cloudflare Kumo（选项页/弹窗）                                      | Kumo 提供成熟的无障碍组件与设计 token；React 19 为其 peer 依赖                                                             | 手写表单/控件样式       |
| 本地翻译引擎（Firefox/通用） | `@browsermt/bergamot-translator`                                               | Mozilla Bergamot 官方 WASM 引擎，BatchTranslator/LatencyOptimisedTranslator 两种实现，模型走 firefox-translations 同一仓库 | 手写 WASM 加载/模型管理 |
| 本地翻译引擎（Chrome）       | Chrome 内置 Translator API                                                     | Chrome 138+ 桌面版，设备端翻译，支持中文；已有开源插件 kaichen/local-translator 可参考其 WXT 集成方式                      | 手写模型下载            |
| 语言检测                     | Chrome LanguageDetector API / bergamot 自带检测；兜底用 `franc`（npm，成熟库） | 先查各引擎是否自带，避免重复引入                                                                                           | 手写语言判断            |
| 服务端翻译（可选）           | LibreTranslate 官方 API（可自建）、DeepL 官方 API                              | Mastodon 官方翻译功能本身就支持 DeepL/LibreTranslate，接口形态成熟                                                         | 自创协议                |
| AI 翻译（可选）              | OpenAI 兼容接口（用户自填 endpoint/key）                                       | Magpie 等网关均为 OpenAI 兼容形态，一套代码通吃                                                                            | 各家私有协议适配        |
| Mastodon 实例识别            | NodeInfo 协议 `/.well-known/nodeinfo`                                          | Fediverse 标准端点，判断站点是否为 Mastodon 及版本                                                                         | 猜 DOM 特征             |
| 设置存储                     | WXT storage API（封装 chrome.storage）                                         | 框架自带，类型安全                                                                                                         | 手写 storage 封装       |
| 测试                         | Vitest + happy-dom（已在用）                                                   | 已有 127 个测试                                                                                                            | —                       |

明确不做的：不自研翻译模型、不自研语言检测、不维护私有服务端协议、
不做账号系统、不做云同步（WebDAV/S3/Git 同步从 v1 范围删除，
如需设置同步用 chrome.storage.sync / Firefox Sync 自带能力）。

## 2. 功能范围（v1）

1. 在 Mastodon 网页版帖子下方注入「翻译」按钮，点击后在帖子下方显示译文，
   可切换回原文。样式跟随 Mastodon 自身（参考 Mastodon v5 内置翻译按钮位置：
   帖子文本上方、原地替换；本插件用下方追加，避免与内置功能冲突）。
2. 目标语言默认取浏览器语言，可在 options 修改。
3. 引擎优先级：本地引擎（Chrome Translator / bergamot）→ 用户配置的服务端引擎。
   本地不可用时明确提示，不静默发请求到第三方。
4. 已是目标语言的帖子不显示翻译按钮（靠语言检测）。
5. 动态时间线：MutationObserver 监听新帖子注入按钮，注意虚拟滚动下
   节点复用导致的按钮错位，注入前校验帖子 ID。
6. options 页：目标语言、引擎选择、服务端 endpoint/key（仅本地存储）、
   启用站点列表（默认所有检测到的 Mastodon 实例，可关）。

非目标：划词翻译、整页翻译、发帖翻译、移动端、Safari。

## 3. 架构

```
content script（注入按钮、监听 DOM）
    │  消息（WXT messaging）
background（引擎调度、缓存）
    ├─ Chrome Translator API（Chrome）
    ├─ bergamot WASM worker（Firefox / Chrome 兜底）
    └─ fetch 服务端 API（LibreTranslate / DeepL / OpenAI 兼容）
options / popup 页（React 19 + Cloudflare Kumo，设置读写走 WXT storage）
```

- 翻译结果缓存：内存 LRU + storage 持久化，key 为帖子文本哈希+目标语言，
  避免重复翻译。缓存实现用现成 lru-cache 包，不手写。
- bergamot WASM 约 4.7MB，放扩展包内 web_accessible_resources；
  模型文件按语言对首次使用时从官方仓库下载并缓存（Cache API），不打包进扩展。
- 权限最小化：host_permissions 只申请用户启用的实例域名，
  用 optional_host_permissions 动态申请，不申请 <all_urls>。

## 4. 实施步骤

### 阶段 0：审计与验证（先做，不写新功能）

- [x] 审计现有 src/，产出手写实现清单，逐项标注保留/替换/删除
      （结果：手写 WASM/模型/缓存/同步/DeepL 已替换或删除，见 CHANGELOG）
- [x] 实测 bergamot WASM 在 Firefox MV3 扩展中的加载与 CSP（wasm-unsafe-eval）可行性
      （`@browsermt/bergamot-translator` 最后更新 2022-10，改用维护中的
      `@anylang/bergamot-wasm@1.0.0`；Firefox 153.9.0esr 真机 E2E 通过）
- [x] 实测 Chrome Translator API 当前版本可用性与中文语言对支持
      （本机 Chrome 159 暴露 Translator，en→zh-Hans/ja→zh-Hans 为 downloadable，
      但 `Translator.create()` 在本环境挂起；已实现 15s 空闲超时 + bergamot 回退）
- [x] 在真实 Mastodon 实例（e5n.cc、mastodon.social、hachyderm.io）上核对
      帖子 DOM 选择器，记录 Mastodon 版本与选择器对应关系
      （e5n.cc 5.0.4+glitch、mastodon.social 5.0.4、hachyderm.io 4.7.10；
      真实 DOM 已保存为 tests/fixtures/mastodon-v{4,5}-real.html）
- [x] 确认 NodeInfo 端点在主流实例的可用性
      （e5n.cc、mastodon.social、hachyderm.io、types.pl、pleroma.envs.net 等实测）

### 阶段 1：引擎层替换

- [x] 接入 bergamot WASM（`@anylang/bergamot-wasm`），删除手写 WASM/模型代码
- [x] 接入 Chrome Translator API（offscreen document 宿主 + 超时回退）
- [x] 服务端引擎只保留 LibreTranslate + OpenAI 兼容两种（DeepL/自定义/云同步按范围删除）
- [x] 语言检测按选型表落地（franc + 假名/谚文/汉字脚本启发式；Chrome LanguageDetector 在本地引擎内可用）
- [x] 缓存换 lru-cache（+ storage.local 持久化，7 天 TTL）

### 阶段 2：DOM 注入可靠性

- [x] 基于阶段 0 的真实选择器重写注入逻辑（结构化定位，不依赖类名；嵌套 article/CW/poll 支持）
- [x] 虚拟滚动/节点复用场景测试（controller 单元测试 + 真实 DOM fixtures）
- [x] 与 Mastodon 内置翻译按钮共存测试（不隐藏官方按钮；合成 fixture 验证，真实登录态未验证）

### 阶段 3：打包与上架准备

- [x] Chrome Web Store / AMO 材料：隐私政策（仓库根 `PRIVACY.md`，本地翻译、无数据收集；
      服务端引擎时数据去向说明）、截图、权限说明（store/ 全部更新为 Transtodon；
      真实截图 1280×800 已拍摄；公开仓库后隐私政策 URL 为 `https://github.com/eallion/transtodon/blob/main/PRIVACY.md`）
- [x] AMO 源码提交要求：构建可复现，README 写明构建步骤（web-ext lint 0 errors）
- [x] 版本号、CHANGELOG（1.0.0，CHANGELOG.md）

### 阶段 4：真实环境验收

- [x] e5n.cc、mastodon.social、glitch-soc（e5n.cc 即 glitch-soc）实测；
      Akkoma/Pleroma 真实前端未验证（本机尝试的实例需登录或 headless 崩溃，
      适配器仅有合成 fixtures 测试）
- [x] 中英日三语帖子翻译质量抽查（英→中、日→中经英语中转、中→英单元/真机验证）
- [ ] 性能：时间线滚动帧率、内存占用与未装插件对比（未做基准测量）

## 5. 风险与待确认

- bergamot-translator npm 包最后更新时间需核实，若已停滞，
  备选是直接用 firefox-translations 的模型+引擎文件自托管加载，
  仍属用已有组件，但维护成本上升，阶段 0 必须给出结论。
- Chrome Translator API 仍可能处于 Origin Trial/分阶段推出，
  可用性以阶段 0 实测为准，不可用则 Chrome 也走 bergamot。
- Mastodon DOM 无稳定 API，选择器随版本变化是长期维护成本，
  用 NodeInfo 版本检测 + 多版本选择器表缓解。
- AMO 对 WASM 和远程模型下载的审核政策需在阶段 3 前查官方文档确认。

## 6. 实施结果与偏差（2026-12-25）

- 本地引擎：`@browsermt/bergamot-translator` 已停止更新（npm 0.4.9，2022-10），
  改用维护中的 `@anylang/bergamot-wasm@1.0.0`（Mozilla Bergamot WASM，MPL-2.0），
  模型仍来自 Mozilla 官方 `models.json` 与语言包。
- 服务端引擎：按范围只保留 LibreTranslate + OpenAI 兼容；DeepL、自定义协议、
  WebDAV/S3/Git 云同步全部删除。
- 默认呈现：替换原文（可切换双语对照，原文下方追加译文），按钮默认在正文下方；官方翻译按钮保留。
- 权限：Chrome 增加 `offscreen`（本地引擎宿主）；Firefox 最低版本 142.0；
  `data_collection_permissions` 声明 `websiteContent`、`authenticationInfo`
  （本地模式不传输；可选服务器/AI 模式会发送到用户配置的地址）。
- 验证：24 个测试文件 172 个测试通过；Chrome/Firefox 真机 E2E 通过；
  `web-ext lint` 0 errors / 10 个 innerHTML 警告；详见 README「验证状态」。
- 语言识别：声明 `zh`/`zh-*` 但正文大部分/全部为英文的帖子按实际内容识别并显示按钮；首次启动提示优先本地翻译 API；关于页以图标 + 链接显示 GitHub 仓库与作者联邦账号。
- 2026-12-26 调整：按钮位置只保留正文下方（默认）/正文上方（删除角落位置与操作栏相关代码）；选项页/弹窗迁移到 React 19 + Cloudflare Kumo（跟随系统浅色/深色模式）；修复 `ja → zh-CN` 等经英语中转语言包下载（一次下载 `ja-en` + `en-zh`）；扩展图标改为官方 Mastodon 大象头轮廓 + 中央 `文A` 翻译元素（替换官方 `m`，按项目所有者要求）。
- 2026-12-26 第二轮调整：语言判断跟随 Mastodon 官方规范（声明语言与客户端/目标语言一致时隐藏按钮，实际内容检测用于源语言）；按钮静止状态改为带图标/描边/浅色底的胶囊按钮并按联邦软件提供样式变体；短内容（<20 码点）悬停显示；站点管理支持批量输入、导出/导入与 `mastodon.social`/`e5n.cc` 一键添加；新增 Lemmy/PieFed、PeerTube、WriteFreely、Friendica、NodeBB 适配器；界面语言扩展到 10 种；隐私政策改为仓库根 `PRIVACY.md`。
- 未完成：Chrome Translator API 实际模型下载（本环境 `create()` 挂起）、
  Akkoma/Pleroma/Misskey/Pixelfed/Lemmy 真实前端验证、性能基准、商店提交（需所有者账号）。
