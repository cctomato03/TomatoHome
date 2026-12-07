"""粗略分析截图:确认背景/图标区确实有内容,不是一片死黑或空白。"""
import sys

from PIL import Image, ImageStat

for name in sys.argv[1:]:
    im = Image.open(name).convert("RGB")
    w, h = im.size
    stat = ImageStat.Stat(im)
    print(f"\n{name} {w}x{h}")
    print("  mean", [round(v) for v in stat.mean], "std", [round(v) for v in stat.stddev])

    bands = 12
    prof = []
    for i in range(bands):
        band = im.crop((0, h * i // bands, w, h * (i + 1) // bands))
        prof.append(round(sum(ImageStat.Stat(band).mean) / 3))
    print("  row bands (brightness):", prof)

    print("  distinct quantized colors:", len(im.quantize(colors=48).getcolors() or []))

    cx1, cy1, cx2, cy2 = int(w * 0.22), int(h * 0.34), int(w * 0.78), int(h * 0.80)
    center = im.crop((cx1, cy1, cx2, cy2))
    print("  center mean", [round(v) for v in ImageStat.Stat(center).mean],
          "std", [round(v) for v in ImageStat.Stat(center).stddev])

    # 顶栏区域:应该比下面一点更亮(毛玻璃 + 高光)
    bar = im.crop((0, 0, w, 46))
    below = im.crop((0, 60, w, 140))
    print("  topbar mean", [round(v) for v in ImageStat.Stat(bar).mean],
          "vs below", [round(v) for v in ImageStat.Stat(below).mean])
