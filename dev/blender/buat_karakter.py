"""
Membuat model karakter Wirdan-Game di Blender dan mengekspornya ke src/assets/models/*.glb

    pip install bpy numpy          # atau jalankan dari Blender:  blender -b -P buat_karakter.py
    python dev/blender/buat_karakter.py [wira sari budi] [--blend]
    # perkecil berkas (opsional, sekitar sepertiga ukuran):
    npx @gltf-transform/cli quantize wira.glb wira.glb --quantize-normal 8

Alur per pakaian: potongan (badan, lengan, tudung) -> disatukan dengan Voxel Remesh ->
dihaluskan -> diberi lipatan kain -> Decimate -> bobot tulang. Karena benar-benar satu
permukaan, tidak ada celah atau garis di bahu, siku, dan lutut.

Aturan yang dibaca game (src/engine/models.ts):
  * nama tulang : root hips spine head armL/R foreL/R thighL/R shinL/R hair bag, + ujung handL/R
  * nama material = slot warna: top, top-, trim, bottom, bottom-, shoes, sole (ikut Lemari),
    face_eyes / face_mouth (UV wajah), skin*, dan nama lain memakai warna materialnya
  * lengan boleh dalam pose A; game menghitung sendiri pose istirahatnya
Koordinat di skrip ini sama dengan game: +Y atas, +Z depan, satuan meter.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'assets', 'models'))
A = math.radians(38)                       # sudut lengan pose A
SY, EY, KY, HX, WRIST = 1.315, 1.07, 0.46, 0.09, 0.855
HC, HR = np.array([0, 1.63, .005]), np.array([.172, .226, .195])
F = math.pi / 2


# ------------------------------------------------------------------ alat bantu
def s01(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


def gauss(x, s):
    return np.exp(-(x * x) / (s * s))


def lin(c):
    c = c.lstrip('#')
    v = [int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in v]


def dark(c, k):
    v = [x * (1 - k) for x in lin(c)]
    f = lambda x: round(255 * (x * 12.92 if x <= .0031308 else 1.055 * x ** (1 / 2.4) - .055))
    return '#%02x%02x%02x' % tuple(f(x) for x in v)


def smooth(rows, sub):
    """Catmull-Rom pada daftar baris angka."""
    r = np.array(rows, float)
    out = []
    for i in range(len(r) - 1):
        a, b, c, d = r[max(0, i - 1)], r[i], r[i + 1], r[min(len(r) - 1, i + 2)]
        for k in range(sub):
            t = k / sub
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [r[-1]])


def sweep(rows, seg=20, sub=3, up=(0, 0, 1), pw=2.0, cap=True):
    """tabung: baris [x, y, z, setengah lebar, setengah tebal]; `up` tetap atau satu per baris"""
    r = smooth(rows, sub)
    r[:, 3:5] = np.maximum(r[:, 3:5], 4e-4)
    ups = np.array(up, float)
    ups = smooth(ups, sub) if ups.ndim == 2 else np.tile(ups, (len(r), 1))
    V, n = [], len(r)
    for j in range(n):
        t = r[min(n - 1, j + 1), :3] - r[max(0, j - 1), :3]
        t = t / (np.linalg.norm(t) or 1)
        side = np.cross(ups[j], t)
        side /= np.linalg.norm(side) or 1
        nn = np.cross(t, side)
        for i in range(seg):
            a = 2 * math.pi * i / seg
            c, s = math.cos(a), math.sin(a)
            V.append(r[j, :3] + side * math.copysign(abs(c) ** (2 / pw), c) * r[j, 3] + nn * math.copysign(abs(s) ** (2 / pw), s) * r[j, 4])
    Q = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(n - 1) for i in range(seg)]
    if cap:
        Q += [tuple(range(seg))[::-1], tuple((n - 1) * seg + i for i in range(seg))]
    return np.array(V), Q


def ball(c, r, nu=20, nv=12):
    return sweep([[c[0], c[1] + r[1] * math.sin(a), c[2], max(1e-3, r[0] * math.cos(a)), max(1e-3, r[2] * math.cos(a))] for a in np.linspace(-1.5, 1.5, nv)], nu, 1)


def profile(rows):
    r = np.array([list(x) + [0] * (4 - len(x)) for x in rows], float)
    d = smooth(r, 12)
    return lambda y: tuple(np.interp(y, d[:, 0], d[:, k]) for k in (1, 2, 3))


def on(pr, y, phi, off=0., pw=2.25):
    w, h, z = pr(y)
    s, c = math.sin(phi), math.cos(phi)
    return [math.copysign(abs(s) ** (2 / pw), s) * (w + off), y, z + math.copysign(abs(c) ** (2 / pw), c) * (h + off)]


def grid(fn, nu, nv):
    V = [fn(i / nu, j / nv) for j in range(nv + 1) for i in range(nu + 1)]
    Q = [(j * (nu + 1) + i, (j + 1) * (nu + 1) + i, (j + 1) * (nu + 1) + i + 1, j * (nu + 1) + i + 1) for j in range(nv) for i in range(nu)]
    return np.array(V), Q


def patch(pr, y0, y1, phi, off, nu=12, nv=14):
    """lembaran di permukaan badan; phi(v) -> (kiri, kanan)"""
    def f(u, v):
        a, b = phi(v)
        return on(pr, y1 + (y0 - y1) * v, a + (b - a) * u, off)
    return grid(f, nu, nv)


def rot_arm(V, side, sx, inv=False):
    """putar lengan lurus-ke-bawah menjadi pose A di sekitar sendi bahu"""
    a = A * side * (-1 if inv else 1)
    c, s = math.cos(a), math.sin(a)
    P = np.array(V, float) - [side * sx, SY, 0]
    Q = P.copy()
    Q[:, 0], Q[:, 1] = c * P[:, 0] - s * P[:, 1], s * P[:, 0] + c * P[:, 1]
    return Q + [side * sx, SY, 0]


# ------------------------------------------------------------------ objek Blender
B2G = lambda V: np.stack([V[:, 0], V[:, 2], -V[:, 1]], 1)   # Blender -> game
G2B = lambda V: np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)   # game -> Blender


def mesh_obj(name, parts):
    V, Q, o = [], [], 0
    for v, q in parts:
        V.append(v)
        Q += [tuple(i + o for i in f) for f in q]
        o += len(v)
    me = bpy.data.meshes.new(name)
    me.from_pydata(G2B(np.concatenate(V)).tolist(), [], Q)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def mod(ob, kind, **kw):
    m = ob.modifiers.new(kind, kind)
    for k, v in kw.items():
        setattr(m, k, v)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.modifier_apply(modifier=m.name)


def coords(ob):
    a = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get('co', a)
    return B2G(a.reshape(-1, 3))


def set_coords(ob, V):
    ob.data.vertices.foreach_set('co', G2B(V).ravel())
    ob.data.update()


def normals(ob):
    a = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get('normal', a)
    return B2G(a.reshape(-1, 3))


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def sculpt(name, parts, voxel, target, relax=6, folds=None, detail=False):
    """satukan potongan jadi satu permukaan halus dengan ±target segitiga"""
    ob = mesh_obj(name, parts)
    mod(ob, 'REMESH', mode='VOXEL', voxel_size=voxel, adaptivity=0)
    mod(ob, 'SMOOTH', factor=.6, iterations=relax)
    if folds:
        P, N = coords(ob), normals(ob)
        set_coords(ob, P + N * folds(P, N)[:, None])
        mod(ob, 'SMOOTH', factor=.5 if detail else .35, iterations=5 if detail else 1)
    P, N = coords(ob), normals(ob)
    mod(ob, 'DECIMATE', ratio=min(1, target / tris(ob)))
    if detail:
        ob['halus'] = 1
        DETAIL[ob.name] = (P, N)
    return ob


DETAIL = {}   # permukaan rapat sebelum Decimate: normalnya dipakai lagi supaya lipatan tetap halus


def fine_normals(ob):
    P, N = DETAIL.pop(ob.name)
    kd = KDTree(len(P))
    for i, p in enumerate(P):
        kd.insert(p, i)
    kd.balance()
    out, own = [], normals(ob)
    for p, o in zip(coords(ob), own):
        n = sum((N[i] / (d + .002) for _, i, d in kd.find_n(p, 5) if N[i] @ o > 0), o * 1e-3)
        out.append(n / np.linalg.norm(n))
    ob.data.normals_split_custom_set_from_vertices(G2B(np.array(out)).tolist())


def hug(ob, target, off):
    """tempelkan lembaran (saku, celemek, tali) ke permukaan baju"""
    mod(ob, 'SHRINKWRAP', target=target, wrap_method='NEAREST_SURFACEPOINT', wrap_mode='OUTSIDE_SURFACE', offset=off)


# ------------------------------------------------------------------ bobot tulang
def w_torso(P):
    y = P[:, 1]
    n, sp = s01((y - 1.405) / .07), s01((y - .89) / .13)
    return {'head': n, 'spine': (1 - n) * sp, 'hips': (1 - n) * (1 - sp)}


def w_top(sx, neck=True):
    def f(P):
        W = w_torso(P)
        if not neck:   # tudung tetap di bahu, hanya ikut menoleh sedikit
            W['spine'], W['head'] = W['spine'] + .9 * W['head'], .1 * W['head']
        for side, s in (('L', 1), ('R', -1)):
            Q = rot_arm(P, s, sx, True)
            along, rad = SY - Q[:, 1], np.hypot(Q[:, 0] - s * sx, Q[:, 2])
            m = s01((along + .012) / .115) * (rad < .115) * s01((P[:, 0] * s - sx + .06) / .06)
            e = s01((EY + .06 - Q[:, 1]) / .12)
            for k in ('head', 'spine', 'hips'):
                W[k] = W[k] * (1 - m)
            W['arm' + side], W['fore' + side] = m * (1 - e), m * e
        return W
    return f


def w_legs(P):
    x, y = P[:, 0], P[:, 1]
    out, bend = s01((.9 - y) / .13), s01((KY + .065 - y) / .13)
    l = s01((x + .022) / .044)
    return {'hips': 1 - out, 'thighL': out * (1 - bend) * l, 'shinL': out * bend * l, 'thighR': out * (1 - bend) * (1 - l), 'shinR': out * bend * (1 - l)}


def w_skirt(P):
    x, y = P[:, 0], P[:, 1]
    t, l, k = s01((.9 - y) / .22) * .92, s01((x + .13) / .26), s01((.5 - y) / .12) * .85
    return {'hips': 1 - t, 'thighL': t * l * (1 - k), 'thighR': t * (1 - l) * (1 - k), 'shinL': t * k * l, 'shinR': t * k * (1 - l)}


def w_hair(P):
    h = s01((1.7 - P[:, 1]) / .32) * s01((.1 - P[:, 2]) / .16)
    p = s01((P[:, 1] - 1.57) / .09) * (1 - h)   # tulang puff: ditekan saat memakai topi
    return {'head': 1 - h - p, 'hair': h, 'puff': p}


def w_drape(P):
    h = s01((P[:, 1] - 1.36) / .09)
    return {'head': h, 'spine': 1 - h}


def only(b):
    return lambda P: {b: np.ones(len(P))}


MATS = {}


def material(name, color, outline):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bs = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bs.inputs['Base Color'].default_value = (*lin(color), 1)
        bs.inputs['Roughness'].default_value = 1
        m['outline'] = outline
        MATS[name] = m
    return MATS[name]


class Char:
    def __init__(self, name, sx):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        MATS.clear()
        self.name, self.sx, self.obs = name, sx, []

    def add(self, ob, mat, color, weight, outline=1., relax=0):
        """beri material, bobot (dihaluskan lewat tetangga), dan normal halus"""
        ob.data.materials.clear()
        ob.data.materials.append(material(mat, color, outline))
        P = coords(ob)
        W = {k: np.asarray(v, float) for k, v in weight(P).items()}
        if relax:
            E = np.array([e.vertices[:] for e in ob.data.edges])
            deg = np.bincount(E.ravel(), minlength=len(P))[:, None].clip(1)
            M = np.stack(list(W.values()), 1)
            for _ in range(relax):
                acc = np.zeros_like(M)
                np.add.at(acc, E[:, 0], M[E[:, 1]])
                np.add.at(acc, E[:, 1], M[E[:, 0]])
                M = .5 * M + .5 * acc / deg
            W = dict(zip(W, M.T))
        for k, w in W.items():
            if w.max() < .004:
                continue
            g = ob.vertex_groups.new(name=k)
            for i in np.nonzero(w > .004)[0]:
                g.add([int(i)], float(w[i]), 'REPLACE')
        ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons))
        if ob.name in DETAIL:
            fine_normals(ob)
        self.obs.append(ob)
        return ob

    def sheet(self, name, geo, target, off, mat, color, weight, outline=0.):
        ob = mesh_obj(name, [geo])
        if target:
            hug(ob, target, off)
        # hadapkan ke luar badan
        P, N = coords(ob), normals(ob)
        if np.sum(N[:, 0] * P[:, 0] + N[:, 2] * P[:, 2]) < 0:
            ob.data.flip_normals()
        return self.add(ob, mat, color, weight, outline)

    def export(self):
        arm = bpy.data.objects.new('Rig', bpy.data.armatures.new('Rig'))
        bpy.context.scene.collection.objects.link(arm)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode='EDIT')
        J = {'root': (0, 0, 0), 'hips': (0, .86, 0), 'spine': (0, .94, 0), 'head': (0, 1.44, 0), 'hair': (0, 1.66, -.1), 'bag': (0, 1.33, -.1), 'puff': (0, 1.63, .005)}
        par = {'hips': 'root', 'spine': 'hips', 'head': 'spine', 'hair': 'head', 'bag': 'spine', 'puff': 'head'}
        for sd, s in (('L', 1), ('R', -1)):
            a = rot_arm([[s * self.sx, y, 0] for y in (SY, EY, .8)], s, self.sx)
            J.update({'arm' + sd: a[0], 'fore' + sd: a[1], 'hand' + sd: a[2], 'thigh' + sd: (s * HX, .84, 0), 'shin' + sd: (s * HX, KY, 0)})
            par.update({'arm' + sd: 'spine', 'fore' + sd: 'arm' + sd, 'hand' + sd: 'fore' + sd, 'thigh' + sd: 'hips', 'shin' + sd: 'thigh' + sd})
        E = arm.data.edit_bones
        for n, p in J.items():
            b = E.new(n)
            b.head = G2B(np.array([p], float))[0]
            b.tail = b.head + type(b.head)((0, 0, .06))
        for n, p in par.items():
            E[n].parent = E[p]
        bpy.ops.object.mode_set(mode='OBJECT')
        for ob in self.obs:
            ob.parent = arm
            ob.modifiers.new('Armature', 'ARMATURE').object = arm
        os.makedirs(OUT, exist_ok=True)
        fp = os.path.join(OUT, self.name + '.glb')
        bpy.ops.export_scene.gltf(filepath=fp, export_format='GLB', export_yup=True, export_animations=False, export_extras=True, export_skins=True,
                                  export_all_influences=False, export_morph=False, export_materials='EXPORT', export_def_bones=False)
        if '--blend' in sys.argv:
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, self.name + '.blend'))
        if '-v' in sys.argv:
            print(sorted(((tris(o), o.name) for o in self.obs), reverse=True)[:14])
        print(f'{self.name}: {sum(tris(o) for o in self.obs)} segitiga, {os.path.getsize(fp) / 1024:.0f} KB')


# ------------------------------------------------------------------ kepala & wajah
FACE_K, SPLIT = .42, -.545


def unit(phi, th):
    return np.array([-math.cos(phi) * math.sin(th), math.cos(th), math.sin(phi) * math.sin(th)])


# bentuk kepala: tabel ini harus sama dengan src/engine/head.ts
#        cos th  tinggi  lebar L / P  poros z  depan  belakang
HEAD = np.array([
    [-1.0, -.88, .7, .64, .34, .9, .8], [-.94, -.89, .8, .7, .29, 1.05, .78], [-.87, -.84, .84, .75, .23, 1.06, .76],
    [-.75, -.725, .89, .83, .15, 1.0, .74], [-.6, -.585, .93, .88, .08, .96, .78], [-.4, -.395, .96, .95, .03, .96, .9],
    [-.2, -.2, .99, .99, 0, .94, .98], [0, 0, 1, 1, 0, .94, 1.01], [.3, .3, 1, 1, 0, .985, 1.02], [.7, .7, 1, 1, 0, 1, 1.01], [1, 1, 1, 1, 0, 1, 1]])


def head_row(u):
    T, n = HEAD, len(HEAD)
    i = int(np.clip(np.searchsorted(T[:, 0], u, 'left') - 1, 0, n - 2))
    h = T[i + 1, 0] - T[i, 0]
    t = min(1, max(0, (u - T[i, 0]) / h))
    m = lambda j: (T[min(n - 1, j + 1)] - T[max(0, j - 1)]) / (T[min(n - 1, j + 1), 0] - T[max(0, j - 1), 0])
    return T[i] * (2 * t ** 3 - 3 * t * t + 1) + m(i) * h * (t ** 3 - 2 * t * t + t) + T[i + 1] * (3 * t * t - 2 * t ** 3) + m(i + 1) * h * (t ** 3 - t * t)


def head_unit(phi, th, male=True, relief=True):
    """titik kepala: tulang alis, rongga mata, pipi, hidung, bibir, dagu"""
    u, s, c = math.cos(th), math.sin(th), math.sin(phi)
    r = head_row(u)
    x, y, z = -math.cos(phi) * s * r[2 if male else 3], r[1], r[4] + s * c * (r[5] if c > 0 else r[6])
    if relief and c > 0:
        ax, k = abs(x), min(1, c * 2.5)
        z += k * (.035 * gauss(ax - .4, .26) * gauss(y - .17, .11) - .06 * gauss(ax - .37, .2) * gauss(y + .08, .13)
                  + .03 * gauss(ax - .52, .22) * gauss(y + .32, .17)
                  + (.2 if male else .17) * gauss(x, .075 + .05 * s01((-.1 - y) / .3)) * s01((.04 - y) / .43) * s01((y + .495) / .085)
                  + .045 * gauss(ax - .12, .06) * gauss(y + .405, .055)
                  + .014 * gauss(x, .2) * gauss(y + .605, .045) + .009 * gauss(x, .17) * gauss(y + .685, .04)
                  - .012 * gauss(x, .24) * gauss(y + .75, .035) + (.045 if male else .035) * gauss(x, .24) * gauss(y + .835, .06))
    return np.array([x, y, z])


def head_shape(phi, th, male=True, relief=True):
    return head_unit(phi, th, male, relief) * HR + HC


def theta_at(y):
    a, b = 0, math.acos(-.94)
    for _ in range(40):
        m = (a + b) / 2
        a, b = (m, b) if head_row(math.cos(m))[1] > y else (a, m)
    return (a + b) / 2


def fit(V):
    """topi & hiasan dibuat untuk kepala bundar lama: sesuaikan ke kepala oval"""
    return (np.asarray(V, float) - HC) * [.86, 1, .95] + HC


def add_head(c, skin, male=True, ears=True, flat=.72):
    ts, tb = theta_at(SPLIT), 2.74
    # baris theta: tepat jatuh di batas wajah (0.72, garis mata|mulut, tb); lebih rapat di hidung
    th = np.concatenate([np.linspace(.02, .72, 7), .72 + (ts - .72) * (1 - (1 - np.linspace(0, 1, 25)[1:]) ** 1.35), np.linspace(ts, tb, 15)[1:], np.linspace(tb, math.pi - .02, 5)[1:]])
    d = np.linspace(-1, 1, 37)
    front = F + 1.25 * np.sign(d) * np.abs(d) ** 1.45
    phi = np.concatenate([front, np.linspace(F + 1.25, F - 1.25 + 2 * math.pi, 17)[1:-1]])
    nu, nv = len(phi), len(th)
    V = np.array([head_shape(p, t, male) for t in th for p in phi])
    U = []
    for t in th:
        for p in phi:
            q = head_unit(p, t, male, False)
            U.append((.5 + q[0] * FACE_K, .5 + q[1] * FACE_K))
    parts = {'skin': [], 'face_eyes': [], 'face_mouth': []}
    for j in range(nv - 1):
        for i in range(nu):
            q = (j * nu + i, (j + 1) * nu + i, (j + 1) * nu + (i + 1) % nu, j * nu + (i + 1) % nu)
            m = (th[j] + th[j + 1]) / 2
            k = 'skin' if i >= 36 or m < .72 or m > tb else 'face_eyes' if m < ts else 'face_mouth'
            parts[k].append(q)
    allq = [q for v in parts.values() for q in v]
    ref = mesh_obj('ref', [(V, allq)])
    N = normals(ref)
    if np.sum(N * (V - HC)) < 0:
        N = -N
    # bayangan toon di wajah harus bersih: normal depan diratakan (sama dengan character.ts)
    E = (V - HC) / HR ** 2
    E /= np.linalg.norm(E, axis=1)[:, None]
    k = (flat * s01((E[:, 2] + .05) / .75))[:, None]
    N = N * (1 - k) + (E * [.5, 0, 0] + [0, .34, .9]) * k
    N /= np.linalg.norm(N, axis=1)[:, None]
    bpy.data.objects.remove(ref)
    for name, Q in parts.items():
        used = sorted({i for q in Q for i in q})
        idx = {v: i for i, v in enumerate(used)}
        ob = mesh_obj('kepala_' + name, [(V[used], [tuple(idx[i] for i in q) for q in Q])])
        if np.sum(normals(ob) * (coords(ob) - HC)) < 0:
            ob.data.flip_normals()
        if name != 'skin':
            uv = ob.data.uv_layers.new(name='UVMap')
            for lp in ob.data.loops:
                uv.data[lp.index].uv = U[used[lp.vertex_index]]
        c.add(ob, name, skin, only('head'), 1. if name == 'skin' else 0.)
        ob.data.normals_split_custom_set_from_vertices(G2B(N[used]).tolist())
    if ears:
        for s in (-1, 1):
            e = sculpt('telinga', [ball([0, 0, 0], [.012, .047, .031]), sweep([[.006, -.04, .008, .008, .006], [.013, -.02, -.022, .009, .007], [.015, .012, -.031, .009, .007], [.013, .042, -.014, .009, .007], [.008, .04, .014, .008, .006]], 8, 3, (1, 0, 0))], .004, 240, 3)
            P = coords(e)
            P = np.stack([P[:, 0] * s, P[:, 1], P[:, 2]], 1)
            a = s * .3
            P = np.stack([P[:, 0] * math.cos(a) + P[:, 2] * math.sin(a), P[:, 1] + P[:, 2] * .15, -P[:, 0] * math.sin(a) + P[:, 2] * math.cos(a)], 1)
            set_coords(e, P + [s * .174, 1.6, -.012])
            if s < 0:
                e.data.flip_normals()
            c.add(e, 'skin', skin, only('head'))


# ------------------------------------------------------------------ rambut
def head_dir(phi, th, r):
    return unit(phi, th) * r * HR + HC


def lock(a, b, w, r0=1.04, r1=1.1, thick=.42, bow=0., lift=.03, n=5, seg=6):
    rows, ups = [], []
    for i in range(n + 1):
        t = i / n
        p = head_dir(a[0] + (b[0] - a[0]) * t + bow * math.sin(math.pi * t), a[1] + (b[1] - a[1]) * t, r0 + (r1 - r0) * t + lift * math.sin(math.pi * t))
        k = w * min(1, .5 + t * 1.8) * (1 - t) ** .6 + .0008
        rows.append([*p, k, k * thick])
        ups.append((p - HC) / np.linalg.norm(p - HC))
    return sweep(rows, seg, 1, ups)


def add_hair(c, locks, color, shell=(.95, 1.5, 2.1), rad=1.045, own=.38):
    def edge(phi):
        f = abs((phi - F + 3 * math.pi) % (2 * math.pi) - math.pi) / math.pi
        fr, sd, bk = shell
        return fr + (sd - fr) * s01(f / .5) if f < .5 else sd + (bk - sd) * s01((f - .5) / .5)
    cap = grid(lambda u, v: head_dir(2 * math.pi * u, max(.01, v * edge(2 * math.pi * u)), rad), 40, 14)
    ob = mesh_obj('rambut', [cap] + locks)
    if np.sum(normals(ob) * (coords(ob) - HC)) < 0:
        ob.data.flip_normals()
    c.add(ob, 'hair', color, w_hair)
    c.hair = ob
    P, N = coords(ob), normals(ob)
    D = P - HC
    D /= np.linalg.norm(D, axis=1)[:, None]
    N = N * own + D * (1 - own)
    ob.data.normals_split_custom_set_from_vertices(G2B(N / np.linalg.norm(N, axis=1)[:, None]).tolist())


# ------------------------------------------------------------------ badan
MALE = [(.84, .158, .108), (.9, .16, .11), (.98, .157, .107, .002), (1.08, .168, .112, .004), (1.19, .186, .12, .006), (1.275, .19, .113, .002), (1.335, .176, .096, -.004), (1.378, .126, .076, -.008), (1.41, .064, .058, -.008), (1.45, .064, .062, -.006), (1.5, .076, .074, -.004)]
FEM = [(.84, .162, .114), (.9, .156, .11), (.98, .136, .098, .002), (1.06, .137, .099, .006), (1.17, .156, .12, .016), (1.25, .162, .113, .01), (1.325, .147, .088, -.002), (1.372, .095, .068, -.007), (1.408, .054, .05, -.008), (1.45, .054, .053, -.006), (1.5, .064, .064, -.004)]


def torso(pr, y0, y1, off, n=16):
    ys = np.linspace(y0, y1, n)
    return sweep([[0, y, pr(y)[2], pr(y)[0] + off, pr(y)[1] + off] for y in ys], 32, 1, pw=2.25)


def arm(side, sx, add, k=1., y1=WRIST):
    rows = [(SY + .024, .022, .026), (SY + .012, .043, .046), (SY - .02, .056, .059), (1.25, .056, .058), (1.17, .05, .051), (EY + .03, .046, .046), (EY - .02, .046, .047), (1., .046, .046), (.92, .04, .039), (.87, .036, .034), (y1, .034, .032)]
    V, Q = sweep([[side * sx, y, max(0, EY - y) * .05, (a + add) * k, (b + add) * k] for y, a, b in rows], 20, 3)
    return rot_arm(V, side, sx), Q


def traps(sx, k=1.):
    """garis bahu landai dari leher ke lengan"""
    return [sweep([[s * .03, 1.372, -.012, .03 * k, .05 * k], [s * sx * .55, 1.352, -.006, .036 * k, .055 * k], [s * sx * .92, 1.318, 0, .041 * k, .053 * k], [s * (sx + .026), 1.284, 0, .036 * k, .045 * k]], 16, 4) for s in (1, -1)]


def cloth_folds(sx, arm_amp=.0042, waist=.004):
    """lipatan kain: melingkar di siku & pergelangan, menumpuk di atas karet pinggang"""
    def f(P, N):
        d = np.zeros(len(P))
        for s in (1, -1):
            Q = rot_arm(P, s, sx, True)
            y, r = Q[:, 1], np.hypot(Q[:, 0] - s * sx, Q[:, 2])
            m = (r < .1) * (P[:, 0] * s > sx * .8)
            a = np.arctan2(Q[:, 2], (Q[:, 0] - s * sx) * s)
            inner = .55 + .45 * np.cos(a - 1.2)
            d += m * arm_amp * (np.sin(150 * y + 1.6 * np.sin(a)) * gauss(y - EY, .06) * inner + .8 * np.sin(170 * y + 1.2 * np.cos(a)) * gauss(y - .915, .035))
        a = np.arctan2(P[:, 0], P[:, 2])
        d += waist * (np.abs(P[:, 0]) < .23) * np.sin(118 * P[:, 1] + 2.2 * np.sin(2 * a) + a) * gauss(P[:, 1] - .955, .04)
        d += waist * .8 * np.sin(95 * (P[:, 1] + .55 * np.abs(P[:, 0])) + 1) * gauss(P[:, 1] - 1.2, .05) * gauss(np.abs(P[:, 0]) - .15, .04)
        return d
    return f


def pants_folds(P, N):
    s = np.sign(P[:, 0])
    a = np.arctan2(P[:, 0] - s * HX, P[:, 2])
    y = P[:, 1]
    return .0042 * np.sin(130 * y + 1.5 * np.cos(a)) * gauss(y - KY, .05) * (.4 + .6 * (P[:, 2] < 0)) + .005 * np.sin(150 * y + 1.8 * np.sin(a + 1)) * gauss(y - .21, .055) + .003 * np.sin(80 * (y + np.abs(P[:, 0])) + 1) * gauss(y - .75, .04)


def add_hands(c, skin, k=1.):
    for s, sd in ((1, 'L'), (-1, 'R')):
        q = 1.02 * k
        H = lambda x, y, z: [s * c.sx + s * x * q, .858 + y * q, .011 + z * q]
        P = [sweep([[*H(0, .03, 0), .024 * q, .024 * q], [*H(0, -.012, .001), .0195 * q, .028 * q], [*H(-.002, -.042, .002), .0175 * q, .0345 * q], [*H(-.004, -.068, .002), .0135 * q, .031 * q]], 16, 3)]
        for z, l in ((.0265, .051), (.009, .058), (-.0085, .055), (-.0252, .043)):
            P.append(sweep([[*H(-.003, -.055, z * .95), .0095 * q, .0085 * q], [*H(-.006, -.066 - l * .4, z), .009 * q, .0082 * q], [*H(-.014, -.066 - l * .82, z * .98), .008 * q, .0074 * q], [*H(-.02, -.066 - l, z * .96), .0035 * q, .0035 * q]], 10, 3))
        P.append(sweep([[*H(0, -.008, .016), .012 * q, .012 * q], [*H(-.01, -.032, .038), .011 * q, .0112 * q], [*H(-.018, -.056, .0465), .0092 * q, .0095 * q], [*H(-.022, -.072, .046), .004 * q, .004 * q]], 10, 3))
        ob = sculpt('tangan' + sd, [(rot_arm(v, s, c.sx), f) for v, f in P], .0034, 520, 2)
        c.add(ob, 'skin', skin, only('fore' + sd))


def cuffs(c, k, add, color, mat='top-'):
    for s, sd in ((1, 'L'), (-1, 'R')):
        w = (.034 + add) * k
        V, Q = sweep([[s * c.sx, y, .01, w + a, w + a - .001] for y, a in ((.896, -.004), (.892, .004), (.878, .0055), (.862, .0055), (.852, .003), (.849, -.008))], 24, 1)
        c.add(mesh_obj('manset' + sd, [(rot_arm(V, s, c.sx), Q)]), mat, color, only('fore' + sd), 0.)


def add_shoes(c, shoe, hightop, k=.93):
    for s, sd in ((1, 'L'), (-1, 'R')):
        x = s * HX * .93
        cx = lambda z: x + s * .012 * max(0, z / .16)
        top = .13 if hightop else .1
        last = [(-.072, .02, top * .6), (-.062, .036, top * .84), (-.03, .046, top), (.02, .0495, top * .9), (.065, .0525, .078), (.11, .053, .064), (.146, .044, .054), (.166, .026, .04)]
        body = [sweep([[cx(z), .018 + h / 2, z * k, w, h / 2] for z, w, h in last], 20, 3, (0, 1, 0), 2.4)]
        if hightop:
            body.append(sweep([[x, .07, -.012, .044, .054], [x, .12, -.014, .046, .053], [x, .16, -.015, .049, .055], [x, .172, -.015, .046, .051]], 24, 2))
        body.append(sweep([[cx(.1), .06, .1 * k, .024, .012], [cx(.06), .095, .06 * k, .023, .013], [x, .14 if hightop else .115, .034, .024, .012]], 12, 3, (0, 1, .6)))   # lidah
        c.add(sculpt('sepatu' + sd, body, .0052, 640, 3), 'shoes', shoe, only('shin' + sd))
        sole = [(z * 1.02 * k, w + .0045) for z, w, _ in last]
        rows = [[cx(sole[0][0]), .014, sole[0][0] - .004, .012, .011]] + [[cx(z), .0145, z, w, .0155] for z, w in sole] + [[cx(sole[-1][0]), .0135, sole[-1][0] + .006, .014, .011]]
        c.add(mesh_obj('sol' + sd, [sweep(rows, 12, 1, (0, 1, 0), 4)]), 'sole', '#f6f3ea', only('shin' + sd), 0.)
        lac = [sweep([[cx(.05) - .026, .096 - i * .0125 + (.024 if hightop else 0), (.036 + i * .021) * k, .0036, .003], [cx(.05), .108 - i * .0125 + (.024 if hightop else 0), (.042 + i * .021) * k, .0036, .003], [cx(.05) + .026, .096 - i * .0125 + (.024 if hightop else 0), (.036 + i * .021) * k, .0036, .003]], 5, 2, (0, 1, .5)) for i in range(4)]
        c.add(mesh_obj('tali' + sd, lac), 'lace', '#f6f3ea', only('shin' + sd), 0.)


def add_legs(c, color, wd=1., cuffed=False):
    g = 1 + (wd - 1) * .6
    rows = [(.86, .08, .088, 0), (.8, .085, .09, 0), (.7, .08, .087, .002), (.58, .073, .078, .004), (.49, .067, .071, .005), (.43, .065, .069, .002), (.34, .065, .07, -.006), (.25, .063, .067, -.008)]
    rows += [(.2, .057, .06, -.006), (.17, .048, .051, -.004)] if cuffed else [(.15, .06, .065, -.003), (.1, .061, .068, .003), (.088, .059, .066, .004)]
    P = [sweep([[0, .74, 0, .06 * g, .07 * g], [0, .765, -.002, .125 * g, .1 * g], [0, .8, -.006, .154 * g, .11 * g], [0, .86, -.004, .155 * g, .108 * g], [0, .92, 0, .145 * g, .1 * g], [0, .95, 0, .137 * g, .093 * g]], 32, 3, pw=2.2)]
    for s in (1, -1):
        P.append(sweep([[s * HX * (.9 + .1 * min(1, y / .8)), y, z, a * g, b * g] for y, a, b, z in rows], 24, 3))
    c.add(sculpt('celana', P, .009, 2000, 5, pants_folds), 'bottom', color, w_legs, relax=3)
    if cuffed:
        for s, sd in ((1, 'L'), (-1, 'R')):
            x = s * HX * .925
            c.add(mesh_obj('karet' + sd, [sweep([[x, y, -.005, .047 + a, .05 + a] for y, a in ((.205, -.004), (.2, .003), (.18, .005), (.158, .004), (.15, .001), (.146, -.012))], 24, 1)]), 'bottom-', dark(color, .14), only('shin' + sd), 0.)
            c.add(mesh_obj('kaki' + sd, [sweep([[x, y, -.006, .037, .04] for y in (.2, .16, .12, .08)], 14, 1)]), 'sock', '#1c1c22', only('shin' + sd), 0.)


# ------------------------------------------------------------------ WIRA
def ribs(rows, n, seg_per=2, amp=.0016, **kw):
    """karet rajut: tabung dengan alur tegak"""
    V, Q = sweep(rows, n * seg_per, 1, **kw)
    k = n * seg_per
    c = np.array(rows)[:, None, :3].repeat(k, 1).reshape(-1, 3)
    d = V - c
    d /= np.linalg.norm(d, axis=1)[:, None].clip(1e-6)
    return V + d * (amp * np.where(np.arange(len(V)) % k % seg_per == 0, 1, -1))[:, None], Q


def crease(P, seed, scale, warp=.35):
    """lipatan kain tak beraturan: punggung tajam, lembah lebar (0..1)"""
    q = P * scale * .62
    w = warp * np.stack([np.sin(q[:, 1] * 1.3 + seed), np.sin(q[:, 2] * 1.7 + seed * 2), np.sin(q[:, 0] * 1.1 + seed * 3)], 1)
    q = q + w
    v = np.sin(q[:, 1] * 2.1 + .8 * np.sin(q[:, 0] * 1.3 + seed) + .6 * q[:, 2]) * .6 + np.sin(q[:, 1] * 3.7 - 1.1 * q[:, 0] + seed) * .4
    return (1 - np.abs(v)) ** 2


def baggy(c, color):
    """celana jogger panjang: longgar di paha, menumpuk di atas karet pergelangan kaki"""
    rows = [(.87, .09, .1, .082, 0), (.78, .103, .114, .099, 0), (.68, .098, .111, .11, .002), (.57, .086, .1, .113, .007), (.48, .079, .094, .114, .009), (.4, .081, .095, .114, .001), (.35, .086, .1, .112, -.004), (.312, .078, .09, .109, -.006), (.292, .062, .068, .105, -.006), (.28, .05, .055, .105, -.006)]
    P = [sweep([[0, .69, 0, .05, .06], [0, .715, -.002, .125, .1], [0, .77, -.006, .176, .12], [0, .85, -.004, .178, .121], [0, .92, 0, .165, .113], [0, .95, 0, .15, .1]], 32, 3, pw=2.2)]
    for s in (1, -1):
        P.append(sweep([[s * x, y, z, a, b] for y, a, b, x, z in rows], 28, 3))

    def folds(P, N):
        s = np.sign(P[:, 0])
        a, y = np.arctan2(P[:, 0] - s * .11, P[:, 2]), P[:, 1]
        M = np.stack([P[:, 0] * s + .7 * (s > 0), y, P[:, 2]], 1)
        d = .017 * crease(M, 1.3, 46) * gauss(y - .345, .06)                                          # menumpuk di atas karet
        d += .014 * crease(M, 4.1, 34) * gauss(y - .5, .08) * (.4 + .6 * (P[:, 2] < .02))              # belakang lutut
        d += .012 * crease(M @ np.array([[1, .5, 0], [-.5, 1, 0], [0, 0, 1]]), 2.2, 22) * gauss(y - .72, .09)   # tarikan selangkangan
        d += .0035 * np.sin(44 * np.arctan2(P[:, 0], P[:, 2])) * gauss(y - .875, .03)                 # kerut karet pinggang
        d -= .004 * gauss(np.abs(np.abs(a) - 1.57), .05) * (y > .33) * (y < .8) * (P[:, 0] * s > .1)  # jahitan samping
        return d - .003
    c.add(sculpt('celana', P, .0075, 3000, 3, folds, True), 'bottom', color, w_legs, relax=3)
    for s, sd in ((1, 'L'), (-1, 'R')):
        x, sh = s * .105, only('shin' + sd)
        c.add(mesh_obj('karet' + sd, [ribs([[x, y, -.007, .05 + a, .055 + a] for y, a in ((.31, -.006), (.303, .003), (.285, .006), (.255, .005), (.243, .002), (.239, -.014))], 24)]), 'bottom-', dark(color, .1), sh, .7)
        c.add(mesh_obj('betis' + sd, [sweep([[x, y, -.01, r, r * 1.1] for y, r in ((.27, .04), (.24, .039), (.215, .038), (.2, .037))], 20, 2)]), 'skin', '#eec39a', sh)
        c.add(mesh_obj('kaus_kaki' + sd, [ribs([[x, y, z, r, r * 1.1] for y, r, z in ((.232, .034, -.01), (.23, .042, -.01), (.215, .043, -.011), (.19, .043, -.013), (.16, .044, -.016))], 18, amp=.0009)]), 'sock', '#1c1c22', sh, .7)


def sneakers(c, color):
    """kets tinggi yang tebal: sol berlapis, kerah empuk, tali lengan, panel hitam, ujung berlubang"""
    for s, sd in ((1, 'L'), (-1, 'R')):
        x, sh, blk = s * .105, only('shin' + sd), '#1c1c22'
        cx = lambda z: x + s * .02 * max(0, z / .18)
        last = [(-.094, .03, .09), (-.083, .047, .125), (-.045, .056, .148), (.01, .059, .14), (.06, .0625, .112), (.11, .066, .09), (.155, .062, .078), (.188, .045, .062), (.2, .026, .04)]
        # tumit tegak dan bagian bawah badan sepatu masuk ke dalam sol: tidak ada celah di belakang
        body = [sweep([[cx(z), .03 + h / 2, z, w, h / 2] for z, w, h in last[2:]], 24, 3, (0, 1, 0), 2.5),
                sweep([[x, y, -.034, w, d] for y, w, d in ((.018, .054, .068), (.05, .057, .071), (.09, .057, .07), (.13, .055, .066), (.16, .053, .062))], 28, 2, pw=2.3),
                sweep([[x, .1, -.018, .052, .068], [x, .15, -.02, .054, .064], [x, .178, -.022, .0605, .069], [x, .196, -.022, .0605, .069], [x, .206, -.022, .053, .061]], 28, 3)]
        shoe = c.add(sculpt('sepatu' + sd, body, .0046, 950, 4, None, True), 'shoes', color, sh)
        tongue = [[cx(.085), .118, .082, .028, .011], [cx(.06), .15, .062, .031, .012], [x, .19, .05, .034, .012], [x, .232, .054, .035, .0115], [x, .24, .055, .03, .008]]
        c.add(mesh_obj('lidah' + sd, [sweep(tongue, 12, 2, (0, .5, 1), 3)]), 'shoes', color, sh)
        c.add(mesh_obj('merek' + sd, [sweep([[x, .19, .0615, .021, .003], [x, .222, .066, .021, .003]], 8, 1, (0, 0, 1), 6)]), 'stripe', blk, sh, 0.)

        def panel(name, f, nu, nv, mat, col, off, ink=0.):
            V, Q = grid(f, nu, nv)
            ob = mesh_obj(name, [(V, Q)])
            hug(ob, shoe, off)
            P, N = coords(ob), normals(ob)
            if np.sum(N * (P - [x, .08, .02])) < 0:
                ob.data.flip_normals()
            c.add(ob, mat, col, sh, ink)
        # tumit hitam
        def heel(u, v):
            a = (u - .5) * 2 * 1.75
            return [x + .075 * math.sin(a), .052 + v * (.085 - .035 * abs(u - .5) * 2), -.02 - .095 * math.cos(a)]
        panel('tumit' + sd, heel, 26, 8, 'stripe', blk, .0075)
        for e in (-1, 1):
            # dua garis miring di samping, panel ujung kaki
            for z0, w in ((.012, .026), (.06, .02)):
                panel('garis', lambda u, v: [cx(z0) + e * .085, .04 + v * .078, z0 + u * w + (.5 - v) * .036], 2, 6, 'stripe', blk, .004)
        # jahitan luar: garis tipis di atas ujung kaki & kerah hitam empuk
        c.add(mesh_obj('kerah' + sd, [sweep([[x + .054 * math.sin(q), .2 + .004 * math.cos(q), -.022 + .061 * math.cos(q), .0085, .0085] for q in np.linspace(0, 2 * math.pi, 29)], 8, 1, (0, 1, 0), cap=False)]), 'stripe', blk, sh, 0.)
        # sol tebal + alur
        so = [(-.112, .026), (-.108, .04), (-.092, .056), (-.05, .0635)] + [(z * 1.035 - .002, w + .0085) for z, w, _ in last[3:]] + [(.216, .014)]
        c.add(mesh_obj('sol' + sd, [sweep([[cx(z), .021 + .006 * max(0, (z - .12) / .1) ** 2, z, w, .021] for z, w in so], 14, 1, (0, 1, 0), 5)]), 'sole', '#f6f3ea', sh, .6)
        c.add(mesh_obj('alur' + sd, [sweep([[cx(z), .0135, z, w + .0012, .0022] for z, w in so], 6, 1, (0, 1, 0), 5)]), 'groove', '#a79f8d', sh, 0.)
        lac = []
        for i in range(6):
            z = .062 + i * .0142
            y = .034 + np.interp(z, [r[0] for r in last], [r[2] for r in last])
            for e in (-1, 1):
                lac.append(sweep([[cx(z) - e * .036, y - .013, z - .008, .0052, .0034], [cx(z), y + .005, z + .001, .0052, .0034], [cx(z) + e * .036, y - .015, z + .01, .0052, .0034]], 5, 1, (0, 1, .5), 2.6))
        # simpul pita di atas lidah
        for e in (-1, 1):
            lac.append(sweep([[x, .196, .069, .005, .004], [x + e * .02, .204, .078, .006, .0036], [x + e * .036, .194, .077, .006, .0036], [x + e * .024, .184, .074, .005, .0034], [x, .194, .07, .004, .003]], 5, 1, (0, .3, 1), 2.6))
            lac.append(sweep([[x, .195, .07, .0045, .0034], [x + e * .014, .178, .079, .0045, .0034], [x + e * .023, .155, .083, .0042, .0032]], 5, 1, (0, .3, 1), 2.6))
        ob = mesh_obj('tali' + sd, lac)
        c.add(ob, 'lace', blk, sh, 0.)
        # lubang udara di ujung sepatu
        for b in range(3):
            for a in (-1.5, -.5, .5, 1.5) if b % 2 else (-1, 0, 1):
                panel('lubang', lambda u, v: [cx(.15) + a * .0135 + (u - .5) * .0062, .16, .17 + b * .0115 + (v - .5) * .0062], 1, 1, 'stripe', blk, .002)


def hairline(d):
    """batas ujung rambut (theta) menurut sudut dari depan 0..pi"""
    return float(np.interp(d, [0, .45, .8, 1.05, 1.3, 1.6, 2., 2.5, math.pi], [1.5, 1.53, 1.6, 1.86, 1.98, 1.98, 2.18, 2.4, 2.46]))


def tuft(p0, t0, p1, t1, w, puff, tip, thick=.36, curl=0., n=5, seg=5):
    """satu jumput: keluar dari akar, mengembang, lalu meruncing ke ujung"""
    rows, ups = [], []
    for i in range(n + 1):
        t = i / n
        r = 1.07 + (puff - 1.07) * math.sin(math.pi * min(1, t * 1.15) * .5) * (1 - t ** 3) + (tip - 1.07) * t ** 3
        p = head_dir(p0 + (p1 - p0) * t ** .85 + curl * math.sin(math.pi * t), t0 + (t1 - t0) * t, r)
        k = w * min(1, .42 + t * 2.2) * (1 - t ** 2.2) ** .75 + .0006
        rows.append([*p, k, k * thick])
        ups.append((p - HC) / np.linalg.norm(p - HC))
    return sweep(rows, seg, 1, ups)


def shaggy(c, color):
    """rambut lebat berlapis dari pusar di ubun-ubun; poni jatuh sampai alis"""
    L, rnd = [], np.random.default_rng(11)
    u = lambda a, b: float(rnd.uniform(a, b))
    # tiap lapis: (jumlah, akar, panjang relatif, lebar, kembang, ujung)
    for n, t0, k0, k1, w, puff, tip in [(38, .75, .95, 1.03, .032, 1.13, 1.05), (32, .5, .74, .97, .037, 1.19, 1.15), (26, .3, .5, .78, .041, 1.225, 1.23), (18, .1, .34, .56, .043, 1.235, 1.24), (9, .03, .22, .36, .04, 1.235, 1.225)]:
        for i in range(n):
            d = (i + u(-.35, .35)) / n * 2 * math.pi - math.pi       # sudut dari depan
            end = d + .16 + .13 * math.sin(d * 5 + n) + u(-.1, .1)     # pusar searah, menggumpal
            e = abs((end + math.pi) % (2 * math.pi) - math.pi)
            t1 = hairline(e) * u(k0, k1)
            side = .75 < e < 2.1
            flick = u(.02, .13) if side and t0 < .6 else u(-.02, .03)
            L.append(tuft(F + d, t0 * u(.8, 1.15), F + end, t1, w * u(.75, 1.25), puff * u(.985, 1.015) - (.03 if e > 2 else 0), tip + flick - (.05 if e > 2.2 else 0), .4, u(-.08, .08)))
    # poni: jumput besar menyapu dari belahan di kiri, panjangnya tidak rata
    for d, dd, t1, w in [(-1.0, -.12, 1.72, .031), (-.78, -.16, 1.5, .036), (-.6, -.2, 1.62, .03), (-.4, -.18, 1.42, .038), (-.24, -.2, 1.56, .03), (-.05, -.16, 1.69, .03), (.1, .06, 1.44, .034), (.24, .16, 1.62, .034), (.42, .2, 1.46, .038), (.62, .2, 1.57, .034), (.8, .16, 1.47, .035), (1.0, .1, 1.74, .032)]:
        L.append(tuft(F + d * .6, .22, F + d + dd, t1, w, 1.22, 1.12 + u(0, .05), .42, .09 * (1 if dd > 0 else -1), 6))
        L.append(tuft(F + d * .7 + .05, .5, F + d + dd + u(.05, .16), t1 - u(-.05, .16), w * .45, 1.215, 1.16, .4, .05, 5))
    # cambang di depan telinga
    for s in (-1, 1):
        for d, t1, w in ((1.12, 2.03, .02), (1.28, 1.98, .024), (1.5, 2.02, .027)):
            L.append(tuft(F + s * d * .95, .8, F + s * d, t1, w, 1.13, 1.07, .4))
    # helai lepas yang mencuat
    for d, t0, dd, t1, tip, w in [(-1.5, .5, -.1, 1.05, 1.42, .02), (-1.25, .75, .1, 1.35, 1.38, .018), (1.45, .5, .12, 1.02, 1.4, .019), (1.2, .8, .05, 1.4, 1.36, .017), (-.5, .1, -.5, .5, 1.33, .02), (.6, .1, .5, .48, 1.33, .02), (2.4, .2, .3, .7, 1.33, .02), (-2.2, .3, -.2, .8, 1.34, .02), (1.9, .9, .1, 1.5, 1.33, .018), (-1.9, .95, -.1, 1.55, 1.34, .018)]:
        L.append(tuft(F + d, t0, F + d + dd, t1, w, 1.24, tip, .45, 0, 4))
    add_hair(c, L, color, (1.0, 1.62, 2.4), 1.075, .62)


HOODIE = [(.89, .172, .126), (.93, .192, .142), (.965, .213, .161, .002), (1.02, .211, .157, .002), (1.09, .206, .153, .004), (1.19, .208, .154, .006), (1.275, .208, .143, .002), (1.335, .182, .118, -.004), (1.378, .13, .092, -.008), (1.4, .1, .08, -.008)]


def wira():
    c = Char('wira', .2)
    skin, top, trim, bottom = '#eec39a', '#ee6a24', '#f1ece0', '#29282d'
    add_head(c, skin, flat=.5)
    pr, ph = profile(MALE), profile(HOODIE)
    c.add(mesh_obj('leher', [sweep([[0, y, pr(y)[2], pr(y)[0] - .002, pr(y)[1] - .002] for y in (1.34, 1.37, 1.4, 1.43, 1.47, 1.5)], 24, 2)]), 'skin', skin, w_torso)
    shaggy(c, '#17141a')
    # hoodie tebal: badan + lengan gembung
    def sleeve(side):
        rows = [(SY + .022, .024, .032), (SY + .01, .046, .058), (SY - .025, .066, .077), (1.24, .073, .08), (1.16, .071, .075), (EY + .02, .067, .071), (1.0, .069, .072), (.94, .072, .073), (.905, .061, .061), (.885, .046, .045)]
        V, Q = sweep([[side * c.sx, y, max(0, EY - y) * .05, a, b] for y, a, b in rows], 24, 3)
        return rot_arm(V, side, c.sx), Q
    body = [sweep([[0, y, ph(y)[2], ph(y)[0], ph(y)[1]] for y in np.linspace(.915, 1.4, 18)], 36, 1, pw=2.3), sleeve(1), sleeve(-1)] + traps(c.sx, 1.15)
    base = cloth_folds(c.sx, .003, .002)

    def drape(P, N):
        d = base(P, N) - .003
        x, y = P[:, 0], P[:, 1]
        trunk = np.abs(x) < .2
        d += .024 * crease(P, .7, 30) * gauss(y - .985, .055) * trunk                                        # menumpuk di atas karet
        d += .017 * crease(P @ np.array([[1, .8, 0], [0, 1, 0], [0, 0, 1]]), 2.9, 20) * gauss(y - 1.17, .09) * s01((np.abs(x) - .07) / .08) * trunk   # tarikan ketiak
        for s in (1, -1):
            Q = rot_arm(P, s, c.sx, True)
            m = (np.hypot(Q[:, 0] - s * c.sx, Q[:, 2]) < .11) * (x * s > c.sx * .85)
            d += m * (.016 * crease(Q, 1.9 + s, 36) * gauss(Q[:, 1] - EY, .075) + .019 * crease(Q, 5 + s, 44) * gauss(Q[:, 1] - .935, .04) + .008 * crease(Q, 3 + s, 26) * gauss(Q[:, 1] - 1.2, .05))
        return d
    hoodie = c.add(sculpt('hoodie', body, .0075, 4100, 4, drape, True), 'top', top, w_top(c.sx, False), relax=4)
    # kaus putih di bukaan V
    c.sheet('kaus', patch(ph, 1.3, 1.412, lambda v: (-.62 * (1 - v) - .01, .62 * (1 - v) + .01), .03, 12, 10), hoodie, .021, 'shirt', '#fbf8f1', w_top(c.sx, False))
    c.add(mesh_obj('kerah_kaus', [sweep([[.09 * math.sin(q), 1.398 - .012 * math.cos(q), -.004 + .094 * math.cos(q), .021, .027] for q in np.linspace(0, 2 * math.pi, 25)], 10, 1, (0, 1, 0), cap=False)]), 'shirt', '#fbf8f1', only('spine'), .5)
    # tudung besar: bibir berdiri di sekeliling leher, kantung menggantung di punggung
    rim = [[0, 1.292, .15, .014, .014], [-.045, 1.335, .128, .026, .024], [-.1, 1.39, .078, .034, .03], [-.13, 1.44, 0, .038, .032], [-.105, 1.468, -.085, .044, .036], [0, 1.468, -.135, .05, .04]]
    rim = rim + [[-x, y, z, w, h] for x, y, z, w, h in rim[-2::-1]]
    ups = [[x * .2, 1, .35 if z > .05 else 0] for x, y, z, w, h in rim]
    hang = [sweep([[0, 1.24, -.165, .03, .02], [0, 1.27, -.178, .1, .04], [0, 1.34, -.175, .142, .062], [0, 1.41, -.15, .14, .066], [0, 1.465, -.13, .1, .045], [0, 1.48, -.125, .06, .025]], 28, 4)]
    side = [sweep([[s * .1, 1.36, .07, .02, .03], [s * .15, 1.375, 0, .032, .05], [s * .12, 1.39, -.09, .05, .06], [0, 1.39, -.14, .06, .06]], 16, 4, (0, 1, 0)) for s in (-1, 1)]

    def hood_folds(P, N):
        a = np.arctan2(P[:, 0], -P[:, 2])
        return .009 * crease(P, 6.2, 26) * s01((.06 - P[:, 2]) / .08) + .004 * np.sin(9 * a) * gauss(P[:, 1] - 1.33, .06) * (P[:, 2] < 0)
    c.add(sculpt('tudung', [sweep(rim, 18, 4, ups)] + hang + side, .007, 2150, 6, hood_folds, True), 'top', top, w_top(c.sx, False), relax=2)
    dk = dark(top, .07)
    pk = lambda v: .42 + .4 * s01(v * 1.5)
    c.sheet('saku', patch(ph, .93, 1.085, lambda v: (-pk(v), pk(v)), .05, 16, 9), hoodie, .009, 'top-', dk, w_torso)
    # jahitan tepi saku
    for s in (-1, 1):
        v = np.linspace(0, 1, 9)
        ob = mesh_obj('jahit', [sweep([[*on(ph, 1.077 - .14 * t, s * (pk(t) - .035), .02), .0022, .0022] for t in v], 5, 2)])
        hug(ob, hoodie, .0115)
        c.add(ob, 'top-', dk, w_torso, 0.)
    c.add(mesh_obj('pinggang', [ribs([[0, y, 0, .176 + a, .128 + a] for y, a in ((.942, -.004), (.935, .008), (.915, .009), (.89, .007), (.876, .002), (.873, -.02))], 44, pw=2.25)]), 'top-', dk, w_torso, .7)
    for s, sd in ((1, 'L'), (-1, 'R')):
        V, Q = ribs([[s * c.sx, y, .01, .042 + a, .041 + a] for y, a in ((.912, -.004), (.906, .005), (.885, .007), (.862, .006), (.85, .002), (.847, -.01))], 18)
        c.add(mesh_obj('manset' + sd, [(rot_arm(V, s, c.sx), Q)]), 'top-', dk, only('fore' + sd), .7)
        # lubang logam + tali tudung
        q = np.linspace(0, 2 * math.pi, 15)
        e = [s * .062, 1.318, .16]
        c.add(mesh_obj('ring', [sweep([[e[0] + .0095 * math.cos(t), e[1] + .0095 * math.sin(t), e[2] + .002 - .003 * math.sin(t), .0032, .0032] for t in q], 6, 1, (0, 0, 1), cap=False)]), 'metal', '#cfd0d4', only('spine'), 0.)
        rows = [[*e, .0062, .0062]] + [[*on(ph, y, s * p, .012), .0062, .0062] for y, p in ((1.29, .33), (1.23, .32), (1.17, .335), (1.125, .33))]
        c.add(mesh_obj('tali', [sweep(rows, 8, 4)]), 'trim', trim, w_torso, .5)
        t = on(ph, 1.112, s * .33, .012)
        c.add(mesh_obj('ujung', [sweep([[t[0], t[1] + .016, t[2], .0074, .0074], [t[0], t[1] - .012, t[2], .0068, .0068]], 8, 1)]), 'metal', '#cfd0d4', w_torso, 0.)
    baggy(c, bottom)
    sneakers(c, '#ffc01e')
    add_hands(c, skin, 1.06)
    c.export()


# ------------------------------------------------------------------ BU SARI
def hijab(c, pr, color):
    def edge(phi):
        d = abs((phi - F + 3 * math.pi) % (2 * math.pi) - math.pi)
        return .97 + (2.8 - .97) * s01((d - .52) / .6)
    outer = grid(lambda u, v: head_dir(2 * math.pi * u, max(.01, v * edge(2 * math.pi * u)), 1.09), 64, 24)
    inner = (np.array([(p - HC) * .945 + HC for p in outer[0]]), [q[::-1] for q in outer[1]])
    n, nv = 65, 24
    rim = [(nv * n + i, nv * n + i + 1, len(outer[0]) + nv * n + i + 1, len(outer[0]) + nv * n + i) for i in range(64)]
    cap = (np.concatenate([outer[0], inner[0]]), outer[1] + [tuple(i + len(outer[0]) for i in q) for q in inner[1]] + rim)
    ring, ups = [], []
    for i in range(33):
        a = i / 32 * 2 * math.pi + F
        x, y = math.cos(a), math.sin(a)
        p = head_shape(F - math.asin(math.copysign(abs(x) ** .8 * .94, x)), theta_at(-.1 + y * (.68 if y > 0 else .77)), False, False)
        ring.append([p[0] * 1.03, p[1] - (.012 if y < -.6 else 0), p[2] + .004, .02, .014])
        ups.append([p[0], p[1] - 1.6, .12])
    w, h, _ = pr(1.22)
    drape = [[0, 1.5, -.02, .115, .12], [0, 1.44, -.008, .112, .12], [0, 1.4, -.004, .132, .122], [0, 1.365, -.002, w + .03, h + .016], [0, 1.32, 0, w + .078, h + .036], [0, 1.25, .002, w + .092, h + .048], [0, 1.16, .008, w + .088, h + .056], [0, 1.07, .012, w + .07, h + .06], [0, 1.04, .012, w + .05, h + .045]]

    def folds(P, N):
        a, y = np.arctan2(P[:, 0], P[:, 2]), P[:, 1]
        t = s01((1.4 - y) / .16)
        d = .0085 * t * np.sin(a * 9 + 14 * (y - 1.2) * np.sign(P[:, 0]))
        # lipatan melingkar di bawah dagu
        return d + .006 * np.sin(120 * (y + .5 * np.abs(P[:, 0]))) * gauss(y - 1.37, .035) * (P[:, 2] > .02)
    ob = sculpt('hijab', [cap, sweep(ring, 12, 1, ups, cap=False), sweep(drape, 48, 4)], .0075, 3800, 4, folds)
    P = coords(ob)
    P[:, 1] -= .05 * s01((1.2 - P[:, 1]) / .12) * np.clip(P[:, 2], 0, 1) / .15 + .02 * s01((1.2 - P[:, 1]) / .12) * np.abs(P[:, 0]) / .2
    set_coords(ob, P)
    return c.add(ob, 'hijab', color, w_drape, relax=2)


def sari():
    c = Char('sari', .16)
    skin, top, trim, bottom = '#e3b088', '#2f4f7a', '#f4a261', '#2b2f3a'
    add_head(c, skin, False, False)
    pr = profile(FEM)
    h = hijab(c, pr, '#f4a261')
    k = .87
    jacket = c.add(sculpt('jaket', [torso(pr, .862, 1.39, .013), arm(1, c.sx, .01, k), arm(-1, c.sx, .01, k)] + traps(c.sx, .95), .0085, 2900, 5, cloth_folds(c.sx, .0036, .003)), 'top', top, w_top(c.sx), relax=4)
    c.sheet('resleting', patch(pr, .872, 1.2, lambda v: (-.055, .055), .05, 3, 18), jacket, .004, 'trim', trim, w_torso)
    for s in (-1, 1):
        c.sheet('saku', patch(pr, .965, 1.0, lambda v: (s * .78 - .2, s * .78 + .2), .05, 6, 3), jacket, .005, 'top-', dark(top, .14), w_torso)
    c.add(mesh_obj('pinggang', [sweep([[0, y, pr(y)[2], pr(y)[0] + .013 + a, pr(y)[1] + .013 + a] for y, a in ((.905, -.004), (.901, .004), (.88, .006), (.86, .004), (.856, -.02))], 40, 1, pw=2.25)]), 'top-', dark(top, .14), w_torso, .6)
    cuffs(c, k, .012, dark(top, .14))
    # lencana kantor pos
    p = on(pr, 1.03, .5, .02)
    c.add(mesh_obj('lencana', [sweep([[p[0], p[1], p[2] - .004, .024, .015], [p[0] + .001, p[1], p[2] + .003, .024, .015]], 16, 1, (0, 1, 0), 5)]), 'badge', '#f1ece0', w_torso, 0.)
    # rok panjang berlipit
    rows = [[0, .95 - .82 * t, 0, .144 + .092 * t ** 1.1, .104 + .105 * t ** 1.1] for t in np.linspace(0, 1, 14)] + [[0, .14, 0, .1, .09]]
    V, Q = sweep(rows, 60, 1)
    a, t = np.arctan2(V[:, 0], V[:, 2]), s01((.92 - V[:, 1]) / .5)
    m = 1 + .05 * t * np.sin(a * 12 + 3 * V[:, 1])
    V[:, 0] *= m
    V[:, 2] *= m
    c.add(mesh_obj('rok', [(V, Q)]), 'bottom', bottom, w_skirt)
    for s, sd in ((1, 'L'), (-1, 'R')):
        c.add(mesh_obj('betis' + sd, [sweep([[s * .086, y, -.005, r, r * 1.05] for y, r in ((.4, .05), (.3, .05), (.2, .042), (.12, .036), (.06, .036))], 14, 2)]), 'sock', '#4a3f3a', only('shin' + sd))
    add_shoes(c, '#3b2f2f', False, .84)
    # kacamata
    G = []
    for s in (-1, 1):
        G.append(sweep([[s * .066 + .043 * math.cos(q), 1.612 + .037 * math.sin(q), .19 - .27 * max(0, abs(s * .066 + .043 * math.cos(q)) - .03) * .5, .0046, .0046] for q in np.linspace(0, 2 * math.pi, 25)], 6, 1, (0, 0, 1), cap=False))
    G.append(sweep([[-.025, 1.616, .195, .004, .004], [0, 1.622, .207, .004, .004], [.025, 1.616, .195, .004, .004]], 8, 4, (0, 1, 0)))
    c.add(mesh_obj('kacamata', G), 'glasses', '#2b2a33', only('head'), 0.)
    add_hands(c, skin, .87)
    c.export()


# ------------------------------------------------------------------ PAK BUDI
def budi():
    c = Char('budi', .2027)
    skin, coat, apron, bottom, hair = '#d39a6e', '#f6f3ea', '#ffffff', '#4a4e69', '#2b2024'
    add_head(c, skin)
    wd, belly = 1.15, .05
    pr = profile([(y, w * (wd if y < 1.4 else 1), h * (wd if y < 1.4 else 1) + belly * math.exp(-((y - 1.02) / .13) ** 2), (r[0] if r else 0) + .8 * belly * math.exp(-((y - 1.02) / .13) ** 2)) for y, w, h, *r in MALE])
    c.add(mesh_obj('leher', [sweep([[0, y, pr(y)[2], pr(y)[0] - .002, pr(y)[1] - .002] for y in (1.33, 1.37, 1.4, 1.43, 1.47, 1.5)], 24, 2)]), 'skin', skin, w_torso)
    # rambut pendek di bawah topi
    L = []
    for s in (-1, 1):
        for a, t1 in ((1.2, 1.72), (1.5, 1.74), (1.85, 1.9), (2.2, 2.0), (2.55, 2.08), (2.95, 2.12)):
            L.append(lock((F + s * a, 1.0), (F + s * (a + .05), t1), .05, 1.02, 1.045, .3, .02 * s, .015))
    add_hair(c, L, '#1f1a1c', (.95, 1.36, 1.98))
    # janggut & kumis: satu pahatan tebal
    jaw = lambda u, v, r: (head_shape(F + (u * 2 - 1) * 1.22, (2.44 - .82 * s01((abs(u * 2 - 1) * 1.22 - .34) / .7)) * (1 - v) + 3. * v) - HC) * r + HC
    o, i = grid(lambda u, v: jaw(u, v, 1.07), 40, 14), grid(lambda u, v: jaw(u, v, .985), 40, 14)
    n, nv = 41, 15
    idx = [i_ for i_ in range(n)] + [j * n + n - 1 for j in range(1, nv)] + [(nv - 1) * n + k for k in range(n - 2, -1, -1)] + [j * n for j in range(nv - 2, 0, -1)]
    m = len(o[0])
    beard = (np.concatenate([o[0], i[0]]), o[1] + [tuple(k + m for k in q[::-1]) for q in i[1]] + [(idx[k], idx[(k + 1) % len(idx)], idx[(k + 1) % len(idx)] + m, idx[k] + m) for k in range(len(idx))])
    tache = [sweep([[s * .001, 1.509, .2, .009, .009], [s * .018, 1.507, .196, .011, .01], [s * .036, 1.496, .186, .009, .008], [s * .05, 1.483, .172, .003, .003]], 12, 4) for s in (-1, 1)]
    c.add(sculpt('janggut', [beard] + tache, .0055, 1000, 3, lambda P, N: .0016 * np.sin(P[:, 0] * 260 + 40 * P[:, 1])), 'beard', hair, only('head'))
    # jas koki dua baris kancing
    ob = c.add(sculpt('jas', [torso(pr, .858, 1.4, .012), arm(1, c.sx, .012), arm(-1, c.sx, .012), sweep([[0, 1.385, -.004, .098, .086], [0, 1.41, -.004, .08, .074], [0, 1.437, -.004, .072, .07]], 32, 3)] + traps(c.sx, 1.18), .0085, 3300, 5, cloth_folds(c.sx, .0044, .003)), 'top', coat, w_top(c.sx), relax=4)
    for s in (-1, 1):
        for y in (1.345, 1.31):
            c.add(mesh_obj('kancing', [ball(on(pr, y, s * .32, .014), [.009, .009, .007], 10, 7)]), 'button', '#c1121f', w_torso, 0.)
    # syal leher merah
    scarf = [[.076 * math.sin(q), 1.425 - .012 * math.cos(q), -.004 + .076 * math.cos(q), .013, .017] for q in np.linspace(0, 2 * math.pi, 25)]
    knot = [ball([0, 1.402, .086], [.018, .016, .013], 14, 9)] + [sweep([[s * .004, 1.4, .09, .01, .008], [s * .02, 1.372, .102, .018, .007], [s * .03, 1.335, .108, .013, .005], [s * .033, 1.322, .109, .002, .002]], 12, 3) for s in (-1, 1)]
    c.add(sculpt('syal', [sweep(scarf, 14, 1, (0, 1, 0), cap=False)] + knot, .0045, 700, 2), 'scarf', '#c1121f', w_torso)
    # celemek menempel di badan, bagian bawah jatuh bebas
    wv = lambda v: .5 + 1.15 * s01((v - .16) / .3)
    c.sheet('celemek', patch(pr, .885, 1.285, lambda v: (-wv(v) * .62, wv(v) * .62), .06, 20, 22), ob, .01, 'apron', apron, w_torso)
    low = profile([(.48, .262, .235, .03), (.7, .235, .205, .034), (.84, .205, .172, .03), (.94, pr(.94)[0] + .022, pr(.94)[1] + .022, pr(.94)[2])])
    V, Q = patch(low, .5, .93, lambda v: (-1.02, 1.02), 0, 36, 16)
    m = 1 + .03 * np.sin(np.arctan2(V[:, 0], V[:, 2]) * 11) * s01((.86 - V[:, 1]) / .3)
    V[:, 0] *= m
    V[:, 2] *= m
    c.sheet('celemek_bawah', (V, Q), None, 0, 'apron', apron, w_skirt)
    c.sheet('saku_celemek', patch(low, .7, .82, lambda v: (-.42, .42), .008, 8, 4), None, 0, 'apron-', '#dcd6c8', w_skirt)
    c.add(mesh_obj('ikat', [sweep([[0, y, pr(y)[2], pr(y)[0] + a, pr(y)[1] + a] for y, a in ((.955, .012), (.952, .026), (.928, .027), (.924, .012))], 48, 1, pw=2.25)]), 'apron-', '#dcd6c8', w_torso, 0.)
    for s in (-1, 1):
        q = on(pr, 1.28, s * .3, .02)
        c.add(mesh_obj('tali', [sweep([[*q, .011, .004], [s * .092, 1.37, .062, .011, .004], [s * .09, 1.41, -.02, .011, .004], [s * .05, 1.405, -.085, .011, .004]], 8, 4, [(0, 0, 1), (0, 1, .5), (0, 1, 0), (0, 1, -.4)])]), 'apron-', '#dcd6c8', w_torso, 0.)
    cuffs(c, 1, .013, '#e9e4d6')
    add_legs(c, bottom, wd)
    add_shoes(c, '#2b2a33', False)
    # topi koki: pita + mahkota mengembang berlipit
    V, Q = sweep([[0, y, -.006 - lean, w, w * 1.02] for y, w, lean in ((1.735, .2, 0), (1.76, .216, 0), (1.85, .214, 0), (1.89, .222, .002), (1.945, .262, .008), (1.995, .28, .014), (2.045, .262, .02), (2.08, .2, .026), (2.092, .1, .03), (2.094, .004, .03))], 66, 2)
    a, t = np.arctan2(V[:, 0], V[:, 2]), s01((V[:, 1] - 1.87) / .07) * s01((2.1 - V[:, 1]) / .05)
    m = 1 + .042 * t * np.cos(a * 11)
    V[:, 0] *= m
    V[:, 2] *= m
    c.add(mesh_obj('topi', [(fit(V), Q)]), 'hat', '#ffffff', only('head'))
    V, Q = sweep([[0, y, -.006, w, w * 1.02] for y, w in ((1.732, .2), (1.734, .219), (1.76, .221), (1.79, .22), (1.794, .2))], 48, 1)
    c.add(mesh_obj('pita_topi', [(fit(V), Q)]), 'hat-', '#e6e0d0', only('head'), 0.)
    add_hands(c, skin, 1.04)
    c.export()


if __name__ == '__main__':
    want = [a for a in sys.argv[1:] if a in ('wira', 'sari', 'budi')] or ['wira', 'sari', 'budi']
    for n in want:
        globals()[n]()
