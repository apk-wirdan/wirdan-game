"""
Membuat semua gambar untuk gaya Sinematik (tanpa aset pihak ketiga; semuanya dihitung):
  permukaan.jpg  atlas 4x4 texture mapping   (pengali warna; 0.5 = warna palet apa adanya)
  normal.jpg     atlas 4x4 normal map (RG) + tinggi (B) untuk parallax
  daun.webp      atlas alpha cutout (daun, cemara, pelepah, rumput, bunga, semak)
  langit.jpg     sky dome, panorama equirect
  gunung.webp    matte painting untuk camera projection: 4 proyektor x 3 lapis
  sprite.webp    lembar sprite animation 8 bingkai x 4 baris
Pakai:  pip install numpy scipy pillow && python3 dev/tekstur/buat_tekstur.py
"""
import math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd

OUT = os.path.join(os.path.dirname(__file__), '../../src/assets/tekstur')
S = 512
R = np.random.default_rng(11)

def spec(n=S, lo=1, hi=200, beta=1.0, ax=1.0, ay=1.0, m=None):
    """derau berulang mulus (disaring di ranah frekuensi), rata 0, simpangan 1"""
    m = m or n
    f = np.fft.fft2(R.normal(size=(m, n)))
    fy = np.fft.fftfreq(m)[:, None] * m * ay; fx = np.fft.fftfreq(n)[None] * n * ax
    r = np.hypot(fx, fy); g = np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1) ** beta, 0)
    a = np.fft.ifft2(f * g).real
    return (a - a.mean()) / (a.std() + 1e-9)

def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
Y, X = np.mgrid[0:S, 0:S] / S
def grey(v): return np.repeat(v[..., None], 3, 2)
def tone(v, a, b):
    v = np.clip(v, 0, 1)[..., None]; return np.array(a) * (1 - v) + np.array(b) * v
def blur(a, s): return nd.gaussian_filter(a, s, mode='wrap')

def cells(rows, cols, shift=0.5, gap=0.05, bevel=0.06, wob=0.0):
    """petak bata / paving: (tinggi, nomor petak)"""
    w = spec(hi=12) * wob
    y = Y * rows + w; r = np.floor(y).astype(int)
    x = X * cols + (r % 2) * shift + spec(hi=12) * wob; c = np.floor(x).astype(int) % cols
    fy, fx = y - np.floor(y), x - np.floor(x)
    asp = (S / cols) / (S / rows)
    d = np.minimum(np.minimum(fx, 1 - fx) * asp, np.minimum(fy, 1 - fy))
    return sm(gap, gap + bevel, d), (r % rows) * 97 + c * 31
def per(idn, lo, hi, k=0):
    t = R.uniform(lo, hi, 9973); return t[(idn * 7 + k) % 9973]

def plain():
    n = spec(hi=60, beta=1.3); return grey(.5 + n * .012), .5 + n * .03
def asphalt():
    g = spec(lo=50, hi=250, beta=.1); f = spec(hi=9, beta=1.2); st = sm(1.3, 2.4, spec(lo=60, hi=170, beta=0))
    cr = 1 - sm(.0, .035, np.abs(spec(lo=1, hi=14, beta=1.4) - .15)); cr *= sm(-.2, 1.0, spec(hi=5))
    v = .47 + g * .045 + f * .03 + st * .17 - cr * .2
    return tone(v, (.02, .02, .03), (1, .985, .95)), .5 + g * .12 + st * .25 - cr * .5
def paving():
    h, i = cells(4, 4, .5, .02, .04, .012); n = spec(lo=20, hi=200, beta=.6); f = spec(hi=14, beta=1.1)
    v = .50 + per(i, -.055, .055) + n * .025 + f * .028; v = v * (.52 + .48 * h)
    c = grey(v); c[..., 0] *= 1 + per(i, -.03, .04, 5); c[..., 2] *= 1 + per(i, -.05, .02, 9)
    return c, h * (.82 + per(i, -.08, .08, 3)) + n * .035
