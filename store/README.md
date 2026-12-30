# 商店上架材料（Transtodon 1.0.1）

本目录为 Chrome Web Store 与 Firefox Add-ons (AMO) 的上架准备材料。
**未登录任何商店账号、未实际提交**；提交动作须由项目所有者本人完成。

## 材料清单

| 文件                 | 内容                                                                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chrome/`            | Chrome Web Store 提交包：`product-details.md`、`privacy-practices.md`、`assets/`（图标、1 张 1280×800 截图、440×280 小型宣传图块、1400×560 最大型宣传图块、SHA256SUMS） |
| `chrome-listing.md`  | Chrome Web Store 详细说明与核对清单：字段速查、中英简短/详细描述、单一用途、权限逐条说明、数据使用声明、审核备注、提交步骤                                              |
| `firefox-listing.md` | AMO 单一文案来源：字段速查、中英摘要/描述、数据收集声明、权限说明、审核备注、源码包提交说明、提交步骤与核对清单                                                         |
| `../PRIVACY.md`      | 双语隐私政策 Markdown（仓库根；公开仓库后链接 `https://github.com/eallion/transtodon/blob/main/PRIVACY.md`）                                                            |
| `badges/`            | README 安装区使用的商店徽章图片：`chrome-web-store.png`、`firefox-addons.svg`                                                                                        |
| `screenshots/`       | 真实截图 1280×800 ×4（`real-*.png`）；旧示意图归档在 `screenshots/mock/`，不可上传                                                                                      |
| `manifest-audit.md`  | 双平台 manifest 与 linter 校验记录（权限最小化/gecko id/data_collection/CSP/包体积）                                                                                    |

图标：`public/icons/icon-{16,32,48,128}.png`（官方 Mastodon 应用图标同款紫色渐变全幅背景 `#6364FF → #563ACC` + 官方大象头轮廓 1:1 复刻，中央 `m` 替换为 `文A` 翻译元素；`scripts/generate-icons.py` 使用 cairosvg + Pillow 生成，可复现）。

## 当前状态（2026-12-27）

已完成：

- 名称统一为 **Transtodon**；manifest `name`、options、popup、README、商店文案、隐私政策均已更新。
- 首发版本号定为 **1.0.0**，当前发布版本 **1.0.1**（`package.json`、manifest、CHANGELOG、README、商店材料一致）。
- 真实截图 4 张（1280×800）：`screenshots/real-1-bilingual.png`、`real-2-replace.png`（`mastodon.social/@Mastodon` 官方账号个人简介）、`real-3-options-engines.png`、`real-4-options-sites.png`（选项页）。
- `web-ext lint`：0 errors，13 个 `UNSAFE_VAR_ASSIGNMENT`（innerHTML）警告（11 个 content script + 2 个 React DOM 内部实现）；详见 `manifest-audit.md`。
- 许可证：仓库根 `LICENSE`（MIT，Charles Chin 2026）；bergamot WASM 为 MPL-2.0；关于页图标使用 Simple Icons（CC0-1.0），已写入 `public/licenses/THIRD_PARTY_NOTICES.txt`。
- README 已包含构建步骤、Firefox 源码包与可复现构建说明、验证状态与已知限制。
- Firefox 本地引擎（bergamot WASM + Mozilla 语言包）已打包并在 Firefox 153.9.0esr 真机验证。
- 2026-12-26 调整：默认呈现改为替换原文（双语对照在下方）；按钮位置顺序改为正文下方（默认）/正文上方（删除角落位置与操作栏相关代码）；语言判断跟随 Mastodon 官方规范（声明语言与客户端/目标语言一致时隐藏按钮，实际内容检测用于源语言）；按钮静止状态改为带图标/描边/浅色底的胶囊按钮并按联邦软件提供样式变体；短内容（<20 码点）悬停显示按钮；站点管理支持批量输入、导出/导入与 `mastodon.social`/`e5n.cc` 一键添加；新增 Lemmy/PieFed、PeerTube、WriteFreely、Friendica、NodeBB 适配器；界面语言扩展到 10 种；隐私政策改为仓库根 `PRIVACY.md`；关于页改为 Simple Icons 图标 + `eallion/transtodon` / `@eallion@e5n.cc` / 隐私政策链接；首次启动提示优先本地翻译 API；选项页/弹窗迁移到 React 19 + Cloudflare Kumo；修复 `ja → zh-CN` 等经英语中转语言包下载；图标改为官方 Mastodon 大象头轮廓 + 中央 `文A` 翻译元素（替换官方 `m`）。
- 2026-12-26 第四轮：新增个人简介与实例 About 页翻译（Mastodon/glitch-soc、Misskey/Sharkey、Pixelfed、Akkoma/Pleroma、PeerTube、WriteFreely、Friendica、NodeBB 的 About 页；Mastodon、Misskey、Pixelfed、Akkoma/Pleroma、Lemmy/PieFed、PeerTube、Friendica、NodeBB 的个人简介）；「内容范围」新增「翻译个人简介」「翻译实例关于页」开关（默认开启）；「通用」新增「翻译按钮显示」两态（默认仅非我熟悉的语言，可选「始终显示」）；按钮对比度降低；语言检测增加短英文/荷兰文简介启发式与 About 页开头 600 字符采样；真实页面 E2E 覆盖 9 种软件的个人简介/About 页、始终显示、内容开关、双语 About/简介与 9 种按钮计算样式；测试 25 文件 / 192 测试；Chrome 7.15 MB、Firefox 6.90 MB；`web-ext lint` 0 errors / 13 warnings。
- 两份商店资料已按 1.0.0 重写为可直接复制到后台的提交文案，并补充审核备注、数据使用声明、提交步骤与核对清单。
- 2026-12-27：图标紫色背景改为 Mastodon 官方应用图标 1:1 复刻（官方紫色渐变 `#6364FF → #563ACC` + 官方大象头轮廓 + 官方投影，中央 `m` 替换为 `文A`）；新增 Chrome 提交包 `store/chrome/`：产品详情、隐私权相关信息、1 张 1280×800 真实截图、440×280 小型宣传图块、1400×560 最大型宣传图块与校验和；`scripts/generate-chrome-assets.py` 可复现生成。
- 2026-12-27（1.0.1）：新增实例自带翻译检测（`/api/v2/instance` `configuration.translation.enabled` + 页面官方翻译按钮回退）；默认使用实例自带帖子翻译，新增「强制使用插件翻译」开关（默认关闭）；Chrome 截图改用 `https://mastodon.social/@Mastodon` 官方账号页面；测试 26 文件 / 198 测试。

