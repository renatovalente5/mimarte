/* As peças comuns dos testes (as da Chama & Calma, adaptadas): o catálogo congelado, um KV de faz-de-conta, os objetos
   duráveis de faz-de-conta, o env, a rede (só o catálogo responde; tudo o resto é proibido) e o pedido que a Tarefa 3
   (validarPedido) vai devolver.

   O CATÁLOGO: test/catalogo.json é um catálogo pequeno gerado pelo build (`dadosBrowser`), com quatro peças: uma simples
   (almofada-nuvem), uma volumosa (protetor-de-grades), uma com opções e suplemento de personalização
   (colcha-dupla-face) e uma do batismo com data (vela-de-batismo). A empresa é inventada. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Encomenda, Contador } from '../objecto.js';
import { linhaDoCarrinho, portesDe } from '../../../src/lib/regras.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const clone = (o) => JSON.parse(JSON.stringify(o));

export const FICHEIRO_CATALOGO = path.join(AQUI, 'catalogo.json');
export const catalogoDeEnsaio = (sobre = {}) => ({ ...clone(JSON.parse(fs.readFileSync(FICHEIRO_CATALOGO, 'utf8'))), ...clone(sobre) });

/* ---------------------------------------------------------------- o KV */

/* Um KV com a API que o Worker usa (get, put com metadata, delete, list com prefixo e cursor). Como o da Cloudflare,
   recusa metadados acima de 1 024 bytes. */
export function kvFalso() {
  const m = new Map();
  return {
    dados: m,
    escritas: 0,
    async get(k) { const e = m.get(k); return e ? e.valor : null; },
    async put(k, v, o = {}) {
      if (o.metadata && new TextEncoder().encode(JSON.stringify(o.metadata)).length > 1024) throw new Error('KV PUT failed: 413 Metadata length exceeds limit');
      this.escritas += 1;
      m.set(k, { valor: v, metadata: o.metadata || null });
    },
    async delete(k) { m.delete(k); },
    async list({ prefix = '', cursor, limit = 1000 } = {}) {
      const chaves = [...m.keys()].filter((k) => k.startsWith(prefix)).sort();
      const inicio = cursor ? Number(cursor) : 0;
      const fatia = chaves.slice(inicio, inicio + limit);
      const fim = inicio + fatia.length >= chaves.length;
      return { keys: fatia.map((name) => ({ name, metadata: m.get(name).metadata })), list_complete: fim, cursor: fim ? undefined : String(inicio + limit) };
    },
  };
}

/* ---------------------------------------------------------------- os objetos duráveis
   Uma instância por nome, com um storage em memória e o blockConcurrencyWhile como uma fila (como na Cloudflare: o que
   corre lá dentro não se mistura). A jurisdição devolve o mesmo espaço. `antes(nome, corpo)` corre antes de cada pedido
   (para simular outra escrita, ou uma falha). */
function ctxFalso() {
  const m = new Map();
  let fila = Promise.resolve();
  return {
    dados: m,
    storage: {
      async get(k) { return m.has(k) ? structuredClone(m.get(k)) : undefined; },
      async put(k, v) { m.set(k, structuredClone(v)); },
      async delete(k) { return m.delete(k); },
      async deleteAll() { m.clear(); },
      async setAlarm() { /* o prazo não corre nos testes */ },
    },
    blockConcurrencyWhile(fn) { const p = fila.then(fn); fila = p.catch(() => {}); return p; },
  };
}
export function objectosFalsos(Classe, env) {
  const instancias = new Map();
  const ns = {
    instancias,
    antes: null,
    jurisdiction(j) { if (j !== 'eu') throw new Error(`jurisdição inesperada: ${j}`); return ns; },
    idFromName(n) { return String(n); },
    get(id) {
      if (!instancias.has(id)) instancias.set(id, new Classe(ctxFalso(), env));
      const o = instancias.get(id);
      return {
        fetch: async (url, init) => {
          if (ns.antes) await ns.antes(id, JSON.parse(init.body));
          return o.fetch(new Request(url, init));
        },
      };
    },
  };
  return ns;
}

/* ---------------------------------------------------------------- o env e a rede */

export const SITE = 'https://mimarte.example';
export const CATALOGO_URL = `${SITE}/assets/dados/catalogo.json`;

