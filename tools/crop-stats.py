"""裁剪截图里的面板区域并统计颜色,确认浅色主题下面板是接近白色的毛玻璃。

用法: python tools/crop-stats.py <图片> <x> <y> <w> <h>
"""
import sys

from PIL import Image, ImageStat

path = sys.argv[1]
x, y, w, h = (int(v) for v in sys.argv[2:6])

im = Image.open(path).convert("RGB")
crop = im.crop((x, y, x + w, y + h))
crop.save("tools/menu-crop.png")
stat = ImageStat.Stat(crop)
print("panel mean:", [round(v) for v in stat.mean], "std:", [round(v) for v in stat.stddev], "size:", crop.size)
