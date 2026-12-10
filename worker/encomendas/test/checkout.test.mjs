/* O /checkout de ponta a ponta (docs/ENCOMENDAS.md, §2): as contas (as do site), o 409 quando o total do site não bate, a
   frase das regras quando uma escolha mudou, a sessão da Stripe (só o meio escolhido, em português, meia hora, uma linha
   por peça, os portes à parte), a encomenda gravada (§4), o CORS, o travão e as falhas (sem chave, a Stripe em baixo, o
   objeto em baixo). Sem rede: a Stripe e o catálogo são de faz-de-conta (test/ajuda.mjs). */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../index.js';
import { RE_ID, RE_CHAVE } from '../encomenda.js';
import { DURACAO_SESSAO_SEGUNDOS, MARGEM_SESSAO_SEGUNDOS, descricaoDaLinha } from '../stripe.js';
import { BOTAO_ENCOMENDA } from '../../../legal-comum/src/encomenda.mjs';
import {
  catalogoDeEnsaio, envWorker, redeFalsa, pedir, pedidoDoSite, clienteValido, linhaDoSite, velaDoSite, lerDoObjecto, registar, ORIGEM, SITE,
} from './ajuda.mjs';

let rede;
afterEach(() => { if (rede) rede.repor(); rede = null; });

async function checkout(pedido, { catalogo = catalogoDeEnsaio(), env = envWorker() } = {}) {
  rede = redeFalsa({ catalogo });
  const r = await pedir(worker, env, 'POST', '/checkout', { corpo: pedido });
  const enc = r.status === 200 ? await lerDoObjecto(env, r.json.encomenda) : null;
  const res = { r, enc, env, stripe: rede.stripe };
  rede.repor();
  rede = null;
  return res;
}
const nomesDasLinhas = (p) => [...p.keys()].filter((k) => /^line_items\[\d+\]\[price_data\]\[product_data\]\[name\]$/.test(k)).map((k) => p.get(k));

test('a resposta do contrato: o número, a chave, o endereço da Stripe e o total', async () => {
  const { r, enc } = await checkout(pedidoDoSite());
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(Object.keys(r.json).sort(), ['chave', 'encomenda', 'total_cents', 'url']);
  assert.match(r.json.encomenda, RE_ID);
  assert.match(r.json.chave, RE_CHAVE);
  assert.match(r.json.url, /^https:\/\/checkout\.stripe\.com\/c\/pay\/cs_test_/);
  assert.equal(r.json.total_cents, 3200);
  assert.equal(enc.estado, 'pendente');
});

test('as contas são as do site: peças + 6 € de portes (8,50 € com uma volumosa), tudo em cêntimos inteiros', async () => {
  const catalogo = catalogoDeEnsaio();
  const x = await checkout(pedidoDoSite({ linhas: [linhaDoSite({ qtd: 2 }), velaDoSite()] }));
  assert.equal(x.r.status, 200, x.r.texto);
  assert.equal(x.enc.subtotal_cents, 2 * 2600 + 2800);
  assert.equal(x.enc.portes_cents, 600);
  assert.equal(x.enc.total_cents, 2 * 2600 + 2800 + 600);
  assert.equal(x.enc.unidades, 3);
  const volumosa = await checkout(pedidoDoSite({ linhas: [linhaDoSite(), linhaDoSite({ slug: 'protetor-de-grades', tecido: 'musselina-cru', detalhes: 'combinar' })] }, catalogo));
  assert.equal(volumosa.r.status, 200, volumosa.r.texto);
  assert.equal(volumosa.enc.portes_cents, 850);
  assert.equal(volumosa.enc.total_cents, 2600 + 4800 + 850);
});