export function envFalso(extra = {}) {
  const env = { ORDERS: kvFalso(), SITE_URL: SITE, ...extra };
  if (!('ENCOMENDA' in extra)) env.ENCOMENDA = objectosFalsos(Encomenda, env);
  if (!('CONTADOR' in extra)) env.CONTADOR = objectosFalsos(Contador, env);
  return env;
}

/* O fetch de faz-de-conta: o catálogo (`catalogo`: um objeto, um texto, uma função, ou null para 404) e a Stripe
   (`stripe`, de stripeFalsa()); tudo o resto é proibido. */
export function redeFalsa({ catalogo = catalogoDeEnsaio(), stripe = stripeFalsa() } = {}) {
  const chamadas = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    url = String(url);
    chamadas.push({ url, init });
    if (url === CATALOGO_URL) {
      const c = typeof catalogo === 'function' ? catalogo() : catalogo;
      if (c === null || c === undefined) return new Response('não há', { status: 404 });
      return typeof c === 'string' ? new Response(c) : Response.json(c);
    }
    if (url.startsWith('https://api.stripe.com/')) return stripe.responder(url, init);
    throw new Error(`rede proibida nos testes: ${url}`);
  };
  return { chamadas, stripe, repor() { globalThis.fetch = original; } };
}

/* ---------------------------------------------------------------- o pedido (a forma que a Tarefa 3, validarPedido, devolve) */

export const clienteValido = (sobre = {}) => ({
  nome: 'Ana Rita Sousa', email: 'ana@exemplo.pt', telefone: '912345678', nif: '',
  morada: 'Rua das Flores 1', codigoPostal: '2735-000', localidade: 'Cacém', ...sobre,
});

export function pedidoValido(sobre = {}) {
  return {
    linhas: [
      { slug: 'almofada-nuvem', nome: 'Almofada nuvem', qtd: 2,
        escolha: { opcoes: {}, tecido: 'musselina-branca', detalhes: '', linha: 'combinar', laco: '', renda: '', texto: '', data: '', notas: '' },
        resumo: ['Tecido: Musselina branca'], unitario_cents: 2600, total_cents: 5200 },
      { slug: 'vela-de-batismo', nome: 'Vela de batismo', qtd: 1,
        escolha: { opcoes: {}, tecido: '', detalhes: '', linha: '', laco: 'combinar', renda: '', texto: 'Matilde', data: '2027-03-20', notas: '' },
        resumo: ['Nome: Matilde', 'Data: 2027-03-20'], unitario_cents: 2800, total_cents: 2800 },
    ],
    zona: 'pt', portes_cents: 600, subtotal_cents: 8000, total_cents: 8600, unidades: 3,
    pagamento: 'mbway', metodo: 'mb_way', cliente: clienteValido(), ...sobre,
  };
}


/* ================================================================ o Worker de ponta a ponta (index.js, stripe.js, painel.js) */

export const SEGREDO = 'segredo-do-painel-de-teste';
export const SEGREDO_WEBHOOK = 'whsec_teste_1234567890';
export const LOJA_EMAIL = 'caixa-da-loja@exemplo.pt';
export const REMETENTE = 'encomendas@mimarte.example';
export const ORIGEM = SITE;

/* O binding EMAIL de faz-de-conta: guarda o que se enviou; `falhar(msg)` verdadeiro recusa esse email. */
export function emailFalso() {
  const e = {
    enviados: [],
    tentativas: 0,
    falhar: null,
    async send(msg) {
      e.tentativas += 1;
      if (e.falhar && e.falhar(msg)) { const erro = new Error('a Cloudflare recusou'); erro.code = 'E_DELIVERY_FAILED'; throw erro; }
      e.enviados.push(structuredClone(msg));
      return { messageId: `msg_${e.enviados.length}` };
    },
  };
  return e;
}

/* O env do Worker com tudo ligado (as vars e os segredos de teste); `extra` muda ou tira (valor vazio). */
export function envWorker(extra = {}) {
  return envFalso({
    TRAVAO_CHECKOUT: { limit: async () => ({ success: true }) },
    EMAIL: emailFalso(),
    ALLOWED_ORIGINS: SITE,
    LOGO_URL: `${SITE}/assets/marca/logo-email.png`,
    STORE_EMAIL: LOJA_EMAIL,
    FROM_EMAIL: REMETENTE,
    STRIPE_SECRET_KEY: 'sk_test_x',
    STRIPE_WEBHOOK_SECRET: SEGREDO_WEBHOOK,
    PAINEL_SEGREDO: SEGREDO,
    ...extra,
  });
}

