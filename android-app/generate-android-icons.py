#!/usr/bin/env python3
"""Generate Android launcher icons and splash logo from ../benzofury-logo.png."""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
LOGO_PATH = ROOT.parent / "public" / "benzofury-logo.png"
RES_DIR = ROOT / "android" / "app" / "src" / "main" / "res"
BG_HEX = "#05090f"
BG_RGBA = (5, 9, 15, 255)

MIPMAP_SIZES = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}

FOREGROUND_SIZES = {
    "mipmap-mdpi": 108,
    "mipmap-hdpi": 162,
    "mipmap-xhdpi": 216,
    "mipmap-xxhdpi": 324,
    "mipmap-xxxhdpi": 432,
}


def make_square_icon(logo: Image.Image, size: int, scale: float = 0.86, circular: bool = False) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), BG_RGBA if not circular else (0, 0, 0, 0))
    if circular:
        mask_draw = ImageDraw.Draw(canvas)
        mask_draw.ellipse((0, 0, size - 1, size - 1), fill=BG_RGBA)
    inner_size = max(1, int(round(size * scale)))
    inner = logo.resize((inner_size, inner_size), Image.Resampling.LANCZOS)
    offset = (size - inner_size) // 2
    canvas.paste(inner, (offset, offset), inner)
    return canvas


def main() -> None:
    if not LOGO_PATH.is_file():
        raise FileNotFoundError(f"Logo not found at {LOGO_PATH}")
    logo = Image.open(LOGO_PATH).convert("RGBA")

    for folder, size in MIPMAP_SIZES.items():
        d = RES_DIR / folder
        d.mkdir(parents=True, exist_ok=True)
        make_square_icon(logo, size, scale=0.86, circular=False).convert("RGB").save(d / "ic_launcher.png")
        make_square_icon(logo, size, scale=0.86, circular=True).save(d / "ic_launcher_round.png")

    for folder, size in FOREGROUND_SIZES.items():
        d = RES_DIR / folder
        d.mkdir(parents=True, exist_ok=True)
        fg = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        inner_size = int(round(size * 0.62))
        inner = logo.resize((inner_size, inner_size), Image.Resampling.LANCZOS)
        offset = (size - inner_size) // 2
        fg.paste(inner, (offset, offset), inner)
        fg.save(d / "ic_launcher_foreground.png")

    # Update background color for adaptive icons & splash
    values_dir = RES_DIR / "values"
    values_dir.mkdir(parents=True, exist_ok=True)
    bg_xml = values_dir / "ic_launcher_background.xml"
    bg_xml.write_text(
        f'<?xml version="1.0" encoding="utf-8"?>\n'
        f'<resources>\n'
        f'    <color name="ic_launcher_background">{BG_HEX}</color>\n'
        f'</resources>\n',
        encoding="utf-8",
    )

    # Splash image for Capacitor SplashScreen
    for folder in ("drawable", "drawable-port-mdpi", "drawable-port-hdpi", "drawable-port-xhdpi", "drawable-port-xxhdpi", "drawable-port-xxxhdpi"):
        d = RES_DIR / folder
        d.mkdir(parents=True, exist_ok=True)
        splash = Image.new("RGB", (720, 1280), BG_RGBA[:3])
        badge = logo.resize((300, 300), Image.Resampling.LANCZOS)
        splash.paste(badge, ((720 - 300) // 2, (1280 - 300) // 2), badge)
        splash.save(d / "splash.png")

    print("Generated all Android launcher icons & splash screens cleanly!")


if __name__ == "__main__":
    main()
