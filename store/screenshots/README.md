# 商店截图说明

## 真实截图（可直接上传）

规格：1280×800 PNG，2026-12-27 使用 Playwright Chromium 1260 加载
Transtodon 1.0.1 构建（测试副本仅补 `host_permissions` 以便自动化授权）
在真实实例 `https://mastodon.social/@Mastodon`（Mastodon 5.0.4 官方账号）与扩展选项页拍摄：

| 文件                         | 内容                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `real-1-bilingual.png`       | `mastodon.social/@Mastodon` 官方账号个人简介，双语对照模式：原文保留，译文在下方展开，按钮「隐藏译文」，源语言下拉与归属小字可见 |
| `real-2-replace.png`         | `mastodon.social/@Mastodon` 官方账号个人简介，替换原文模式：译文替换简介，按钮「显示原文」，归属小字可见                         |
| `real-3-options-engines.png` | Kumo 选项页「翻译引擎」：引擎优先级、本地引擎状态、已下载语言包、LibreTranslate/AI 配置区                                        |
| `real-4-options-sites.png`   | Kumo 选项页「站点管理」：常用站点 `mastodon.social`/`e5n.cc` 一键添加、批量输入、导出/导入站点列表                               |

`real-1` / `real-2` 为 `mastodon.social/@Mastodon` 官方账号的公开个人简介；
`real-3` / `real-4` 为扩展选项页。均不含私信、未公开帖子或 API Key。

Chrome Web Store 提交包使用其中 1 张作为商店截图：
`store/chrome/assets/screenshot-1-1280x800.png`（`real-1-bilingual.png` 的副本，1280×800）。
其余 3 张保留为可选补充截图（Chrome 最多 5 张、AMO 同规格可用）。

## 旧示意图（不可上传）

`mock/` 子目录保留旧名称时期的 1280×800 手绘示意图
（`scripts/generate-store-screenshots.py` 生成），仅作历史留档，
**不要上传到商店**。

## 可选补充截图

如需更多截图（Chrome 最多 5 张、AMO 同规格可用），可补拍：

1. 弹窗：当前站点启用开关、NodeInfo 实例信息、引擎快速切换。
2. 正文上方按钮位置或自动翻译后的时间线全景。
3. 日文帖子经英语中转的译文（注意避免出现真实账号隐私内容）。

拍摄时避免出现真实账号隐私内容（私信、未公开帖子、API Key）；
拍完更新本文件记录拍摄日期与实例。
