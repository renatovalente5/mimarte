/* OS EMAILS DAS ENCOMENDAS (docs/ENCOMENDAS.md, §6), pela Cloudflare (o binding EMAIL).
 *
 * Texto E HTML com os mesmos factos, curtos, em português de Portugal, por «você». Dizem só a encomenda: as peças, os
 * portes, o total, a entrega e o prazo; a livre resolução e as fotografias para aprovar, numa frase cada, sem nunca
 * empurrar a desistência; «Vendido por …, NIF …» só quando os dados da empresa existem (antes do lançamento vêm a
 * null, e o fim do email diz só «mim'arte»). Sem PDF. O NIF do cliente nunca vai nos emails ao cliente: só no da loja,
 * que fatura. As notas do cliente (escolha.notas) só vão ao da loja.
 *
 * Cada momento é uma entrada de AVISOS. Quem a chama é o webhook da Stripe (paga, porPagar, reembolsada,
 * reembolsoFalhou, pagaDepoisDeAnulada) e o painel (paga, enviada, anulada). O «falhou» e o «expirou» não mandam nada (a
 * pessoa está no site). avisar() manda e devolve o que aconteceu a cada destinatário ({ em, cliente, loja }).
 *
 * À loja (STORE_EMAIL, ou o empresa.email do catálogo) só vai o que lhe pede alguma coisa: a encomenda paga (fazer), o
 * pagamento que chega a uma anulada (devolvê-lo), o reembolso feito, e o que falhou (devolver o dinheiro de outra forma).
 * NO ENSAIO (ENSAIO = "1") a loja é SÓ o STORE_EMAIL (a caixa de testes): nunca o email verdadeiro que o catálogo
 * publicado traz.
 *
 * ENDEREÇOS: o remetente é «mim'arte» <FROM_EMAIL>; ao cliente, o «Responder para» é a loja; à loja, o cliente.
 */

import { documento, tabelaArtigos, ficha, botao, caixaMultibanco, separador, bloco, h2, p, pequeno, ligacao, esc, linhas } from './email-html.js';
import { pedirAoObjecto } from './objecto.js';
import { primeiroNome, foiPaga } from './encomenda.js';
import { horaDeLisboa } from './validar.js';
import { siteUrl } from './catalogo.js';

export const MARCA = "mim'arte";
const CONTACTO = 'Qualquer dúvida, responda a este email.';
const ASSINATURA = MARCA;
const FOTOGRAFIAS = 'As fotografias da peça seguem para a sua aprovação antes do envio.';

export const eur = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;

