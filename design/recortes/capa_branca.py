"""Capa em fundo branco puro: recorta a peca (rembg), poe sobre branco, sem sombra nem filete, com margem igual.

Uso (fora do servidor; ferramentas como em recortar.py): .rb/bin/python -I design/recortes/capa_branca.py <entrada> <saida.webp> [modelo]
Saida 2400x1800 (4:3), peca centralizada ocupando no maximo 86% da largura e 80% da altura.
"""
import sys
import numpy as np
from PIL import Image
import rembg
from rembg import remove
new_session = rembg.new_session
from scipy import ndimage

src, dst = sys.argv[1], sys.argv[2]
model = sys.argv[3] if len(sys.argv) > 3 else 'birefnet-general'
W, H = 2400, 1800

im = Image.open(src).convert('RGB')
# Corta filetes da borda (linhas finas escuras ou cinza nas margens da foto original).
a = np.asarray(im).astype(np.int16)
def linha_ruim(v):
    return v.std() < 6 and (v.mean() < 230)
t = 0
while t < 12 and linha_ruim(a[t]): t += 1
b = a.shape[0]
while a.shape[0] - b < 12 and linha_ruim(a[b - 1]): b -= 1
l = 0
while l < 12 and linha_ruim(a[:, l]): l += 1
r = a.shape[1]
while a.shape[1] - r < 12 and linha_ruim(a[:, r - 1]): r -= 1
im = im.crop((l, t, r, b))

sess = new_session(model)
mask = remove(im, session=sess, only_mask=True, post_process_mask=True)
m = np.asarray(mask, dtype=np.float32) / 255.0
# Limpa ruido: some com ilhas pequenas (sombra, poeira) longe da peca.
lab, n = ndimage.label(m > 0.5)
if n > 1:
    tam = ndimage.sum(np.ones_like(m), lab, range(1, n + 1))
    keep = np.zeros(n + 1, bool)
    maior = tam.max()
    for i, s in enumerate(tam, 1):
        keep[i] = s >= 0.02 * maior
    dentro = keep[lab]
    m = np.where((m > 0.5) & ~dentro, 0, m)
alpha = np.clip(m, 0, 1)
ys, xs = np.where(alpha > 0.05)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
rgb = np.asarray(im, dtype=np.float32)
peca = rgb[y0:y1, x0:x1]
al = alpha[y0:y1, x0:x1, None]
branco = 255.0
comp = peca * al + branco * (1 - al)
obj = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8))
oh, ow = obj.height, obj.width
esc = min(W * 0.86 / ow, H * 0.80 / oh)
if esc > 1.25:  # foto pequena: tela menor em vez de esticar demais (minimo 1200x900)
    f = max(1200 / W, 1.25 / esc)
    W, H = round(W * f), round(H * f)
    esc = min(W * 0.86 / ow, H * 0.80 / oh)
nw, nh = max(1, round(ow * esc)), max(1, round(oh * esc))
obj = obj.resize((nw, nh), Image.LANCZOS)
tela = Image.new('RGB', (W, H), (255, 255, 255))
tela.paste(obj, ((W - nw) // 2, (H - nh) // 2))
tela.save(dst, 'WEBP', quality=92, method=6)
print(dst, f'origem {im.width}x{im.height}', f'escala {esc:.2f}')
