# Chrome Web Store 提交包（Transtodon 1.0.1）

本目录是可直接复制文案、直接上传图片的 Chrome Web Store 提交材料。
完整说明、审核备注与核对清单见 [`../chrome-listing.md`](../chrome-listing.md)。

## 文件清单

| 文件                                                                               | 用途                      | 规格 / 说明                                                                                                               |
| ---------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [`product-details.md`](product-details.md)                                         | 产品详情（Store listing） | 名称、简短说明、中英详细描述、类别、语言、URL、图标/截图/宣传图块路径                                                     |
| [`privacy-practices.md`](privacy-practices.md)                                     | 隐私权相关信息            | 隐私政策 URL、单一用途、数据使用声明、权限逐条说明、远程代码、审核备注                                                    |
| [`assets/icon-128.png`](assets/icon-128.png)                                       | 商店图标                  | 128×128 PNG；官方 Mastodon 应用图标同款紫色渐变背景 + 大象头 + `文A`                                                      |
| [`assets/screenshot-1-1280x800.png`](assets/screenshot-1-1280x800.png)             | 屏幕截图（1 张）          | 1280×800 PNG；真实双语对照截图（`https://mastodon.social/@Mastodon` 官方账号，源：`../screenshots/real-1-bilingual.png`） |
| [`assets/small-promo-tile-440x280.png`](assets/small-promo-tile-440x280.png)       | 小型宣传图块              | 440×280 PNG                                                                                                               |
| [`assets/marquee-promo-tile-1400x560.png`](assets/marquee-promo-tile-1400x560.png) | 最大型宣传图块（可选）    | 1400×560 PNG                                                                                                              |
| [`assets/SHA256SUMS`](assets/SHA256SUMS)                                           | 图片校验和                | `sha256sum -c SHA256SUMS` 可校验                                                                                          |

## 上传步骤

1. 上传发布包：`../release/transtodon-1.0.1-chrome.zip`（或重新构建后的 `.output/transtodon-1.0.1-chrome.zip`）。
2. **Store listing**：按 [`product-details.md`](product-details.md) 填写名称、简短说明、详细说明、类别、语言、首页 URL、支持 URL；上传 `assets/icon-128.png`、`assets/screenshot-1-1280x800.png`、`assets/small-promo-tile-440x280.png`，可选上传 `assets/marquee-promo-tile-1400x560.png`。
3. **Privacy practices**：按 [`privacy-practices.md`](privacy-practices.md) 填写单一用途、权限说明、远程代码（No）、数据使用声明与隐私政策 URL；粘贴审核备注。
4. 提交审核。提交前确认 GitHub 仓库已设为 public，隐私政策 URL 可匿名访问。

## 重新生成

```bash
python3 scripts/generate-icons.py
python3 scripts/generate-chrome-assets.py
```

- `scripts/generate-icons.py` 生成 `public/icons/icon-{16,32,48,128}.png`。
- `scripts/generate-chrome-assets.py` 生成 `store/chrome/assets/` 下的图标副本、截图副本与两张宣传图块。
- 图标背景使用 Mastodon 官方应用图标的紫色渐变（`#6364FF → #563ACC`）与官方大象头轮廓 1:1 复刻，中央 `m` 替换为 `文A`；来源与商标归属见 [`../../public/licenses/THIRD_PARTY_NOTICES.txt`](../../public/licenses/THIRD_PARTY_NOTICES.txt)。

## 注意

- 截图只使用真实页面截图；`../screenshots/mock/` 旧示意图不可上传。
- 宣传图块使用官方 Mastodon 紫色渐变与产品图标；如商店对商标素材有额外要求，请按 Mastodon Brand Toolkit（<https://joinmastodon.org/branding>）核对。
- 本目录中的文案与 `../chrome-listing.md` 保持一致；修改功能或权限时请同步更新两处。
