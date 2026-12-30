"""Builds public/textures + public/hdri from CC0 photo scans (Poly Haven / ambientCG).
Usage: python3 build_textures.py <npmassets dir>   (sources: see public/textures/README.md)
"""
import sys, os, numpy as np
from PIL import Image, ImageFilter
R = sys.argv[1].rstrip('/') + '/'
OUT = os.path.join(os.path.dirname(__file__), '../../public/')
PH = R + 'more/mav/package/Textures/PolyHaven/'; AC = R + 'more/mav/package/Textures/ambientCG/'
AF = R + 'aframe-enviropacks/package/asset/'; FI = R + 'dec/f/'
rng = np.random.default_rng(7)
def rd(p, n=1024, mode='RGB'): return np.asarray(Image.open(p).convert(mode).resize((n, n), Image.LANCZOS), np.float32) / 255
def save(d, name, a, q=82):
    os.makedirs(OUT + 'textures/' + d, exist_ok=True)
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}textures/{d}/{name}.webp', quality=q, method=6)
def grade(a, mean=None, sat=1., amt=1.):
    """Move the average colour to `mean` (0-255) keeping the photo's own variation."""
    g = a.mean(2, keepdims=True); a = g + (a - g) * sat
    if mean is not None: a = a * (1 - amt) + a * (np.array(mean, np.float32) / 255 / np.maximum(a.mean((0, 1)), .02)) * amt
    return a
def orm(ao, rough, metal=0., n=512):
    f = lambda x: np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype(np.uint8)).resize((n, n), Image.LANCZOS), np.float32) / 255 if isinstance(x, np.ndarray) else np.full((n, n), x, np.float32)
    return np.dstack([f(ao), f(rough), f(metal)])
def flip(n): n = n.copy(); n[..., 1] = 1 - n[..., 1]; return n
def put(d, alb, nor, o): save(d, 'albedo', alb); save(d, 'normal', nor, 88); save(d, 'orm', o, 80); print(d)
def ph(name): return rd(f'{PH}{name}/{name}_diff_1k.jpg'), rd(f'{PH}{name}/{name}_nor_gl_1k.jpg')
def ms(p): a = rd(p, mode='RGBA'); return 1 - a[..., 3], a[..., 0], a[..., 1]      # rough, metal, (ao in masks)
def fit(n): return rd(f'{FI}{n}.albedo.png', 1024), rd(f'{FI}{n}.normal.png', 1024), rd(f'{FI}{n}.orm.png', 512)