/* As datas na hora de Lisboa, sem o Intl (validar.js diz porquê). */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export function dataPT(iso) {
  const d = horaDeLisboa(new Date(iso));
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}
/* «13/12/2026»; aceita o texto ISO ou os segundos desde 1970. */
export function dataCurta(quando) {
  const d = horaDeLisboa(new Date(typeof quando === 'number' ? quando * 1000 : quando));
  if (Number.isNaN(d.getTime())) return '';
  const dois = (n) => String(n).padStart(2, '0');
  return `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

const logoDe = (env) => env.LOGO_URL || `${siteUrl(env)}/assets/marca/logo-email.png`;
const dominioDe = (env) => siteUrl(env).replace(/^https?:\/\//, '');

/* A caixa da loja: o STORE_EMAIL, ou o empresa.email guardado na encomenda. No ensaio, SÓ o STORE_EMAIL (a caixa de
   testes, um segredo): sem ele, nenhum email à loja, e nunca a caixa verdadeira que o catálogo publicado traz. */
export const lojaDe = (env, enc) => {
  const propria = String(env.STORE_EMAIL || '').trim();
  if (String(env.ENSAIO || '').trim() === '1') return propria;
  return propria || String((enc && enc.empresa && enc.empresa.email) || '').trim();
};
export const remetenteDe = (env) => ({ email: String(env.FROM_EMAIL || '').trim(), name: MARCA });

const METODOS = Object.freeze({ card: 'cartão', mb_way: 'MB WAY', multibanco: 'Multibanco' });
/* O meio de pagamento: o da Stripe (stripe.metodo, §4) e, sem ele, o do pedido (metodo). */
const metodoPT = (enc) => METODOS[(enc.stripe || {}).metodo] || METODOS[enc.metodo] || '—';

/* ---------------------------------------------------------------- as peças comuns */

const totais = (enc) => ({ portes: { rotulo: 'Portes', valor: enc.portes_cents ? eur(enc.portes_cents) : 'Grátis' }, total: eur(enc.total_cents) });

/* O que está em cada peça. Ao cliente, o resumo; à loja, o resumo e a nota do cliente (escolha.notas). */
const detalhesDe = (enc, { producao = false } = {}) => (enc.linhas || []).map((l) => [
  ...(Array.isArray(l.resumo) ? l.resumo : []),
  ...(producao && l.escolha && l.escolha.notas ? [`Nota do cliente: ${l.escolha.notas}`] : []),
]);

function artigosTexto(enc, { producao = false } = {}) {
  const { portes, total } = totais(enc);
  const ds = detalhesDe(enc, { producao });
  const ls = (enc.linhas || []).flatMap((l, i) => [
    `  ${l.qtd} × ${l.nome} — ${eur(l.total_cents)}`,
    ...ds[i].map((d) => `      ${String(d).replace(/\n/g, '\n        ')}`),
  ]);
  return ['PEÇAS', ...ls, `  ${portes.rotulo}: ${portes.valor}`, `  Total: ${total}`];
}

export const moradaDe = (c) => [c.morada, [c.codigoPostal, c.localidade].filter(Boolean).join(' ')].filter(Boolean).join(', ');

/* A entrega: tudo vai pelos CTT. */
const entregaFrase = (enc) => {
  const morada = moradaDe(enc.cliente || {});
  return morada ? `Envio por CTT: ${morada}.` : 'Envio por CTT.';
};

/* A peça com nome (escolha.texto) é feita à medida: não tem livre resolução. */
const temNome = (l) => Boolean(l && l.escolha && String(l.escolha.texto || '').trim());

/* A livre resolução numa frase, sem empurrar a desistência: 14 dias para o que não tem nome; as peças com nome não têm
   devolução por desistência (DL 24/2014, art. 17.º, n.º 1, al. c)). */
export function fraseDaDesistencia(enc) {
  const ls = enc.linhas || [];
  const n = ls.filter(temNome).length;
  if (n === 0) return 'Tem 14 dias, a contar da entrega, para desistir da compra.';
  if (n === ls.length) return 'As peças com nome não têm devolução por desistência.';
  return 'Tem 14 dias, a contar da entrega, para desistir das peças sem nome; as peças com nome não têm devolução por desistência.';
}

/* Quem vende, só quando os dados existem. */
function vendidoPor(enc) {
  const e = enc.empresa || {};
  return e.nome ? `Vendido por ${e.nome}${e.nif ? `, NIF ${e.nif}` : ''}.` : '';
}

/* A referência Multibanco para mostrar: «123 456 789». */
const referenciaDe = (r) => { const d = String(r ?? '').replace(/\s/g, ''); return /^\d{9}$/.test(d) ? d.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : String(r ?? ''); };
/* Até quando a referência vale: `expira_em` (texto ISO) ou `validade` (segundos desde 1970, como a Stripe a dá e o §3 a mostra). */
const validadeDe = (mb) => { const q = mb.expira_em ?? mb.validade; return q ? dataCurta(q) : ''; };
const camposMultibanco = (mb, totalCents) => (mb && mb.entidade && mb.referencia ? [
  ['Entidade', String(mb.entidade), true],
  ['Referência', referenciaDe(mb.referencia), true],
  ['Valor', eur(totalCents)],
  ...(validadeDe(mb) ? [['Válida até', validadeDe(mb)]] : []),
] : null);

const ligacaoDaEncomenda = (env, enc) => (enc.chave ? `${siteUrl(env)}/obrigado/?e=${encodeURIComponent(enc.encomenda)}&c=${encodeURIComponent(enc.chave)}` : null);

/* ---------------------------------------------------------------- o email ao cliente */

function emailCliente(env, enc, { assunto, titulo, frase, nota = '', completo = false, multibanco = null }) {
  const nome = primeiroNome((enc.cliente || {}).nome);
  const ola = nome ? `Olá ${nome},` : 'Olá,';
  const subtitulo = `Encomenda ${enc.encomenda} · ${dataPT(enc.criada_em)}`;
  const ver = ligacaoDaEncomenda(env, enc);
  const entrega = completo ? entregaFrase(enc) : '';
  const prazo = completo && enc.prazo ? `Prazo: ${enc.prazo}.` : '';
  const condicoes = completo ? [FOTOGRAFIAS, fraseDaDesistencia(enc), vendidoPor(enc)].filter(Boolean) : [];
  const mb = multibanco ? camposMultibanco(multibanco, enc.total_cents) : null;
  const texto = [
    ola,
    '',
    frase,
    ...(nota ? ['', nota] : []),
    '',
    ...artigosTexto(enc),
    '',
    ...(entrega ? ['ENTREGA', `  ${entrega}`, ...(prazo ? [`  ${prazo}`] : []), ''] : []),
    ...(mb ? ['PAGAR POR MULTIBANCO', ...mb.map(([k, v]) => `  ${k}: ${v}`), ''] : []),
    ...(ver ? [`Ver a encomenda: ${ver}`, ''] : []),
    ...(condicoes.length ? [...condicoes, ''] : []),
    CONTACTO,
    ASSINATURA,
  ].join('\n');
  const corpo = [
    bloco(p(esc(ola)) + p(esc(frase), !nota) + (nota ? p(linhas(nota), true) : '')),
    tabelaArtigos(enc, totais(enc), { detalhes: detalhesDe(enc) }),
    entrega ? bloco(h2('Entrega') + p(esc(entrega), !prazo) + (prazo ? p(esc(prazo), true) : '')) : '',
    mb ? caixaMultibanco(mb) : '',
    ver ? botao(ver, 'Ver a encomenda') : '',
    separador(),
    bloco(condicoes.map((x) => pequeno(esc(x))).join('') + pequeno(esc(CONTACTO)) + pequeno(esc(ASSINATURA), true), '14px 40px 0 40px'),
  ].join('');
  const rodape = `Recebeu este email porque fez uma encomenda em ${dominioDe(env)}. É sobre a sua encomenda, não é publicidade.`;
  const html = documento({ assunto, preheader: frase, titulo, subtitulo, corpo, logo: logoDe(env), marca: MARCA, rodape });
  return { assunto, texto, html };
}

/* ---------------------------------------------------------------- o email à loja */

/* Tudo o que a loja precisa para fazer a encomenda: cada peça com o seu resumo (o nome e a data do batismo em CADA
   peça) e a nota do cliente; a entrega com a morada e o prazo; o cliente com o nome, o telemóvel e o email (que se
   tocam), a morada e o NIF. Responder a este email responde ao cliente. */
function emailLoja(env, enc, { assunto, titulo, cabecalho, rodape = [] }) {
  const c = enc.cliente || {};
  const morada = moradaDe(c);
  const tel = String(c.telefone || '').replace(/[^\d+]/g, '');
  const entregaLinhas = [
    'Envio por CTT',
    ...(morada ? [morada] : []),
    ...(enc.prazo ? [`Prazo: ${enc.prazo}`] : []),
  ];
  const clientePares = [
    ['Nome', c.nome || '—'],
    ['Telemóvel', c.telefone || '—'],
    ['Email', c.email || '—'],
    ...(morada ? [['Morada', morada]] : []),
    ['NIF', c.nif || '(não indicado)'],
  ];
  const clienteHtml = clientePares.map(([k, v]) => [k,
    k === 'Telemóvel' && tel ? ligacao(`tel:${tel}`, v)
      : k === 'Email' && c.email ? ligacao(`mailto:${c.email}`, v)
        : esc(v)]);
  const texto = [
    cabecalho,
    '',
    ...artigosTexto(enc, { producao: true }),
    '',
    'ENTREGA',
    ...entregaLinhas.map((x) => `  ${x}`),
    '',
    'CLIENTE',
    ...clientePares.map(([k, v]) => `  ${k}: ${v}`),
    ...(rodape.length ? ['', ...rodape] : []),
  ].join('\n');
  const corpo = [
    bloco(p(esc(cabecalho), true)),
    tabelaArtigos(enc, totais(enc), { detalhes: detalhesDe(enc, { producao: true }), producao: true }),
    bloco(h2('Entrega') + entregaLinhas.map((x, i) => p(esc(x), i === entregaLinhas.length - 1)).join('')),
    bloco(h2('Cliente'), '20px 40px 0 40px'),
    ficha(clienteHtml),
    rodape.length ? separador() : '',
    rodape.length ? bloco(rodape.map((x, i) => pequeno(esc(x), i === rodape.length - 1)).join(''), '14px 40px 0 40px') : '',
  ].join('');
  const html = documento({
    assunto, preheader: cabecalho, titulo, subtitulo: `Encomenda ${enc.encomenda} · ${dataPT(enc.criada_em)}`, corpo,
    logo: logoDe(env), marca: MARCA, rodape: 'Email automático da loja online. Responder a este email é responder ao cliente.',
  });
  return { assunto, texto, html };
}

/* ---------------------------------------------------------------- os momentos */

const pagamentoTexto = (enc) => `Pagamento: ${metodoPT(enc)} · Stripe: ${(enc.stripe || {}).payment_intent || '—'}`;

/* Um pagamento que chega a uma encomenda já anulada não se festeja com o cliente: a loja é que tem de o devolver. */
const pagaDepoisDeAnulada = (env, enc, { origem } = {}) => ({
  cliente: null,
  loja: origem === 'stripe' ? emailLoja(env, enc, {
    assunto: `Pagamento numa encomenda anulada: ${enc.encomenda} — ${eur(enc.total_cents)}`,
    titulo: 'Pagamento numa encomenda anulada',
    cabecalho: `O pagamento da encomenda ${enc.encomenda} (${eur(enc.total_cents)}) entrou depois de a encomenda ser anulada. É preciso devolvê-lo: no painel, na encomenda, «Reembolsar».`,
    rodape: [pagamentoTexto(enc)],
  }) : null,
});

const AVISOS = {
  paga: (env, enc, extras = {}) => {
    if (enc.estado === 'anulada') return pagaDepoisDeAnulada(env, enc, extras);
    if (enc.estado === 'reembolsada') return { cliente: null, loja: null };
    return {
      cliente: emailCliente(env, enc, {
        assunto: `Encomenda paga — ${enc.encomenda}`,
        titulo: 'Encomenda paga',
        frase: 'Recebemos o seu pagamento. Obrigada pela encomenda!',
        completo: true,
      }),
      // Pela Stripe, a loja tem de saber (fazer, faturar); pelo painel, foi ela que marcou.
      loja: extras.origem === 'stripe' ? emailLoja(env, enc, {
        assunto: `Encomenda paga ${enc.encomenda} — ${eur(enc.total_cents)}`,
        titulo: 'Encomenda paga',
        cabecalho: `Encomenda paga ${enc.encomenda} — ${eur(enc.total_cents)}.`,
        rodape: [pagamentoTexto(enc)],
      }) : null,
    };
  },
  pagaDepoisDeAnulada,
  // A referência Multibanco: o pagamento ainda não entrou. Sem email à loja: ela sabe quando pagar.
  porPagar: (env, enc) => ({
    // Sem entidade e referência não há nada a pagar: não se manda um email vazio (avisar() diz 'sem referência').
    cliente: !camposMultibanco((enc.stripe || {}).multibanco, enc.total_cents) ? null : emailCliente(env, enc, {
      assunto: `Falta pagar: referência Multibanco da encomenda ${enc.encomenda}`,
      titulo: 'Falta pagar',
      frase: 'Para concluir a encomenda, pague a referência Multibanco abaixo. Assim que o pagamento entrar, enviamos-lhe um email.',
      multibanco: (enc.stripe || {}).multibanco,
    }),
    loja: null,
  }),
  enviada: (env, enc, { nota } = {}) => ({
    cliente: emailCliente(env, enc, {
      assunto: `A sua encomenda ${enc.encomenda} seguiu pelos CTT`,
      titulo: 'Encomenda enviada',
      frase: `Enviámos a sua encomenda pelos CTT${moradaDe(enc.cliente || {}) ? ` para ${moradaDe(enc.cliente)}` : ''}.`,
      nota,
    }),
    loja: null,
  }),
  anulada: (env, enc, { nota } = {}) => ({
    cliente: emailCliente(env, enc, {
      assunto: `A sua encomenda ${enc.encomenda} foi anulada`,
      titulo: 'Encomenda anulada',
      // uma que já estava paga pela Stripe: a pessoa fica a saber do dinheiro, mesmo sem nota. Uma marcada «paga» à mão
      // (sem pagamento da Stripe) não tem reembolso nem email de reembolso: não se promete
      frase: `A sua encomenda foi anulada.${foiPaga(enc) && (enc.stripe || {}).pago_em ? ' Como já estava paga, devolvemos-lhe o valor e enviamos-lhe um email quando estiver feito.' : ''}`,
      nota,
    }),
    loja: null,
  }),
  reembolsada: (env, enc) => {
    const valor = eur((enc.stripe || {}).reembolsado_cents || enc.total_cents);
    return {
      cliente: emailCliente(env, enc, {
        assunto: `Reembolso feito — encomenda ${enc.encomenda}`,
        titulo: 'Reembolso feito',
        frase: `Devolvemos ${valor} ao meio de pagamento que usou. O banco pode demorar alguns dias a mostrá-lo.`,
      }),
      loja: emailLoja(env, enc, {
        assunto: `Reembolso feito: ${enc.encomenda} — ${valor}`,
        titulo: 'Reembolso feito',
        cabecalho: `A Stripe devolveu ${valor} da encomenda ${enc.encomenda} ao cliente.`,
        rodape: [pagamentoTexto(enc)],
      }),
    };
  },
  // Só à loja, com o contacto do cliente: ele ouve-o dela, com o dinheiro devolvido de outra forma.
  reembolsoFalhou: (env, enc) => {
    const falhado = ((enc.stripe || {}).reembolsos_falhados || []).at(-1);
    const valor = eur(falhado ? falhado.valor_cents : enc.total_cents);
    return {
      cliente: null,
      loja: emailLoja(env, enc, {
        assunto: `O reembolso falhou: ${enc.encomenda} — ${valor}`,
        titulo: 'O reembolso falhou',
        cabecalho: `O reembolso de ${valor} da encomenda ${enc.encomenda} falhou, e o cliente não recebeu o dinheiro. É preciso devolvê-lo de outra forma, por exemplo por MB WAY.`,
        rodape: [pagamentoTexto(enc)],
      }),
    };
  },
};

export const MOMENTOS = Object.freeze(Object.keys(AVISOS));

/* As mensagens de um momento, sem as mandar (os testes lêem-nas). */
export function mensagens(env, aviso, enc, extras = {}) {
  const f = Object.hasOwn(AVISOS, aviso) ? AVISOS[aviso] : null;
  return f ? f(env, enc, extras) : { cliente: null, loja: null };
}

/* ---------------------------------------------------------------- o envio */

/* O «Responder para» só vai quando é outro endereço: igual ao destinatário é a marca das burlas, e o filtro manda-o
   para o Spam (provado na caixa da Hostinger a 7 dez 2026). */
export const responderPara = (para, responderA) => {
  const r = String(responderA || '').trim();
  return r && r.toLowerCase() !== String(para || '').trim().toLowerCase() ? r : undefined;
};

/* Pela Cloudflare (Email Sending, o binding EMAIL). Sem ele, ou sem remetente, não se manda nada e a encomenda fica
   na mesma: 'sem chave' / 'sem remetente'. */
export async function enviar(env, { para, assunto, texto, html, responderA }) {
  if (!env.EMAIL || typeof env.EMAIL.send !== 'function') { console.log('email não enviado (sem o binding EMAIL):', assunto); return 'sem chave'; }
  const de = remetenteDe(env);
  if (!de.email) { console.error('email não enviado (sem FROM_EMAIL):', assunto); return 'sem remetente'; }
  try {
    await env.EMAIL.send({ from: de, to: para, subject: assunto, text: texto, html, replyTo: responderPara(para, responderA) });
    return 'enviado';
  } catch (e) {
    console.error('a Cloudflare recusou o email', e && e.code, assunto, e && e.message);
    return 'falhou';
  }
}

/* Manda os emails de um momento e diz o que aconteceu a cada um: 'enviado' | 'falhou' | 'sem chave' | 'sem remetente'
   | 'sem email' (o cliente) | 'sem referência' (o «Falta pagar» sem entidade ou referência) | 'sem destinatário' (a loja) | 'não se aplica' | a razão do travão (`extras.semCliente`).
   `extras.so` ({ cliente, loja }): num reenvio, só para os que falharam da outra vez. */
export async function avisar(env, aviso, enc, extras = {}) {
  const email = (enc.cliente || {}).email;
  const loja = lojaDe(env, enc);
  const m = mensagens(env, aviso, enc, extras);
  const so = extras.so || null;
  const [cliente, paraLoja] = await Promise.all([
    (so && !so.cliente) ? 'não se aplica'
      : !m.cliente ? (aviso === 'porPagar' ? 'sem referência' : 'não se aplica')
      : !email ? 'sem email'
        : extras.semCliente ? String(extras.semCliente)
          : enviar(env, { para: email, ...m.cliente, responderA: loja || undefined }),
    (so && !so.loja) || !m.loja ? 'não se aplica'
      : !loja ? 'sem destinatário'
        : enviar(env, { para: loja, ...m.loja, responderA: email || undefined }),
  ]);
  return { em: new Date().toISOString(), cliente, loja: paraLoja };
}

export const falhou = (r) => Boolean(r) && (r.cliente === 'falhou' || r.loja === 'falhou');

/* O resultado de um reenvio junto ao do envio anterior: o que já tinha ido fica como estava. */
export function juntarAvisos(antes, depois) {
  if (!antes) return depois;
  return { em: depois.em, cliente: antes.cliente === 'falhou' ? depois.cliente : antes.cliente, loja: antes.loja === 'falhou' ? depois.loja : antes.loja };
}

/* O TRAVÃO DOS EMAILS «FALTA PAGAR». Qualquer pessoa pode encomendar com o email de outra, e o «Falta pagar» leva a
   essa pessoa o que quem encomendou escreveu. Por endereço, no máximo MAX_EMAILS_POR_PAGAR por dia; o «Encomenda paga»
   não tem travão (houve pagamento). Conta-se num objeto durável por endereço (o resumo SHA-256 do email, nunca o
   email); se o contador falhar, o email segue (antes um a mais do que uma referência por mandar). */
export const MAX_EMAILS_POR_PAGAR = 3;
async function resumoDe(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function podeAvisarCliente(env, email) {
  const canonico = String(email || '').trim().toLowerCase();
  if (!canonico || !env.CONTADOR) return true;
  try {
    const { ok } = await pedirAoObjecto(env, 'CONTADOR', `email:${await resumoDe(canonico)}`, { max: MAX_EMAILS_POR_PAGAR });
    return ok !== false;
  } catch (e) {
    console.error('o contador dos emails falhou (o email segue):', e.message);
    return true;
  }
}

/* Devolve ao travão o aviso que se contou e afinal não saiu (sem ligação ao email, sem remetente, a Cloudflare a
   recusar): só o que se manda conta para os MAX_EMAILS_POR_PAGAR do dia. Nunca rebenta. */
export async function devolverAviso(env, email) {
  const canonico = String(email || '').trim().toLowerCase();
  if (!canonico || !env.CONTADOR) return;
  try {
    await pedirAoObjecto(env, 'CONTADOR', `email:${await resumoDe(canonico)}`, { menos: true });
  } catch (e) {
    console.error('o contador dos emails não devolveu o aviso:', e.message);
  }
}
