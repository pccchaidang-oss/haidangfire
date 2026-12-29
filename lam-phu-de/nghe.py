"""nghe.py FILE tu.json : nghe video hoặc file ghi âm, ghi từng chữ kèm mốc giây; in lời theo chỗ nghỉ để soát."""
import json, os, subprocess, sys, unicodedata, numpy as np
from faster_whisper import WhisperModel
from faster_whisper.vad import VadOptions, get_speech_timestamps
src, out = sys.argv[1:3]
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], stdout=subprocess.PIPE)
if raw.returncode or not raw.stdout: sys.exit('File không có tiếng')
x = np.frombuffer(raw.stdout, np.float32)
if np.abs(x).max() < 1e-3: sys.exit('File gần như im lặng, không nghe thấy tiếng nói')
D = os.path.expanduser('~/.cache/phu-de/')
noi = [(t['start'] / 16000, t['end'] / 16000) for t in get_speech_timestamps(x, VadOptions(min_silence_duration_ms=160, speech_pad_ms=60, max_speech_duration_s=14))]
if not noi: sys.exit('Không nghe thấy tiếng nói')
khuc = []  # gom thành khúc tối đa 14 giây, luôn cắt ở chỗ nghỉ để không đứt chữ
for a, b in noi:
    if khuc and b - khuc[-1][0] <= 14 and a - khuc[-1][1] < 1.5: khuc[-1][1] = b
    else: khuc.append([a, b])
def nghe(bo):
    m = WhisperModel(D + bo, device='cpu', compute_type='int8', cpu_threads=os.cpu_count()); tu = []
    for n, (a, b) in enumerate(khuc, 1):
        o = max(0, a - .15)
        for s in m.transcribe(x[int(o * 16000):int((b + .2) * 16000)], language='vi', beam_size=5, word_timestamps=True, condition_on_previous_text=False)[0]:
            for w in s.words:
                t = unicodedata.normalize('NFC', w.word).strip()
                if t: tu.append({'w': t, 'a': round(o + float(w.start), 2), 'b': round(o + float(w.end), 2), 'p': round(float(w.probability), 2)})
        print(f'  {bo}: khúc {n}/{len(khuc)}', file=sys.stderr, flush=True)
    return tu
A, B = nghe('viet'), nghe('bo-nghe')
if not A and not B: sys.exit('Không nghe thấy tiếng nói')
json.dump(A or B, open(out, 'w'), ensure_ascii=False)
# in hai bản cạnh nhau theo từng khúc khoảng 5 giây, cắt ở chỗ nghỉ dài nhất
cat, t0, goc = [], 0, A or B
for p, q in zip(goc, goc[1:]):
    if q['a'] - t0 >= 5 and (q['a'] - p['b'] > .15 or q['a'] - t0 >= 9): cat.append((p['b'] + q['a']) / 2); t0 = q['a']
viet = lambda ds: ' '.join(f"[{w['w']}]" if w['p'] < .5 else w['w'] for w in ds)
print('V: nghe tiếng Việt thuần chuẩn hơn. C: nghe được tiếng Anh nói chen. [ ]: máy không chắc.')
for a, b in zip([0] + cat, cat + [1e9]):
    print(f'{a:7.1f}s'); [print(f'   {k}: ' + viet(w for w in ds if a <= (w['a'] + w['b']) / 2 < b)) for k, ds in (('V', A), ('C', B))]
for a, b in noi:  # có tiếng nói mà không ra chữ
    sot = b - a - sum(max(0, min(b, w['b']) - max(a, w['a'])) for w in A)
    if b - a > .8 and sot > .6 * (b - a): print(f'CHÚ Ý: {a:.1f}–{b:.1f} giây có tiếng nói nhưng bản V không có chữ')
