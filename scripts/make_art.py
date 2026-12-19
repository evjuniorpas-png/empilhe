"""Gera ícone, splash e imagens da Play Store do Empilha! (python3 scripts/make_art.py)."""
import colorsys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'assets'); S = os.path.join(ROOT, 'store')
os.makedirs(S, exist_ok=True)
BG = (27, 27, 58)

def font(size, bold=True):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
              '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()

def hsl(h, s, l):
    r, g, b = colorsys.hls_to_rgb((h % 360) / 360, l / 100, s / 100)
    return (int(r * 255), int(g * 255), int(b * 255))

def bcol(i): return hsl(195 + i * 9, 72, 58)
def btop(i): return hsl(195 + i * 9, 80, 72)

def gradient(w, h, top, bot):
    im = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / max(1, h - 1)
        d.line([(0, y), (w, y)], fill=tuple(int(top[k] + (bot[k] - top[k]) * t) for k in range(3)))
    return im

def block(d, x, y, w, h, i, r=None):
    r = r if r is not None else max(3, int(h * 0.15))
    d.rounded_rectangle([x, y, x + w, y + h], radius=r, fill=bcol(i))
    d.rounded_rectangle([x, y, x + w, y + h * 0.3], radius=r, fill=btop(i))
    d.rectangle([x, y + h * 0.18, x + w, y + h * 0.3], fill=btop(i))

def tower(d, cx, bottom, widths, h, start=0, offsets=None):
    y = bottom
    for k, w in enumerate(widths):
        off = offsets[k] if offsets else 0
        y -= h
        block(d, cx - w / 2 + off, y, w, h, start + k)
    return y

def icon(size, transparent=False, pad=0.0):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0)) if transparent else gradient(size, size, (40, 36, 92), (20, 20, 48)).convert('RGBA')
    d = ImageDraw.Draw(im)
    inner = size * (1 - 2 * pad)
    o = size * pad
    h = inner * 0.13
    ws = [0.78, 0.70, 0.62, 0.54, 0.46]
    bottom = o + inner * 0.86
    offs = [0, 0.03, -0.02, 0.02, 0]
    tower(d, size / 2, bottom, [inner * w for w in ws], h, start=0, offsets=[inner * x for x in offs])
    # bloco caindo (pedaço cortado)
    block(d, o + inner * 0.70, o + inner * 0.08, inner * 0.18, h, 6)
    return im

# Ícones do app
icon(1024).convert('RGB').save(os.path.join(A, 'icon.png'))
icon(1024, transparent=True, pad=0.2).save(os.path.join(A, 'adaptive-icon.png'))
icon(1024, transparent=True, pad=0.1).save(os.path.join(A, 'splash-icon.png'))
icon(48).convert('RGB').save(os.path.join(A, 'favicon.png'))
icon(512).convert('RGB').save(os.path.join(S, 'icon-512.png'))

# Arte de destaque 1024x500
fg = gradient(1024, 500, (40, 36, 92), (20, 20, 48)).convert('RGBA')
d = ImageDraw.Draw(fg)
tower(d, 800, 480, [230, 210, 190, 170, 150, 130, 112, 96], 44, start=0, offsets=[0, 6, -4, 8, -2, 5, 0, -3])
block(d, 860, 40, 60, 44, 9)
d.text((60, 150), 'Empilha!', font=font(110), fill=(255, 255, 255))
d.text((66, 280), 'TORRE INFINITA', font=font(44), fill=(255, 213, 74))
d.text((66, 350), 'Um toque. Encaixe perfeito. Contra o relógio.', font=font(26, False), fill=(220, 220, 240))
fg.convert('RGB').save(os.path.join(S, 'feature-graphic-1024x500.png'))

# Capturas de tela 1080x1920 (mesmo visual do jogo)
W, H = 1080, 1920
def bg(score):
    return gradient(W, H, hsl(225 + score * 4, 55, 18), hsl(200 + score * 4, 60, 26)).convert('RGBA')

def hud(d, score, t, low=False, toast=None):
    f = font(170)
    tw = d.textlength(str(score), font=f)
    d.text(((W - tw) / 2, 110), str(score), font=f, fill=(255, 255, 255))
    pill = f'{t:.1f} s'
    pf = font(54)
    pw = d.textlength(pill, font=pf) + 80
    d.rounded_rectangle([(W - pw) / 2, 320, (W + pw) / 2, 410], radius=45, fill=(215, 38, 61) if low else (0, 0, 0, 90))
    d.text(((W - pw) / 2 + 40, 332), pill, font=pf, fill=(255, 255, 255))
    d.rounded_rectangle([W * 0.2, 440, W * 0.8, 456], radius=8, fill=(255, 255, 255, 50))
    d.rounded_rectangle([W * 0.2, 440, W * 0.2 + W * 0.6 * min(1, t / 20), 456], radius=8, fill=(255, 77, 77) if low else (255, 213, 74))
    if toast:
        tf = font(60)
        tw = d.textlength(toast, font=tf)
        d.text(((W - tw) / 2, 500), toast, font=tf, fill=(255, 224, 102))

