"""dung.py VIDEO tu.json cau.txt RA.mp4 [--giong GHI_AM --tai GIAY --goc 0.35] [--tieu-de "Dòng lớn|dòng phụ|English"] [--x 0.5 --y 0.803] [--co 11] [--thu]
cau.txt: mỗi dòng một câu, "tiếng Việt | English"; muốn tự chọn chỗ xuống hàng thì đặt " / ". Mốc giây tự khớp theo tu.json."""
import argparse, json, os, re, subprocess, sys, unicodedata
from difflib import SequenceMatcher
from PIL import Image, ImageDraw, ImageFilter, ImageFont

F = os.path.expanduser('~/.cache/phu-de/f/'); FPS = 30
VIET, ANH, ANH_MIN, RONG = 5.2, 40, 32, 960  # cỡ chữ Việt = --co x 5.2; Anh 40, dài quá thì thu tới 32; tính trên khung ngang 1080
p = argparse.ArgumentParser()
for a in ('video', 'tu', 'cau', 'ra'): p.add_argument(a)
p.add_argument('--giong'); p.add_argument('--tai', type=float, default=0); p.add_argument('--goc', type=float)
p.add_argument('--tieu-de'); p.add_argument('--x', type=float, default=.5); p.add_argument('--y', type=float, default=2056 / 2560); p.add_argument('--co', type=float, default=11)
p.add_argument('--thu', action='store_true', help='chỉ khớp giờ và kiểm tra, không dựng')
o = p.parse_args()

def font(ten, n, **truc):
    f = ImageFont.truetype(F + ten + '.ttf', max(1, round(n)))
    ax = f.get_variation_axes(); f.set_variation_by_axes([truc.get('w', 400) if b'eight' in a['name'] else min(32, max(14, n)) for a in ax]); return f

# ---- khớp chữ đã sửa với mốc giây máy nghe ----
goc_ = lambda s: re.sub(r'[^\w]', '', unicodedata.normalize('NFC', s.lower()))
tu = json.load(open(o.tu, encoding='utf-8')); cau = []
for i, l in enumerate(open(o.cau, encoding='utf-8'), 1):
    l = unicodedata.normalize('NFC', l).strip()
    if not l or l.startswith('#'): continue
    vi, _, en = map(str.strip, l.partition('|'))
    if not vi or not en: sys.exit(f'Dòng {i} thiếu tiếng Việt hoặc tiếng Anh: {l}')
    cau.append({'vi': ' '.join(vi.replace(' / ', ' ').split()), 'en': en, 'chia': [t.strip() for t in vi.split(' / ')]})
if not cau: sys.exit('cau.txt chưa có câu nào')
moi = [(k, goc_(w)) for k, c in enumerate(cau) for w in c['vi'].split() if goc_(w)]; cu = [goc_(w['w']) for w in tu]
gio = [None] * len(moi); sot = []
for tag, i1, i2, j1, j2 in SequenceMatcher(None, cu, [w for _, w in moi], autojunk=False).get_opcodes():
    if (i2 - i1) - (j2 - j1) >= 3: sot.append(f"{tu[i1]['a']:.1f}–{tu[i2 - 1]['b']:.1f} giây: {' '.join(w['w'] for w in tu[i1:i2])}")
    if tag == 'equal':
        for d in range(i2 - i1): gio[j1 + d] = (tu[i1 + d]['a'], tu[i1 + d]['b'])
    elif tag == 'replace':  # chữ được sửa: chia theo đúng khoảng giờ của chữ bị thay
        for d in range(j2 - j1):
            u, v = i1 + (i2 - i1) * d / (j2 - j1), i1 + (i2 - i1) * (d + 1) / (j2 - j1)
            at = lambda q, end: (lambda n: tu[n]['a'] + (tu[n]['b'] - tu[n]['a']) * (q - n))(min(len(tu) - 1, max(0, int(q) - (1 if end and q == int(q) else 0))))
            gio[j1 + d] = (at(u, False), at(v, True))
khop = sum(g is not None for g in gio)
if khop < .5 * len(moi): sys.exit(f'Chỉ khớp được {khop}/{len(moi)} chữ với lời máy nghe. Kiểm tra lại cau.txt có đúng video này không.')
for k, c in enumerate(cau):
    g = [gio[i] for i, (q, _) in enumerate(moi) if q == k and gio[i]]
    if not g: sys.exit(f'Không tìm thấy mốc giây cho câu {k + 1}: {c["vi"]}. Gộp vào câu bên cạnh.')
    c['a'], c['b'] = max(0, g[0][0] - .05), g[-1][1]
