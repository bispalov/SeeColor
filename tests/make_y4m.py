# Видео-«камера» одного цвета для Chromium (--use-file-for-fake-video-capture). y4m, 4:2:0.
import sys
def y4m(path, rgb, w=640, h=480, frames=5):
    r,g,b = rgb
    Y = round(16 + (65.738*r + 129.057*g + 25.064*b)/256)
    U = round(128 + (-37.945*r - 74.494*g + 112.439*b)/256)
    V = round(128 + (112.439*r - 94.154*g - 18.285*b)/256)
    with open(path,'wb') as f:
        f.write(f'YUV4MPEG2 W{w} H{h} F30:1 Ip A1:1 C420jpeg\n'.encode())
        for _ in range(frames):
            f.write(b'FRAME\n'); f.write(bytes([Y])*(w*h)); f.write(bytes([U])*(w*h//4)); f.write(bytes([V])*(w*h//4))
# «text» — кадр с печатным текстом по центру (для проверки «📖 Прочитать текст»)
def text_y4m(path, lines, W=960, H=720, frames=4, fg=(20, 20, 20), bg=(245, 242, 232)):
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont
    img = Image.new('RGB', (W, H), bg); d = ImageDraw.Draw(img)
    f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 60)
    y = H // 2 - len(lines) * 45
    for ln in lines:
        w = d.textlength(ln, font=f); d.text(((W - w) / 2, y), ln, fill=fg, font=f); y += 90
    # неровный свет (тень к правому нижнему углу) и лёгкая размытость, как у камеры
    from PIL import ImageFilter
    yy, xx = np.mgrid[0:H, 0:W]; sh = 1.1 - 0.5 * (xx / W + yy / H) / 2
    img = Image.fromarray(np.clip(np.asarray(img) * sh[..., None], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.3))
    a = np.asarray(img).astype(np.float32); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    Y = 16 + (65.738*r + 129.057*g + 25.064*b)/256; U = 128 + (-37.945*r - 74.494*g + 112.439*b)/256; V = 128 + (112.439*r - 94.154*g - 18.285*b)/256
    sub = lambda c: c.reshape(H//2, 2, W//2, 2).mean(axis=(1, 3))
    Y, U, V = [np.clip(np.round(x), 0, 255).astype(np.uint8) for x in (Y, sub(U), sub(V))]
    with open(path, 'wb') as fo:
        fo.write(f'YUV4MPEG2 W{W} H{H} F30:1 Ip A1:1 C420jpeg\n'.encode())
        for _ in range(frames): fo.write(b'FRAME\n'); fo.write(Y.tobytes()); fo.write(U.tobytes()); fo.write(V.tobytes())
hx = lambda h: tuple(int(h.lstrip('#')[i:i+2], 16) for i in (0, 2, 4))
if sys.argv[2] == 'text':
    kw = {'fg': hx(sys.argv[4]), 'bg': hx(sys.argv[5])} if len(sys.argv) > 5 else {}
    if len(sys.argv) > 6 and sys.argv[6] == 'portrait': kw.update(W=720, H=1280)   # телефон вертикально — кадр «стоя»
    text_y4m(sys.argv[1], sys.argv[3].split('|'), **kw)
else:
    h = sys.argv[2].lstrip('#'); y4m(sys.argv[1], (int(h[0:2],16),int(h[2:4],16),int(h[4:6],16)))
