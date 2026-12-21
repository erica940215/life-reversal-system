"""把純黑背景的格狀素材圖切成去背 webp。用法：python3 realm_slice.py 圖檔 欄 列 代號1,代號2,…（由左到右、由上到下）"""
import sys, numpy as np
from PIL import Image
def cut(path, cols, rows, keys, out="img/realm", size=360, soft=58):  # 深色主體用 soft=14，身體才不會透光
    im = Image.open(path).convert("RGB"); W, H = im.size
    for n, k in enumerate(keys):
        c, r = n % cols, n // cols
        a = np.asarray(im.crop((c * W // cols, r * H // rows, (c + 1) * W // cols, (r + 1) * H // rows))).astype(np.float32)
        m = np.clip(a.max(2) - 8, 0, None); al = np.clip(m / soft, 0, 1)
        h, w = al.shape; e = 14
        fx = np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / e, 0, 1); fy = np.clip(np.minimum(np.arange(h), np.arange(h)[::-1]) / e, 0, 1)
        al2 = al * fx[None] * fy[:, None]
        rgb = np.clip(a / np.maximum(al, .08)[..., None], 0, 255)
        ys, xs = np.where(al2 > .45); p = 8
        x0, x1, y0, y1 = max(0, xs.min() - p), min(w, xs.max() + p), max(0, ys.min() - p), min(h, ys.max() + p)
        g = Image.fromarray(np.dstack([rgb, al2 * 255]).astype(np.uint8), "RGBA").crop((x0, y0, x1, y1))
        s = max(g.size); q = Image.new("RGBA", (s, s)); q.paste(g, ((s - g.width) // 2, (s - g.height) // 2))
        q.resize((size, size), Image.LANCZOS).save(f"{out}/{k}.webp", quality=84); print(k, (x0, y0, x1, y1), (w, h))
if __name__ == "__main__": cut(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4].split(","), soft=float(sys.argv[5]) if len(sys.argv) > 5 else 58)