test('409 quando o total do site não bate (um preço mudou entretanto), com a frase do contrato e o botão certo; sem Stripe nem escritas', async () => {
  const { r, stripe, env } = await checkout(pedidoDoSite({ total_cents: 3199 }));
  assert.equal(r.status, 409);
  assert.deepEqual(r.json, { erro: `Os preços mudaram entretanto. Confirme o total e carregue outra vez em «${BOTAO_ENCOMENDA}».` });
  assert.equal(r.json.erro, 'Os preços mudaram entretanto. Confirme o total e carregue outra vez em «Encomendar e pagar».');
  assert.equal(stripe.pedidos.length, 0);
  assert.equal(env.ORDERS.escritas, 0);
  // o preço mudou no catálogo publicado: o total antigo do site dá 409, o novo dá 200
  const maisCaro = catalogoDeEnsaio();
  maisCaro.produtos['almofada-nuvem'].preco = 28;
  assert.equal((await checkout(pedidoDoSite({ total_cents: 3200 }), { catalogo: maisCaro })).r.status, 409);
  assert.equal((await checkout(pedidoDoSite({ total_cents: 3400 }), { catalogo: maisCaro })).r.status, 200);
  // os portes também contam
  const portes = catalogoDeEnsaio();
  portes.entrega.zonas[0].portes = 7;
  assert.equal((await checkout(pedidoDoSite({ total_cents: 3200 }), { catalogo: portes })).r.status, 409);
});

test('uma escolha que mudou entre o carrinho e o «Pagar»: a frase das regras (400) com o campo e a linha; sem Stripe nem escritas', async () => {
  // o tecido deixou de estar à venda
  const semTecido = catalogoDeEnsaio();
  semTecido.tecidos.find((t) => t.id === 'musselina-branca').disponivel = false;
  let x = await checkout(pedidoDoSite({ total_cents: 3200 }), { catalogo: semTecido });
  assert.equal(x.r.status, 400);
  assert.equal(typeof x.r.json.erro, 'string');
  assert.equal(x.r.json.campo, 'tecido');
  assert.equal(x.r.json.linha, 0);
  assert.equal(x.stripe.pedidos.length, 0);
  assert.equal(x.env.ORDERS.escritas, 0);
  // o produto saiu do site
  const semProduto = catalogoDeEnsaio();
  delete semProduto.produtos['almofada-nuvem'];
  x = await checkout(pedidoDoSite({ total_cents: 3200 }), { catalogo: semProduto });
  assert.deepEqual(x.r.json, { erro: 'Este produto não se compra no site.', linha: 0 });
  assert.equal(x.r.status, 400);
  // o meio de pagamento já não se mostra
  const sem = catalogoDeEnsaio();
  sem.loja.pagamentos = ['mbway'];
  x = await checkout(pedidoDoSite({ pagamento: 'cartao' }), { catalogo: sem });
  assert.deepEqual(x.r.json, { erro: 'Escolha a forma de pagamento.', campo: 'pagamento' });
});

test('só a zona «pt» paga: «europa» é sob consulta (400), sem Stripe', async () => {
  const { r, stripe } = await checkout(pedidoDoSite({ zona: 'europa', total_cents: 3200 }));
  assert.equal(r.status, 400);
  assert.equal(r.json.campo, 'zona');
  assert.match(r.json.erro, /sob consulta/);
  assert.equal(stripe.pedidos.length, 0);
});

