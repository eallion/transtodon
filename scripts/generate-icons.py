#!/usr/bin/env python3
"""Generate the extension icons (stage 8).

Design: rounded-square tile with an indigo->violet gradient (Mastodon /
Fediverse purple) and the official Mastodon elephant head silhouette. The
central `m` of the Mastodon mark is replaced by the classic `文A`
translation element, cut out to the tile gradient, as requested by the
project owner. The elephant head path comes from Mastodon's official
press kit (see public/licenses/THIRD_PARTY_NOTICES.txt).

Rendered at 1024px with cairosvg and downscaled with LANCZOS so
16/32/48/128 stay crisp.

Usage: python3 scripts/generate-icons.py
Requires: Pillow, cairosvg, Noto Sans CJK (system font). Output: public/icons/*.png
"""

from io import BytesIO
from pathlib import Path

import cairosvg
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "icons"
S = 1024  # supersample canvas

# Official Mastodon elephant head silhouette (viewBox 0 0 216.4144 232.00976).
MASTODON_HEAD = (
    "M211.80734 139.0875c-3.18125 16.36625-28.4925 34.2775-57.5625 37.74875-15.15875 "
    "1.80875-30.08375 3.47125-45.99875 2.74125-26.0275-1.1925-46.565-6.2125-46.565-6.2125 "
    "0 2.53375.15625 4.94625.46875 7.2025 3.38375 25.68625 25.47 27.225 46.39125 27.9425 "
    "21.11625.7225 39.91875-5.20625 39.91875-5.20625l.8675 19.09s-14.77 7.93125-41.08125 "
    "9.39c-14.50875.7975-32.52375-.365-53.50625-5.91875C9.23234 213.82 1.40609 165.31125 "
    ".20859 116.09125c-.365-14.61375-.14-28.39375-.14-39.91875 0-50.33 32.97625-65.0825 "
    "32.97625-65.0825C49.67234 3.45375 78.20359.2425 107.86484 0h.72875c29.66125.2425 "
    "58.21125 3.45375 74.8375 11.09 0 0 32.975 14.7525 32.975 65.0825 0 0 .41375 37.13375 "
    "-4.59875 62.915"
)

SVG = f"""<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}" viewBox="0 0 {S} {S}">
  <defs>
    <linearGradient id="bg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="{S}">
      <stop offset="0" stop-color="#6364FF"/>
      <stop offset="1" stop-color="#8C52FF"/>
    </linearGradient>
  </defs>
  <rect x="41" y="41" width="942" height="942" rx="225" fill="url(#bg)"/>
  <g transform="translate(187.4 164) scale(3.0)">
    <path fill="#FFFFFF" d="{MASTODON_HEAD}"/>
  </g>
  <text x="512" y="520" text-anchor="middle" font-family="Noto Sans CJK SC, Noto Sans CJK, DejaVu Sans, sans-serif" font-weight="900" font-size="210" fill="url(#bg)">文A</text>
</svg>
"""


def render() -> Image.Image:
    png = cairosvg.svg2png(bytestring=SVG.encode("utf-8"), output_width=S, output_height=S)
    return Image.open(BytesIO(png)).convert("RGBA")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    master = render()
    for size in (16, 32, 48, 128):
        icon = master.resize((size, size), Image.LANCZOS)
        path = OUT / f"icon-{size}.png"
        icon.save(path, optimize=True)
        print(f"wrote {path} ({size}x{size})")


if __name__ == "__main__":
    main()
