// As páginas da loja: início, loja (e as categorias), ficha de cada peça, batismo, tecidos, sobre nós,
// como encomendar, carrinho, finalizar, obrigado e a página que não existe.
import { url, esc, euro, foto, amostra, icone, porConfirmar, instagramDM, absoluto, fotoJpg, portesPT, pecasGrandes, FORA, redesDe, fotosDoFolho, API, PRAZO_MAXIMO, ornato, localidadeDe } from './util.mjs';
import { emLinha, paragrafos, marcadoresDe } from './escrita.mjs';
import { precoBase, opcoesDe, opcoesIniciais, pedeEscolha, pedeTexto, ESCOLHAS, centimos, FICHEIROS, PASTAS, esgotado } from './lib/regras.mjs';
import { SEM_LIVRE_RESOLUCAO_PERSONALIZADO, BOTAO_ENCOMENDA, avisoDe, avisosPeloNome } from '../legal-comum/index.mjs';

// ═════════════════════════════ QUEM FAZ E OS AVISOS ═════════════════════════════
/* Quem faz a peça, com a morada e o email, e o aviso de segurança que ela pede, na própria ficha (Reg. (UE) 2023/988, art. 19.º).
   Nas que chegam feitas e levam só o nome gravado ou os enfeites, a loja personaliza; nas que se vendem como chegam, vende. Uma peça
   nova do painel é feita por elas, e o aviso sai do nome (legal-comum); o que o nome não diz está aqui. */
const NAO_E_FEITA_AQUI = Object.freeze({
  roca: 'Personalizado por', escova: 'Personalizado por', amiguinho: 'Personalizado por', 'vela-de-batismo': 'Personalizado por', 'concha-de-batismo': 'Personalizado por',
  'caixa-de-batismo-em-madeira': 'Personalizado por',
  essencia: 'Vendido por',
});
export const quemFaz = (p) => NAO_E_FEITA_AQUI[p.slug] || 'Feito por';
/** «Feito por: mim'arte · a terra · o email», na ficha de cada peça. */
export const feitoPor = (loja, p) => `${quemFaz(p)}: ${[loja.nome, localidadeDe(loja.empresa.morada), loja.empresa.email].filter(Boolean).join(' · ')}`;
const AVISO_DE = Object.freeze({
  'almofada-bombom': 'almofada', 'almofada-decorativa': 'almofada', 'almofada-nuvem': 'almofada', 'tapa-pezinhos': 'tapa-ovo',
  'balao-decorativo': 'decoracao-infantil', 'vela-de-batismo': 'vela-enfeitada', essencia: 'ambientador',
});
/* Os avisos com as palavras da Diana (28 dez 2026), em vez dos que vêm do nome da peça. */
const AVISOS_DA_DIANA = Object.freeze([
  ['roupa-de-berco', /\bcolchas?\b/i, 'Em bebés com menos de 12 meses, prender bem a colcha debaixo do colchão, sem ultrapassar a altura das axilas.'],
  ['protetor-de-berco', /./, 'Prender todos os laços por fora das grades, justos e com as pontas fora do alcance do bebé.'],
  ['tapa-ovo', /./, 'Tirar dentro do carro e em sítios quentes.'],
]);
export function aviso(p) {
  if (p.slug === 'almofada-de-amamentacao') return 'Usar com o bebé acordado e sempre com um adulto a ver. Não o deixar a dormir na almofada.';
  const chaves = [...new Set([...avisosPeloNome(p.nome), AVISO_DE[p.slug]].filter(Boolean))];
  const dela = AVISOS_DA_DIANA.filter(([chave, nome]) => chaves.includes(chave) && nome.test(p.nome));
  const resto = chaves.filter((c) => !dela.some(([chave]) => chave === c));
  return [resto.length ? avisoDe(resto) : '', ...dela.map(([, , texto]) => texto)].filter(Boolean).join(' ');
}

const precoTexto = (p) => { const b = precoBase(p); return b ? `${b.desde ? 'desde ' : ''}${euro(b.base)}` : ''; };
const categoriaDe = (d, id) => d.catalogo.categorias.find((c) => c.id === id);
const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

// ── Peças comuns ──
/* Uma peça em rotura de stock (a Diana, 28 dez 2026) continua na loja, com o preço e esta etiqueta, e não se encomenda. */
const SEM_STOCK = 'Rotura de stock';
/* Inteiro na linha: no telemóvel partia-se no hífen. */
const ENVIAMOS_LHE = '<span class="junto">enviamos-lhe</span>';
export function cartaoProduto(p, { sizes = '(max-width: 640px) 46vw, (max-width: 1100px) 30vw, 300px', prioridade = false } = {}) {
  return `<a class="cartao" href="${url(`/loja/${p.categoria}/${p.slug}/`)}">
  <span class="cartao__foto">${foto(p.fotos[0], { sizes, prioridade })}${p.fotos[1] ? foto(p.fotos[1], { sizes, classe: 'cartao__foto2', alt: '' }) : ''}${esgotado(p) ? `<span class="cartao__selo">${SEM_STOCK}</span>` : ''}</span>
  <span class="cartao__nome">${esc(p.nome)}</span>
  <span class="cartao__preco">${precoTexto(p)}</span>
</a>`;
}

function cabecaPagina(titulo, frase, { centro = false } = {}) {
  return `<section class="pagina-topo${centro ? ' pagina-topo--centro' : ''}"><div class="contentor">
  <h1>${titulo}</h1>${ornato()}${frase ? `<p class="pagina-topo__frase">${frase}</p>` : ''}
</div></section>`;
}

const migalhas = (itens) => `<nav class="migalhas" aria-label="Está aqui"><ol>${itens.map(([t, h], i) => i === itens.length - 1
  ? `<li aria-current="page">${esc(t)}</li>` : `<li><a href="${url(h)}">${esc(t)}</a></li>`).join('')}</ol></nav>`;

// O QUE FAZ CADA PÁGINA, para a data dela no sitemap (src/datas.mjs): os ficheiros de onde vem o que ela mostra (o
// texto, as peças dos cartões, as fotografias). O que entra em todas (o código, o legal, os dados da loja) junta-se lá.
// Uma pasta acaba em «/». Uma página nova sem `fontes` vai para o sitemap sem data.
const fonteDaPeca = (p) => `${PASTAS.produtos}/${p.slug}.json`;
const fontesDasFotos = (...ids) => ids.flat(Infinity).filter(Boolean).map((id) => `${PASTAS.fotos}/${id}.jpg`);
const fontesDoCartao = (p) => [fonteDaPeca(p), ...fontesDasFotos(p.fotos.slice(0, 2))];

