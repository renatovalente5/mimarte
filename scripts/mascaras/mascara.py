#!/usr/bin/env python3
"""A máscara do folho de uma fotografia-base (media/folhos/<foto>.png), para o scripts/folhos.py mudar a cor.
Só se corre à mão, quando entra uma fotografia-base nova (precisa do OpenCV: pip install opencv-python-headless).

    python3 scripts/mascaras/mascara.py tapa-ovo-1 [outra...]

Lê as sementes de scripts/mascaras/sementes.json (coordenadas da fotografia inteira; o grelha.py ajuda a lê-las):
  folho  [[x0,y0,x1,y1], ...]   retângulos que são folho (ou laço do mesmo tecido)
  fundo  [[x0,y0,x1,y1], ...]   retângulos que não são (cada um um material: plumetis, linho, bordado inglês…)
  zona   [[[x,y],...], ...]     polígonos onde o folho pode estar (onde o linho tem a cor do folho, o contorno de baixo
                                desenha-se à mão, a seguir as pregas)
  fora   [[[x,y],...], ...]     polígonos que nunca são folho (o nome bordado)
  pesoL  0.35                   quanto conta a luz na distância à cor (as sombras das pregas não mudam a cor)
  limite 4.5                    acima desta distância à cor do folho, nunca é folho
Uma gaussiana por material (no Lab) dá o primeiro palpite; o GrabCut acerta o contorno; tiram-se as ilhas e enchem-se
os buracos pequenos; esbate-se 1 px. Escreve também .cache/mascaras/<foto>.jpg, a fotografia com a máscara por cima,
para conferir. Depois: o resumo da fotografia («origem») e a cor do folho em media/folhos/folhos.json.
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from folhos import abrir, lab, linear  # noqa: E402

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SEMENTES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sementes.json')


def poligonos(forma, polis):
    m = np.zeros(forma, np.uint8)
    for p in polis:
        cv2.fillPoly(m, [np.array(p, np.int32)], 1)
    return m


def gaussiana(feat, rects):
    a = np.concatenate([feat[y0:y1, x0:x1].reshape(-1, 3) for x0, y0, x1, y1 in rects])
    mu = a.mean(0)
    return mu, np.linalg.inv(np.cov((a - mu).T) + np.eye(3) * 0.5)


def distancia(feat, mu, inv):
    d = feat - mu
    return np.sqrt(np.einsum('...i,ij,...j->...', d, inv, d))


def mascara(nome, c):
    rgb = np.asarray(abrir(os.path.join(RAIZ, 'media', 'fotos', nome + '.jpg')))
    h, w = rgb.shape[:2]
    feat = lab(linear(rgb)) * np.array([c.get('pesoL', 0.35), 1, 1], np.float32)
    zona = poligonos((h, w), c['zona'])
    fora = poligonos((h, w), c.get('fora', []))
    df = distancia(feat, *gaussiana(feat, c['folho']))
    dbg = np.min([distancia(feat, *gaussiana(feat, [r])) for r in c['fundo']], axis=0) if c.get('fundo') else np.full((h, w), 1e9)
    limite = c.get('limite', 4.5)
    folho = (df < dbg) & (df < limite) & (zona > 0) & (fora == 0)
    certo = folho & (df < limite * 0.55) & (dbg - df > 2.5)
    ys, xs = np.nonzero(zona)
    X0, Y0, X1, Y1 = max(0, xs.min() - 12), max(0, ys.min() - 12), min(w, xs.max() + 12), min(h, ys.max() + 12)
    sub = lambda a: a[Y0:Y1, X0:X1]
    gc = np.full((Y1 - Y0, X1 - X0), cv2.GC_PR_BGD, np.uint8)
    gc[sub(folho)] = cv2.GC_PR_FGD
    gc[sub(certo)] = cv2.GC_FGD
    for x0, y0, x1, y1 in c['folho']:
        gc[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = cv2.GC_FGD
    for x0, y0, x1, y1 in c.get('fundo', []):
        if X0 <= x0 < X1 and Y0 <= y0 < Y1:
            gc[max(0, y0 - Y0):y1 - Y0, max(0, x0 - X0):x1 - X0] = cv2.GC_BGD
    gc[(sub(zona) == 0) | (sub(fora) > 0)] = cv2.GC_BGD
    cv2.grabCut(np.ascontiguousarray(sub(rgb)[..., ::-1]), gc, None, np.zeros((1, 65)), np.zeros((1, 65)), c.get('iteracoes', 5), cv2.GC_INIT_WITH_MASK)
    m = np.zeros((h, w), np.uint8)
    m[Y0:Y1, X0:X1] = ((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)).astype(np.uint8)
    m *= zona * (1 - fora)
    n, rot, est, _ = cv2.connectedComponentsWithStats(m, 8)            # ilhas pequenas fora
    fica = np.zeros(n, bool)
    fica[1:] = est[1:, cv2.CC_STAT_AREA] >= c.get('minimo', 600)
    m = fica[rot].astype(np.uint8)
    n, rot, est, _ = cv2.connectedComponentsWithStats((1 - m).astype(np.uint8), 4)   # buracos pequenos cheios
    for i in range(1, n):
        if est[i, cv2.CC_STAT_AREA] < c.get('buraco', 300):
            m[rot == i] = 1
    m *= zona * (1 - fora)
    alfa = cv2.GaussianBlur(m.astype(np.float32), (0, 0), c.get('suave', 1.0))
    Image.fromarray(np.round(alfa * 255).astype(np.uint8)).save(os.path.join(RAIZ, 'media', 'folhos', nome + '.png'), optimize=True)
    ver = rgb.astype(np.float32) * (1 - 0.55 * alfa[..., None]) + np.array([255, 0, 200]) * 0.55 * alfa[..., None]
    os.makedirs(os.path.join(RAIZ, '.cache', 'mascaras'), exist_ok=True)
    Image.fromarray(np.clip(ver, 0, 255).astype(np.uint8)).resize((w // 2, h // 2), Image.LANCZOS).save(os.path.join(RAIZ, '.cache', 'mascaras', nome + '.jpg'), quality=85)
    print(f'{nome}: {int((alfa > 0.5).sum())} px de folho')


if __name__ == '__main__':
    sementes = json.load(open(SEMENTES, encoding='utf-8'))
    for nome in sys.argv[1:]:
        mascara(nome, sementes[nome])
