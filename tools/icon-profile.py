"""分析放大后的文件夹图标:页签(左上)是否明显、主体渐变、圆角。

图标以 24x24 viewBox 绘制,白底渲染成 240x240:
  - 页签: y  3.5 ~ 5.6, x 2 ~ 12.75
  - 主体: y  4.5 ~ 19.0, x 2 ~ 22
用法: python tools/icon-profile.py tools/icon-240.png
"""
import sys

from PIL import Image

path = sys.argv[1] if len(sys.argv) > 1 else "tools/icon-240.png"
im = Image.open(path).convert("RGB")
w, h = im.size
px = im.load()


def is_bg(rgb, tol=12):
    r, g, b = rgb
    return r > 255 - tol and g > 255 - tol and b > 255 - tol


# 每行的非背景像素跨度
rows = []
for y in range(h):
    xs = [x for x in range(w) if not is_bg(px[x, y])]
    if xs:
        rows.append((y, min(xs), max(xs)))

top = rows[0][0]
print(f"image {w}x{h}, 图形从 y={top} 开始 (应为页签顶部 3.5/24={3.5 / 24 * h:.0f})")

# 找宽度突变的行 = 主体顶边
prev = None
body_top = None
for y, x0, x1 in rows:
    span = x1 - x0
    if prev is not None and span - prev > w * 0.2:
        body_top = y
        break
    prev = span

print(f"主体顶边 y={body_top} (应为 4.5/24={4.5 / 24 * h:.0f})")
if body_top:
    print(f"页签露出高度 = {body_top - top}px = {(body_top - top) / h * 24:.1f} 单位 (24 为满高)")

tab_y = (top + (body_top or top + 20)) // 2
print(f"页签采样行 y={tab_y} (x 跨度 {[r for r in rows if r[0] == tab_y][:1]})")
print("  页签中左颜色:", px[int(w * 0.18), tab_y])
print("  页签右端外颜色(应为白):", px[int(w * 0.80), tab_y])

for label, ry in (("主体上部", 0.34), ("主体中部", 0.55), ("主体底部", 0.88)):
    print(f"  {label}: {px[int(w * 0.5), int(h * ry)]}")

print("  四角:", px[1, 1], px[w - 2, 1], px[1, h - 2], px[w - 2, h - 2])

# 页签左右边界
spans = {y: (x0, x1) for y, x0, x1 in rows}
if tab_y in spans:
    x0, x1 = spans[tab_y]
    print(f"  页签横向范围 x={x0}..{x1} (24 单位制: {x0 / w * 24:.1f}..{x1 / w * 24:.1f})")
body_y = int(h * 0.55)
x0, x1 = spans.get(body_y, (0, 0))
print(f"  主体横向范围 x={x0}..{x1} (24 单位制: {x0 / w * 24:.1f}..{x1 / w * 24:.1f})")
