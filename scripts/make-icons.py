# Draws the "Bilt Campus" wordmark (Helvetica Neue, "Bilt" bold, "Campus" regular; our own, not Bilt's logo) into
# the app icon, Android icons, favicon and splash. Run: python3 scripts/make-icons.py assets/images
import sys
from PIL import Image, ImageDraw, ImageFont

FONT = "/System/Library/Fonts/HelveticaNeue.ttc"  # macOS; index 0 regular, 1 bold
BLACK, WHITE, CLEAR = (12, 12, 12, 255), (255, 255, 255, 255), (0, 0, 0, 0)


def font(px, bold):
    return ImageFont.truetype(FONT, px, index=1 if bold else 0)


def stacked(size, fg, bg, fill=0.78, rounded=0.0):
    """Square icon: "Bilt" over "Campus", centered, the wider line filling `fill` of the width."""
    S = 4  # supersample
    W = size * S
    img = Image.new("RGBA", (W, W), CLEAR)
    d = ImageDraw.Draw(img)
    if bg:
        d.rounded_rectangle([0, 0, W - 1, W - 1], radius=int(W * rounded), fill=bg) if rounded else d.rectangle([0, 0, W, W], fill=bg)
    px = 100
    top, bottom = font(px, True), font(px, False)
    px = int(px * fill * W / max(d.textlength("Bilt", top), d.textlength("Campus", bottom)))
    top, bottom = font(px, True), font(px, False)
    lines = [("Bilt", top), ("Campus", bottom)]
    gap = px * 0.08
    heights = [d.textbbox((0, 0), t, font=f, anchor="ls")[1] * -1 for t, f in lines]  # cap height above baseline
    y = (W - (sum(heights) + gap + px * 0.22)) / 2  # 0.22: room for the descender of "p"
    for (t, f), h in zip(lines, heights):
        y += h
        d.text(((W - d.textlength(t, font=f)) / 2, y), t, font=f, fill=fg, anchor="ls")
        y += gap
    return img.resize((size, size), Image.LANCZOS)


def inline(width, height, fg):
    """Wide wordmark for the splash: "Bilt Campus" on one line."""
    S = 4
    W, H = width * S, height * S
    img = Image.new("RGBA", (W, H), CLEAR)
    d = ImageDraw.Draw(img)
    px = int(H * 0.7)
    bold, reg = font(px, True), font(px, False)
    total = d.textlength("Bilt ", bold) + d.textlength("Campus", reg)
    scale = min(1, W * 0.96 / total)
    px = int(px * scale)
    bold, reg = font(px, True), font(px, False)
    x = (W - (d.textlength("Bilt ", bold) + d.textlength("Campus", reg))) / 2
    y = H / 2
    d.text((x, y), "Bilt ", font=bold, fill=fg, anchor="lm")
    d.text((x + d.textlength("Bilt ", bold), y), "Campus", font=reg, fill=fg, anchor="lm")
    return img.resize((width, height), Image.LANCZOS)


out = sys.argv[1]
stacked(1024, WHITE, BLACK, fill=0.72).save(f"{out}/icon.png")
stacked(512, WHITE, None, fill=0.5).save(f"{out}/android-icon-foreground.png")
Image.new("RGBA", (512, 512), BLACK).save(f"{out}/android-icon-background.png")
stacked(512, WHITE, None, fill=0.5).save(f"{out}/android-icon-monochrome.png")
stacked(48, WHITE, BLACK, fill=0.86, rounded=0.22).save(f"{out}/favicon.png")
inline(480, 96, BLACK).save(f"{out}/splash-icon.png")
