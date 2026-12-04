#!/usr/bin/env python3
"""As fotografias e as amostras do site da mim'arte em versões para a web.

Lê:
  media/fotos/*.jpg      as fotografias (cada uma tem de estar em content/fotos.json, com a descrição)
  media/tecidos/*.jpg    as amostras dos tecidos (uma por tecido de content/catalogo.json)
  media/batismo/*.jpg    as cores dos laços e as rendas

Escreve em .cache/imagens/ (fica entre publicações; cada ficheiro leva no nome um resumo do original, por
isso só se refaz o que mudou) e o manifesto .cache/imagens/manifesto.json, que o src/build.mjs lê.

    python3 scripts/imagens.py              # faz o que falta
    python3 scripts/imagens.py --verificar  # só confere que fotos.json e media/fotos batem certo
"""
import hashlib
import json
import os
import sys

from PIL import Image, ImageOps, features

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FOTOS = os.path.join(RAIZ, 'media', 'fotos')
INDICE = os.path.join(RAIZ, 'content', 'fotos.json')
CACHE = os.path.join(RAIZ, '.cache', 'imagens')
PASTAS_AMOSTRAS = {'tecido': os.path.join(RAIZ, 'media', 'tecidos'), 'batismo': os.path.join(RAIZ, 'media', 'batismo')}

LARGURAS = [360, 720, 1080]     # a maior fotografia mostra-se a 560 px: 1080 chega para os ecrãs retina
QUALIDADE_AVIF = 58
QUALIDADE_WEBP = 80
QUALIDADE_JPEG = 82
LARGURA_JPEG = 1080
LADO_AMOSTRA = 320
FORMATOS = ('avif', 'webp') if features.check('avif') else ('webp',)
VERSAO = f'v1-mim-{LARGURAS}-{QUALIDADE_AVIF}-{QUALIDADE_WEBP}-{QUALIDADE_JPEG}-{LARGURA_JPEG}-{LADO_AMOSTRA}'


def resumo(caminho, extra=''):
    h = hashlib.sha256((VERSAO + extra).encode())
    with open(caminho, 'rb') as f:
        h.update(f.read())
    return h.hexdigest()[:10]


def abrir(caminho):
    return ImageOps.exif_transpose(Image.open(caminho)).convert('RGB')


def guardar(im, destino, formato):
    if os.path.exists(destino):
        return
    tmp = destino + '.tmp'
    if formato == 'avif':
        im.save(tmp, 'AVIF', quality=QUALIDADE_AVIF, speed=6)
    elif formato == 'webp':
        im.save(tmp, 'WEBP', quality=QUALIDADE_WEBP, method=6)
    else:
        im.save(tmp, 'JPEG', quality=QUALIDADE_JPEG, optimize=True, progressive=True)
    os.replace(tmp, destino)


def versoes(nome, origem):
    """AVIF + WebP nas larguras que a fotografia aguenta (nunca se aumenta), e um JPEG."""
    h = resumo(origem)
    with Image.open(origem) as cabeca:
        largura, altura = ImageOps.exif_transpose(cabeca).size
    larguras = [w for w in LARGURAS if w < largura] + [largura] if largura < LARGURAS[-1] else list(LARGURAS)
    jpg = min(LARGURA_JPEG, largura)
    precisa = [f'{nome}-{h}-{w}.{fmt}' for w in larguras for fmt in FORMATOS] + [f'{nome}-{h}-{jpg}.jpg']
    if not all(os.path.exists(os.path.join(CACHE, f)) for f in precisa):
        im = abrir(origem)
        for w in sorted(set(larguras + [jpg])):
            reduzida = im if w == im.width else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
            if w in larguras:
                for fmt in FORMATOS:
                    guardar(reduzida, os.path.join(CACHE, f'{nome}-{h}-{w}.{fmt}'), fmt)
            if w == jpg:
                guardar(reduzida, os.path.join(CACHE, f'{nome}-{h}-{w}.jpg'), 'jpg')
    return {'largura': largura, 'altura': altura, 'resumo': h, 'larguras': larguras, 'formatos': list(FORMATOS), 'jpg': jpg}


