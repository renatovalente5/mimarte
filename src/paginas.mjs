// As páginas da loja: início, loja (e as categorias), ficha de cada peça, batismo, tecidos, sobre nós,
// como encomendar, carrinho, finalizar, obrigado e a página que não existe.
import { url, esc, euro, foto, amostra, icone, logoCompleto, porConfirmar, instagramDM, absoluto, fotoJpg, VARIANTE } from './util.mjs';
import { precoBase, opcoesDe, ESCOLHAS, centimos } from './lib/regras.mjs';
import { SEM_LIVRE_RESOLUCAO_PERSONALIZADO, BOTAO_ENCOMENDA } from '../legal-comum/index.mjs';

const precoTexto = (p) => { const b = precoBase(p); return b ? `${b.desde ? 'desde ' : ''}${euro(b.base)}` : ''; };
const categoriaDe = (d, id) => d.catalogo.categorias.find((c) => c.id === id);
const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

// ── Peças comuns ──
export function cartaoProduto(p, { sizes = '(max-width: 640px) 46vw, (max-width: 1100px) 30vw, 300px', prioridade = false } = {}) {
  return `<a class="cartao" href="${url(`/loja/${p.categoria}/${p.slug}/`)}">
  <span class="cartao__foto">${foto(p.fotos[0], { sizes, prioridade })}${p.fotos[1] ? foto(p.fotos[1], { sizes, classe: 'cartao__foto2', alt: '' }) : ''}</span>
  <span class="cartao__nome">${esc(p.nome)}</span>
  <span class="cartao__preco">${precoTexto(p)}</span>
</a>`;
}

function cabecaPagina(titulo, frase, { centro = false } = {}) {
  return `<section class="pagina-topo${centro ? ' pagina-topo--centro' : ''}"><div class="contentor">
  <h1>${titulo}</h1>${frase ? `<p class="pagina-topo__frase">${frase}</p>` : ''}
</div></section>`;
}

const migalhas = (itens) => `<nav class="migalhas" aria-label="Está aqui"><ol>${itens.map(([t, h], i) => i === itens.length - 1
  ? `<li aria-current="page">${esc(t)}</li>` : `<li><a href="${url(h)}">${esc(t)}</a></li>`).join('')}</ol></nav>`;

// ═════════════════════════════ INÍCIO ═════════════════════════════
const OPINIOES = [
  { texto: 'A mantinha é tão bonita, está uma perfeição.', quem: 'Mãe da Constança' },
  { texto: 'As coisinhas chegaram e, mais uma vez, tudo perfeito, super cheiroso e bem embalado.', quem: 'Mãe do Vicente' },
  { texto: 'A sua dedicação, entrega e amor são visíveis nos trabalhos que faz!', quem: 'Uma cliente fora de Portugal' },
];

function inicioA(d) {
  const destaques = d.lista.filter((p) => p.destaque).slice(0, 10);
  const amostrasTira = ['vichy-rosa', 'musselina-salva', 'florinhas-mostarda', 'plumetis-cru', 'musselina-rosa-velho', 'riscas-verdes',
    'estrelas', 'musselina-caramelo', 'floral-azul-e-rosa', 'musselina-azul', 'leoes', 'vichy-bege', 'musselina-terracota', 'ursinhos'];
  return {
    caminho: '/', id: 'inicio', titulo: "mim'arte", classe: 'pg-inicio', imagem: 'capa-caminha',
    descricao: "Enxoval de bebé e batismos feitos à mão: fraldas, mantas, tapa ovo, caminha e o conjunto de batismo, com o tecido, as cores e o nome à sua escolha.",
    ld: [{ '@context': 'https://schema.org', '@type': 'Store', name: "mim'arte", url: absoluto('/'), image: absoluto('/assets/marca/partilha.jpg'),
      description: d.loja.frase, sameAs: [`https://www.instagram.com/${d.loja.instagram}/`] }],
    corpo: `
<section class="capa">
  <div class="contentor capa__grelha">
    <div class="capa__texto">
      <p class="sobretitulo">Feito à mão, com o nome bordado</p>
      <h1>O enxoval do seu bebé, feito à mão</h1>
      <p class="capa__frase">Fraldas, mantas, a caminha e o batismo. Escolha o tecido, as cores e o nome: nós fazemos a peça para si.</p>
      <div class="capa__botoes">
        <a class="botao botao--acao" href="${url('/loja/')}">Ver a loja</a>
        <a class="botao botao--linha" href="${url('/batismo/')}">Criar o batismo</a>
      </div>
      <ul class="capa__confianca">
        <li>${icone('agulha')}Feito à mão, peça a peça</li>
        <li>${icone('camara')}Fotografias para aprovar antes do envio</li>
        <li>${icone('carrinha')}Envios para Portugal e Europa</li>
      </ul>
    </div>
    <div class="capa__fotos">
      <div class="capa__foto capa__foto--1">${foto('capa-caminha', { sizes: '(max-width: 900px) 92vw, 560px', prioridade: true })}</div>
      <div class="capa__foto capa__foto--2">${foto('capa-fralda', { sizes: '(max-width: 900px) 44vw, 260px' })}</div>
      <div class="capa__foto capa__foto--3">${foto('capa-tapa-ovo', { sizes: '(max-width: 900px) 44vw, 260px' })}</div>
    </div>
  </div>
</section>

<section class="seccao" aria-labelledby="t-categorias">
  <div class="contentor">
    <div class="seccao__cab"><h2 id="t-categorias" class="seccao__titulo">O que fazemos</h2><a class="ligacao-seta" href="${url('/loja/')}">Ver tudo${icone('seta', 'icone icone--p')}</a></div>
    <ul class="categorias" role="list">
      ${d.catalogo.categorias.map((c) => `<li><a class="categoria" href="${url(`/loja/${c.id}/`)}">
        <span class="categoria__foto">${foto(c.foto, { sizes: '(max-width: 640px) 30vw, 180px' })}</span>
        <span class="categoria__nome">${esc(c.nome)}</span></a></li>`).join('')}
    </ul>
  </div>
</section>

<section class="seccao" aria-labelledby="t-pedidos">
  <div class="contentor">
    <div class="seccao__cab"><h2 id="t-pedidos" class="seccao__titulo">Os mais pedidos</h2>
      <div class="fila-setas" data-fila-setas><button class="botao-icone" type="button" data-fila-ant aria-label="Anteriores">${icone('voltar')}</button><button class="botao-icone" type="button" data-fila-seg aria-label="Seguintes">${icone('seta')}</button></div>
    </div>
  </div>
  <div class="fila" data-fila tabindex="0" aria-label="Os mais pedidos">
    <ul class="fila__lista" role="list">${destaques.map((p) => `<li>${cartaoProduto(p, { sizes: '(max-width: 640px) 62vw, 280px' })}</li>`).join('')}</ul>
  </div>
</section>

<section class="seccao" aria-labelledby="t-batismo">
  <div class="contentor">
    <div class="painel-batismo">
      <div class="painel-batismo__foto">${foto('batismo-capa', { sizes: '(max-width: 900px) 92vw, 520px' })}</div>
      <div class="painel-batismo__texto">
        <p class="sobretitulo">Batismo</p>
        <h2 id="t-batismo" class="seccao__titulo">O batismo, com o nome e a data</h2>
        <p>A vela, a toalha de linho e a concha, com o laço na cor que escolher. Pode ver o conjunto a ganhar forma antes de encomendar.</p>
        <p class="nota-suave">${icone('relogio', 'icone icone--p')}Encomende com ${esc(d.loja.batismoAntecedencia)} de antecedência.</p>
        <a class="botao botao--acao" href="${url('/batismo/')}">Criar o conjunto</a>
      </div>
    </div>
  </div>
</section>

<section class="seccao" aria-labelledby="t-tecidos">
  <div class="contentor tecidos-tira">
    <div class="tecidos-tira__texto">
      <h2 id="t-tecidos" class="seccao__titulo">${d.catalogo.tecidos.length} tecidos à escolha</h2>
      <p>Musselinas lisas, vichy, riscas e estampados, em algodão. Escolhe-se o tecido na página de cada peça.</p>
      <a class="ligacao-seta" href="${url('/tecidos/')}">Ver os tecidos${icone('seta', 'icone icone--p')}</a>
    </div>
    <ul class="tecidos-tira__amostras" role="list" aria-hidden="true">
      ${amostrasTira.map((id) => `<li><img src="${amostra('tecido:' + id)}" width="160" height="160" alt="" loading="lazy" decoding="async"></li>`).join('')}
    </ul>
  </div>
</section>

<section class="seccao" aria-labelledby="t-nos">
  <div class="contentor quem">
    <div class="quem__texto">
      <h2 id="t-nos" class="seccao__titulo">Somos a Tânia e a Diana</h2>
      <p>Duas mães e amigas. Começámos esta página antes de sermos mães e, com a maternidade, fomos ajustando cada peça ao que faz mesmo falta.</p>
      <a class="ligacao-seta" href="${url('/sobre/')}">Sobre nós${icone('seta', 'icone icone--p')}</a>
    </div>
    <ul class="opinioes" role="list">
      ${OPINIOES.map((o) => `<li class="opiniao"><blockquote><p>«${esc(o.texto)}»</p></blockquote><p class="opiniao__quem">${esc(o.quem)}</p></li>`).join('')}
    </ul>
  </div>
</section>`,
  };
}

