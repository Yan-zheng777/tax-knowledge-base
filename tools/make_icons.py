# -*- coding: utf-8 -*-
"""生成站点图标（PWA / 主屏幕）：满版金色渐变 + 深蓝“税”字。
用法：python make_icons.py"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "icons")
os.makedirs(OUT, exist_ok=True)
FONT_CANDIDATES = [r"C:\Windows\Fonts\simhei.ttf", r"C:\Windows\Fonts\msyhbd.ttc", r"C:\Windows\Fonts\simsun.ttc"]

def pick_font(size):
    for p in FONT_CANDIDATES:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                continue
    return ImageFont.load_default()

def make(size, glyph_ratio=0.56, name="icon.png"):
    img = Image.new("RGB", (size, size), "#c9962f")
    px = img.load()
    top, bottom = (216, 178, 106), (184, 134, 59)
    for y in range(size):
        t = y / max(1, size - 1)
        r = int(top[0] + (bottom[0] - top[0]) * t)
        g = int(top[1] + (bottom[1] - top[1]) * t)
        b = int(top[2] + (bottom[2] - top[2]) * t)
        for x in range(size):
            px[x, y] = (r, g, b)
    d = ImageDraw.Draw(img, "RGBA")
    # 细内框（营造徽章质感）
    m = int(size * 0.075)
    lw = max(2, int(size * 0.012))
    d.rounded_rectangle([m, m, size - m, size - m], radius=int(size * 0.06), outline=(18, 58, 99, 55), width=lw)
    # 中心“税”字
    font = pick_font(int(size * glyph_ratio))
    ch = "税"
    bbox = d.textbbox((0, 0), ch, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = (size - tw) // 2 - bbox[0]
    y = (size - th) // 2 - bbox[1]
    d.text((x, y), ch, font=font, fill=(18, 58, 99, 255))
    path = os.path.join(OUT, name)
    img.save(path, "PNG")
    print("saved", path, img.size)

make(192, 0.56, "icon-192.png")
make(512, 0.56, "icon-512.png")
make(512, 0.50, "icon-maskable-512.png")
make(180, 0.56, "apple-touch-icon.png")
