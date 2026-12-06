#!/usr/bin/env python3
"""Um recorte de uma fotografia com grelha (coordenadas da fotografia inteira), para ler as sementes e desenhar o
contorno do folho à mão (scripts/mascaras/sementes.json).

    python3 scripts/mascaras/grelha.py saida.jpg tapa-ovo-1 180,1380,620,1720 [escala] [--mascara]

Linhas a cada 20 px (claras) e a cada 100 px (fortes, com o número). Com --mascara, o contorno da máscara atual
(media/folhos/<foto>.png) a verde."""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from folhos import abrir  # noqa: E402

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
args = [a for a in sys.argv[1:] if a != '--mascara']
saida, nome = args[0], args[1]
x0, y0, x1, y1 = map(int, args[2].split(','))
e = float(args[3]) if len(args) > 3 else 1.0
im = abrir(os.path.join(RAIZ, 'media', 'fotos', nome + '.jpg')).crop((x0, y0, x1, y1))
im = im.resize((round(im.width * e), round(im.height * e)), Image.LANCZOS)
if '--mascara' in sys.argv:
    a = np.asarray(Image.open(os.path.join(RAIZ, 'media', 'folhos', nome + '.png')).crop((x0, y0, x1, y1)).resize(im.size)) > 127
    v = np.asarray(im).copy()
    v[(a ^ np.roll(a, 1, 0)) | (a ^ np.roll(a, 1, 1))] = (0, 230, 0)
    im = Image.fromarray(v)
d = ImageDraw.Draw(im)
for x in range((x0 // 20 + 1) * 20, x1, 20):
    forte = x % 100 == 0
    d.line([((x - x0) * e, 0), ((x - x0) * e, im.height)], fill=(255, 0, 0) if forte else (255, 190, 190), width=1)
    if forte:
        d.rectangle(((x - x0) * e + 1, 1, (x - x0) * e + 30, 12), fill='white')
        d.text(((x - x0) * e + 2, 1), str(x), fill=(200, 0, 0))
for y in range((y0 // 20 + 1) * 20, y1, 20):
    forte = y % 100 == 0
    d.line([(0, (y - y0) * e), (im.width, (y - y0) * e)], fill=(0, 0, 255) if forte else (190, 190, 255), width=1)
    if forte:
        d.rectangle((1, (y - y0) * e + 1, 30, (y - y0) * e + 12), fill='white')
        d.text((2, (y - y0) * e + 1), str(y), fill=(0, 0, 200))
im.save(saida, quality=90)