// ═════════════════════════════ LOJA ═════════════════════════════
function lojaA(d, catId = null) {
  const cat = catId ? categoriaDe(d, catId) : null;
  const lista = cat ? d.lista.filter((p) => p.categoria === cat.id) : d.lista;
  const caminho = cat ? `/loja/${cat.id}/` : '/loja/';
  const pills = [['Tudo', '/loja/', null], ...d.catalogo.categorias.map((c) => [c.nome, `/loja/${c.id}/`, c.id])];
  return {
    caminho, id: 'loja', titulo: cat ? cat.nome : 'Loja', classe: 'pg-loja',
    descricao: cat ? `${cat.nome}: ${cat.frase} Feito à mão pela mim'arte, com o nome bordado.` : "Todas as peças da mim'arte: caminha, passeio, mantas, muda e banho, miminhos e batismo, feitas por encomenda.",
    imagem: cat ? cat.foto : null,
    corpo: `
<section class="pagina-topo"><div class="contentor">
  <h1>Loja</h1>
  <p class="pagina-topo__frase">Cada peça é feita por encomenda, com o tecido, as cores e o nome que escolher.</p>
</div></section>
<section class="seccao seccao--primeira" data-loja>
  <div class="contentor">
    <nav class="pastilhas" aria-label="Categorias" data-pastilhas>
      ${pills.map(([t, h, id]) => `<a class="pastilha" href="${url(h)}"${(id || null) === (cat?.id || null) ? ' aria-current="page"' : ''} data-separador>${esc(t)}</a>`).join('')}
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
function grupoOpcoes(o) {
  return `<fieldset class="escolha" data-opcao="${esc(o.id)}">
  <legend>${esc(o.nome)}</legend>
  <div class="pilulas">${o.valores.map((v, i) => `<label class="pilula"><input type="radio" name="op-${esc(o.id)}" value="${i}"${i === 0 ? ' checked' : ''}><span>${esc(v.nome)}${v.suplemento > 0 ? ` <small>+${euro(v.suplemento)}</small>` : ''}</span></label>`).join('')}</div>
</fieldset>`;
}

function grupoAmostras(d, id, { rotulo, lista, obrigatoria, chave, grupos = null, combinar = false }) {
  const item = (x) => x.id === 'combinar'
    ? `<label class="amostra amostra--combinar" title="${esc(x.nome)}"><input type="radio" name="${id}" value="combinar" checked aria-label="${esc(x.nome)}"><span class="amostra__bola">${icone('coracao', 'icone icone--p')}</span></label>`
    : `<label class="amostra${chave === 'renda' ? ' amostra--renda' : ''}" title="${esc(x.nome)}"><input type="radio" name="${id}" value="${esc(x.id)}" aria-label="${esc(x.nome)}"${obrigatoria ? ' required' : ''}>`
      + (chave ? `<span class="amostra__bola"><img src="${amostra(`${chave}:${x.id}`)}" alt="" loading="lazy" decoding="async"></span>`
        : `<span class="amostra__bola" style="--cor:${x.cor}"></span>`) + `</label>`;
  const corpo = grupos
    ? grupos.map((g) => { const xs = lista.filter((x) => x.grupo === g.id); return xs.length ? `<p class="amostras__grupo">${esc(g.nome)}</p><div class="amostras">${xs.map(item).join('')}</div>` : ''; }).join('')
    : `<div class="amostras">${lista.map(item).join('')}</div>`;
  return `<fieldset class="escolha escolha--amostras" data-escolha="${id}">
  <legend>${esc(rotulo)}: <span class="escolha__valor" data-valor>${combinar ? 'a combinar com o tecido' : obrigatoria ? 'escolha um' : ''}</span></legend>
  ${corpo}
  <p class="escolha__erro" data-erro hidden></p>
</fieldset>`;
}

function previa(p) {
  const pers = p.personalizacao;
  if (!pers) return '';
  const tipo = pers.tipo;
  const legenda = { bordado: 'Assim fica o nome bordado (a letra pode variar um pouco).', gravacao: 'Assim fica o nome gravado a laser na madeira.', estampagem: 'Assim fica o nome estampado.' }[tipo];
  const exemplo = pers.data ? 'Maria Leonor' : tipo === 'gravacao' ? 'Duarte' : 'Matilde';
  return `<figure class="previa previa--${tipo} previa--vazia" data-previa data-exemplo="${exemplo}" aria-hidden="true">
  <div class="previa__fundo">${pers.data ? '<span class="previa__titulo">O meu batismo</span>' : ''}<span class="previa__nome" data-previa-nome>${exemplo}</span>${pers.data ? '<span class="previa__data" data-previa-data>23.05.2026</span>' : ''}</div>
  <figcaption>${legenda}</figcaption>
</figure>`;
}

export function produto(d, p) {
  const cat = categoriaDe(d, p.categoria);
  const b = precoBase(p);
  const pers = p.personalizacao;
  const esc_ = p.escolhas || [];
  const opcoes = opcoesDe(p);
  const relacionados = d.lista.filter((x) => x.categoria === p.categoria && x.slug !== p.slug).slice(0, 4);
  const textoCampo = pers ? `<div class="escolha escolha--texto" data-campo-texto${Array.isArray(pers.seOpcao) ? ' hidden' : ''}>
    <label for="texto">${esc(pers.rotulo)}${pers.obrigatoria || Array.isArray(pers.seOpcao) ? '' : ' <span class="opcional">(opcional)</span>'}</label>
    <input id="texto" name="texto" type="text" maxlength="${pers.max || 22}" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="${pers.data ? 'Por exemplo, Maria Leonor' : 'Por exemplo, Matilde'}"${pers.obrigatoria ? ' required' : ''}>
    ${!pers.incluida && pers.suplemento ? `<p class="escolha__ajuda">O nome bordado acresce ${euro(centimos(pers.suplemento))}.</p>` : ''}
    ${pers.data ? `<label for="data" class="rotulo-data">Data do batismo</label><input id="data" name="data" type="date" required>` : ''}
    <p class="escolha__erro" data-erro hidden></p>
  </div>` : '';
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.nome, description: p.frase,
    image: p.fotos.map((f) => fotoJpg(f)), brand: { '@type': 'Brand', name: "mim'arte" },
    offers: { '@type': 'Offer', priceCurrency: 'EUR', price: (b.base / 100).toFixed(2), availability: 'https://schema.org/MadeToOrder', url: absoluto(`/loja/${p.categoria}/${p.slug}/`) },
  };
  return {
    caminho: `/loja/${p.categoria}/${p.slug}/`, id: 'produto', titulo: p.nome, classe: 'pg-produto', imagem: p.fotos[0],
    descricao: `${p.nome}, ${precoTexto(p)}. ${p.frase}`.slice(0, 300), ld: [ld],
    corpo: `
<section class="ficha" data-produto="${esc(p.slug)}">
  <div class="contentor">
    ${migalhas([['Loja', '/loja/'], [cat.nome, `/loja/${cat.id}/`], [p.nome, '']])}
    <div class="ficha__grelha">
      <div class="galeria" data-galeria>
        <div class="galeria__fotos" data-galeria-fotos tabindex="0" aria-label="Fotografias de ${esc(p.nome)}">
          ${p.fotos.map((f, i) => `<div class="galeria__foto" id="foto-${i + 1}">${foto(f, { sizes: '(max-width: 860px) 100vw, 560px', prioridade: i === 0 })}</div>`).join('')}
        </div>
        ${p.fotos.length > 1 ? `<div class="galeria__pontos" aria-hidden="true" data-pontos>${p.fotos.map((f, i) => `<span${i === 0 ? ' data-atual' : ''}></span>`).join('')}</div>` : ''}
        ${p.fotos.length > 1 ? `<div class="galeria__miniaturas" role="list">${p.fotos.map((f, i) => `<a role="listitem" href="#foto-${i + 1}" data-miniatura="${i}"${i === 0 ? ' aria-current="true"' : ''} aria-label="Fotografia ${i + 1}">${foto(f, { sizes: '72px', alt: '' })}</a>`).join('')}</div>` : ''}
      </div>
      <div class="ficha__info">
        <h1 class="ficha__nome">${esc(p.nome)}</h1>
        <p class="ficha__preco" data-preco>${precoTexto(p)}</p>
        <p class="ficha__frase">${esc(p.frase)}</p>
        ${p.detalhes?.length ? `<ul class="ficha__detalhes" role="list">${p.detalhes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <form class="configurar" data-configurar novalidate>
          ${opcoes.map(grupoOpcoes).join('')}
          ${esc_.includes('tecido') ? grupoAmostras(d, 'tecido', { rotulo: 'Tecido', lista: d.catalogo.tecidos, obrigatoria: true, chave: 'tecido', grupos: d.catalogo.gruposTecidos }) : ''}
          ${esc_.includes('detalhes') ? grupoAmostras(d, 'detalhes', { rotulo: 'Folho e laço', lista: d.catalogo.detalhes, combinar: true, chave: 'tecido' }) : ''}
          ${esc_.includes('laco') ? grupoAmostras(d, 'laco', { rotulo: 'Cor do laço', lista: d.catalogo.lacos, obrigatoria: true, chave: 'laco' }) : ''}
          ${esc_.includes('renda') ? grupoAmostras(d, 'renda', { rotulo: 'Renda', lista: d.catalogo.rendas, obrigatoria: true, chave: 'renda' }) : ''}
          ${textoCampo}
          ${previa(p)}
          ${esc_.includes('linha') ? `<div data-bloco-linha>${grupoAmostras(d, 'linha', { rotulo: 'Cor do bordado', lista: d.catalogo.linhas, combinar: true, chave: null })}</div>` : ''}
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
            <button class="botao botao--acao botao--largo" type="submit" data-juntar>Adicionar ao carrinho<span data-total-botao></span></button>
          </div>
          <p class="configurar__erro" data-erro-geral role="alert" hidden></p>
        </form>
        <ul class="ficha__garantias" role="list">
          <li>${icone('agulha', 'icone icone--p')}<span>Feito à mão, por encomenda. ${d.loja.prazo ? `Fica pronto em ${esc(d.loja.prazo)}.` : porConfirmar('prazo de confeção')}</span></li>
          <li>${icone('camara', 'icone icone--p')}<span>Antes de enviar, mandamos-lhe fotografias para aprovar.</span></li>
          <li>${icone('carrinha', 'icone icone--p')}<span>Envio pelos CTT: ${p.volumoso ? '8,50' : '6'}&nbsp;€ em Portugal. <a href="${url('/envios-e-devolucoes/')}">Envios e devoluções</a></span></li>
        </ul>
        ${p.nota ? `<p class="ficha__nota">${esc(p.nota)} <a href="${instagramDM(d.loja.instagram)}" rel="noopener">Enviar mensagem</a></p>` : ''}
      </div>
    </div>
  </div>
</section>
${relacionados.length ? `<section class="seccao" aria-labelledby="t-mais"><div class="contentor">
  <div class="seccao__cab"><h2 id="t-mais" class="seccao__titulo">Mais de ${esc(cat.nome.toLowerCase())}</h2><a class="ligacao-seta" href="${url(`/loja/${cat.id}/`)}">Ver tudo${icone('seta', 'icone icone--p')}</a></div>
  <ul class="grelha grelha--4" role="list">${relacionados.map((x) => `<li>${cartaoProduto(x)}</li>`).join('')}</ul>
</div></section>` : ''}`,
  };
}

// ═════════════════════════════ BATISMO (o conjunto) ═════════════════════════════
export function batismo(d) {
  const itens = ['vela-de-batismo', 'toalha-de-batismo', 'concha-de-batismo', 'caixa-de-batismo', 'babete-de-linho', 'prende-chupeta-de-linho']
    .map((s) => d.produtos[s]).filter(Boolean);
  const marcados = new Set(['vela-de-batismo', 'toalha-de-batismo', 'concha-de-batismo']);
  return {
    caminho: '/batismo/', id: 'batismo', titulo: 'Conjunto de batismo', classe: 'pg-batismo', imagem: 'batismo-conjunto',
    descricao: "Crie o conjunto de batismo da mim'arte: vela, toalha de linho e concha com o nome e a data, e o laço na cor que escolher.",
    corpo: `
<section class="pagina-topo pagina-topo--batismo"><div class="contentor batismo-topo">
  <div>
    <h1>O conjunto de batismo</h1>
    <p class="pagina-topo__frase">Escolha as peças, o nome, a data e a cor do laço. Tudo com o mesmo nome e a combinar.</p>
    <p class="nota-suave">${icone('relogio', 'icone icone--p')}Para batismos, encomende com ${esc(d.loja.batismoAntecedencia)} de antecedência.</p>
  </div>
  <div class="batismo-topo__foto">${foto('batismo-conjunto', { sizes: '(max-width: 900px) 92vw, 420px', prioridade: true })}</div>
</div></section>
<section class="seccao seccao--primeira">
  <form class="contentor conjunto" data-conjunto novalidate>
    <div class="conjunto__passos">
      <fieldset class="passo">
        <legend><span class="passo__n">1</span>As peças</legend>
        <ul class="pecas" role="list">
          ${itens.map((p) => `<li><label class="peca">
            <input type="checkbox" name="peca" value="${p.slug}"${marcados.has(p.slug) ? ' checked' : ''}>
            <span class="peca__foto">${foto(p.fotos[0], { sizes: '96px', alt: '' })}</span>
            <span class="peca__texto"><strong>${esc(p.nome)}</strong><small>${esc(p.frase.split('.')[0])}.</small></span>
            <span class="peca__preco">${precoTexto(p)}</span>
          </label>
          ${p.slug === 'caixa-de-batismo' ? `<div class="peca__opcao" data-opcao-caixa>${opcoesDe(p)[0].valores.map((v, i) => `<label class="pilula"><input type="radio" name="caixa" value="${i}"${i === 0 ? ' checked' : ''}><span>${esc(v.nome)}${v.suplemento ? ` <small>+${euro(v.suplemento)}</small>` : ''}</span></label>`).join('')}</div>` : ''}
          ${p.slug === 'concha-de-batismo' ? `<div class="peca__opcao" data-opcao-concha>${opcoesDe(p).map((o) => o.valores.map((v, i) => `<label class="pilula"><input type="radio" name="concha-${o.id}" value="${i}"${i === 0 ? ' checked' : ''}><span>${esc(v.nome)}</span></label>`).join('')).join('<span class="peca__sep" aria-hidden="true"></span>')}</div>` : ''}
          </li>`).join('')}
        </ul>
      </fieldset>
      <fieldset class="passo">
        <legend><span class="passo__n">2</span>O nome e a data</legend>
        <div class="campos-2">
          <div class="campo"><label for="b-nome">Nome</label><input id="b-nome" name="texto" type="text" maxlength="22" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Por exemplo, Maria Leonor" required></div>
          <div class="campo"><label for="b-data">Data do batismo</label><input id="b-data" name="data" type="date" required></div>
        </div>
        <figure class="previa previa--batismo previa--vazia" data-previa data-exemplo="Maria Leonor" aria-hidden="true">
          <div class="previa__fundo"><span class="previa__titulo">O meu batismo</span><span class="previa__nome" data-previa-nome>Maria Leonor</span><span class="previa__data" data-previa-data>23.05.2026</span></div>
          <figcaption>Assim fica a toalha bordada (a letra pode variar um pouco).</figcaption>
        </figure>
      </fieldset>
      <div class="passo">
        ${grupoAmostras(d, 'laco', { rotulo: 'A cor do laço', lista: d.catalogo.lacos, obrigatoria: true, chave: 'laco' }).replace('<legend>', '<legend><span class="passo__n">3</span>')}
      </div>
      <div class="passo" data-passo-renda>
        ${grupoAmostras(d, 'renda', { rotulo: 'A renda da toalha', lista: d.catalogo.rendas, obrigatoria: true, chave: 'renda' }).replace('<legend>', '<legend><span class="passo__n">4</span>')}
      </div>
      <div class="passo" data-passo-linha>
        ${grupoAmostras(d, 'linha', { rotulo: 'A cor do bordado', lista: d.catalogo.linhas, combinar: true, chave: null }).replace('<legend>', '<legend><span class="passo__n">5</span>')}
      </div>
    </div>
    <aside class="conjunto__resumo" aria-label="Resumo do conjunto">
      <div class="resumo-caixa">
        <h2>O seu conjunto</h2>
        <ul class="resumo-caixa__linhas" data-resumo role="list"></ul>
        <p class="resumo-caixa__total"><span>Total</span><strong data-total>—</strong></p>
        <button class="botao botao--acao botao--largo" type="submit">Adicionar ao carrinho</button>
        <p class="configurar__erro" data-erro-geral role="alert" hidden></p>
        <p class="resumo-caixa__nota">Também fazemos a faixa em linho para o vestido e lacinhos de cabelo a combinar: <a href="${instagramDM(d.loja.instagram)}" rel="noopener">peça-nos por mensagem</a>.</p>
      </div>
    </aside>
  </form>
</section>`,
  };
}

// ═════════════════════════════ TECIDOS ═════════════════════════════
export function tecidos(d) {
  const grupos = d.catalogo.gruposTecidos.map((g) => ({ ...g, itens: d.catalogo.tecidos.filter((t) => t.grupo === g.id) }));
  return {
    caminho: '/tecidos/', id: 'tecidos', titulo: 'Os tecidos', classe: 'pg-tecidos',
    descricao: `Os ${d.catalogo.tecidos.length} tecidos da mim'arte: musselinas lisas, vichy, riscas e estampados em algodão, para escolher em cada peça.`,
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
  <p class="nota-suave">${icone('mensagem', 'icone icone--p')}As cores podem variar um pouco de ecrã para ecrã. Se quiser ajuda a combinar, <a href="${instagramDM(d.loja.instagram)}" rel="noopener">fale connosco</a>.</p>
</div></section>`,
  };
}

// ═════════════════════════════ SOBRE NÓS ═════════════════════════════
export function sobre(d) {
  return {
    caminho: '/sobre/', id: 'sobre', titulo: 'Sobre nós', classe: 'pg-sobre', imagem: 'sobre-bordado',
    descricao: "A mim'arte é a Tânia e a Diana, duas mães e amigas que fazem à mão o enxoval do bebé e os acessórios de batismo.",
    corpo: `
<section class="pagina-topo"><div class="contentor sobre">
  <div class="sobre__texto">
    <h1>Somos a Tânia e a Diana</h1>
    <p class="pagina-topo__frase">Duas mães e amigas, unidas pelo amor à maternidade e à criação de peças especiais para bebés e famílias.</p>
    <p>Começámos esta página antes de sermos mães, movidas pela paixão pelo universo do bebé. Com a maternidade, conseguimos melhorar e ajustar os nossos produtos às necessidades reais e às falhas que encontrámos em alguns produtos.</p>
    <ul class="sobre__nos" role="list">
      <li><strong>Tânia</strong><span>Mãe da Camila e do Pedro</span></li>
      <li><strong>Diana</strong><span>Mãe da Caetana e do Bento</span></li>
    </ul>
  </div>
  <div class="sobre__fotos">
    <div class="sobre__foto">${foto('sobre-bordado', { sizes: '(max-width: 900px) 60vw, 300px', prioridade: true })}</div>
    <div class="sobre__foto sobre__foto--2">${foto('sobre-mesa', { sizes: '(max-width: 900px) 40vw, 220px' })}</div>
  </div>
</div></section>
<section class="seccao"><div class="contentor">
  <ul class="valores" role="list">
    <li>${icone('coracao')}<h2>Conforto</h2><p>Algodão, musselina e enchimento antialérgico, macios para a pele do bebé.</p></li>
    <li>${icone('certo')}<h2>Qualidade</h2><p>Cada peça é revista e fotografada antes de sair, e só a enviamos depois de a aprovar.</p></li>
    <li>${icone('agulha')}<h2>Produção artesanal</h2><p>Cortamos, cosemos e bordamos tudo à mão, por ordem de chegada das encomendas.</p></li>
  </ul>
</div></section>`,
  };
}

// ═════════════════════════════ COMO ENCOMENDAR ═════════════════════════════
export function comoEncomendar(d) {
  const passos = [
    ['Escolha e personalize', 'Na página de cada peça escolhe o tecido, as cores e o nome, e vê logo o preço.'],
    ['Pague no site', `Com ${d.loja.pagamentos.meios.slice(0, -1).join(', ')} ou ${d.loja.pagamentos.meios.at(-1)}. Recebe logo a confirmação por email.`],
    ['Confeção', 'Todas as peças são feitas com carinho e dedicação, respeitando a ordem de entrada das encomendas.'],
    ['Fotografias e aprovação', 'Quando a encomenda estiver pronta, enviamos-lhe fotografias. O envio só é feito depois da sua aprovação.'],
    ['Envio', `Enviamos pelos ${esc(d.loja.entrega.transportadora)}.`],
  ];
  const perguntas = [
    ['Posso pedir uma peça diferente das da loja?', `Sim. Envie-nos uma <a href="${instagramDM(d.loja.instagram)}" rel="noopener">mensagem no Instagram</a> com a ideia e dizemos-lhe o preço.`],
    ['Enviam para fora de Portugal?', 'Sim, para toda a Europa. Os portes dependem do país: fale connosco antes de encomendar e dizemos-lhe o valor.'],
    ['E se não souber que tecido escolher?', 'Deixe o folho e o laço «a combinar com o tecido», ou escreva-nos uma nota: combinamos as cores por si.'],
    ['Com quanto tempo devo encomendar para um batismo?', `Com ${esc(d.loja.batismoAntecedencia)} de antecedência, sobretudo na primavera e no verão.`],
  ];
  return {
    caminho: '/como-encomendar/', id: 'como', titulo: 'Como encomendar', classe: 'pg-como',
    descricao: "Como encomendar na mim'arte: escolhe a peça, o tecido e o nome, paga no site, e recebe fotografias para aprovar antes do envio.",
    corpo: `${cabecaPagina('Como encomendar', 'Do tecido ao envio, em cinco passos.')}
<section class="seccao seccao--primeira"><div class="contentor texto-medio">
  <ol class="passos" role="list">${passos.map(([t, x], i) => `<li class="passos__item"><span class="passos__n">${i + 1}</span><div><h2>${t}</h2><p>${x}</p></div></li>`).join('')}</ol>
  <div class="portes">
    <h2>Portes</h2>
    <ul role="list">
      <li><strong>Portugal</strong><span>6&nbsp;€, ou 8,50&nbsp;€ com peças grandes (colchas, ninho, almofada de amamentação)</span></li>
      <li><strong>Restante Europa</strong><span>Sob consulta: fale connosco antes de encomendar</span></li>
    </ul>
    ${d.loja.entrega.porConfirmar ? `<p>${porConfirmar('a divisão dos portes entre 6 € e 8,50 €')}</p>` : ''}
  </div>
  <div class="perguntas">
    <h2>Perguntas frequentes</h2>
    ${perguntas.map(([q, r]) => `<details class="pergunta"><summary>${q}</summary><p>${r}</p></details>`).join('')}
  </div>
</div></section>`,
  };
}

// ═════════════════════════════ CARRINHO, FINALIZAR, OBRIGADO ═════════════════════════════
export function carrinho(d) {
  return {
    caminho: '/carrinho/', id: 'carrinho', titulo: 'Carrinho', classe: 'pg-carrinho', indexar: false,
    corpo: `${cabecaPagina('O seu carrinho', '')}
<section class="seccao seccao--primeira"><div class="contentor carrinho" data-carrinho-pagina>
  <div class="carrinho__linhas" data-linhas><p class="vazio">A carregar…</p></div>
  <aside class="carrinho__resumo" data-resumo-carrinho hidden>
    <div class="resumo-caixa">
      <p class="resumo-caixa__total"><span>Subtotal</span><strong data-subtotal></strong></p>
      <p class="resumo-caixa__nota">Os portes aparecem no passo seguinte: ${'6'}&nbsp;€ ou 8,50&nbsp;€ em Portugal.</p>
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
    corpo: `${cabecaPagina('Finalizar a encomenda', '')}
<section class="seccao seccao--primeira"><div class="contentor finalizar" data-finalizar>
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
      <p class="aviso-europa" data-aviso-europa hidden>${icone('mensagem', 'icone icone--p')}<span>Para outros países da Europa os portes são sob consulta. <a href="${instagramDM(d.loja.instagram)}" rel="noopener">Envie-nos uma mensagem</a> com o país e as peças, e dizemos-lhe o valor antes de pagar.</span></p>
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
      <p class="resumo-caixa__nota">Peças feitas por encomenda. ${d.loja.prazo ? `Ficam prontas em ${esc(d.loja.prazo)}.` : porConfirmar('prazo de confeção')} Antes de enviar, mandamos-lhe fotografias para aprovar.</p>
      <p class="resumo-caixa__nota resumo-caixa__nota--legal">As peças com o nome ou outro texto são personalizadas e não têm livre resolução. <a href="${url('/envios-e-devolucoes/')}">Saber mais</a></p>
      <button class="botao botao--acao botao--largo" type="button" data-pagar>${BOTAO_ENCOMENDA}<span data-f-total-botao></span></button>
      <p class="resumo-caixa__nota">Ao encomendar aceita os <a href="${url('/termos/')}">termos e condições</a>.</p>
      <p class="configurar__erro" data-erro-geral role="alert" hidden></p>
    </div>
  </aside>
</div></section>
<dialog class="janela" data-janela-previa aria-labelledby="previa-titulo">
  <h2 id="previa-titulo">Esta é uma pré-visualização</h2>
  <p>Na loja a sério, aqui abria o pagamento por <strong data-previa-meio>MB WAY</strong> e a encomenda ficava feita. Por agora nada é pago nem enviado.</p>
  <div class="janela__botoes">
    <a class="botao botao--acao" href="${url('/obrigado/')}" data-previa-obrigado>Ver a página de encomenda feita</a>
    <button class="botao botao--linha" type="button" data-fechar-janela>Voltar</button>
  </div>
</dialog>`,
  };
}

export function obrigado(d) {
  return {
    caminho: '/obrigado/', id: 'obrigado', titulo: 'Obrigada pela encomenda', classe: 'pg-obrigado', indexar: false,
    corpo: `<section class="pagina-topo pagina-topo--centro"><div class="contentor texto-medio">
  <span class="obrigado__icone">${icone('coracao')}</span>
  <h1>Obrigada pela sua encomenda!</h1>
  <p class="pagina-topo__frase">Enviámos a confirmação para o seu email. A partir daqui, é connosco:</p>
  <ol class="passos passos--curtos" role="list">
    <li class="passos__item"><span class="passos__n">1</span><div><h2>Confeção</h2><p>Começamos a sua peça pela ordem de chegada.</p></div></li>
    <li class="passos__item"><span class="passos__n">2</span><div><h2>Fotografias</h2><p>Quando estiver pronta, mandamos-lhe fotografias para aprovar.</p></div></li>
    <li class="passos__item"><span class="passos__n">3</span><div><h2>Envio</h2><p>Depois da sua aprovação, segue pelos CTT.</p></div></li>
  </ol>
  <p class="nota-previa">Pré-visualização: esta é a página que aparece depois de pagar.</p>
  <a class="botao botao--linha" href="${url('/loja/')}">Voltar à loja</a>
</div></section>`,
  };
}

export function naoEncontrada(d) {
  return {
    caminho: '/404.html', id: '404', titulo: 'Página não encontrada', indexar: false, classe: 'pg-404',
    corpo: `<section class="pagina-topo pagina-topo--centro"><div class="contentor texto-medio">
  <h1>Esta página não existe</h1>
  <p class="pagina-topo__frase">Talvez a peça tenha mudado de sítio. Veja a loja ou volte ao início.</p>
  <div class="capa__botoes capa__botoes--centro"><a class="botao botao--acao" href="${url('/loja/')}">Ver a loja</a><a class="botao botao--linha" href="${url('/')}">Início</a></div>
</div></section>`,
  };
}

// ═════════════════════════════ OS TRÊS SITES ═════════════════════════════
// O início e a loja mudam de arrumação de site para site (A «Rosa», B «Linho», C «Algodão»); as outras
// páginas são as mesmas, vestidas pelo CSS de cada um.
export function inicio(d) { return VARIANTE === 'b' ? inicioB(d) : VARIANTE === 'c' ? inicioC(d) : inicioA(d); }
export function loja(d, catId = null) { return VARIANTE === 'b' ? lojaB(d, catId) : VARIANTE === 'c' ? lojaC(d, catId) : lojaA(d, catId); }

const META_INICIO = (d) => ({
  caminho: '/', id: 'inicio', titulo: "mim'arte", classe: 'pg-inicio', imagem: 'capa-caminha',
  descricao: "Enxoval de bebé e batismos feitos à mão: fraldas, mantas, tapa ovo, caminha e o conjunto de batismo, com o tecido, as cores e o nome à sua escolha.",
  ld: [{ '@context': 'https://schema.org', '@type': 'Store', name: "mim'arte", url: absoluto('/'), image: absoluto('/assets/marca/partilha.jpg'),
    description: d.loja.frase, sameAs: [`https://www.instagram.com/${d.loja.instagram}/`] }],
});
const escolhidos = (d, slugs) => slugs.map((s) => d.produtos[s]).filter(Boolean);

// ── B «Linho»: editorial; fotografia alta encostada à direita, categorias em mosaico, uma citação grande ──
function inicioB(d) {
  const pedidos = escolhidos(d, ['fralda-dupla', 'tapa-ovo', 'manta-personalizada', 'porta-documentos']);
  const amostras = ['vichy-bege', 'musselina-rosa-velho', 'florinhas-mostarda', 'musselina-salva', 'plumetis-cru', 'riscas-rosa', 'musselina-caramelo', 'estrelas'];
  return {
    ...META_INICIO(d),
    corpo: `
<section class="capa-b">
  <div class="capa-b__texto">
    <p class="sobretitulo">Feito à mão, com o nome bordado</p>
    <h1>O enxoval do seu bebé, feito à mão</h1>
    <p class="capa__frase">Fraldas, mantas, a caminha e o batismo. Escolha o tecido, as cores e o nome: nós fazemos a peça para si.</p>
    <div class="capa__botoes">
      <a class="botao botao--acao" href="${url('/loja/')}">Ver a loja</a>
      <a class="botao botao--linha" href="${url('/batismo/')}">Criar o batismo</a>
    </div>
  </div>
  <figure class="capa-b__foto">${foto('capa-caminha', { sizes: '(max-width: 900px) 100vw, 50vw', prioridade: true })}<figcaption>A caminha da Olívia</figcaption></figure>
</section>
<div class="contentor"><p class="linha-b">Feito à mão <span aria-hidden="true">·</span> Bordado com o nome <span aria-hidden="true">·</span> Envios para Portugal e Europa</p></div>

<section class="seccao" aria-labelledby="t-categorias">
  <div class="contentor">
    <h2 id="t-categorias" class="seccao__titulo seccao__titulo--centro">O que fazemos</h2>
    <ul class="mosaico-b" role="list">
      ${d.catalogo.categorias.map((c) => `<li><a class="mosaico-b__item" href="${url(`/loja/${c.id}/`)}">
        <span class="mosaico-b__foto">${foto(c.foto, { sizes: '(max-width: 640px) 46vw, 380px' })}</span>
        <span class="mosaico-b__nome">${esc(c.nome)}${icone('seta', 'icone icone--p')}</span></a></li>`).join('')}
    </ul>
  </div>
</section>

<section class="seccao" aria-labelledby="t-pedidos">
  <div class="contentor">
    <div class="seccao__cab"><h2 id="t-pedidos" class="seccao__titulo">Os mais pedidos</h2><a class="ligacao-seta" href="${url('/loja/')}">Ver a loja${icone('seta', 'icone icone--p')}</a></div>
    <ul class="grelha grelha--4 grelha--fila-telemovel" role="list">${pedidos.map((p) => `<li>${cartaoProduto(p)}</li>`).join('')}</ul>
  </div>
</section>

<section class="seccao" aria-labelledby="t-batismo">
  <div class="contentor">
    <div class="batismo-b">
      <div class="batismo-b__foto">${foto('batismo-capa', { sizes: '(max-width: 900px) 92vw, 600px' })}</div>
      <div class="batismo-b__texto">
        <p class="sobretitulo">Batismo</p>
        <h2 id="t-batismo" class="seccao__titulo">O batismo, com o nome e a data</h2>
        <p>A vela, a toalha de linho e a concha, com o laço na cor que escolher. Pode ver o conjunto a ganhar forma antes de encomendar.</p>
        <p class="nota-suave">${icone('relogio', 'icone icone--p')}Encomende com ${esc(d.loja.batismoAntecedencia)} de antecedência.</p>
        <a class="botao botao--acao" href="${url('/batismo/')}">Criar o conjunto</a>
      </div>
    </div>
  </div>
</section>

<section class="seccao" aria-labelledby="t-tecidos">
  <div class="contentor">
    <div class="seccao__cab"><h2 id="t-tecidos" class="seccao__titulo">${d.catalogo.tecidos.length} tecidos à escolha</h2><a class="ligacao-seta" href="${url('/tecidos/')}">Ver os tecidos${icone('seta', 'icone icone--p')}</a></div>
    <ul class="tecidos-b" role="list">
      ${amostras.map((id) => { const t = d.catalogo.tecidos.find((x) => x.id === id); return `<li><img src="${amostra('tecido:' + id, 320)}" width="320" height="320" alt="" loading="lazy" decoding="async"><span>${esc(t.nome)}</span></li>`; }).join('')}
    </ul>
  </div>
</section>

<section class="seccao" aria-labelledby="t-nos">
  <div class="contentor citacao-b">
    <h2 id="t-nos" class="sr">O que dizem as mães</h2>
    <blockquote><p>«As coisinhas chegaram e, mais uma vez, tudo perfeito, super cheiroso e bem embalado.»</p></blockquote>
    <p class="citacao-b__quem">Mãe do Vicente</p>
    <p class="citacao-b__nos">Somos a Tânia e a Diana, duas mães e amigas. <a href="${url('/sobre/')}">Sobre nós</a></p>
  </div>
</section>`,
  };
}

// ── C «Algodão»: o título ao centro, uma fila grande de fotografias, cartões brancos e redondos ──
function inicioC(d) {
  const destaques = d.lista.filter((p) => p.destaque).slice(0, 10);
  const galeria = ['capa-caminha', 'manta-personalizada-1', 'fralda-dupla-1', 'tapa-ovo-1', 'vela-de-batismo-2', 'prende-chupeta-1', 'toalha-de-banho-1'];
  const amostras = ['vichy-rosa', 'musselina-salva', 'florinhas-mostarda', 'plumetis-cru', 'musselina-rosa-velho', 'riscas-verdes', 'estrelas',
    'musselina-caramelo', 'floral-azul-e-rosa', 'musselina-azul', 'leoes', 'vichy-bege', 'musselina-terracota', 'ursinhos'];
  return {
    ...META_INICIO(d),
    corpo: `
<section class="capa-c">
  <div class="contentor capa-c__texto">
    <p class="sobretitulo">Feito à mão, com o nome bordado</p>
    <h1>O enxoval do seu bebé, feito à mão</h1>
    <p class="capa__frase">Escolha o tecido, as cores e o nome: nós fazemos a peça para si.</p>
    <div class="capa__botoes capa__botoes--centro">
      <a class="botao botao--acao" href="${url('/loja/')}">Ver a loja</a>
      <a class="botao botao--linha" href="${url('/batismo/')}">Criar o batismo</a>
    </div>
  </div>
  <div class="fila galeria-c" tabindex="0" aria-label="Peças feitas pela mim'arte">
    <ul class="fila__lista" role="list">${galeria.map((f, i) => `<li class="galeria-c__foto">${foto(f, { sizes: '(max-width: 640px) 70vw, 340px', prioridade: i < 2 })}</li>`).join('')}</ul>
  </div>
</section>

<section class="seccao" aria-labelledby="t-categorias">
  <div class="contentor">
    <h2 id="t-categorias" class="seccao__titulo seccao__titulo--centro">O que fazemos</h2>
    <ul class="categorias" role="list">
      ${d.catalogo.categorias.map((c) => `<li><a class="categoria" href="${url(`/loja/${c.id}/`)}">
        <span class="categoria__foto">${foto(c.foto, { sizes: '(max-width: 640px) 30vw, 180px' })}</span>
        <span class="categoria__nome">${esc(c.nome)}</span></a></li>`).join('')}
    </ul>
  </div>
</section>

<section class="seccao" aria-labelledby="t-pedidos">
  <div class="contentor">
    <div class="seccao__cab"><h2 id="t-pedidos" class="seccao__titulo">Os mais pedidos</h2>
      <div class="fila-setas" data-fila-setas><button class="botao-icone" type="button" data-fila-ant aria-label="Anteriores">${icone('voltar')}</button><button class="botao-icone" type="button" data-fila-seg aria-label="Seguintes">${icone('seta')}</button></div>
    </div>
  </div>
  <div class="fila" data-fila tabindex="0" aria-label="Os mais pedidos">
    <ul class="fila__lista" role="list">${destaques.map((p) => `<li>${cartaoProduto(p, { sizes: '(max-width: 640px) 62vw, 280px' })}</li>`).join('')}</ul>
  </div>
</section>

<section class="seccao" aria-labelledby="t-batismo">
  <div class="contentor">
    <div class="batismo-c">
      <div class="batismo-c__foto">${foto('batismo-largo', { sizes: '(max-width: 900px) 92vw, 1100px' })}</div>
      <div class="batismo-c__texto">
        <h2 id="t-batismo" class="seccao__titulo">O batismo, com o nome e a data</h2>
        <p>A vela, a toalha de linho e a concha, com o laço na cor que escolher. Encomende com ${esc(d.loja.batismoAntecedencia)} de antecedência.</p>
        <a class="botao botao--acao" href="${url('/batismo/')}">Criar o conjunto</a>
      </div>
    </div>
  </div>
</section>

<section class="seccao" aria-labelledby="t-tecidos">
  <div class="contentor tecidos-c">
    <h2 id="t-tecidos" class="seccao__titulo">${d.catalogo.tecidos.length} tecidos à escolha</h2>
    <p>Musselinas lisas, vichy, riscas e estampados, em algodão.</p>
    <ul class="tecidos-tira__amostras" role="list" aria-hidden="true">
      ${amostras.map((id) => `<li><img src="${amostra('tecido:' + id)}" width="160" height="160" alt="" loading="lazy" decoding="async"></li>`).join('')}
    </ul>
    <a class="ligacao-seta" href="${url('/tecidos/')}">Ver os tecidos${icone('seta', 'icone icone--p')}</a>
  </div>
</section>

<section class="seccao" aria-labelledby="t-nos">
  <div class="contentor quem-c">
    <h2 id="t-nos" class="seccao__titulo">Somos a Tânia e a Diana</h2>
    <p>Duas mães e amigas. Começámos antes de sermos mães e, com a maternidade, fomos ajustando cada peça ao que faz mesmo falta.</p>
    <a class="ligacao-seta" href="${url('/sobre/')}">Sobre nós${icone('seta', 'icone icone--p')}</a>
  </div>
</section>`,
  };
}

// ── a loja de B: as categorias numa coluna à esquerda (no telemóvel, pastilhas) ──
function lojaB(d, catId = null) {
  const base = lojaA(d, catId);
  const cat = catId ? categoriaDe(d, catId) : null;
  const itens = [['Todas as peças', '/loja/', null, d.lista.length], ...d.catalogo.categorias.map((c) => [c.nome, `/loja/${c.id}/`, c.id, d.lista.filter((p) => p.categoria === c.id).length])];
  const lado = `<nav class="loja-b__lado" aria-label="Categorias" data-pastilhas>
      ${itens.map(([t, h, id, n]) => `<a class="loja-b__cat" href="${url(h)}"${(id || null) === (cat?.id || null) ? ' aria-current="page"' : ''} data-separador>${esc(t)}<span>${n}</span></a>`).join('')}
    </nav>`;
  base.corpo = base.corpo
    .replace(/<nav class="pastilhas"[\s\S]*?<\/nav>/, lado)
    .replace('<section class="seccao seccao--primeira" data-loja>\n  <div class="contentor">', '<section class="seccao seccao--primeira" data-loja>\n  <div class="contentor loja-b">');
  return base;
}

// ── a loja de C: em «Tudo», uma fila por categoria; nas categorias, a grelha ──
function lojaC(d, catId = null) {
  const base = lojaA(d, catId);
  if (catId) return base;
  const filas = d.catalogo.categorias.map((c) => {
    const ps = d.lista.filter((p) => p.categoria === c.id);
    return `<section class="fila-c" aria-labelledby="f-${c.id}">
      <div class="seccao__cab"><h2 id="f-${c.id}" class="loja-painel__titulo">${esc(c.nome)} <span class="fila-c__n">${ps.length}</span></h2><a class="ligacao-seta" href="${url(`/loja/${c.id}/`)}">Ver tudo${icone('seta', 'icone icone--p')}</a></div>
      <div class="fila fila--dentro" tabindex="0" aria-label="${esc(c.nome)}"><ul class="fila__lista" role="list">${ps.map((p) => `<li>${cartaoProduto(p, { sizes: '(max-width: 640px) 46vw, 240px' })}</li>`).join('')}</ul></div>
    </section>`;
  }).join('');
  base.corpo = base.corpo.replace(/<div class="loja-painel" data-painel>[\s\S]*<\/div>\n  <\/div>\n<\/section>$/, `<div class="loja-painel loja-painel--filas" data-painel>${filas}</div>
  </div>
</section>`);
  return base;
}
