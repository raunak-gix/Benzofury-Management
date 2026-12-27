#!/usr/bin/env python3
"""
Generate Benzofury FC iOS AppIcon (1024x1024 RGB, no alpha — required by iOS)
and dark splash screen images inside ios/App/App/Assets.xcassets/.
"""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent
LOGO_PATH = ROOT.parent / "public" / "benzofury-logo.png"
ASSETS_DIR = ROOT / "ios" / "App" / "App" / "Assets.xcassets"
BG = (5, 9, 15)  # #05090f


def make_square_icon(logo: Image.Image, size: int) -> Image.Image:
    canvas = Image.new("RGB", (size, size), BG)
    inner = int(size * 0.78)
    resized = logo.resize((inner, inner), Image.LANCZOS)
    offset = (size - inner) // 2
    canvas.paste(resized, (offset, offset), resized if resized.mode == "RGBA" else None)
    return canvas


def main() -> None:
    if not LOGO_PATH.is_file():
        raise SystemExit(f"Missing logo: {LOGO_PATH}")
    logo = Image.open(LOGO_PATH).convert("RGBA")

    appicon_dir = ASSETS_DIR / "AppIcon.appiconset"
    if appicon_dir.is_dir():
        icon = make_square_icon(logo, 1024)
        out = appicon_dir / "AppIcon-512@2x.png"
        icon.save(out, "PNG", optimize=True)
        print(f"Saved iOS icon: {out}")

    splash_dir = ASSETS_DIR / "Splash.imageset"
    if splash_dir.is_dir():
        for fname in splash_dir.glob("*.png"):
            splash = make_square_icon(logo, 1200)
            splash.save(fname, "PNG", optimize=True)
            print(f"Saved iOS splash: {fname}")


if __name__ == "__main__":
    main()
