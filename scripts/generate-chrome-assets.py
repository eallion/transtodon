#!/usr/bin/env python3
"""Generate Chrome Web Store submission assets.

Outputs under store/chrome/assets/:
- icon-128.png (copy of public/icons/icon-128.png)
- screenshot-1-1280x800.png (copy of the real bilingual screenshot)
- small-promo-tile-440x280.png
- marquee-promo-tile-1400x560.png

Usage: python3 scripts/generate-chrome-assets.py
Requires: Pillow, cairosvg, Noto Sans CJK (system font).
"""

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import shutil

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
CHROME_DIR = ROOT / "store" / "chrome"
ASSETS = CHROME_DIR / "assets"
SCREENSHOT_SRC = ROOT / "store" / "screenshots" / "real-1-bilingual.png"
ICON_SRC = ROOT / "public" / "icons" / "icon-128.png"

CJK_BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
CJK_REGULAR = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"

GRADIENT_TOP = (0x63, 0x64, 0xFF)
GRADIENT_BOTTOM = (0x56, 0x3A, 0xCC)
GRADIENT_FLAT = 0.1138
WHITE = (255, 255, 255)
INK = (23, 6, 59)


def load_icon_module():
    spec = spec_from_file_location("generate_icons", ROOT / "scripts" / "generate-icons.py")
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(CJK_BOLD if bold else CJK_REGULAR, size)


def gradient_bg(width: int, height: int) -> Image.Image:
    strip = Image.new("RGBA", (1, height))
    for y in range(height):
        t = y / (height - 1)
        if t <= GRADIENT_FLAT:
            color = GRADIENT_TOP
        else:
            u = (t - GRADIENT_FLAT) / (1 - GRADIENT_FLAT)
            color = tuple(
                round(GRADIENT_TOP[i] * (1 - u) + GRADIENT_BOTTOM[i] * u) for i in range(3)
            )
        strip.putpixel((0, y), (*color, 255))
    return strip.resize((width, height), Image.Resampling.NEAREST)


