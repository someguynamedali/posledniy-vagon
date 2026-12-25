# Рисует значок: морда тепловоза с фарой в темноте
from PIL import Image, ImageDraw, ImageFilter
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'res')
N = 1024
def art(k):  # k — доля холста под рисунок
    im = Image.new('RGBA', (N, N)); d = ImageDraw.Draw(im); P = lambda *a: [N / 2 + v * k * N / 100 for v in a]
    def box(x0, y0, x1, y1, c, r=0): d.rounded_rectangle(P(x0, y0, x1, y1), r * k * N / 100, fill=c)
    d.polygon(P(-13, 34, 13, 34, 46, 50, -46, 50), fill='#1c2426')
    for y, w in ((37, 21), (42, 31), (47, 41)): box(-w, y, w, y + 1.8, '#4a3a2c')
    box(-31, -38, 31, 33, '#24493d', 7); box(-31, 4, 31, 11, '#a83a28'); box(-25, -30, -2, -9, '#f0b45a', 2); box(2, -30, 25, -9, '#f0b45a', 2)
    box(-34, 25, 34, 36, '#c79a24', 2)
    for x in range(-30, 34, 13): d.polygon(P(x, 36, x + 6, 36, x + 11, 25, x + 5, 25), fill='#1b1a16')
    g = Image.new('RGBA', (N, N)); q = ImageDraw.Draw(g); q.ellipse(P(-25, -7, 25, 43), fill=(255, 226, 150, 210)); im.alpha_composite(g.filter(ImageFilter.GaussianBlur(N * k * .065)))
    ImageDraw.Draw(im).ellipse(P(-8.5, 9.5, 8.5, 26.5), fill='#fff6d8'); return im
fg = art(.60); full = Image.new('RGBA', (N, N)); ImageDraw.Draw(full).rounded_rectangle([20, 20, N - 20, N - 20], 210, fill='#0f1a1e'); full.alpha_composite(art(.86))
for name, s in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
    os.makedirs(f'{R}/mipmap-{name}', exist_ok=True); full.resize((s, s), Image.LANCZOS).save(f'{R}/mipmap-{name}/icon.png'); f = s * 108 // 48; fg.resize((f, f), Image.LANCZOS).save(f'{R}/mipmap-{name}/icon_fg.png')
full.save(os.environ.get('PREVIEW', '/dev/null'), 'PNG')
# Значки для экрана «Домой» на iPhone и для установки из браузера: без прозрачности, углы скругляет сама система
web = Image.new('RGBA', (N, N), '#0f1a1e'); web.alpha_composite(art(.8)); web = web.convert('RGB')
for s in (180, 512): web.resize((s, s), Image.LANCZOS).save(os.path.join(R, '..', '..', 'server', f'icon-{s}.png'), optimize=True)
