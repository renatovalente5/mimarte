/* A VALIDAÇÃO DO /checkout (docs/ENCOMENDAS.md, §2).
 *
 * O site manda só o que a pessoa escolheu (o produto, as escolhas, o nome, a data, as notas e a quantidade de cada
 * linha), o país, o meio de pagamento, os dados do cliente e o total que mostrou. O Worker refaz TUDO do seu lado com o
 * catálogo publicado, e as contas são as do site: `src/lib/regras.mjs`, importado e nunca copiado, a mesma função para
 * o browser e para o servidor. Nunca se cobra o que o browser diz. O total que o site mostrou compara-se no index.js.
 *
 * Tudo em CÊNTIMOS INTEIROS.
 *
 * As frases das recusas vão tal e qual para o site, em português de Portugal, com o `campo` que o formulário conhece
 * (zona, pagamento, nome, email, telefone, nif, morada, codigoPostal, localidade) ou, numa linha do carrinho, o campo da
 * escolha (tecido, texto, data…) e a posição da linha (`linha`, a contar do 0). */

import { linhaDoCarrinho, portesDe, opcoesDe, valoresEscolhidos, pedeEscolha, pedeTexto, compravel } from '../../src/lib/regras.mjs';
import { eObjecto } from './catalogo.js';
import { cortar } from './encomenda.js';

export const MAX_LINHAS = 30;
export const MAX_NOME = 120;
export const MAX_MORADA = 200;
export const MAX_LOCALIDADE = 80;
export const MAX_EMAIL = 160;

/* Os ids de `loja.pagamentos` do catálogo → o meio na Stripe (payment_method_types). */
export const METODO_STRIPE = Object.freeze({ mbway: 'mb_way', multibanco: 'multibanco', cartao: 'card' });

const temProprio = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* ---------------------------------------------------------------- a data de Lisboa
   O Worker corre em UTC; «hoje» para a data do batismo é o dia de Lisboa. Faz-se à mão, sem o Intl (custa ~10 ms de
   CPU a frio). A regra é a da UE: hora de verão (UTC+1) da 01:00 UTC do último domingo de março à 01:00 UTC do último
   domingo de outubro. */
const HORA = 3600 * 1000;
const DIA = 24 * HORA;
function ultimoDomingo(ano, mes) {   // mes de 0 a 11 → a meia-noite UTC do último domingo
  const ultimoDia = Date.UTC(ano, mes + 1, 0);
  return ultimoDia - new Date(ultimoDia).getUTCDay() * DIA;
}
export function horaDeLisboa(d = new Date()) {
  const ms = d instanceof Date ? d.getTime() : new Date(d).getTime();
  const ano = new Date(ms).getUTCFullYear();
  const verao = ms >= ultimoDomingo(ano, 2) + HORA && ms < ultimoDomingo(ano, 9) + HORA;
  return new Date(ms + (verao ? HORA : 0));
}
export const hojeLisboa = (d = new Date()) => horaDeLisboa(d).toISOString().slice(0, 10);

/* ---------------------------------------------------------------- os textos do cliente */

const ZWNJ = String.fromCodePoint(0x200c);
const ZWJ = String.fromCodePoint(0x200d);
const soJuntores = (s) => [...s].every((c) => c === ZWNJ || c === ZWJ || /\s/.test(c));

/* Limpa um texto do cliente: os caracteres de controlo passam a espaço e os de formatação (espaços de largura zero,
   marcas de direção, BOM) saem, ficando só os juntores dos emojis; junta os espaços (com `linhas`, guarda as mudanças
   de linha, com uma linha em branco seguida no máximo: as notas do painel); um texto só de juntores fica vazio. Só texto
   (ou um número): o resto fica vazio. Sem `max` não corta (as regras do site medem e recusam). */
export function limpar(v, max = Infinity, { linhas = false } = {}) {
  if (typeof v !== 'string' && typeof v !== 'number') v = '';
  let s = String(v)
    .replace(/\r\n?/g, '\n')
    .replace(/\p{Cc}/gu, (c) => (linhas && c === '\n' ? c : ' '))
    .replace(/\p{Cf}/gu, (c) => (c === ZWNJ || c === ZWJ ? c : ''));
  s = linhas ? s.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  s = s.trim();
  if (soJuntores(s)) return '';
  return cortar(s, max).trim();
}

/* ---------------------------------------------------------------- os dados que se conferem */

export const RE_EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
export const emailValido = (v) => typeof v === 'string' && v.length <= MAX_EMAIL && RE_EMAIL.test(v);

