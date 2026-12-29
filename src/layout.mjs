// O esqueleto de todas as páginas: <head>, cabeçalho, rodapé e a gaveta do carrinho. O logótipo inteiro ao centro e o
// menu dividido pelos dois lados vêm da proposta que a Diana escolheu a 3 dez 2026; as cores e as letras são as que
// ela pediu a 27 dez 2026 (assets/css/site.css).
import { url, absoluto, esc, icone, logoPalavra, logoCompleto, PREVIA, API, fotoJpg, FORA, redesDe, whatsappUrl, instagramDM } from './util.mjs';
import { livroReclamacoes } from '../legal-comum/index.mjs';
import { assinatura } from './assinatura-r-digital.mjs';

export const VERSAO = { css: '', js: '', icones: {} };

// as letras que o browser descarrega logo (a do nome bordado só nas páginas com a prévia)
const FONTES = ['castoro-italico.woff2', 'rethink-sans.woff2'];

const NAV = [
  ['Loja', '/loja/'],
  ['Batismo', '/loja/batismo/'],   // as peças de batismo, na loja (a Diana, 27 dez 2026: «é tudo loja»); o conjunto abre-se de lá
  ['Tecidos', '/tecidos/'],
  ['Sobre nós', '/sobre/'],
];
const NO_MENU = [...NAV, ['Como encomendar', '/como-encomendar/'], ['Contactos', '/contactos/']];

// O cabeçalho: no computador, Loja · Batismo | logótipo | Tecidos · Sobre nós · saco; no telemóvel, ☰ · logótipo · saco.
// O menu do telemóvel ocupa o ecrã todo, por baixo do cabeçalho: as páginas e, no fundo, o WhatsApp e as redes
// (o Renato, 4 dez 2026).
function cabecalho(caminho, loja) {
  // marca-se uma só ligação, a mais certa: «page» se é esta página, «true» se esta página está lá dentro (uma peça da
  // loja; o conjunto, no batismo). O site.js copia estas marcas quando se muda de categoria sem sair da página.
  const onde = caminho === '/batismo/' ? '/loja/batismo/criar/' : caminho;
  const marcada = NO_MENU.map(([, h]) => h).filter((h) => onde.startsWith(h)).sort((a, b) => b.length - a.length)[0];
  const atual = (h) => (h === marcada ? ` aria-current="${h === caminho ? 'page' : 'true'}"` : '');
  const liga = ([t, h]) => `<a href="${url(h)}"${atual(h)}>${t}</a>`;
  const redes = redesDe(loja);
  const wa = redes.find((r) => r.id === 'whatsapp');
  const outras = redes.filter((r) => r !== wa);
  return `<header class="topo" data-topo>
  <div class="topo__dentro contentor">
    <div class="topo__lado">
      <button class="topo__botao topo__menu" type="button" data-menu-botao aria-expanded="false" aria-controls="menu" aria-label="Abrir o menu">${icone('menu', 'icone icone--abrir')}${icone('fechar', 'icone icone--fechar')}</button>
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
      ${NO_MENU.map(([t, h]) => `<a href="${url(h)}"${atual(h)}>${t}${icone('seta', 'icone icone--p')}</a>`).join('')}
    </nav>
    <div class="menu__fim contentor">
      <p class="sobretitulo">Fale connosco</p>
      ${wa ? `<a class="botao botao--acao botao--largo" href="${wa.href}" ${FORA}>${icone('whatsapp')}WhatsApp</a>` : ''}
      ${outras.length ? `<div class="menu__redes">${outras.map((r) => `<a class="botao botao--linha" href="${r.href}" ${FORA}>${icone(r.id)}${r.nome}</a>`).join('')}</div>` : ''}
    </div>
  </div>
</header>`;
}

// O rodapé: tudo ao centro, sobre o rosa
function rodape(d) {
  const { loja } = d;
  const links = [['Loja', '/loja/'], ['Batismo', '/loja/batismo/'], ['Tecidos', '/tecidos/'], ['Como encomendar', '/como-encomendar/'], ['Envios e devoluções', '/envios-e-devolucoes/'], ['Contactos', '/contactos/']];
  return `<footer class="rodape">
  <div class="contentor rodape-b">
    <a class="rodape-b__logo" href="${url('/')}" aria-label="mim'arte, página inicial">${logoCompleto('logo-completo', '220px')}</a>
    <p class="rodape-b__frase">${esc(loja.frase)}</p>
    <nav class="rodape-b__links" aria-label="Rodapé">${links.map(([t, h]) => `<a href="${url(h)}">${t}</a>`).join('')}</nav>
    <ul class="rodape__redes" role="list">${redesDe(loja).map((r) => `<li><a href="${r.href}" ${FORA}>${icone(r.id)}${r.nome}</a></li>`).join('')}</ul>
    <div class="rodape-b__legal"><p>© ${new Date().getFullYear()} mim'arte</p><nav aria-label="Informação legal"><a href="${url('/termos/')}">Termos e condições</a>
      <a href="${url('/privacidade/')}">Privacidade</a>
      ${livroReclamacoes({ variante: 'texto', classe: 'rodape__livro' })}</nav></div>
  </div>
  ${assinatura()}
</footer>`;
}