test('a sessão da Stripe: o meio escolhido, em português, meia hora, os endereços de volta, uma linha por peça com o resumo, os portes à parte', async () => {
  const antes = Math.floor(Date.now() / 1000);
  const pedido = pedidoDoSite({
    linhas: [linhaDoSite({ qtd: 2, notas: 'Embrulho para oferta' }), velaDoSite(), linhaDoSite({ slug: 'colcha-dupla-face', opcoes: { tamanho: 1 }, detalhes: 'combinar', texto: 'Ana', tecido: 'musselina-cru' })],
    pagamento: 'multibanco',
  });
  const { r, enc, stripe } = await checkout(pedido);
  assert.equal(r.status, 200, r.texto);
  const s = stripe.sessoes.get(enc.stripe.session_id);
  const p = s.params;
  assert.equal(p.get('ui_mode'), 'hosted_page');
  assert.equal(p.get('mode'), 'payment');
  assert.equal(p.get('locale'), 'pt');
  assert.deepEqual(p.getAll('payment_method_types[]'), ['multibanco']);
  assert.equal(p.get('customer_email'), 'ana@exemplo.pt');
  assert.equal(p.get('client_reference_id'), enc.encomenda);
  assert.equal(p.get('metadata[encomenda]'), enc.encomenda);
  assert.equal(p.get('payment_intent_data[metadata][encomenda]'), enc.encomenda);
  assert.equal(p.get('payment_intent_data[description]'), `Encomenda ${enc.encomenda} — mim'arte`);
  assert.equal(p.get('success_url'), `${SITE}/obrigado/?e=${enc.encomenda}&c=${enc.chave}&s={CHECKOUT_SESSION_ID}`);
  assert.equal(p.get('cancel_url'), `${SITE}/finalizar/?cancelado=${enc.encomenda}&c=${enc.chave}`);
  const expira = Number(p.get('expires_at'));
  assert.ok(expira >= antes + DURACAO_SESSAO_SEGUNDOS && expira <= antes + DURACAO_SESSAO_SEGUNDOS + MARGEM_SESSAO_SEGUNDOS + 5, `expira em ${expira - antes} s`);
  assert.equal(s.idem, `chk_${enc.encomenda}`);
  assert.equal(stripe.pedidos[0].versao, '2026-08-26.dahlia');
  // uma linha por peça: o nome, a quantidade, o preço da unidade e o resumo na descrição
  assert.equal(p.get('line_items[0][quantity]'), '2');
  assert.equal(p.get('line_items[0][price_data][currency]'), 'eur');
  assert.equal(p.get('line_items[0][price_data][unit_amount]'), '2600');
  assert.equal(p.get('line_items[0][price_data][product_data][name]'), 'Almofada nuvem');
  assert.equal(p.get('line_items[0][price_data][product_data][description]'), 'Tecido: Musselina branca');
  assert.equal(p.get('line_items[1][price_data][product_data][description]'), 'Cor do laço: Verde-oliva · Nome: Matilde · Data: 20.03.2030');
  assert.equal(p.get('line_items[2][price_data][unit_amount]'), '4400');
  assert.equal(p.get('line_items[2][price_data][product_data][description]'), 'Tamanho: Mini berço, 50×80 cm · Tecido: Musselina cru · Nome a bordar: Ana');
  assert.deepEqual(nomesDasLinhas(p), ['Almofada nuvem', 'Vela de batismo', 'Colcha dupla face', 'Portes (CTT)']);
  assert.equal(p.get('line_items[3][quantity]'), '1');
  assert.equal(p.get('line_items[3][price_data][unit_amount]'), String(enc.portes_cents));
  // o total da Stripe é o da encomenda
  const somaDaStripe = [0, 1, 2, 3].reduce((t, i) => t + Number(p.get(`line_items[${i}][quantity]`)) * Number(p.get(`line_items[${i}][price_data][unit_amount]`)), 0);
  assert.equal(somaDaStripe, enc.total_cents);
  assert.equal(enc.portes_cents, 850, 'a colcha é volumosa');
  // para a Stripe só vai o que ela precisa: nem as notas, nem o telefone, o NIF ou a morada
  assert.ok(![...p.values()].some((v) => v.includes('Embrulho para oferta')), 'as notas do cliente não vão para a Stripe');
  assert.ok(![...p.values()].some((v) => v.includes('912345678') || v.includes('Rua das Flores')), 'nem o telefone nem a morada');
});

test('cada meio de pagamento abre a página só com ele: mbway → mb_way, multibanco → multibanco, cartao → card', async () => {
  for (const [pagamento, metodo] of [['mbway', 'mb_way'], ['multibanco', 'multibanco'], ['cartao', 'card']]) {
    const { r, enc, stripe } = await checkout(pedidoDoSite({ pagamento }));
    assert.equal(r.status, 200, r.texto);
    assert.deepEqual(stripe.sessoes.get(enc.stripe.session_id).params.getAll('payment_method_types[]'), [metodo]);
    assert.equal(enc.pagamento, pagamento);
    assert.equal(enc.metodo, metodo);
  }
});

test('descricaoDaLinha: o resumo juntado por « · », sem a nota do cliente, cortado a 500', () => {
  assert.equal(descricaoDaLinha({ resumo: ['Tecido: Musselina branca', 'Nome: Matilde'] }), 'Tecido: Musselina branca · Nome: Matilde');
  assert.equal(descricaoDaLinha({ resumo: ['Tecido: X', 'Nota: Ligar antes'], escolha: { notas: 'Ligar antes' } }), 'Tecido: X', 'a nota nunca vai');
  assert.equal(descricaoDaLinha({ resumo: [] }), '');
  assert.equal(descricaoDaLinha({}), '');
  assert.equal(descricaoDaLinha({ resumo: ['a'.repeat(400), 'b'.repeat(400)] }).length, 500);
});

