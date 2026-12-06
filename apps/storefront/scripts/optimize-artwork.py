"""Regenerate compact WebP variants from the approved originals (requires Pillow).

The source assets remain untouched; preserve aspect ratio and transparency.
Run from any directory: python apps/storefront/scripts/optimize-artwork.py
"""
from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / "src/assets"
HERO = ("premium-snack", "premium-noodles-modern-corrected", "premium-drinks-v2",
        "premium-noodle-ribbon", "premium-ice-arc")

def compact(source: Path, destination: Path, edge: int, quality: int):
    destination.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(source) as original:
        image = original.convert("RGBA")
        image.thumbnail((edge, edge), Image.Resampling.LANCZOS)
        image.save(destination, "WEBP", quality=quality, method=6, alpha_quality=100)

if __name__ == "__main__":
    products = ASSETS / "products"
    for source in sorted(products.rglob("*.webp")):
        if "compact" in source.parts:
            continue
        name = ("combo-" if source.parent.name == "deals" else "") + source.stem
        compact(source, products / "compact" / f"{name}-card.webp", 640, 84)
    for name in HERO:
        compact(ASSETS / "banner" / f"{name}.webp",
                ASSETS / "banner" / "compact" / f"{name}-mobile.webp", 768, 86)
