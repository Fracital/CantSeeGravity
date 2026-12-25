#!/usr/bin/env python3
"""Generate real PWA icons from the authentic Antigravity brand mark.

Source: web/ui/brand/icons/antigravity-512x512.png (captured real app icon).
Outputs into web/ui/pwa/icons/:
  - icon-192x192.png (192x192 RGBA)
  - icon-512x512.png (512x512 RGBA)
  - icon-maskable-192x192.png (192x192 RGBA, 80% safe-zone centered on #0c1f17)
  - icon-maskable-512x512.png (512x512 RGBA, 80% safe-zone centered on #0c1f17)
  - apple-touch-icon.png (180x180 opaque RGB on #0c1f17)
  - favicon-32x32.png (32x32 RGBA)
  - favicon-48x48.png (48x48 RGBA)
  - favicon.ico (multi-resolution 16, 32, 48 ICO)
  - install-glyph.svg (verbatim Material Symbols download glyph from main.js)
"""

from pathlib import Path
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[3]
SRC_ICON = REPO_ROOT / "web/ui/brand/icons/antigravity-512x512.png"
OUT_DIR = Path(__file__).resolve().parent / "icons"
THEME_BG = (12, 31, 23, 255)  # #0c1f17 Christmas dark forest theme background

INSTALL_GLYPH_SVG = (
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" '
    'viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">'
    '<path d="M480-328.46L309.23-499.23l42.15-43.38L450-444V-780h60v336'
    'l98.61-98.61l42.15,43.38L480-328.46ZM252.31-180Q222-180 201-201'
    't-21-51.31V-360.77h60v108.46q0,4.62 3.85,8.46t8.46,3.85H707.69'
    'q4.62,0 8.46-3.85t3.85-8.46V-360.77h60v108.46Q780-222 759-201'
    't-51.31,21H252.31Z"/>'
    '</svg>\n'
)


def save_resized(img: Image.Image, size: int, path: Path) -> None:
    resized = img.resize((size, size), Image.Resampling.LANCZOS)
    resized.save(path, format="PNG", optimize=True)


def save_maskable(img: Image.Image, size: int, path: Path) -> None:
    # Maskable icons require key visual inside the central 80% safe zone.
    canvas = Image.new("RGBA", (size, size), THEME_BG)
    inner = int(round(size * 0.76))
    fg = img.resize((inner, inner), Image.Resampling.LANCZOS)
    offset = (size - inner) // 2
    canvas.alpha_composite(fg, (offset, offset))
    canvas.save(path, format="PNG", optimize=True)


def save_apple_touch(img: Image.Image, size: int, path: Path) -> None:
    # Apple touch icons must be opaque RGB (no alpha channel).
    canvas = Image.new("RGBA", (size, size), THEME_BG)
    inner = int(round(size * 0.86))
    fg = img.resize((inner, inner), Image.Resampling.LANCZOS)
    offset = (size - inner) // 2
    canvas.alpha_composite(fg, (offset, offset))
    canvas.convert("RGB").save(path, format="PNG", optimize=True)


def main() -> None:
    if not SRC_ICON.is_file():
        raise FileNotFoundError(f"Missing real brand mark source: {SRC_ICON}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    src = Image.open(SRC_ICON).convert("RGBA")

    save_resized(src, 192, OUT_DIR / "icon-192x192.png")
    save_resized(src, 512, OUT_DIR / "icon-512x512.png")
    save_maskable(src, 192, OUT_DIR / "icon-maskable-192x192.png")
    save_maskable(src, 512, OUT_DIR / "icon-maskable-512x512.png")
    save_apple_touch(src, 180, OUT_DIR / "apple-touch-icon.png")
    save_resized(src, 32, OUT_DIR / "favicon-32x32.png")
    save_resized(src, 48, OUT_DIR / "favicon-48x48.png")

    src.save(
        OUT_DIR / "favicon.ico",
        format="ICO",
        sizes=[(16, 16), (32, 32), (48, 48)],
    )

    (OUT_DIR / "install-glyph.svg").write_text(INSTALL_GLYPH_SVG, encoding="utf-8")

    for p in sorted(OUT_DIR.iterdir()):
        print(f"{p.name}: {p.stat().st_size} bytes")


if __name__ == "__main__":
    main()
