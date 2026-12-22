"""Pixel-level finishing for artist-alpha's two V5 masters.

The image API preserved V1's faces and costumes, but after the allowed retries
the tiny pupil emblems were still not drawn and 05's retry also degraded badge
typography. This script starts from the selected raw API buffers archived in
work/artist-alpha-v5-qa/ and paints ONLY the two missing pupil emblems at
native 4K coordinates:
  * 01 Shen Yan: one symmetric slender vermilion-rose diamond seal pupil with a
    hairline warm-brass rim and a tiny pure-white glint in each eye.
  * 05 Qin Xian: one thin luminous aqua Cherenkov ring with a small pure-white
    electron dot in each eye.
No geometry, costume, expression, badge or background pixel is repainted.
The overlays are supersampled 8x and alpha-composited, then the PNG is saved
as straight-alpha RGBA.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
QA = ROOT / "work" / "artist-alpha-v5-qa"
OUT = ROOT / "public" / "assets" / "characters" / "v2_candidates"


def supersampled_overlay(base, box, scale, draw_fn):
    """Draw with draw_fn(draw, scale, ox, oy), downsample and composite."""
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    hi = Image.new("RGBA", (w * scale, h * scale), (0, 0, 0, 0))
    draw_fn(ImageDraw.Draw(hi), scale, x0, y0)
    fine = hi.resize((w, h), Image.Resampling.LANCZOS)
    patch = base.crop(box)
    patch = Image.alpha_composite(patch, fine)
    base.paste(patch, (x0, y0))


def local_ellipse(draw, scale, ox, oy, cx, cy, r, **kwargs):
    draw.ellipse(
        ((cx - r - ox) * scale, (cy - r - oy) * scale,
         (cx + r - ox) * scale, (cy + r - oy) * scale),
        **kwargs,
    )


def draw_shenyan_diamond(im, cx, cy, half_h, half_w):
    """Flat rose-vermilion crystal, hairline brass rim, white glint."""
    box = (int(cx - half_w - 12), int(cy - half_h - 12),
           int(cx + half_w + 13), int(cy + half_h + 13))
    pts = [(cx, cy - half_h), (cx + half_w, cy), (cx, cy + half_h), (cx - half_w, cy)]

    def shape(draw, s, ox, oy):
        d = [((x - ox) * s, (y - oy) * s) for x, y in pts]
        # Flat deeper-rose body, then a hard-edged lighter upper-left facet.
        draw.polygon(d, fill=(217, 92, 113, 255))
        facet = [
            (cx, cy - half_h),
            (cx + half_w, cy),
            (cx, cy),
        ]
        draw.polygon([((x - ox) * s, (y - oy) * s) for x, y in facet], fill=(244, 121, 141, 255))
        facet2 = [
            (cx, cy - half_h),
            (cx, cy),
            (cx - half_w, cy),
        ]
        draw.polygon([((x - ox) * s, (y - oy) * s) for x, y in facet2], fill=(231, 102, 126, 255))
        # Hairline warm-brass setting around the rose seal.
        brass = (202, 154, 67, 255)
        width = max(1, round(1.30 * s))
        draw.line(d + [d[0]], fill=brass, width=width, joint="curve")
        # Tiny pure-white catchlight, optically upper-left on the crystal.
        r = 1.55
        hx, hy = cx - 1.9, cy - half_h * 0.34
        draw.ellipse(
            ((hx - r - ox) * s, (hy - r - oy) * s,
             (hx + r - ox) * s, (hy + r - oy) * s),
            fill=(255, 255, 255, 255),
        )

    supersampled_overlay(im, box, 8, shape)


def draw_qinxian_ring(im, cx, cy, radius):
    """Hairline luminous aqua ring with a tiny white electron dot on the ring."""
    box = (int(cx - radius - 12), int(cy - radius - 12),
           int(cx + radius + 13), int(cy + radius + 13))

    def glow(draw, s, ox, oy):
        local_ellipse(draw, s, ox, oy, cx, cy, radius,
                      outline=(48, 231, 255, 125), width=round(3.0 * s))

    # Soft restrained Cherenkov bloom around the crisp core only.
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    hi = Image.new("RGBA", (w * 8, h * 8), (0, 0, 0, 0))
    glow(ImageDraw.Draw(hi), 8, x0, y0)
    soft = hi.resize((w, h), Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(1.05))
    patch = Image.alpha_composite(im.crop(box), soft)
    im.paste(patch, (x0, y0))

    def core(draw, s, ox, oy):
        local_ellipse(draw, s, ox, oy, cx, cy, radius,
                      outline=(184, 252, 255, 250), width=round(1.85 * s))
        # One small pure-white electron dot sitting on the upper-right arc.
        import math
        ang = math.radians(-32)
        dx, dy = math.cos(ang), math.sin(ang)
        dot_r = 1.75
        # soft aqua edge on the electron dot
        local_ellipse(draw, s, ox, oy, cx + dx * radius, cy + dy * radius, dot_r + 1.05,
                      fill=(94, 242, 255, 130))
        local_ellipse(draw, s, ox, oy, cx + dx * radius, cy + dy * radius, dot_r,
                      fill=(255, 255, 255, 255))

    supersampled_overlay(im, box, 8, core)


def finish_01():
    raw = QA / "01_raw_selected_second_attempt.png"
    im = Image.open(raw).convert("RGBA")
    # Coordinates measured on the 2730x4096 native master. Both diamonds are
    # upright, centered in their dark pupils, and fit inside the iris.
    draw_shenyan_diamond(im, cx=1308.2, cy=439.8, half_h=12.2, half_w=5.6)
    draw_shenyan_diamond(im, cx=1458.3, cy=386.2, half_h=13.2, half_w=6.0)
    out = OUT / "01_shenyan" / "01_shenyan_base_v5.png"
    im.save(out, optimize=False)
    return out


def finish_05():
    raw = QA / "05_raw_selected_first_attempt.png"
    im = Image.open(raw).convert("RGBA")
    # Native iris centers; radii stay inside the bright cyan iris crescents.
    draw_qinxian_ring(im, cx=1228.0, cy=640.0, radius=18.0)
    draw_qinxian_ring(im, cx=1455.0, cy=580.0, radius=18.5)
    out = OUT / "05_qinxian" / "05_qinxian_base_v5.png"
    im.save(out, optimize=False)
    return out


if __name__ == "__main__":
    for p in (finish_01(), finish_05()):
        chk = Image.open(p)
        print(f"[emblem finish] {chk.mode} {chk.size} {p}")