def grass():
    im = Image.new('L', (S, S), 60); dr = ImageDraw.Draw(im)
    for k in range(9000):
        x, y = R.uniform(0, S, 2); a = R.uniform(0, math.tau); l = R.uniform(8, 24); c = int(45 + 190 * (k / 9000) * R.uniform(.55, 1))
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if -30 < x + ox < S + 30 and -30 < y + oy < S + 30:
                    dr.line([(x + ox, y + oy), (x + ox + math.cos(a) * l, y + oy + math.sin(a) * l)], fill=c, width=2)
    h = np.asarray(im.filter(ImageFilter.GaussianBlur(.6))) / 255.; f = spec(hi=8, beta=.9)
    c = tone(h * .95 + f * .05, (.17, .23, .10), (.80, .84, .50)); return c, h
def dirt():
    f = spec(hi=120, beta=1.0); p = sm(1.5, 2.1, spec(lo=18, hi=50, beta=0)); g = spec(lo=60, hi=250, beta=0)
    v = .49 + f * .05 + p * .12 + g * .02; return tone(v, (.02, .0, .0), (1.0, .98, .94)), .42 + f * .09 + p * .4 + g * .03
def brick():
    h, i = cells(8, 4, .5, .045, .07, .012); n = spec(lo=12, hi=220, beta=.7); f = spec(hi=6)
    v = .47 + per(i, -.12, .10) + n * .04 + f * .025
    b = grey(v); b[..., 0] *= 1 + per(i, -.02, .10, 4); m = tone(.58 + n * .04, (0, 0, 0), (1.02, 1, .94))
    k = h[..., None]; return b * k + m * (1 - k), h * (.8 + per(i, -.14, .14, 8)) + n * .05
def plaster():
    f = spec(hi=40, beta=1.2); g = spec(lo=30, hi=240, beta=.4); s = spec(hi=16, beta=1, ax=2.6, ay=.35)
    return tone(.50 + f * .022 + g * .016 + s * .018, (0, 0, .02), (1, 1, .97)), .5 + g * .13 + f * .09
def wood():
    n = 4; y = Y * n; i = np.floor(y).astype(int); fy = y - i; h = sm(.02, .06, np.minimum(fy, 1 - fy))
    ph = per(i, 0, 1, 2); g = np.zeros((S, S)); w = spec(hi=10, beta=1.1, ax=2.5) * .035
    for k, a in ((9, .5), (23, .3), (47, .2)): g += a * np.sin((fy + w * (1 + ph) + ph) * math.tau * k * .5)
    fi = spec(lo=4, hi=250, beta=.35, ax=9, ay=.6); kn = np.zeros((S, S))
    v = .5 + per(i, -.09, .08) + g * .05 + fi * .035; v *= (.4 + .6 * h)
    return tone(v, (.03, .0, .0), (1.0, .985, .95)), h * (.8 + per(i, -.06, .06, 7)) + g * .05 + fi * .03
def tile():
    r = 4; y = Y * r; j = np.floor(y); fy = y - j; x = X * 4; i = np.floor(x); fx = x - i
    cur = np.sin(fx * math.pi) ** .7; lip = 1 - fy; h = .18 + .5 * cur + .32 * lip; edge = sm(0, .05, fy) * sm(0, .05, np.minimum(fx, 1 - fx))
    idn = (j * 13 + i * 5).astype(int); n = spec(lo=10, hi=200, beta=.7); f = spec(hi=10)
    v = (.40 + .13 * cur + per(idn, -.07, .07) + n * .03 + f * .03) * (.45 + .55 * edge) + .05
    return tone(v, (0, 0, .01), (1.03, .98, .93)), h * (.6 + .4 * edge) + n * .02
def stone():
    h, i = cells(4, 2, .37, .025, .09, .03); n = spec(lo=5, hi=200, beta=.9); f = spec(hi=8)
    v = (.5 + per(i, -.09, .08) + n * .045 + f * .03) * (.45 + .55 * h); c = grey(v)
    moss = (sm(.4, 1.6, f) * (1 - h * .7))[..., None]; c = c * (1 - moss * .5) + np.array([.34, .42, .22]) * moss * .5
    return c, h * (.75 + per(i, -.12, .12, 6)) + n * .08