info = json.loads(subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', o.video]))
v = next(s for s in info['streams'] if s['codec_type'] == 'video' and not s.get('disposition', {}).get('attached_pic'))
co_tieng = any(s['codec_type'] == 'audio' for s in info['streams']); dur = float(v.get('duration') or info['format']['duration'])
if o.giong:
    for c in cau: c['a'] += o.tai; c['b'] += o.tai
for i, c in enumerate(cau):  # giữ chữ thêm chút cho dễ đọc, nối liền khi nghỉ ngắn
    sau = cau[i + 1]['a'] if i + 1 < len(cau) else dur
    if sau <= c['a'] + .1: sys.exit(f'Câu {i + 1} và {i + 2} bị ngược giờ. Kiểm tra thứ tự lời nói.')
    c['b'] = sau if sau - c['b'] < .6 else min(sau, max(c['b'] + .25, c['a'] + .8))
if cau[-1]['a'] >= dur: sys.exit('Lời nói dài hơn video')

# ---- vẽ chữ ----
w, h = v['width'], v['height']
xoay = next((int(d['rotation']) for d in v.get('side_data_list', []) if 'rotation' in d), 0)
if abs(xoay) % 180 == 90: w, h = h, w
k = 1080 / min(w, h); W, H = round(w * k / 2) * 2, round(h * k / 2) * 2
fv = font('hanken', o.co * VIET, w=600); LH = round(o.co * VIET * 1.2)
def hang(t, chia):  # vừa thì một hàng, dài thì hai hàng đều nhau
    if len(chia) > 1: return chia if len(chia) == 2 and max(map(fv.getlength, chia)) <= RONG else None
    if fv.getlength(t) <= RONG: return [t]
    q = t.split(); best = min(((max(fv.getlength(' '.join(q[:i])), fv.getlength(' '.join(q[i:]))), i) for i in range(1, len(q))), default=None)
    return [' '.join(q[:best[1]]), ' '.join(q[best[1]:])] if best and best[0] <= RONG else None
loi = []
for i, c in enumerate(cau, 1):
    c['h'] = hang(c['vi'], c['chia']); n = ANH
    while font('inter', n, w=500).getlength(c['en']) > RONG and n > ANH_MIN: n -= 1
    c['n'] = n
    if c['h'] is None: loi.append(f'câu {i} tiếng Việt quá dài, tách ra: {c["vi"]}')
    if font('inter', n, w=500).getlength(c['en']) > RONG: loi.append(f'câu {i} tiếng Anh dài hơn 1 hàng, rút gọn: {c["en"]}')
for i, c in enumerate(cau, 1): print(f"{i:3} {c['a']:6.2f}–{c['b']:6.2f}  {' / '.join(c['h'] or [c['vi']])}  |  {c['en']}")
for t in sot: print('CHÚ Ý, lời máy nghe chưa có trong cau.txt:', t)
for i, c in enumerate(cau, 1):
    if c['b'] - c['a'] > 6: print(f'CHÚ Ý, câu {i} hiện {c["b"] - c["a"]:.1f} giây, coi lại có sót lời không')
if loi: sys.exit('CHƯA DỰNG:\n' + '\n'.join(loi))
if o.thu: sys.exit(0)
def chu(im, ds):  # bóng mềm rồi chữ
    b = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(b)
    for x, y, t, f, m, neo in ds: d.text((x, y + 2), t, font=f, fill=(0, 0, 0, 200), anchor=neo)
    im = Image.alpha_composite(im, b.filter(ImageFilter.GaussianBlur(3))); d = ImageDraw.Draw(im)
    for x, y, t, f, m, neo in ds: d.text((x, y), t, font=f, fill=m, anchor=neo)
    return im
SH = 2 * LH + 74; y0 = min(H - SH, max(0, round(H * o.y) - 2 * LH))  # hàng Việt cuối luôn kết thúc ở --y, Anh ngay dưới
def ve(c):
    fa = font('inter', c['n'], w=500); r = max([fv.getlength(t) for t in c['h']] + [fa.getlength(c['en'])]) / 2 + 20; x = min(W - r, max(r, W * o.x)); T = (255, 255, 255, 255)
    ds = [(x, 2 * LH - (len(c['h']) - 1 - i) * LH - LH * .28, t, fv, T, 'ms') for i, t in enumerate(c['h'])] + [(x, 2 * LH + 46, c['en'], fa, T, 'ms')]
    return chu(Image.new('RGBA', (W, SH), (0, 0, 0, 0)), ds).tobytes()
vao, loc, lop = ['-i', o.video, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W}x{SH}', '-r', str(FPS), '-i', 'pipe:0'], [], '[v]'
hinh = f'[0:v:0]fps={FPS},'
if v.get('color_transfer') in ('arib-std-b67', 'smpte2084'):
    hinh += 'zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,'
loc.append(hinh + f'scale={W}:{H},setsar=1,format=yuv420p[v]')
if o.tieu_de:  # góc trái trên, đo theo video đã đăng
    d = (o.tieu_de.split('|') + ['', ''])[:3]; x, y, ds = 45 / 1080 * W, 202 / 1920 * H, []; f1 = font('lora', 66, w=600)
    dong = []
    for t in d[0].strip().split():
        if dong and f1.getlength(dong[-1] + ' ' + t) <= 720: dong[-1] += ' ' + t
        else: dong.append(t)
    for i, t in enumerate(dong): y += 66 if not i else 67; ds.append((x, y, t, f1, (255, 255, 255, 255), 'ls'))
    for t, ten, n, m, g in ((d[1], 'inter', 40, (255, 255, 255, 255), 50), (d[2], 'inter-nghieng', 33, (236, 150, 120, 255), 44)):
        if t.strip():
            while font(ten, n).getlength(t.strip()) > W - 2 * x: n -= 1
            y += g; ds.append((x, y, t.strip(), font(ten, n), m, 'ls'))
    png = o.ra + '.tieu-de.png'; chu(Image.new('RGBA', (W, H), (0, 0, 0, 0)), ds).save(png); vao += ['-i', png]; loc.append('[v][2:v]overlay=0:0[v2]'); lop = '[v2]'
loc.append(f'{lop}[1:v]overlay=0:{y0}:eof_action=pass,format=yuv420p[ra]')
goc = o.goc if o.goc is not None else (.35 if o.giong else 1); tieng, ra = [], ['-map', '[ra]']
if co_tieng: loc.append(f'[0:a:0]aresample=48000:async=1:first_pts=0,volume={goc}[g]'); tieng.append('[g]')
if o.giong: loc.append(f'[{3 if o.tieu_de else 2}:a:0]aresample=48000,adelay={round(o.tai * 1000)}:all=1[l]'); vao += ['-i', o.giong]; tieng.append('[l]')
if tieng:
    loc.append(''.join(tieng) + f'amix=inputs={len(tieng)}:normalize=0:duration=longest,alimiter=limit=0.97:level=0[am]'); ra += ['-map', '[am]', '-c:a', 'aac', '-b:a', '192k', '-ac', '2']
rate = int(min(12e6, max(3e6, 95e6 * 8 / dur - 2e5)))
cmd = ['ffmpeg', '-v', 'error', '-y', *vao, '-filter_complex', ';'.join(loc), *ra, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-maxrate', str(rate), '-bufsize', str(rate * 2), '-t', str(dur), '-movflags', '+faststart', o.ra]
ff = subprocess.Popen(cmd, stdin=subprocess.PIPE); trong = bytes(W * SH * 4); i, dang, anh = 0, None, trong
try:
    for n in range(int(dur * FPS) + 2):
        t = n / FPS
        while i < len(cau) and t >= cau[i]['b']: i += 1
        co = i if i < len(cau) and t >= cau[i]['a'] else None
        if co != dang: dang = co; anh = trong if co is None else ve(cau[co])
        ff.stdin.write(anh)
    ff.stdin.close()
except BrokenPipeError: pass
loi = ff.wait()
if o.tieu_de: os.remove(png)
if loi: sys.exit('ffmpeg lỗi')
print(f'{o.ra}: {W}x{H}, {dur:.1f} giây, {os.path.getsize(o.ra) / 1e6:.1f} MB, {len(cau)} câu')
