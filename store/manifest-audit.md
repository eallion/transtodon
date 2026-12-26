# Manifest 双平台校验记录（Transtodon 1.0.1）

校验日期：2026-12-27。对象：`npm run build:chrome` / `npm run build:firefox` 产物
`.output/chrome-mv3/manifest.json` 与 `.output/firefox-mv3/manifest.json`
（源头 `wxt.config.ts`）。方法：人工逐项核对两份 manifest 与产物文件；
Firefox 包用 `npx web-ext lint --source-dir .output/firefox-mv3`（AMO 官方校验器）。

## 逐项核对

| 检查项                                | Chrome (chrome-mv3)                                                                                                                                                                    | Firefox (firefox-mv3)                                                                                                                            |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `manifest_version`                    | 3                                                                                                                                                                                      | 3                                                                                                                                                |
| 名称 / 描述长度                       | `Transtodon`（10 字符 ≤75）；description 123 字符（≤132）                                                                                                                              | 同左                                                                                                                                             |
| `permissions`                         | `storage`、`scripting`、`activeTab`、`offscreen`                                                                                                                                       | `storage`、`scripting`、`activeTab`                                                                                                              |
| `host_permissions`                    | **无**（WXT hook 剔除）                                                                                                                                                                | **无**                                                                                                                                           |
| `<all_urls>` / 静态 `content_scripts` | 无 / 无（动态注册）                                                                                                                                                                    | 无 / 无                                                                                                                                          |
| `optional_host_permissions`           | `https://*/*`、`http://*/*`（逐 origin 申请）                                                                                                                                          | 同左                                                                                                                                             |
| CSP                                   | `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`                                                                                                                              | 同左                                                                                                                                             |
| 后台                                  | `background.service_worker`（`background.js`）                                                                                                                                         | `background.scripts`（`background.js`，event page）                                                                                              |
| 本地引擎宿主                          | `offscreen.html` + offscreen document（Chrome Translator API + bergamot worker）                                                                                                       | background event page 直接创建 bergamot worker                                                                                                   |
| 图标                                  | 16/32/48/128 PNG 齐全，与 `public/icons/` 一致（官方 Mastodon 应用图标同款紫色渐变全幅背景（`#6364FF → #563ACC`）+ 官方大象头轮廓 1:1 复刻 + 中央 `文A` 翻译元素）                     | 同左                                                                                                                                             |
| `browser_specific_settings.gecko.id`  | 不含此键                                                                                                                                                                               | `transtodon@eallion.com`                                                                                                                         |
| `gecko.strict_min_version`            | —                                                                                                                                                                                      | `142.0`（`data_collection_permissions` 在桌面 140+/Android 142+ 受支持）                                                                         |
| `gecko.data_collection_permissions`   | —                                                                                                                                                                                      | `required: ["websiteContent", "authenticationInfo"]`（本地模式不传输；可选服务器/AI 模式发送到用户配置地址；API Key 本地存储并发送给配置的服务） |
| 远程代码                              | 无；JS 与 `bergamot-translator-worker.wasm` 均在包内；运行时只从 `storage.googleapis.com` 下载 Mozilla 语言包数据                                                                      | 同左                                                                                                                                             |
| WASM 分发                             | 产物根目录 `bergamot-translator-worker.wasm`（5,176,286 字节，SHA-256 `68eda6d8…06b023a`），与 `node_modules/@anylang/bergamot-wasm/build/` 一致                                       | 同左                                                                                                                                             |
| 包体积                                | 约 7.16 MB（WASM 5.18 MB + JS/HTML/CSS/图标；Kumo 样式约 182 KB；10 种界面语言 options chunk 约 120 KB）                                                                               | 约 6.91 MB（不含 Chrome 专用 offscreen 入口与重复 WASM）                                                                                         |
| 产物文件                              | `background.js`、`content-scripts/content.js`、`offscreen.html`、`options.html`、`popup.html`、`chunks/*`、`assets/bergamot-worker-*.js`、`bergamot-translator-worker.wasm`、`icons/*` | 同左但无 `offscreen.html` / `chunks/offscreen-*.js`                                                                                              |

## web-ext lint 结果（Firefox 包）

```text
npx web-ext lint --source-dir .output/firefox-mv3
errors: 0, warnings: 13, notices: 0
```

警告构成：

