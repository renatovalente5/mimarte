#!/usr/bin/env python3
"""As fotografias e as amostras do site da mim'arte em versões para a web.

Lê:
  media/fotos/*.jpg      as fotografias (cada uma tem de estar em content/fotos.json, com a descrição)
  media/tecidos/*.jpg    as amostras dos tecidos (uma por tecido de content/catalogo.json)
  media/batismo/*.jpg    as cores dos laços e as rendas
  media/folhos/          as fotografias-base que mudam de cor de folho (scripts/folhos.py): uma versão de cada uma
                         em cada cor de «Folho e laço» do catálogo (precisa do numpy)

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
INICIO = os.path.join(RAIZ, 'content', 'inicio.json')
CACHE = os.path.join(RAIZ, '.cache', 'imagens')
PASTAS_AMOSTRAS = {'tecido': os.path.join(RAIZ, 'media', 'tecidos'), 'batismo': os.path.join(RAIZ, 'media', 'batismo')}

LARGURAS = [360, 720, 1080]     # nas peças, a maior fotografia mostra-se a 560 px: 1080 chega para os ecrãs retina
LARGURA_CAPA = 1440             # a da capa da página inicial vai de um lado ao outro do ecrã: leva mais esta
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


def versoes(nome, origem, capa=False):
    """AVIF + WebP nas larguras que a fotografia aguenta (nunca se aumenta), e um JPEG."""
    h = resumo(origem)
    with Image.open(origem) as cabeca:
        largura, altura = ImageOps.exif_transpose(cabeca).size
    larguras = [w for w in LARGURAS if w < largura] + [largura] if largura < LARGURAS[-1] else list(LARGURAS)
    if capa and largura >= LARGURA_CAPA:
        larguras.append(LARGURA_CAPA)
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


PASTA_FOLHOS = os.path.join(RAIZ, 'media', 'folhos')
CATALOGO = os.path.join(RAIZ, 'content', 'catalogo.json')
TECIDOS = os.path.join(RAIZ, 'media', 'tecidos')


def sha(caminho, n=16):
    with open(caminho, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()[:n]


def folhos(fotos):
    """As fotografias-base noutra cor de folho (scripts/folhos.py, media/folhos/): AVIF + WebP em cada cor de «Folho e
    laço» do catálogo, com o nome <foto>--<cor>-<resumo>-<largura>. Só se refaz o que falta. Uma fotografia que mudou
    (já não é a da máscara), ou sem máscara, fica sem versões e com um aviso: no site, não muda de cor.
    → {foto: {cor, bordadoIngles, alt, larguras, formatos, variantes: {cor: resumo}}}"""
    indice = os.path.join(PASTA_FOLHOS, 'folhos.json')
    if not os.path.exists(indice):
        return {}
    import numpy as np
    import folhos as F
    cfg = json.load(open(indice, encoding='utf-8'))
    catalogo = json.load(open(CATALOGO, encoding='utf-8'))
    ficheiro = {}                       # a amostra de cada cor (os folhos usam a do tecido com o mesmo id)
    for d in catalogo.get('detalhes', []):
        if isinstance(d, dict) and d.get('id') not in (None, 'combinar') and d.get('disponivel') is not False:
            caminho = os.path.join(TECIDOS, str(d.get('tecido') or d['id']) + '.jpg')
            if os.path.exists(caminho):
                ficheiro[d['id']] = caminho
    branca = os.path.join(TECIDOS, F.BRANCA + '.jpg')
    if not os.path.exists(branca):
        print(f'  ! Folhos: falta a amostra {F.BRANCA}.jpg: as fotografias não mudam de cor', file=sys.stderr)
        return {}
    validas = {}
    for foto, c in cfg.items():
        caminho, mascara = os.path.join(FOTOS, foto + '.jpg'), os.path.join(PASTA_FOLHOS, foto + '.png')
        if foto not in fotos or not os.path.exists(mascara):
            print(f'  ! Folhos: «{foto}» sem fotografia ou sem máscara: não muda de cor', file=sys.stderr)
        elif sha(caminho, 12) != c.get('origem'):
            print(f'  ! Folhos: a fotografia «{foto}» mudou e a máscara já não lhe serve: não muda de cor', file=sys.stderr)
        else:
            with Image.open(mascara) as m:
                if m.size != (fotos[foto]['largura'], fotos[foto]['altura']):
                    print(f'  ! Folhos: a máscara de «{foto}» não tem o tamanho da fotografia: não muda de cor', file=sys.stderr)
                    continue
            validas[foto] = c
    # o resumo de cada versão: todas as máscaras e cores (as cores verdadeiras de umas fotografias acertam as das
    # outras), a amostra da cor, a da cor de origem, a branca e as versões dos dois scripts
    todos = hashlib.sha256(json.dumps({f: [c.get('cor'), c.get('branco'), c.get('origem'), sha(os.path.join(PASTA_FOLHOS, f + '.png'))] for f, c in sorted(validas.items())}, sort_keys=True).encode()).hexdigest()
    amostra_sha = {i: sha(p) for i, p in ficheiro.items()}
    resumo_de = lambda foto, cor: hashlib.sha256('|'.join([VERSAO, F.VERSAO, todos, foto, cor, amostra_sha[cor], amostra_sha.get(validas[foto]['cor'], ''), sha(branca)]).encode()).hexdigest()[:10]
    out, falta = {}, {}
    for foto, c in validas.items():
        f = fotos[foto]
        variantes = {cor: resumo_de(foto, cor) for cor in ficheiro if cor != c['cor']}
        out[foto] = {'cor': c['cor'], 'bordadoIngles': bool(c.get('bordadoIngles')), 'alt': c.get('alt', ''),
                     'foco': c.get('foco', '50% 50%'), 'larguras': f['larguras'], 'formatos': f['formatos'], 'variantes': variantes}
        falta[foto] = [cor for cor, h in variantes.items()
                       if not all(os.path.exists(os.path.join(CACHE, f'{foto}--{cor}-{h}-{w}.{fmt}')) for w in f['larguras'] for fmt in f['formatos'])]
    if any(falta.values()):
        def carregar(foto):
            return F.linear(F.abrir(os.path.join(FOTOS, foto + '.jpg'))), np.asarray(Image.open(os.path.join(PASTA_FOLHOS, foto + '.png')).convert('L'))
        medidas = {}
        for foto, c in validas.items():
            lin, alfa = carregar(foto)
            medidas[foto] = F.medir(lin, alfa, c['branco'])
        refs = F.referencias([(validas[foto]['cor'], m) for foto, m in medidas.items()])
        amostras = {i: F.amostra(p) for i, p in ficheiro.items()}
        amostras[F.BRANCA] = F.amostra(branca)
        feitas = 0
        for foto, cores in falta.items():
            if not cores:
                continue
            lin, alfa = carregar(foto)
            for cor in cores:
                im = Image.fromarray(F.recolorir(lin, alfa, medidas[foto], F.alvo(medidas[foto], cor, validas[foto]['cor'], amostras, refs)))
                h = out[foto]['variantes'][cor]
                for w in out[foto]['larguras']:
                    reduzida = im if w == im.width else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
                    for fmt in out[foto]['formatos']:
                        guardar(reduzida, os.path.join(CACHE, f'{foto}--{cor}-{h}-{w}.{fmt}'), fmt)
                feitas += 1
        print(f'folhos: {feitas} versões novas')
    return out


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
    manifesto = {'fotos': {}, 'amostras': {}, 'folhos': {}}
    capa = (json.load(open(INICIO, encoding='utf-8')).get('capa') or {}).get('foto')
    for f in sorted(os.listdir(FOTOS)):
        nome, ext = os.path.splitext(f)
        if ext.lower() == '.jpg':
            manifesto['fotos'][nome] = versoes(nome, os.path.join(FOTOS, f), capa=nome == capa)
    manifesto['folhos'] = folhos(manifesto['fotos'])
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
    for nome, d in manifesto['folhos'].items():
        for cor, h in d['variantes'].items():
            for w in d['larguras']:
                for fmt in d['formatos']:
                    vivos.add(f'{nome}--{cor}-{h}-{w}.{fmt}')
    for f in os.listdir(CACHE):
        if f != 'manifesto.json' and f not in vivos:
            os.remove(os.path.join(CACHE, f))
    with open(os.path.join(CACHE, 'manifesto.json'), 'w', encoding='utf-8') as f:
        json.dump(manifesto, f, ensure_ascii=False, indent=1)
    n = sum(len(d['variantes']) for d in manifesto['folhos'].values())
    print(f'imagens: {len(manifesto["fotos"])} fotografias, {len(manifesto["amostras"])} amostras e {n} versões de folho ({", ".join(FORMATOS)} + jpg)')


if __name__ == '__main__':
    principal()
