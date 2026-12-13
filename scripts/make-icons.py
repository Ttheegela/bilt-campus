# Draws the Bilt Campus emblem (a mortarboard, our own mark) into the app icon, Android icons, favicon and splash.
import sys
from PIL import Image, ImageDraw

DIAMOND = [(50, 29), (80, 43), (50, 57), (20, 43)]
BAND = [(34.5, 50), (65.5, 50), (65.5, 61), (50, 67), (34.5, 61)]
TASSEL = [(50, 43), (74, 48), (74, 62)]
KNOT = (74, 64.5, 2.6)

def emblem(size, fg, bg=None, scale=1.0, rounded=0.0):
    S = 4  # supersample
    W = size * S
    img = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if bg:
        if rounded:
            d.rounded_rectangle([0, 0, W - 1, W - 1], radius=int(W * rounded), fill=bg)
        else:
            d.rectangle([0, 0, W, W], fill=bg)
    off = (1 - scale) * 50
    P = lambda pts: [((x * scale + off) * W / 100, (y * scale + off) * W / 100) for x, y in pts]
    gap = bg or (0, 0, 0, 0)
    d.polygon(P(BAND), fill=fg)
    d.polygon(P(DIAMOND), fill=fg, outline=gap, width=int(2.2 * scale * W / 100))
    d.line(P(TASSEL), fill=fg, width=int(2.0 * scale * W / 100), joint="curve")
    cx, cy, r = KNOT
    (px, py), = P([(cx, cy)])
    rr = r * scale * W / 100
    d.ellipse([px - rr, py - rr, px + rr, py + rr], fill=fg)
    return img.resize((size, size), Image.LANCZOS)

out = sys.argv[1]
BLACK, WHITE = (12, 12, 12, 255), (255, 255, 255, 255)
emblem(1024, WHITE, BLACK, scale=1.15).save(f"{out}/icon.png")
emblem(512, WHITE, None, scale=0.95).save(f"{out}/android-icon-foreground.png")
Image.new("RGBA", (512, 512), BLACK).save(f"{out}/android-icon-background.png")
emblem(512, WHITE, None, scale=0.95).save(f"{out}/android-icon-monochrome.png")
emblem(48, WHITE, BLACK, scale=1.1, rounded=0.22).save(f"{out}/favicon.png")
emblem(228, BLACK, None, scale=1.0).save(f"{out}/splash-icon.png")
emblem(256, WHITE, BLACK, scale=1.1, rounded=0.22).save(f"{out}/preview.png")