仍需所有者完成（无法由代码/自动化代替）：

- [ ] 将仓库设为 public，并在 Chrome Web Store 与 AMO 后台填入隐私政策 URL：`https://github.com/eallion/transtodon/blob/main/PRIVACY.md`。
- [ ] Chrome Web Store 开发者账号（一次性注册费）并创建条目；按 `chrome/product-details.md` 与 `chrome/privacy-practices.md` 填写，上传 `chrome/assets/` 中的图标、截图与宣传图块。
- [ ] AMO 账号并上传 `.output/transtodon-1.0.1-firefox.zip` 与 `.output/transtodon-1.0.1-sources.zip`；按 `firefox-listing.md` 填写并粘贴审核备注。
- [ ] 确认 gecko id `transtodon@eallion.com` 的域名归属（上架后不可更改）。
- [ ] 在真实 Chrome（非 Playwright Chromium）中人工确认一次原生权限弹窗与 Chrome Translator API 行为（本机品牌版 Chrome 无法加载未打包扩展，Translator API `create()` 挂起）。
- [ ] 在真实 Firefox 中人工确认一次原生权限弹窗（自动化测试使用预授权 host_permissions 的测试构建）。
- [ ] 可选：在登录态真实实例上确认与 Mastodon 官方翻译按钮共存；在真实 Akkoma/Pleroma/Misskey/Pixelfed/Lemmy 时间线确认帖子适配器（个人简介/About 页与 PeerTube/WriteFreely/Friendica/NodeBB 按钮注入已在真实页面验证）。

## 提交前清单

- [x] 真实截图替换示意图（`screenshots/real-*.png`）
- [x] 隐私政策内容更新为 Transtodon 与当前数据流（本地处理 + 可选服务器/AI 去向）
- [x] Firefox bergamot WASM 打包并真机验证
- [x] Mastodon v4/v5/glitch-soc 真实实例验证（hachyderm.io、mastodon.social、e5n.cc）
- [x] LICENSE 添加并在 AMO 声明
- [x] 版本号 `1.0.1` 与 CHANGELOG
- [x] 关于页 GitHub / Mastodon 图标改用 Simple Icons 并更新第三方声明
- [x] Chrome / Firefox 上架资料按 1.0.1 更新并核对
- [x] 个人简介/About 页翻译、内容范围开关、按钮显示两态与低对比度按钮样式已实现并更新文案
- [x] 图标紫色背景按 Mastodon 官方应用图标 1:1 复刻并重新生成 16/32/48/128 PNG
- [x] Chrome 提交包：产品详情、隐私权信息、1 张 1280×800 截图、440×280 小型宣传图块、1400×560 最大型宣传图块
- [ ] 仓库 public 与隐私政策 URL（`https://github.com/eallion/transtodon/blob/main/PRIVACY.md`）
- [ ] Chrome 开发者账号与提交
- [ ] Firefox AMO 账号与提交
- [ ] 确认 gecko id 域名归属
- [ ] 人工确认原生权限弹窗 / Chrome Translator API（可选但建议）