test('a encomenda gravada tem a forma do §4 (as linhas com o resumo, as contas, o prazo, quem vende), e os índices no KV', async () => {
  const { r, enc, env } = await checkout(pedidoDoSite({ linhas: [linhaDoSite({ notas: 'Ligar antes' }), velaDoSite()] }));
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(Object.keys(enc).sort(), ['actualizada_em', 'avisos', 'chave', 'cliente', 'criada_em', 'empresa', 'encomenda', 'estado', 'historico', 'linhas', 'metodo', 'notas_painel', 'pagamento', 'portes_cents', 'prazo', 'stripe', 'subtotal_cents', 'termos', 'total_cents', 'unidades', 'v', 'versao', 'zona'].sort());
  assert.equal(enc.v, 1);
  assert.equal(enc.versao, 1);
  assert.equal(enc.zona, 'pt');
  assert.deepEqual(enc.linhas[0], {
    slug: 'almofada-nuvem', nome: 'Almofada nuvem', qtd: 1,
    escolha: { opcoes: {}, tecido: 'musselina-branca', detalhes: '', linha: '', laco: '', renda: '', texto: '', data: '', notas: 'Ligar antes' },
    resumo: ['Tecido: Musselina branca'], unitario_cents: 2600, total_cents: 2600,
  });
  assert.ok(!enc.linhas[0].resumo.some((x) => /^Nota/.test(x)), 'o resumo nunca leva as notas: estão só em escolha.notas');
  assert.equal(enc.prazo, 'cerca de 3 semanas (4 a 5 nas encomendas maiores)');
  assert.deepEqual(enc.empresa, { nome: 'Ateliê de Ensaio, Lda.', nif: '500000000', email: 'loja@exemplo.pt' });
  assert.deepEqual(enc.cliente, clienteValido({ nif: '' }));
  assert.deepEqual(enc.termos, { pagina: `${SITE}/termos/`, aceites_em: enc.criada_em });
  assert.deepEqual(enc.historico, [{ em: enc.criada_em, estado: 'pendente', por: 'site' }]);
  assert.deepEqual(enc.stripe, { session_id: enc.stripe.session_id });
  assert.deepEqual(enc.avisos, {});
  assert.deepEqual(enc.notas_painel, []);
  assert.match(enc.encomenda, new RegExp(`^MA-${enc.criada_em.slice(0, 4)}`));
  // o KV: a cópia com os metadados da lista, e o índice da sessão
  const kv = env.ORDERS.dados.get(`order:${enc.encomenda}`);
  assert.deepEqual(JSON.parse(kv.valor), enc);
  assert.equal(kv.metadata.estado, 'pendente');
  assert.equal(kv.metadata.telefone, '912345678');
  assert.equal(env.ORDERS.dados.get(`session:${enc.stripe.session_id}`).valor, enc.encomenda);
});

test('sem a STRIPE_SECRET_KEY: 503 «O pagamento no site ainda não está ligado.», sem ler o catálogo', async () => {
  const { r, stripe, env } = await checkout(pedidoDoSite(), { env: envWorker({ STRIPE_SECRET_KEY: '' }) });
  assert.equal(r.status, 503);
  assert.deepEqual(r.json, { erro: 'O pagamento no site ainda não está ligado.' });
  assert.equal(stripe.pedidos.length, 0);
  assert.equal(env.ORDERS.escritas, 0);
});

