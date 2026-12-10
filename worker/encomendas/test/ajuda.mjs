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

/* O fetch de faz-de-conta: só o catálogo responde (`catalogo`: um objeto, um texto, uma função, ou null para 404). */
export function redeFalsa({ catalogo = catalogoDeEnsaio() } = {}) {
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
    throw new Error(`rede proibida nos testes: ${url}`);
  };
  return { chamadas, repor() { globalThis.fetch = original; } };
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