// ═════════════════════════════ INÍCIO ═════════════════════════════
// Os textos, as fotografias, as peças e os tecidos vêm de content/inicio.json (o painel edita-o); o que não existir
// (uma peça escondida, um tecido que saiu) fica de fora. O desenho é o que a Diana pediu a 27 dez 2026: a fotografia dos
// saquinhos a desfazer-se no creme, o texto dela por cima e um só botão, «Ver a loja» (o de criar o batismo saiu: «é tudo
// loja e nas categorias já terá batismo»).
// O desenho de cada frase da faixa sai do que ela diz, para continuar certo quando a mudam no painel.
const desenhoDaFaixa = (t) => (/envi|entreg|portes|europa/i.test(t) ? 'carrinhaCoracao' : /encomenda|costur|artesan|à mão/i.test(t) ? 'maquina' : 'coracao');
export function inicio(d) {
  const I = d.inicio;
  const M = marcadoresDe(d.loja);
  const pedidos = (I.pedidos || []).map((s) => d.produtos[s]).filter(Boolean);
  const amostras = (I.tecidos || []).map((id) => d.catalogo.tecidos.find((t) => t.id === id)).filter(Boolean);
  return {
    caminho: '/', id: 'inicio', titulo: "mim'arte", classe: 'pg-inicio', imagem: I.capa.foto,
    descricao: "Enxoval de bebé e batismos feitos à mão: fraldas, mantas, tapa ovo, caminha e o conjunto de batismo, com o tecido, as cores e o nome à sua escolha.",
    ld: [
      // o nome do site no Google, por cima do endereço (sem isto, aparece «mimartebaby.pt»): diz-se só na página inicial
      { '@context': 'https://schema.org', '@type': 'WebSite', name: "mim'arte", alternateName: 'mimarte', url: absoluto('/'), inLanguage: 'pt-PT' },
      // a loja e o logótipo: uma loja só online (uma Store é uma loja de rua, e o Google pede-lhe a morada)
      { '@context': 'https://schema.org', '@type': 'OnlineStore', name: "mim'arte", url: absoluto('/'), logo: absoluto('/assets/marca/icone-512.png'),
        image: absoluto('/assets/marca/partilha.jpg'), description: d.loja.frase, sameAs: redesDe(d.loja).filter((r) => r.id !== 'whatsapp').map((r) => r.href) },
    ],
    fontes: [FICHEIROS.inicio, FICHEIROS.catalogo, FICHEIROS.fotos, `${PASTAS.tecidos}/`,
      ...fontesDasFotos(I.capa.foto, I.batismo.foto, d.catalogo.categorias.map((c) => c.foto)), ...pedidos.flatMap(fontesDoCartao)],
    corpo: `
<section class="capa">
  <div class="capa__texto">
    ${I.capa.sobretitulo ? `<p class="sobretitulo">${emLinha(I.capa.sobretitulo, M)}</p>` : ''}
    <h1>${emLinha(I.capa.titulo, M)}</h1>
    ${ornato()}
    ${I.capa.texto ? `<p class="capa__frase">${emLinha(I.capa.texto, M)}</p>` : ''}
    <a class="botao botao--acao capa__botao" href="${url('/loja/')}">${icone('saco')}Ver a loja</a>
  </div>
  <figure class="capa__foto">${foto(I.capa.foto, { sizes: '(max-width: 759px) 100vw, 58vw', prioridade: true })}${I.capa.legenda ? `<figcaption>${esc(I.capa.legenda)}</figcaption>` : ''}</figure>
</section>
${(I.faixa || []).length ? `<div class="faixa"><ul class="faixa__lista contentor" role="list">${I.faixa.map((x) => `<li>${icone(desenhoDaFaixa(x))}<span>${esc(x)}</span></li>`).join('')}</ul></div>` : ''}

<section class="seccao" aria-labelledby="t-categorias">
  <div class="contentor">
    <div class="seccao__cab seccao__cab--centro"><h2 id="t-categorias" class="seccao__titulo">Um mundo de mimos para o seu bebé</h2>${ornato()}</div>
    <ul class="mosaico" role="list">
      ${d.catalogo.categorias.map((c) => `<li><a class="mosaico__item" href="${url(`/loja/${c.id}/`)}">
        <span class="mosaico__foto">${foto(c.foto, { sizes: '(max-width: 759px) 30vw, 190px', alt: '' })}</span>
        <span class="mosaico__nome">${esc(c.nome)}</span></a></li>`).join('')}
    </ul>
  </div>
</section>
${pedidos.length ? `
<section class="seccao" aria-labelledby="t-pedidos">
  <div class="contentor">
    <div class="seccao__cab"><h2 id="t-pedidos" class="seccao__titulo">Os mais pedidos</h2><a class="ligacao-seta" href="${url('/loja/')}">Ver a loja${icone('seta', 'icone icone--p')}</a>${ornato()}</div>
    <ul class="grelha grelha--4 grelha--fila-telemovel" role="list">${pedidos.map((p) => `<li>${cartaoProduto(p)}</li>`).join('')}</ul>
  </div>
</section>` : ''}

<section class="seccao" aria-labelledby="t-batismo">
  <div class="contentor">
    <div class="destaque">
      <div class="destaque__foto">${foto(I.batismo.foto, { sizes: '(max-width: 900px) 92vw, 600px' })}</div>
      <div class="destaque__texto">
        <h2 id="t-batismo" class="seccao__titulo">${emLinha(I.batismo.titulo, M)}</h2>
        ${ornato()}
        ${I.batismo.texto ? paragrafos(I.batismo.texto, M) : ''}
        <p class="nota-suave">${icone('relogio', 'icone icone--p')}Encomende com ${esc(d.loja.batismoAntecedencia)} de antecedência.</p>
        <a class="botao botao--acao" href="${url('/loja/batismo/')}">Ver as peças</a>
      </div>
    </div>
  </div>
</section>
${amostras.length ? `
<section class="seccao" aria-labelledby="t-tecidos">
  <div class="contentor">
    <div class="seccao__cab"><h2 id="t-tecidos" class="seccao__titulo">${d.catalogo.tecidos.length} tecidos à escolha</h2><a class="ligacao-seta" href="${url('/tecidos/')}">Ver os tecidos${icone('seta', 'icone icone--p')}</a>${ornato()}</div>
    <ul class="tecidos-fila" role="list">
      ${amostras.map((t) => `<li><img src="${amostra('tecido:' + t.id, 320)}" width="320" height="320" alt="" loading="lazy" decoding="async"><span>${esc(t.nome)}</span></li>`).join('')}
    </ul>
  </div>
</section>` : ''}

<section class="seccao" aria-labelledby="t-nos">
  <div class="contentor citacao">
    <h2 id="t-nos" class="sr">O que dizem as mães</h2>
    ${I.citacao?.texto ? `<blockquote><p>«${esc(I.citacao.texto)}»</p></blockquote>
    ${I.citacao.quem ? `<p class="citacao__quem">${esc(I.citacao.quem)}</p>` : ''}` : ''}
    <p class="citacao__nos">${I.nos ? `${emLinha(I.nos, M)} ` : ''}<a href="${url('/sobre/')}">Sobre nós</a></p>
  </div>
</section>`,
  };
}