def amostra(tipo, origem):
    """Duas WebP, com 160 e 320 px de altura (as rendas são mais largas do que altas). → o nome sem o tamanho."""
    base = os.path.splitext(os.path.basename(origem))[0]
    h = resumo(origem, 'amostra')
    nome = f'{tipo}-{base}-{h}'
    im = None
    for alt in (160, LADO_AMOSTRA):
        destino = os.path.join(CACHE, f'{nome}-{alt}.webp')
        if not os.path.exists(destino):
            im = im or abrir(origem)
            guardar(im.resize((round(im.width * alt / im.height), alt), Image.LANCZOS), destino, 'webp')
    return nome


def verificar():
    indice = json.load(open(INDICE, encoding='utf-8'))
    ficheiros = {os.path.splitext(f)[0] for f in os.listdir(FOTOS) if f.lower().endswith('.jpg')}
    erros, avisos = [], []
    for nome in sorted(ficheiros - set(indice)):
        erros.append(f'Fotografias: a fotografia «{nome}» não tem descrição (texto alternativo) em content/fotos.json')
    for nome in sorted(set(indice) - ficheiros):
        avisos.append(f'Fotografias: a descrição de «{nome}» não tem fotografia em media/fotos/')
    for nome, d in indice.items():
        if nome in ficheiros and not (isinstance(d, dict) and (d.get('alt') or '').strip()):
            erros.append(f'Fotografias: a fotografia «{nome}» não tem descrição (texto alternativo)')
    return erros, avisos


def principal():
    erros, avisos = verificar()
    for a in avisos:
        print(f'  ! {a}', file=sys.stderr)
    if erros:
        print('\n'.join(erros), file=sys.stderr)
        if os.environ.get('GITHUB_ACTIONS') == 'true':   # anotações: é o que o painel lê para dizer porque parou
            for e in erros[:10]:
                titulo, _, resto = e.partition(': ')
                print(f'::error title={titulo}::{resto.replace("%", "%25")}')
        sys.exit(1)
    if '--verificar' in sys.argv:
        print('fotografias conferidas:', len(json.load(open(INDICE, encoding='utf-8'))))
        return
    os.makedirs(CACHE, exist_ok=True)
    manifesto = {'fotos': {}, 'amostras': {}}
    for f in sorted(os.listdir(FOTOS)):
        nome, ext = os.path.splitext(f)
        if ext.lower() == '.jpg':
            manifesto['fotos'][nome] = versoes(nome, os.path.join(FOTOS, f))
    for tipo, pasta in PASTAS_AMOSTRAS.items():
        for f in sorted(os.listdir(pasta)):
            if f.lower().endswith('.jpg'):
                chave = os.path.splitext(f)[0]
                if tipo == 'batismo':                     # laco-<id> → laco:<id>, renda-<n> → renda:renda-<n>
                    t, _, resto = chave.partition('-')
                    chave = f'{t}:{resto}' if t == 'laco' else f'renda:{chave}'
                else:
                    chave = f'tecido:{chave}'
                manifesto['amostras'][chave] = amostra(tipo, os.path.join(pasta, f))
    vivos = {f'{n}-{alt}.webp' for n in manifesto['amostras'].values() for alt in (160, LADO_AMOSTRA)}
    for nome, d in manifesto['fotos'].items():
        for w in d['larguras']:
            for fmt in d['formatos']:
                vivos.add(f'{nome}-{d["resumo"]}-{w}.{fmt}')
        vivos.add(f'{nome}-{d["resumo"]}-{d["jpg"]}.jpg')
    for f in os.listdir(CACHE):
        if f != 'manifesto.json' and f not in vivos:
            os.remove(os.path.join(CACHE, f))
    with open(os.path.join(CACHE, 'manifesto.json'), 'w', encoding='utf-8') as f:
        json.dump(manifesto, f, ensure_ascii=False, indent=1)
    print(f'imagens: {len(manifesto["fotos"])} fotografias e {len(manifesto["amostras"])} amostras ({", ".join(FORMATOS)} + jpg)')


if __name__ == '__main__':
    principal()