// O CHAT (a Diana, 9 dez 2026: «queria ter chat no site»): o botão redondo no canto de todas as páginas abre um
// cartão com o WhatsApp e o Instagram delas. A conversa continua no telemóvel onde já respondem, sem terceiros no site
// (nada carrega de fora, nada fica guardado). O WhatsApp abre com o texto da página já escrito (`pg.conversa`: na ficha,
// a peça e o endereço). Nos contactos não aparece: a página já é isto. Só se mostra com o JavaScript (site.js), que é
// quem o abre e fecha. O botão vem antes do cartão (o Tab e o leitor de ecrã entram no cartão logo a seguir ao botão);
// o CSS desenha o cartão por cima dele.
export function chat(pg, loja) {
  if (pg.id === 'contactos' || (!loja.whatsapp && !loja.instagram)) return '';
  const ola = pg.id === 'produto' ? 'Olá! Tem alguma dúvida sobre esta peça? Escreva-nos.' : 'Olá! Tem alguma dúvida? Escreva-nos.';
  return `<div class="chat" data-chat hidden>
  <button class="chat__botao" type="button" data-chat-botao aria-expanded="false" aria-controls="chat" aria-label="Fale connosco">${icone('mensagem', 'icone icone--abrir')}${icone('fechar', 'icone icone--fechar')}</button>
  <div class="chat__cartao" id="chat" role="region" aria-label="Fale connosco" data-chat-cartao hidden>
    <div class="chat__quem"><img src="${url('/assets/marca/icone-192.png')}" alt="" width="44" height="44" loading="lazy"><p><strong>mim'arte</strong><span>Tânia e Diana</span></p></div>
    <p class="chat__ola">${esc(ola)}</p>
    ${loja.whatsapp ? `<a class="botao botao--acao botao--largo" href="${esc(whatsappUrl(loja.whatsapp, pg.conversa || 'Olá!'))}" ${FORA}>${icone('whatsapp')}WhatsApp</a>` : ''}
    ${loja.instagram ? `<a class="botao botao--linha botao--largo" href="${esc(instagramDM(loja.instagram))}" ${FORA}>${icone('instagram')}Instagram</a>` : ''}
  </div>
</div>`;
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

// O CAMINHO ATÉ À PÁGINA, para o Google (o BreadcrumbList: «Loja › Mantas › …» por baixo do resultado), em todas as
// páginas que vão ao Google menos a inicial. As da loja dão o seu (pg.migalhas; na ficha é o mesmo que se vê); nas
// outras é «Início › <título da página>». As que ficam fora do Google (o carrinho, as legais) não o levam.
export function caminhoParaOGoogle(pg) {
  if (pg.caminho === '/' || pg.indexar === false) return [];
  const trilho = [['Início', '/'], ...(pg.migalhas || [[pg.titulo, pg.caminho]])];
  return [{
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: trilho.map(([nome, caminho], i) => ({ '@type': 'ListItem', position: i + 1, name: nome, item: absoluto(caminho) })),
  }];
}

export function pagina(d, pg) {
  const titulo = pg.titulo === 'mim\'arte' ? "mim'arte · enxoval de bebé e batismos" : `${pg.titulo} · mim'arte`;
  const descricao = pg.descricao || d.loja.frase;
  const imagem = pg.imagem ? fotoJpg(pg.imagem) : absoluto('/assets/marca/partilha.jpg');
  const indexar = !PREVIA && pg.indexar !== false;
  const ld = [...(pg.ld || []), ...caminhoParaOGoogle(pg)].map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('');
  return `<!doctype html>
<html lang="pt-PT"${API ? ` data-api="${esc(API)}"` : ''}>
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
<meta name="theme-color" content="#FDF4EF">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${url('/assets/marca/favicon.ico')}?v=${VERSAO.icones['favicon.ico']}" sizes="32x32">
<link rel="icon" href="${url('/assets/marca/favicon-192.png')}?v=${VERSAO.icones['favicon-192.png']}" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="${url('/assets/marca/icone-180.png')}?v=${VERSAO.icones['icone-180.png']}">
${FONTES.map((f) => `<link rel="preload" href="${url('/assets/fontes/' + f)}" as="font" type="font/woff2" crossorigin>`).join('\n')}
<link rel="stylesheet" href="${url('/assets/fontes/fontes.css')}?v=${VERSAO.css}">
<link rel="stylesheet" href="${url('/assets/css/site.css')}?v=${VERSAO.css}">
<script type="module" src="${url('/assets/js/site.js')}?v=${VERSAO.js}"></script>
${ld}
</head>
<body class="${pg.classe || ''}" data-base="${url('')}" data-pagina="${esc(pg.id || '')}">
<a class="saltar" href="#conteudo">Saltar para o conteúdo</a>
${cabecalho(pg.caminho, d.loja)}
<main id="conteudo">
${pg.corpo}
</main>
${rodape(d)}
${chat(pg, d.loja)}
${gaveta()}
</body>
</html>
`;
}