/* O NIF português: 9 algarismos, o primeiro de 1 a 9, e o último é o de controlo (módulo 11). */
export function nifValido(nif) {
  const s = String(nif ?? '').replace(/\s/g, '');
  if (!/^[1-9][0-9]{8}$/.test(s)) return false;
  let soma = 0;
  for (let i = 0; i < 8; i++) soma += Number(s[i]) * (9 - i);
  const resto = soma % 11;
  return (resto < 2 ? 0 : 11 - resto) === Number(s[8]);
}

/* De 9 a 15 algarismos, e só algarismos, «+» e espaços. */
export const telefoneValido = (t) => {
  const s = String(t ?? '');
  const d = s.replace(/\D/g, '');
  return /^[+\d ]+$/.test(s) && d.length >= 9 && d.length <= 15;
};

/* ---------------------------------------------------------------- as recusas */

/* Um pedido recusado: a frase vai tal e qual para o site; `campo` diz o campo do formulário (ou da escolha) a
   marcar, e `linha` a linha do carrinho. */
export class ErroDoPedido extends Error {
  constructor(mensagem, campo = null, linha = null) {
    super(mensagem);
    this.name = 'ErroDoPedido';
    this.campo = campo;
    this.linha = linha;
    this.status = 400;
  }

  get corpo() {
    return { erro: this.message, ...(this.campo ? { campo: this.campo } : {}), ...(Number.isInteger(this.linha) ? { linha: this.linha } : {}) };
  }
}

/* ---------------------------------------------------------------- as linhas do carrinho */