test('o catálogo por ler (404 ou outro contrato): 503 com a frase; a Stripe recusa a sessão: 502 e nada gravado; o objeto em baixo: 503 e a página fecha-se', async () => {
  let x = await checkout(pedidoDoSite(), { catalogo: null });
  assert.equal(x.r.status, 503);
  assert.deepEqual(x.r.json, { erro: 'Não conseguimos confirmar os preços agora. Tente daqui a um minuto.' });
  x = await checkout(pedidoDoSite(), { catalogo: catalogoDeEnsaio({ contrato: 2 }) });
  assert.equal(x.r.status, 503);
  assert.equal(x.stripe.pedidos.length, 0);

  rede = redeFalsa();
  rede.stripe.falhas.sessao = () => Response.json({ error: { message: 'Invalid payment_method_types' } }, { status: 400 });
  const env = envWorker();
  const r = await pedir(worker, env, 'POST', '/checkout', { corpo: pedidoDoSite() });
  assert.equal(r.status, 502);
  assert.deepEqual(r.json, { erro: 'Não conseguimos abrir o pagamento. Tente outra vez daqui a pouco.' });
  assert.equal(env.ORDERS.escritas, 0, 'nada gravado');
  rede.repor();

  rede = redeFalsa();
  const env2 = envWorker();
  env2.ENCOMENDA.antes = (id, corpo) => { if (corpo.op === 'gravar') throw new Error('o objeto não respondeu'); };
  const r2 = await pedir(worker, env2, 'POST', '/checkout', { corpo: pedidoDoSite() });
  assert.equal(r2.status, 503);
  assert.deepEqual(r2.json, { erro: 'Não conseguimos registar a encomenda agora. Tente daqui a pouco.' });
  const [sessao] = [...rede.stripe.sessoes.values()];
  assert.equal(sessao.status, 'expired', 'a página da Stripe fecha-se: ninguém paga uma encomenda que não ficou registada');
});

test('um pedido mal feito: o corpo não é JSON (400), demasiado grande (413), com o erro da validação tal e qual', async () => {
  rede = redeFalsa();
  const env = envWorker();
  const mau = await pedir(worker, env, 'POST', '/checkout', { corpo: 'isto não é json' });
  assert.equal(mau.status, 400);
  assert.deepEqual(mau.json, { erro: 'Pedido inválido.' });
  const grande = await pedir(worker, env, 'POST', '/checkout', { corpo: JSON.stringify({ x: 'a'.repeat(70 * 1024) }) });
  assert.equal(grande.status, 413);
  const semNome = await pedir(worker, env, 'POST', '/checkout', { corpo: pedidoDoSite({ cliente: clienteValido({ nome: '' }) }) });
  assert.deepEqual(semNome.json, { erro: 'Escreva o seu nome.', campo: 'nome' });
  assert.equal(semNome.status, 400);
  assert.equal(rede.stripe.pedidos.length, 0);
});

test('o travão: o binding da Cloudflare diz que não → 429; sem binding (ou a falhar), o de memória trava ao 11.º pedido do mesmo IP', async () => {
  rede = redeFalsa();
  const env = envWorker({ TRAVAO_CHECKOUT: { limit: async () => ({ success: false }) } });
  const r = await pedir(worker, env, 'POST', '/checkout', { corpo: pedidoDoSite() });
  assert.equal(r.status, 429);
  assert.deepEqual(r.json, { erro: 'Foram muitos pedidos seguidos. Espere um minuto e tente outra vez.' });
  assert.equal(rede.stripe.pedidos.length, 0);

  const avariado = envWorker({ TRAVAO_CHECKOUT: { limit: async () => { throw new Error('em baixo'); } } });
  const estados = [];
  for (let i = 0; i < 11; i++) {
    const x = await pedir(worker, avariado, 'POST', '/checkout', { corpo: { linhas: [] }, cabecalhos: { 'CF-Connecting-IP': '2001:db8:1:2:3:4:5:6' } });
    estados.push(x.status);
  }
  assert.deepEqual(estados, [...Array(10).fill(400), 429]);
  // a mesma rede /64 do IPv6 conta junta
  const outro = await pedir(worker, avariado, 'POST', '/checkout', { corpo: { linhas: [] }, cabecalhos: { 'CF-Connecting-IP': '2001:db8:1:2:ffff::1' } });
  assert.equal(outro.status, 429);
  // e o binding conta pela chave da rede
  const chaves = [];
  const contado = envWorker({ TRAVAO_CHECKOUT: { limit: async ({ key }) => { chaves.push(key); return { success: true }; } } });
  await pedir(worker, contado, 'POST', '/checkout', { corpo: { linhas: [] }, cabecalhos: { 'CF-Connecting-IP': '2001:DB8:1:2:3:4:5:6' } });
  await pedir(worker, contado, 'POST', '/checkout', { corpo: { linhas: [] }, cabecalhos: { 'CF-Connecting-IP': '198.51.100.7' } });
  assert.deepEqual(chaves, ['checkout:2001:db8:1:2::/64', 'checkout:198.51.100.7']);
});

