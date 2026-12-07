"""差分法判断"文件夹图标"与"文件夹名称"的视觉中线是否对齐。

用三张同区域截图:
  base     正常渲染
  noicon   隐藏图标
  nolabel  隐藏名称
base-noicon 的差集 = 图标图形本体;base-nolabel 的差集 = 文字墨迹。
比较两者 bbox 的垂直重心,输出 CSS 像素误差。

用法: python tools/align-diff.py <dir/prefix> <dpr>
     截图文件名形如 tools/align-base-4x.png
"""
import sys

from PIL import Image, ImageChops

prefix = sys.argv[1]
dpr = int(sys.argv[2])


def load(name):
    return Image.open(f"{prefix}{name}-{dpr}x.png").convert("RGB")


base = load("base")
noicon = load("noicon")
nolabel = load("nolabel")


def bbox_diff(a, b, threshold=16):
    diff = ImageChops.difference(a, b).convert("L")
    return diff.point(lambda v: 255 if v > threshold else 0).getbbox()


icon_box = bbox_diff(base, noicon)
text_box = bbox_diff(base, nolabel)

print(f"dpr={dpr}  icon bbox={icon_box}  text bbox={text_box}")
if not icon_box or not text_box:
    raise SystemExit("差分失败:其中一张截图里没有对应图形")

icon_center = (icon_box[1] + icon_box[3] - 1) / 2
text_center = (text_box[1] + text_box[3] - 1) / 2
delta_px = abs(icon_center - text_center)

print(f"icon rows {icon_box[1]}..{icon_box[3] - 1} center={icon_center:.1f}")
print(f"text rows {text_box[1]}..{text_box[3] - 1} center={text_center:.1f}")
print(f"icon height={(icon_box[3] - icon_box[1]) / dpr:.2f}px  text height={(text_box[3] - text_box[1]) / dpr:.2f}px")
print(f"RESULT delta = {delta_px / dpr:.2f} css px")
