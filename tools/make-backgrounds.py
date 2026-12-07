"""生成首页默认背景图(柔和的光斑渐变 + 噪点),输出到 public/assets/bg/。

用法: python tools/make-backgrounds.py
"""
from __future__ import annotations

import os
import random

from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "assets", "bg")
W, H = 1920, 1080

PRESETS = {
    "aurora": {
        "base": ("#0a1030", "#141a4a"),
        "blobs": [
            ("#4f46e5", 0.30, 0.72, 0.35),
            ("#0ea5e9", 0.78, 0.62, 0.75),
            ("#22d3ee", 1.05, 0.30, 0.55),
            ("#8b5cf6", 0.22, 0.18, 0.90),
            ("#14b8a6", 0.92, 0.20, 0.40),
        ],
    },
    "sunset": {
        "base": ("#2a1136", "#4a1836"),
        "blobs": [
            ("#fb7185", 0.20, 0.80, 0.55),
            ("#f97316", 0.78, 0.86, 0.70),
            ("#a855f7", 0.62, 0.22, 0.65),
            ("#f472b6", 0.35, 0.35, 0.85),
            ("#fbbf24", 0.95, 0.45, 0.40),
        ],
    },
    "forest": {
        "base": ("#04211f", "#08302c"),
        "blobs": [
            ("#10b981", 0.28, 0.30, 0.60),
            ("#0ea5e9", 0.80, 0.24, 0.55),
            ("#65a30d", 0.62, 0.82, 0.70),
            ("#14b8a6", 0.14, 0.78, 0.45),
            ("#22c55e", 0.95, 0.65, 0.40),
        ],
    },
    "midnight": {
        "base": ("#04060f", "#0a1226"),
        "blobs": [
            ("#1d4ed8", 0.25, 0.68, 0.60),
            ("#4338ca", 0.72, 0.35, 0.55),
            ("#0ea5e9", 0.55, 0.90, 0.80),
            ("#312e81", 0.85, 0.80, 0.50),
            ("#0891b2", 0.10, 0.25, 0.45),
        ],
    },
    "peach": {
        "base": ("#fde3d3", "#f6d5e6"),
        "blobs": [
            ("#fca5a5", 0.18, 0.24, 0.55),
            ("#fcd34d", 0.78, 0.20, 0.70),
            ("#a5b4fc", 0.72, 0.85, 0.60),
            ("#f9a8d4", 0.30, 0.85, 0.70),
            ("#fef3c7", 0.95, 0.55, 0.45),
        ],
    },
}

GRID = 64  # 低分辨率绘制后再放大 + 模糊,得到丝滑渐变


def hex2rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def make(name: str, spec: dict) -> str:
    rnd = random.Random(name)
    w, h = W // GRID, H // GRID
    img = Image.new("RGB", (w, h))
    draw = ImageDraw.Draw(img)

    c0, c1 = hex2rgb(spec["base"][0]), hex2rgb(spec["base"][1])
    for y in range(h):
        t = y / max(1, h - 1)
        draw.line(
            [(0, y), (w, y)],
            fill=tuple(round(c0[i] + (c1[i] - c0[i]) * t) for i in range(3)),
        )

    for color, cx, cy, strength in spec["blobs"]:
        cx += rnd.uniform(-0.04, 0.04)
        cy += rnd.uniform(-0.04, 0.04)
        r = rnd.uniform(0.22, 0.42) * w
        blob = Image.new("L", (w, h), 0)
        bd = ImageDraw.Draw(blob)
        bd.ellipse(
            [cx * w - r, cy * h - r * 0.9, cx * w + r, cy * h + r * 0.9],
            fill=round(255 * min(1.0, strength)),
        )
        blob = blob.filter(ImageFilter.GaussianBlur(radius=r * 0.55))
        layer = Image.new("RGB", (w, h), hex2rgb(color))
        img = Image.composite(layer, img, blob)

    img = img.resize((W, H), Image.BICUBIC)
    img = img.filter(ImageFilter.GaussianBlur(radius=6))

    # 细腻噪点,避免大面积渐变出现色带
    noise = Image.effect_noise((W, H), 12).convert("L")
    img = Image.composite(
        Image.new("RGB", (W, H), (255, 255, 255)), img, noise.point(lambda v: max(0, v - 118) // 6)
    )
    img = Image.composite(
        Image.new("RGB", (W, H), (0, 0, 0)), img, noise.point(lambda v: max(0, 118 - v) // 6)
    )

    os.makedirs(OUT_DIR, exist_ok=True)
    out = os.path.join(OUT_DIR, f"{name}.jpg")
    img.save(out, "JPEG", quality=84, optimize=True, progressive=True)
    return out


if __name__ == "__main__":
    for preset_name, preset in PRESETS.items():
        path = make(preset_name, preset)
        print(f"{preset_name}: {path} ({os.path.getsize(path) // 1024} KB)")