// ═════════════════════════════ LOJA ═════════════════════════════
export function loja(d, catId = null) {
  const cat = catId ? categoriaDe(d, catId) : null;
  const lista = cat ? d.lista.filter((p) => p.categoria === cat.id) : d.lista;
  const caminho = cat ? `/loja/${cat.id}/` : '/loja/';
  const itens = [['Todas as peças', '/loja/', null, d.lista.length], ...d.catalogo.categorias.map((c) => [c.nome, `/loja/${c.id}/`, c.id, d.lista.filter((p) => p.categoria === c.id).length])];
  return {
    caminho, id: 'loja', titulo: cat ? cat.nome : 'Loja', classe: 'pg-loja',
    descricao: cat ? `${cat.nome}: ${cat.frase} Feito à mão pela mim'arte, com o nome bordado.` : "Todas as peças da mim'arte: caminha, passeio, mantas, muda e banho, miminhos e batismo, feitas por encomenda.",
    imagem: cat ? cat.foto : null,
    migalhas: cat ? [['Loja', '/loja/'], [cat.nome, caminho]] : [['Loja', '/loja/']],
    // os cartões das peças desta lista e, ao lado, todas as categorias com o número de peças: qualquer peça conta
    fontes: [FICHEIROS.catalogo, FICHEIROS.fotos, `${PASTAS.produtos}/`, ...fontesDasFotos(cat?.foto, lista.map((p) => p.fotos.slice(0, 2)))],
    corpo: `
<section class="pagina-topo"><div class="contentor">
  <h1>Loja</h1>${ornato()}
  <p class="pagina-topo__frase">Cada peça é feita por encomenda, com o tecido, as cores e o nome que escolher.</p>
</div></section>
<section class="seccao seccao--primeira" data-loja>
  <div class="contentor loja-b">
    <nav class="loja-b__lado" aria-label="Categorias" data-pastilhas>
      ${itens.map(([t, h, id, n]) => `<a class="loja-b__cat" href="${url(h)}"${(id || null) === (cat?.id || null) ? ' aria-current="page"' : ''} data-separador>${esc(t)}<span>${n}</span></a>`).join('')}
    </nav>
    <div class="loja-painel" data-painel>
      <div class="loja-painel__cab">
        <h2 class="loja-painel__titulo">${cat ? esc(cat.nome) : 'Todas as peças'}</h2>
        <p class="loja-painel__frase">${cat ? esc(cat.frase) : plural(lista.length, 'peça', 'peças')}</p>
      </div>
      <ul class="grelha" role="list">${lista.map((p, i) => `<li>${cartaoProduto(p, { prioridade: i < 2 })}</li>`).join('')}</ul>
      ${cat?.id === 'batismo' ? `<p class="painel-convite">${icone('vela')}<span>Quer o conjunto todo com o mesmo nome e o mesmo laço? <a href="${url('/batismo/')}">Crie o conjunto de batismo</a>.</span></p>` : ''}
    </div>
  </div>
</section>`,
  };
}

// ═════════════════════════════ FICHA DO PRODUTO ═════════════════════════════
// Uma opção: um valor à escolha ou, numa de «várias», os que a pessoa quiser (pelo menos um). O estado com que a página abre é o
// das regras (opcoesIniciais): o que só se pede com um valor já vem à vista, ou escondido, sem saltar quando o site.js arranca.
const VARIAS = '(pode escolher mais do que um)';
const pilulas = (o, campo, quanto) => `<div class="pilulas">${o.valores.map((v, i) => `<label class="pilula"><input type="${o.varias ? 'checkbox' : 'radio'}" name="${esc(campo)}" value="${i}"${(o.varias ? v.marcado : i === 0) ? ' checked' : ''}><span>${esc(v.nome)}${quanto(v.suplemento)}</span></label>`).join('')}</div>`;
const erroDaOpcao = (o) => (o.varias ? '<p class="escolha__erro" data-erro hidden></p>' : '');
function grupoOpcoes(o) {
  return `<fieldset class="escolha" data-opcao="${esc(o.id)}">
  <legend>${esc(o.nome)}${o.varias ? ` <span class="opcional">${VARIAS}</span>` : ''}</legend>
  ${pilulas(o, `op-${o.id}`, (s) => (s > 0 ? ` <small>+${euro(s)}</small>` : ''))}
  ${erroDaOpcao(o)}
</fieldset>`;
}

// «combinarCom»: com o que combina a escolha «a combinar» (o tecido; na cor do folho, a linha combina com o folho).
// «marcado»: a escolha que já vem marcada. «antes»: o que vai entre a legenda e as amostras. «escondida»: a que só se pede com um
// valor de uma opção, e ao abrir ainda não se pede (o site.js mostra-a).
function grupoAmostras(d, id, { rotulo, lista, obrigatoria, chave, grupos = null, combinar = false, combinarCom = 'o tecido', marcado = null, antes = '', escondida = false }) {
  const nomeCombinar = (x) => (combinarCom === 'o tecido' ? x.nome : `A combinar com ${combinarCom}`);
  const item = (x) => x.id === 'combinar'
    ? `<label class="amostra amostra--combinar" title="${esc(nomeCombinar(x))}"><input type="radio" name="${id}" value="combinar" checked aria-label="${esc(nomeCombinar(x))}"><span class="amostra__bola">${icone('coracao', 'icone icone--p')}</span></label>`
    : `<label class="amostra${chave === 'renda' ? ' amostra--renda' : ''}" title="${esc(x.nome)}"><input type="radio" name="${id}" value="${esc(x.id)}" aria-label="${esc(x.nome)}"${obrigatoria ? ' required' : ''}${marcado === x.id ? ' checked' : ''}>`
      + (chave ? `<span class="amostra__bola"><img src="${amostra(`${chave}:${x.id}`)}" alt="" loading="lazy" decoding="async"></span>`
        : `<span class="amostra__bola" style="--cor:${x.cor}"></span>`) + `</label>`;
  const corpo = grupos
    ? grupos.map((g) => { const xs = lista.filter((x) => x.grupo === g.id); return xs.length ? `<p class="amostras__grupo">${esc(g.nome)}</p><div class="amostras">${xs.map(item).join('')}</div>` : ''; }).join('')
    : `<div class="amostras">${lista.map(item).join('')}</div>`;
  const valor = combinar ? `a combinar com ${combinarCom}` : marcado ? (lista.find((x) => x.id === marcado)?.nome || '') : obrigatoria ? (id === 'tecido' ? 'escolha um' : 'escolha uma') : '';
  return `<fieldset class="escolha escolha--amostras" data-escolha="${id}"${combinar ? ` data-combinar="a combinar com ${esc(combinarCom)}"` : ''}${escondida ? ' hidden' : ''}>
  <legend>${esc(rotulo)}: <span class="escolha__valor" data-valor>${esc(valor)}</span></legend>
  ${antes}${corpo}
  <p class="escolha__erro" data-erro hidden></p>
</fieldset>`;
}

