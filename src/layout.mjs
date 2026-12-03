// O esqueleto de todas as páginas: <head>, cabeçalho, rodapé e a gaveta do carrinho. O desenho é o «Linho» (a
// proposta B, escolhida pela Diana a 3 dez 2026): o logótipo inteiro ao centro e o menu dividido pelos dois lados.
import { url, absoluto, esc, icone, logoPalavra, logoCompleto, PREVIA, fotoJpg } from './util.mjs';
import { livroReclamacoes } from '../legal-comum/index.mjs';

export const VERSAO = { css: '', js: '' };

// as letras que o browser descarrega logo (a do nome bordado só nas páginas com a prévia)
const FONTES = ['josefin-sans.woff2', 'rethink-sans.woff2'];

const NAV = [
  ['Loja', '/loja/'],
  ['Batismo', '/batismo/'],
  ['Tecidos', '/tecidos/'],
  ['Sobre nós', '/sobre/'],
];

// O cabeçalho: no computador, Loja · Batismo | logótipo | Tecidos · Sobre nós · saco; no telemóvel, ☰ · logótipo · saco
function cabecalho(caminho) {
  const atual = (h) => (caminho === h || (h !== '/' && caminho.startsWith(h)) ? ' aria-current="page"' : '');
  const liga = ([t, h]) => `<a href="${url(h)}"${atual(h)}>${t}</a>`;
  return `<header class="topo" data-topo>
  <div class="topo__dentro contentor">
    <div class="topo__lado">
      <button class="topo__botao topo__menu" type="button" data-menu-botao aria-expanded="false" aria-controls="menu" aria-label="Menu">${icone('menu')}</button>
      <nav class="topo__nav" aria-label="Loja">${NAV.slice(0, 2).map(liga).join('')}</nav>
    </div>
    <a class="topo__marca" href="${url('/')}" aria-label="mim'arte, página inicial">${logoCompleto('logo-completo logo-topo', '170px')}${logoPalavra('logo-palavra logo-topo-p')}</a>
    <div class="topo__lado topo__lado--dir">
      <nav class="topo__nav" aria-label="A marca">${NAV.slice(2).map(liga).join('')}</nav>
      <button class="topo__botao" type="button" data-abrir-carrinho aria-label="Carrinho" aria-haspopup="dialog">${icone('saco')}<span class="topo__conta" data-conta hidden>0</span></button>
    </div>
  </div>
  <div class="menu" id="menu" data-menu hidden>
    <nav class="menu__nav contentor" aria-label="Menu">
      ${NAV.map(([t, h]) => `<a href="${url(h)}"${atual(h)}>${t}${icone('seta', 'icone icone--p')}</a>`).join('')}
      <a href="${url('/como-encomendar/')}">Como encomendar${icone('seta', 'icone icone--p')}</a>
      <a href="${url('/contactos/')}">Contactos${icone('seta', 'icone icone--p')}</a>
    </nav>
  </div>
</header>`;
}

// O rodapé: tudo ao centro, sobre o linho mais escuro
function rodape(d) {
  const { loja } = d;
  const links = [['Loja', '/loja/'], ['Batismo', '/batismo/'], ['Tecidos', '/tecidos/'], ['Como encomendar', '/como-encomendar/'], ['Envios e devoluções', '/envios-e-devolucoes/'], ['Contactos', '/contactos/']];
  return `<footer class="rodape">
  <div class="contentor rodape-b">
    <a class="rodape-b__logo" href="${url('/')}" aria-label="mim'arte, página inicial">${logoCompleto('logo-completo', '220px')}</a>
    <p class="rodape-b__frase">${esc(loja.frase)}</p>
    <nav class="rodape-b__links" aria-label="Rodapé">${links.map(([t, h]) => `<a href="${url(h)}">${t}</a>`).join('')}</nav>
    <a class="rodape__insta" href="https://www.instagram.com/${loja.instagram}/" rel="noopener">${icone('instagram')}@${esc(loja.instagram)}</a>
    <div class="rodape-b__legal"><p>© ${new Date().getFullYear()} mim'arte</p><nav aria-label="Informação legal"><a href="${url('/termos/')}">Termos e condições</a>
      <a href="${url('/privacidade/')}">Privacidade</a>
      ${livroReclamacoes({ variante: 'texto', classe: 'rodape__livro' })}</nav></div>
  </div>
</footer>`;
}

function gaveta() {
  return `<dialog class="gaveta" data-gaveta aria-labelledby="gaveta-titulo">
  <div class="gaveta__cab">
    <h2 id="gaveta-titulo">O seu carrinho</h2>
    <button class="botao-icone" type="button" data-fechar-gaveta aria-label="Fechar">${icone('fechar')}</button>
  </div>
  <div class="gaveta__corpo" data-gaveta-corpo></div>
  <div class="gaveta__pe" data-gaveta-pe hidden>
    <p class="gaveta__total"><span>Subtotal</span><strong data-gaveta-subtotal></strong></p>
    <p class="gaveta__nota">Os portes aparecem no passo seguinte.</p>
    <a class="botao botao--acao botao--largo" href="${url('/finalizar/')}">Finalizar a encomenda</a>
    <a class="botao botao--linha botao--largo" href="${url('/carrinho/')}">Ver o carrinho</a>
  </div>
</dialog>
<div class="aviso-carrinho" data-aviso role="status" aria-live="polite" hidden></div>`;
}

export function pagina(d, pg) {
  const titulo = pg.titulo === 'mim\'arte' ? "mim'arte · enxoval de bebé e batismos" : `${pg.titulo} · mim'arte`;
  const descricao = pg.descricao || d.loja.frase;
  const imagem = pg.imagem ? fotoJpg(pg.imagem) : absoluto('/assets/marca/partilha.jpg');
  const indexar = !PREVIA && pg.indexar !== false;
  const ld = (pg.ld || []).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('');
  return `<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descricao)}">
${indexar ? `<link rel="canonical" href="${absoluto(pg.caminho)}">` : '<meta name="robots" content="noindex, nofollow">'}
<meta property="og:type" content="website">
<meta property="og:locale" content="pt_PT">
<meta property="og:site_name" content="mim'arte">
<meta property="og:title" content="${esc(pg.titulo === "mim'arte" ? "mim'arte · enxoval de bebé e batismos" : pg.titulo)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:image" content="${imagem}">
<meta name="theme-color" content="#F6F1EA">
<link rel="icon" href="${url('/assets/marca/favicon.ico')}" sizes="32x32">
<link rel="icon" href="${url('/assets/marca/icone-192.png')}" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="${url('/assets/marca/icone-180.png')}">
${FONTES.map((f) => `<link rel="preload" href="${url('/assets/fontes/' + f)}" as="font" type="font/woff2" crossorigin>`).join('\n')}
<link rel="stylesheet" href="${url('/assets/fontes/fontes.css')}?v=${VERSAO.css}">
<link rel="stylesheet" href="${url('/assets/css/site.css')}?v=${VERSAO.css}">
<script type="module" src="${url('/assets/js/site.js')}?v=${VERSAO.js}"></script>
${ld}
</head>
<body class="${pg.classe || ''}" data-base="${url('')}" data-pagina="${esc(pg.id || '')}">
<a class="saltar" href="#conteudo">Saltar para o conteúdo</a>
${cabecalho(pg.caminho)}
<main id="conteudo">
${pg.corpo}
</main>
${rodape(d)}
${gaveta()}
</body>
</html>
`;
}
