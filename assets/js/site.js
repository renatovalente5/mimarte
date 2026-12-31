// mim'arte — o que mexe nas páginas: o menu, o carrinho (gaveta e página), a escolha de cada peça com o preço
// ao vivo e a prévia do bordado, o conjunto de batismo, os separadores da loja, a galeria, o finalizar e o obrigado.
// Com o Worker das encomendas (<html data-api>, docs/ENCOMENDAS.md) o finalizar paga e o obrigado mostra a encomenda;
// sem ele (a pré-visualização) nada se paga.
// O preço vem SEMPRE das regras (regras.mjs, a mesma cópia do gerador), nunca do que está escrito na página.
import { conferirEscolha, linhaDoCarrinho, portesDe, precoBase, opcoesDe, pedeTexto, pedeEscolha, esgotado, LIMITES } from './regras.mjs';

/* As visitas do site: a página e de onde se veio, sem cookies nem nada guardado no browser. Recarregar ou voltar atrás não é outra visita. */
try { if (!navigator.webdriver) navigator.sendBeacon('/visita', JSON.stringify({ c: location.pathname, o: /^(reload|back_forward)$/.test((performance.getEntriesByType('navigation')[0] || {}).type) ? location.hostname : document.referrer ? new URL(document.referrer).hostname : '' })); } catch (e) { /* contar nunca estraga a página */ }

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const BASE = document.body.dataset.base || '';
// v2 desde 7 dez 2026: as linhas guardadas antes da cor do folho (5f54a65) não traziam a cor do tapa ovo, do tapa
// pezinhos nem do porta documentos. Os carrinhos antigos (só de ensaio: ainda não há pagamentos) ficam de fora.
const CHAVE = 'mimarte-carrinho-v2';
const API = (document.documentElement.dataset.api || '').replace(/\/+$/, '');
try { localStorage.removeItem('mimarte-carrinho-v1'); } catch {}
const euro = (c) => { const v = c / 100; return (Number.isInteger(v) ? v.toLocaleString('pt-PT') : v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + ' €'; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// A data do batismo não pode ser anterior a hoje: o `min` põe-se aqui, ao abrir a página, com o dia de hoje em Lisboa (no
// HTML ficaria o dia do build, e o site envelhece). O Worker recusa na mesma uma data que já passou.
function limitarDatas() {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  for (const i of $$('input[type="date"]')) i.min = hoje;
}

// ── o catálogo (preços, opções e listas) ──
let catalogo = null;
async function carregarCatalogo() {
  if (catalogo) return catalogo;
  const r = await fetch(`${BASE}/assets/dados/catalogo.json`, { cache: 'no-cache' });
  catalogo = await r.json();
  return catalogo;
}

// ── o carrinho no browser ──
function lerCarrinho() { try { const c = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(c?.linhas) ? c.linhas : []; } catch { return []; } }
function gravarCarrinho(linhas) { try { localStorage.setItem(CHAVE, JSON.stringify({ linhas })); } catch {} atualizarConta(); }
function atualizarConta() {
  const n = lerCarrinho().reduce((s, l) => s + (Number(l.qtd) || 0), 0);
  for (const el of $$('[data-conta]')) { el.textContent = n; el.hidden = !n; }
}
const igual = (a, b) => JSON.stringify({ ...a, qtd: 0, id: 0 }) === JSON.stringify({ ...b, qtd: 0, id: 0 });
function juntar(linha) {
  const linhas = lerCarrinho();
  const existente = linhas.find((l) => igual(l, linha));
  if (existente) existente.qtd = Math.min(LIMITES.quantidade[1], existente.qtd + linha.qtd);
  else linhas.push({ ...linha, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) });
  gravarCarrinho(linhas);
}
/* → { linhas: as que se podem comprar, subtotal, fora: o nome de cada uma que ficou em rotura de stock desde que se juntou, ou ''
   se saiu da loja (ou se uma escolha dela já não está à venda) } */
function calcular(linhas) {
  const out = [], fora = [];
  let subtotal = 0;
  for (const l of linhas) {
    const p = catalogo.produtos[l.slug];
    const r = p && linhaDoCarrinho(p, l, catalogo);
    if (!r?.ok) { fora.push(esgotado(p) ? p.nome : ''); continue; }
    out.push({ l, p, r });
    subtotal += r.total;
  }
  return { linhas: out, subtotal, fora };
}
/* O que saiu do carrinho sozinho diz-se: o total mudou, e quem ia pagar tem de saber porquê. */
function oQueSaiu(fora) {
  const nomes = [...new Set(fora.filter(Boolean))].map((n) => `«${n}»`), n = fora.filter((x) => !x).length;
  return [
    nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)} estão em rotura de stock e saíram do carrinho.` : nomes.length ? `${nomes[0]} está em rotura de stock e saiu do carrinho.` : '',
    n > 1 ? `${n} peças do carrinho já não estão à venda e saíram.` : n ? 'Uma peça do carrinho já não está à venda e saiu.' : '',
  ].filter(Boolean).join(' ');
}
function aviso(texto) {
  const el = $('[data-aviso]');
  if (!el) return;
  el.textContent = texto; el.hidden = false;
  clearTimeout(aviso.t); aviso.t = setTimeout(() => { el.hidden = true; }, 2600);
}

function htmlLinha({ l, p, r }, { editavel = true } = {}) {
  const resumo = r.resumo.map((x) => `<li>${esc(x)}</li>`).join('');
  return `<div class="linha-carrinho" data-linha="${esc(l.id)}">
  <a class="linha-carrinho__foto" href="${p.url}"><img src="${p.foto}" alt="" width="84" height="105" loading="lazy"></a>
  <div class="linha-carrinho__info">
    <a class="linha-carrinho__nome" href="${p.url}">${esc(p.nome)}</a>
    ${resumo ? `<ul class="linha-carrinho__resumo">${resumo}</ul>` : ''}
    <div class="linha-carrinho__fim">
      ${editavel ? `<div class="quantidade"><button type="button" class="botao-icone" data-q="-1" aria-label="Menos uma"><svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M5 12h14"/></svg></button><input value="${l.qtd}" aria-label="Quantidade" inputmode="numeric" data-qtd><button type="button" class="botao-icone" data-q="1" aria-label="Mais uma"><svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button></div>` : `<span>${l.qtd} ×</span>`}
      <span class="linha-carrinho__preco">${euro(r.total)}</span>
    </div>
    ${editavel ? `<button type="button" class="linha-carrinho__remover" data-remover>Remover</button>` : ''}
  </div>
</div>`;
}

const VAZIO = `<div class="vazio"><p>O carrinho está vazio.</p><a class="botao botao--acao" href="${BASE}/loja/">Ver a loja</a></div>`;

async function desenharCarrinhos() {
  await carregarCatalogo();
  const { linhas, subtotal, fora } = calcular(lerCarrinho());
  if (fora.length) gravarCarrinho(linhas.map(({ l }) => l));
  const nota = fora.length ? `<p class="carrinho__nota" role="status">${esc(oQueSaiu(fora))}</p>` : '';
  // a gaveta
  const corpo = $('[data-gaveta-corpo]');
  if (corpo) {
    corpo.innerHTML = nota + (linhas.length ? linhas.map((x) => htmlLinha(x)).join('') : VAZIO);
    $('[data-gaveta-pe]').hidden = !linhas.length;
    $('[data-gaveta-subtotal]').textContent = euro(subtotal);
  }
  // a página do carrinho
  const pagina = $('[data-carrinho-pagina]');
  if (pagina) {
    $('[data-linhas]', pagina).innerHTML = nota + (linhas.length ? linhas.map((x) => htmlLinha(x)).join('') : VAZIO);
    $('[data-resumo-carrinho]').hidden = !linhas.length;
    $('[data-subtotal]').textContent = euro(subtotal);
  }
  if ($('[data-finalizar]')) desenharFinalizar(nota);
}

function ligarEdicao(raiz) {
  raiz.addEventListener('click', (ev) => {
    const linhaEl = ev.target.closest('[data-linha]');
    if (!linhaEl) return;
    const linhas = lerCarrinho();
    const l = linhas.find((x) => x.id === linhaEl.dataset.linha);
    if (!l) return;
    const q = ev.target.closest('[data-q]');
    if (q) { l.qtd = Math.max(1, Math.min(LIMITES.quantidade[1], l.qtd + Number(q.dataset.q))); gravarCarrinho(linhas); desenharCarrinhos(); }
    if (ev.target.closest('[data-remover]')) { gravarCarrinho(linhas.filter((x) => x !== l)); desenharCarrinhos(); aviso('Peça removida do carrinho.'); }
  });
  raiz.addEventListener('change', (ev) => {
    const inp = ev.target.closest('[data-qtd]');
    if (!inp) return;
    const linhas = lerCarrinho();
    const l = linhas.find((x) => x.id === inp.closest('[data-linha]').dataset.linha);
    if (l) { l.qtd = Math.max(1, Math.min(LIMITES.quantidade[1], parseInt(inp.value, 10) || 1)); gravarCarrinho(linhas); desenharCarrinhos(); }
  });
}

function abrirGaveta() {
  const g = $('[data-gaveta]');
  if (!g) return;
  desenharCarrinhos();
  if (!g.open) g.showModal();
}

// ── a escolha de uma peça (ficha do produto) ──
/* As opções escolhidas, como as regras as leem: o índice do valor ou, numa de «várias», a lista deles. */
const lerOpcoes = (fd, p, campo) => Object.fromEntries(opcoesDe(p).map((o) => [o.id, o.varias ? fd.getAll(campo(o.id)).map(Number) : Number(fd.get(campo(o.id)) ?? 0)]));
/* Só vai o que a peça pede com as opções escolhidas (a cor do laço, só com o laço; o nome e a data, só com a medalha). */
function lerEscolha(form, p) {
  const fd = new FormData(form);
  const e = { opcoes: lerOpcoes(fd, p, (id) => `op-${id}`) };
  for (const k of ['tecido', 'detalhes', 'linha', 'laco', 'renda']) { const v = fd.get(k); if (v && pedeEscolha(p, k, e.opcoes)) e[k] = String(v); }
  if (pedeTexto(p, e.opcoes)) {
    const t = String(fd.get('texto') ?? '').trim(); if (t) e.texto = t;
    const d = String(fd.get('data') ?? ''); if (d) e.data = d;
  }
  const n = String(fd.get('notas') ?? '').trim(); if (n) e.notas = n;
  e.qtd = Math.max(1, Math.min(LIMITES.quantidade[1], parseInt(fd.get('qtd'), 10) || 1));
  return e;
}

const dataBordada = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : '23.05.2026'; };

// a cor da linha «a combinar com o tecido»: um tom do próprio tecido (mais escuro num tecido claro, mais claro num
// escuro), puxado até se ler bem (contraste de 4,5 com a cor do tecido)
const luz = (rgb) => rgb.map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })
  .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
function linhaAutomatica(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '';
  const n = parseInt(m[1], 16);
  const rgb = [n >> 16, (n >> 8) & 255, n & 255];
  const L = luz(rgb);
  const claro = L > 0.18;
  const alvo = claro ? [52, 40, 33] : [255, 251, 246];
  let cor = rgb;
  for (let t = 0.55; t <= 1.001; t += 0.05) {
    cor = rgb.map((c, i) => Math.round(c + (alvo[i] - c) * t));
    const l = luz(cor);
    if ((Math.max(L, l) + 0.05) / (Math.min(L, l) + 0.05) >= 4.5) break;
  }
  return `rgb(${cor.join(' ')})`;
}

// na cor do folho, o nome borda-se no plumetis branco: a linha «a combinar com o folho» é a cor do folho, escurecida
// só até se ler no branco (contraste de 3)
function linhaNoBranco(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return '';
  const n = parseInt(m[1], 16);
  const rgb = [n >> 16, (n >> 8) & 255, n & 255];
  const fundo = luz([239, 236, 230]);
  const alvo = [52, 40, 33];
  let cor = rgb;
  for (let t = 0; t <= 1.001; t += 0.05) {
    cor = rgb.map((c, i) => Math.round(c + (alvo[i] - c) * t));
    if ((fundo + 0.05) / (luz(cor) + 0.05) >= 3) break;
  }
  return `rgb(${cor.join(' ')})`;
}

// o nome cabe na amostra numa linha: a letra encolhe até caber
function ajustarNome(fig, nome) {
  const fundo = nome.closest('.previa__fundo');
  if (!fig.matches('.previa--bordado, .previa--tampa') || !fundo) return;
  fig.style.setProperty('--ajuste', '1');
  const cs = getComputedStyle(fundo);
  const livre = fundo.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const largura = nome.scrollWidth;
  if (livre > 0 && largura > livre) fig.style.setProperty('--ajuste', Math.max(0.4, livre / largura).toFixed(3));
}

function atualizarPrevia(raiz, e) {
  const nome = $('[data-previa-nome]', raiz);
  if (!nome) return;
  const fig = $('[data-previa]', raiz);
  nome.textContent = e.texto || fig.dataset.exemplo;
  fig.classList.toggle('previa--vazia', !e.texto);
  const data = $('[data-previa-data]', raiz);
  if (data) data.textContent = dataBordada(e.data);
  const linha = catalogo?.linhas.find((l) => l.id === e.linha);
  fig.style.setProperty('--linha-cor', linha?.cor || '');
  // o tecido escolhido por baixo do nome (sem tecido, o linho)
  const fundo = $('[data-previa-tecido]', fig);
  if (fundo) {
    const t = catalogo?.tecidos.find((x) => x.id === e.tecido);
    fundo.style.setProperty('--tecido-img', t ? `url("${t.img2 || t.img}")` : '');
    fundo.style.setProperty('--tecido-cor', t?.cor || '');
    fig.style.setProperty('--linha-auto', t ? linhaAutomatica(t.cor) : '');
  }
  if ($('[data-previa-folho]', fig)) {
    const cor = catalogo?.detalhes.find((x) => x.id === e.detalhes)?.cor || catalogo?.tecidos.find((x) => x.id === e.detalhes)?.cor;
    fig.style.setProperty('--linha-auto', cor ? linhaNoBranco(cor) : '');
  }
  ajustarNome(fig, nome);
}

function valorEscolhido(fs, form) {
  const id = fs.dataset.escolha;
  const v = new FormData(form).get(id);
  const lista = { tecido: 'tecidos', detalhes: 'detalhes', linha: 'linhas', laco: 'lacos', renda: 'rendas' }[id];
  const item = catalogo?.[lista]?.find((x) => x.id === v);
  const el = $('[data-valor]', fs);
  if (el) el.textContent = item ? (item.id === 'combinar' ? (fs.dataset.combinar || 'a combinar com o tecido') : item.nome) : (fs.querySelector('input[required]') ? (id === 'tecido' ? 'escolha um' : 'escolha uma') : '');
}

function marcarErro(form, campo, mensagem, onde = form) {
  for (const el of $$('[data-com-erro]', form)) el.removeAttribute('data-com-erro');
  for (const el of $$('[data-erro]', form)) el.hidden = true;
  for (const el of $$('[aria-invalid]', form)) el.removeAttribute('aria-invalid');
  const geral = $('[data-erro-geral]', form.closest('section') || document);
  if (geral) geral.hidden = true;
  if (!campo && !mensagem) return;
  let alvo = null;
  if (campo === 'texto' || campo === 'data') {
    alvo = $('[data-campo-texto]', form) || form;
    const inp = $(`[name="${campo}"]`, form); if (inp) { inp.setAttribute('aria-invalid', 'true'); inp.focus({ preventScroll: true }); }
  } else alvo = $(`[data-opcao="${campo}"]`, onde) || $(`[data-escolha="${campo}"]`, form);
  if (alvo) {
    alvo.setAttribute('data-com-erro', '');
    const e = $('[data-erro]', alvo);
    if (e) { e.textContent = mensagem; e.hidden = false; }
    alvo.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } else if (geral) { geral.textContent = mensagem; geral.hidden = false; }
}

async function ligarFicha() {
  const form = $('[data-configurar]');
  if (!form) return;
  const slug = form.closest('[data-produto]').dataset.produto;
  await carregarCatalogo();
  const p = catalogo.produtos[slug];
  if (!p) return;
  const preco = $('[data-preco]');
  const botaoTotal = $('[data-total-botao]');
  const campoTexto = $('[data-campo-texto]', form);
  const blocoLinha = $('[data-bloco-linha]', form);
  const atualizar = () => {
    const e = lerEscolha(form, p);
    for (const fs of $$('[data-escolha]', form)) fs.hidden = !pedeEscolha(p, fs.dataset.escolha, e.opcoes);
    if (campoTexto) campoTexto.hidden = !pedeTexto(p, e.opcoes);
    const fig = $('[data-previa]', form);
    if (fig) fig.hidden = !pedeTexto(p, e.opcoes);
    if (blocoLinha) blocoLinha.hidden = !pedeEscolha(p, 'linha', e.opcoes) || p.personalizacao?.tipo === 'bordado' && !p.personalizacao.data && !(pedeTexto(p, e.opcoes) && e.texto);
    const r = conferirEscolha(p, { ...e, tecido: e.tecido || catalogo.tecidos[0].id, laco: e.laco || catalogo.lacos[0].id, renda: e.renda || catalogo.rendas[0].id, texto: e.texto || (p.personalizacao?.obrigatoria || Array.isArray(p.personalizacao?.seOpcao) ? 'x' : ''), data: e.data || (p.personalizacao?.data ? '2026-01-01' : '') }, catalogo);
    const unitario = r.ok ? r.unitario : precoBase(p).base;   // sem nenhum valor numa opção de «várias», o preço de partida
    preco.textContent = euro(unitario); botaoTotal.textContent = euro(unitario * e.qtd);
    for (const fs of $$('[data-escolha]', form)) valorEscolhido(fs, form);
    atualizarPrevia(form, e);
  };
  form.addEventListener('input', atualizar);
  form.addEventListener('change', (ev) => { atualizar(); if (ev.target.closest('[data-com-erro]')) marcarErro(form); });
  const qtd = $('[name="qtd"]', form);
  $('[data-menos]', form)?.addEventListener('click', () => { qtd.value = Math.max(1, (parseInt(qtd.value, 10) || 1) - 1); atualizar(); });
  $('[data-mais]', form)?.addEventListener('click', () => { qtd.value = Math.min(LIMITES.quantidade[1], (parseInt(qtd.value, 10) || 1) + 1); atualizar(); });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const e = lerEscolha(form, p);
    const r = conferirEscolha(p, e, catalogo);
    if (!r.ok) { marcarErro(form, r.campo, r.erro); return; }
    marcarErro(form);
    juntar({ slug, ...e });
    aviso(`${p.nome} juntou-se ao carrinho.`);
    abrirGaveta();
  });
  atualizar();
  document.fonts?.ready.then(atualizar);
  ligarFolhos(form);
}

// ── a cor do folho (o tapa ovo, o tapa pezinhos, o porta documentos) ──
// Cada fotografia-base tem uma versão em cada cor de folho (scripts/folhos.py). Ao escolher a cor, a galeria, as
// miniaturas e a faixa do folho (no telemóvel) passam a essa cor: na cor que lá está, a fotografia verdadeira; nas
// outras, a versão, com o selo «Cor simulada». Ao chegar, as fotografias verdadeiras, cada uma na sua cor. O bordado
// inglês leva a galeria a uma fotografia com bordado inglês (e, ao tirá-lo, a uma sem), já na cor marcada.
function ligarFolhos(form) {
  const ficha = form.closest('[data-produto]');
  const folhos = catalogo.folhos || {};
  const els = $$('[data-folho]', ficha).filter((el) => folhos[el.dataset.folho] && $('img', el));
  if (!els.length) return;
  const ficheiro = (foto, cor, w, fmt) => `${BASE}/assets/img/${foto}--${cor}-${folhos[foto].v[cor]}-${w}.${fmt}`;
  const conjunto = (foto, cor, fmt) => folhos[foto].larguras.map((w) => `${ficheiro(foto, cor, w, fmt)} ${w}w`).join(', ');
  for (const el of els) {
    const img = $('img', el);
    el.original = { webp: img.getAttribute('srcset'), avif: $('source', el)?.getAttribute('srcset'), src: img.getAttribute('src'), alt: img.getAttribute('alt') || '' };
  }
  let atual = null;   // null: cada fotografia na cor que lá está
  const mudar = (cor) => {
    if (!cor || cor === atual) return;
    atual = cor;
    for (const el of els) {
      const foto = el.dataset.folho;
      const f = folhos[foto];
      const img = $('img', el);
      const fonte = $('source', el);
      const simulada = cor !== f.cor && Boolean(f.v[cor]);
      if (simulada) {
        if (fonte) fonte.srcset = conjunto(foto, cor, 'avif');
        img.srcset = conjunto(foto, cor, 'webp');
        img.src = ficheiro(foto, cor, f.larguras[Math.min(1, f.larguras.length - 1)], 'webp');
        if (el.original.alt) img.alt = f.alt[cor] || el.original.alt;
      } else {
        if (fonte && el.original.avif) fonte.srcset = el.original.avif;
        img.srcset = el.original.webp;
        img.src = el.original.src;
        img.alt = el.original.alt;
      }
      const selo = $('[data-simulada]', el);
      if (selo) selo.hidden = !simulada;
    }
  };
  // a faixa do folho mostra a fotografia que a galeria mostra
  const galeria = $('[data-galeria-fotos]', ficha);
  const fotos = galeria ? $$('.galeria__foto', galeria) : [];
  const faixas = $$('.folho-faixa__foto', ficha);
  const indice = () => (galeria?.clientWidth ? Math.round(galeria.scrollLeft / galeria.clientWidth) : 0);
  let espera = 0;
  const seguir = () => {
    const foto = fotos[indice()]?.dataset.folho;
    if (foto && faixas.some((x) => x.dataset.folho === foto)) for (const x of faixas) x.hidden = x.dataset.folho !== foto;
  };
  galeria?.addEventListener('scroll', () => { clearTimeout(espera); espera = setTimeout(seguir, 100); }, { passive: true });
  // de preferência uma fotografia verdadeira da cor marcada. Se as fotografias ainda estão cada uma na sua cor (ao
  // chegar), passam primeiro à cor marcada: senão a galeria ia parar a uma fotografia de outra cor.
  const bordado = (com) => {
    if (atual === null) mudar($('input[name="detalhes"]:checked', form)?.value);
    const tem =(el) => Boolean(el?.dataset.folho) && Boolean(folhos[el.dataset.folho]?.bi) === com;
    if (!galeria || tem(fotos[indice()])) return;
    const real = fotos.findIndex((el) => tem(el) && folhos[el.dataset.folho].cor === atual);
    const i = real >= 0 ? real : fotos.findIndex(tem);
    if (i >= 0) galeria.scrollTo({ left: i * galeria.clientWidth, behavior: 'smooth' });
  };
  form.addEventListener('change', (ev) => {
    if (ev.target.name === 'detalhes') mudar(ev.target.value);
    if (ev.target.name === 'op-bordado-ingles') bordado(Number(ev.target.value) > 0);
  });
  // ao chegar, a cor marcada é a da primeira fotografia (e ficam as verdadeiras, com `atual` a null); se não for
  // (essa cor esgotou, ou o browser trouxe outra ao voltar atrás), as fotografias passam já à cor marcada
  const marcada = $('input[name="detalhes"]:checked', form)?.value;
  const primeira = folhos[$('.galeria__foto[data-folho]', ficha)?.dataset.folho]?.cor;
  if (marcada && marcada !== primeira) mudar(marcada);
  // a galeria pode já não estar na 1.ª fotografia (deslizou-se antes de o catálogo chegar, #foto-N, o browser repôs)
  seguir();
}

// ── o conjunto de batismo ──
async function ligarConjunto() {
  const form = $('[data-conjunto]');
  if (!form) return;
  await carregarCatalogo();
  const resumoEl = $('[data-resumo]', form);
  const totalEl = $('[data-total]', form);
  const linhasDoConjunto = () => {
    const fd = new FormData(form);
    const pecas = fd.getAll('peca');
    const base = { texto: String(fd.get('texto') || '').trim(), data: String(fd.get('data') || ''), laco: fd.get('laco') ? String(fd.get('laco')) : '', renda: fd.get('renda') ? String(fd.get('renda')) : '', linha: String(fd.get('linha') || 'combinar') };
    return pecas.map((slug) => {
      const p = catalogo.produtos[slug];
      // as opções de cada peça estão por baixo dela, com o nome dela no campo (src/paginas.mjs, opcoesNoConjunto)
      const l = { slug, qtd: 1, opcoes: lerOpcoes(fd, p, (id) => `${slug}--${id}`) };
      for (const k of p.escolhas || []) if (base[k] && pedeEscolha(p, k, l.opcoes)) l[k] = base[k];
      if (pedeTexto(p, l.opcoes)) { if (base.texto) l.texto = base.texto; if (p.personalizacao.data && base.data) l.data = base.data; }
      return { p, l };
    });
  };
  const atualizar = () => {
    const fd = new FormData(form);
    const itens = linhasDoConjunto();
    let total = 0;
    resumoEl.innerHTML = itens.length ? itens.map(({ p, l }) => {
      const r = conferirEscolha(p, { ...l, laco: l.laco || catalogo.lacos[0]?.id, renda: l.renda || catalogo.rendas[0]?.id, texto: l.texto || 'x', data: l.data || '2026-01-01' }, catalogo);
      const c = r.ok ? r.unitario : precoBase(p)?.base ?? 0; total += c;
      return `<li><span>${esc(p.nome)}</span><span>${euro(c)}</span></li>`;
    }).join('') : '<li><span>Escolha pelo menos uma peça.</span></li>';
    totalEl.textContent = itens.length ? euro(total) : '—';
    // as opções das peças escolhidas, e só os passos que elas pedem (a renda da toalha é também a da vela e a da concha)
    for (const n of $$('[data-opcoes-de]', form)) n.hidden = !fd.getAll('peca').includes(n.dataset.opcoesDe);
    for (const n of $$('[data-passo]', form)) n.hidden = !itens.some(({ p, l }) => (n.dataset.passo === 'texto' ? pedeTexto(p, l.opcoes) : pedeEscolha(p, n.dataset.passo, l.opcoes)));
    for (const fs of $$('[data-escolha]', form)) valorEscolhido(fs, form);
    atualizarPrevia(form, { texto: String(fd.get('texto') || '').trim(), data: String(fd.get('data') || ''), linha: String(fd.get('linha') || '') });
  };
  form.addEventListener('input', atualizar);
  form.addEventListener('change', atualizar);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const itens = linhasDoConjunto();
    if (!itens.length) { marcarErro(form, null, 'Escolha pelo menos uma peça.'); const g = $('[data-erro-geral]', form); g.textContent = 'Escolha pelo menos uma peça.'; g.hidden = false; return; }
    for (const { p, l } of itens) {
      const r = conferirEscolha(p, l, catalogo);
      if (!r.ok) {
        const campo = r.campo === 'texto' ? 'b-nome' : r.campo === 'data' ? 'b-data' : null;
        marcarErro(form);
        if (campo) { const inp = $('#' + campo); inp.setAttribute('aria-invalid', 'true'); inp.focus(); inp.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        else marcarErro(form, r.campo, r.erro, $(`[data-opcoes-de="${l.slug}"]`, form) || form);
        const g = $('[data-erro-geral]', form); g.textContent = r.erro; g.hidden = false;
        return;
      }
    }
    marcarErro(form);
    for (const { l } of itens) juntar(l);
    aviso('O conjunto de batismo juntou-se ao carrinho.');
    abrirGaveta();
  });
  atualizar();
  document.fonts?.ready.then(atualizar);
}

// ── finalizar ──
// As contas da página: as linhas do carrinho que ainda se vendem, os portes e o total (null = portes a combinar).
function contasDoFinalizar() {
  const { linhas, subtotal } = calcular(lerCarrinho());
  const portes = portesDe({ entrega: catalogo.entrega }, $('[data-zona]').value, linhas.map(({ l }) => l), catalogo.produtos);
  return { linhas, subtotal, portes, total: portes === null ? null : subtotal + portes };
}
function desenharFinalizar(nota = '') {
  const raiz = $('[data-finalizar]');
  const { linhas, subtotal, portes, total } = contasDoFinalizar();
  const lista = $('[data-resumo-finalizar]');
  if (!linhas.length) {
    raiz.innerHTML = `${nota}<div class="vazio"><p>O carrinho está vazio.</p><a class="botao botao--acao" href="${BASE}/loja/">Ver a loja</a></div>`;
    return;
  }
  $('.carrinho__nota', lista.parentElement)?.remove();
  lista.insertAdjacentHTML('beforebegin', nota);
  lista.innerHTML = linhas.map(({ l, p, r }) => `<li><span>${l.qtd} × ${esc(p.nome)}<small>${esc(r.resumo.filter((x) => !x.startsWith('Nota')).join(' · '))}</small></span><span>${euro(r.total)}</span></li>`).join('');
  $('[data-f-subtotal]').textContent = euro(subtotal);
  $('[data-f-portes]').textContent = portes === null ? 'a combinar' : euro(portes);
  $('[data-f-total]').textContent = total === null ? '—' : euro(total);
  $('[data-f-total-botao]').textContent = total === null ? '' : ` · ${euro(total)}`;
  $('[data-aviso-europa]').hidden = portes !== null;
  $('[data-morada]').hidden = portes === null;
  const pagar = $('[data-pagar]');
  pagar.disabled = portes === null;
}

// A encomenda que se foi pagar e o que se escreveu ficam só neste separador (sessionStorage): se a pessoa voltar da
// página da Stripe sem pagar, a encomenda fica sem efeito e os campos voltam. O carrinho nunca sai do localStorage.
const PAGAMENTO = 'mimarte-pagamento', DADOS = 'mimarte-dados-finalizar';
const separador = {
  ler(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
  gravar(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch {} },
  largar(k) { try { sessionStorage.removeItem(k); } catch {} },
};
const PAGAS = ['paga', 'enviada'];
const GUARDADOS = ['nome', 'email', 'telemovel', 'zona', 'morada', 'cp', 'localidade', 'nif'];
// o campo do Worker (docs/ENCOMENDAS.md §2) → o campo da página
const CAMPOS = { nome: '#f-nome', email: '#f-email', telefone: '#f-tel', nif: '#f-nif', morada: '#f-morada', codigoPostal: '#f-cp', localidade: '#f-local', zona: '#f-zona' };
const mexeu = (extra) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, ...extra });

// O pedido do /checkout: as linhas do carrinho sem o `id` (só serve ao carrinho), na ordem do resumo (o `linha` que o
// Worker devolve é esta posição), e o total que a página mostrou.
function pedidoDe(form, { linhas, total }) {
  const v = (n) => (form.elements[n]?.value || '').trim();
  const cliente = { nome: v('nome'), email: v('email'), telefone: v('telemovel') };
  if (v('nif')) cliente.nif = v('nif');
  Object.assign(cliente, { morada: v('morada'), codigoPostal: v('cp'), localidade: v('localidade') });
  return {
    linhas: linhas.map(({ l }) => { const { id, ...resto } = l; return resto; }),
    zona: v('zona'),
    pagamento: form.elements.pagamento.value,
    cliente,
    total_cents: total,
  };
}

/* `desenhado`: a promessa do primeiro desenho do carrinho, que espera pelo catálogo (os campos leem-se só então). */
function ligarFinalizar(desenhado) {
  const raiz = $('[data-finalizar]');
  if (!raiz) return;
  const form = $('[data-form-finalizar]');
  $('[data-zona]').addEventListener('change', desenharFinalizar);
  const cp = $('#f-cp');
  cp.addEventListener('input', () => { const d = cp.value.replace(/\D/g, '').slice(0, 7); cp.value = d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d; });
  const pagar = $('[data-pagar]');
  const geral = $('[data-erro-geral]', raiz);
  const dizerErro = (texto, { ligacao = false } = {}) => {
    geral.textContent = texto;
    if (ligacao) { const a = document.createElement('a'); a.href = `${BASE}/carrinho/`; a.textContent = 'Ver o carrinho'; geral.append(' ', a); }
    geral.hidden = !texto;
  };
  const limpar = () => { dizerErro(''); for (const el of $$('[aria-invalid]', raiz)) el.removeAttribute('aria-invalid'); };
  const marcar = (el) => { el.setAttribute('aria-invalid', 'true'); el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); };

  // a conferência de cada campo, antes de pedir ao Worker
  const conferir = () => {
    const morada = !$('[data-morada]').hidden;
    const obrig = ['#f-nome', '#f-email', '#f-tel', ...(morada ? ['#f-morada', '#f-cp', '#f-local'] : [])].map((s) => $(s));
    const errado = obrig.find((i) => !i.value.trim() || !i.checkValidity());
    const nif = $('#f-nif');
    if (!errado && !(nif.value && !nif.checkValidity())) return true;
    const i = errado || nif;
    marcar(i);
    dizerErro(i === nif ? 'O NIF tem 9 algarismos.' : i.id === 'f-cp' ? 'Escreva o código postal assim: 0000-000.' : `Preencha: ${$(`label[for="${i.id}"]`).textContent.toLowerCase()}.`);
    return false;
  };

  if (!API) {
    // a pré-visualização: o pagamento ainda não está ligado
    pagar.addEventListener('click', () => {
      limpar();
      if (!conferir()) return;
      const meio = $('input[name="pagamento"]:checked', form)?.parentElement.querySelector('strong')?.textContent || 'MB WAY';
      $('[data-previa-meio]').textContent = meio;
      $('[data-janela-previa]').showModal();
    });
    $('[data-fechar-janela]').addEventListener('click', () => $('[data-janela-previa]').close());
    $('[data-previa-obrigado]').addEventListener('click', () => { try { localStorage.removeItem(CHAVE); } catch {} });
    return;
  }

  // com o Worker: «Encomendar e pagar» abre a página segura da Stripe
  const rotulo = pagar.firstChild;
  const textoBotao = rotulo.textContent;
  const ocupar = (sim) => { pagar.disabled = sim; pagar.setAttribute('aria-busy', String(sim)); rotulo.textContent = sim ? 'A abrir o pagamento…' : textoBotao; if (sim) $('[data-f-total-botao]').textContent = ''; };
  const pronto = () => { ocupar(false); desenharFinalizar(); };

  pagar.addEventListener('click', async () => {
    if (pagar.disabled) return;
    limpar();
    if (!conferir()) return;
    const contas = contasDoFinalizar();
    if (!contas.linhas.length || contas.total === null) return;
    const pedido = pedidoDe(form, contas);
    ocupar(true);
    aviso.hidden = true;
    await fecharAMeio();
    let estado = 0, j = {};
    try {
      const r = await fetch(`${API}/checkout`, mexeu({ body: JSON.stringify(pedido) }));
      estado = r.status;
      j = await r.json().catch(() => ({}));
    } catch {
      pronto();
      dizerErro('Não conseguimos abrir o pagamento (sem ligação à internet?). Tente outra vez daqui a pouco.');
      return;
    }
    if (estado === 200 && typeof j.url === 'string' && /^https?:\/\//.test(j.url)) {
      separador.gravar(PAGAMENTO, { e: j.encomenda, c: j.chave });
      const dados = {};
      for (const k of GUARDADOS) if (form.elements[k]) dados[k] = form.elements[k].value;
      dados.pagamento = pedido.pagamento;
      separador.gravar(DADOS, dados);
      location.assign(j.url);
      return;
    }
    // Recusado: o carrinho fica como está (nunca se apaga aqui). A frase vem do Worker, tal e qual.
    if (estado === 409) {
      // um preço mudou entretanto: o catálogo volta a ler-se e o resumo redesenha-se com o total de agora
      const antigo = catalogo;
      catalogo = null;
      try { await carregarCatalogo(); } catch { catalogo = antigo; }
      pronto();
      dizerErro(j.erro || 'Os preços mudaram entretanto. Confirme o total e carregue outra vez em «Encomendar e pagar».');
      return;
    }
    pronto();
    if (estado === 400 && Number.isInteger(j.linha)) {
      // uma peça do carrinho (mudou de preço, saiu do site, ou uma escolha deixou de estar à venda, ou o batismo já passou)
      dizerErro(j.erro || 'Uma das peças do carrinho mudou entretanto.', { ligacao: true });
      const li = $$('li', $('[data-resumo-finalizar]'))[j.linha];
      if (li) { li.setAttribute('aria-invalid', 'true'); li.classList.add('resumo-caixa__linha-erro'); li.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    } else if (estado === 400 && CAMPOS[j.campo] && $(CAMPOS[j.campo])) {
      dizerErro(j.erro || 'Confirme este campo.');
      marcar($(CAMPOS[j.campo]));
    } else if (estado === 429) {
      dizerErro(j.erro || 'Foram muitos pedidos seguidos. Espere um minuto e tente outra vez.');
    } else {
      dizerErro(j.erro || 'Não conseguimos abrir o pagamento. Tente outra vez daqui a pouco.');
    }
  });

  /* A encomenda que ficou a meio na página do pagamento fecha-se e fica sem efeito (POST /encomenda/desistir, sem emails).
     `a`: o número e a chave que o «Voltar» da Stripe traz; sem eles, a que ficou guardada neste separador.
     → '' (não havia nenhuma); 'fechada'; ou 'aberta', sem resposta ou se a página da Stripe não se fechou: não se sabe se
     ficou paga, e guarda-se para tentar outra vez ao pagar. Se afinal ficou feita (pagou nesse instante, ou o Multibanco já
     deu a referência), a pessoa vai para o obrigado. */
  let aFechar = null;
  const fecharAMeio = (a = separador.ler(PAGAMENTO)) => {
    if (aFechar || !a?.e || !a.c) return aFechar || Promise.resolve('');
    aFechar = fetch(`${API}/encomenda/desistir`, mexeu({ body: JSON.stringify({ e: a.e, c: a.c }), keepalive: true }))
      .then((r) => (r.ok ? r.json() : r.status === 404 ? {} : null))
      .catch(() => null)
      .then((r) => {
        aFechar = null;
        const feita = r && (r.feita === true || PAGAS.includes(r.estado));
        if (!r || (r.estado === 'pendente' && !feita)) { separador.gravar(PAGAMENTO, { e: a.e, c: a.c }); return 'aberta'; }
        separador.largar(PAGAMENTO);
        if (!feita) return 'fechada';
        location.replace(`${BASE}/obrigado/?e=${encodeURIComponent(a.e)}&c=${encodeURIComponent(a.c)}${typeof r.s === 'string' ? `&s=${encodeURIComponent(r.s)}` : ''}`);
        return new Promise(() => {});   // a página vai sair: não há mais nada a fazer nela
      });
    return aFechar;
  };
  /* O aviso a quem voltou sem pagar vê-se onde a pessoa está: no topo; ou, se voltou com a seta do browser ao pé do botão de
     pagar, por cima dele (com o resumo ao lado, preso ao ecrã, no princípio do resumo: numa janela baixa, o fundo dele não
     se vê). Só se sabe onde ela está com a página parada: no iPhone, a que vem da memória volta ao topo e só uns 100 ms depois
     desce para onde estava; a que se abre de novo só lá volta quando acaba de carregar, e o resumo desenha-se com o catálogo.
     No máximo, espera-se 6 segundos. */
  const parada = (feito) => Promise.race([
    new Promise((ok) => { setTimeout(ok, 6000); }),
    Promise.all([feito, document.readyState === 'complete' || new Promise((ok) => { addEventListener('load', ok, { once: true }); })])
      .then(() => new Promise((ok) => { setTimeout(ok, 300); })),
  ]);
  const aviso = $('[data-aviso-pagamento]'), topo = aviso.parentNode, resumo = pagar.closest('aside');
  const dizerVolta = (texto) => {
    if (pagar.disabled) return;   // já carregou outra vez em pagar
    const noTopo = topo.getBoundingClientRect().top >= (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
    const aoLado = getComputedStyle(resumo).position === 'sticky';
    if (noTopo) topo.append(aviso); else if (aoLado) pagar.parentNode.prepend(aviso); else pagar.before(aviso);
    aviso.textContent = texto;
    aviso.hidden = false;
    if (!noTopo && !aoLado) pagar.scrollIntoView({ block: 'nearest' });   // o aviso empurra-o para baixo: veem-se os dois
    aviso.scrollIntoView({ block: 'nearest' });
  };
  /* De volta da Stripe sem pagar: o «Voltar» da página dela traz o número e a chave (?cancelado=&c=); o «voltar» do
     browser não traz nada, mas a encomenda ficou guardada neste separador. */
  const deVolta = (feito) => {
    const quieta = parada(feito);
    const q = new URLSearchParams(location.search);
    const pelaMorada = q.get('cancelado') && q.get('c') ? { e: q.get('cancelado'), c: q.get('c') } : null;
    const pendente = pelaMorada || separador.ler(PAGAMENTO);
    if (q.has('cancelado') || q.has('c')) history.replaceState(null, '', location.pathname);   // a chave não fica na barra
    if (!pendente && !q.has('cancelado')) return;
    fecharAMeio(pendente || undefined).then(async (ficou) => { await quieta; dizerVolta(ficou === 'fechada'
      ? 'O pagamento não se concluiu. O seu carrinho continua aqui.'
      : 'Não conseguimos ver se o pagamento ficou feito. Se pagou, recebe um email com o resumo. Se não, tente outra vez daqui a pouco.'); });
    const dados = separador.ler(DADOS);
    separador.largar(DADOS);
    if (!dados || typeof dados !== 'object') return;
    for (const k of GUARDADOS) if (typeof dados[k] === 'string' && form.elements[k]) form.elements[k].value = dados[k];
    const meio = typeof dados.pagamento === 'string' && $$('input[name="pagamento"]', form).find((x) => x.value === dados.pagamento);
    if (meio) meio.checked = true;
  };
  deVolta(desenhado.catch(() => {}));
  // ao voltar atrás para esta página (bfcache), ela volta como estava: com o botão em «A abrir o pagamento…»
  addEventListener('pageshow', (ev) => { if (!ev.persisted) return; pronto(); deVolta(); });
}

// ── o obrigado: como está a encomenda (o Worker só devolve o que a pessoa já sabe: sem email, telefone nem morada) ──
function ligarObrigado() {
  const O = $('[data-obrigado]');
  if (!O || !API) return;
  const corpo = $('[data-obrigado-corpo]', O), titulo = $('[data-obrigado-titulo]', O), passos = $('[data-obrigado-passos]', O);
  const q = new URLSearchParams(location.search);
  const id = q.get('e'), chave = q.get('c'), sessao = q.get('s');
  const enc = encodeURIComponent;
  // só se esvazia o carrinho vindo do pagamento (o «s» da Stripe, ou a marca deste separador); o link «Ver a encomenda»
  // dos emails não traz «s» e não pode apagar um carrinho novo
  const marca = separador.ler(PAGAMENTO);
  const dePagamento = Boolean(sessao) || Boolean(id && marca && marca.e === id);
  const pedido = id && chave ? `e=${enc(id)}&c=${enc(chave)}${sessao ? `&s=${enc(sessao)}` : ''}` : sessao ? `s=${enc(sessao)}` : '';
  // a encomenda está feita: o carrinho e o que o separador guardou para o «voltar» já não servem
  const feita = () => { if (!dePagamento) return; gravarCarrinho([]); separador.largar(PAGAMENTO); separador.largar(DADOS); };
  const espreita = '<p class="obrigado__nota">Se não vir o email na caixa de entrada, espreite no Spam ou no Lixo.</p>';
  const voltar = `<p><a class="botao botao--acao" href="${BASE}/finalizar/">Voltar à encomenda</a></p>`;
  const FECHADAS = {
    anulada: ['Esta encomenda foi anulada. Se tiver alguma dúvida, fale connosco.', ''],
    expirou: ['O pagamento não se concluiu e a encomenda ficou sem efeito. Não se cobrou nada.', voltar],
    falhou: ['O pagamento falhou e não se cobrou nada. Pode tentar outra vez.', voltar],
    reembolsada: ['O pagamento desta encomenda foi devolvido.', ''],
  };
  const sem = (t, html) => { titulo.textContent = t; corpo.innerHTML = html; if (passos) passos.hidden = true; };
  const simples = (n) => `<p>Recebemos a sua encomenda${n ? ` <strong class="obrigado__numero">${esc(n)}</strong>` : ''}. Enviámos-lhe um email com o resumo.</p>${espreita}`;

  const desenhar = (e) => {
    if (FECHADAS[e.estado]) { sem('A sua encomenda', `<p>A encomenda <strong class="obrigado__numero">${esc(e.encomenda)}</strong>: ${FECHADAS[e.estado][0]}</p>${FECHADAS[e.estado][1]}`); return; }
    feita();
    const paga = PAGAS.includes(e.estado);
    const mb = e.estado === 'pendente' && e.multibanco;
    titulo.textContent = mb ? 'Falta pagar' : 'Obrigada pela sua encomenda!';
    if (passos) passos.hidden = !paga;
    const numero = `<strong class="obrigado__numero">${esc(e.encomenda)}</strong>`;
    const nome = e.cliente && e.cliente.nome ? `${esc(e.cliente.nome)}, recebemos` : 'Recebemos';
    const proximo = paga ? 'O pagamento entrou e enviámos-lhe um email com o resumo.'
      : mb ? 'Falta pagar: use a referência Multibanco abaixo, num multibanco ou na app do seu banco. Quando o pagamento entrar, recebe a confirmação por email.'
        : 'Assim que o pagamento entrar, recebe a confirmação por email.';
    const validade = mb && mb.validade ? new Date(mb.validade * 1000).toLocaleDateString('pt-PT', { timeZone: 'Europe/Lisbon', day: 'numeric', month: 'long' }) : '';
    // a referência como nos multibancos e no email: 123 456 789
    const referencia = mb ? String(mb.referencia).replace(/\s/g, '').replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3') : '';
    const caixaMB = mb ? `<dl class="obrigado__multibanco"><div><dt>Entidade</dt><dd>${esc(mb.entidade)}</dd></div><div><dt>Referência</dt><dd>${esc(referencia)}</dd></div><div><dt>Valor</dt><dd>${euro(e.total_cents)}</dd></div>${validade ? `<div><dt>Pagar até</dt><dd>${esc(validade)}</dd></div>` : ''}</dl>` : '';
    const linhas = (e.linhas || []).map((l) => `<li><span><strong>${esc(l.nome)}</strong>${(l.resumo || []).filter((x) => !x.startsWith('Nota')).map((x) => `<small>${esc(x)}</small>`).join('')}<small>${l.qtd} ${l.qtd === 1 ? 'unidade' : 'unidades'}</small></span><b>${euro(l.total_cents)}</b></li>`).join('');
    corpo.innerHTML = `<p>${nome} a sua encomenda ${numero}.</p><p>${proximo}</p>${caixaMB}${espreita}`
      + `<div class="obrigado__resumo"><ul class="obrigado__linhas" role="list">${linhas}</ul>`
      + `<dl class="obrigado__totais"><div><dt>Subtotal</dt><dd>${euro(e.subtotal_cents)}</dd></div><div><dt>Portes</dt><dd>${e.portes_cents ? euro(e.portes_cents) : 'Grátis'}</dd></div><div class="obrigado__total"><dt>Total</dt><dd>${euro(e.total_cents)}</dd></div></dl></div>`;
  };
  let ultimo = '';
  const ver = (tentativa) => {
    fetch(`${API}/encomenda?${pedido}`).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((e) => {
      const marca = e.estado + (e.multibanco ? ':mb' : '');
      if (marca !== ultimo) { ultimo = marca; desenhar(e); }
      // o webhook da Stripe chega em segundos: enquanto não chega, pergunta-se outra vez, umas poucas vezes
      if (e.estado === 'pendente' && !e.multibanco && tentativa < 8) setTimeout(() => ver(tentativa + 1), 2500 + tentativa * 1000);
    }).catch((st) => {
      if (ultimo) return;   // já se mostrou a encomenda: fica como está
      // não existe (um endereço inventado, ou de outra encomenda): não diz que recebeu nada, e o carrinho fica
      if (st === 404) { sem('A sua encomenda', '<p>Não encontrámos esta encomenda. Se acabou de encomendar, tem o resumo no seu email.</p>'); return; }
      // sem rede: vinda da Stripe, só se chega aqui depois de pagar
      if (sessao) feita();
      sem('Obrigada pela sua encomenda!', simples(id));
    });
  };
  // aberta à mão (sem encomenda no endereço), não diz que recebeu nada
  if (!pedido) sem('A sua encomenda', '<p>Aqui aparece a sua encomenda logo depois de a fazer. Se já encomendou, tem o resumo no seu email.</p>');
  else ver(0);
  titulo.focus({ preventScroll: true });
}

// ── os separadores da loja: mudam no sítio, sem voltar ao topo ──
function ligarLoja() {
  const loja = $('[data-loja]');
  if (!loja) return;
  // no telemóvel, a fila das categorias desliza: a escolhida fica ao meio, à vista (o «Batismo» do menu é a última)
  const fila = $('[data-pastilhas]', loja);
  const mostrarEscolhida = () => {
    const a = $('[aria-current="page"]', fila);
    if (a && fila.scrollWidth > fila.clientWidth) fila.scrollLeft += a.getBoundingClientRect().left - fila.getBoundingClientRect().left - (fila.clientWidth - a.offsetWidth) / 2;
  };
  mostrarEscolhida();
  const trocar = async (href, empurrar = true) => {
    const painel = $('[data-painel]', loja);
    painel.setAttribute('aria-busy', 'true');
    try {
      const r = await fetch(href);
      if (!r.ok) throw new Error();
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      painel.replaceWith($('[data-painel]', doc));
      for (const a of $$('[data-separador]', loja)) { if (new URL(a.href).pathname === new URL(href, location.href).pathname) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
      // o menu do cabeçalho e o do telemóvel: as marcas da página nova (em /loja/batismo/ é «Batismo», nas outras «Loja»)
      for (const s of ['.topo__nav a', '.menu__nav a']) {
        const novas = $$(s, doc);
        $$(s).forEach((a, i) => { const c = novas[i]?.getAttribute('aria-current'); if (c) a.setAttribute('aria-current', c); else a.removeAttribute('aria-current'); });
      }
      mostrarEscolhida();
      document.title = doc.title;
      if (empurrar) history.pushState({ loja: true }, '', href);
    } catch { location.href = href; }
  };
  loja.addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-separador]');
    if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    ev.preventDefault();
    trocar(a.href);
  });
  addEventListener('popstate', () => { if (location.pathname.includes('/loja/')) trocar(location.href, false); });
}

// ── a galeria da ficha ──
function ligarGaleria() {
  const g = $('[data-galeria]');
  if (!g) return;
  const fotos = $('[data-galeria-fotos]', g);
  const minis = $$('[data-miniatura]', g);
  if (!minis.length) return;
  minis.forEach((m, i) => m.addEventListener('click', (ev) => { ev.preventDefault(); fotos.scrollTo({ left: i * fotos.clientWidth, behavior: 'smooth' }); }));
  fotos.addEventListener('scroll', () => {
    const i = Math.round(fotos.scrollLeft / fotos.clientWidth);
    minis.forEach((m, j) => m.setAttribute('aria-current', String(i === j)));
  }, { passive: true });
}

// ── cabeçalho e menu ──
function ligarTopo() {
  const topo = $('[data-topo]');
  const marcar = () => topo?.setAttribute('data-sombra', scrollY > 8 ? '1' : '0');
  addEventListener('scroll', marcar, { passive: true }); marcar();
  // o menu do telemóvel ocupa o ecrã todo: enquanto está aberto, a página por trás não se mexe nem recebe o foco
  const botao = $('[data-menu-botao]');
  const menu = $('[data-menu]');
  const porTras = [$('main'), $('.rodape'), $('[data-chat]')].filter(Boolean);
  const mudarMenu = (abrir, { foco = true } = {}) => {
    if (!botao || !menu || menu.hidden === !abrir) return;
    menu.hidden = !abrir;
    botao.setAttribute('aria-expanded', String(abrir));
    botao.setAttribute('aria-label', abrir ? 'Fechar o menu' : 'Abrir o menu');
    topo?.toggleAttribute('data-menu-aberto', abrir);
    document.documentElement.classList.toggle('menu-aberto', abrir);
    for (const el of porTras) el.inert = abrir;
    if (abrir) menu.scrollTop = 0;
    if (foco) (abrir ? $('a', menu) : botao)?.focus({ preventScroll: true });
  };
  botao?.addEventListener('click', () => mudarMenu(menu.hidden));
  addEventListener('keydown', (ev) => { if (ev.key === 'Escape') mudarMenu(false); });
  // a página onde já se está: só fecha o menu
  menu?.addEventListener('click', (ev) => { if (ev.target.closest('a[aria-current="page"]')) { ev.preventDefault(); mudarMenu(false); } });
  // a rodar o telemóvel ou a alargar a janela até ao menu do computador
  matchMedia('(min-width: 900px)').addEventListener('change', (m) => { if (m.matches) mudarMenu(false, { foco: false }); });
  // voltar atrás para uma página guardada (bfcache) com o menu aberto
  addEventListener('pageshow', (ev) => { if (ev.persisted) mudarMenu(false, { foco: false }); });
  for (const b of $$('[data-abrir-carrinho]')) b.addEventListener('click', abrirGaveta);
  const g = $('[data-gaveta]');
  if (g) {
    $('[data-fechar-gaveta]').addEventListener('click', () => g.close());
    g.addEventListener('click', (ev) => { if (ev.target === g) g.close(); });
    ligarEdicao(g);
  }
  const pag = $('[data-carrinho-pagina]');
  if (pag) ligarEdicao(pag);
}

// ── o chat: o botão do canto abre e fecha o cartão com o WhatsApp e o Instagram (layout.mjs → chat) ──
function ligarChat() {
  const chat = $('[data-chat]');
  if (!chat) return;
  const botao = $('[data-chat-botao]', chat);
  const cartao = $('[data-chat-cartao]', chat);
  // abrir não mexe no foco (o cartão vem logo a seguir ao botão: o Tab entra nele); fechar com o foco lá dentro
  // devolve-o ao botão
  const mudar = (abrir) => {
    if (cartao.hidden === !abrir) return;
    const dentro = cartao.contains(document.activeElement);
    cartao.hidden = !abrir;
    botao.setAttribute('aria-expanded', String(abrir));
    if (!abrir && dentro) botao.focus({ preventScroll: true });
  };
  botao.addEventListener('click', () => mudar(cartao.hidden));
  // fecha ao tocar fora dele, com o Esc, ao seguir uma das ligações e ao voltar atrás para a página guardada (bfcache)
  document.addEventListener('pointerdown', (ev) => { if (!chat.contains(ev.target)) mudar(false); });
  addEventListener('keydown', (ev) => { if (ev.key === 'Escape') mudar(false); });
  cartao.addEventListener('click', (ev) => { if (ev.target.closest('a')) mudar(false); });
  addEventListener('pageshow', (ev) => { if (ev.persisted) mudar(false); });
  chat.hidden = false;
}

ligarTopo();
ligarChat();
atualizarConta();
ligarLoja();
ligarGaleria();
ligarFicha();
ligarConjunto();
limitarDatas();
if ($('[data-finalizar]')) ligarFinalizar(desenharCarrinhos());
ligarObrigado();
if ($('[data-carrinho-pagina]')) desenharCarrinhos();
addEventListener('storage', (ev) => { if (ev.key === CHAVE) { atualizarConta(); if ($('[data-gaveta]')?.open || $('[data-carrinho-pagina]')) desenharCarrinhos(); } });

/* ——— assinatura-r-digital 1.5.0: vem de ~/Websites/_ferramentas/assinatura-r-digital; atualiza-se com o instalar.mjs de lá ——— */
/* No iPhone, por trás da barra do Safari vê-se a página até ao fundo do ecrã; por baixo do fim dela, só a cor de fundo da página: a faixa parecia cortada.
   Ao chegar devagar, o fundo da página passa a ser o da faixa, e a cor de sempre fica por cima dele, numa imagem lisa: à vista não muda nada, e por baixo
   da faixa a cor segue. Mas o Safari mostra o fundo em tudo o que ainda não pintou, e mudá-lo obriga-o a pintar tudo: num impulso, o ecrã ficava escuro 0,1 s.
   Por isso, num impulso até ao fim, e com a página parada nele, a cor vem de uma tira fixa de 12 px, que o Safari estica até ao fundo do ecrã.
   Nos outros programas do iPhone, e com ele deitado, em que os lados também mostram o fundo, há só a tira, que entra quando a faixa a tapa. Por baixo da
   faixa vai mais um bocado da mesma cor, que só se vê no ressalto. Num rodapé em cartão não faz nada.
   Em todos os aparelhos, o <html> tem a classe assinatura-rd-rodape enquanto o rodapé está no ecrã, e assinatura-rd-vista enquanto está a faixa: com a
   primeira sai a barra de compra, com a segunda desviam-se os botões. O ponto e vírgula do princípio separa-o do que o site tiver antes. */
;(function () {
  var html = document.documentElement, body = document.body, faixa = document.querySelector('.assinatura-rd'), rodape, safari, tira, cauda, cimo, pagina = '', escrito, fechada = false, posta = false, dentro = false,
    suja = false, olhou = -1e3, prazo = 0, vez, desce = false, calmo = true, pressa = 0, sobe = 0, toques, andou, dedo, passos = [[0, 0]], seguidas = 0, impulso = 0, partida = 0, tocou = 0, entrada = 0, vem, calma,
    capa, menu, corDoMenu, atento, quadro, espera;
  if (!faixa || !window.IntersectionObserver) return;
  rodape = faixa.closest('footer') || faixa;
  function diz(quem, classe) { new IntersectionObserver(function (es) { html.classList.toggle(classe, es[es.length - 1].isIntersecting); }).observe(quem); }
  diz(faixa, 'assinatura-rd-vista');
  if (!window.CSS || !CSS.supports('-webkit-touch-callout', 'none')) return diz(rodape, 'assinatura-rd-rodape'); // no iPhone é o ver() que a põe
  safari = /iPhone.+Version\/(2[6-9]|[3-9]\d)\./.test(navigator.userAgent); // o Safari com a barra por cima da página: desde o iOS 26
  // a cor de um elemento tal como se vê: o véu dele por cima do que tiver atrás
  function cor(e) {
    var soma = [0, 0, 0], falta = 1, c, n, k, i;
    for (; falta > .001; e = e && e.parentElement) {
      c = e === body && pagina || (e ? getComputedStyle(e).backgroundColor : 'rgb(255, 255, 255)');
      n = (c.match(/[\d.]+(?:e-?\d+)?/g) || []).map(Number); k = /^rgb/.test(c) ? 1 : /^color\(srgb /.test(c) ? 255 : 0;
      if (!k || n.length < 3) return '';
      if (n.length < 4) n[3] = 1;
      for (i = 0; i < 3; i++) soma[i] += n[i] * k * n[3] * falta;
      falta *= 1 - n[3];
    }
    return 'rgb(' + soma.map(Math.round).join(', ') + ')';
  }
  // o que está preso a uma altura do ecrã, de lado a lado: é a meio dela que o Safari lê
  function largo(e) { return e.offsetWidth >= innerWidth * .9; }
  function preso(e) { return largo(e) && /fixed|sticky/.test(getComputedStyle(e).position); }
  function presoEm(y) { for (var e = document.elementFromPoint(innerWidth / 2, y); e; e = e.parentElement) if (e !== tira && preso(e)) return e; }
  // A faixa da hora é ele que a pinta, com a cor do que estiver preso no cimo. Mas se essa cor for meio transparente, ou se houver desfoque, entra nela a do
  // fundo da página: enquanto essa for a da faixa, uma peça que não se vê, por cima do cabeçalho, dá-lhe a cor que lá estava. Por baixo de um menu aberto, não.
  // Num cabeçalho sem cor nenhuma ele não a pinta (vê-se a página a passar), e a peça não entra
  function doCimo() {
    var e = document.elementFromPoint(innerWidth / 2, 4), z = 'auto', turva, c, s;
    if (!presoEm(4)) e = [].find.call(document.querySelectorAll('header'), function (h) { var r = h.getBoundingClientRect(); return preso(h) && r.top < 4 && r.bottom > 4; }); // não se deixa tocar
    for (;; e = e.parentElement) {
      if (!e || e === body) return;
      s = getComputedStyle(e);
      if ((s.backdropFilter || s.webkitBackdropFilter || 'none') !== 'none') turva = true;
      else if (!c && largo(e) && !/, 0\)$/.test(s.backgroundColor)) c = e;
      if ((turva || c) && preso(e)) break;
    }
    if (!turva && /^rgb\(/.test(getComputedStyle(c).backgroundColor)) return;
    cimo.style.backgroundColor = cor(turva ? body : c);
    for (; e; e = e.parentElement) if ((s = getComputedStyle(e).zIndex) !== 'auto') z = s;
    cimo.style.zIndex = z; cimo.style.display = 'block';
  }
  // Por baixo do fim da página o Safari mostra a cor do <body> por cima da do <html>, e às imagens não liga: por isso a cor de sempre passa a imagem, no
  // <html>, que fica atrás de tudo
  function fundo(c) {
    var i = getComputedStyle(html).backgroundImage, d = c && cor(body), h = html.style, b = body.style;
    if (!c === !pagina || c && !d) return;
    cimo.style.display = 'none';
    if (c) { doCimo(); escrito = [h.backgroundColor, h.backgroundImage, b.backgroundColor]; }
    pagina = d;
    h.backgroundColor = c || escrito[0]; b.backgroundColor = c ? 'transparent' : escrito[2];
    h.backgroundImage = c ? (i === 'none' ? '' : i + ', ') + 'linear-gradient(' + d + ', ' + d + ')' : escrito[1];
  }
  // A tira entra na página e sai dela (display), e não só da vista: o Safari só torna a ler o que está fixo na borda de baixo quando uma peça fixa entra ou sai
  function por(c) {
    tira.style.display = 'none';
    if (!c) return;
    tira.getBoundingClientRect(); tira.style.backgroundColor = c; tira.style.display = 'block';
  }
  function presa() { return !!presoEm(innerHeight - 4); }
  // Uma barra de compra ou um aviso que saem a deslizar continuam a existir, e o Safari guardava a cor deles por trás da barra dele. Com o sítio livre, e fora
  // do ressalto (onde não lê), a tira entra um instante com a cor do que lá está a passar e sai: ele larga a cor, e torna a ver-se a página. Se ela for a
  // caminho do fim num impulso, espera: a tira vai entrar para ficar, e faz o mesmo
  function larga() {
    cancelAnimationFrame(vez); if (!posta) por(''); prazo = performance.now() + 2000;
    vez = requestAnimationFrame(function tenta() {
      if (!dentro || posta) return;
      if (presa() || pressa > 4 && entrada < 1 / 0 || scrollY > html.scrollHeight - innerHeight + .5) { if (performance.now() < prazo) vez = requestAnimationFrame(tenta); return; }
      por(cor([faixa, rodape].filter(function (e) { return e.getBoundingClientRect().top < innerHeight + 30; })[0] || body));
      vez = requestAnimationFrame(function () { if (posta) return; por(''); suja = presa(); if (suja) vez = requestAnimationFrame(tenta); });
    });
  }
  // De pé, no Safari, de onde vem a cor: 1 do fundo da página, 2 da tira, 0 de lado nenhum. Até 4 px por ms é o fundo, que só muda com o rodapé a entrar (ou
  // um pouco antes, se ele for baixo): o que aparece por pintar enquanto o Safari pinta tudo outra vez já é o rodapé, e não a página clara
  function sitio(falta, vista, ressalta) {
    var ja = posta ? 2 : pagina ? 1 : 0, livre = scrollY > 0 || !scrollY && (calmo || desce); // em cima, ao puxar a página para baixo, também se vê o fundo
    if (ressalta) return ja || 1; // aqui o Safari não lê a tira: não se troca nada
    if (calmo) return falta > 160 ? 0 : falta > 1 && livre ? 1 : 2;
    if (desce) return ja || (pressa > 4 ? performance.now() > entrada ? 2 : 0 : vista || falta < pressa * 150 + 130 ? 1 : 0);
    // a subir devagar, já é o fundo; num impulso, é a tira até o fim da página sair de trás da barra
    return !ja || falta > 160 ? 0 : livre && sobe < (posta ? .5 : 2) ? 1 : falta < 120 ? 2 : 0;
  }
  function ver() {
    var f = faixa.getBoundingClientRect(), topo = rodape.getBoundingClientRect().top, alto = html.scrollHeight, dePe = safari && innerHeight > innerWidth, t = performance.now(), tapada = f.top <= innerHeight - 11.5, c,
      fecha = f.bottom + scrollY >= alto - 1 && f.width >= html.clientWidth - 1, // a faixa tem de fechar a página, de lado a lado
      lugar = !fecha ? 0 : dePe ? sitio(f.bottom - innerHeight, topo - pressa * 40 < innerHeight, scrollY > alto - innerHeight + .5) : tapada ? 2 : 0, quer = lugar > 1,
      entra = dePe && quer || topo - pressa * 120 < innerHeight && (dentro || !dePe || pressa <= 4 || entrada === 1 / 0); // com a tira a caminho, é quando ela entrar
    if (safari && !suja && (entra !== dentro || t - olhou > 250)) { olhou = t; suja = presa(); }
    if (entra !== dentro) { // já, e não quando o observador avisar: a barra de compra tem de largar o sítio antes de o Safari ler
      html.classList.toggle('assinatura-rd-rodape', dentro = entra);
      if (suja && entra) larga();
    }
    c = fecha ? cor(faixa) : '';
    fundo(lugar === 1 ? c : '');
    if (fecha !== fechada || quer !== posta) { cauda.style.color = c; cauda.style.display = c ? 'block' : 'none'; } // a cauda está sempre posta: a meio de um impulso, o Safari já não a mostrava a tempo
    fechada = fecha;
    if (quer === posta) return;
    posta = quer; por(quer ? c : '');
    if (safari && !quer) { suja = presa(); if (suja && dentro) larga(); }
  }
  function peca(nome, onde) { var e = document.createElement('i'); e.className = 'assinatura-rd__' + nome; e.setAttribute('aria-hidden', 'true'); e.style.display = 'none'; return onde.appendChild(e); }
  tira = peca('tira', faixa); cauda = peca('cauda', faixa); cimo = peca('cimo', body);
  new IntersectionObserver(ver, { threshold: [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1] }).observe(rodape);
  addEventListener('resize', ver);
  // Num impulso forte, o Safari só diz por onde vai a página de 100 em 100 ms, ou menos vezes ainda: a primeira notícia já vinha do fim. Por isso conta-se com a
  // pressa e faz-se a conta às horas: um impulso a tantos px por ms ainda anda 499 vezes isso, sempre a abrandar. A tira entra com o rodapé, mas nunca mais de
  // 0,2 s nem menos de 0,11 s antes de a página chegar ao fim. Se afinal ela parar antes, volta tudo atrás; acabado de largar o dedo espera-se mais, que com o
  // telemóvel ocupado ela pode demorar a mexer-se
  function corre(v, largou) {
    var t = performance.now(), x, fim;
    function hora(d) { return d <= 0 ? t : d < x ? t + Math.log(x / (x - d)) * 499 : 1 / 0; } // a que horas já terá andado d px
    calmo = false; pressa = Math.max(0, Math.min(v, 12)); sobe = Math.max(0, -v); x = pressa * 499; fim = hora(faixa.getBoundingClientRect().bottom - innerHeight);
    entrada = Math.max(fim - 200, Math.min(fim - 110, hora(rodape.getBoundingClientRect().top - innerHeight)));
    ver(); clearTimeout(vem); clearTimeout(calma);
    if (entrada > t && entrada < t + 300) vem = setTimeout(ver, entrada - t + 5); // mais do que isto sem notícias é a página que ainda não arrancou
    calma = setTimeout(function () { clearTimeout(vem); calmo = true; pressa = sobe = 0; ver(); }, Math.abs(v) > 1 ? largou ? 1000 : 400 : 200);
  }
  // Sem dedo há pouco tempo, é a própria página que anda: ao deslizar, com um link do menu, avisa a cada desenho; um salto de uma vez só não tem pressa.
  // A pressa mede-se em 60 ms, ou na última notícia se vier de mais longe: entre duas seguidas, um atraso do telemóvel fazia-a parecer metade, ou o dobro.
  // Depois de um impulso do dedo há uma conta mais segura, que não depende das horas: por cada 499 px andados perdeu 1 px por ms. Vale a maior das duas
  addEventListener('scroll', function () {
    var t = performance.now(), u = passos[passos.length - 1], d = scrollY - u[1], w = impulso - (scrollY - partida) / 499, a, v;
    passos = passos.filter(function (x) { return x === u || t - x[0] < 60 && (u[1] - x[1]) * d > 0; }).concat([[t, scrollY]]);
    a = passos[0]; v = (scrollY - a[1]) / Math.max(16, Math.min(t - a[0], calmo ? 100 : 400)); // parada, não se sabe quando arrancou
    if (d && !toques && u[1] >= 0 && u[1] <= html.scrollHeight - innerHeight) desce = d > 0; // o regresso de um ressalto não conta
    if (!toques && t - Math.max(u[0], tocou) > 1500) dedo = false;
    seguidas = t - u[0] < 40 ? seguidas + 1 : 0;
    if (d && (dedo || seguidas > 1)) corre(w * impulso > 0 && w / v > 1 ? w : v); else ver();
  }, { passive: true });
  if (safari) ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (nome, i) {
    addEventListener(nome, function (e) {
      var y = i < 2 ? e.touches[0].clientY : 0, d, a; // o clientY, que é a posição do dedo no ecrã: o pageY e o screenY andam com a página
      if (i < 1) { toques = []; andou = false; dedo = true; impulso = 0; }
      if (i < 2) {
        toques = (toques || []).concat([[e.timeStamp, y]]).slice(-6); d = toques[0][1] - y;
        if (Math.abs(d) <= 10) return; // um dedo a tremer
        andou = true; desce = d > 0;
      }
      a = (toques || []).filter(function (x) { return e.timeStamp - x[0] < 100; }); if (i > 1) toques = null; tocou = performance.now(); partida = scrollY;
      dedo = i < 2 || i < 3 && andou; // um toque num link não é impulso: o salto que se segue é da própria página
      impulso = dedo && a[1] ? (a[0][1] - a[a.length - 1][1]) / Math.max(16, e.timeStamp - a[0][0]) : 0;
      if (andou) corre(impulso, i > 1);
    }, { passive: true });
  });
  // Um menu que vai de cima a baixo do ecrã fica com a cor que o Safari já tiver para a borda de baixo, em vez de lhe dar a dele: aberto no fim da página, ficava
  // por baixo dele uma barra da cor da faixa. E se só mudar de sítio ou de opacidade, sem entrar na página nem sair dela, o Safari nem torna a ler. Por isso,
  // depois de cada toque olha-se para a borda e, no desenho em que o menu lá chega, entra por cima dele uma peça da cor dele, que não se vê nem se deixa tocar:
  // a essa o Safari lê-a sempre. Quando o menu já não se vê, a peça sai, e ele torna a ler o que lá estava.
  // O visto() diz se um menu chega à borda, a meio dela, e se tem mais do que tanto de opacidade. O elementFromPoint não chega para isso: num <dialog>, também dá
  // com o véu que ele põe à volta, e não dá com um menu que, ao fechar, já não se deixa tocar
  function visto(e, tanto) {
    var r = e.getBoundingClientRect(), s = getComputedStyle(e), x = innerWidth / 2, y = innerHeight - 4;
    if (r.left > x || r.right < x || r.top > y || r.bottom < y || s.visibility !== 'visible') return;
    if (s.clipPath !== 'none' && s.pointerEvents !== 'none' && !e.contains(document.elementFromPoint(x, y))) return; // um que se feche em círculo larga a borda antes de sair
    for (y = 1; e; e = e.parentElement) y *= getComputedStyle(e).opacity;
    return y > tanto;
  }
  function alto(e) { return e.offsetHeight > innerHeight * .8; }
  function tapa() {
    for (var e = document.elementFromPoint(innerWidth / 2, innerHeight - 4), c, s; e; e = e.parentElement) {
      s = getComputedStyle(e);
      if (!c && e.offsetWidth > innerWidth / 2 && /^rgb\(|^color\([^/]+$|[,/] 0?\.9\d*\)$/.test(s.backgroundColor)) c = e; // um véu, que deixa ver a página, não conta
      // preso ao ecrã, ou pendurado de um cabeçalho que o está; uma secção que pare a meio da página (sticky, da altura do ecrã) não é um menu
      if (c && (s.position === 'fixed' || s.position === 'sticky' && !alto(e) && alto(c))) return (alto(e) || alto(c)) && visto(c, .5) && { menu: c, cor: cor(c) };
    }
  }
  // Por cima de um <dialog> só fica o que está dentro dele (um popover também ficaria, mas o Safari não o lê). O estilo vai aqui, para o do menu não lhe chegar
  function cobre(c) {
    corDoMenu = c;
    if (capa) capa.remove();
    if (!c) return;
    capa = peca('capa', menu.closest('dialog') || body);
    capa.style.cssText = ['all:initial', 'position:fixed', 'inset:auto 0 0', 'z-index:2147483647', 'height:12px', 'pointer-events:none', '-webkit-background-clip:text', 'background-clip:text', 'background-color:' + c, ''].join('!important;');
  }
  function olha() {
    var t = tapa();
    if (t && t.cor) { if (t.menu !== menu || t.cor !== corDoMenu) { menu = t.menu; cobre(t.cor); } } else if (menu && !visto(menu, .05)) { menu = null; cobre(''); }
    clearTimeout(espera); cancelAnimationFrame(quadro);
    if (performance.now() < atento) quadro = requestAnimationFrame(olha); else if (menu) espera = setTimeout(olha, 150); // com ele aberto, para o caso de se fechar sem um toque
  }
  if (safari) addEventListener('click', function () { atento = performance.now() + 1500; cancelAnimationFrame(quadro); quadro = requestAnimationFrame(olha); }, true);
  // acabou de sair o que estava fixo por cima: o Safari tem de tornar a ler
  addEventListener('transitionend', function (e) {
    var q = e.target;
    if (q.nodeType !== 1 || getComputedStyle(q).position !== 'fixed') return;
    if (posta) por(cor(faixa));
    else if (safari && q.offsetWidth >= innerWidth * .9 && q.getBoundingClientRect().top > innerHeight / 2) { suja = true; larga(); }
  });
})();
/* ——— fim da assinatura-r-digital ——— */
