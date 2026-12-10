/* O CATÁLOGO PUBLICADO (docs/ENCOMENDAS.md, §1; faz-se em src/build.mjs, dadosBrowser): os produtos com as escolhas que a
 * ficha oferece, as listas (tecidos, detalhes, linhas, laços, rendas), a entrega e a `loja` (o nome, o prazo, os meios
 * de pagamento e quem vende).
 *
 * Lê-se de CATALOGO_URL (por omissão SITE_URL/assets/dados/catalogo.json) com a cache da Cloudflare a 60 s no máximo: um
 * preço mudado vale no Worker um minuto depois de o site se publicar, e um pico de pedidos não martela o site. Um .json
 * não entra na cache por omissão, daí o cacheEverything.
 *
 * Só se lê o `contrato: 1`. Outro contrato (outra forma) pára as encomendas com um 503, e a /painel/saude diz porquê:
 * antes isso do que contas feitas sobre uma forma que o Worker não conhece. */

export const CONTRATO = 1;
export const CACHE = Object.freeze({ cf: Object.freeze({ cacheTtl: 60, cacheEverything: true }) });

export const siteUrl = (env) => String(env.SITE_URL || '').replace(/\/+$/, '');
export const urlDoCatalogo = (env) => String(env.CATALOGO_URL || `${siteUrl(env)}/assets/dados/catalogo.json`);

export const eObjecto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/* O catálogo, conferido no que as contas precisam: o contrato e o mapa dos produtos. → { ok: true, catalogo } ou
   { ok: false, razao } (a razão é a que a /painel/saude mostra; nunca lança). Um produto estragado só se recusa quando
   alguém o encomenda (a validação do pedido). */
export async function lerCatalogo(env) {
  const url = urlDoCatalogo(env);
  let catalogo;
  try {
    const r = await fetch(url, CACHE);
    if (!r.ok) return { ok: false, razao: `catálogo ${url}: HTTP ${r.status}` };
    try { catalogo = await r.json(); } catch { return { ok: false, razao: `catálogo ${url}: não é JSON` }; }
  } catch (e) {
    return { ok: false, razao: `catálogo ${url}: ${e.message}` };
  }
  if (!eObjecto(catalogo)) return { ok: false, razao: `catálogo ${url}: sem a forma esperada` };
  if (catalogo.contrato !== CONTRATO) {
    return { ok: false, razao: `catálogo ${url}: contrato ${JSON.stringify(catalogo.contrato ?? null)}, e o Worker só conhece o ${CONTRATO}` };
  }
  if (!eObjecto(catalogo.produtos) || !Object.keys(catalogo.produtos).length) return { ok: false, razao: `catálogo ${url}: sem os produtos` };
  return { ok: true, catalogo };
}

/* O prazo de confeção que o catálogo diz (`loja.prazo`); sem ele, vazio. */
export function prazoDe(catalogo) {
  const p = eObjecto(catalogo) && eObjecto(catalogo.loja) ? catalogo.loja.prazo : null;
  return typeof p === 'string' ? p.trim() : '';
}

/* Quem vende (para o «Vendido por … NIF …» dos emails, e o email da loja quando falta o STORE_EMAIL). Antes do
   lançamento os valores vêm a null: ficam vazios. */
export function empresaDe(catalogo) {
  const e = eObjecto(catalogo) && eObjecto(catalogo.loja) && eObjecto(catalogo.loja.empresa) ? catalogo.loja.empresa : {};
  const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  return { nome: texto(e.nome, 160), nif: texto(e.nif, 20), email: texto(e.email, 160) };
}