a, n, o = fit('wall.stone'); put('sandstone', grade(a, (196, 168, 124), 1.0, .8), n, orm(1., .55 + .45 * o[..., 1], n=512))
a, n, o = fit('wall.brick-red'); put('brick', grade(a, (142, 88, 64), .85, .8), n, o * [1, 1, 0])
a, n = ph('coast_sand_01'); r, _, ao = ms(PH + 'coast_sand_01/coast_sand_01_mask_1k.png'); put('sand_floor', grade(a, (188, 158, 116), 1.1, .9), n, orm(ao, r))
a, n = ph('forrest_ground_01'); r, _, ao = ms(PH + 'forrest_ground_01/forrest_ground_01_mask_1k.png'); put('grass', grade(a, (98, 112, 58), 1.15, .75), n, orm(ao, r))
a, n = ph('snow_02'); r, _, ao = ms(PH + 'snow_02/snow_02_mask_1k.png'); put('snow', grade(.45 + a * .55, (214, 220, 228)), n, orm(ao, r))
a, n = ph('clean_asphalt'); put('asphalt', grade(a, (92, 92, 92)), n, orm(rd(PH + 'clean_asphalt/clean_asphalt_ao_1k.jpg', mode='L'), ms(PH + 'clean_asphalt/clean_asphalt_MetallicSmoothness.png')[0]))
a, n = ph('floor_tiles_08'); put('tiles', grade(a, (150, 132, 116), .8, .9), n, orm(rd(PH + 'floor_tiles_08/floor_tiles_08_ao_1k.jpg', mode='L'), ms(PH + 'floor_tiles_08/floor_tiles_08_MetallicSmoothness.png')[0]))
a, n = ph('plaster_grey_04'); put('plaster', grade(a, (200, 180, 150), 1.2), n, orm(rd(PH + 'plaster_grey_04/plaster_grey_04_ao_1k.jpg', mode='L'), ms(PH + 'plaster_grey_04/plaster_grey_04_MetallicSmoothness.png')[0]))
C = AC + 'Concrete008/Concrete008_'
a = rd(C + '1K-JPG_Color.jpg'); st = ph('plaster_grey_04')[0].mean(2, keepdims=True); st /= st.mean()
put('concrete', grade(a * (.55 + .45 * st), (142, 140, 135)), rd(C + '1K-JPG_NormalGL.jpg'), orm(rd(C + '1K-JPG_AmbientOcclusion.jpg', mode='L'), .82))
B = AF + 'brown_planks_04_2k_jpg/brown_planks_04_'
pa, pn = rd(B + 'diff_2k.jpg'), rd(B + 'nor_2k.jpg'); prough, pao = rd(B + 'rough_2k.jpg', mode='L'), rd(B + 'ao_2k.jpg', mode='L')
put('wood_planks', grade(pa, (134, 104, 74), .9), pn, orm(pao, prough))
# Rust mask from a real rock scan
rock = rd(PH + 'rock_face_03/rock_face_03_diff_1k.jpg'); rk = np.asarray(Image.fromarray((rock.mean(2) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), np.float32) / 255
rk = (rk - rk.min()) / (rk.max() - rk.min())
def nor_from_h(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k
    v = np.dstack([-gx, -gy, np.ones_like(h)]); return v / np.linalg.norm(v, axis=2, keepdims=True) * .5 + .5
met = rd(AC + 'Metal041A/Metal041A_1K-JPG_Color.jpg'); mr = ms(AC + 'Metal041A/Metal041A_MetallicSmoothness.png')[0]
rust = np.clip((rk - .62) * 5, 0, 1)[..., None]
put('metal', grade(met, (112, 116, 120)) * (1 - rust * .75) + grade(rock, (112, 70, 44)) * rust * .75, rd(AC + 'Metal041A/Metal041A_1K-JPG_NormalGL.jpg'), orm(1., np.clip(mr * .5 + .25 + rust[..., 0] * .4, 0, 1), 1 - rust[..., 0] * .8))
# Shipping container panel: ribs + rails + rust, one albedo per paint
N = 1024; x = np.arange(N) / N; ph_ = (x * 14) % 1
rib = np.clip(np.minimum((ph_ - .12) / .13, (.88 - ph_) / .13), 0, 1); h = np.tile(rib, (N, 1)); y = np.arange(N)[:, None] / N
rail = ((y < .045) | (y > .955)); h = np.where(rail, 1.15, h); edge = np.clip(1 - np.abs(np.minimum(np.abs(y - .045), np.abs(y - .955))) / .012, 0, 1)
hb = np.asarray(Image.fromarray((h / 1.15 * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255
cn = nor_from_h(hb, 9.); cao = .6 + .4 * hb
rr = np.clip((rk + (y > .88) * .10 + (y < .06) * .08 + (1 - hb) * .05 - .66) * 6, 0, 1)
streak = np.asarray(Image.fromarray((rr * 255).astype(np.uint8)).resize((N, 48)).resize((N, N)), np.float32) / 255
rr3 = np.clip(rr + streak * .18, 0, 1)[..., None]; dirt = (.80 + .28 * st) * (.9 + .1 * hb[..., None])
save('container', 'normal', cn, 90); save('container', 'orm', orm(cao, .48 + .42 * rr3[..., 0], .35 * (1 - rr3[..., 0])), 80)
for c, col in dict(red=(146, 52, 40), blue=(42, 88, 130), green=(52, 98, 68)).items():
    save('container', 'albedo_' + c, (np.array(col) / 255 * dirt) * (1 - rr3) + grade(rock, (122, 66, 36)) * rr3, 84)
print('container')
# Crate face: real planks inside a raised frame
f = 118; ca = grade(pa, (152, 116, 78), .95).copy(); cn2 = pn.copy(); fa = grade(np.rot90(pa), (126, 92, 58), .95); fn = np.rot90(pn).copy(); fn[..., 0], fn[..., 1] = 1 - np.rot90(pn)[..., 1], np.rot90(pn)[..., 0]
Y, X = np.mgrid[0:N, 0:N]; top = (Y < f) | (Y >= N - f); side = ((X < f) | (X >= N - f)) & ~top
hor = np.rot90(pa); ga = grade(pa, (126, 92, 58), .95)
diag = (np.abs(X - Y) < f * .62) & ~top & ~side
def rot(img, ang): return np.asarray(Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).rotate(ang, Image.BICUBIC, expand=False), np.float32) / 255
big = np.concatenate([np.concatenate([ga, ga], 1)] * 2, 0); da = rot(big, -45)[N // 2:N // 2 + N, N // 2:N // 2 + N]
ca[top] = ga[top]; ca[side] = fa[side]; ca[diag] = da[diag]
H = np.where(top | side, 1., np.where(diag, .8, .0)).astype(np.float32); Hb = np.asarray(Image.fromarray((H * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)), np.float32) / 255
sh = np.asarray(Image.fromarray((H * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(22)), np.float32) / 255
occ = np.where(H == 0, 1 - .6 * np.clip(sh * 1.6, 0, 1), np.where(diag, 1 - .3 * np.clip((sh - .7) * 2, 0, 1), 1)); en = nor_from_h(Hb, 5.)
cn2 = cn2 + (en - .5)
for cx, cy in [(f // 2, f // 2), (N - f // 2, f // 2), (f // 2, N - f // 2), (N - f // 2, N - f // 2)]:
    for dx, dy in [(-22, -22), (22, 22)]: ca[(X - cx - dx) ** 2 + (Y - cy - dy) ** 2 < 60] = .16
put('wood_crate', ca * (.45 + .55 * occ[..., None]), cn2, orm(pao * occ, prough))

# ---- Skies: small HDR for lighting + tone-mapped picture for the background ----
def down(f, w, h): return f.reshape(h, f.shape[0] // h, w, f.shape[1] // w, 3).mean((1, 3))
def write_hdr(p, f):
    m = f.max(2); e = np.where(m > 1e-9, np.floor(np.log2(np.maximum(m, 1e-9))) + 1, 0); b = np.zeros(f.shape[:2] + (4,), np.uint8)
    b[..., :3] = np.clip(f * (256 / np.exp2(e))[..., None], 0, 255); b[..., 3] = e + 128; H, W = m.shape
    with open(p, 'wb') as o:
        o.write(f'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y {H} +X {W}\n'.encode())
        for yy in range(H):
            o.write(bytes([2, 2, W >> 8, W & 255]))
            for c in range(4):
                for i in range(0, W, 128): s = b[yy, i:i + 128, c]; o.write(bytes([len(s)]) + s.tobytes())
os.makedirs(OUT + 'hdri', exist_ok=True)
for out, src, avg, key in [('day', 'kloofendal_48d_partly_cloudy_puresky_2k', .62, .44), ('sunset', 'the_sky_is_on_fire_2k', .55, .36), ('winter', 'winter_lake_01_2k', .70, .50), ('field', 'abandoned_tank_farm_02_2k', .62, .44)]:
    f = np.load(R + 'hdrnpy/' + src + '.npy').astype(np.float32); HH = f.shape[0]
    L = f.mean(2); med = np.median(L[:HH // 2]); sun = np.unravel_index(L[:HH // 2 + 20].argmax(), L[:HH // 2 + 20].shape)
    if out == 'day':   # the puresky mirrors itself below the horizon: replace that with sun-lit ground haze
        hz = f[HH // 2 - 30:HH // 2 - 6].mean((0, 1)); v = np.clip((np.arange(HH) - HH / 2 + 8) / 60, 0, 1)[:, None, None]
        f = f * (1 - v) + hz * np.array([.95, .82, .66]) * (.95 - .35 * v) * v
    e = np.minimum(f / med, 8.); e *= avg / down(e, 512, 256).mean(); write_hdr(f'{OUT}hdri/{out}.hdr', down(e, 256, 128))
    g = f / med * key; t = (g * (2.51 * g + .03)) / (g * (2.43 * g + .59) + .14); t = np.clip(t, 0, 1) ** (1 / 2.2)
    Image.fromarray((t * 255).astype(np.uint8)).save(f'{OUT}hdri/{out}_sky.webp', quality=86, method=6)
    print(out, 'sun u,v', round(sun[1] / f.shape[1], 3), round(sun[0] / HH, 3), 'horizon', (t[HH // 2 - 24:HH // 2 - 4].mean((0, 1)) * 255).astype(int))