def metal():
    b = spec(lo=8, hi=250, beta=.2, ax=.25, ay=6); f = spec(hi=14); ru = sm(1.4, 2.3, spec(hi=60, beta=.9))
    c = grey(.5 + b * .018 + f * .015); k = ru[..., None] * .55; return c * (1 - k) + np.array([.50, .33, .20]) * k, .5 + b * .025 + ru * .1
def bark():
    a = spec(lo=2, hi=120, beta=.75, ax=1.0, ay=5.5); b = spec(lo=10, hi=250, beta=.5); h = sm(-1.4, 1.2, a)
    return tone(.24 + .42 * h + b * .04, (.05, .02, .0), (.98, .95, .88)), h * .85 + b * .06
def fabric():
    k = 32; t = (X + Y) * k; w = .5 + .5 * np.sin(t * math.tau); u = .5 + .5 * np.sin(X * k * 2 * math.tau); f = spec(hi=8); n = spec(lo=40, hi=250, beta=.2)
    h = w * .7 + u * .3; return grey(.44 + .11 * h + f * .015 + n * .012), h * .8 + n * .03
def concrete():
    f = spec(hi=30, beta=1.1); g = spec(lo=40, hi=250, beta=.2); p = sm(2.0, 2.7, spec(lo=30, hi=110, beta=0))
    ln = 1 - sm(0, .006, np.minimum(np.abs(X - .5), np.minimum(X, 1 - X)))
    return grey(.5 + f * .032 + g * .014 - p * .14 - ln * .1), .6 + f * .05 + g * .04 - p * .4 - ln * .3
def paint():
    n = spec(lo=30, hi=120, beta=.5); return grey(np.full((S, S), .5) + spec(lo=100, hi=250, beta=0) * .008), .5 + n * .012
def glass():
    f = spec(hi=6); return grey(.5 + f * .012), .5 + f * .02

LAYERS = [plain, asphalt, paving, grass, dirt, brick, plaster, wood, tile, stone, metal, bark, fabric, concrete, paint, glass]
SLOPE = [1.2, 2.2, 7, 3.2, 3.5, 7, 2.2, 5, 9, 8, 1.6, 7, 2.6, 2.2, .6, .5]

def surfaces():
    A = np.zeros((S * 4, S * 4, 3)); N = np.zeros_like(A)
    for k, f in enumerate(LAYERS):
        c, h = f(); c = c + (.5 - c.mean())  * .85
        hb = blur(h, .8); dx = (np.roll(hb, -1, 1) - np.roll(hb, 1, 1)) * SLOPE[k]; dy = (np.roll(hb, -1, 0) - np.roll(hb, 1, 0)) * SLOPE[k]
        l = np.sqrt(dx * dx + dy * dy + 1); h = np.clip((h - np.percentile(h, 1)) / (np.percentile(h, 99) - np.percentile(h, 1) + 1e-6), 0, 1)
        y, x = k // 4 * S, k % 4 * S
        A[y:y + S, x:x + S] = c; N[y:y + S, x:x + S] = np.stack([-dx / l * .5 + .5, -dy / l * .5 + .5, h], -1)
    im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8'))
    im(A).save(OUT + '/permukaan.jpg', quality=84, subsampling=0); im(N).save(OUT + '/normal.jpg', quality=80, subsampling=0)

# ---------------------------------------------------------------- alpha cutout
def leaf_poly(cx, cy, a, l, w, n=9):
    p = []; ca, sa = math.cos(a), math.sin(a)
    for s in (1, -1):
        for i in range(n) if s > 0 else range(n - 1, -1, -1):
            t = i / (n - 1); u = t * l; v = s * w * math.sin(math.pi * t ** .8); p.append((cx + ca * u - sa * v, cy + sa * u + ca * v))
    return p