// A prévia do nome. O bordado numa amostra larga do tecido escolhido (sem tecido, o linho), com o nome grande na
// letra do bordado e na cor da linha («a combinar» = um tom do próprio tecido). A letra é a delas quando a carregam
// no painel (content/loja.json → bordado.letra); até lá, a Comforter, e a legenda avisa que pode variar.
// Na cor do folho, o nome borda-se no plumetis branco: a amostra é um recorte de uma fotografia verdadeira
// (assets/texturas/plumetis.webp) e a linha «a combinar» é um tom do folho que se lê no branco (site.js).
export function previa(d, p, { batismo = false, folho = false, escondida = false } = {}) {
  const pers = batismo ? { tipo: 'bordado', data: true } : p.personalizacao;
  if (!pers) return '';
  const tipo = pers.tipo;
  const comTecido = !batismo && (p.escolhas || []).includes('tecido');
  const noPlumetis = !batismo && folho && tipo === 'bordado';
  const variar = d.letraPropria ? '' : ' (a letra pode variar um pouco)';
  const legenda = batismo ? `Assim fica a toalha bordada${variar}.`
    : { bordado: `Assim fica o nome bordado${variar}.`, gravacao: 'Assim fica o nome gravado a laser na madeira.', estampagem: 'Assim fica o nome estampado.', acrilico: 'Assim fica a medalha, em acrílico dourado.' }[tipo];
  const exemplo = pers.data ? 'Maria Leonor' : tipo === 'gravacao' ? 'Duarte' : 'Matilde';
  const texto = `${pers.data ? '<span class="previa__titulo">O meu batismo</span>' : ''}<span class="previa__nome" data-previa-nome>${exemplo}</span>${pers.data ? '<span class="previa__data" data-previa-data>23.05.2026</span>' : ''}`;
  const fundo = noPlumetis
    ? `<div class="previa__fundo" data-previa-folho style="--tecido-img:url(${url('/assets/texturas/plumetis.webp')});--tecido-cor:#EFECE6">${texto}</div>`
    : `<div class="previa__fundo"${tipo === 'bordado' && comTecido ? ' data-previa-tecido' : ''}>${texto}</div>`;
  return `<figure class="previa previa--${tipo}${pers.data ? ' previa--data' : ''}${batismo ? ' previa--batismo' : ''}${tipo === 'gravacao' && pers.data ? ' previa--tampa' : ''} previa--vazia" data-previa data-exemplo="${exemplo}" aria-hidden="true"${escondida ? ' hidden' : ''}>
  ${fundo}
  <figcaption>${legenda}</figcaption>
</figure>`;
}

