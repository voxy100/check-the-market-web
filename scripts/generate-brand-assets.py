#!/usr/bin/env python3
"""Build public CTM logo, favicons, apple-touch, icon-192 and og.png from the radar source."""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
# Prefer a local source if present; otherwise the attachment path used for this brand pass.
SOURCE_CANDIDATES = [
    ROOT / "docs/brand/new-radar-logo-source.png",
    Path("/home/box/agent-data/agents/d66ebed5-7ee0-4e70-9e07-73b34a6b110b/attachments/e4d35c477483e99307b8e0bbf2cb12418d6f902e25292d116273b0d556ff0a21.png"),
]
PUBLIC = ROOT / "public"
# Brand blue sampled from the disc (most common opaque blue).
DISC_BLUE = (25, 63, 236, 255)
CX = CY = 999.5
RING_OUTER = 969.5


def load_source() -> Image.Image:
    for p in SOURCE_CANDIDATES:
        if p.exists():
            print("source:", p)
            return Image.open(p).convert("RGBA")
    raise SystemExit("radar logo source PNG not found")


def clean_and_pad(src: Image.Image, canvas: int = 1024, inset: float = 0.06) -> Image.Image:
    arr = np.array(src)
    h, w = arr.shape[:2]
    yy, xx = np.ogrid[:h, :w]
    d = np.sqrt((xx - CX) ** 2 + (yy - CY) ** 2)
    # Drop export dirt outside the white ring; keep the ring's own antialias (~1.5px).
    arr[..., 3] = np.where(d > RING_OUTER + 1.5, 0, arr[..., 3])
    arr[..., 3] = np.where((arr[..., 3] < 8) & (d > RING_OUTER - 1), 0, arr[..., 3])
    cleaned = Image.fromarray(arr, "RGBA")
    # Tight bbox of the visible mark, then even transparent padding.
    alpha = cleaned.getchannel("A")
    bbox = alpha.point(lambda a: 255 if a >= 8 else 0).getbbox()
    if not bbox:
        raise SystemExit("logo is empty after cleaning")
    cropped = cleaned.crop(bbox)
    # Make it square, centered.
    cw, ch = cropped.size
    side = max(cw, ch)
    square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    square.paste(cropped, ((side - cw) // 2, (side - ch) // 2), cropped)
    pad = int(round(side * inset / (1 - 2 * inset)))
    padded = Image.new("RGBA", (side + pad * 2, side + pad * 2), (0, 0, 0, 0))
    padded.paste(square, (pad, pad), square)
    return padded.resize((canvas, canvas), Image.Resampling.LANCZOS)


def circle_mask(size: int) -> Image.Image:
    m = Image.new("L", (size, size), 0)
    ImageDraw.Draw(m).ellipse((0, 0, size - 1, size - 1), fill=255)
    return m


def simplified_icon(src_clean_1024: Image.Image, size: int, ring: bool = True) -> Image.Image:
    """Crop of the blue disc + CTM (no fine radar ticks), with a clean white ring.

    The source is first cropped to just inside the tick band so the letters stay
    sharp at 16–32px, then a 1px-scale white ring is drawn for contrast on dark tiles.
    """
    # 1024 canvas has ~6% pad; the disc (inside the white ring) sits inside that.
    # Crop a centered square that cuts through the blue disc, excluding the outer ticks.
    # Visual: letters span most of the inner disc. Use 62% of the canvas.
    s = src_clean_1024.size[0]
    # The white ring occupies the outer part of the unpadded mark. A 0.22 inset from
    # the padded canvas edge lands inside the tick band and on the inner disc.
    inset = int(s * 0.20)
    crop = src_clean_1024.crop((inset, inset, s - inset, s - inset))
    # Render at 8x then down for smooth edges.
    hi = 32 * 8 if size <= 32 else size * 4
    disc = crop.resize((hi, hi), Image.Resampling.LANCZOS)
    # Force a circular mask so leftover ticks at the crop edge disappear.
    disc.putalpha(ImageChops.multiply(disc.split()[3], circle_mask(hi)))
    if ring:
        draw = ImageDraw.Draw(disc)
        t = max(2, round(hi * 0.06))
        # inset the stroke so it sits fully inside
        m = t // 2 + 1
        draw.ellipse((m, m, hi - 1 - m, hi - 1 - m), outline=(255, 255, 255, 255), width=t)
    out = disc.resize((size, size), Image.Resampling.LANCZOS)
    return out


# late import for multiply
from PIL import ImageChops  # noqa: E402


def on_blue_square(mark: Image.Image, size: int, pad_ratio: float = 0.10) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), DISC_BLUE)
    inner = int(size * (1 - 2 * pad_ratio))
    logo = mark.resize((inner, inner), Image.Resampling.LANCZOS)
    xy = ((size - inner) // 2, (size - inner) // 2)
    canvas.alpha_composite(logo, xy)
    return canvas.convert("RGB")


def inter(size: int, weight: int = 800) -> ImageFont.FreeTypeFont:
    path = "/usr/share/fonts/truetype/sand-box/google/Inter/Inter-VariableFont_opsz,wght.ttf"
    font = ImageFont.truetype(path, size)
    # axes: opsz, wght (opsz optical size ~12–144)
    try:
        font.set_variation_by_axes([min(144, max(14, size)), weight])
    except Exception as e:
        print("variation failed:", e)
    return font


def make_og(mark: Image.Image, dest: Path) -> None:
    W, H = 1200, 630
    # Same corner colors as the previous og.png.
    tl, br = (32, 74, 247), (9, 32, 165)
    arr = np.zeros((H, W, 3), dtype=np.uint8)
    for y in range(H):
        for x in range(W):
            t = 0.45 * (x / (W - 1)) + 0.55 * (y / (H - 1))
            arr[y, x] = [int(tl[i] * (1 - t) + br[i] * t) for i in range(3)]
    og = Image.fromarray(arr, "RGB").convert("RGBA")
    # Soft drop shadow + circular mark on the left.
    logo_size = 360
    logo = mark.resize((logo_size, logo_size), Image.Resampling.LANCZOS)
    shadow = Image.new("RGBA", (logo_size + 40, logo_size + 40), (0, 0, 0, 0))
    sh = Image.new("RGBA", (logo_size, logo_size), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse((2, 2, logo_size - 3, logo_size - 3), fill=(0, 0, 0, 140))
    sh = sh.filter(ImageFilter.GaussianBlur(16))
    shadow.alpha_composite(sh, (8, 14))
    lx, ly = 80, (H - logo_size) // 2
    og.alpha_composite(shadow, (lx - 16, ly - 8))
    og.alpha_composite(logo, (lx, ly))

    draw = ImageDraw.Draw(og)
    title = "Check The Market"
    sub1 = "Any coin's price, monthly returns"
    sub2 = "and history. In Rupiah too."
    foot = "USD + IDR  ·  CoinMarketCap API"
    tx = 500
    title_font = inter(64, 800)
    sub_font = inter(32, 550)
    foot_font = inter(22, 600)
    # Vertically center the text block against the logo.
    title_bb = draw.textbbox((0, 0), title, font=title_font)
    tw = title_bb[3] - title_bb[1]
    block_h = tw + 16 + 40 + 40 + 18 + 28
    ty = (H - block_h) // 2 - 8
    draw.text((tx, ty), title, font=title_font, fill=(255, 255, 255, 255))
    sy = ty + tw + 18
    draw.text((tx, sy), sub1, font=sub_font, fill=(255, 255, 255, 230))
    draw.text((tx, sy + 40), sub2, font=sub_font, fill=(255, 255, 255, 230))
    # short underline, like the previous og
    uy = sy + 40 + 48
    draw.rounded_rectangle((tx, uy, tx + 72, uy + 6), radius=3, fill=(255, 255, 255, 255))
    draw.text((tx, uy + 20), foot, font=foot_font, fill=(255, 255, 255, 210))
    og.convert("RGB").save(dest, "PNG", optimize=True)
    print("og", dest, og.size)


def save_ico(png32: Image.Image, png16: Image.Image, dest: Path) -> None:
    # Include 16 and 32. Pillow writes a multi-size ICO from the largest if we pass append_images.
    png32.save(dest, format="ICO", sizes=[(32, 32), (16, 16)], append_images=[png16])
    print("ico", dest)


def preview_sheet(mark: Image.Image, fav32: Image.Image, fav16: Image.Image, dest: Path) -> None:
    """Light and dark chips so we can inspect edges and small-size legibility."""
    rows = []
    for bg in [(255, 255, 255, 255), (11, 14, 20, 255)]:
        row = Image.new("RGBA", (1024 + 40 + 256 + 40 + 128, 1024), bg)
        big = mark if mark.size[0] == 1024 else mark.resize((1024, 1024), Image.Resampling.LANCZOS)
        row.alpha_composite(big, (0, 0))
        f32 = fav32.resize((256, 256), Image.Resampling.NEAREST)
        f16 = fav16.resize((128, 128), Image.Resampling.NEAREST)
        row.alpha_composite(Image.new("RGBA", (256, 256), bg), (1064, (1024 - 256) // 2))
        row.alpha_composite(f32, (1064, (1024 - 256) // 2))
        row.alpha_composite(f16, (1064 + 256 + 20, (1024 - 128) // 2))
        rows.append(row)
    sheet = Image.new("RGBA", (rows[0].size[0], 1024 * 2 + 20), (200, 200, 200, 255))
    sheet.paste(rows[0], (0, 0))
    sheet.paste(rows[1], (0, 1044))
    sheet.save(dest)
    print("preview sheet", dest)


def main() -> None:
    PUBLIC.mkdir(exist_ok=True)
    src = load_source()
    logo1024 = clean_and_pad(src, canvas=1024, inset=0.06)
    logo = clean_and_pad(src, canvas=512, inset=0.06)
    logo_path = PUBLIC / "logo.png"
    logo.save(logo_path, "PNG", optimize=True)
    print("logo", logo_path, logo.size, logo.mode, logo_path.stat().st_size)

    fav32 = simplified_icon(logo1024, 32, ring=True)
    fav16 = simplified_icon(logo1024, 16, ring=False)  # ring eats letter pixels at 16px
    fav32.save(PUBLIC / "favicon-32.png", "PNG", optimize=True)
    save_ico(fav32, fav16, PUBLIC / "favicon.ico")

    # App icons: full radar mark on the disc blue, so iOS/PWA never show black corners.
    apple = on_blue_square(logo1024, 180, pad_ratio=0.08)
    apple.save(PUBLIC / "apple-touch-icon.png", "PNG", optimize=True)
    icon192 = on_blue_square(logo1024, 192, pad_ratio=0.08)
    icon192.save(PUBLIC / "icon-192.png", "PNG", optimize=True)
    print("apple", apple.size, "icon-192", icon192.size)

    make_og(logo1024, PUBLIC / "og.png")

    out = Path("/tmp/brand-previews")
    out.mkdir(exist_ok=True)
    preview_sheet(logo1024, fav32, fav16, out / "sheet.png")
    # also write 8x zooms of favicons on white/dark
    for name, im in [("fav32", fav32), ("fav16", fav16)]:
        for bg, tag in [((255, 255, 255, 255), "w"), ((11, 14, 20, 255), "d")]:
            chip = Image.new("RGBA", im.size, bg)
            chip.alpha_composite(im)
            chip.resize((im.size[0] * 8, im.size[1] * 8), Image.Resampling.NEAREST).save(out / f"{name}-{tag}-zoom.png")
    for bg, tag in [((255, 255, 255, 255), "white"), ((11, 14, 20, 255), "dark")]:
        c = Image.new("RGBA", (1024, 1024), bg)
        c.alpha_composite(logo1024)
        c.save(out / f"logo-on-{tag}.png")
    apple.save(out / "apple-touch-icon.png")
    icon192.save(out / "icon-192.png")
    Image.open(PUBLIC / "og.png").save(out / "og.png")
    # 40px header simulation
    for bg, tag in [((255, 255, 255, 255), "w"), ((11, 14, 20, 255), "d")]:
        for px in (32, 36, 40):
            c = Image.new("RGBA", (px, px), bg)
            c.alpha_composite(logo1024.resize((px, px), Image.Resampling.LANCZOS))
            c.resize((px * 8, px * 8), Image.Resampling.NEAREST).save(out / f"header{px}-{tag}-zoom.png")
    logo1024.save(out / "logo-1024.png", "PNG", optimize=True)
    print("previews in", out)


if __name__ == "__main__":
    main()