def cutouts():
    Q = 1024; sheets = []
    def new(): i = Image.new('RGBA', (Q, Q), (0, 0, 0, 0)); return i, ImageDraw.Draw(i)
    def col(v, w=(1, 1, 1)): return tuple(int(np.clip(v * c, 0, 255)) for c in w) + (255,)
    def broad(num, rad, ln):
        im, d = new()
        for k in range(num):
            r = Q * rad * math.sqrt(R.uniform(0, 1)); t = R.uniform(0, math.tau); x, y = Q / 2 + math.cos(t) * r, Q / 2 + math.sin(t) * r
            a = t + R.uniform(-.9, .9); l = R.uniform(*ln); v = 70 + 115 * (k / num) + R.uniform(-22, 28)
            d.polygon(leaf_poly(x, y, a, l, l * .24), fill=col(v, (1, 1, .82)))
            d.line([(x, y), (x + math.cos(a) * l * .9, y + math.sin(a) * l * .9)], fill=col(v * 1.22, (1, 1, .85)), width=3)
        return im
    sheets.append(broad(300, .37, (70, 135)))
    im, d = new()                                              # cemara
    for k in range(9):
        y = Q * (.06 + k * .10); w = Q * (.14 + .042 * k)
        for s in (-1, 1):
            x1, y1 = Q / 2 + s * w, y + Q * .13; d.line([(Q / 2, y), (x1, y1)], fill=col(75, (1, .8, .6)), width=7)
            for i in range(46):
                t = i / 46; x, yy = Q / 2 + (x1 - Q / 2) * t, y + (y1 - y) * t
                for q in (-1, 1):
                    a = math.atan2(y1 - y, x1 - Q / 2) + q * R.uniform(.5, 1.1); l = R.uniform(34, 62) * (1.1 - .5 * t); d.line([(x, yy), (x + math.cos(a) * l, yy + math.sin(a) * l)], fill=col(R.uniform(80, 175), (.92, 1, .86)), width=5)
    sheets.append(im)
    im, d = new()                                              # pelepah kelapa: pangkal kiri → ujung kanan
    for s in (-1, 1):
        for i in range(58):
            t = i / 57; x = Q * (.05 + .85 * t); l = Q * .40 * math.sin(math.pi * (.12 + .85 * t)) ** .8; a = s * (1.05 - .55 * t) + R.uniform(-.06, .06)
            d.polygon(leaf_poly(x, Q / 2, a, l, 11, 7), fill=col(R.uniform(95, 185), (1, 1, .8)))
    d.line([(Q * .02, Q / 2), (Q * .93, Q / 2)], fill=col(190, (1, .95, .6)), width=12); sheets.append(im)
    im, d = new()                                              # rumpun rumput
    for k in range(120):
        x = Q * R.uniform(.12, .88); h = Q * R.uniform(.35, .93); b = R.uniform(-.24, .24) * h; w = R.uniform(9, 17); L, Rr = [], []
        for i in range(10):
            t = i / 9; cx = x + b * t * t; cy = Q - h * t; ww = w * (1 - t) ** .7; L.append((cx - ww, cy)); Rr.append((cx + ww, cy))
        d.polygon(L + Rr[::-1], fill=col(70 + 95 * k / 120 + R.uniform(0, 45), (1, 1, .72)))
    sheets.append(im)
    im, d = new()                                              # bunga
    def petal(a, l, w):                                        # kelopak membulat di ujung
        p = [(t * l, w * math.sin(math.pi * min(1, t ** 1.7 * .98 + .02)) ** .75) for t in np.linspace(0, 1, 22)]; p = p + [(x, -y) for x, y in p[::-1]]
        return [(Q / 2 + math.cos(a) * x - math.sin(a) * y, Q / 2 + math.sin(a) * x + math.cos(a) * y) for x, y in p]
    for ring, n, l in ((0, 8, .47), (1, 7, .36), (2, 6, .24)):
        for k in range(n):
            a = k / n * math.tau + ring * .35; d.polygon(petal(a, Q * l, Q * l * .36), fill=col(150 + ring * 30 + R.uniform(-14, 14)))
            d.line([(Q / 2, Q / 2), (Q / 2 + math.cos(a) * Q * l * .8, Q / 2 + math.sin(a) * Q * l * .8)], fill=col(140 + ring * 26), width=3)
    d.ellipse([Q * .43, Q * .43, Q * .57, Q * .57], fill=(235, 190, 60, 255)); sheets.append(im)
    sheets.append(broad(520, .39, (34, 66)))                   # semak daun kecil
    im, d = new()                                              # tajuk pohon jauh / lumut
    sheets.append(broad(170, .36, (100, 190))); sheets.append(broad(700, .40, (26, 50)))
    at = Image.new('RGBA', (2048, 1024))
    for k, s in enumerate(sheets):
        s = s.resize((512, 512), Image.LANCZOS); a = np.asarray(s).astype(float); al = a[..., 3:] / 255
        ix = nd.distance_transform_edt(al[..., 0] < .5, return_distances=False, return_indices=True); a[..., :3] = a[ix[0], ix[1], :3]   # warna merembes ke tepi
        at.paste(Image.fromarray(a.astype('uint8'), 'RGBA'), (k % 4 * 512, k // 4 * 512))
    at.save(OUT + '/daun.webp', quality=82, method=6, exact=True)

# ---------------------------------------------------------------- sky dome
def g3(p, seed=3):
    """derau 3D pada bola supaya sambungan kiri-kanan panorama tidak terlihat"""
    rs = np.random.default_rng(seed); G = rs.normal(size=(24, 24, 24)); return nd.map_coordinates(G, [p[..., 0], p[..., 1], p[..., 2]], order=3, mode='grid-wrap')
def fbm3(p, o=6, seed=3): return sum(g3(p * 2.07 ** k + k * 5.3, seed + k) * .52 ** k for k in range(o))
SUN = np.array([32, 55, -40.]) / np.linalg.norm([32, 55, -40.])
def sky():
    W, H = 4096, 2048; W2, H2 = W // 2, H // 2
    v, u = np.mgrid[0:H2, 0:W2]; az = (u + .5) / W2 * math.tau - math.pi; el = math.pi / 2 - (v + .5) / H2 * math.pi
    d = np.stack([np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)], -1); y = np.clip(d[..., 1], 0, 1)[..., None]; mu = np.clip(d @ SUN, 0, 1)[..., None]
    zen, mid, hor = np.array([.17, .37, .69]), np.array([.30, .53, .84]), np.array([.80, .86, .89])
    c = zen + (mid - zen) * np.exp(-y * 3.0) + (hor - mid) * np.exp(-y * 9.5); c += np.array([1, .80, .52]) * (mu ** 9 * .16 + mu ** 90 * .30 + mu ** 1500 * 1.2)
    t = 1 / (np.clip(d[..., 1], 0, 1) + .13); P = np.stack([d[..., 0] * t * .95, np.full_like(t, .5), d[..., 2] * t * .95], -1)
    warp = np.stack([fbm3(P * .8, 3, 40), 0 * t, fbm3(P * .8, 3, 60)], -1) * .13
    def dens(off=0.0): return fbm3(P + warp + off * np.array([SUN[0], 0, SUN[2]]), 7, 3) + .38 * fbm3(P * .35, 2, 90)
    n = dens(); cov = sm(-.12, .85, n); lit = np.clip(.60 + (n - dens(.20)) * .55, 0, 1)
    cc = np.array([.50, .57, .68]) * (1 - lit[..., None]) + np.array([1.0, .975, .93]) * lit[..., None]; cc = cc * (1.05 - .28 * sm(.9, 2.0, n)[..., None]) + mu ** 14 * .25
    k = (cov * sm(.015, .20, d[..., 1]))[..., None] * .96; c = c * (1 - k) + cc * k
    ci = sm(.35, 1.6, fbm3(np.stack([P[..., 0] * .5, P[..., 1], P[..., 2] * 2.1], -1), 5, 130))[..., None] * sm(.2, .6, d[..., 1])[..., None]; c = c + (1 - c) * ci * .20 * (1 - k)
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).resize((W, H), Image.BICUBIC).resize((3072, 1536), Image.LANCZOS).save(OUT + '/langit.jpg', quality=86)