export function produto(d, p) {
  const cat = categoriaDe(d, p.categoria);
  const b = precoBase(p);
  const pers = p.personalizacao;
  const esc_ = p.escolhas || [];
  const opcoes = opcoesDe(p);
  const iniciais = opcoesIniciais(p);
  const comTexto = pedeTexto(p, iniciais);
  const escondida = (id) => !pedeEscolha(p, id, iniciais);
  const relacionados = d.lista.filter((x) => x.categoria === p.categoria && x.slug !== p.slug).slice(0, 4);
  // A cor do folho (util.mjs → fotosDoFolho): a escolha vem primeiro, já marcada com a cor da fotografia de capa, e as
  // fotografias mudam de cor com ela (site.js). No telemóvel, a galeria fica longe das cores: por cima delas, a faixa
  // do folho (a fotografia que a galeria mostra, recortada no folho). Cada fotografia simulada diz «Cor simulada».
  const doFolho = fotosDoFolho(p, d.folhos);
  const coresDoFolho = d.catalogo.detalhes.filter((x) => x.id !== 'combinar');
  const corInicial = doFolho ? (coresDoFolho.find((x) => x.id === d.folhos[doFolho[0]].cor) || coresDoFolho[0])?.id : null;
  const muda = (f) => (doFolho?.includes(f) ? ` data-folho="${esc(f)}"` : '');
  const selo = '<span class="folho-simulada" data-simulada hidden>Cor simulada</span>';
  const faixa = doFolho ? `<div class="folho-faixa" aria-hidden="true">${doFolho.map((f, i) => `<span class="folho-faixa__foto"${muda(f)} style="--foco:${esc(d.folhos[f].foco || '50% 50%')}"${i ? ' hidden' : ''}>${foto(f, { sizes: '(max-width: 860px) 100vw, 1px', alt: '', lazy: true })}${selo}</span>`).join('')}</div>` : '';
  const grupoDetalhes = !esc_.includes('detalhes') ? ''
    : doFolho ? grupoAmostras(d, 'detalhes', { rotulo: 'Cor do folho', lista: coresDoFolho, chave: 'tecido', marcado: corInicial, antes: faixa, escondida: escondida('detalhes') })
    : grupoAmostras(d, 'detalhes', { rotulo: 'Folho e laço', lista: d.catalogo.detalhes, combinar: true, chave: 'tecido', escondida: escondida('detalhes') });
  const textoCampo = pers ? `<div class="escolha escolha--texto" data-campo-texto${comTexto ? '' : ' hidden'}>
    <label for="texto">${esc(pers.rotulo)}${pers.obrigatoria || Array.isArray(pers.seOpcao) ? '' : ' <span class="opcional">(opcional)</span>'}</label>
    <input id="texto" name="texto" type="text" maxlength="${pers.max || 22}" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="${pers.data ? 'Por exemplo, Maria Leonor' : 'Por exemplo, Matilde'}"${pers.obrigatoria ? ' required' : ''}>
    ${!pers.incluida && pers.suplemento ? `<p class="escolha__ajuda">O nome bordado acresce ${euro(centimos(pers.suplemento))}.</p>` : ''}
    ${pers.data ? `<label for="data" class="rotulo-data">Data do batismo</label><input id="data" name="data" type="date" required>` : ''}
    <p class="escolha__erro" data-erro hidden></p>
  </div>` : '';
  const caminho = `/loja/${p.categoria}/${p.slug}/`;
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.nome, description: p.frase,
    image: p.fotos.map((f) => fotoJpg(f)), brand: { '@type': 'Brand', name: "mim'arte" },
    offers: { '@type': 'Offer', priceCurrency: 'EUR', price: (b.base / 100).toFixed(2), availability: `https://schema.org/${esgotado(p) ? 'OutOfStock' : 'MadeToOrder'}`, url: absoluto(caminho) },
  };
  // o caminho que a ficha mostra é o mesmo que vai para o Google (o layout.mjs junta-lhe o «Início»)
  const trilho = [['Loja', '/loja/'], [cat.nome, `/loja/${cat.id}/`], [p.nome, caminho]];
  return {
    caminho, id: 'produto', titulo: p.nome, classe: 'pg-produto', imagem: p.fotos[0],
    // o chat: o WhatsApp abre já com a peça e o endereço dela (a Diana vê logo de que peça se fala)
    conversa: `Olá! Tenho uma dúvida sobre a peça «${p.nome}»: ${absoluto(caminho)}`,
    descricao: `${p.nome}, ${precoTexto(p)}. ${p.frase}`.slice(0, 300), ld: [ld], migalhas: trilho,
    // a peça, as fotografias, as amostras das escolhas que tem, as máscaras do folho e os cartões das outras peças
    fontes: [FICHEIROS.catalogo, FICHEIROS.fotos, fonteDaPeca(p), ...fontesDasFotos(p.fotos), ...relacionados.flatMap(fontesDoCartao),
      ...(esc_.some((e) => e === 'tecido' || e === 'detalhes') ? [`${PASTAS.tecidos}/`] : []),
      ...(esc_.some((e) => e === 'laco' || e === 'renda') ? [`${PASTAS.batismo}/`] : []),
      ...(doFolho ? ['media/folhos/'] : [])],
    corpo: `
<section class="ficha" data-produto="${esc(p.slug)}">
  <div class="contentor">
    ${migalhas(trilho)}
    <div class="ficha__grelha">
      <div class="galeria" data-galeria>
        <div class="galeria__fotos" data-galeria-fotos tabindex="0" aria-label="Fotografias de ${esc(p.nome)}">
          ${p.fotos.map((f, i) => `<div class="galeria__foto" id="foto-${i + 1}"${muda(f)}>${foto(f, { sizes: '(max-width: 860px) 100vw, 560px', prioridade: i === 0 })}${muda(f) ? selo : ''}</div>`).join('')}
        </div>
        ${p.fotos.length > 1 ? `<div class="galeria__miniaturas" role="list">${p.fotos.map((f, i) => `<a role="listitem" href="#foto-${i + 1}" data-miniatura="${i}"${muda(f)}${i === 0 ? ' aria-current="true"' : ''} aria-label="Fotografia ${i + 1}">${foto(f, { sizes: '72px', alt: '' })}</a>`).join('')}</div>` : ''}
      </div>
      <div class="ficha__info">
        <h1 class="ficha__nome">${esc(p.nome)}</h1>
        <p class="ficha__preco" data-preco>${precoTexto(p)}</p>
        ${esgotado(p) ? `<p class="ficha__stock">${SEM_STOCK}</p>` : ''}
        <p class="ficha__frase">${esc(p.frase)}</p>
        ${p.detalhes?.length ? `<ul class="ficha__detalhes" role="list">${p.detalhes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${esgotado(p) ? '' : `<form class="configurar" data-configurar novalidate>
          ${doFolho ? grupoDetalhes : ''}
          ${opcoes.map(grupoOpcoes).join('')}
          ${esc_.includes('tecido') ? grupoAmostras(d, 'tecido', { rotulo: 'Tecido', lista: d.catalogo.tecidos, obrigatoria: true, chave: 'tecido', grupos: d.catalogo.gruposTecidos, escondida: escondida('tecido') }) : ''}
          ${doFolho ? '' : grupoDetalhes}
          ${esc_.includes('laco') ? grupoAmostras(d, 'laco', { rotulo: 'Cor do laço', lista: d.catalogo.lacos, obrigatoria: true, chave: 'laco', escondida: escondida('laco') }) : ''}
          ${esc_.includes('renda') ? grupoAmostras(d, 'renda', { rotulo: 'Renda', lista: d.catalogo.rendas, obrigatoria: true, chave: 'renda', escondida: escondida('renda') }) : ''}
          ${textoCampo}
          ${previa(d, p, { folho: Boolean(doFolho), escondida: !comTexto })}
          ${esc_.includes('linha') ? `<div data-bloco-linha${escondida('linha') ? ' hidden' : ''}>${grupoAmostras(d, 'linha', { rotulo: 'Cor do bordado', lista: d.catalogo.linhas, combinar: true, chave: null, combinarCom: doFolho ? 'o folho' : 'o tecido' })}</div>` : ''}
          <details class="escolha escolha--notas">
            <summary>Acrescentar uma nota <span class="opcional">(opcional)</span></summary>
            <label class="sr" for="notas">Nota para a mim'arte</label>
            <textarea id="notas" name="notas" rows="3" maxlength="300" placeholder="Por exemplo: a data de nascimento, ou outra ideia que tenha."></textarea>
          </details>
          <div class="configurar__fim">
            <div class="quantidade" data-quantidade>
              <button type="button" class="botao-icone" data-menos aria-label="Menos uma">${icone('menos')}</button>
              <input name="qtd" type="number" inputmode="numeric" min="1" max="20" value="1" aria-label="Quantidade">
              <button type="button" class="botao-icone" data-mais aria-label="Mais uma">${icone('mais')}</button>
            </div>
            <button class="botao botao--acao botao--largo" type="submit" data-juntar><span>Adicionar<span class="botao__resto"> ao carrinho</span></span><span data-total-botao></span></button>
          </div>
          <p class="configurar__erro" data-erro-geral role="alert" hidden></p>
        </form>`}
        <ul class="ficha__garantias" role="list">
          ${esgotado(p) ? '' : `<li>${icone('agulha', 'icone icone--p')}<span>${quemFaz(p) === 'Feito por' ? 'Feito à mão, por encomenda.' : 'Preparado por encomenda.'} ${d.loja.prazo ? `Fica pronto em ${esc(d.loja.prazo)}.` : porConfirmar('prazo de confeção')} ${PRAZO_MAXIMO}</span></li>
          <li>${icone('camara', 'icone icone--p')}<span>Quando estiver pronto, ${ENVIAMOS_LHE} fotografias para aprovar.</span></li>
          <li>${icone('carrinha', 'icone icone--p')}<span>Envio pelos ${esc(d.loja.entrega.transportadora)}: ${p.volumoso ? portesPT(d.loja).grande : portesPT(d.loja).normal}&nbsp;€ em Portugal. <a href="${url('/envios-e-devolucoes/')}">Envios e devoluções</a></span></li>`}
          <li>${icone('coracao', 'icone icone--p')}<span>${esc(feitoPor(d.loja, p))}</span></li>
          ${aviso(p) ? `<li>${icone('olho', 'icone icone--p')}<span><strong>Atenção:</strong> ${esc(aviso(p))}</span></li>` : ''}
        </ul>
        ${p.nota ? `<p class="ficha__nota">${esc(p.nota)} <a href="${instagramDM(d.loja.instagram)}" ${FORA}>Enviar mensagem</a></p>` : ''}
      </div>
    </div>
  </div>
</section>
${relacionados.length ? `<section class="seccao" aria-labelledby="t-mais"><div class="contentor">
  <div class="seccao__cab"><h2 id="t-mais" class="seccao__titulo">Mais de ${esc(cat.nome.toLowerCase())}</h2><a class="ligacao-seta" href="${url(`/loja/${cat.id}/`)}">Ver tudo${icone('seta', 'icone icone--p')}</a>${ornato()}</div>
  <ul class="grelha grelha--4" role="list">${relacionados.map((x) => `<li>${cartaoProduto(x)}</li>`).join('')}</ul>
</div></section>` : ''}`,
  };
}

// ═════════════════════════════ BATISMO (o conjunto) ═════════════════════════════
/* As opções de cada peça escolhem-se no próprio conjunto, logo por baixo dela, quando a peça está escolhida (no painel podem mudar, ou
   ficar sem nenhuma). O nome do campo diz de quem são: «<slug>--<id>» (o site.js lê-as assim). */
function opcoesNoConjunto(p, escolhida) {
  const opcoes = opcoesDe(p);
  if (!opcoes.length) return '';
  const quanto = (s) => (s ? ` <small>${s > 0 ? '+' : '−'}${euro(Math.abs(s))}</small>` : '');
  return `<div class="peca__opcao" data-opcoes-de="${p.slug}"${escolhida ? '' : ' hidden'}>${opcoes.map((o) => `<div class="peca__grupo" role="group" aria-label="${esc(p.nome)}: ${esc(o.nome)}${o.varias ? ` ${VARIAS}` : ''}" data-opcao="${esc(o.id)}"><span class="peca__rotulo" aria-hidden="true">${esc(o.nome)}${o.varias ? ' <small>um ou mais</small>' : ''}</span><div>${pilulas(o, `${p.slug}--${o.id}`, quanto)}${erroDaOpcao(o)}</div></div>`).join('')}</div>`;
}
export function batismo(d) {
  const itens = ['vela-de-batismo', 'toalha-de-batismo', 'concha-de-batismo', 'caixa-de-batismo-em-madeira', 'caixa-de-batismo', 'babete-de-linho', 'prende-chupeta-de-linho']
    .map((s) => d.produtos[s]).filter((p) => p && !esgotado(p));
  const marcados = new Set(['vela-de-batismo', 'toalha-de-batismo', 'concha-de-batismo']);
  // os passos que as peças escolhidas ao abrir pedem; os outros vêm escondidos, e o site.js mostra-os quando fazem falta
  const pede = (id) => itens.some((p) => marcados.has(p.slug) && (id === 'texto' ? pedeTexto(p, opcoesIniciais(p)) : pedeEscolha(p, id, opcoesIniciais(p))));
  const passo = (id) => `<div class="passo" data-passo="${id}"${pede(id) ? '' : ' hidden'}>`;
  const comNumero = (grupo) => grupo.replace('<legend>', '<legend><span class="passo__n"></span>');
  return {
    caminho: '/batismo/', id: 'batismo', titulo: 'Conjunto de batismo', classe: 'pg-batismo', imagem: 'cat-batismo',
    conversa: 'Olá! Tenho uma dúvida sobre o batismo.',
    descricao: "Crie o conjunto de batismo da mim'arte: vela, toalha de linho e concha com o nome e a data, e o laço na cor que escolher.",
    fontes: [FICHEIROS.catalogo, FICHEIROS.fotos, `${PASTAS.batismo}/`, ...fontesDasFotos('cat-batismo'),
      ...itens.flatMap((p) => [fonteDaPeca(p), ...fontesDasFotos(p.fotos[0])])],
    corpo: `
<section class="capa capa--batismo">
  <div class="capa__texto">
    <h1>O conjunto de batismo</h1>
    ${ornato()}
    <p class="capa__frase">Escolha as peças, o nome, a data e a cor do laço. Tudo com o mesmo nome e a combinar.</p>
    <p class="nota-suave">${icone('relogio', 'icone icone--p')}Para batismos, encomende com ${esc(d.loja.batismoAntecedencia)} de antecedência.</p>
  </div>
  <figure class="capa__foto">${foto('cat-batismo', { sizes: '(max-width: 759px) 100vw, 58vw', prioridade: true })}</figure>
</section>
<section class="seccao seccao--primeira">
  <form class="contentor conjunto" data-conjunto novalidate>
    <div class="conjunto__passos">
      <fieldset class="passo">
        <legend><span class="passo__n"></span>As peças</legend>
        <ul class="pecas" role="list">
          ${itens.map((p) => `<li><label class="peca">
            <input type="checkbox" name="peca" value="${p.slug}"${marcados.has(p.slug) ? ' checked' : ''}>
            <span class="peca__foto">${foto(p.fotos[0], { sizes: '(max-width: 520px) 92px, 132px', alt: '' })}</span>
            <span class="peca__texto"><strong>${esc(p.nome)}</strong><small>${esc(p.frase.split('.')[0])}.</small><span class="peca__preco">${precoTexto(p)}</span></span>
          </label>
          ${opcoesNoConjunto(p, marcados.has(p.slug))}
          </li>`).join('')}
        </ul>
      </fieldset>
      <fieldset class="passo" data-passo="texto"${pede('texto') ? '' : ' hidden'}>
        <legend><span class="passo__n"></span>O nome e a data</legend>
        <div class="campos-2">
          <div class="campo"><label for="b-nome">Nome</label><input id="b-nome" name="texto" type="text" maxlength="22" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Por exemplo, Maria Leonor" required></div>
          <div class="campo"><label for="b-data">Data do batismo</label><input id="b-data" name="data" type="date" required></div>
        </div>
        ${previa(d, null, { batismo: true })}
      </fieldset>
      ${passo('laco')}
        ${comNumero(grupoAmostras(d, 'laco', { rotulo: 'A cor do laço', lista: d.catalogo.lacos, obrigatoria: true, chave: 'laco' }))}
      </div>
      ${passo('renda')}
        ${comNumero(grupoAmostras(d, 'renda', { rotulo: 'A renda', lista: d.catalogo.rendas, obrigatoria: true, chave: 'renda' }))}
      </div>
      ${passo('linha')}
        ${comNumero(grupoAmostras(d, 'linha', { rotulo: 'A cor do bordado', lista: d.catalogo.linhas, combinar: true, chave: null }))}
      </div>
    </div>
    <aside class="conjunto__resumo" aria-label="Resumo do conjunto">
      <div class="resumo-caixa">
        <h2>O seu conjunto</h2>
        <ul class="resumo-caixa__linhas" data-resumo role="list"></ul>
        <p class="resumo-caixa__total"><span>Total</span><strong data-total>—</strong></p>
        <button class="botao botao--acao botao--largo" type="submit">Adicionar ao carrinho</button>
        <p class="configurar__erro" data-erro-geral role="alert" hidden></p>
        ${itens.filter(aviso).map((p) => `<p class="resumo-caixa__nota"><strong>Atenção, ${esc(p.nome.toLowerCase())}:</strong> ${esc(aviso(p))}</p>`).join('')}
        <p class="resumo-caixa__nota">Também fazemos a faixa em linho para o vestido e lacinhos de cabelo a combinar: <a href="${instagramDM(d.loja.instagram)}" ${FORA}>peça-nos por mensagem</a>.</p>
      </div>
    </aside>
  </form>
</section>`,
  };
}

// ═════════════════════════════ TECIDOS ═════════════════════════════
export function tecidos(d) {
  // só os grupos que têm tecidos (a lista muda no painel), também na descrição para o Google
  const grupos = d.catalogo.gruposTecidos.map((g) => ({ ...g, itens: d.catalogo.tecidos.filter((t) => t.grupo === g.id) })).filter((g) => g.itens.length);
  const nomes = grupos.map((g) => g.nome.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' e $1');
  return {
    caminho: '/tecidos/', id: 'tecidos', titulo: 'Os tecidos', classe: 'pg-tecidos', fontes: [FICHEIROS.catalogo, `${PASTAS.tecidos}/`],
    descricao: `Os ${d.catalogo.tecidos.length} tecidos da mim'arte: ${nomes}, para escolher em cada peça.`,
    corpo: `${cabecaPagina('Os tecidos', `Algodão, musselina e linho. Escolhe-se o tecido na página de cada peça; aqui pode vê-los todos de perto.`)}
<section class="seccao seccao--primeira"><div class="contentor">
  ${grupos.map((g) => `<div class="tecidos-grupo">
    <h2 class="tecidos-grupo__titulo">${esc(g.nome)} <span>${g.itens.length}</span></h2>
    <ul class="tecidos-grelha" role="list">
      ${g.itens.map((t) => `<li class="tecido"><img src="${amostra('tecido:' + t.id, 320)}" width="320" height="320" alt="" loading="lazy" decoding="async"><span>${esc(t.nome)}</span></li>`).join('')}
    </ul>
  </div>`).join('')}
  <div class="tecidos-grupo">
    <h2 class="tecidos-grupo__titulo">As cores do bordado</h2>
    <ul class="linhas-grelha" role="list">${d.catalogo.linhas.filter((l) => l.cor).map((l) => `<li><span class="linha-cor" style="--cor:${l.cor}"></span>${esc(l.nome)}</li>`).join('')}</ul>
  </div>
  <p class="nota-suave">${icone('mensagem', 'icone icone--p')}<span>As cores podem variar um pouco de ecrã para ecrã. Se quiser ajuda a combinar, <a href="${instagramDM(d.loja.instagram)}" ${FORA}>fale connosco</a>.</span></p>
</div></section>`,
  };
}

