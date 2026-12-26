"""
Membuat musik orkestra seram untuk trowongan (hanya perlu dijalankan bila musiknya ingin diubah).

    pip install numpy
    python3 dev/musik_trowongan.py        # butuh ffmpeg

Hasil: src/assets/trowongan.mp3 (orkestra, stereo) dan src/assets/trowongan-dekat.mp3 (lapisan saat hantu dekat, mono).
Semua instrumen disintesis; tidak memakai rekaman orang lain. Keduanya berputar tanpa putus: gema di ujung menyambung ke awal,
dan berkasnya diberi 1 detik tambahan di depan & belakang (PAD) agar jeda bawaan mp3 tidak terdengar.
Tidak ada hentakan mendadak: semua bunyi masuk perlahan.
"""
import subprocess, os
import numpy as np

SR, PAD = 44100, 1.0
rng = np.random.default_rng(13)
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets')
hz = lambda m: 440 * 2 ** ((np.asarray(m, float) - 69) / 12)
smooth = lambda x: x * x * (3 - 2 * x)


def peaks(f, *ps):  # lengkung resonansi: (frekuensi, lebar, kuat)
    return sum(g * np.exp(-0.5 * ((f - c) / w) ** 2) for c, w, g in ps)


BODY = {
    'violin': lambda f: (0.25 + peaks(f, (290, 60, .7), (470, 90, .8), (1050, 250, .6), (2600, 700, .9))) / (1 + (f / 4200) ** 4),
    'cello': lambda f: (0.3 + peaks(f, (110, 40, .9), (220, 60, .9), (420, 120, .6), (900, 300, .4))) / (1 + (f / 2300) ** 4),
    'brass': lambda f: (0.4 + peaks(f, (300, 150, .8), (620, 200, .8))) / (1 + (f / 1100) ** 3),
    'ah': lambda f: 0.02 + peaks(f, (760, 110, 1), (1180, 130, .6), (2850, 220, .28), (3500, 250, .15)),
    'oo': lambda f: 0.02 + peaks(f, (360, 90, 1), (720, 110, .5), (2500, 250, .08)),
}


def table(f0, body, tilt=1.0):
    n = max(1, int(min(9000, SR / 2.3) / f0))
    k = np.arange(1, n + 1)
    a = BODY[body](k * f0) / k ** tilt
    ph = rng.uniform(0, 2 * np.pi, n)
    s = np.zeros(2049, complex)
    s[k[k < 1024]] = (a * np.exp(1j * ph))[k < 1024]
    t = np.fft.irfft(s[:1025 * 1 + 1024], 4096)
    return t / np.sqrt(np.mean(t ** 2))


class Mix:
    def __init__(self, secs):
        self.n = int(secs * SR); self.dry = np.zeros((self.n, 2)); self.wet = np.zeros((self.n, 2))

    def add(self, sig, t, pan=0.0, vol=1.0, wet=0.5):
        """menulis melingkar: ekor nada di akhir menyambung ke awal"""
        i = (int(t * SR) + np.arange(len(sig))) % self.n
        lr = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * vol
        s = sig[:, None] * lr
        np.add.at(self.dry, i, s * (1 - wet)); np.add.at(self.wet, i, s * wet)

    def out(self, decay=4.2):
        """gema aula besar (konvolusi melingkar)"""
        n = self.n; t = np.arange(n) / SR
        o = self.dry.copy()
        for c in (0, 1):
            ir = rng.standard_normal(n) * 10 ** (-3 * t / decay) * smooth(np.clip(t / 0.05, 0, 1))
            F = np.fft.rfft(ir); f = np.fft.rfftfreq(n, 1 / SR)
            F *= 1 / (1 + (f / 2600) ** 2) * (f > 60)
            F /= np.sqrt(np.sum(np.fft.irfft(F, n) ** 2))
            o[:, c] += np.fft.irfft(np.fft.rfft(self.wet[:, c]) * F, n) * 1.5
        return o


def env(n, a, r):
    e = np.ones(n); a, r = int(a * SR), int(r * SR)
    e[:a] = smooth(np.linspace(0, 1, a)); e[-r:] *= smooth(np.linspace(1, 0, r))
    return e


