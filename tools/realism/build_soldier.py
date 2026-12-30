"""Bakes the realistic soldier kit from CC0 MakeHuman data (npm package `ara3d-data`, data files only).
Output: raw soldier.glb (one mesh per module, 11-joint weights) + textures in public/models/soldier/.
Usage: python3 build_soldier.py <ara3d-data assets dir> <out raw glb>
"""
import sys, os, gzip, json, struct, numpy as np
from PIL import Image, ImageFilter
A = sys.argv[1].rstrip('/') + '/'; RAW = sys.argv[2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/models/soldier/'); os.makedirs(OUT, exist_ok=True)
T = dict(Uint32Array=np.uint32, Uint16Array=np.uint16, Uint8Array=np.uint8, Float32Array=np.float32)
def pack(f):
    b = gzip.decompress(open(A + f, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; h = json.loads(b[8:8 + n]); o = 8 + n
    return h['meta'], {a['name']: np.frombuffer(b, T[a['type']], a['length'], o + a['offset']) for a in h['arrays']}
nrm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

# ---------- Body shape ----------
bm, B = pack('base.pack'); V = B['positions'].reshape(-1, 3).astype(np.float64).copy()
tm, TT = pack('targets.pack')
def target(name, w):
    s, n, q = tm['targets'][name]; sl = slice(s, s + n)
    # idx is delta coded per target when it is not increasing
    idx = TT['idx'][sl].astype(int)
    d = np.stack([(TT[c + 'lo'][sl].astype(int) | (TT[c + 'hi'][sl].astype(int) << 8)) for c in 'xyz'], 1); d = np.where(d > 32767, d - 65536, d) * q
    V[idx] += d * w
target('macrodetails/caucasian-male-young', 1)
for m, w in (('averagemuscle', .35), ('maxmuscle', .65)):
    target(f'macrodetails/universal-male-young-{m}-averageweight', w); target(f'macrodetails/proportions/male-young-{m}-averageweight-idealproportions', w * .6)
joint = {k: V[v].mean(0) for k, v in bm['joints'].items()}
bones = bm['bones']; bi = {b['name']: i for i, b in enumerate(bones)}; nb = len(bones)
head0 = np.array([joint[b['head']] for b in bones]); tail0 = np.array([joint[b['tail']] for b in bones])
W = np.zeros((len(V), nb), np.float32); off = B['wOff'].astype(int)
W[np.repeat(np.arange(len(V)), np.diff(off)), B['wBone']] = B['wVal']; W /= np.maximum(W.sum(1, keepdims=True), 1e-6)

# ---------- Clothes and body proxies fitted on the shape ----------
def proxy(f):
    m, P = pack('proxies/' + f + '.pack'); r = P['refs'].reshape(-1, 3).astype(int); w = P['weights'].reshape(-1, 3)
    sc = np.array([abs(V[a][i] - V[b][i]) / d for i, (a, b, d) in enumerate(m['scale'])]) if m.get('scale') else np.ones(3)
    p = (V[r] * w[..., None]).sum(1) + P['offsets'].reshape(-1, 3) * sc
    sk = (W[r] * w[..., None]).sum(1); sk = np.maximum(sk, 0); sk /= np.maximum(sk.sum(1, keepdims=True), 1e-6)
    fs = P['faceSizes'].astype(int); o = np.concatenate([[0], np.cumsum(fs)]); fv, fu = P['faceVerts'].astype(int), P['faceUVs'].astype(int)
    tris = [(o[i], o[i] + k, o[i] + k + 1) for i in range(len(fs)) for k in range(1, fs[i] - 1)]
    t = np.array(tris); return dict(p=p, sk=sk, f=fv[t], u=fu[t], uv=P['uvs'].reshape(-1, 2).astype(np.float64).copy())

# ---------- Rifle stance (dm units, +Z forward, +X the soldier's left) ----------
groundY = V[:13380, 1].min(); S = 1.80 / (V[:13380, 1].max() - groundY)     # metres per unit
def M(x, y, z): return np.array([x, y, z]) / S + [0, groundY, 0]
def rot_between(a, b):
    a, b = nrm(a), nrm(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def axrot(a, t):
    a = nrm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
GUN = (-.085, 1.405, .315)                                   # weapon pivot (m)
RG, RP = {}, {}
shX = lambda b: head0[bi[b]]
def solve_arm(s, palm, d_t, n_t, pole, curl, thumb):
    g = 'L' if s > 0 else 'R'; up, lo, wr = (shX(f'{n}.{g}') for n in ('upperarm01', 'lowerarm01', 'wrist'))
    mid = shX(f'finger3-1.{g}'); d0 = nrm(mid - wr); side = nrm(shX(f'finger2-1.{g}') - shX(f'finger5-1.{g}')); n0 = nrm(np.cross(d0, side)); n0 = n0 if n0[1] < 0 else -n0
    n0 = nrm(n0 - d0 * (n0 @ d0)); d_t = nrm(np.array(d_t, float)); n_t = np.array(n_t, float); n_t = nrm(n_t - d_t * (n_t @ d_t))
    F = lambda d, n: np.stack([d, n, np.cross(d, n)], 1); Rh = F(d_t, n_t) @ F(d0, n0).T
    hand = np.linalg.norm(mid - wr); wt = palm - d_t * hand * .78 - n_t * .028 / S       # wrist target: palm rests on the surface
    a, b = np.linalg.norm(lo - up), np.linalg.norm(wr - lo); D = wt - up; dist = min(np.linalg.norm(D), (a + b) * .999); D = nrm(D); wt = up + D * dist
    x = (a * a - b * b + dist * dist) / (2 * dist); h = np.sqrt(max(a * a - x * x, 0)); pl = np.array(pole, float); pl = nrm(pl - D * (pl @ D)); el = up + D * x + pl * h
    Ru = rot_between(lo - up, el - up); Rl = rot_between(Ru @ (wr - lo), wt - el) @ Ru
    # twist of the forearm shared between its two bones
    rel = Rh @ Rl.T; f = nrm(wt - el); q = np.trace(rel); ang = np.arccos(np.clip((q - 1) / 2, -1, 1)); ax = np.array([rel[2, 1] - rel[1, 2], rel[0, 2] - rel[2, 0], rel[1, 0] - rel[0, 1]]); tw = ang * (nrm(ax) @ f) if ang > 1e-4 else 0
    RG.update({f'upperarm01.{g}': Ru, f'upperarm02.{g}': Ru, f'lowerarm01.{g}': axrot(f, tw * .3) @ Rl, f'lowerarm02.{g}': axrot(f, tw * .72) @ Rl, f'wrist.{g}': Rh})
    RP.update({f'lowerarm01.{g}': el, f'wrist.{g}': wt})
    axis = np.cross(d0, n0)
    for fi in range(2, 6):
        c = curl[fi - 2] if isinstance(curl[0], (list, tuple)) else curl
        for k in range(3): LOCAL[f'finger{fi}-{k + 1}.{g}'] = axrot(axis, c[k])
    ta = nrm(shX(f'finger1-3.{g}') - shX(f'finger1-1.{g}')); tx = np.cross(ta, n0)
    for k in range(3): LOCAL[f'finger1-{k + 1}.{g}'] = axrot(tx, thumb[k])
    print(g, 'reach %.2f of %.2f' % (dist * S, (a + b) * S))
LOCAL = {}
gx, gy, gz = GUN
solve_arm(-1, M(gx - .018, gy - .052, gz - .078), (.10, .22, 1), (1, -.05, .1), (-.75, -1, -.15), ([.35, .55, .3], [1.05, 1.25, .8], [1.1, 1.3, .8], [1.15, 1.3, .8]), (.35, .5, .3))
solve_arm(1, M(gx + .012, gy - .004, gz + .135), (-.62, .30, .85), (-.35, 1, .1), (.55, -1, -.05), ([.75, .85, .5], [.85, .9, .55], [.9, .95, .6], [.9, 1., .6]), (.25, .3, .2))
# Slight head tilt onto the stock
LOCAL['neck02'] = axrot(np.array([1., 0, 0]), .10); LOCAL['head'] = axrot(np.array([0, 0, 1.]), .06) @ axrot(np.array([1., 0, 0]), .03)
Rw, Pw = [None] * nb, [None] * nb
def fk(i):
    if Rw[i] is not None: return
    b = bones[i]; n = b['name']
    if b['parent'] is None: Rw[i], Pw[i] = np.eye(3), head0[i]; return
    p = bi[b['parent']]; fk(p); Rw[i] = RG.get(n, Rw[p] @ LOCAL.get(n, np.eye(3))); Pw[i] = RP.get(n, Pw[p] + Rw[p] @ (head0[i] - head0[p]))
for i in range(nb): fk(i)
Rw, Pw = np.array(Rw), np.array(Pw); Tw = Pw - np.einsum('bij,bj->bi', Rw, head0)
def pose(p, sk):
    q = np.einsum('vb,bij,vj->vi', sk, Rw, p, optimize=True) + sk @ Tw; return (q - [0, groundY, 0]) * S
J = lambda n: (Pw[bi[n]] - [0, groundY, 0]) * S

# ---------- 11 game joints ----------
NAMES = ['pelvis', 'torso', 'headPivot', 'leftShoulder', 'leftElbow', 'rightShoulder', 'rightElbow', 'leftHip', 'leftKnee', 'rightHip', 'rightKnee']
G = np.zeros((nb, 11), np.float32)
def tosl(n):
    s = n.endswith('.L')
    if n.startswith(('upperarm',)): return {3 if s else 5: 1}
    if n.startswith(('lowerarm', 'wrist', 'finger', 'metacarpal')): return {4 if s else 6: 1}
    if n.startswith('upperleg'): return {7 if s else 9: 1}
    if n.startswith(('lowerleg', 'foot', 'toe')): return {8 if s else 10: 1}
    if n in ('root',) or n.startswith('pelvis'): return {0: 1}
    if n == 'spine05': return {0: .7, 1: .3}
    if n == 'spine04': return {0: .3, 1: .7}
    if n.startswith('shoulder01'): return {1: .65, (3 if s else 5): .35}
    if n.startswith(('spine', 'clavicle', 'breast', 'neck01')): return {1: 1}
    if n == 'neck02': return {1: .5, 2: .5}
    return {2: 1}
for i, b in enumerate(bones):
    for k, w in tosl(b['name']).items(): G[i, k] = w
rest = dict(pelvis=J('root') * [0, 1, 0] + [0, .02, 0], torso=J('spine04'), headPivot=J('neck02'), leftShoulder=J('upperarm01.L'), leftElbow=J('lowerarm01.L'), rightShoulder=J('upperarm01.R'), rightElbow=J('lowerarm01.R'),
            leftHip=J('upperleg01.L'), leftKnee=J('lowerleg01.L'), rightHip=J('upperleg01.R'), rightKnee=J('lowerleg01.R'))
rest['pelvis'][1] = (rest['leftHip'][1] + .06)
MODS = {}
def vnormals(p, f):
    n = np.zeros_like(p); c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    for k in range(3): np.add.at(n, f[:, k], c)
    return nrm(n)
def add(name, p, f, sk11, uv=None, fu=None, n=None):
    """p: posed positions, f: tris; uv/fu separate uv indices"""
    n = vnormals(p, f) if n is None else n
    if uv is None: uv = np.zeros((len(p), 2)); fu = f
    if fu is None: fu = f
    key = np.stack([f.ravel(), fu.ravel()], 1); uq, inv = np.unique(key, axis=0, return_inverse=True)
    o = np.argsort(-sk11, 1)[:, :4]; w = np.take_along_axis(sk11, o, 1); w = w / w.sum(1, keepdims=True)
    MODS[name] = dict(p=p[uq[:, 0]].astype(np.float32), n=n[uq[:, 0]].astype(np.float32), uv=uv[uq[:, 1]].astype(np.float32), j=o[uq[:, 0]].astype(np.uint8), w=w[uq[:, 0]].astype(np.float32), i=inv.reshape(-1).astype(np.uint32))
def sub(P, mask):  # faces mask
    return dict(P, f=P['f'][mask], u=P['u'][mask])
def addp(name, P, inflate=0.):
    n = vnormals(P['q'], P['f']); add(name, P['q'] + n * inflate, P['f'], P['sk'] @ G, P['uv'], P['u'], n)
def prox(f): P = proxy(f); P['q'] = pose(P['p'], P['sk']); return P

body = prox('body_male_generic'); outfit = prox('outfit_male_casualsuit03'); shoes = prox('shoes_shoes02'); eyes = prox('eyes_low-poly')
jw = body['sk'] @ G; q = body['q']
# Repair stray vertices: anything far off the average of its neighbours goes back between them
E_ = np.concatenate([body['f'][:, [0, 1]], body['f'][:, [1, 2]], body['f'][:, [2, 0]]]); E_ = np.concatenate([E_, E_[:, ::-1]])
for _ in range(3):
    s_ = np.zeros_like(q); c_ = np.zeros(len(q)); np.add.at(s_, E_[:, 0], q[E_[:, 1]]); np.add.at(c_, E_[:, 0], 1); mean = s_ / np.maximum(c_, 1)[:, None]; d_ = np.linalg.norm(q - mean, axis=1)
    bad = (d_ > .010) & (c_ > 0) & (q[:, 1] > 1.66); print('stray', bad.sum(), q[bad][:4].round(3).tolist()); q[bad] = mean[bad]
handm = (body['sk'][:, [i for i, b in enumerate(bones) if b['name'].startswith(('wrist', 'finger', 'metacarpal'))]]).sum(1)
collar = J('neck01')[1] - .03
headm = (q[:, 1] > collar - .05) & (np.abs(q[:, 0]) < .13) & (jw[:, [3, 4, 5, 6]].sum(1) < .15) & (handm < .1)
Hf = headm[body['f']].all(1); Gf = (handm[body['f']] > .02).any(1)
fuv = body['uv'][body['u']]                                  # face corner uvs
isA = Hf & (fuv[..., 0] > .655).all(1) & (fuv[..., 1] > .13).all(1); isB = Hf & (fuv[..., 0] < .80).all(1) & (fuv[..., 1] > .80).all(1) & ~isA
Hf = isA | isB; print('head tris', isA.sum(), isB.sum(), 'hand tris', Gf.sum())
bx = lambda m: (body['uv'][np.unique(body['u'][m])].min(0) - .004, body['uv'][np.unique(body['u'][m])].max(0) + .004)
BA, BB = bx(isA), bx(isB); SA, SB, SE = (0, 0, .75, 1), (.75, .5, .25, .5), (.75, .25, .25, .25)     # atlas slots x, y(up), w, h
def to_slot(uv, box, slot): return (uv - box[0]) / (box[1] - box[0]) * slot[2:] + slot[:2]
hu = np.concatenate([to_slot(body['uv'], BA, SA), to_slot(body['uv'], BB, SB)]); nu = len(body['uv'])
def headmod(name, m):
    P = dict(body, uv=hu, f=np.concatenate([body['f'][isA & m], body['f'][isB & m]]), u=np.concatenate([body['u'][isA & m], body['u'][isB & m] + nu])); addp(name, P)
headmod('head', np.ones(len(Hf), bool)); ec = body['q'][body['f']].mean(1)[:, 1] - J('eye.L')[1]; headmod('head_eyes', np.abs(ec) < .034)
hand = sub(body, Gf); addp('gloves', hand, .0025)
eyes['uv'] = np.clip(eyes['uv'], 0, 1) * SE[2:] + SE[:2]; addp('eyes', eyes)
addp('outfit', outfit); addp('boots', shoes, .003)
for h in ('hair_short02',): addp(h, prox(h))
eye = np.concatenate([J('eye.L')[None], J('eye.R')[None]]).mean(0); print('eye', eye.round(3)); print({k: v.round(3).tolist() for k, v in rest.items()})

# ---------- Balaclava, beard and scarf shells from the head surface ----------
hv = q; hn = vnormals(q, body['f'][Hf]); rel = hv - eye
fy = rel[body['f'][Hf]].mean(1)
eyeslit = (np.abs(fy[:, 1]) < .021) & (fy[:, 2] > -.035) & (np.abs(fy[:, 0]) < .062)
def shell(name, mask, inf):
    f = body['f'][Hf][mask]; uv = np.stack([np.arctan2(hv[:, 0], hv[:, 2] - .02) * .5, hv[:, 1] * 4], 1); add(name, hv + hn * inf, f, jw, uv, f, vnormals(hv, f))
shell('balaclava', ~eyeslit & (fy[:, 1] > -.27), .008)
# Hair is painted into the skin texture: soft per-vertex masks for beard and cropped scalp
sg = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
bx_, by_, bz_ = np.abs(rel[:, 0]), rel[:, 1], rel[:, 2]
lip = sg(np.sqrt((bx_ / .027) ** 2 + ((by_ + .0665) / .0105) ** 2), .85, 1.25)
cheek = -.034 - .030 * np.exp(-((bx_ - .036) / .020) ** 2)           # beard line dips on the cheeks
beardv = sg(cheek - by_, 0, .014) * sg(by_, -.150, -.118) * sg(bz_, -.100, -.080) * lip
hl = np.interp(-bz_, [-.02, .02, .045, .08, .10, .13, .20], [.072, .062, .052, .000, -.030, -.045, -.055])
scalpv = sg(by_ - hl, -.004, .012)
# ---------- Tactical gear ----------
P_, F_, U_, W_ = [], [], [], []
def begin():
    global P_, F_, U_, W_; P_, F_, U_, W_ = [], [], [], []
def emit(p, f, uv, j):
    o = sum(len(x) for x in P_); P_.append(p); F_.append(np.asarray(f) + o); U_.append(uv); w = np.zeros((len(p), 11), np.float32)
    if isinstance(j, int): w[:, j] = 1
    else: w = j
    W_.append(w)
def end(name):
    p, f, uv, w = np.concatenate(P_), np.concatenate(F_), np.concatenate(U_), np.concatenate(W_); add(name, p, f, w, uv)
def grid(p, closed=False, flipn=False):     # p[h][w][3] -> tris
    h, w = p.shape[:2]; I = np.arange(h * w).reshape(h, w); a, b, c, d = I[:-1, :-1], I[:-1, 1:], I[1:, 1:], I[1:, :-1]
    f = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)]); return f[:, ::-1] if flipn else f
def rbox(c, s, r, j, R=np.eye(3), n=3):
    """Rounded box: soft pouch-like shape"""
    s = np.array(s) / 2; r = min(r, s.min() * .98); c = np.array(c)
    for ax in range(3):
        for sg in (1, -1):
            u, v = (ax + 1) % 3, (ax + 2) % 3; g = []
            for su, w_ in ((u, 0), (v, 0)):
                inner = s[su] - r; t = np.concatenate([-inner - r * np.cos(np.linspace(0, 1, n) * np.pi / 2 * .5) , inner + r * np.cos(np.linspace(1, 0, n) * np.pi / 2 * .5)]); g.append(np.linspace(-1, 1, 2 * n) * 0 + t)
            A_, B_ = np.meshgrid(g[0], g[1], indexing='ij'); p = np.zeros(A_.shape + (3,)); p[..., u], p[..., v], p[..., ax] = A_, B_, sg * s[ax]
            inn = np.clip(p, -(s - r), s - r); d = p - inn; ln = np.linalg.norm(d, axis=-1, keepdims=True); p = inn + d / np.maximum(ln, 1e-9) * np.minimum(r, np.maximum(ln, 1e-9))
            uv = np.stack([A_, B_], -1).reshape(-1, 2) * 5; emit((p @ R.T + c).reshape(-1, 3), grid(p, flipn=sg < 0), uv, j)
def tube(path, r, j, seg=8):
    path = np.array(path, float); r = np.broadcast_to(np.asarray(r, float), (len(path),)); t = nrm(np.gradient(path, axis=0)); path = np.concatenate([path[:1], path, path[-1:]]); t = np.concatenate([t[:1], t, t[-1:]]); r = np.concatenate([[1e-4], r, [1e-4]])     # closed ends
    up = np.array([.13, 1, .21]); a = nrm(np.cross(t, up)); b = np.cross(t, a); th = np.linspace(0, 2 * np.pi, seg + 1); r = np.broadcast_to(np.asarray(r, float).reshape(-1, 1, 1), (len(path), 1, 1))
    p = path[:, None] + r * (np.cos(th)[None, :, None] * a[:, None] + np.sin(th)[None, :, None] * b[:, None]); uv = np.stack(np.meshgrid(np.arange(len(path)) * .1, th * .1, indexing='ij'), -1).reshape(-1, 2); emit(p.reshape(-1, 3), grid(p), uv, j)
def rotm(x=0, y=0, z=0): return axrot(np.array([0, 1., 0]), y) @ axrot(np.array([1., 0, 0]), x) @ axrot(np.array([0, 0, 1.]), z)

# Torso support: radius of the clothed torso around its axis for (height, angle)
ow = outfit['sk'] @ G; tq = outfit['q'][(ow[:, 0] + ow[:, 1]) > .72]; axis_z = 0.0
ys = np.linspace(.90, 1.52, 63); NT = 72; th = np.linspace(-np.pi, np.pi, NT + 1)
def support():
    R_ = np.zeros((len(ys), NT))
    for i, y in enumerate(ys):
        m = np.abs(tq[:, 1] - y) < .035; x, z = tq[m, 0], tq[m, 2] - axis_z
        for k in range(NT):
            d = np.array([np.sin(th[k]), np.cos(th[k])]); R_[i, k] = (x * d[0] + z * d[1]).max()
    # support function -> radial function (convex hull like) keeps pouches from sinking in
    Rr = np.zeros_like(R_)
    for k in range(NT):
        dc = np.cos(th[:-1] - th[k]); Rr[:, k] = np.min(np.where(dc > .25, R_ / np.maximum(dc, .25), 9), axis=1)
    for _ in range(2): Rr = (np.roll(Rr, 1, 1) + Rr * 2 + np.roll(Rr, -1, 1)) / 4
    k = np.ones(5) / 5; return np.apply_along_axis(lambda c: np.convolve(np.pad(c, 2, 'edge'), k, 'valid'), 0, Rr)
RR = support(); RR = np.concatenate([RR, RR[:, :1]], 1)
def tor(y, t, o):
    i = np.interp(y, ys, np.arange(len(ys))); k = (t + np.pi) / (2 * np.pi) * NT; i0, k0 = int(min(i, len(ys) - 2)), int(min(k, NT - 1)); a, b = i - i0, k - k0
    r = (RR[i0, k0] * (1 - a) + RR[i0 + 1, k0] * a) * (1 - b) + (RR[i0, k0 + 1] * (1 - a) + RR[i0 + 1, k0 + 1] * a) * b + o; return np.array([np.sin(t) * r, y, axis_z + np.cos(t) * r])
def torw(y): w = np.zeros(11, np.float32); a = np.clip((y - .98) / .14, 0, 1); w[0], w[1] = 1 - a, a; return w
def panel(y0f, y1f, t0, t1, o, thick, nt=14, ny=9):
    """Curved plate over the torso with rolled edges. y0f/y1f: functions of angle"""
    T_ = np.linspace(t0, t1, nt); g = np.zeros((ny + 2, nt + 2, 3)); uv = np.zeros((ny + 2, nt + 2, 2)); w = np.zeros((ny + 2, nt + 2, 11), np.float32)
    for a in range(ny + 2):
        for b in range(nt + 2):
            t = T_[min(max(b - 1, 0), nt - 1)]; v = np.clip((a - 1) / (ny - 1), 0, 1); y = y0f(t) + (y1f(t) - y0f(t)) * v; edge = a in (0, ny + 1) or b in (0, nt + 1); rim = a in (1, ny) or b in (1, nt)
            p = tor(y, t, o - .012 if edge else o + thick * (.72 if rim else 1)); g[a, b] = p; uv[a, b] = [t * .16 * 4, y * 4]; w[a, b] = torw(y)
    emit(g.reshape(-1, 3), grid(g), uv.reshape(-1, 2), w.reshape(-1, 11))
k_ = lambda v: (lambda t: v)
# Plate carrier: front and back plates, side cummerbund, padded shoulder straps
begin()
front_top = lambda t: 1.425 - .10 * max(0, abs(t) - .42) ** 1.0; panel(k_(1.075), front_top, -.80, .80, .012, .030, 16, 12)
back = lambda y0, y1, o, th_: (panel(y0, y1, np.pi - .78, np.pi, o, th_, 9, 12), panel(y0, y1, -np.pi, -np.pi + .78, o, th_, 9, 12)); back(k_(1.085), k_(1.44), .012, .028)
for sg in (1, -1): a, b = sorted((sg * .74, sg * (np.pi - .72))); panel(k_(1.09), k_(1.235), a, b, .006, .016, 12, 5)
for sg in (1, -1):
    x = sg * .098; zz = np.linspace(.12, -.125, 13); pth = []
    m = np.abs(outfit['q'][:, 0] - x) < .022; oq = outfit['q'][m & (ow[:, 1] > .5)]
    for z in zz:
        mm = np.abs(oq[:, 2] - z) < .024; pth.append([x, (oq[mm, 1].max() if mm.any() else np.nan), z])
    pth = np.array(pth); ok = ~np.isnan(pth[:, 1]); pth[:, 1] = np.interp(np.arange(13), np.where(ok)[0], pth[ok, 1]); pth[:, 1] = np.maximum(pth[:, 1], 1.36); pth[:, 1] = np.convolve(np.pad(pth[:, 1], 1, 'edge'), [.25, .5, .25], 'valid')
    ft, bt = tor(1.40, np.arctan2(x, .15), .03), tor(1.41, np.pi * np.sign(x) - np.arctan2(x, .15), .028); pth = np.concatenate([[ft], pth[1:-1], [bt]])
    tn = nrm(np.gradient(pth, axis=0)); nn = nrm(np.cross(np.array([1., 0, 0]), tn)); nn *= np.sign(nn[len(nn) // 2, 1]); X_ = np.array([1., 0, 0])
    prof = [(-.034, 0), (-.030, .014), (-.010, .020), (.010, .020), (.030, .014), (.034, 0)]; g = np.array([[c + X_ * a + n * (b + .002) for a, b in prof] for c, n in zip(pth, nn)]); uv = np.stack(np.meshgrid(np.linspace(0, 1.4, len(pth)), np.linspace(0, .4, 6), indexing='ij'), -1).reshape(-1, 2)
    f = grid(g); c = np.cross(g.reshape(-1, 3)[f[:, 1]] - g.reshape(-1, 3)[f[:, 0]], g.reshape(-1, 3)[f[:, 2]] - g.reshape(-1, 3)[f[:, 0]]).sum(0); f = f if c[1] > 0 else f[:, ::-1]; emit(g.reshape(-1, 3), f, uv, 1)
end('vest')
def on_torso(y, t, o): p = tor(y, t, o); return p, rotm(y=np.arctan2(p[0], p[2]) * .9)
begin()   # magazine pouches, admin pouch, radio
for t in (-.42, 0., .42):
    p, R_ = on_torso(1.135, t, .066); rbox(p, (.078, .125, .040), .012, 1, R_); p2, _ = on_torso(1.183, t, .068); rbox(p2, (.082, .050, .050), .010, 1, R_)
p, R_ = on_torso(1.30, .24, .055); rbox(p, (.115, .075, .026), .010, 1, R_)
p, R_ = on_torso(1.17, 1.25, .040); rbox(p, (.085, .13, .05), .014, 1, R_); p, R_ = on_torso(1.17, -1.25, .040); rbox(p, (.085, .11, .05), .014, 1, R_)
end('pouches')
begin(); p, R_ = on_torso(1.34, 2.45, .055); rbox(p, (.058, .15, .036), .008, 1, R_); tube([p + [0, .07, 0], p + [.004, .20, -.01], p + [.012, .33, -.03]], [.005, .004, .003], 1, 6)
p, R_ = on_torso(1.36, -.42, .050); rbox(p, (.030, .05, .026), .006, 1, R_); tube([p + [0, -.02, 0], p + [-.02, -.07, .01], tor(1.24, -.75, .05), tor(1.30, -1.35, .03)], .004, 1, 6); end('radio')
begin(); rbox(tor(1.27, np.pi - .001, .115), (.29, .40, .155), .045, 1, n=5); rbox(tor(1.21, np.pi - .001, .205), (.22, .21, .05), .022, 1); rbox(tor(1.485, np.pi - .001, .10), (.25, .075, .14), .03, 1); end('backpack')
# Belt with thigh holster
begin()
for a, b in ((-np.pi, 0), (0, np.pi)): panel(k_(.965), k_(1.012), a, b, .004, .009, 24, 3)
rbox(tor(.988, 0, .018), (.055, .05, .012), .004, 0)
end('belt')
hip = rest['rightHip']; oh = outfit['q'][(ow[:, 9] > .6) & (np.abs(outfit['q'][:, 1] - .80) < .04)]; hx = oh[:, 0].min(); oz = oh[:, 2].mean()
begin(); rbox((hx - .022, .79, oz), (.034, .17, .085), .012, 9); rbox((hx - .024, .885, oz - .012), (.026, .07, .05), .008, 9); rbox((hx - .008, .84, oz), (.014, .10, .13), .006, 9)
for yy in (.76, .84):
    m = outfit['q'][(ow[:, 9] > .5) & (np.abs(outfit['q'][:, 1] - yy) < .03)]; c = (m.min(0) + m.max(0)) / 2; r = (m.max(0) - m.min(0)) / 2 + .004; a = np.linspace(0, 2 * np.pi, 21)
    g = np.array([[[c[0] + np.cos(t) * (r[0] + e), yy + dy, c[2] + np.sin(t) * (r[2] + e)] for t in a] for dy, e in ((-.014, 0), (-.012, .005), (.012, .005), (.014, 0))]); emit(g.reshape(-1, 3), grid(g, flipn=False)[:, ::-1], np.zeros((84, 2)), 9)
end('holster')
begin()
for jn, nm in ((8, 'leftKnee'), (10, 'rightKnee')):
    m = outfit['q'][(ow[:, [jn - 1, jn]].sum(1) > .7) & (np.abs(outfit['q'][:, 1] - rest[nm][1] - .015) < .07)]; c = (m.min(0) + m.max(0)) / 2; r = (m.max(0) - m.min(0)) / 2
    a = np.linspace(-1.25, 1.25, 11); yy = np.linspace(-1, 1, 8); g = np.zeros((8, 11, 3))
    for i, v in enumerate(yy):
        for k, t in enumerate(a): e = max(abs(v), abs(t) / 1.25); o = -.006 if e > .99 else .012 + .014 * np.sqrt(max(0, 1 - e * e)); g[i, k] = [c[0] + np.sin(t) * (r[0] + o), rest[nm][1] + .012 + v * .078 * (1 - .18 * (t / 1.25) ** 2), c[2] + np.cos(t) * (r[2] + o)]
    emit(g.reshape(-1, 3), grid(g), g.reshape(-1, 3)[:, :2] * 4, jn)
end('kneepads')

# Headgear around the skull ellipsoid
sk_ = q[headm & (q[:, 1] > eye[1] + .015)]; top = sk_[:, 1].max(); zc = (sk_[:, 2].max() + sk_[:, 2].min()) / 2; rx = np.abs(sk_[(sk_[:, 1] > eye[1] + .03)][:, 0]).max(); rz = (sk_[:, 2].max() - sk_[:, 2].min()) / 2; cy = eye[1] + .012; ry = top - cy; print('skull', rx, ry, rz, zc)
def dome(low, o, prof=lambda v, t: 0., nt=33, nv=13, rim=.010, pw=2.25):
    """Skull-shaped shell; low(t): bottom edge height above eye line. t=0 is the face side."""
    a = np.linspace(-np.pi, np.pi, nt); g = np.zeros((nv + 1, nt, 3))
    for k, t in enumerate(a):
        c, s = np.cos(t), np.sin(t); yl = (low(t) + eye[1] - cy) / (ry + o); v0 = np.arcsin(np.clip(yl, -.99, .95))
        for i in range(nv + 1):
            v = np.pi / 2 + (v0 - np.pi / 2) * min(i, nv - 1) / (nv - 1); oo = o + prof(min(i, nv - 1) / (nv - 1), t) - (rim if i == nv else 0)
            ch, sh_ = max(np.cos(v), 0) ** (2 / pw), np.sign(np.sin(v)) * abs(np.sin(v)) ** (2 / pw)
            if v < 0: ch = np.cos(v * .45)
            g[i, k] = [s * ch * (rx + oo), cy + sh_ * (ry + oo), zc + c * ch * (rz + oo)]
    f = grid(g); cc = g.reshape(-1, 3); nn = np.cross(cc[f[:, 1]] - cc[f[:, 0]], cc[f[:, 2]] - cc[f[:, 0]]); f = f if (nn * (cc[f].mean(1) - [0, cy, zc])).sum() > 0 else f[:, ::-1]
    uv = np.stack(np.meshgrid(np.linspace(0, .8, nv + 1), a * .4, indexing='ij'), -1)[..., ::-1].reshape(-1, 2); emit(cc, f, uv, 2)
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
hel = lambda t: .040 - .062 * sm(abs(t), .75, 1.25) - .015 * sm(abs(t), 1.9, 2.5)
begin(); dome(hel, .024, lambda v, t: .004 * sm(v, .75, 1), 41, 15, .013)
end('helmet')
begin()   # rails, shroud, strap, pads
HP = lambda t, dy, o: np.array([np.sin(t) * (rx + .024 + o), eye[1] + dy, zc + np.cos(t) * (rz + .024 + o)])
for sg in (1, -1):
    p = HP(sg * 1.45, .040, .004); rbox(p, (.012, .022, .105), .004, 2, rotm(y=-sg * .08)); 
    tube([HP(sg * 1.15, .0, -.010), [sg * .070, eye[1] - .055, zc + .045], [sg * .048, eye[1] - .108, zc + .058], [0, eye[1] - .124, zc + .062]], .0045, 2, 6); tube([HP(sg * 2.1, -.01, -.012), [sg * .076, eye[1] - .055, zc + .02], [sg * .060, eye[1] - .092, zc + .048]], .004, 2, 6)
rbox(HP(0, .078, -.004), (.040, .042, .014), .004, 2, rotm(x=-.35)); end('helmet_kit')
begin()   # night vision tubes flipped up
b = HP(0, .115, .018); rbox(b, (.05, .03, .05), .008, 2)
for sg in (1, -1): tube([b + [sg * .032, .012, -.01], b + [sg * .032, .030, .035], b + [sg * .032, .036, .062]], [.016, .019, .021], 2, 12); rbox(b + [sg * .032, .037, .064], (.036, .036, .004), .002, 2)
end('nvg')
begin()
for sg in (1, -1): rbox((sg * (rx + .020), eye[1] - .012, zc - .005), (.034, .078, .060), .016, 2, n=4)
a = np.linspace(-1, 1, 15); tube([[np.sin(t * 1.62) * (rx + .016), eye[1] + .012 + np.cos(t * 1.62) * (ry + .012), zc - .005] for t in a], .007, 2, 6); tube([(rx + .02, eye[1] - .035, zc + .02), (rx - .002, eye[1] - .072, zc + .085), (.030, eye[1] - .078, zc + rz + .012)], .003, 2, 6); end('headset')
begin(); a = np.linspace(-1.35, 1.35, 23); g = np.zeros((5, 23, 3))
for i, (dy, e) in enumerate(((-.026, -.006), (-.022, .006), (0, .009), (.018, .006), (.021, -.004))):
    for k, t in enumerate(a): nose = np.exp(-(t / .13) ** 2) * (.014 if i < 2 else 0); g[i, k] = [np.sin(t) * (rx + .004 + e), eye[1] + dy + nose, zc + np.cos(t) * (rz + .010 + e)]
emit(g.reshape(-1, 3), grid(g, flipn=False), np.zeros((115, 2)), 2); f = F_[0]; cc = P_[0]; F_[0] = f if (np.cross(cc[f[:, 1]] - cc[f[:, 0]], cc[f[:, 2]] - cc[f[:, 0]]) * (cc[f].mean(1) - [0, eye[1], zc])).sum() > 0 else f[:, ::-1]; end('glasses')
begin(); dome(lambda t: .045 - .012 * sm(abs(t), .8, 2.4), .009, lambda v, t: .006 * np.sin(np.pi * v) , 33, 11, .006); end('cap')
def brim(name, r0, wid, droop, t0, t1):
    begin(); a = np.linspace(t0, t1, 27); g = []
    for u, dy in ((0, 0), (.5, -.004), (1, -.010), (1, -.014), (.5, -.009), (0, -.006)): g.append([[np.sin(t) * (rx + r0 + u * wid(t)), eye[1] + .047 - .010 * sm(abs(t), .8, 2.4) + dy - droop(t) * u, zc + np.cos(t) * (rz + r0 + u * wid(t))] for t in a])
    g = np.array(g); f = grid(g); c = np.cross(g.reshape(-1, 3)[f[:, 1]] - g.reshape(-1, 3)[f[:, 0]], g.reshape(-1, 3)[f[:, 2]] - g.reshape(-1, 3)[f[:, 0]]); up_ = c[:26 * 1, 1].sum(); emit(g.reshape(-1, 3), f if up_ > 0 else f[:, ::-1], g.reshape(-1, 3)[:, [0, 2]] * 4, 2); end(name)
brim('cap_brim', .006, lambda t: .072 * np.sqrt(max(0, 1 - (t / 1.02) ** 2)) + .001, lambda t: .012 + .02 * abs(t), -1.0, 1.0)
brim('cap_brim_back', .006, lambda t: .066 * np.sqrt(max(0, 1 - ((abs(t) - np.pi) / 1.02) ** 2)) + .001, lambda t: .02, np.pi - 1.0, np.pi + 1.0)
brim('boonie_brim', .006, lambda t: .058 + .008 * np.sin(3 * t), lambda t: .018 + .014 * np.sin(2 * t + 1), -np.pi, np.pi)
begin(); dome(lambda t: .034 - .055 * sm(abs(t), .8, 1.7), .010, lambda v, t: .010 * sm(v, .80, .86) + .004 * np.sin(np.pi * v), 33, 14, .008); end('beanie')
begin(); dome(lambda t: .035 - .050 * sm(abs(t), .8, 1.8), .013, lambda v, t: .005 * np.sin(v * 22 + 2 * np.sin(2 * t)) , 41, 16, .008); end('wrap')
begin(); dome(lambda t: .040 - .02 * sm(abs(t), .8, 2.), .013, lambda v, t: 0, 33, 12, .005); end('bandana')
begin()   # scarf folds round the neck
nk = rest['headPivot']
for k, (y, r, h_, z_) in enumerate(((1.505, .098, .030, .010), (1.535, .092, .026, .014), (1.482, .112, .028, .018))):
    a = np.linspace(0, 2 * np.pi, 33); tube([[np.sin(t) * r, y + .010 * np.sin(2 * t + k) - .016 * np.cos(t), nk[2] + z_ + np.cos(t) * r * 1.02] for t in a], [h_ * (1 + .15 * np.sin(3 * t + k)) for t in a], 1, 10)
rbox((.03, 1.42, .165), (.10, .13, .022), .010, 1, rotm(x=-.12, z=.2)); end('scarf')
begin()   # gas mask
g = []; a = np.linspace(-1.30, 1.30, 19)
for dy, e, sh in ((.034, .004, 1), (.026, .016, 1), (-.006, .018, .98), (-.040, .024, .92), (-.075, .022, .80), (-.105, .012, .66), (-.118, -.004, .55)): g.append([[np.sin(t) * (rx + e) * sh, eye[1] + dy, zc + .004 + np.cos(t) * (rz + e + .010 * np.exp(-(t / .5) ** 2) * (dy < 0))] for t in a])
g = np.array(g); emit(g.reshape(-1, 3), grid(g, flipn=False), g.reshape(-1, 3)[:, :2] * 4, 2); f = F_[0]; cc = P_[0]; F_[0] = f if (np.cross(cc[f[:, 1]] - cc[f[:, 0]], cc[f[:, 2]] - cc[f[:, 0]]) * (cc[f].mean(1) - [0, eye[1], zc])).sum() > 0 else f[:, ::-1]
fz = zc + rz + .034; tube([[0, eye[1] - .068, fz - .02], [0, eye[1] - .073, fz + .012], [0, eye[1] - .075, fz + .02]], [.030, .030, .024], 2, 14)
for sg in (1, -1): tube([[sg * .050, eye[1] - .082, fz - .035], [sg * .088, eye[1] - .096, fz - .012], [sg * .100, eye[1] - .100, fz - .005]], [.028, .034, .032], 2, 14)
end('gasmask')
begin()
for sg in (1, -1): c = np.array([sg * .034, eye[1] - .001, zc + rz * .93 + .022]); tube([c, c + [sg * .003, 0, .007]], [.028, .026], 2, 18); a = np.linspace(0, 2 * np.pi, 19); p = np.concatenate([[c + [sg * .003, 0, .0085]], [c + [sg * .003 + np.cos(t) * .026, np.sin(t) * .026, .007 - .002] for t in a]]); f = np.array([[0, i + 1, i + 2] for i in range(18)]); emit(p, f, np.zeros((20, 2)), 2)
end('mask_lens')
begin(); g = []; a = np.linspace(-1.15, 1.15, 17)     # ballistic visor
for dy, e in ((.050, .030), (.0, .036), (-.05, .040), (-.105, .040), (-.108, .036), (-.05, .036), (.0, .032), (.050, .026)): g.append([[np.sin(t) * (rx + e), eye[1] + dy, zc + np.cos(t) * (rz + e)] for t in a])
g = np.array(g); emit(g.reshape(-1, 3), grid(g), np.zeros((136, 2)), 2); f = F_[0]; cc = P_[0]; k = f[:len(f) // 14]; F_[0] = f if (np.cross(cc[k[:, 1]] - cc[k[:, 0]], cc[k[:, 2]] - cc[k[:, 0]]) * (cc[k].mean(1) - [0, eye[1], zc])).sum() > 0 else f[:, ::-1]; end('visor')
begin()   # armoured shoulder caps
for jn, nm, sg in ((3, 'leftShoulder', 1), (5, 'rightShoulder', -1)):
    c = rest[nm]; el = rest[nm.replace('Shoulder', 'Elbow')]; ax_ = nrm(el - c); out = np.array([sg, .55, 0]); out = nrm(out - ax_ * (out @ ax_)); sd = np.cross(ax_, out); a = np.linspace(-1.35, 1.35, 13); g = []
    for s_, r_ in ((-.045, .062), (-.03, .082), (.02, .088), (.07, .086), (.11, .080), (.112, .066)): g.append([c + ax_ * s_ + (np.cos(t) * out + np.sin(t) * sd) * r_ for t in a])
    g = np.array(g); f = grid(g); cc = g.reshape(-1, 3); f = f if (np.cross(cc[f[:, 1]] - cc[f[:, 0]], cc[f[:, 2]] - cc[f[:, 0]]) * (cc[f].mean(1) - c)).sum() > 0 else f[:, ::-1]; emit(cc, f, np.stack(np.meshgrid(np.linspace(0, .8, 6), a * .3, indexing='ij'), -1).reshape(-1, 2), jn)
end('shoulderpads')
begin()   # team armband, both upper arms
for jn, nm in ((3, 'leftShoulder'), (5, 'rightShoulder')):
    c = rest[nm]; el = rest[nm.replace('Shoulder', 'Elbow')]; ax_ = nrm(el - c); L_ = np.linalg.norm(el - c); sel = outfit['q'][ow[:, jn] > .8]; d = (sel - c) @ ax_; m = sel[np.abs(d - L_ * .52) < .03]; rr = m - c - ((m - c) @ ax_)[:, None] * ax_; cc0 = (rr.max(0) + rr.min(0)) / 2; e1 = nrm(np.cross(ax_, [0, 1, .3])); e2 = np.cross(ax_, e1); r1, r2 = np.abs((rr - cc0) @ e1).max() + .003, np.abs((rr - cc0) @ e2).max() + .003; a = np.linspace(0, 2 * np.pi, 21)
    g = np.array([[c + cc0 + ax_ * (L_ * .52 + s_) + e1 * np.cos(t) * (r1 + o) + e2 * np.sin(t) * (r2 + o) for t in a] for s_, o in ((-.031, -.004), (-.027, .008), (.027, .008), (.031, -.004))]); f = grid(g); cc = g.reshape(-1, 3); f = f if (np.cross(cc[f[:, 1]] - cc[f[:, 0]], cc[f[:, 2]] - cc[f[:, 0]]) * (cc[f].mean(1) - c - cc0 - ((cc[f].mean(1) - c - cc0) @ ax_)[:, None] * ax_)).sum() > 0 else f[:, ::-1]; emit(cc, f, np.zeros((84, 2)), jn)
end('armband')
begin(); 
for t, R0 in ((.0, 0), (np.pi - .001, np.pi)): p = tor(1.335, t, .054); rbox(p, (.075, .075, .006), .002, 1, rotm(y=R0))
end('patch')
begin()
for t, R0 in ((.0, 0), (np.pi - .001, np.pi)):
    p = tor(1.335, t, .058); rbox(p, (.055, .018, .006), .002, 1, rotm(y=R0)); rbox(p, (.018, .055, .006), .002, 1, rotm(y=R0))
end('patch_cross')

# ---------- First-person gloved hands: wrist at the origin, fingers -Z, palm down ----------
for g, sg_, name in (('R', -1, 'fp_hand_r'), ('L', 1, 'fp_hand_l')):
    wr, mid = shX(f'wrist.{g}'), shX(f'finger3-1.{g}'); d0 = nrm(mid - wr); side = nrm(shX(f'finger2-1.{g}') - shX(f'finger5-1.{g}')); n0 = nrm(np.cross(d0, side)); n0 = n0 if n0[1] < 0 else -n0; n0 = nrm(n0 - d0 * (n0 @ d0)); axis = np.cross(d0, n0)
    curls = ([.30, .55, .30], [.95, 1.10, .60], [1.0, 1.15, .65], [1.05, 1.15, .65]) if g == 'R' else ([.70, .90, .5], [.78, .95, .55], [.84, 1.0, .55], [.90, 1.0, .55])
    loc = {f'finger{fi}-{k + 1}.{g}': axrot(axis, curls[fi - 2][k]) for fi in range(2, 6) for k in range(3)}
    ta = nrm(shX(f'finger1-3.{g}') - shX(f'finger1-1.{g}')); tx = np.cross(ta, n0); loc.update({f'finger1-{k + 1}.{g}': axrot(tx, (.35, .45, .3)[k]) for k in range(3)})
    r2, p2 = [None] * nb, [None] * nb
    def fk2(i):
        if r2[i] is not None: return
        b = bones[i]
        if b['parent'] is None: r2[i], p2[i] = np.eye(3), head0[i]; return
        q_ = bi[b['parent']]; fk2(q_); r2[i] = r2[q_] @ loc.get(b['name'], np.eye(3)); p2[i] = p2[q_] + r2[q_] @ (head0[i] - head0[q_])
    for i in range(nb): fk2(i)
    r2, p2 = np.array(r2), np.array(p2); t2 = p2 - np.einsum('bij,bj->bi', r2, head0); hp = np.einsum('vb,bij,vj->vi', body['sk'], r2, body['p'], optimize=True) + body['sk'] @ t2
    Y_ = -n0; Z_ = -d0; X_ = np.cross(Y_, Z_); hp = (hp - wr) @ np.stack([X_, Y_, Z_], 1) * S * .94
    m = (handm[body['f']] > .02).any(1) & (body['q'][body['f']][:, :, 0].mean(1) * 0 + body['p'][body['f']][:, :, 0].mean(1) * sg_ > 0); f = body['f'][m]
    nn = vnormals(hp, f); add(name, hp + nn * .0022, f, np.eye(11, dtype=np.float32)[np.zeros(len(hp), int)], hp[:, [0, 2]] * 14, f, nn); print(name, len(f), hp[np.unique(f)].min(0).round(3), hp[np.unique(f)].max(0).round(3))

# ---------- Write GLB ----------
bin_ = bytearray(); views, acc, meshes, nodes = [], [], [], []
def acc_add(a, typ, ct, tgt, mm=False):
    while len(bin_) % 4: bin_.append(0)
    views.append(dict(buffer=0, byteOffset=len(bin_), byteLength=a.nbytes, target=tgt)); bin_.extend(a.tobytes()); d = dict(bufferView=len(views) - 1, componentType=ct, count=len(a), type=typ)
    if mm: d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    acc.append(d); return len(acc) - 1
for n, m in MODS.items():
    at = dict(POSITION=acc_add(m['p'], 'VEC3', 5126, 34962, True), NORMAL=acc_add(m['n'], 'VEC3', 5126, 34962), TEXCOORD_0=acc_add(m['uv'], 'VEC2', 5126, 34962), JOINTS_0=acc_add(m['j'], 'VEC4', 5121, 34962), WEIGHTS_0=acc_add(m['w'], 'VEC4', 5126, 34962))
    meshes.append(dict(name=n, primitives=[dict(attributes=at, indices=acc_add(m['i'], 'SCALAR', 5125, 34963))])); nodes.append(dict(name=n, mesh=len(meshes) - 1))
info = dict(joints={k: v.round(5).tolist() for k, v in rest.items()}, gun=list(GUN))
js = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))), extras=info)], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(bin_))])).encode(); js += b' ' * (-len(js) % 4); bin_ += b'\0' * (-len(bin_) % 4)
open(RAW, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(js) + len(bin_)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(bin_)) + b'BIN\0' + bin_)
print({n: len(m['i']) // 3 for n, m in MODS.items()})

# ---------- Textures ----------
rng = np.random.default_rng(3)
def noise(n, cells):
    a = np.zeros((n, n))
    for c, w in cells: g = rng.random((c, c)); g = np.pad(g, 1, 'wrap'); a += w * np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((n + 2 * n // c, n + 2 * n // c), Image.BICUBIC), np.float32)[n // c:n // c + n, n // c:n // c + n] / 255
    return a / sum(w for _, w in cells)
w_ = lambda a, n, q_=82: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(OUT + n + '.webp', quality=q_, method=6)
def crop(f, n, N=1024):
    im = Image.open(A + 'textures/' + f).convert('RGB'); X, Y = im.size; out = Image.new('RGB', (N, N)); ey = Image.open(A + 'textures/eyes_brown.png').convert('RGB')
    for src, bx_, sl in ((im, BA, SA), (im, BB, SB), (ey, None, SE)):
        c = src if bx_ is None else src.crop((int(bx_[0][0] * X), int((1 - bx_[1][1]) * Y), int(bx_[1][0] * X), int((1 - bx_[0][1]) * Y)))
        out.paste(c.resize((int(sl[2] * N), int(sl[3] * N)), Image.LANCZOS), (int(sl[0] * N), int((1 - sl[1] - sl[3]) * N)))
    out.save(OUT + n + '.webp', quality=84, method=6)
def raster(vals, N=1024):
    """Vertex values -> atlas image (face and neck islands)"""
    out = np.zeros((N, N)); 
    for m, o in ((isA, 0), (isB, nu)):
        for f, u in zip(body['f'][m], body['u'][m] + o):
            v = vals[f]
            if v.max() <= 0: continue
            q_ = hu[u] * N; q_[:, 1] = N - q_[:, 1]; lo_, hi_ = np.floor(q_.min(0)).astype(int) - 1, np.ceil(q_.max(0)).astype(int) + 1; lo_ = np.maximum(lo_, 0); hi_ = np.minimum(hi_, N - 1)
            X_, Y_ = np.meshgrid(np.arange(lo_[0], hi_[0] + 1) + .5, np.arange(lo_[1], hi_[1] + 1) + .5); a_, b_, c_ = q_; dn = (b_[1] - c_[1]) * (a_[0] - c_[0]) + (c_[0] - b_[0]) * (a_[1] - c_[1])
            if abs(dn) < 1e-9: continue
            w0 = ((b_[1] - c_[1]) * (X_ - c_[0]) + (c_[0] - b_[0]) * (Y_ - c_[1])) / dn; w1 = ((c_[1] - a_[1]) * (X_ - c_[0]) + (a_[0] - c_[0]) * (Y_ - c_[1])) / dn; w2 = 1 - w0 - w1
            i_ = (w0 >= -.15) & (w1 >= -.15) & (w2 >= -.15); sl = out[lo_[1]:hi_[1] + 1, lo_[0]:hi_[0] + 1]; sl[i_] = np.maximum(sl[i_], np.clip(w0 * v[0] + w1 * v[1] + w2 * v[2], 0, 1)[i_])
    return out
hairm = np.maximum(raster(beardv) * .80, raster(scalpv) * .86); grain = np.asarray(Image.fromarray((rng.random((1024, 1024)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)), np.float32) / 255; grain = np.clip((grain - .5) * 3 + .5, 0, 1)
def hairy(n, col):
    im = np.asarray(Image.open(OUT + n + '.webp').convert('RGB'), np.float32) / 255; a_ = np.clip(hairm * 1.25 - (1 - hairm) * grain * .7, 0, 1)[..., None]; h_ = np.array(col) / 255 * (.65 + .7 * grain[..., None]); w_(im * (1 - a_) + h_ * a_, n + '_hair', 84)
for n, f in dict(skin0='skin_young_caucasian_male', skin1='skin_middleage_caucasian_male', skin2='skin_young_asian_male', skin3='skin_young_african_male').items(): crop(f + '.jpg', n)
for n, c in dict(skin0=(44, 32, 23), skin1=(34, 25, 18), skin2=(24, 19, 16), skin3=(16, 13, 11)).items(): hairy(n, c)
for n in ('skin2', 'skin3'): os.remove(OUT + n + '.webp')
for h in ('hair_short02',): Image.open(A + 'textures/' + h + '.png').convert('RGBA').resize((512, 512), Image.LANCZOS).save(OUT + h + '.webp', quality=80)
Image.open(A + 'textures/outfit_male_casualsuit03_normal.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(OUT + 'cloth_normal.webp', quality=88)
lum = np.asarray(Image.open(A + 'textures/outfit_male_casualsuit03_solid.jpg').convert('L').resize((1024, 1024), Image.LANCZOS), np.float32) / 255
bl = np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(60)), np.float32) / 255; det = np.clip(lum / np.maximum(bl, .05), .55, 1.45)
nm = np.asarray(Image.open(A + 'textures/outfit_male_casualsuit03_normal.jpg').convert('RGB').resize((1024, 1024)), np.float32) / 255; ao = np.clip(nm[..., 2] * 1.15 - .1, .35, 1)
weave = 1 + .05 * (rng.random((1024, 1024)) - .5); det = (det * .55 + .45) * ao * weave
def camo(name, cols, cells=((9, 1), (22, .5)), cuts=(.42, .53, .62)):
    a, b = noise(1024, cells), noise(1024, ((13, 1), (30, .6))); out = np.zeros((1024, 1024, 3)) + np.array(cols[0]) / 255
    if len(cols) > 1: out[a > cuts[1]] = np.array(cols[1]) / 255
    if len(cols) > 2: out[b > cuts[1] + .02] = np.array(cols[2]) / 255
    if len(cols) > 3: out[(a < cuts[0]) & (b < .5)] = np.array(cols[3]) / 255
    w_(out * det[..., None], 'cloth_' + name)
camo('navy', [(42, 54, 74)]); camo('black', [(38, 40, 44)]); camo('grey', [(104, 110, 116), (78, 84, 92), (58, 62, 70), (130, 134, 138)])
camo('woodland', [(92, 98, 66), (62, 72, 44), (74, 58, 40), (112, 110, 78)]); camo('desert', [(178, 154, 116), (150, 122, 86), (120, 96, 66), (196, 176, 140)]); camo('tan', [(140, 116, 82)]); camo('brown', [(84, 68, 52)])
# Gear fabric: 1000D nylon with webbing rows
n = 512; Y, X = np.mgrid[0:n, 0:n]; web = ((Y % 128) < 62).astype(np.float32); st = ((X % 128) < 5) & (web > 0); h = web * .8 + .10 * (np.sin(X * np.pi / 2) * np.sin(Y * np.pi / 2)) + .05 * rng.random((n, n)); h[st] -= .35
gx_, gy_ = (np.roll(h, -1, 1) - np.roll(h, 1, 1)), (np.roll(h, 1, 0) - np.roll(h, -1, 0)); v = nrm(np.dstack([-gx_ * .9, -gy_ * .9, np.ones_like(h)])); w_(v * .5 + .5, 'gear_normal', 85)
g_ = .80 + .14 * web + .08 * (rng.random((n, n)) - .5) + .18 * (noise(n, ((6, 1), (15, .6))) - .5); g_[st] *= .75; w_(np.repeat(g_[..., None], 3, 2), 'gear')