# ---------------------------------------------------------------- matte painting (proyeksi kamera)
def matte():
    """Baris = lapis (0 dekat, 2 jauh); kolom = proyektor yang menghadap +X, +Z, -X, -Z dengan bidang pandang 90 derajat.
    Tinggi gambar = sudut tangen -0.16 … +0.34 dari mata proyektor."""
    W, H = 1024, 512; at = np.zeros((H * 3, W * 4, 4), 'float32'); T0, T1 = -.16, .34
    tx = ((np.arange(W) + .5) / W * 2 - 1); ty = T1 - (np.arange(H) + .5) / H * (T1 - T0)
    haze = np.array([.735, .815, .865])
    for L in range(3):
        for k in range(4):
            fw = [(1, 0), (0, 1), (-1, 0), (0, -1)][k]; rt = [(0, 1), (-1, 0), (0, -1), (1, 0)][k]
            dx = fw[0] + rt[0] * tx; dz = fw[1] + rt[1] * tx; l = np.hypot(dx, dz); dx, dz = dx / l, dz / l; north = -dz
            p = np.stack([dx * 3 + 7 + L * 4, 0 * dx + 3.3, dz * 3 + 7], -1)
            def rid(q, o=6, sd=200): return sum((1 - 2 * np.abs(np.tanh(g3(q * 2.1 ** j, sd + j) * .8))) * .5 ** j for j in range(o))
            base = [.030, .072, .118][L] ; amp = [.022, .040, .062][L]; mask = sm(-.75, .15, north + .35 * g3(p * .55, 77 + L))
            top = -.10 + mask * (.10 + base + amp * rid(p * [1.7, 1.2, 1.0][L], 7, 200 + L * 20)) ; top *= 1.0
            tanv = ty[:, None] * 1.0; hcos = 1 / l
            e = top[None] / hcos[None]                        # sudut tangen → bidang gambar proyektor
            dep = (e - tanv); a = sm(0, .0022, dep)
            q = np.stack([np.broadcast_to(dx * 9, (H, W)), np.broadcast_to(tanv * 34, (H, W)), np.broadcast_to(dz * 9, (H, W))], -1)
            n = fbm3(q * [2.4, 1.6, 1.1][L] + L * 3, 6, 300 + L); m = fbm3(np.stack([q[..., 0] * 2 + dep * 60, q[..., 1] * .25, q[..., 2] * 2 - dep * 40], -1), 5, 340)
            gx = np.gradient(blur(n * .6 + m, 1.5), axis=1); li = np.clip(.55 + gx * 7 + n * .07, .1, 1)[..., None]
            forest = np.array([.16, .25, .12]) * (1 + .35 * n[..., None]); rock = np.array([.44, .40, .37]) * (1 + .15 * n[..., None]); snow = np.array([.95, .96, 1.])
            hgt = (tanv * hcos[None]); r = sm([.05, .085, .10][L], [.09, .13, .15][L], hgt + n * .010)[..., None]; s = (sm([9, .150, .150][L], [10, .185, .185][L], hgt + n * .014 + gx * .1))[..., None]
            c = forest * (1 - r) + rock * r; c = c * (1 - s) + snow * s; c = c * (.42 + .85 * li) * np.array([1.05, 1, .95])
            hz = [.30, .52, .70][L] + (1 - [.30, .52, .70][L]) * (1 - sm(-.03, [.05, .08, .10][L], hgt)) * .9; hz = np.clip(hz, 0, 1)[..., None]; c = c * (1 - hz) + haze * hz
            y0, x0 = L * H, k * W; at[y0:y0 + H, x0:x0 + W, :3] = c; at[y0:y0 + H, x0:x0 + W, 3] = a
    Image.fromarray((np.clip(at, 0, 1) * 255).astype('uint8'), 'RGBA').save(OUT + '/gunung.webp', quality=80, method=6, exact=True)