const ESCOLHAS_DA_LINHA = ['tecido', 'detalhes', 'linha', 'laco', 'renda'];
const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/* Uma data «aaaa-mm-dd» que existe no calendário. */
function dataExiste(s) {
  const m = RE_DATA.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/* A escolha como se guarda: só o que o produto pede, com o texto limpo. */
function escolhaDe(p, l) {
  const opcoes = {};
  for (const o of opcoesDe(p)) {
    const bruto = eObjecto(l.opcoes) ? l.opcoes[o.id] : undefined;
    opcoes[o.id] = o.varias ? valoresEscolhidos(o, bruto) ?? [] : Number(bruto ?? 0);   // uma lista que não serve fica vazia: as regras recusam-na
  }
  const e = { opcoes };
  for (const id of ESCOLHAS_DA_LINHA) e[id] = pedeEscolha(p, id, opcoes) && typeof l[id] === 'string' ? l[id].trim() : '';
  const pers = eObjecto(p.personalizacao) && pedeTexto(p, opcoes) ? p.personalizacao : null;
  e.texto = pers ? limpar(l.texto) : '';
  e.data = pers && pers.data ? String(l.data ?? '').trim() : '';
  e.notas = limpar(l.notas);
  return e;
}

/* Uma linha do carrinho, conferida e recalculada com as regras do site. Lança ErroDoPedido com a posição da linha. */
function validarLinha(catalogo, l, i, hoje) {
  const recusa = (mensagem, campo = null) => new ErroDoPedido(mensagem, campo, i);
  if (!eObjecto(l)) throw recusa('Pedido inválido.');
  const slug = typeof l.slug === 'string' ? l.slug : '';
  const p = slug && temProprio(catalogo.produtos, slug) ? catalogo.produtos[slug] : null;
  if (!compravel(p)) throw recusa('Este produto não se compra no site.');
  if (typeof l.qtd !== 'number') throw recusa('Quantidade inválida.', 'qtd');

  const escolha = escolhaDe(p, l);
  const r = linhaDoCarrinho(p, { ...escolha, qtd: l.qtd }, catalogo);
  if (!r.ok) throw recusa(r.erro, r.campo || (r.erro === 'Quantidade inválida.' ? 'qtd' : null));
  if (escolha.data) {
    if (!dataExiste(escolha.data)) throw recusa('Escolha a data do batismo.', 'data');
    if (escolha.data < hoje) throw recusa('A data do batismo já passou.', 'data');
  }
  // O resumo vê-se na página «obrigado»: as notas do cliente ficam só em `escolha.notas`.
  const publico = linhaDoCarrinho(p, { ...escolha, notas: '', qtd: l.qtd }, catalogo);
  const nome = typeof p.nome === 'string' && p.nome.trim() ? p.nome.trim() : slug;
  return { slug, nome, qtd: r.qtd, escolha, resumo: publico.resumo, unitario_cents: r.unitario, total_cents: r.total };
}

/* ---------------------------------------------------------------- o cliente */

const RE_CP = /^(\d{4})\s*-?\s*(\d{3})$/;          // 2735-000, 2735 000 ou 2735000 → 2735-000

/* Os dados do cliente, limpos e conferidos. Acima dos limites recusa-se em vez de cortar. O NIF fica '' quando não vem.
   O código postal não se confere por zona: os Açores e a Madeira pagam os mesmos portes. */
function validarCliente(bruto) {
  const b = eObjecto(bruto) ? bruto : {};
  const nome = limpar(b.nome);
  if (!nome) throw new ErroDoPedido('Escreva o seu nome.', 'nome');
  if (nome.length > MAX_NOME) throw new ErroDoPedido(`Escreva o nome em ${MAX_NOME} caracteres, no máximo.`, 'nome');
  const email = limpar(b.email).toLowerCase();   // sem cortar: um email comprido de mais, cortado, podia passar a ser outro
  if (!emailValido(email)) throw new ErroDoPedido('Escreva um email como nome@exemplo.pt.', 'email');
  const telefone = limpar(b.telefone);
  if (!telefoneValido(telefone)) throw new ErroDoPedido('Escreva o telemóvel com 9 algarismos.', 'telefone');
  const nif = limpar(b.nif).replace(/\s/g, '');
  if (nif && !nifValido(nif)) throw new ErroDoPedido('O NIF não está certo. Confirme-o ou deixe-o em branco.', 'nif');
  const morada = limpar(b.morada);
  if (!morada) throw new ErroDoPedido('Escreva a morada.', 'morada');
  if (morada.length > MAX_MORADA) throw new ErroDoPedido(`Escreva a morada em ${MAX_MORADA} caracteres, no máximo.`, 'morada');
  const m = RE_CP.exec(limpar(b.codigoPostal));
  if (!m) throw new ErroDoPedido('Escreva o código postal como 2735-000.', 'codigoPostal');
  const localidade = limpar(b.localidade);
  if (!localidade) throw new ErroDoPedido('Escreva a localidade.', 'localidade');
  if (localidade.length > MAX_LOCALIDADE) throw new ErroDoPedido(`Escreva a localidade em ${MAX_LOCALIDADE} caracteres, no máximo.`, 'localidade');
  return { nome, email, telefone, nif, morada, codigoPostal: `${m[1]}-${m[2]}`, localidade };
}

/* ---------------------------------------------------------------- o pedido inteiro */

const SOB_CONSULTA = 'Para este país os portes são sob consulta: envie-nos uma mensagem antes de encomendar.';

/* O pedido do /checkout, conferido e recalculado. `hoje` («aaaa-mm-dd», em Lisboa) serve para recusar um batismo que
   já passou. → { linhas, zona, portes_cents, subtotal_cents, total_cents, unidades, pagamento, metodo, cliente }. */
export function validarPedido(corpo, catalogo, { hoje = hojeLisboa() } = {}) {
  if (!eObjecto(corpo)) throw new ErroDoPedido('Pedido inválido.');
  if (!Array.isArray(corpo.linhas) || !corpo.linhas.length) throw new ErroDoPedido('O carrinho está vazio.', 'linhas');
  if (corpo.linhas.length > MAX_LINHAS) throw new ErroDoPedido(`O carrinho tem mais de ${MAX_LINHAS} peças: divida a encomenda em duas.`, 'linhas');
  const linhas = corpo.linhas.map((l, i) => validarLinha(catalogo, l, i, hoje));

  const zonas = Array.isArray(catalogo.entrega?.zonas) ? catalogo.entrega.zonas : [];
  const zona = typeof corpo.zona === 'string' ? corpo.zona : '';
  if (!zonas.some((z) => eObjecto(z) && z.id === zona)) throw new ErroDoPedido('Escolha o país de entrega.', 'zona');
  const portes = zona === 'pt' ? portesDe(catalogo, zona, linhas, catalogo.produtos) : null;
  if (portes === null) throw new ErroDoPedido(SOB_CONSULTA, 'zona');

  const meios = Array.isArray(catalogo.loja?.pagamentos) ? catalogo.loja.pagamentos : [];
  const pagamento = typeof corpo.pagamento === 'string' && meios.includes(corpo.pagamento) && temProprio(METODO_STRIPE, corpo.pagamento) ? corpo.pagamento : null;
  if (!pagamento) throw new ErroDoPedido('Escolha a forma de pagamento.', 'pagamento');

  const cliente = validarCliente(corpo.cliente);
  const subtotal = linhas.reduce((s, l) => s + l.total_cents, 0);
  return {
    linhas,
    zona,
    portes_cents: portes,
    subtotal_cents: subtotal,
    total_cents: subtotal + portes,
    unidades: linhas.reduce((s, l) => s + l.qtd, 0),
    pagamento,
    metodo: METODO_STRIPE[pagamento],
    cliente,
  };
}

