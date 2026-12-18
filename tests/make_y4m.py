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
h = sys.argv[2].lstrip('#'); y4m(sys.argv[1], (int(h[0:2],16),int(h[2:4],16),int(h[4:6],16)))
