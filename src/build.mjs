// Gera o site em _site/:  node src/build.mjs [--base=/mimarte] [--site=https://…] [--variante=a|b|c] [--saida=_site]
//                                            [--propostas='{"a":"/mimarte","b":"/mimarte/propostas/b"}'] [--producao]
// Antes: python3 scripts/imagens.py (as fotografias e as amostras em versões web, com cache).
// O conteúdo está em content/ e as regras em src/lib/regras.mjs: um problema que «bloqueia» pára o build; um
// que «neutraliza» esconde só aquele produto.
import { mkdirSync, rmSync, writeFileSync, cpSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { procurarFrasesProibidas } from '../legal-comum/index.mjs';
import * as R from './lib/regras.mjs';
import { RAIZ, BASE, BASE_IMG, PRODUCAO, PREVIA, VARIANTE, lerTexto, absoluto, url, carregarFotos, FOTOS, fotoPequena, amostra } from './util.mjs';
import { pagina, VERSAO, VARIANTES } from './layout.mjs';
import * as P from './paginas.mjs';
import { paginasDeTexto } from './textos.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const SAIDA = RAIZ + (arg('saida') || '_site').replace(/\/?$/, '/');
const ler = (f) => JSON.parse(lerTexto(f));
if (!VARIANTES[VARIANTE]) { console.error(`variante «${VARIANTE}» desconhecida (a, b ou c)`); process.exit(1); }

// ── O conteúdo ──
const loja = ler(R.FICHEIROS.loja);
const catalogo = ler(R.FICHEIROS.catalogo);
const fotos = ler(R.FICHEIROS.fotos);
const produtos = Object.fromEntries(readdirSync(RAIZ + R.PASTAS.produtos).filter((f) => f.endsWith('.json')).sort()
  .map((f) => [f.slice(0, -5), { slug: f.slice(0, -5), ...ler(`${R.PASTAS.produtos}/${f}`) }]));

// ── As regras ──
const problemas = R.problemas({ loja, catalogo, produtos, fotos });
for (const p of problemas) console.log(`  ${p.classe === 'avisa' ? '!' : '×'} ${p.mensagem}`);
const bloqueiam = problemas.filter((p) => p.classe === 'bloqueia');
if (bloqueiam.length) { console.error('O site não se constrói:\n' + bloqueiam.map((p) => ' - ' + p.mensagem).join('\n')); process.exit(1); }
const escondidos = new Set(problemas.filter((p) => p.classe === 'neutraliza').map((p) => p.chave.split(':')[1]));
if (PRODUCAO) {
  const falta = ['nome', 'nif', 'morada', 'email'].filter((k) => !loja.empresa?.[k]);
  if (falta.length) { console.error('Em produção faltam os dados legais da loja: ' + falta.join(', ')); process.exit(1); }
  if (loja.entrega.porConfirmar) { console.error('Em produção os portes têm de estar confirmados (entrega.porConfirmar).'); process.exit(1); }
  if (!loja.prazo) { console.error('Em produção falta o prazo de confeção (loja.prazo).'); process.exit(1); }
}

// ── As fotografias e as amostras ──
if (!existsSync(RAIZ + '.cache/imagens/manifesto.json')) execFileSync('python3', [RAIZ + 'scripts/imagens.py'], { stdio: 'inherit' });
carregarFotos(fotos);

const lista = Object.values(produtos).filter((p) => R.noSite(p) && !escondidos.has(p.slug)).sort((a, b) => (a.ordem ?? 500) - (b.ordem ?? 500));
const visiveis = Object.fromEntries(lista.map((p) => [p.slug, p]));
const d = { loja, catalogo, produtos: visiveis, lista };

// ── A saída ──
rmSync(SAIDA, { recursive: true, force: true });
mkdirSync(SAIDA + 'assets/img', { recursive: true });
for (const pasta of ['css', 'js', 'fontes', 'marca']) cpSync(RAIZ + 'assets/' + pasta, SAIDA + 'assets/' + pasta, { recursive: true });
cpSync(RAIZ + 'src/lib/regras.mjs', SAIDA + 'assets/js/regras.mjs');
const manifesto = JSON.parse(readFileSync(RAIZ + '.cache/imagens/manifesto.json', 'utf8'));
if (BASE_IMG === BASE) {   // as propostas B e C usam as imagens da A
  for (const [nome, f] of Object.entries(manifesto.fotos)) {
    if (!FOTOS[nome]) continue;
    for (const x of [...f.larguras.flatMap((w) => f.formatos.map((fmt) => `${nome}-${f.resumo}-${w}.${fmt}`)), `${nome}-${f.resumo}-${f.jpg}.jpg`]) cpSync(RAIZ + '.cache/imagens/' + x, SAIDA + 'assets/img/' + x);
  }
  for (const n of Object.values(manifesto.amostras)) for (const alt of [160, 320]) cpSync(RAIZ + `.cache/imagens/${n}-${alt}.webp`, SAIDA + `assets/img/${n}-${alt}.webp`);
}

// A versão de cada ficheiro (o GitHub Pages guarda tudo 10 minutos em cache: o «?v=» muda com o conteúdo)
const resumo = (...fs) => { const h = createHash('sha256'); for (const f of fs) h.update(readFileSync(f)); return h.digest('hex').slice(0, 10); };
VERSAO.css = resumo(RAIZ + 'assets/css/site.css', RAIZ + 'assets/fontes/fontes.css');
VERSAO.js = resumo(RAIZ + 'assets/js/site.js', RAIZ + 'src/lib/regras.mjs');
writeFileSync(SAIDA + 'assets/js/site.js', readFileSync(RAIZ + 'assets/js/site.js', 'utf8').replace("from './regras.mjs'", `from './regras.mjs?v=${VERSAO.js}'`));

// O catálogo que o browser lê (o carrinho recalcula tudo com as regras: o preço nunca vem da página)
const dadosBrowser = {
  versao: VERSAO.js,
  produtos: Object.fromEntries(lista.map((p) => [p.slug, {
    nome: p.nome, preco: p.preco, categoria: p.categoria, volumoso: !!p.volumoso, opcoes: p.opcoes || [],
    personalizacao: p.personalizacao || null, escolhas: p.escolhas || [],
    foto: fotoPequena(p.fotos[0]), url: url(`/loja/${p.categoria}/${p.slug}/`),
  }])),
  tecidos: catalogo.tecidos.map((t) => ({ id: t.id, nome: t.nome, img: amostra('tecido:' + t.id) })),
  detalhes: catalogo.detalhes.map((t) => ({ id: t.id, nome: t.nome, img: t.id === 'combinar' ? null : amostra('tecido:' + t.id) })),
  linhas: catalogo.linhas,
  lacos: catalogo.lacos.map((t) => ({ id: t.id, nome: t.nome, cor: t.cor, img: amostra('laco:' + t.id) })),
  rendas: catalogo.rendas.map((t) => ({ id: t.id, nome: t.nome, img: amostra('renda:' + t.id) })),
  entrega: loja.entrega, instagram: loja.instagram,
};
mkdirSync(SAIDA + 'assets/dados', { recursive: true });
writeFileSync(SAIDA + 'assets/dados/catalogo.json', JSON.stringify(dadosBrowser));

// ── As páginas ──
const paginas = [
  P.inicio(d), P.loja(d), ...catalogo.categorias.map((c) => P.loja(d, c.id)), ...lista.map((p) => P.produto(d, p)),
  P.batismo(d), P.tecidos(d), P.sobre(d), P.comoEncomendar(d),
  P.carrinho(d), P.finalizar(d), P.obrigado(d), ...paginasDeTexto(loja), P.naoEncontrada(d),
];
const frases = [];
for (const pg of paginas) {
  const html = pagina(d, pg);
  const destino = pg.caminho.endsWith('.html') ? SAIDA + pg.caminho.slice(1) : SAIDA + pg.caminho.slice(1) + 'index.html';
  mkdirSync(destino.replace(/[^/]+$/, ''), { recursive: true });
  writeFileSync(destino, html);
  for (const f of procurarFrasesProibidas(html)) frases.push(`${pg.caminho}: ${f.frase || f}`);
}
if (frases.length) { console.error('Frases proibidas (legal-comum):\n' + frases.join('\n')); process.exit(1); }

// ── robots.txt e sitemap (só as páginas de destino; as legais ficam de fora, com noindex) ──
const indexaveis = paginas.filter((p) => p.indexar !== false && !p.caminho.endsWith('.html'));
writeFileSync(SAIDA + 'robots.txt', PREVIA ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nSitemap: ${absoluto('/sitemap.xml')}\n`);
if (!PREVIA) {
  const hoje = new Date().toISOString().slice(0, 10);
  writeFileSync(SAIDA + 'sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexaveis.map((p) => `<url><loc>${absoluto(p.caminho)}</loc><lastmod>${hoje}</lastmod></url>`).join('\n')}\n</urlset>\n`);
}
writeFileSync(SAIDA + '.nojekyll', '');
console.log(`site ${VARIANTE.toUpperCase()}: ${paginas.length} páginas (${lista.length} produtos) em ${SAIDA.replace(RAIZ, '')}${BASE ? ` com base ${BASE}` : ''}${PREVIA ? ', pré-visualização (noindex)' : ''}`);