- `UNSAFE_VAR_ASSIGNMENT` ×13：打包后 JS 中 `innerHTML` 赋值。来源：
  - 11 个来自 content script：`src/content/controller.ts` 保存/恢复页面原文 HTML（`originalHtml`、`originalCwHtml`、`originalPollHtml`）以及把已转义引擎输出 + 原样拼回的受保护节点写入译文 HTML；`src/content/page-content-controller.ts` 保存/恢复个人简介与 About 页原文 HTML、写入译文 HTML；`src/ui/translation-block.ts` 把控制器生成的译文 HTML 写入 Shadow DOM 的 `.body`；`src/utils/placeholder.ts` 引擎输出先 `escapeHtml`，仅把原始 `<a>`/`<img>`/`<code>`/`<br>` 等节点按占位符索引拼回；
  - 2 个来自 React DOM 内部 `dangerouslySetInnerHTML` 实现（`chunks/nodeinfo-*.js`），Transtodon 未使用该 API。
    均为警告非错误；不注入远程或未转义的第三方标记。AMO 人工审核时按 `firefox-listing.md` 审核备注说明。

## Chrome 侧说明

- Chrome Web Store 无公开离线校验器；已人工核对：MV3、service worker、无远程代码、权限最小化、无未识别键（`browser_specific_settings` 已剔除）、图标 128 齐全、描述长度合规。
- 已在 Playwright Chromium 1260 中真实加载 `.output/chrome-mv3`（测试副本仅补 `host_permissions` 以便自动化授权）：offscreen document 创建成功，bergamot worker 从扩展根目录加载 `bergamot-translator-worker.wasm` 并完成翻译；真实鼠标点击不触发 Mastodon 导航；React 19 + Kumo 选项页/弹窗交互正常，`ja → zh-CN` 经英语中转一次下载 `ja-en` + `en-zh` 两个语言包。
- 个人简介/About 页真实页面 E2E：Mastodon（mastodon.social）、Misskey（misskey.io）、Pixelfed（pixelfed.social）、Akkoma/Pleroma（pleroma.envs.net）、PeerTube（peertube.tv）、WriteFreely（read.write.as）、Friendica（libranet.de）、NodeBB（community.nodebb.org）、Lemmy（lemmy.dbzer0.com）均注入对应样式按钮并完成翻译；NodeBB/Lemmy `/about` 404 不注入；「始终显示」、内容范围开关、双语 About/简介与 9 种按钮计算样式已验证。
- 实例自带翻译检测：`mastodon.social/@Mastodon`（Mastodon 5.0.4，`configuration.translation.enabled=true`）默认不注入帖子插件按钮，个人简介仍由插件翻译；`hachyderm.io/explore` 默认 0 个插件帖子按钮，开启 `forcePluginTranslation` 后注入 2 个；`e5n.cc`（`configuration.translation.enabled=false`）默认注入插件按钮；Chrome 商店截图已改用 `mastodon.social/@Mastodon` 官方账号页面。
- 本机品牌版 Chrome 159 无法通过命令行加载未打包扩展（Chrome 137+ 限制），且 `Translator.create()` 在本环境挂起；真实 Chrome 的「加载已解压的扩展程序」与原生权限弹窗需人工确认一次。

## Firefox 侧说明

- 已在 Firefox 153.9.0esr（headless + geckodriver 0.37.1）临时加载 `.output/firefox-mv3`：background event page 创建 bergamot worker、加载 WASM、下载 Mozilla 语言包并翻译；hachyderm.io、mastodon.social、e5n.cc 三个真实实例通过；Kumo 选项页正常渲染。
- 构建通过 `entrypoints:found` hook 排除 Chrome 专用 `offscreen` 入口，避免重复 WASM 资源；WASM 通过 `build:publicAssets` 作为独立文件复制，避免 Vite lib 模式把 WASM 内联进 worker JS（否则 worker 超过 5 MB，web-ext lint 报 `FILE_TOO_LARGE`）。

## 遗留项

- 隐私政策已改为仓库根 `PRIVACY.md`；需所有者将仓库设为 public 后使用 `https://github.com/eallion/transtodon/blob/main/PRIVACY.md`。
- 原生权限弹窗（Chrome/Firefox）未自动化；自动化测试使用预授权 host_permissions 的测试构建。
- Chrome Translator API 实际模型下载未在本机品牌版 Chrome 验证（`create()` 挂起）；已覆盖 15 秒空闲超时与 bergamot 回退。
- Akkoma/Pleroma/Misskey/Pixelfed/Lemmy 的时间线帖子适配器仍以合成 fixtures 为主；个人简介/About 页已在真实页面验证。Lemmy 无标准 `/about` 路由；WriteFreely 个人页是博客流；NodeBB 仅在存在非 404 About 页时注入；Friendica About 页可能混入其他语言法律文本，源语言按开头 600 字符采样判断。
- 性能基准（滚动帧率、内存）未测量。