def section(m, dur, body, voices=9, a=1.5, r=2.0, spread=9, vib=(5.2, 12), trem=0.0, slide=None, tilt=1.0, noise=0.02, swell=None):
    """sekelompok pemain memainkan satu nada; tiap pemain sedikit berbeda nada, getar, dan waktunya"""
    n = int(dur * SR); t = np.arange(n) / SR; o = np.zeros((n, 2))
    for v in range(voices):
        det = rng.normal(0, spread) / 100
        path = np.full(n, float(m)) if slide is None else m + (slide - m) * smooth(np.clip((t - rng.uniform(0, .5)) / (dur * rng.uniform(.75, .95)), 0, 1))
        w = np.interp(t, np.arange(0, dur + 1, .5), np.cumsum(rng.normal(0, .025, int(np.ceil((dur + 1) / .5)))))
        vr = vib[0] * rng.uniform(.88, 1.12)
        f = hz(path + det + w + vib[1] / 100 * np.sin(2 * np.pi * vr * t + rng.uniform(0, 6.3)) * smooth(np.clip(t / 1.2, 0, 1)))
        ph = np.cumsum(f) / SR + rng.uniform()
        tab = table(float(hz(max(m, slide or m))), body, tilt)
        x = (ph % 1) * 4096; i = x.astype(int)
        s = tab[i % 4096] * (1 - (x - i)) + tab[(i + 1) % 4096] * (x - i)
        if trem:  # gesekan cepat bolak-balik, tidak serempak
            tr = rng.uniform(9, 12.5); s *= 1 - trem * (0.5 + 0.5 * np.sin(2 * np.pi * tr * t + 2 * np.sin(2 * np.pi * .7 * t + v))) ** 1.5
        if noise: s = s + noise * np.convolve(rng.standard_normal(n), [1, -.6], 'same')
        p = rng.uniform(-.35, .35)
        o += s[:, None] * [np.cos((p + 1) * np.pi / 4), np.sin((p + 1) * np.pi / 4)]
    o *= env(n, a, r)[:, None] / np.sqrt(voices)
    if swell is not None: o *= np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(swell)), swell)[:, None]
    return o


def put(mx, st, t, vol, pan=0.0, wet=0.5):
    mx.add(st[:, 0], t, max(-1, pan - .45), vol, wet); mx.add(st[:, 1], t, min(1, pan + .45), vol, wet)


def drum(f=48, dur=2.2, a=0.012, noise=.12):
    n = int(dur * SR); t = np.arange(n) / SR
    s = sum(g * np.sin(2 * np.pi * f * k * t + 6 * np.exp(-t * 16)) * np.exp(-t * d) for k, g, d in ((1, 1, 2.2), (1.5, .45, 3.4), (1.99, .3, 4.2), (2.44, .16, 6)))
    lp = np.convolve(rng.standard_normal(n), np.ones(60) / 60, 'same') * np.exp(-t * 14)
    return (s + noise * 8 * lp) * np.minimum(1, t / a) * env(n, .001, .2)


def bell(m, dur=6, metal=False):
    n = int(dur * SR); t = np.arange(n) / SR; f = hz(m)
    ps = ((1, 1, .9), (2.76, .35, 1.6), (5.4, .12, 3)) if not metal else ((1, 1, .5), (1.47, .7, .6), (2.09, .6, .7), (2.56, .5, .9), (3.93, .25, 1.4))
    s = sum(g * np.sin(2 * np.pi * f * k * t + (.0 if not metal else 2.5 * np.sin(2 * np.pi * .35 * t + k))) * np.exp(-t * d) for k, g, d in ps)
    return s * env(n, .01 if not metal else 1.6, .5)


# ======================= ORKESTRA: 16 birama x 4 detik =======================
B = 4.0; L = 16 * B
mx = Mix(L)
# --- kontrabas & selo: nada dasar yang turun setengah-setengah
for bar, m, bars in ((0, 26, 4), (4, 27, 2), (6, 25, 2), (8, 26, 2), (10, 24, 2), (12, 23, 2), (14, 25, 2)):
    d = bars * B + 1.5
    put(mx, section(m + 12, d, 'cello', 6, 2.2, 2.6, 7, (4.4, 8)), bar * B, .085, .3, .4)
    put(mx, section(m, d, 'cello', 4, 2.2, 2.6, 6, (4, 6), tilt=.8), bar * B, .10, .15, .3)
# --- biola & biola alto: gugus nada berdempetan, tremolo, mengembang lalu surut
for bar, notes, bars, v in ((1, (62, 63, 65, 66), 3, .030), (4, (63, 64, 67, 69), 2.4, .036), (6, (61, 64, 65, 68), 2.4, .040),
                            (8, (74, 75, 77, 80), 2.4, .026), (10, (72, 73, 76, 78), 2.4, .030), (12, (71, 72, 75, 77, 78), 2.4, .036), (14, (73, 74, 76, 79, 80), 2, .036)):
    for k, m in enumerate(notes):
        put(mx, section(m, bars * B + 1.2, 'violin', 7, 2.8, 2.6, 13, trem=.75, swell=(.25, .6, 1, .75, .3)), bar * B + k * .22, v, -.5 + k * .3, .6)
# --- glissando: seluruh seksi biola merayap naik sangat pelan, lalu turun
for bar, a, z, d in ((5, 69, 81, 10.5), (5.3, 63, 76, 10), (11, 88, 74, 11), (11.4, 81, 70, 10.5), (13.2, 66, 79, 10)):
    put(mx, section(a, d, 'violin', 8, 3, 3, 16, (5.6, 16), trem=.35, slide=z, swell=(.1, .5, 1, .8, .2)), bar * B, .032, rng.uniform(-.5, .5), .68)