def caption(im, text):
    d = ImageDraw.Draw(im)
    f = font(60)
    tw = d.textlength(text, font=f)
    d.rounded_rectangle([(W - tw) / 2 - 40, H - 250, (W + tw) / 2 + 40, H - 130], radius=40, fill=(255, 213, 74))
    d.text(((W - tw) / 2, H - 228), text, font=f, fill=(27, 27, 58))

def game_shot(score, t, widths, offs, moving, low=False, toast=None, debris=None):
    im = bg(score)
    d = ImageDraw.Draw(im, 'RGBA')
    h = 66
    bottom = H * 0.86
    start = max(0, score - len(widths) + 1)
    top_y = tower(d, W / 2, bottom, widths, h, start=start, offsets=offs)
    d.rectangle([W / 2 - widths[0] / 2 + offs[0], bottom, W / 2 + widths[0] / 2 + offs[0], H], fill=(10, 10, 30, 110))
    mx, mw = moving
    block(d, mx, top_y - h, mw, h, start + len(widths))
    if debris:
        dx, dw, dy = debris
        block(d, dx, dy, dw, h, start + len(widths) - 1)
    hud(d, score, t, low, toast)
    return im

ws = [600, 600, 560, 560, 520, 520, 480, 470, 470, 450, 430, 430, 410, 400, 400, 380]
offs = [0, 0, 20, 20, -10, -10, 15, 10, 10, -5, 5, 5, -8, 0, 0, 6]
s1 = game_shot(24, 14.6, ws[:12], offs[:12], (60, 410), toast='PERFEITO x3  +3 s')
caption(s1, 'Encaixe perfeito: +3 s')
s1.convert('RGB').save(os.path.join(S, 'screenshot-1.png'))

s2 = game_shot(41, 3.8, [w * 0.7 for w in ws], [o * 0.7 for o in offs], (520, 266), low=True, debris=(700, 80, 1100))
caption(s2, 'O cronômetro não perdoa!')
s2.convert('RGB').save(os.path.join(S, 'screenshot-2.png'))

s3 = game_shot(12, 18.0, ws[:12], offs[:12], (330, 410), debris=(760, 70, 900))
caption(s3, 'Passou da borda? É cortado!')
s3.convert('RGB').save(os.path.join(S, 'screenshot-3.png'))

# Tela de fim com "continuar"
s4 = game_shot(33, 0.0, ws, offs, (20, 380), low=True)
d = ImageDraw.Draw(s4, 'RGBA')
d.rectangle([0, 0, W, H], fill=(8, 10, 30, 150))
d.rounded_rectangle([90, 560, W - 90, 1420], radius=60, fill=(35, 35, 74))
def ctext(y, t, f, c):
    tw = d.textlength(t, font=f); d.text(((W - tw) / 2, y), t, font=f, fill=c)
ctext(610, 'Tempo esgotado!', font(70), (255, 255, 255))
ctext(700, '33', font(190), (255, 213, 74))
ctext(920, 'Novo recorde!', font(44, False), (220, 220, 240))
d.rounded_rectangle([170, 1010, W - 170, 1170], radius=40, fill=(74, 222, 128))
ctext(1035, '▶ CONTINUAR +10 s', font(56), (27, 27, 58))
ctext(1110, 'assistir a um anúncio', font(32, False), (27, 27, 58))
d.rounded_rectangle([170, 1200, W - 170, 1340], radius=40, fill=(255, 213, 74))
ctext(1238, 'JOGAR DE NOVO', font(56), (27, 27, 58))
caption(s4, 'Perdeu? Continue com +10 s')
s4.convert('RGB').save(os.path.join(S, 'screenshot-4.png'))

# Menu
s5 = bg(0)
d = ImageDraw.Draw(s5, 'RGBA')
for k, f in enumerate([0.5, 0.62, 0.74, 0.86]):
    w = 420 * f; block(d, (W - w) / 2, 300 + k * 82, w, 70, 8 - k * 2)
def ct(y, t, f, c):
    tw = d.textlength(t, font=f); d.text(((W - tw) / 2, y), t, font=f, fill=c)
ct(660, 'Empilha!', font(170), (255, 255, 255))
ct(860, 'TORRE INFINITA', font(60), (255, 213, 74))
ct(980, 'Recorde: 41', font(50, False), (230, 230, 240))
d.rounded_rectangle([170, 1420, W - 170, 1580], radius=44, fill=(255, 213, 74))
ct(1460, 'JOGAR', font(70), (27, 27, 58))
caption(s5, 'Quanto alto você chega?')
s5.convert('RGB').save(os.path.join(S, 'screenshot-5.png'))
print('ok')