/* ---------------------------------------------------------------- a Stripe de faz-de-conta
   Guarda as sessões (cada uma com um id seu), os PaymentIntents, os reembolsos e os cancelamentos.
   `falhas.<o quê>` = uma função () => Response para fazer essa chamada falhar (sessao, expirar, ler, cancelar,
   reembolso). `estadoReembolso` é o `status` com que o reembolso volta (por omissão, 'succeeded'), e `razaoReembolso` o
   `failure_reason` de um que volta falhado.
   A IDEMPOTENCY-KEY do /refunds é como a verdadeira: a primeira resposta de cada chave fica guardada, também um erro, e
   a mesma chave repete-a (um dia, na Stripe). Um pagamento já todo devolvido não se devolve outra vez. */
const erroStripe = (mensagem, status = 400, code) => Response.json({ error: { message: mensagem, code } }, { status });

export function stripeFalsa() {
  const st = {
    n: 0,
    sessoes: new Map(),
    pis: new Map(),
    reembolsos: [],
    canceladas: [],
    pedidos: [],
    falhas: {},
    respostas: new Map(),
    estadoReembolso: 'succeeded',
    razaoReembolso: null,
    /* Devolve tudo (o /refunds e o Dashboard da Stripe). → o reembolso, ou null se já estava devolvido. */
    devolver(pi, { params = null, idem = null } = {}) {
      if (st.reembolsos.some((r) => r.payment_intent === pi && r.status !== 'failed' && r.status !== 'canceled')) return null;
      const r = { id: `re_${++st.n}`, object: 'refund', status: st.estadoReembolso, failure_reason: st.razaoReembolso, payment_intent: pi, params, idem };
      st.reembolsos.push(r);
      return r;
    },
    /* A pessoa pagou (ou completou com o Multibanco, sem pagar): a sessão fica completa. */
    completar(id, { paga = true, pi = `pi_${id.slice(-6)}` } = {}) {
      const s = st.sessoes.get(id);
      s.status = 'complete';
      s.payment_status = paga ? 'paid' : 'unpaid';
      s.payment_intent = pi;
      return s;
    },
  };
  st.responder = async (url, init = {}) => {
    const u = new URL(url);
    const caminho = u.pathname.replace(/^\/v1/, '');
    const metodo = init.method || 'GET';
    const params = new URLSearchParams(init.body ? String(init.body) : '');
    const idem = (init.headers && init.headers['Idempotency-Key']) || null;
    const versao = (init.headers && init.headers['Stripe-Version']) || null;
    st.pedidos.push({ metodo, caminho, params, idem, versao, url });
    const falha = (k) => (st.falhas[k] ? st.falhas[k]() : null);
    let m;
    if (metodo === 'POST' && caminho === '/checkout/sessions') {
      const f = falha('sessao'); if (f) return f;
      const id = `cs_test_${String(++st.n).padStart(12, '0')}`;
      const s = { id, object: 'checkout.session', url: `https://checkout.stripe.com/c/pay/${id}`, status: 'open', payment_status: 'unpaid', payment_intent: null, params, idem };
      st.sessoes.set(id, s);
      return Response.json({ id, url: s.url, status: s.status, payment_status: s.payment_status });
    }
    if ((m = /^\/checkout\/sessions\/([^/]+)\/expire$/.exec(caminho)) && metodo === 'POST') {
      const f = falha('expirar'); if (f) return f;
      const s = st.sessoes.get(decodeURIComponent(m[1]));
      if (!s) return erroStripe('No such checkout.session', 404);
      if (s.status !== 'open') return erroStripe('Only Checkout Sessions with a status of open can be expired.');
      s.status = 'expired';
      return Response.json({ id: s.id, status: s.status });
    }
    if ((m = /^\/checkout\/sessions\/([^/]+)$/.exec(caminho)) && metodo === 'GET') {
      const f = falha('ler'); if (f) return f;
      const s = st.sessoes.get(decodeURIComponent(m[1]));
      if (!s) return erroStripe('No such checkout.session', 404);
      const expandir = u.searchParams.getAll('expand[]').includes('payment_intent');
      const pi = s.payment_intent && expandir ? (st.pis.get(s.payment_intent) || { id: s.payment_intent }) : s.payment_intent;
      return Response.json({ id: s.id, object: 'checkout.session', status: s.status, payment_status: s.payment_status, payment_intent: pi });
    }
    if ((m = /^\/payment_intents\/([^/]+)\/cancel$/.exec(caminho)) && metodo === 'POST') {
      const f = falha('cancelar'); if (f) return f;
      st.canceladas.push(decodeURIComponent(m[1]));
      return Response.json({ id: m[1], status: 'canceled' });
    }
    if ((m = /^\/payment_intents\/([^/]+)$/.exec(caminho)) && metodo === 'GET') {
      const pi = st.pis.get(decodeURIComponent(m[1]));
      return pi ? Response.json(pi) : erroStripe('No such payment_intent', 404);
    }
    if (metodo === 'POST' && caminho === '/refunds') {
      const antes = idem && st.respostas.get(idem);
      if (antes) {
        return antes.corpo === String(params) ? Response.json(antes.dados, { status: antes.status })
          : erroStripe('Keys for idempotent requests can only be used with the same parameters they were first used with.');
      }
      const r = falha('reembolso') || (() => {
        const feito = st.devolver(params.get('payment_intent'), { params, idem });
        if (!feito) return erroStripe('Charge has already been refunded.', 400, 'charge_already_refunded');
        return Response.json({ id: feito.id, object: feito.object, status: feito.status, failure_reason: feito.failure_reason });
      })();
      if (idem) st.respostas.set(idem, { corpo: String(params), status: r.status, dados: await r.clone().json() });
      return r;
    }
    return erroStripe(`a Stripe de faz-de-conta não conhece ${metodo} ${caminho}`, 404);
  };
  return st;
}