# --- paduan suara: "Dies irae" abad pertengahan, laki-laki rendah lalu perempuan
dies = ((65, 0), (64, 1), (65, 2), (62, 3), (64, 4), (60, 5), (62, 6))
for m, k in dies:
    d = 2.9 if k < 6 else 6
    for o, v, body in ((-12, .068, 'oo'), (-24, .042, 'oo')): put(mx, section(m + o, d, body, 9, .55, 1.1, 14, (4.8, 22), noise=.03), 1.5 * B + k * 2, v, -.2, .62)
    for o, v, body in ((0, .052, 'ah'), (7, .020, 'ah'), (-12, .046, 'ah')): put(mx, section(m + o, d, body, 10, .6, 1.2, 15, (5.3, 26), noise=.03), 9 * B + k * 2, v, .25 - o * .02, .68)
# bisikan "aah" sekon kecil yang melayang jauh di belakang
for bar, m in ((0, 74), (0.4, 75), (5.6, 79), (6, 80), (13.6, 81), (14, 82)):
    put(mx, section(m, 9, 'ah', 7, 3, 3.2, 12, (5.5, 30), noise=.05), bar * B, .020, rng.uniform(-.7, .7), .85)
# --- brass rendah: mengembang seperti napas raksasa
for bar, ns in ((3, (38, 45)), (7, (37, 43, 44)), (12, (35, 41, 42)), (15, (37, 43))):
    for m in ns: put(mx, section(m, 6.4, 'brass', 5, 3.2, 2.4, 8, (4, 4), tilt=.75, swell=(.1, .4, 1, .5, .1)), bar * B - 1, .062, -.35, .55)
# --- biola solo: ratapan
for t, m, d, s in ((16.5, 77, 2.6, None), (19, 76, 1.6, None), (20.5, 80, 3.4, None), (23.6, 79, 1.5, None), (25, 73, 4.2, None),
                   (48.5, 86, 2.6, None), (51, 85, 1.6, None), (52.5, 82, 2.2, 81), (54.6, 79, 1.8, None), (56.3, 76, 5, 73)):
    put(mx, section(m, d + .5, 'violin', 1, .35, .7, 3, (5.7, 32), slide=s, noise=.035), t, .046, -.25, .6)
# --- timpani & genderang besar: sayup, dan gulungan yang mengembang
for bar in range(16):
    mx.add(drum(43), bar * B, .1, .15 if bar % 4 == 0 else .085, .5)
    if bar % 2: mx.add(drum(43), bar * B + .62, .1, .06, .5)
for bar in (3, 7, 11, 15):
    for k in range(36): mx.add(drum(55, 1.2, .02, .06), bar * B + k * .105 + rng.uniform(0, .015), .25, .045 * smooth(k / 35) if k < 30 else .045 * (36 - k) / 6, .6)
# --- celesta & logam gesek (waterphone)
for t, m in ((2.5, 86), (3.3, 85), (4.6, 80), (18.4, 87), (19.2, 86), (20.6, 79), (33.5, 86), (34.3, 85), (35.4, 80), (36.6, 74), (57.5, 85), (58.4, 82), (59.6, 76)): mx.add(bell(m), t, rng.uniform(-.6, .6), .024, .7)
for t, m in ((9, 71), (22, 66), (30, 73), (43, 68), (60, 70)): mx.add(bell(m, 7, True), t, rng.uniform(-.8, .8), .022, .8)
main = mx.out()

# ======================= LAPISAN SAAT HANTU DEKAT: 16 detik =======================
nx = Mix(16)
step = .25
for k in range(64):  # selo & kontrabas menggesek cepat, setengah nada yang mengancam
    m = (38, 38, 39, 38, 38, 41, 39, 38)[k % 8] + (0, 0, 1, -1)[k // 16]
    ac = 1 if k % 4 == 0 else .66
    put(nx, section(m, .3, 'cello', 5, .02, .12, 9, tilt=.75, noise=.06), k * step, .13 * ac, .2, .3)
    put(nx, section(m + 12, .26, 'cello', 5, .02, .1, 9, tilt=.75, noise=.06), k * step, .075 * ac, -.1, .3)
for k in range(16):
    nx.add(drum(41, 1.4), k, 0, .26, .35); nx.add(drum(41, 1.2), k + .25, 0, .15, .35)
for bar, ns in enumerate(((74, 75, 80), (74, 75, 81), (75, 76, 82), (73, 74, 79))):
    for m in ns: put(nx, section(m, 5, 'violin', 7, 1, 1, 15, trem=.8), bar * 4, .034, 0, .55)
near = nx.out(2.4)


def save(x, name, peak, mono, kbps):
    x = x - x.mean(0)
    x = np.tanh(x / np.abs(x).max() * 1.15) / np.tanh(1.15) * peak
    if mono: x = x.mean(1, keepdims=True); x *= peak / np.abs(x).max()
    p = int(PAD * SR)
    x = np.concatenate([x[-p:], x, x[:p]])
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', str(x.shape[1]), '-i', '-', '-b:a', f'{kbps}k', '-map_metadata', '-1', os.path.join(OUT, name)],
                   input=(x * 32767).astype('<i2').tobytes(), check=True)


save(main, 'trowongan.mp3', .8, False, 112)
save(near, 'trowongan-dekat.mp3', .8, True, 80)
