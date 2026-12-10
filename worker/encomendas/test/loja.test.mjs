/* O catálogo publicado (docs/ENCOMENDAS.md, §1; faz-se em src/build.mjs, dadosBrowser): o Worker só lê o `contrato: 1`,
   lê-o de CATALOGO_URL (ou SITE_URL/assets/dados/catalogo.json) com a cache da Cloudflare a 60 s, e um catálogo de
   outro contrato (ou sem produtos) pára as encomendas com a razão. */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { lerCatalogo, urlDoCatalogo, empresaDe, prazoDe, CONTRATO, CACHE } from '../catalogo.js';
import { catalogoDeEnsaio, envFalso, redeFalsa, CATALOGO_URL } from './ajuda.mjs';

let rede;
afterEach(() => { if (rede) rede.repor(); rede = null; });

test('o catálogo congelado tem a forma que o Worker conhece', () => {
  const c = catalogoDeEnsaio();
  assert.equal(c.contrato, CONTRATO);
  assert.deepEqual(Object.keys(c.loja).sort(), ['empresa', 'nome', 'pagamentos', 'prazo']);
  assert.deepEqual(Object.keys(c.loja.empresa).sort(), ['email', 'nif', 'nome']);
  assert.deepEqual(Object.keys(c.produtos).sort(), ['almofada-nuvem', 'colcha-dupla-face', 'protetor-de-grades', 'vela-de-batismo']);
  assert.equal(c.produtos['protetor-de-grades'].volumoso, true);
  assert.equal(c.produtos['vela-de-batismo'].personalizacao.data, true);
  assert.ok(c.produtos['colcha-dupla-face'].opcoes.length > 0 && c.produtos['colcha-dupla-face'].personalizacao.suplemento > 0);
  assert.ok(c.entrega.zonas.some((z) => z.id === 'pt'));
});

test('lerCatalogo: o contrato 1 lê-se', async () => {
  rede = redeFalsa();
  const r = await lerCatalogo(envFalso());
  assert.equal(r.ok, true);
  assert.equal(r.catalogo.contrato, 1);
  assert.ok(r.catalogo.produtos['almofada-nuvem']);
});

test('lerCatalogo: outro contrato, sem contrato, HTTP de erro, não-JSON ou sem produtos devolvem { ok: false, razao }', async () => {
  const env = envFalso();
  const semContrato = catalogoDeEnsaio();
  delete semContrato.contrato;
  const semProdutos = catalogoDeEnsaio();
  delete semProdutos.produtos;
  const casos = [
    [catalogoDeEnsaio({ contrato: 2 }), /contrato 2, e o Worker só conhece o 1/],
    [semContrato, /contrato null/],
    [catalogoDeEnsaio({ contrato: '1' }), /contrato "1"/],
    [null, /HTTP 404/],
    ['<html>não é json</html>', /não é JSON/],
    [[1, 2], /sem a forma esperada/],
    [catalogoDeEnsaio({ produtos: [] }), /sem os produtos/],
    [semProdutos, /sem os produtos/],
    [catalogoDeEnsaio({ produtos: {} }), /sem os produtos/],
  ];
  for (const [catalogo, razao] of casos) {
    rede = redeFalsa({ catalogo });
    const r = await lerCatalogo(env);
    assert.equal(r.ok, false, String(razao));
    assert.match(r.razao, razao);
    assert.equal(r.catalogo, undefined);
    rede.repor();
  }
});

test('lerCatalogo: uma falha de rede também é { ok: false, razao }, nunca uma exceção', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('sem rede'); };
  try {
    const r = await lerCatalogo(envFalso());
    assert.equal(r.ok, false);
    assert.match(r.razao, /sem rede/);
  } finally { globalThis.fetch = original; }
});

test('o catálogo lê-se com a cache da Cloudflare a 60 s, de CATALOGO_URL quando o há', async () => {
  rede = redeFalsa();
  await lerCatalogo(envFalso());
  assert.equal(rede.chamadas[0].url, CATALOGO_URL);
  assert.deepEqual(rede.chamadas[0].init.cf, { cacheTtl: 60, cacheEverything: true });
  assert.deepEqual(CACHE.cf, { cacheTtl: 60, cacheEverything: true });
  rede.repor();
  assert.equal(urlDoCatalogo({ SITE_URL: 'http://127.0.0.1:8986/' }), 'http://127.0.0.1:8986/assets/dados/catalogo.json');
  assert.equal(urlDoCatalogo({ SITE_URL: 'http://127.0.0.1:8986', CATALOGO_URL: 'https://mimarte.example/assets/dados/catalogo.json' }), 'https://mimarte.example/assets/dados/catalogo.json');
});

test('empresaDe e prazoDe', () => {
  const c = catalogoDeEnsaio();
  assert.deepEqual(empresaDe(c), { nome: 'Ateliê de Ensaio, Lda.', nif: '500000000', email: 'loja@exemplo.pt' });
  // antes do lançamento os valores vêm a null: ficam vazios, nunca «null»
  assert.deepEqual(empresaDe({ loja: { empresa: { nome: null, nif: null, email: null } } }), { nome: '', nif: '', email: '' });
  assert.deepEqual(empresaDe({}), { nome: '', nif: '', email: '' });
  assert.equal(prazoDe(c), 'cerca de 3 semanas (4 a 5 nas encomendas maiores)');
  assert.equal(prazoDe({ loja: { prazo: null } }), '');
  assert.equal(prazoDe({}), '');
});