/* ---------------------------------------------------------------- os pedidos ao Worker */

/* Cada pedido vem de um IP diferente, salvo quando o teste diz o seu: o travão de memória do Worker é por IP e vive no
   módulo, e os testes do mesmo ficheiro partilham-no. */
let ipSeguinte = 1;
export async function pedir(worker, env, metodo, caminho, { corpo, cabecalhos = {} } = {}) {
  const init = { method: metodo, headers: { 'CF-Connecting-IP': `10.0.${Math.floor(ipSeguinte / 256) % 256}.${ipSeguinte++ % 256}`, ...cabecalhos } };
  if (corpo !== undefined) { init.body = typeof corpo === 'string' ? corpo : JSON.stringify(corpo); init.headers['content-type'] = 'application/json'; }
  const r = await worker.fetch(new Request(`https://mimarte-encomendas.test${caminho}`, init), env);
  const texto = await r.text();
  let json = null;
  try { json = JSON.parse(texto); } catch { /* texto simples */ }
  return { status: r.status, json, texto, headers: r.headers };
}

export const bearer = (segredo = SEGREDO) => ({ Authorization: `Bearer ${segredo}` });

/* A assinatura da Stripe, feita aqui (não importada do Worker: o teste não pode usar o código que testa). */
export async function assinarTeste(corpo, t, segredo) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${t}.${corpo}`));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* Um webhook assinado como a Stripe o manda. */
export async function webhook(worker, env, evento, { segredo = SEGREDO_WEBHOOK } = {}) {
  const corpo = JSON.stringify({ created: Math.floor(Date.now() / 1000), ...evento });
  const t = Math.floor(Date.now() / 1000);
  const r = await worker.fetch(new Request('https://mimarte-encomendas.test/stripe/webhook', {
    method: 'POST', body: corpo, headers: { 'content-type': 'application/json', 'stripe-signature': `t=${t},v1=${await assinarTeste(corpo, t, segredo)}` },
  }), env);
  return { status: r.status, texto: await r.text() };
}

/* ---------------------------------------------------------------- os pedidos do site (o que o /checkout recebe) */

/* Uma linha do carrinho (sem o id): a almofada nuvem em musselina branca. */
export const linhaDoSite = (sobre = {}) => ({
  slug: 'almofada-nuvem', qtd: 1, opcoes: {}, tecido: 'musselina-branca', detalhes: '', linha: '', laco: '', renda: '', texto: '', data: '', notas: '', ...sobre,
});
/* A vela de batismo, com nome, data e laço. */
export const velaDoSite = (sobre = {}) => linhaDoSite({ slug: 'vela-de-batismo', tecido: '', laco: 'verde-oliva', texto: 'Matilde', data: '2030-03-20', ...sobre });

/* O total que o site mostraria: as mesmas contas (regras.mjs), com o catálogo do cenário. */
export function totalDe(pedido, catalogo = catalogoDeEnsaio()) {
  const linhas = pedido.linhas.map((l) => {
    const r = linhaDoCarrinho(catalogo.produtos[l.slug], l, catalogo);
    if (!r.ok) throw new Error(`a linha de ensaio não se compra: ${r.erro}`);
    return { slug: l.slug, total: r.total };
  });
  return linhas.reduce((s, l) => s + l.total, 0) + portesDe(catalogo, pedido.zona, linhas, catalogo.produtos);
}

/* O pedido-padrão: a almofada, para Portugal, por MB WAY (26 € + 6 € de portes = 32 €). `sobre` muda chaves inteiras; o
   total refaz-se, salvo se vier em `sobre`. */
export function pedidoDoSite(sobre = {}, catalogo = catalogoDeEnsaio()) {
  const p = { linhas: [linhaDoSite()], zona: 'pt', pagamento: 'mbway', cliente: clienteValido(), ...sobre };
  if (!('total_cents' in sobre)) p.total_cents = totalDe(p, catalogo);
  return p;
}

/* Uma encomenda aberta pelo /checkout: → { encomenda, chave, url, total_cents, sessao }. */
export async function registar(worker, env, pedido = pedidoDoSite()) {
  const r = await pedir(worker, env, 'POST', '/checkout', { corpo: pedido });
  if (r.status !== 200) throw new Error(`o checkout falhou nos testes: ${r.status} ${r.texto}`);
  return { ...r.json, sessao: r.json.url.split('/').pop() };
}

/* A encomenda como está no objeto dela (a verdade). */
export async function lerDoObjecto(env, id) {
  const r = await env.ENCOMENDA.get(id).fetch('https://objecto.interno/', { method: 'POST', body: JSON.stringify({ op: 'ler' }) });
  return (await r.json()).enc;
}

/* ---------------------------------------------------------------- os eventos da Stripe */

let evento = 0;
const agora = () => Math.floor(Date.now() / 1000);
/* Um evento de uma sessão (completed, async_payment_succeeded, async_payment_failed, expired). */
export const eventoDaSessao = (tipo, encomenda, sessao, { paga = false, pi = 'pi_1', metodo = 'mb_way', id, extra = {} } = {}) => ({
  id: id || `evt_${tipo}_${++evento}`,
  type: `checkout.session.${tipo}`,
  created: agora(),
  data: { object: { id: sessao, object: 'checkout.session', payment_status: paga ? 'paid' : 'unpaid', payment_intent: pi, payment_method_types: [metodo], client_reference_id: encomenda, metadata: { encomenda }, ...extra } },
});
export const MB = Object.freeze({ entity: '12345', reference: '123 456 789', expires_at: 1800600000, hosted_voucher_url: 'https://payments.stripe.com/multibanco/voucher/x' });
/* A referência Multibanco (payment_intent.requires_action). */
export const eventoMultibanco = (encomenda, { pi = 'pi_1', id, mb = MB } = {}) => ({
  id: id || `evt_mb_${++evento}`,
  type: 'payment_intent.requires_action',
  created: agora(),
  data: { object: { id: pi, object: 'payment_intent', status: 'requires_action', metadata: { encomenda }, next_action: { type: 'multibanco_display_details', multibanco_display_details: mb } } },
});
/* Um reembolso (charge.refunded): `devolvido` de `total` cêntimos. */
export const eventoReembolso = (encomenda, { pi = 'pi_1', devolvido, total, id, metadata = { encomenda } } = {}) => ({
  id: id || `evt_reembolso_${++evento}`,
  type: 'charge.refunded',
  created: agora(),
  data: { object: { id: `ch_${pi}`, object: 'charge', payment_intent: pi, amount: total, amount_refunded: devolvido, metadata } },
});
/* Um reembolso que falhou depois de a Stripe o dar como feito (refund.failed), às vezes dias depois. Um que se fez no
   Dashboard não traz a nossa metadata. */
export const eventoReembolsoFalhado = (encomenda, { pi = 'pi_1', re = 're_1', valor = 3200, razao = 'expired_or_canceled_card', id, metadata = { encomenda } } = {}) => ({
  id: id || `evt_reembolso_falhado_${++evento}`,
  type: 'refund.failed',
  created: agora(),
  data: { object: { id: re, object: 'refund', status: 'failed', amount: valor, failure_reason: razao, payment_intent: pi, charge: `ch_${pi}`, metadata } },
});
