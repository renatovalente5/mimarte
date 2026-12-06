"""O folho noutra cor: as fotografias-base do tapa ovo, do tapa pezinhos e do porta documentos (o modelo mais vendido,
plumetis em cima e linho em baixo), numa versão por cada cor de «Folho e laço» do catálogo (o scripts/imagens.py faz as
versões; o site troca as fotografias quando se escolhe a cor do folho).

media/folhos/folhos.json, por fotografia (o nome em media/fotos/, sem .jpg):
  cor            a cor do folho que lá está (um id de «detalhes» do catálogo): nessa cor mostra-se a fotografia
  branco         retângulos [x0, y0, x1, y1] de plumetis branco (o branco desta fotografia)
  bordadoIngles  se a fotografia mostra o bordado inglês por baixo do folho
  origem         os 12 primeiros algarismos do sha256 da fotografia: se a fotografia mudar, a máscara já não lhe serve
                 e não se fazem versões (fica a fotografia, sem mudar de cor)
  alt            a descrição das versões: «{cor}» fica o tecido («musselina azul-céu»)
media/folhos/<foto>.png: a máscara, do tamanho da fotografia (branco = folho, e o laço quando é do mesmo tecido), com
1 px de esbatido. Fizeram-se com o OpenCV (uma gaussiana por material e o GrabCut) e, onde o linho tinha a cor do
folho, com o contorno de baixo desenhado à mão.

A cor nova, em luz linear, guardando em cada píxel a luz relativa ao folho médio (as pregas, a textura):
  · uma cor que está numa fotografia verdadeira: a média dessas fotografias (a luz e a cor relativas ao branco do
    plumetis de cada uma), à luz desta. A versão simulada bate assim com a fotografia verdadeira;
  · as outras: a amostra do tecido (media/tecidos/), relativa à musselina branca, com a cor a 60 % (as amostras
    estão mais vivas do que os folhos nas fotografias) e a luz relativa à da cor que lá está;
  · nunca mais clara do que 95 % do branco do plumetis.
"""
import numpy as np
from PIL import Image, ImageOps

VERSAO = 'folhos-v1-60-95'
Y = np.array([0.2126, 0.7152, 0.0722], np.float32)
BRANCA = 'musselina-branca'     # a amostra que é o branco das amostras
CROMA = 0.6
TETO = 0.95
_M = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.0721750], [0.0193339, 0.1191920, 0.9503041]], np.float32)
_MI = np.linalg.inv(_M).astype(np.float32)
_D65 = np.array([0.95047, 1.0, 1.08883], np.float32)
_E, _K = 216 / 24389, 24389 / 27


def abrir(caminho):
    return ImageOps.exif_transpose(Image.open(caminho)).convert('RGB')


def linear(rgb8):
    c = np.asarray(rgb8, np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb8(lin):
    lin = np.clip(lin, 0, 1)
    return np.clip(np.round(255 * np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)), 0, 255).astype(np.uint8)


def lab(lin):
    xyz = (lin @ _M.T) / _D65
    f = np.where(xyz > _E, np.cbrt(xyz), (_K * xyz + 16) / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def lin_de_lab(L, a, b):
    fy = (L + 16) / 116
    fx, fz = fy + a / 500, fy - b / 200
    inv = lambda t: t ** 3 if t ** 3 > _E else (116 * t - 16) / _K
    y = fy ** 3 if L > _K * _E else L / _K
    return np.clip((np.array([inv(fx), y, inv(fz)], np.float32) * _D65) @ _MI.T, 0, 1)


def amostra(caminho):
    """A cor de uma amostra de tecido (linear): a média dos 20 % mais claros (sem as sombras das pregas)."""
    px = linear(abrir(caminho)).reshape(-1, 3)
    y = px @ Y
    return px[y >= np.percentile(y, 80)].mean(0)


def medir(lin, alfa8, branco):
    """O branco do plumetis e o folho médio de uma fotografia (lin: a fotografia em luz linear)."""
    W = np.concatenate([lin[y0:y1, x0:x1].reshape(-1, 3) for x0, y0, x1, y1 in branco]).mean(0)
    P = lin[np.asarray(alfa8) > 127].mean(0)
    return {'branco': W, 'folho': P, 'luz': float(P @ Y), 'luzBranco': float(W @ Y)}


def referencias(medidas):
    """{cor: (luz relativa ao branco, da, db)}: a média das fotografias verdadeiras de cada cor. medidas: [(cor, medida)]"""
    por = {}
    for cor, m in medidas:
        Lf, Lw = lab(m['folho']), lab(m['branco'])
        por.setdefault(cor, []).append((m['luz'] / m['luzBranco'], Lf[1] - Lw[1], Lf[2] - Lw[2]))
    return {c: tuple(float(v) for v in np.mean(xs, 0)) for c, xs in por.items()}


def alvo(medida, cor, origem, amostras, refs):
    """A cor média (linear) que o folho desta fotografia teria na cor «cor» (o folho que lá está é «origem»).
    A luz: a da cor (relativa ao branco) × a sombra do folho desta fotografia (o folho que lá está comparado com o
    das outras fotografias da mesma cor), nunca acima do teto."""
    def rel(c):
        return refs[c][0] if c in refs else float(amostras[c] @ Y) / float(amostras[BRANCA] @ Y)
    sombra = medida['luz'] / medida['luzBranco'] / rel(origem)
    luz = min(sombra * min(rel(cor), TETO), TETO) * medida['luzBranco']
    if cor in refs:
        da, db = refs[cor][1:]
    else:
        a0, b0 = lab(amostras[BRANCA])[1:]
        a1, b1 = lab(amostras[cor])[1:]
        da, db = CROMA * (a1 - a0), CROMA * (b1 - b0)
    W = lab(medida['branco'])
    L = lab(np.array([luz] * 3, np.float32))[0]
    return lin_de_lab(float(L), float(W[1] + da), float(W[2] + db))


def recolorir(lin, alfa8, medida, cor_media):
    """A fotografia (linear) com o folho na cor média dada; devolve sRGB de 8 bits."""
    a = (np.asarray(alfa8, np.float32) / 255)[..., None]
    novo = cor_media * ((lin @ Y) / medida['luz'])[..., None]
    return srgb8(lin * (1 - a) + novo * a)
