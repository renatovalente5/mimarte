// Gera o site em _site/:  node src/build.mjs [--base=] [--site=https://mimartebaby.pt] [--saida=_site] [--producao] [--api=https://…]
// (--api: o Worker das encomendas; sem ele, «Finalizar» fica na pré-visualização: nada se paga)
// Antes: python3 scripts/imagens.py (as fotografias e as amostras em versões web, com cache).
// O conteúdo está em content/ (o painel edita-o) e as regras em src/lib/regras.mjs: um problema que «bloqueia»
// pára o build; um que «neutraliza» esconde só aquele produto; um que «avisa» só se escreve. No GitHub Actions, cada
// problema vai também como anotação (::error / ::warning): é o que o painel lê para dizer porque é que a publicação
// parou (o site publicado fica como estava).
import { mkdirSync, rmSync, writeFileSync, cpSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { procurarFrasesProibidas } from '../legal-comum/index.mjs';
import * as R from './lib/regras.mjs';
import { RAIZ, BASE, PRODUCAO, PREVIA, lerTexto, absoluto, url, esc, carregarFotos, FOTOS, fotoPequena, amostra, fotosDoFolho } from './util.mjs';
import { pagina, VERSAO } from './layout.mjs';
import * as P from './paginas.mjs';
import { paginasDeTexto } from './textos.mjs';
import { historia, dataDe, COMUM } from './datas.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const SAIDA = RAIZ + (arg('saida') || '_site').replace(/\/?$/, '/');
const ler = (f) => JSON.parse(lerTexto(f));

const NO_CI = process.env.GITHUB_ACTIONS === 'true';
const escaparDados = (t) => String(t).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escaparPropriedade = (t) => escaparDados(t).replace(/:/g, '%3A').replace(/,/g, '%2C');
function anotar(nivel, t) {
  if (!NO_CI) return;
  const m = /^([^:]{3,80}?): (.+)$/s.exec(String(t));
  console.log(m ? `::${nivel} title=${escaparPropriedade(m[1])}::${escaparDados(m[2])}` : `::${nivel}::${escaparDados(t)}`);
}
function parar(titulo, erros, { tecnico = false } = {}) {
  console.error(`${titulo}\n` + erros.map((e) => ' - ' + e).join('\n'));
  for (const e of [...new Set(erros)].slice(0, 10)) anotar('error', tecnico ? `${e} (Só o Renato pode corrigir.)` : e);
  process.exit(1);
}

// ── O conteúdo ──
const loja = ler(R.FICHEIROS.loja);
const catalogo = ler(R.FICHEIROS.catalogo);
const fotos = ler(R.FICHEIROS.fotos);
const inicio = ler(R.FICHEIROS.inicio);
const sobre = ler(R.FICHEIROS.sobre);
const como = ler(R.FICHEIROS.como);
const produtos = Object.fromEntries(readdirSync(RAIZ + R.PASTAS.produtos).filter((f) => f.endsWith('.json')).sort()
  .map((f) => [f.slice(0, -5), { slug: f.slice(0, -5), ...ler(`${R.PASTAS.produtos}/${f}`) }]));

// ── As regras ──
// Com o que há nas pastas de media/: as regras conferem também que cada fotografia usada existe e que cada escolha à
// venda tem amostra (sem isto, o gerador parava a meio, sem dizer porquê ao painel).
const nomesEm = (pasta) => (existsSync(RAIZ + pasta) ? readdirSync(RAIZ + pasta) : []);
const ficheiros = {
  fotos: nomesEm(R.PASTAS.fotos).filter((f) => /\.jpg$/i.test(f)).map((f) => f.replace(/\.jpg$/i, '')),
  amostras: [R.PASTAS.tecidos, R.PASTAS.batismo].flatMap((p) => nomesEm(p).map((f) => R.chaveDeAmostra(p, f)).filter(Boolean)),
  letras: nomesEm(R.PASTAS.letras),
};
const problemas = R.problemas({ loja, catalogo, produtos, fotos, inicio, sobre, como, ficheiros });
for (const p of problemas) console.log(`  ${p.classe === 'avisa' ? '!' : '×'} ${p.mensagem}`);
const bloqueiam = problemas.filter((p) => p.classe === 'bloqueia');
if (bloqueiam.length) parar(`A publicação parou: ${bloqueiam.length === 1 ? 'um problema' : `${bloqueiam.length} problemas`} no conteúdo.`, bloqueiam.map((p) => p.mensagem));
for (const p of problemas.filter((x) => x.classe !== 'bloqueia')) anotar('warning', p.mensagem);
const escondidos = new Set(problemas.filter((p) => p.classe === 'neutraliza').map((p) => p.chave.split(':')[1]));
if (PRODUCAO) {
  const erros = R.problemasDeProducao(loja).map((p) => p.mensagem);
  if (erros.length) parar('Em produção, a lei pede estes dados:', erros);
}

// ── As fotografias e as amostras ──
if (!existsSync(RAIZ + '.cache/imagens/manifesto.json')) execFileSync('python3', [RAIZ + 'scripts/imagens.py'], { stdio: 'inherit' });
carregarFotos(fotos);

const lista = Object.values(produtos).filter((p) => R.noSite(p) && !escondidos.has(p.slug)).sort((a, b) => (a.ordem ?? 500) - (b.ordem ?? 500));
const visiveis = Object.fromEntries(lista.map((p) => [p.slug, p]));
// as escolhas com «disponivel: false» saem do site (as páginas, o carrinho e as regras deixam de as aceitar)
const aVenda = { ...catalogo };
for (const { lista: l } of Object.values(R.ESCOLHAS)) aVenda[l] = (catalogo[l] || []).filter(R.disponivel);
const d = { loja, catalogo: aVenda, produtos: visiveis, lista, inicio, paginas: { sobre, como }, fotos };

// ── A saída ──
rmSync(SAIDA, { recursive: true, force: true });
mkdirSync(SAIDA + 'assets/img', { recursive: true });
for (const pasta of ['css', 'js', 'fontes', 'marca', 'texturas']) cpSync(RAIZ + 'assets/' + pasta, SAIDA + 'assets/' + pasta, { recursive: true });
cpSync(RAIZ + 'src/lib/regras.mjs', SAIDA + 'assets/js/regras.mjs');
const manifesto = JSON.parse(readFileSync(RAIZ + '.cache/imagens/manifesto.json', 'utf8'));
for (const [nome, f] of Object.entries(manifesto.fotos)) {
  if (!FOTOS[nome]) continue;
  for (const x of [...f.larguras.flatMap((w) => f.formatos.map((fmt) => `${nome}-${f.resumo}-${w}.${fmt}`)), `${nome}-${f.resumo}-${f.jpg}.jpg`]) cpSync(RAIZ + '.cache/imagens/' + x, SAIDA + 'assets/img/' + x);
}
// As fotografias-base noutras cores de folho (scripts/folhos.py): só as das peças com a «cor do folho» ligada, e só as
// cores à venda. O nome: <foto>--<cor>-<resumo>-<largura>.<formato>
const folhosDoManifesto = Object.fromEntries(Object.entries(manifesto.folhos || {}).filter(([nome]) => FOTOS[nome]));
const coresAVenda = new Set(aVenda.detalhes.map((x) => x.id));
const FOLHOS = {};
for (const nome of new Set(lista.flatMap((p) => fotosDoFolho(p, folhosDoManifesto) || []))) {
  const f = folhosDoManifesto[nome];
  FOLHOS[nome] = { ...f, variantes: Object.fromEntries(Object.entries(f.variantes).filter(([cor]) => coresAVenda.has(cor))) };
  for (const [cor, h] of Object.entries(FOLHOS[nome].variantes)) for (const w of f.larguras) for (const fmt of f.formatos) {
    const x = `${nome}--${cor}-${h}-${w}.${fmt}`;
    cpSync(RAIZ + '.cache/imagens/' + x, SAIDA + 'assets/img/' + x);
  }
}
d.folhos = FOLHOS;
for (const n of Object.values(manifesto.amostras)) for (const alt of [160, 320]) cpSync(RAIZ + `.cache/imagens/${n}-${alt}.webp`, SAIDA + `assets/img/${n}-${alt}.webp`);
// As miniaturas do painel (backoffice.mimartebaby.pt), com nomes que não mudam (nenhuma página as usa):
//   assets/painel/fotos/<nome>.webp      a fotografia pequena (a primeira largura)
//   assets/painel/grandes/<nome>.webp    a do meio (a janela de cada fotografia)
//   assets/painel/amostras/<tecido|laco|renda>-<id>.webp   cada amostra, com 320 px de altura
for (const pasta of ['fotos', 'grandes', 'amostras']) mkdirSync(SAIDA + 'assets/painel/' + pasta, { recursive: true });
for (const [nome, f] of Object.entries(manifesto.fotos)) {
  if (!FOTOS[nome]) continue;
  const w = f.larguras;
  cpSync(RAIZ + `.cache/imagens/${nome}-${f.resumo}-${w[0]}.webp`, SAIDA + `assets/painel/fotos/${nome}.webp`);
  cpSync(RAIZ + `.cache/imagens/${nome}-${f.resumo}-${w[Math.min(1, w.length - 1)]}.webp`, SAIDA + `assets/painel/grandes/${nome}.webp`);
}
for (const [chave, n] of Object.entries(manifesto.amostras)) cpSync(RAIZ + `.cache/imagens/${n}-320.webp`, SAIDA + `assets/painel/amostras/${chave.replace(':', '-')}.webp`);

// A versão de cada ficheiro (o GitHub Pages guarda tudo 10 minutos em cache: o «?v=» muda com o conteúdo)
const resumo = (...fs) => { const h = createHash('sha256'); for (const f of fs) h.update(readFileSync(f)); return h.digest('hex').slice(0, 10); };

// A letra do nome bordado: a delas (content/loja.json → bordado.letra, um ficheiro de media/letras/ que carregam no
// painel) ou, sem ela, a Comforter. Uma letra que falte nunca parte o site: fica a Comforter e escreve-se o aviso.
let cssLetra = '';
const letra = loja.bordado?.letra;
const escala = typeof loja.bordado?.escala === 'number' ? loja.bordado.escala : 1;
if (letra) {
  const origem = `${RAIZ}${R.PASTAS.letras}/${letra}`;
  if (R.LETRA_FICHEIRO.test(letra) && existsSync(origem)) {
    mkdirSync(SAIDA + 'assets/letras', { recursive: true });
    cpSync(origem, SAIDA + 'assets/letras/' + letra);
    const formato = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' }[letra.split('.').pop().toLowerCase()];
    cssLetra = `@font-face{font-family:'Bordado';font-style:normal;font-weight:400;font-display:swap;src:url(../letras/${letra}?v=${resumo(origem)}) format('${formato}')}\n:root{--escala-nome:${escala}}\n`;
  } else console.warn(`  ! a letra do bordado «${letra}» não está em ${R.PASTAS.letras}/: fica a Comforter`);
}
d.letraPropria = Boolean(cssLetra);
if (!cssLetra && escala !== 1) cssLetra = `:root{--escala-nome:${escala}}\n`;   // o tamanho vale também para a Comforter
const fontesCss = readFileSync(RAIZ + 'assets/fontes/fontes.css', 'utf8') + cssLetra;
writeFileSync(SAIDA + 'assets/fontes/fontes.css', fontesCss);
VERSAO.css = createHash('sha256').update(readFileSync(RAIZ + 'assets/css/site.css')).update(fontesCss).digest('hex').slice(0, 10);
VERSAO.js = resumo(RAIZ + 'assets/js/site.js', RAIZ + 'src/lib/regras.mjs');
// o separador e o ecrã do iPhone levam só o «m» do logótipo; o icone-192.png (o chat) e o icone-512.png (os dados para o
// Google) continuam com o logótipo inteiro
for (const f of ['favicon.ico', 'favicon-192.png', 'icone-180.png']) VERSAO.icones[f] = resumo(RAIZ + 'assets/marca/' + f);
writeFileSync(SAIDA + 'assets/js/site.js', readFileSync(RAIZ + 'assets/js/site.js', 'utf8').replace("from './regras.mjs'", `from './regras.mjs?v=${VERSAO.js}'`));

// A descrição de cada versão do folho: «{cor}» fica o tecido («musselina azul-céu»)
const nomeDoTecido = (cor) => {
  const x = aVenda.detalhes.find((t) => t.id === cor);
  return (catalogo.tecidos.find((t) => t.id === (x?.tecido || cor))?.nome || x?.nome || cor).toLowerCase();
};
// O catálogo que o browser lê (o carrinho recalcula tudo com as regras: o preço nunca vem da página)
const MEIOS = { 'MB WAY': 'mbway', Multibanco: 'multibanco', 'cartão': 'cartao' };
const dadosBrowser = {
  contrato: 1,   // o Worker das encomendas só lê esta versão (docs/ENCOMENDAS.md §1)
  versao: VERSAO.js,
  loja: {
    nome: loja.nome, prazo: loja.prazo || null,
    pagamentos: (loja.pagamentos?.meios || []).map((m) => { if (!MEIOS[m]) console.warn(`  ! o meio de pagamento «${m}» não tem id: fica fora do catálogo`); return MEIOS[m]; }).filter(Boolean),
    empresa: { nome: loja.empresa?.nome ?? null, nif: loja.empresa?.nif ?? null, email: loja.empresa?.email ?? null },   // a morada nunca vai
  },
  produtos: Object.fromEntries(lista.map((p) => [p.slug, {
    nome: p.nome, preco: p.preco, categoria: p.categoria, volumoso: !!p.volumoso, opcoes: p.opcoes || [],
    personalizacao: p.personalizacao || null, escolhas: p.escolhas || [], ...(p.escolhasSe ? { escolhasSe: p.escolhasSe } : {}), ...(R.esgotado(p) ? { esgotado: true } : {}),
    foto: fotoPequena(p.fotos[0]), url: url(`/loja/${p.categoria}/${p.slug}/`),
  }])),
  tecidos: aVenda.tecidos.map((t) => ({ id: t.id, nome: t.nome, cor: t.cor || null, img: amostra('tecido:' + t.id), img2: amostra('tecido:' + t.id, 320) })),
  detalhes: aVenda.detalhes.map((t) => ({ id: t.id, nome: t.nome, cor: t.cor || null, img: t.id === 'combinar' ? null : amostra('tecido:' + t.id) })),
  linhas: aVenda.linhas,
  lacos: aVenda.lacos.map((t) => ({ id: t.id, nome: t.nome, cor: t.cor, img: amostra('laco:' + t.id) })),
  rendas: aVenda.rendas.map((t) => ({ id: t.id, nome: t.nome, img: amostra('renda:' + t.id) })),
  // as fotografias que mudam com a cor do folho: a cor que lá está, se mostra o bordado inglês, as larguras e os
  // formatos, o resumo de cada versão e a descrição de cada versão
  folhos: Object.fromEntries(Object.entries(FOLHOS).map(([nome, f]) => [nome, {
    cor: f.cor, bi: f.bordadoIngles, larguras: f.larguras, formatos: f.formatos, v: f.variantes,
    alt: Object.fromEntries(Object.keys(f.variantes).map((cor) => [cor, f.alt ? f.alt.replace('{cor}', nomeDoTecido(cor)) : ''])),
  }])),
  entrega: loja.entrega, instagram: loja.instagram,
};
mkdirSync(SAIDA + 'assets/dados', { recursive: true });
writeFileSync(SAIDA + 'assets/dados/catalogo.json', JSON.stringify(dadosBrowser));

// ── As páginas ──
const paginas = [
  P.inicio(d), P.loja(d), ...aVenda.categorias.map((c) => P.loja(d, c.id)), ...lista.map((p) => P.produto(d, p)),
  P.batismo(d), P.tecidos(d), P.sobre(d), P.comoEncomendar(d),
  P.carrinho(d), P.finalizar(d), P.obrigado(d), ...paginasDeTexto(loja, lista), P.naoEncontrada(d),
];
const frases = [];
for (const pg of paginas) {
  const html = pagina(d, pg);
  const destino = pg.caminho.endsWith('.html') ? SAIDA + pg.caminho.slice(1) : SAIDA + pg.caminho.slice(1) + 'index.html';
  mkdirSync(destino.replace(/[^/]+$/, ''), { recursive: true });
  writeFileSync(destino, html);
  for (const f of procurarFrasesProibidas(html)) frases.push(`${pg.caminho}: ${f.frase || f}`);
}
if (frases.length) parar('Frases proibidas (legal-comum):', frases, { tecnico: true });

// ── Os endereços das propostas B e C que a Diana recebeu: levam à mesma página do site ──
const { PREFIXOS_ANTIGOS, CAMINHOS_ANTIGOS } = await import('./reencaminhar.mjs');
const existe = new Set(paginas.map((pg) => pg.caminho));
const destinoDe = (c) => (existe.has(c) ? c : c.startsWith('/loja/') ? (existe.has(c.replace(/[^/]+\/$/, '')) ? c.replace(/[^/]+\/$/, '') : '/loja/') : '/');
let stubs = 0;
for (const prefixo of PREFIXOS_ANTIGOS) {
  for (const c of CAMINHOS_ANTIGOS) {
    const para = destinoDe(c);
    if (para !== c) console.warn(`  ~ ${prefixo}${c} → ${para} (a página já não existe)`);
    const href = url(para);
    mkdirSync(SAIDA + (prefixo + c).slice(1), { recursive: true });
    writeFileSync(SAIDA + (prefixo + c).slice(1) + 'index.html', `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>mim'arte</title>
<link rel="canonical" href="${esc(absoluto(para))}">
<meta http-equiv="refresh" content="0; url=${esc(href)}">
</head>
<body>
<p><a id="ir" href="${esc(href)}">mim'arte</a></p>
<script>location.replace(document.getElementById('ir').href + location.search + location.hash);</script>
</body>
</html>
`);
    stubs += 1;
  }
}

// ── robots.txt e sitemap (só as páginas de destino; as legais ficam de fora, com noindex) ──
const indexaveis = paginas.filter((p) => p.indexar !== false && !p.caminho.endsWith('.html'));
for (const p of indexaveis.filter((x) => !Array.isArray(x.fontes))) console.warn(`  ~ ${p.caminho}: sem «fontes», fica sem data no sitemap`);
writeFileSync(SAIDA + 'robots.txt', PREVIA ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nSitemap: ${absoluto('/sitemap.xml')}\n`);
if (!PREVIA) {
  // a data de cada página: a do último commit que mexeu no que a faz (src/datas.mjs); sem a história, sem datas
  const { commits, porque, raso } = historia(RAIZ);
  if (!commits) {
    console.warn(`  ~ o sitemap sai sem datas: ${porque}`);
    if (raso) anotar('warning', `Sitemap sem datas: ${porque}. (Só o Renato pode corrigir.)`);
  }
  const quando = (p) => (commits && Array.isArray(p.fontes) ? dataDe(commits, [...COMUM, ...p.fontes]) : '');
  writeFileSync(SAIDA + 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexaveis.map((p) => {
    const data = quando(p);
    return `<url><loc>${absoluto(p.caminho)}</loc>${data ? `<lastmod>${data}</lastmod>` : ''}</url>`;
  }).join('\n')}\n</urlset>\n`);
}
writeFileSync(SAIDA + '.nojekyll', '');
console.log(`site: ${paginas.length} páginas (${lista.length} produtos) e ${stubs} reencaminhamentos em ${SAIDA.replace(RAIZ, '')}${BASE ? ` com base ${BASE}` : ''}${PREVIA ? ', pré-visualização (noindex)' : ''}${d.letraPropria ? `, letra do bordado: ${letra}` : ''}`);