// ═════════════════════════════ SOBRE NÓS ═════════════════════════════
// De content/paginas/sobre.json: o título, a frase, o texto, as duas (ou mais) pessoas, as fotografias e os valores
// (até três, com os ícones por esta ordem: coração, certo, agulha).
const ICONES_VALORES = ['coracao', 'certo', 'agulha'];
export function sobre(d) {
  const S = d.paginas.sobre;
  const M = marcadoresDe(d.loja);
  const fotos = (S.fotos || []).filter((f) => d.fotos[f]).slice(0, 2);
  return {
    caminho: '/sobre/', id: 'sobre', titulo: 'Sobre nós', classe: 'pg-sobre', imagem: fotos[0] || null,
    fontes: [FICHEIROS.sobre, FICHEIROS.fotos, ...fontesDasFotos(fotos)],
    descricao: S.descricao || S.frase || '',
    corpo: `
<section class="pagina-topo"><div class="contentor sobre">
  <div class="sobre__texto">
    <h1>${emLinha(S.titulo, M)}</h1>
    ${ornato()}
    ${S.frase ? `<p class="pagina-topo__frase">${emLinha(S.frase, M)}</p>` : ''}
    ${paragrafos(S.texto, M)}
    ${(S.pessoas || []).length ? `<ul class="sobre__nos" role="list">
      ${S.pessoas.map((x) => `<li><strong>${esc(x.nome)}</strong><span>${esc(x.frase || '')}</span></li>`).join('\n      ')}
    </ul>` : ''}
  </div>
  ${fotos.length ? `<div class="sobre__fotos">
    ${fotos.map((f, i) => `<div class="sobre__foto${i ? ' sobre__foto--2' : ''}">${foto(f, i ? { sizes: '(max-width: 900px) 40vw, 220px' } : { sizes: '(max-width: 900px) 60vw, 300px', prioridade: true })}</div>`).join('\n    ')}
  </div>` : ''}
</div></section>
${(S.valores || []).length ? `<section class="seccao"><div class="contentor">
  <ul class="valores" role="list">
    ${S.valores.slice(0, 3).map((v, i) => `<li>${icone(ICONES_VALORES[i])}<h2>${esc(v.titulo)}</h2><p>${emLinha(v.texto, M)}</p></li>`).join('\n    ')}
  </ul>
</div></section>` : ''}`,
  };
}