test('CORS: só as origens de ALLOWED_ORIGINS; OPTIONS nas rotas públicas; outra origem 403; sem Origin segue sem cabeçalhos', async () => {
  rede = redeFalsa();
  const env = envWorker({ ALLOWED_ORIGINS: `${ORIGEM}, http://127.0.0.1:8987` });
  for (const rota of ['/checkout', '/encomenda', '/encomenda/desistir']) {
    const o = await pedir(worker, env, 'OPTIONS', rota, { cabecalhos: { Origin: ORIGEM } });
    assert.equal(o.status, 204, rota);
    assert.equal(o.headers.get('Access-Control-Allow-Origin'), ORIGEM);
    assert.equal(o.headers.get('Access-Control-Allow-Methods'), 'GET, POST, OPTIONS');
    assert.equal(o.headers.get('Vary'), 'Origin');
  }
  assert.equal((await pedir(worker, env, 'OPTIONS', '/painel/saude', { cabecalhos: { Origin: ORIGEM } })).status, 401, 'o painel não é para browsers');
  assert.equal((await pedir(worker, env, 'OPTIONS', '/outra', { cabecalhos: { Origin: ORIGEM } })).status, 404);
  const ensaio = await pedir(worker, env, 'POST', '/checkout', { corpo: pedidoDoSite(), cabecalhos: { Origin: 'http://127.0.0.1:8987' } });
  assert.equal(ensaio.status, 200);
  assert.equal(ensaio.headers.get('Access-Control-Allow-Origin'), 'http://127.0.0.1:8987');
  const fora = await pedir(worker, env, 'POST', '/checkout', { corpo: pedidoDoSite(), cabecalhos: { Origin: 'https://outro.exemplo' } });
  assert.equal(fora.status, 403);
  assert.deepEqual(fora.json, { erro: 'Origem não autorizada.' });
  const semOrigem = await pedir(worker, env, 'GET', '/');
  assert.deepEqual(semOrigem.json, { ok: true, servico: 'mimarte-encomendas' });
  assert.equal(semOrigem.headers.get('Access-Control-Allow-Origin'), null);
  // os erros também levam o CORS (o browser só os lê assim)
  const erro = await pedir(worker, env, 'POST', '/checkout', { corpo: { linhas: [] }, cabecalhos: { Origin: ORIGEM } });
  assert.equal(erro.headers.get('Access-Control-Allow-Origin'), ORIGEM);
  assert.equal((await pedir(worker, env, 'GET', '/checkout')).status, 405);
  assert.deepEqual((await pedir(worker, env, 'GET', '/nada')).json, { erro: 'Rota desconhecida.' });
});

test('um erro não previsto: 500 com a frase (e o CORS), sem rebentar', async () => {
  rede = redeFalsa();
  const env = envWorker();
  env.ENCOMENDA.antes = () => { throw new Error('rebentou'); };
  const r = await pedir(worker, env, 'POST', '/checkout', { corpo: pedidoDoSite(), cabecalhos: { Origin: ORIGEM } });
  assert.equal(r.status, 500);
  assert.deepEqual(r.json, { erro: 'Não conseguimos tratar o pedido agora. Tente outra vez daqui a pouco.' });
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGEM);
});

test('dois pedidos iguais seguidos são duas encomendas, com números e sessões diferentes', async () => {
  rede = redeFalsa();
  const env = envWorker();
  const a = await registar(worker, env);
  const b = await registar(worker, env);
  assert.notEqual(a.encomenda, b.encomenda);
  assert.notEqual(a.sessao, b.sessao);
});

test('o index exporta os objetos duráveis (Encomenda e Contador) e mais nada de códigos', async () => {
  const m = await import('../index.js');
  assert.equal(typeof m.Encomenda, 'function');
  assert.equal(typeof m.Contador, 'function');
  assert.equal(m.Codigos, undefined);
  assert.equal(typeof m.default.fetch, 'function');
});