# ---------------------------------------------------------------- sprite animation
def sprites():
    F = 128; Q = 4; at = Image.new('RGBA', (F * 8, F * 4)); N = F * Q
    yy, xx = np.mgrid[0:N, 0:N] / N - .5
    for f in range(8):
        t = f / 7; ph = f / 8
        im = Image.new('RGBA', (N, N), (235, 246, 255, 0)); d = ImageDraw.Draw(im); rs = np.random.default_rng(5)     # 0 percikan air (berulang)
        for k in range(150):
            q = (rs.uniform() + ph) % 1; a = rs.uniform(-1, 1); vx, vy = a * .44, rs.uniform(.55, .98); x = .5 + vx * q; y = .94 - (vy * q * 3.4 - 3.4 * vy * q * q); r = rs.uniform(2.0, 6.5) * (1 - .5 * q)
            al = int(225 * (1 - q * .6)); d.ellipse([x * N - r, y * N - r * 1.7, x * N + r, y * N + r * 1.7], fill=(236, 247, 255, al))
        at.paste(im.filter(ImageFilter.GaussianBlur(1.6)).resize((F, F), Image.LANCZOS), (f * F, 0))
        rr = np.hypot(xx, yy); p = np.stack([xx * 7 + 9, yy * 7 + 9 + t * 1.2, np.full_like(xx, 4 + t * 1.5)], -1); n = fbm3(p, 5, 500)   # 1 debu / asap
        a = np.clip(1 - rr / (.17 + .29 * t) + n * .30, 0, 1); a = sm(0, .8, a) * (1 - t) ** 1.1 * .85; sh = np.clip(.80 + n * .10 - yy * .25, 0, 1)
        im = np.stack([sh * 255, sh * 250, sh * 240, a * 255], -1).astype('uint8'); at.paste(Image.fromarray(im, 'RGBA').resize((F, F), Image.LANCZOS), (f * F, F))
        w = abs(math.cos(ph * math.tau / 2)) * .9 + .1; im = Image.new('RGBA', (N, N), (255, 255, 255, 0)); d = ImageDraw.Draw(im)      # 2 kupu-kupu
        for s in (-1, 1):
            for (l, wd, an, c) in ((.44, .17, -.75, 255), (.33, .14, .65, 215)):
                pts = [((x - .5) * w * s + .5, y) for x, y in leaf_poly(.5, .52, an, l, wd, 14)]; d.polygon([(x * N, y * N) for x, y in pts], fill=(c, c, c, 255), outline=(35, 28, 30, 255), width=9)
                x, y = .5 + s * w * math.cos(an) * l * .68, .52 + math.sin(an) * l * .68; d.ellipse([x * N - 17 * w, y * N - 17, x * N + 17 * w, y * N + 17], fill=(60, 45, 50, 255))
        d.ellipse([.48 * N, .32 * N, .52 * N, .74 * N], fill=(40, 30, 30, 255)); at.paste(im.resize((F, F), Image.LANCZOS), (f * F, 2 * F))
        an = ph * math.tau; im = Image.new('RGBA', (N, N), (255, 255, 255, 0)); d = ImageDraw.Draw(im); sq = .25 + .75 * abs(math.cos(an))   # 3 daun gugur
        pts = [((x - .5) * sq, (y - .5)) for x, y in leaf_poly(.12, .5, 0, .76, .2, 14)]; pts = [(x * math.cos(an) - y * math.sin(an) + .5, x * math.sin(an) + y * math.cos(an) + .5) for x, y in pts]
        g = int(170 + 70 * math.cos(an)); d.polygon([(x * N, y * N) for x, y in pts], fill=(g, g, int(g * .8), 255)); at.paste(im.resize((F, F), Image.LANCZOS), (f * F, 3 * F))
    at.save(OUT + '/sprite.webp', quality=88, method=6, exact=True)

if __name__ == '__main__':
    import sys
    from multiprocessing import Process
    todo = {'permukaan': surfaces, 'daun': cutouts, 'langit': sky, 'gunung': matte, 'sprite': sprites}
    os.makedirs(OUT, exist_ok=True); ps = [Process(target=f) for n, f in todo.items() if len(sys.argv) < 2 or n in sys.argv[1:]]
    [p.start() for p in ps]; [p.join() for p in ps]; sys.exit(any(p.exitcode for p in ps))