// ═════════════════════════════ COMO ENCOMENDAR ═════════════════════════════
// De content/paginas/como-encomendar.json: os passos e as perguntas. Os portes vêm da loja (content/loja.json).
export function comoEncomendar(d) {
  const C = d.paginas.como;
  const M = marcadoresDe(d.loja);
  const grandes = pecasGrandes(d.lista);
  return {
    caminho: '/como-encomendar/', id: 'como', titulo: C.titulo || 'Como encomendar', classe: 'pg-como', fontes: [FICHEIROS.como],
    descricao: C.descricao || C.frase || '',
    corpo: `${cabecaPagina(emLinha(C.titulo || 'Como encomendar', M), C.frase ? emLinha(C.frase, M) : '')}
<section class="seccao seccao--primeira"><div class="contentor texto-medio">
  ${(C.passos || []).length ? `<ol class="passos" role="list">${C.passos.map((x, i) => `<li class="passos__item"><span class="passos__n">${i + 1}</span><div><h2>${emLinha(x.titulo, M)}</h2><p>${emLinha(x.texto, M)}</p></div></li>`).join('')}</ol>` : ''}
  <div class="portes">
    <h2>Portes</h2>
    <ul role="list">
      <li><strong>Portugal</strong><span>${portesPT(d.loja).normal}&nbsp;€, ou ${portesPT(d.loja).grande}&nbsp;€ com peças grandes${grandes ? ` (${esc(grandes)})` : ''}</span></li>
      <li><strong>Restante Europa</strong><span>Sob consulta: fale connosco antes de encomendar</span></li>
    </ul>
    ${d.loja.entrega.porConfirmar ? `<p>${porConfirmar(`a divisão dos portes entre ${portesPT(d.loja).normal} € e ${portesPT(d.loja).grande} €`)}</p>` : ''}
  </div>
  ${(C.perguntas || []).length ? `<div class="perguntas">
    <h2>Perguntas frequentes</h2>
    ${C.perguntas.map((x) => `<details class="pergunta"><summary>${emLinha(x.pergunta, M)}</summary><p>${emLinha(x.resposta, M)}</p></details>`).join('')}
  </div>` : ''}
</div></section>`,
  };
}

// ═════════════════════════════ CARRINHO, FINALIZAR, OBRIGADO ═════════════════════════════
export function carrinho(d) {
  return {
    caminho: '/carrinho/', id: 'carrinho', titulo: 'Carrinho', classe: 'pg-carrinho', indexar: false,
    conversa: 'Olá! Tenho uma dúvida sobre a minha encomenda.',
    corpo: `${cabecaPagina('O seu carrinho', '')}
<section class="seccao seccao--primeira"><div class="contentor carrinho" data-carrinho-pagina>
  <div class="carrinho__linhas" data-linhas><p class="vazio">A carregar…</p></div>
  <aside class="carrinho__resumo" data-resumo-carrinho hidden>
    <div class="resumo-caixa">
      <p class="resumo-caixa__total"><span>Subtotal</span><strong data-subtotal></strong></p>
      <p class="resumo-caixa__nota">Os portes aparecem no passo seguinte: ${portesPT(d.loja).normal}&nbsp;€ ou ${portesPT(d.loja).grande}&nbsp;€ em Portugal.</p>
      <a class="botao botao--acao botao--largo" href="${url('/finalizar/')}">Finalizar a encomenda</a>
    </div>
  </aside>
</div></section>`,
  };
}