def add_glow(canvas: Image.Image, center: tuple[int, int], radius: int, alpha: int) -> None:
    w, h = canvas.size
    mask = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(mask)
    cx, cy = center
    draw.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=alpha)
    mask = mask.filter(ImageFilter.GaussianBlur(radius // 3))
    glow = Image.new("RGBA", (w, h), (255, 255, 255, 0))
    glow.putalpha(mask)
    canvas.alpha_composite(glow)


def rounded_mask(size: tuple[int, int], radius: int) -> Image.Image:
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return mask


def paste_shadowed(
    canvas: Image.Image,
    image: Image.Image,
    xy: tuple[int, int],
    radius: int,
    *,
    offset: tuple[int, int] = (0, 10),
    blur: int = 18,
    opacity: float = 0.35,
) -> None:
    mask = rounded_mask(image.size, radius)
    if opacity > 0:
        pad = blur * 3 + max(abs(offset[0]), abs(offset[1]))
        shadow = Image.new("RGBA", image.size, (*INK, 0))
        shadow.putalpha(mask.point(lambda v: int(v * opacity)))
        shadow_layer = Image.new("RGBA", (image.width + pad * 2, image.height + pad * 2), (0, 0, 0, 0))
        shadow_layer.paste(shadow, (pad, pad), shadow)
        shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(blur))
        layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        layer.paste(shadow_layer, (xy[0] - pad + offset[0], xy[1] - pad + offset[1]))
        canvas.alpha_composite(layer)
    canvas.paste(image, xy, mask)


def white_card(size: tuple[int, int], radius: int) -> Image.Image:
    card = Image.new("RGBA", size, (0, 0, 0, 0))
    ImageDraw.Draw(card).rounded_rectangle(
        [0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=(255, 255, 255, 255)
    )
    return card


def paste_icon(canvas: Image.Image, master: Image.Image, xy: tuple[int, int], size: int, radius: int) -> None:
    icon = master.resize((size, size), Image.Resampling.LANCZOS)
    paste_shadowed(canvas, icon, xy, radius, offset=(0, 6), blur=10, opacity=0.28)


def pill(draw: ImageDraw.ImageDraw, x: int, y: int, text: str, size: int = 16) -> int:
    f = font(size, bold=True)
    width = int(f.getlength(text)) + 28
    draw.rounded_rectangle(
        [x, y, x + width, y + 34], radius=17, fill=(255, 255, 255, 38), outline=(255, 255, 255, 90), width=1
    )
    draw.text((x + 14, y + 17), text, font=f, fill=WHITE, anchor="lm")
    return width


def small_promo_tile(master: Image.Image) -> Image.Image:
    w, h = 440, 280
    canvas = gradient_bg(w, h)
    add_glow(canvas, (-40, -60), 260, 46)
    add_glow(canvas, (w + 40, h + 60), 240, 34)

    card = white_card((144, 144), 32)
    paste_shadowed(canvas, card, (28, 68), 32, offset=(0, 10), blur=16, opacity=0.30)
    paste_icon(canvas, master, (44, 84), 112, 22)

    draw = ImageDraw.Draw(canvas, "RGBA")
    draw.text((196, 62), "Transtodon", font=font(38, bold=True), fill=WHITE, anchor="lt")
    draw.text((196, 128), "Local-first translation", font=font(16), fill=(255, 255, 255, 238), anchor="lt")
    draw.text((196, 152), "for Mastodon & the Fediverse", font=font(16), fill=(255, 255, 255, 238), anchor="lt")
    pill(draw, 196, 204, "On-device • Private", 14)
    return canvas


def marquee_promo_tile(master: Image.Image) -> Image.Image:
    w, h = 1400, 560
    canvas = gradient_bg(w, h)
    add_glow(canvas, (-80, -120), 520, 48)
    add_glow(canvas, (w + 80, h + 100), 480, 36)

    card = white_card((112, 112), 28)
    paste_shadowed(canvas, card, (80, 72), 28, offset=(0, 10), blur=16, opacity=0.30)
    paste_icon(canvas, master, (92, 84), 88, 20)

    draw = ImageDraw.Draw(canvas, "RGBA")
    draw.text((80, 210), "Transtodon", font=font(80, bold=True), fill=WHITE, anchor="lt")
    draw.text((80, 326), "Local-first translation for", font=font(28), fill=(255, 255, 255, 238), anchor="lt")
    draw.text((80, 364), "Mastodon & the Fediverse", font=font(28), fill=(255, 255, 255, 238), anchor="lt")

    x = 80
    x += pill(draw, x, 430, "On-device by default", 16) + 12
    pill(draw, x, 430, "Bilingual or replace", 16)
    x = 80
    x += pill(draw, x, 474, "10 UI languages", 16) + 12
    pill(draw, x, 474, "Chrome & Firefox", 16)

    screenshot = Image.open(SCREENSHOT_SRC).convert("RGBA").resize((720, 450), Image.Resampling.LANCZOS)
    frame = white_card((736, 466), 28)
    paste_shadowed(canvas, frame, (612, 47), 28, offset=(0, 18), blur=28, opacity=0.38)
    paste_shadowed(canvas, screenshot, (620, 55), 20, offset=(0, 0), blur=0, opacity=0.0)
    return canvas


def main() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    master = load_icon_module().render_master()

    shutil.copy2(ICON_SRC, ASSETS / "icon-128.png")
    screenshot = Image.open(SCREENSHOT_SRC).convert("RGB")
    if screenshot.size != (1280, 800):
        raise SystemExit(f"unexpected screenshot size: {screenshot.size}")
    screenshot.save(ASSETS / "screenshot-1-1280x800.png", optimize=True)

    small = small_promo_tile(master)
    small.save(ASSETS / "small-promo-tile-440x280.png", optimize=True)
    marquee = marquee_promo_tile(master)
    marquee.save(ASSETS / "marquee-promo-tile-1400x560.png", optimize=True)

    for path in sorted(ASSETS.glob("*.png")):
        with Image.open(path) as image:
            print(f"wrote {path} ({image.width}x{image.height})")


if __name__ == "__main__":
    main()
