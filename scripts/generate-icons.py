#!/usr/bin/env python3
"""Generate the extension icons.

Design: the official Mastodon app icon background, replicated 1:1 — the
full-bleed purple gradient (#6364FF -> #563ACC) and the current official
white elephant-head silhouette with its subtle drop shadow — with the
central `m` replaced by the classic `文A` translation mark, cut out to the
tile gradient, as requested by the project owner. The elephant-head path
and gradient come from Mastodon's official app icon (see
public/licenses/THIRD_PARTY_NOTICES.txt).

Rendered at 1024px with cairosvg + Pillow and downscaled with LANCZOS so
16/32/48/128 stay crisp.

Usage: python3 scripts/generate-icons.py
Requires: Pillow, cairosvg, Noto Sans CJK (system font). Output: public/icons/*.png
"""

from io import BytesIO
from pathlib import Path

import cairosvg
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"
S = 1024  # supersample canvas

# Official Mastodon app icon outer elephant-head silhouette (130x130 canvas,
# from app/javascript/images/app-icon.svg; the inner `m` subpath is omitted
# because `文A` replaces it).
MASTODON_HEAD = (
    "M95.7135 43.6043C94.6199 35.5459 87.5351 29.1953 79.1366 27.9647C77.7196 27.7568 "
    "72.351 27 59.9148 27H59.822C47.3824 27 44.7135 27.7568 43.2966 27.9647C35.1319 "
    "29.1612 27.6757 34.8675 25.8667 43.0214C24.9966 47.0369 24.9037 51.4888 25.0654 "
    "55.5726C25.2958 61.4289 25.3405 67.275 25.877 73.1075C26.2479 76.9817 26.895 80.8251 "
    "27.8133 84.6088C29.5329 91.5968 36.4938 97.4122 43.3138 99.7848C50.6155 102.259 "
    "58.468 102.67 65.9919 100.971C66.8196 100.78 67.6381 100.559 68.4475 100.306C70.2737 "
    "99.7302 72.4164 99.086 73.9915 97.9542C74.0131 97.9384 74.0308 97.9178 74.0433 "
    "97.8942C74.0558 97.8706 74.0628 97.8445 74.0637 97.8179V92.1661C74.0634 92.1412 "
    "74.0574 92.1167 74.0462 92.0944C74.035 92.0721 74.0189 92.0525 73.9992 92.0371C73.9794 "
    "92.0218 73.9564 92.011 73.9318 92.0056C73.9073 92.0002 73.8819 92.0003 73.8574 "
    "92.0059C69.0369 93.1472 64.0971 93.7193 59.141 93.7103C50.6118 93.7103 48.3178 "
    "89.6981 47.6609 88.0278C47.1329 86.5842 46.7976 85.0784 46.6636 83.5486C46.6622 "
    "83.5229 46.667 83.4973 46.6775 83.4738C46.688 83.4502 46.7039 83.4295 46.724 "
    "83.4132C46.7441 83.397 46.7678 83.3856 46.7931 83.3801C46.8185 83.3746 46.8448 "
    "83.3751 46.8699 83.3816C51.6101 84.5151 56.4693 85.0873 61.3455 85.086C62.5183 "
    "85.086 63.6876 85.086 64.8604 85.0553C69.7647 84.919 74.9339 84.6701 79.7591 "
    "83.7361C79.8794 83.7123 79.9998 83.6918 80.103 83.6611C87.7139 82.2124 94.9569 "
    "77.665 95.6929 66.1501C95.7204 65.6967 95.7892 61.4016 95.7892 60.9312C95.7926 "
    "59.3325 96.3085 49.5901 95.7135 43.6043Z"
)

GRADIENT_TOP = (0x63, 0x64, 0xFF)
GRADIENT_BOTTOM = (0x56, 0x3A, 0xCC)
# Official app-icon gradient: flat #6364FF for the top ~11.4%, then linear
# to #563ACC at the bottom (from app-icon.svg's linearGradient stops).
GRADIENT_FLAT = 0.1138
SHADOW_COLOR = (0x43, 0x2A, 0x9F)
SHADOW_OPACITY = 0.4
SHADOW_OFFSET_Y = 31
SHADOW_BLUR = 16


def gradient_color(t: float) -> tuple[int, int, int]:
    if t <= GRADIENT_FLAT:
        return GRADIENT_TOP
    u = (t - GRADIENT_FLAT) / (1 - GRADIENT_FLAT)
    return tuple(
        round(GRADIENT_TOP[i] * (1 - u) + GRADIENT_BOTTOM[i] * u) for i in range(3)
    )


def gradient(size: int) -> Image.Image:
    strip = Image.new("RGBA", (1, size))
    for y in range(size):
        color = gradient_color(y / (size - 1))
        strip.putpixel((0, y), (*color, 255))
    return strip.resize((size, size), Image.Resampling.NEAREST)


def render_master() -> Image.Image:
    bg = gradient(S)

    head_svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">
  <g transform="scale({S / 130})">
    <path fill="#FBFBFB" fill-opacity="0.97" d="{MASTODON_HEAD}"/>
  </g>
</svg>
"""
    head = Image.open(
        BytesIO(cairosvg.svg2png(bytestring=head_svg.encode("utf-8"), output_width=S, output_height=S))
    ).convert("RGBA")

    shadow_alpha = head.getchannel("A").filter(ImageFilter.GaussianBlur(SHADOW_BLUR))
    shadow_alpha = shadow_alpha.point(lambda v: int(v * SHADOW_OPACITY))
    shadow = Image.new("RGBA", (S, S), (*SHADOW_COLOR, 0))
    shadow.putalpha(shadow_alpha)

    canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    canvas.alpha_composite(bg)
    canvas.alpha_composite(shadow, (0, SHADOW_OFFSET_Y))
    canvas.alpha_composite(head)

    text_svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">
  <text x="512" y="520" text-anchor="middle" font-family="Noto Sans CJK SC, Noto Sans CJK, DejaVu Sans, sans-serif" font-weight="900" font-size="210" fill="#FFFFFF">文A</text>
</svg>
"""
    text = Image.open(
        BytesIO(cairosvg.svg2png(bytestring=text_svg.encode("utf-8"), output_width=S, output_height=S))
    ).convert("RGBA")
    canvas.paste(bg, (0, 0), text.getchannel("A"))
    return canvas


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    master = render_master()
    for size in (16, 32, 48, 128):
        icon = master.resize((size, size), Image.Resampling.LANCZOS)
        path = OUT / f"icon-{size}.png"
        icon.save(path, optimize=True)
        print(f"wrote {path} ({size}x{size})")


if __name__ == "__main__":
    main()