export function finalizar(d) {
  const zonas = d.loja.entrega.zonas;
  const meios = [['mbway', 'MB WAY', 'Recebe o pedido no telemóvel.'], ['multibanco', 'Multibanco', 'Recebe a entidade e a referência.'], ['cartao', 'Cartão', 'Visa, Mastercard, Apple Pay ou Google Pay.']];
  return {
    caminho: '/finalizar/', id: 'finalizar', titulo: 'Finalizar a encomenda', classe: 'pg-finalizar', indexar: false,
    conversa: 'Olá! Tenho uma dúvida sobre a minha encomenda.',
    corpo: `${cabecaPagina('Finalizar a encomenda', '')}
<section class="seccao seccao--primeira">${API ? '<div class="contentor"><p class="aviso-pagamento" data-aviso-pagamento role="status" hidden></p></div>' : ''}<div class="contentor finalizar" data-finalizar>
  <form class="finalizar__form" data-form-finalizar novalidate>
    <fieldset class="bloco">
      <legend>Os seus dados</legend>
      <div class="campo"><label for="f-nome">Nome</label><input id="f-nome" name="nome" autocomplete="name" required></div>
      <div class="campos-2">
        <div class="campo"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required></div>
        <div class="campo"><label for="f-tel">Telemóvel</label><input id="f-tel" name="telemovel" type="tel" autocomplete="tel" inputmode="tel" required></div>
      </div>
    </fieldset>
    <fieldset class="bloco">
      <legend>Entrega</legend>
      <div class="campo"><label for="f-zona">País</label><select id="f-zona" name="zona" data-zona>${zonas.map((z) => `<option value="${z.id}">${esc(z.nome)}</option>`).join('')}</select></div>
      <div data-morada>
        <div class="campo"><label for="f-morada">Morada</label><input id="f-morada" name="morada" autocomplete="street-address" required></div>
        <div class="campos-2">
          <div class="campo"><label for="f-cp">Código postal</label><input id="f-cp" name="cp" autocomplete="postal-code" inputmode="numeric" placeholder="0000-000" pattern="[0-9]{4}-[0-9]{3}" maxlength="8" required></div>
          <div class="campo"><label for="f-local">Localidade</label><input id="f-local" name="localidade" autocomplete="address-level2" required></div>
        </div>
      </div>
      <p class="aviso-europa" data-aviso-europa hidden>${icone('mensagem', 'icone icone--p')}<span>Para outros países da Europa os portes são sob consulta. <a href="${instagramDM(d.loja.instagram)}" ${FORA}>Envie-nos uma mensagem</a> com o país e as peças, e dizemos-lhe o valor antes de pagar.</span></p>
    </fieldset>
    <fieldset class="bloco">
      <legend>Fatura <span class="opcional">(opcional)</span></legend>
      <div class="campo"><label for="f-nif">NIF</label><input id="f-nif" name="nif" inputmode="numeric" autocomplete="off" maxlength="9" pattern="[0-9]{9}"></div>
    </fieldset>
    <fieldset class="bloco">
      <legend>Pagamento</legend>
      <div class="meios">${meios.map(([v, t, x], i) => `<label class="meio"><input type="radio" name="pagamento" value="${v}"${i === 0 ? ' checked' : ''}><span><strong>${t}</strong><small>${x}</small></span></label>`).join('')}</div>
    </fieldset>
  </form>
  <aside class="finalizar__resumo">
    <div class="resumo-caixa">
      <h2>A sua encomenda</h2>
      <ul class="resumo-caixa__linhas" data-resumo-finalizar role="list"></ul>
      <p class="resumo-caixa__linha"><span>Subtotal</span><span data-f-subtotal></span></p>
      <p class="resumo-caixa__linha"><span>Portes (${esc(d.loja.entrega.transportadora)})</span><span data-f-portes></span></p>
      <p class="resumo-caixa__total"><span>Total</span><strong data-f-total></strong></p>
      <p class="resumo-caixa__nota">Peças feitas por encomenda. ${d.loja.prazo ? `Ficam prontas em ${esc(d.loja.prazo)}.` : porConfirmar('prazo de confeção')} ${PRAZO_MAXIMO} Quando estiverem prontas, ${ENVIAMOS_LHE} fotografias para aprovar.</p>
      <p class="resumo-caixa__nota resumo-caixa__nota--legal">As peças com o nome ou outro texto são personalizadas e não têm livre resolução. <a href="${url('/envios-e-devolucoes/')}">Saber mais</a></p>
      <button class="botao botao--acao botao--largo" type="button" data-pagar>${BOTAO_ENCOMENDA}<span data-f-total-botao></span></button>
      <p class="resumo-caixa__nota">Ao encomendar aceita os <a href="${url('/termos/')}">termos e condições</a>.</p>
      <p class="configurar__erro" data-erro-geral role="alert" hidden></p>
    </div>
  </aside>
</div></section>
${API ? '' : `<dialog class="janela" data-janela-previa aria-labelledby="previa-titulo">
  <h2 id="previa-titulo">Esta é uma pré-visualização</h2>
  <p>Na loja a sério, aqui abria o pagamento por <strong data-previa-meio>MB WAY</strong> e a encomenda ficava feita. Por agora nada é pago nem enviado.</p>
  <div class="janela__botoes">
    <a class="botao botao--acao" href="${url('/obrigado/')}" data-previa-obrigado>Ver a página de encomenda feita</a>
    <button class="botao botao--linha" type="button" data-fechar-janela>Voltar</button>
  </div>
</dialog>`}`,
  };
}

export function obrigado(d) {
  const passos = `<ol class="passos passos--curtos" role="list"${API ? ' data-obrigado-passos hidden' : ''}>
    <li class="passos__item"><span class="passos__n">1</span><div><h2>Confeção</h2><p>Começamos a sua peça pela ordem de chegada.</p></div></li>
    <li class="passos__item"><span class="passos__n">2</span><div><h2>Fotografias</h2><p>Quando estiver pronta, ${ENVIAMOS_LHE} fotografias para aprovar.</p></div></li>
    <li class="passos__item"><span class="passos__n">3</span><div><h2>Envio</h2><p>Depois da sua aprovação, segue pelos ${esc(d.loja.entrega.transportadora)}.</p></div></li>
  </ol>`;
  // Com o Worker (--api), o site.js pergunta como está a encomenda (?e=&c=&s=) e escreve aqui o resumo, a referência
  // Multibanco que falta pagar, ou que o pagamento não se concluiu. Sem ele, é a pré-visualização de sempre.
  const corpo = API
    ? `<section class="pagina-topo pagina-topo--centro"><div class="contentor texto-medio" data-obrigado>
  <span class="obrigado__icone">${icone('coracao')}</span>
  <h1 tabindex="-1" data-obrigado-titulo>Obrigada pela sua encomenda!</h1>
  <div class="obrigado__corpo" data-obrigado-corpo aria-live="polite"><p class="pagina-topo__frase">Um momento: estamos a ver a sua encomenda…</p></div>
  ${passos}
  <noscript><p>A confirmação da encomenda chega-lhe por email.</p></noscript>
  <a class="botao botao--linha" href="${url('/loja/')}">Voltar à loja</a>
</div></section>`
    : `<section class="pagina-topo pagina-topo--centro"><div class="contentor texto-medio">
  <span class="obrigado__icone">${icone('coracao')}</span>
  <h1>Obrigada pela sua encomenda!</h1>
  <p class="pagina-topo__frase">Enviámos a confirmação para o seu email. A partir daqui, é connosco:</p>
  ${passos}
  <p class="nota-previa">Pré-visualização: esta é a página que aparece depois de pagar.</p>
  <a class="botao botao--linha" href="${url('/loja/')}">Voltar à loja</a>
</div></section>`;
  return { caminho: '/obrigado/', id: 'obrigado', titulo: 'Obrigada pela encomenda', classe: 'pg-obrigado', indexar: false, corpo };
}

export function naoEncontrada(d) {
  return {
    caminho: '/404.html', id: '404', titulo: 'Página não encontrada', indexar: false, classe: 'pg-404',
    corpo: `<section class="pagina-topo pagina-topo--centro"><div class="contentor texto-medio">
  <h1>Esta página não existe</h1>${ornato()}
  <p class="pagina-topo__frase">Talvez a peça tenha mudado de sítio. Veja a loja ou volte ao início.</p>
  <div class="botoes"><a class="botao botao--acao" href="${url('/loja/')}">Ver a loja</a><a class="botao botao--linha" href="${url('/')}">Início</a></div>
</div></section>`,
  };
}
