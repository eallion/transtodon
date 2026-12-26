#!/usr/bin/env python3
"""Generate store screenshot MOCKUPS (1280x800) for stage 8.

These are hand-drawn illustrations of the UI states exercised by
tests/fixtures/*.html (replace mode, compare mode, options page).
They are NOT real browser screenshots: every image carries a
"待真机截图替换 / replace with real screenshots" strip, and
store/screenshots/README.md lists the real shots to take before
submitting. Do not upload these mockups to a store as-is.

Usage: python3 scripts/generate-store-screenshots.py
Output: store/screenshots/mock-*.png
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "store" / "screenshots" / "mock"
W, H = 1280, 800
CJK = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
CJK_B = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
BG = (25, 27, 34)
CARD = (38, 41, 52)
LINE = (62, 66, 84)
TEXT = (232, 234, 240)
MUTED = (154, 160, 178)
ACCENT = (99, 100, 255)
GREEN = (121, 189, 154)


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(CJK_B if bold else CJK, size)


def base(title: str) -> tuple[Image.Image, ImageDraw.ImageDraw]:
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    # top bar
    d.rectangle([0, 0, W, 64], fill=(31, 34, 45))
    icon = Image.open(ROOT / "public" / "icons" / "icon-48.png").convert("RGBA")
    img.paste(icon, (24, 8), icon)
    d.text((88, 16), title, font=font(26, True), fill=TEXT)
    # placeholder strip
    d.rectangle([0, H - 44, W, H], fill=(120, 72, 20))
    d.text(
        (24, H - 36),
        "示意图（按 tests/fixtures 界面状态绘制）— 提交商店前必须用真机截图替换 · Mockup, replace with real screenshots",
        font=font(19, True),
        fill=(255, 240, 220),
    )
    return img, d


def post_card(d: ImageDraw.ImageDraw, x: int, y: int, w: int) -> int:
    d.rounded_rectangle([x, y, x + w, y + 300], radius=14, fill=CARD, outline=LINE, width=2)
    d.ellipse([x + 24, y + 24, x + 76, y + 76], fill=ACCENT)
    d.text((x + 40, y + 36), "A", font=font(28, True), fill=(255, 255, 255))
    d.text((x + 92, y + 26), "Alice", font=font(24, True), fill=TEXT)
    d.text((x + 92, y + 56), "@alice@mastodon.example · 2h", font=font(19), fill=MUTED)
    return y + 96


def action_row(d: ImageDraw.ImageDraw, x: int, y: int) -> None:
    for i, label in enumerate(["回复", "转嘟", "喜欢", "收藏"]):
        d.text((x + i * 150, y), label, font=font(20), fill=MUTED)


def shot_replace() -> None:
    img, d = base("Transtodon — 替换原文模式")
    y = post_card(d, 240, 120, 800)
    # translate button above body (default position), now toggled
    d.rounded_rectangle([264, y, 430, y + 40], radius=20, outline=ACCENT, width=2)
    d.text((284, y + 7), "文A 显示原文", font=font(20, True), fill=(168, 169, 255))
    d.text((700, y + 9), "由本地模型翻译自 英语", font=font(18), fill=MUTED)
    d.text((264, y + 62), "今天的联邦宇宙依然热闹：新实例上线、", font=font(26), fill=TEXT)
    d.text((264, y + 102), "老朋友们在时间线里互相打招呼。", font=font(26), fill=TEXT)
    action_row(d, 264, y + 168)
    d.text((240, 500), "译文原地替换正文 · 本地模型翻译，内容不出设备 · 再点「显示原文」切回", font=font(24), fill=GREEN)
    d.text((240, 548), "提及 @alice、话题 #fediverse、URL 与自定义 emoji 原样保留", font=font(22), fill=MUTED)
    img.save(OUT / "mock-1-replace-mode.png")


def shot_compare() -> None:
    img, d = base("Transtodon — 上下对照模式（默认）")
    y = post_card(d, 240, 110, 800)
    d.text((264, y), "The fediverse is lively today: new instances", font=font(25), fill=TEXT)
    d.text((264, y + 40), "are coming online. #fediverse", font=font(25), fill=TEXT)
    # compare block with left rule + source-language selector
    by = y + 104
    d.rectangle([264, by, 270, by + 118], fill=ACCENT)
    d.rounded_rectangle([288, by, 470, by + 38], radius=8, outline=LINE, width=2)
    d.text((302, by + 6), "英语 ▾  →  简体中文", font=font(19), fill=MUTED)
    d.text((288, by + 52), "今天的联邦宇宙依然热闹：新实例正在上线。", font=font(25), fill=TEXT)
    d.text((288, by + 90), "#fediverse", font=font(22), fill=(168, 169, 255))
    d.text((240, 520), "原文保留、译文在下方展开 · 源语言判错可下拉改判并立即重译", font=font(24), fill=GREEN)
    d.text((240, 568), "装饰可选：左侧竖线 / 浅色背景 / 无装饰", font=font(22), fill=MUTED)
    img.save(OUT / "mock-2-compare-mode.png")


def shot_options() -> None:
    img, d = base("Transtodon — 选项：引擎与权限")
    sections = ["通用", "翻译引擎", "自动翻译", "内容范围", "站点管理", "关于"]
    for i, name in enumerate(sections):
        y = 120 + i * 62
        if i == 1:
            d.rounded_rectangle([90, y - 8, 330, y + 42], radius=10, fill=ACCENT)
            d.text((116, y), name, font=font(24, True), fill=(255, 255, 255))
        else:
            d.text((116, y), name, font=font(24), fill=MUTED)
    rows = [
        ("1  本地模型（默认）", "Chrome Translator API / bergamot WASM + Mozilla 语言包，内容不出设备"),
        ("2  LibreTranslate", "自建或托管 LibreTranslate，地址与 Key 自填"),
        ("3  AI API", "OpenAI 兼容接口，用户自配 Base URL / Key / 模型"),
        ("降级链", "本地不支持或失败时自动尝试下一引擎，归属小字显示实际引擎"),
        ("权限", "仅 storage / scripting / activeTab（Chrome 另需 offscreen）；站点逐域名授权，无 <all_urls>"),
    ]
    for i, (head, sub) in enumerate(rows):
        y = 116 + i * 104
        d.rounded_rectangle([390, y, 1190, y + 88], radius=12, fill=CARD, outline=LINE, width=2)
        d.text((420, y + 12), head, font=font(24, True), fill=TEXT)
        d.text((420, y + 50), sub, font=font(20), fill=MUTED)
    img.save(OUT / "mock-3-options-engines.png")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    shot_replace()
    shot_compare()
    shot_options()
    for p in sorted(OUT.glob("mock-*.png")):
        print(f"wrote {p} ({W}x{H})")


if __name__ == "__main__":
    main()
