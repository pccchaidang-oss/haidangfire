"""Đổi weights.safetensors (dạng MLX) sang CTranslate2 int8, không cần torch."""
import sys, json, struct, shutil, os, numpy as np
from ctranslate2.specs import WhisperSpec
src, cfg, out = sys.argv[1:4]
f = open(src, 'rb'); n = struct.unpack('<Q', f.read(8))[0]; head = json.loads(f.read(n)); data = np.memmap(src, np.uint8, 'r', 8 + n)
def T(k):
    h = head[k]; a, b = h['data_offsets']; return np.array(data[a:b].view({'F16': np.float16, 'F32': np.float32}[h['dtype']]).reshape(h['shape']), np.float32)
s = WhisperSpec(32, 20, 32, 20)
def lin(d, k): d.weight = T(k + '.weight'); d.bias = T(k + '.bias')
def norm(d, k): d.gamma = T(k + '.weight'); d.beta = T(k + '.bias')
def fuse(d, p, ks):
    d.weight = np.concatenate([T(f'{p}.{k}.weight') for k in ks]); d.bias = np.concatenate([T(f'{p}.{k}.bias') if f'{p}.{k}.bias' in head else np.zeros(1280, np.float32) for k in ks])
def att(d, p, cross=False):
    if cross: fuse(d.linear[0], p, ['query']); fuse(d.linear[1], p, ['key', 'value']); lin(d.linear[2], p + '.out')
    else: fuse(d.linear[0], p, ['query', 'key', 'value']); lin(d.linear[1], p + '.out')
    norm(d.layer_norm, p + '_ln')
for name, side in (('encoder', s.encoder), ('decoder', s.decoder)):
    for i, l in enumerate(side.layer):
        p = f'{name}.blocks.{i}'
        att(l.self_attention, p + '.attn')
        if name == 'decoder': att(l.attention, p + '.cross_attn', True)
        lin(l.ffn.linear_0, p + '.mlp1'); lin(l.ffn.linear_1, p + '.mlp2'); norm(l.ffn.layer_norm, p + '.mlp_ln')
for c in ('conv1', 'conv2'): d = getattr(s.encoder, c); d.weight = T(f'encoder.{c}.weight').transpose(0, 2, 1).copy(); d.bias = T(f'encoder.{c}.bias')
t = np.arange(1500)[:, None] * np.exp(-np.log(10000) / 639 * np.arange(640))[None]
s.encoder.position_encodings.encodings = np.concatenate([np.sin(t), np.cos(t)], 1).astype(np.float32); norm(s.encoder.layer_norm, 'encoder.ln_post')
s.decoder.position_encodings.encodings = T('decoder.positional_embedding'); norm(s.decoder.layer_norm, 'decoder.ln')
s.decoder.embeddings.weight = T('decoder.token_embedding.weight'); s.decoder.projection.weight = s.decoder.embeddings.weight
s.register_vocabulary(json.load(open(cfg + '/vocabulary.json')))
s.validate(); s.optimize(quantization='int8'); os.makedirs(out, exist_ok=True); s.save(out)
shutil.copy(cfg + '/config.json', out)
