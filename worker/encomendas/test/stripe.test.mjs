/* A Stripe: a codificação que ela exige, a assinatura dos webhooks e o webhook conduzido de ponta a ponta — pago, pago
   depois (Multibanco), expirado, falhado, reembolsado (todo e em parte), repetido, fora de ordem, pago depois de anulada,
   um email que falha (500, e a reentrega só repete esse), uma sessão que não é nossa, a referência Multibanco no
   requires_action e no GET /encomenda, e o «Falta pagar» que não se mandou (sem binding, sem remetente, a Cloudflare a
   recusar): não conta para o travão e um evento seguinte ainda o manda. */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../index.js';
import { formEncode, verificarAssinatura, assinar, EVENTOS, aplicarEvento, eDestaEncomenda, multibancoDe, stripeFetch } from '../stripe.js';
import { MAX_EMAILS_POR_PAGAR, podeAvisarCliente, devolverAviso, dataCurta } from '../email.js';
import {
  envWorker, emailFalso, redeFalsa, pedir, webhook, bearer, registar, pedidoDoSite, clienteValido, lerDoObjecto, eventoDaSessao, eventoMultibanco,
  eventoReembolso, eventoReembolsoFalhado, MB, LOJA_EMAIL, SEGREDO_WEBHOOK,
} from './ajuda.mjs';

let rede;
afterEach(() => { if (rede) rede.repor(); rede = null; });

const CLIENTE = 'ana@exemplo.pt';

test('formEncode: a Stripe não aceita JSON, tem de sair aninhado', () => {
  assert.equal(formEncode({ mode: 'payment' }), 'mode=payment');
  assert.equal(formEncode({ a: { b: { c: 1 } } }), 'a%5Bb%5D%5Bc%5D=1');
  assert.equal(formEncode({ line_items: [{ quantity: 2, price_data: { currency: 'eur', unit_amount: 1990 } }] }),
    'line_items%5B0%5D%5Bquantity%5D=2&line_items%5B0%5D%5Bprice_data%5D%5Bcurrency%5D=eur&line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=1990');
  assert.equal(formEncode({ payment_method_types: ['mb_way'] }), 'payment_method_types%5B%5D=mb_way');
  assert.equal(formEncode({ a: 1, b: null, c: undefined, d: '' }), 'a=1');
  assert.ok(formEncode({ n: 'Colcha «dupla face» & mais' }).includes('%C2%AB'));
});

test('stripeFetch: a versão da API fixada (2026-08-26.dahlia), a chave sem espaços, e o erro da Stripe com o estado e o código', async () => {
  rede = redeFalsa();
  await stripeFetch({ STRIPE_SECRET_KEY: ' sk_test_x \n' }, '/checkout/sessions/cs_x', { method: 'GET' }).catch(() => {});
  assert.equal(rede.stripe.pedidos[0].versao, '2026-08-26.dahlia');
  assert.equal(rede.chamadas[0].init.headers.Authorization, 'Bearer sk_test_x');
  await stripeFetch({ STRIPE_SECRET_KEY: 'k', STRIPE_API_VERSION: '2030-01-01.x' }, '/checkout/sessions/cs_x', { method: 'GET' }).catch(() => {});
  assert.equal(rede.stripe.pedidos[1].versao, '2030-01-01.x');
  rede.stripe.falhas.ler = () => Response.json({ error: { message: 'No such thing', code: 'resource_missing' } }, { status: 404 });
  await assert.rejects(stripeFetch({ STRIPE_SECRET_KEY: 'k' }, '/checkout/sessions/cs_x', { method: 'GET' }), (e) => e.status === 404 && e.codigo === 'resource_missing' && /No such thing/.test(e.message));
});

const AGORA = 1_800_000_000;
test('verificarAssinatura: HMAC sobre o corpo cru, com tolerância de 5 minutos e duas v1 na rotação do segredo', async () => {
  const corpo = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: 'cs_1' } } });
  const boa = `t=${AGORA},v1=${await assinar(corpo, AGORA, SEGREDO_WEBHOOK)}`;
  assert.equal((await verificarAssinatura(corpo, boa, SEGREDO_WEBHOOK, AGORA)).id, 'evt_1');
  assert.ok(await verificarAssinatura(corpo, boa, SEGREDO_WEBHOOK, AGORA + 299));
  await assert.rejects(verificarAssinatura(corpo, boa, SEGREDO_WEBHOOK, AGORA + 301), /tolerância/);
  await assert.rejects(verificarAssinatura(corpo.replace('cs_1', 'cs_2'), boa, SEGREDO_WEBHOOK, AGORA), /inválida/);
  await assert.rejects(verificarAssinatura(corpo, `t=${AGORA},v1=${await assinar(corpo, AGORA, 'whsec_outro')}`, SEGREDO_WEBHOOK, AGORA), /inválida/);
  await assert.rejects(verificarAssinatura(corpo, null, SEGREDO_WEBHOOK, AGORA), /ausente/);
  await assert.rejects(verificarAssinatura(corpo, 'lixo', SEGREDO_WEBHOOK, AGORA), /malformada/);
  assert.ok(await verificarAssinatura(corpo, `t=${AGORA},v1=${await assinar(corpo, AGORA, 'whsec_velho')},v1=${await assinar(corpo, AGORA, SEGREDO_WEBHOOK)}`, SEGREDO_WEBHOOK, AGORA));
});

test('os sete eventos do contrato (§7)', () => {
  assert.deepEqual([...EVENTOS].sort(), ['charge.refunded', 'checkout.session.async_payment_failed', 'checkout.session.async_payment_succeeded', 'checkout.session.completed', 'checkout.session.expired', 'payment_intent.requires_action', 'refund.failed']);
});

test('o webhook à porta: só POST, 503 sem o segredo, 400 com a assinatura errada', async () => {
  rede = redeFalsa();
  const env = envWorker();
  const r = await worker.fetch(new Request('https://x.test/stripe/webhook'), env);
  assert.equal(r.status, 405);
  assert.equal((await webhook(worker, envWorker({ STRIPE_WEBHOOK_SECRET: '' }), { id: 'evt_x', type: 'checkout.session.expired' })).status, 503);
  assert.equal((await webhook(worker, env, { id: 'evt_x', type: 'checkout.session.expired' }, { segredo: 'whsec_outro' })).status, 400);
  assert.equal((await webhook(worker, env, { type: 'checkout.session.expired' })).status, 400, 'um evento sem id não vale');
});

/* Uma encomenda pendente, aberta pelo /checkout, com a sessão e o env prontos; as chamadas à Stripe ficam a zero. */
async function pendente(pedido = pedidoDoSite(), extra = {}) {
  rede = redeFalsa();
  const env = envWorker(extra);
  const x = await registar(worker, env, pedido);
  rede.stripe.pedidos.length = 0;
  return { env, ...x, ler: () => lerDoObjecto(env, x.encomenda), emails: () => env.EMAIL.enviados };
}
const assuntos = (emails) => emails.map((m) => `${m.to} | ${m.subject}`);

test('a sessão paga marca «paga», avisa o cliente e a loja UMA vez; o evento repetido não repete nada', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  const evento = eventoDaSessao('completed', encomenda, sessao, { paga: true, metodo: 'mb_way' });
  const r = await webhook(worker, env, evento);
  assert.equal(r.status, 200, r.texto);
  const enc = await ler();
  assert.equal(enc.estado, 'paga');
  assert.equal(enc.stripe.metodo, 'mb_way');
  assert.equal(enc.stripe.payment_intent, 'pi_1');
  assert.ok(enc.stripe.pago_em);
  assert.deepEqual(enc.historico.map((h) => [h.estado, h.por]), [['pendente', 'site'], ['paga', 'stripe']]);
  assert.deepEqual(assuntos(emails()), [`${CLIENTE} | Encomenda paga — ${encomenda}`, `${LOJA_EMAIL} | Encomenda paga ${encomenda} — 32,00 €`]);
  assert.deepEqual({ ...enc.avisos.paga, em: 'x' }, { em: 'x', cliente: 'enviado', loja: 'enviado' });
  assert.equal(env.ORDERS.dados.get('pi:pi_1').valor, encomenda);
  assert.equal((await webhook(worker, env, evento)).texto, 'repetido');
  // o mesmo facto noutro evento (a Stripe manda às vezes dois): sem emails novos
  assert.equal((await webhook(worker, env, eventoDaSessao('async_payment_succeeded', encomenda, sessao, { paga: true }))).status, 200);
  assert.equal(emails().length, 2);
  // e a lista do painel já diz «paga»
  assert.equal(env.ORDERS.dados.get(`order:${encomenda}`).metadata.estado, 'paga');
});

test('o meio de pagamento: da sessão (um só meio), do da cobrança sem ele, e, sem nenhum, o do pedido (enc.metodo) nos emails', async () => {
  const { env, encomenda, sessao, ler } = await pendente();
  rede.stripe.pis.set('pi_1', { id: 'pi_1', latest_charge: { payment_method_details: { type: 'mb_way' } } });
  const evento = eventoDaSessao('completed', encomenda, sessao, { paga: true, extra: { payment_method_types: [] } });
  assert.equal((await webhook(worker, env, evento)).status, 200);
  const enc = await ler();
  assert.equal(enc.stripe.metodo, 'mb_way');
  assert.ok(rede.stripe.pedidos.some((p) => p.caminho === '/payment_intents/pi_1' && p.url.includes('expand%5B%5D=latest_charge')));
  // a cobrança também não diz: stripe.metodo fica por preencher e o email usa o meio do pedido (enc.metodo)
  rede.repor();
  const y = await pendente(pedidoDoSite({ pagamento: 'cartao', cliente: clienteValido({ email: 'rui@exemplo.pt' }) }));
  assert.equal((await webhook(worker, y.env, eventoDaSessao('completed', y.encomenda, y.sessao, { paga: true, pi: 'pi_sem', extra: { payment_method_types: [] } }))).status, 200);
  const e2 = await y.ler();
  assert.equal(e2.stripe.metodo, undefined);
  assert.equal(e2.metodo, 'card');
  assert.match(y.emails().find((m) => m.to === LOJA_EMAIL).text, /Pagamento: cartão/);
});

test('o Multibanco (Review Focus 2): a sessão completa sem pagar fica «pendente»; a referência chega no requires_action (grava, e «Falta pagar» UMA vez) e no GET /encomenda; o pagamento chega dias depois (paga + os dois emails)', async () => {
  const { env, encomenda, chave, sessao, ler, emails } = await pendente(pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(sessao, { paga: false, pi: 'pi_mb' });
  assert.equal((await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { pi: 'pi_mb', metodo: 'multibanco' }))).status, 200);
  assert.equal((await ler()).estado, 'pendente');
  assert.equal(emails().length, 0, 'completar sem pagar, sem referência, não manda nada');
  const ref = eventoMultibanco(encomenda, { pi: 'pi_mb' });
  assert.equal((await webhook(worker, env, ref)).status, 200);
  let enc = await ler();
  assert.deepEqual(enc.stripe.multibanco, { entidade: '12345', referencia: '123 456 789', validade: 1800600000, url: MB.hosted_voucher_url });
  assert.deepEqual(assuntos(emails()), [`${CLIENTE} | Falta pagar: referência Multibanco da encomenda ${encomenda}`]);
  const mail = emails()[0];
  assert.match(mail.text, /Entidade: 12345/);
  assert.match(mail.text, /Referência: 123 456 789/);
  assert.match(mail.text, /Valor: 32,00 €/);
  assert.ok(mail.text.includes(`Válida até: ${dataCurta(1800600000)}`), 'a validade vem da Stripe');
  assert.equal(mail.to, CLIENTE);
  assert.deepEqual({ ...enc.avisos.porPagar, em: 'x' }, { em: 'x', cliente: 'enviado', loja: 'não se aplica' });
  // a referência no «obrigado»
  const v = await pedir(worker, env, 'GET', `/encomenda?e=${encomenda}&c=${chave}`);
  assert.deepEqual(v.json.multibanco, { entidade: '12345', referencia: '123 456 789', validade: 1800600000 });
  // a mesma referência noutro evento, e a sessão a completar-se outra vez: o email não se repete
  assert.equal((await webhook(worker, env, eventoMultibanco(encomenda, { pi: 'pi_mb' }))).status, 200);
  assert.equal((await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { pi: 'pi_mb', metodo: 'multibanco' }))).status, 200);
  assert.equal(emails().length, 1);
  // pago no banco, dias depois
  assert.equal((await webhook(worker, env, eventoDaSessao('async_payment_succeeded', encomenda, sessao, { paga: true, pi: 'pi_mb', metodo: 'multibanco' }))).status, 200);
  enc = await ler();
  assert.equal(enc.estado, 'paga');
  assert.equal(enc.stripe.metodo, 'multibanco');
  assert.equal(emails().length, 3, 'a referência + «paga» ao cliente e à loja');
  assert.deepEqual(assuntos(emails()).slice(1), [`${CLIENTE} | Encomenda paga — ${encomenda}`, `${LOJA_EMAIL} | Encomenda paga ${encomenda} — 32,00 €`]);
  const depois = await pedir(worker, env, 'GET', `/encomenda?e=${encomenda}&c=${chave}`);
  assert.equal(depois.json.estado, 'paga');
  assert.equal(depois.json.multibanco, undefined, 'paga: já não se mostra a referência');
  // um requires_action atrasado depois de pago não manda «Falta pagar»
  assert.equal((await webhook(worker, env, eventoMultibanco(encomenda, { pi: 'pi_mb', id: 'evt_mb_tarde' }))).status, 200);
  assert.equal(emails().length, 3);
});

test('o «Falta pagar» que não se mandou (sem binding, sem remetente, a Cloudflare a recusar) não conta como mandado nem para o travão; um evento seguinte ainda o manda', async () => {
  rede = redeFalsa();
  const env = envWorker();
  const email = env.EMAIL;
  const x = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco' }));
  // 1) sem o binding EMAIL: nada vai, nada fica gravado como mandado; 200 (não adianta a Stripe reentregar)
  env.EMAIL = undefined;
  assert.equal((await webhook(worker, env, eventoMultibanco(x.encomenda, { pi: 'pi_a', id: 'evt_a' }))).status, 200);
  let enc = await lerDoObjecto(env, x.encomenda);
  assert.equal(enc.stripe.multibanco.referencia, '123 456 789', 'a referência grava-se na mesma');
  assert.equal(enc.avisos.porPagar, undefined, 'não se marca como mandado');
  // 2) sem remetente
  env.EMAIL = email;
  env.FROM_EMAIL = ' ';
  assert.equal((await webhook(worker, env, eventoMultibanco(x.encomenda, { pi: 'pi_a', id: 'evt_b' }))).status, 200);
  assert.equal((await lerDoObjecto(env, x.encomenda)).avisos.porPagar, undefined);
  assert.equal(email.enviados.length, 0);
  // 3) tantas vezes quantas o travão deixa e mais uma: nada disto gastou o limite (o endereço ainda pode receber MAX por dia)
  env.EMAIL = undefined;
  for (let i = 0; i < MAX_EMAILS_POR_PAGAR + 1; i++) await webhook(worker, env, eventoMultibanco(x.encomenda, { pi: 'pi_a', id: `evt_sem_${i}` }));
  env.EMAIL = email;
  env.FROM_EMAIL = 'encomendas@mimarte.example';
  // 4) a Cloudflare recusa: 500 (a Stripe reentrega), «falhou» fica registado — mas também não gasta o limite
  email.falhar = () => true;
  for (let i = 0; i < MAX_EMAILS_POR_PAGAR + 1; i++) {
    assert.equal((await webhook(worker, env, eventoMultibanco(x.encomenda, { pi: 'pi_a', id: `evt_falha_${i}` }))).status, 500);
  }
  enc = await lerDoObjecto(env, x.encomenda);
  assert.equal(enc.avisos.porPagar.cliente, 'falhou');
  assert.equal(email.enviados.length, 0);
  // 5) tudo bem outra vez: um requires_action novo manda-o, uma vez, sem «travado»
  email.falhar = null;
  assert.equal((await webhook(worker, env, eventoMultibanco(x.encomenda, { pi: 'pi_a', id: 'evt_certo' }))).status, 200);
  assert.deepEqual(assuntos(email.enviados), [`${CLIENTE} | Falta pagar: referência Multibanco da encomenda ${x.encomenda}`]);
  enc = await lerDoObjecto(env, x.encomenda);
  assert.equal(enc.avisos.porPagar.cliente, 'enviado');
  assert.equal(await podeAvisarCliente(env, CLIENTE), true, 'ainda resta travão');
});

test('o «Falta pagar» que não se mandou: um evento da SESSÃO (completed sem pagar) também o manda depois, e uma vez', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente(pedidoDoSite({ pagamento: 'multibanco' }));
  const binding = env.EMAIL;
  env.EMAIL = undefined;
  rede.stripe.completar(sessao, { paga: false, pi: 'pi_mb' });
  assert.equal((await webhook(worker, env, eventoMultibanco(encomenda, { pi: 'pi_mb' }))).status, 200);
  assert.equal((await ler()).avisos.porPagar, undefined);
  env.EMAIL = binding;
  assert.equal((await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { pi: 'pi_mb', metodo: 'multibanco' }))).status, 200);
  assert.deepEqual(assuntos(emails()), [`${CLIENTE} | Falta pagar: referência Multibanco da encomenda ${encomenda}`]);
  assert.equal((await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { pi: 'pi_mb', metodo: 'multibanco', id: 'evt_outra_vez' }))).status, 200);
  assert.equal(emails().length, 1);
});

test('duas entregas AO MESMO TEMPO (o ensaio de 10 dez: o requires_action e a sessão completa no mesmo segundo) mandam o «Falta pagar» UMA vez; uma reserva que ficou (a entrega morreu a meio) deixa de valer', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente(pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(sessao, { paga: false, pi: 'pi_mb' });
  // o email da 1.ª entrega fica a meio (a Cloudflare demora) até a 2.ª chegar ao mesmo ponto
  const real = env.EMAIL.send.bind(env.EMAIL);
  let soltar, chegou;
  const portao = new Promise((r) => { soltar = r; });
  const aMeio = new Promise((r) => { chegou = r; });
  env.EMAIL.send = async (msg) => { chegou(); await portao; return real(msg); };
  const primeira = webhook(worker, env, eventoMultibanco(encomenda, { pi: 'pi_mb', id: 'evt_ra' }));
  await aMeio;
  const segunda = webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { pi: 'pi_mb', metodo: 'multibanco', id: 'evt_cs' }));
  await new Promise((r) => setTimeout(r, 30));
  soltar();
  const [a, b] = await Promise.all([primeira, segunda]);
  assert.equal(a.status, 200, a.texto);
  // a que encontra a reserva viva de outra responde com erro (a Stripe reentrega); a encomenda já ficou «pendente» com a referência
  assert.equal(b.status, 503, 'reserva viva de outra entrega: não 2xx, para a Stripe reentregar');
  assert.deepEqual(assuntos(emails()), [`${CLIENTE} | Falta pagar: referência Multibanco da encomenda ${encomenda}`], 'um email só');
  // a reentrega, já com o aviso feito: salta-o e acaba (200), sem repetir o email
  assert.equal((await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { pi: 'pi_mb', metodo: 'multibanco', id: 'evt_cs' }))).status, 200);
  assert.equal(emails().length, 1, 'a reentrega não repete o email');
  const enc = await ler();
  assert.equal(enc.avisos.porPagar.cliente, 'enviado');
  assert.equal(enc.avisando, undefined, 'a reserva sai quando o resultado se grava');
  // uma reserva velha (a entrega que a fez morreu antes de mandar): a entrega seguinte manda
  env.EMAIL.send = real;
  const x = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco' }));
  const { alterarEncomenda } = await import('../encomenda.js');
  await alterarEncomenda(env, x.encomenda, (e) => { e.avisando = { porPagar: new Date(Date.now() - 10 * 60_000).toISOString() }; return {}; });
  assert.equal((await webhook(worker, env, eventoMultibanco(x.encomenda, { pi: 'pi_mb2', id: 'evt_velha' }))).status, 200);
  assert.equal(emails().filter((m) => m.subject.includes(x.encomenda)).length, 1, 'a reserva velha não trava o email');
  assert.equal((await lerDoObjecto(env, x.encomenda)).avisando, undefined);
});

test('se o envio rebenta (uma exceção, não um email recusado), a reserva sai e a reentrega manda o email', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente(pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(sessao, { paga: false, pi: 'pi_mb' });
  let rebentar = true;
  const loja = env.STORE_EMAIL;
  Object.defineProperty(env, 'STORE_EMAIL', { configurable: true, get() { if (rebentar) throw new Error('rebentou'); return loja; } });
  const a = await webhook(worker, env, eventoMultibanco(encomenda, { pi: 'pi_mb', id: 'evt_rebenta' }));
  assert.ok(a.status >= 500, `a Stripe tem de reentregar (${a.status})`);
  assert.equal((await ler()).avisando, undefined, 'a reserva não fica presa 2 minutos');
  rebentar = false;
  const b = await webhook(worker, env, eventoMultibanco(encomenda, { pi: 'pi_mb', id: 'evt_rebenta' }));
  assert.equal(b.status, 200, b.texto);
  assert.equal(emails().filter((m) => m.subject.includes(encomenda)).length, 1, 'a reentrega mandou o email');
});

test('devolverAviso: o contador dos «Falta pagar» devolve um (e nunca fica abaixo de zero)', async () => {
  const env = envWorker();
  for (let i = 0; i < MAX_EMAILS_POR_PAGAR; i++) assert.equal(await podeAvisarCliente(env, 'a@exemplo.pt'), true);
  assert.equal(await podeAvisarCliente(env, 'a@exemplo.pt'), false);
  await devolverAviso(env, ' A@exemplo.pt ');
  assert.equal(await podeAvisarCliente(env, 'a@exemplo.pt'), true);
  assert.equal(await podeAvisarCliente(env, 'a@exemplo.pt'), false);
  await devolverAviso(env, 'b@exemplo.pt');
  await devolverAviso(env, 'b@exemplo.pt');
  for (let i = 0; i < MAX_EMAILS_POR_PAGAR; i++) assert.equal(await podeAvisarCliente(env, 'b@exemplo.pt'), true);
  assert.equal(await podeAvisarCliente(env, 'b@exemplo.pt'), false);
  await devolverAviso({}, 'c@exemplo.pt');   // sem o contador, não rebenta
});

test('a referência Multibanco no «obrigado» antes do webhook: lê-se do PaymentIntent da sessão (?e=&c=&s= e ?s=)', async () => {
  const { env, encomenda, chave, sessao } = await pendente(pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(sessao, { paga: false, pi: 'pi_mb' });
  rede.stripe.pis.set('pi_mb', { id: 'pi_mb', next_action: { type: 'multibanco_display_details', multibanco_display_details: MB } });
  const a = await pedir(worker, env, 'GET', `/encomenda?e=${encomenda}&c=${chave}&s=${sessao}`);
  assert.equal(a.json.estado, 'pendente');
  assert.deepEqual(a.json.multibanco, { entidade: '12345', referencia: '123 456 789', validade: 1800600000 });
  const b = await pedir(worker, env, 'GET', `/encomenda?s=${sessao}`);
  assert.deepEqual(b.json.multibanco, a.json.multibanco);
  assert.equal((await lerDoObjecto(env, encomenda)).stripe.multibanco, undefined, 'mostrar não é gravar: isso é do webhook');
  // sem o s certo, não se pergunta à Stripe
  rede.stripe.pedidos.length = 0;
  await pedir(worker, env, 'GET', `/encomenda?e=${encomenda}&c=${chave}&s=cs_test_doutra_pessoa`);
  assert.equal(rede.stripe.pedidos.length, 0);
});

test('o «obrigado» segundos depois de pagar, antes do webhook: a sessão paga mostra «paga» (sem gravar)', async () => {
  const { env, encomenda, chave, sessao } = await pendente();
  rede.stripe.completar(sessao, { paga: true });
  const r = await pedir(worker, env, 'GET', `/encomenda?e=${encomenda}&c=${chave}&s=${sessao}`);
  assert.equal(r.json.estado, 'paga');
  assert.equal((await lerDoObjecto(env, encomenda)).estado, 'pendente');
});

test('expirou e falhou: o estado muda, sem emails (o §6 não os tem)', async () => {
  let x = await pendente();
  assert.equal((await webhook(worker, x.env, eventoDaSessao('expired', x.encomenda, x.sessao))).status, 200);
  assert.equal((await x.ler()).estado, 'expirou');
  assert.equal(x.emails().length, 0);
  rede.repor();
  x = await pendente(pedidoDoSite({ pagamento: 'multibanco' }));
  await webhook(worker, x.env, eventoDaSessao('completed', x.encomenda, x.sessao, { pi: 'pi_mb', metodo: 'multibanco' }));
  assert.equal((await webhook(worker, x.env, eventoDaSessao('async_payment_failed', x.encomenda, x.sessao, { pi: 'pi_mb' }))).status, 200);
  const enc = await x.ler();
  assert.equal(enc.estado, 'falhou');
  assert.deepEqual(enc.historico.map((h) => h.estado), ['pendente', 'falhou']);
  assert.equal(x.emails().length, 0);
});

test('fora de ordem (Review Focus 3): um evento atrasado nunca rebaixa (paga não volta a expirou nem a falhou; a enviada não volta a paga)', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true }));
  await webhook(worker, env, eventoDaSessao('expired', encomenda, sessao));
  await webhook(worker, env, eventoDaSessao('async_payment_failed', encomenda, sessao));
  assert.equal((await ler()).estado, 'paga');
  // a loja marca «enviada» (CTT); um pagamento repetido atrasado não a põe «paga»
  await pedir(worker, env, 'POST', `/painel/encomendas/${encomenda}/estado`, { corpo: { estado: 'enviada', por: 'loja@painel', nota: 'RR123456789PT' }, cabecalhos: bearer() });
  await webhook(worker, env, eventoDaSessao('async_payment_succeeded', encomenda, sessao, { paga: true }));
  const enc = await ler();
  assert.equal(enc.estado, 'enviada');
  assert.deepEqual(enc.historico.map((h) => h.estado), ['pendente', 'paga', 'enviada']);
  assert.equal(emails().length, 3, 'paga (2) + enviada (1), sem repetir o «Encomenda paga»');
  // e uma encomenda que expirou e depois pagou (a Stripe trocou a ordem) fica paga
  const outra = await registar(worker, env, pedidoDoSite({ cliente: clienteValido({ email: 'rui@exemplo.pt' }) }));
  await webhook(worker, env, eventoDaSessao('expired', outra.encomenda, outra.sessao));
  await webhook(worker, env, eventoDaSessao('completed', outra.encomenda, outra.sessao, { paga: true, pi: 'pi_2' }));
  assert.equal((await lerDoObjecto(env, outra.encomenda)).estado, 'paga');
});

test('pago depois de anulada: fica anulada, o histórico di-lo, e só a loja é avisada (para devolver o dinheiro)', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  rede.stripe.falhas.expirar = () => Response.json({ error: { message: 'pago entretanto' } }, { status: 400 });
  const a = await pedir(worker, env, 'POST', `/painel/encomendas/${encomenda}/estado`, { corpo: { estado: 'anulada', por: 'loja@painel', avisar: false }, cabecalhos: bearer() });
  assert.equal(a.status, 200);
  assert.equal((await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true }))).status, 200);
  const enc = await ler();
  assert.equal(enc.estado, 'anulada', 'não a põe paga');
  assert.ok(enc.stripe.pago_em);
  assert.match(enc.historico.at(-1).nota, /depois de a encomenda ser anulada: é preciso devolvê-lo/);
  assert.deepEqual(assuntos(emails()), [`${LOJA_EMAIL} | Pagamento numa encomenda anulada: ${encomenda} — 32,00 €`], 'só a loja, nunca o cliente');
  assert.match(emails()[0].text, /«Reembolsar»/);
  // a reentrega não repete
  await webhook(worker, env, eventoDaSessao('async_payment_succeeded', encomenda, sessao, { paga: true }));
  assert.equal(emails().length, 1);
  assert.equal((await ler()).historico.filter((h) => /anulada: é preciso/.test(h.nota || '')).length, 1);
});

test('o reembolso: o todo põe «reembolsada» e avisa o cliente e a loja; um parcial fica só no histórico (uma vez)', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true }));
  const parcial = eventoReembolso(encomenda, { devolvido: 1000, total: 3200 });
  assert.equal((await webhook(worker, env, parcial)).status, 200);
  let enc = await ler();
  assert.equal(enc.estado, 'paga');
  assert.equal(enc.stripe.reembolsado_cents, 1000);
  assert.equal(enc.historico.at(-1).nota, 'Reembolso parcial: 10,00 €');
  // o mesmo valor noutro evento não repete a nota
  await webhook(worker, env, eventoReembolso(encomenda, { devolvido: 1000, total: 3200 }));
  assert.equal((await ler()).historico.filter((h) => /Reembolso parcial/.test(h.nota || '')).length, 1);
  // o resto, sem a metadata (a cobrança nem sempre a traz): chega pelo índice pi:
  assert.equal((await webhook(worker, env, eventoReembolso(encomenda, { devolvido: 3200, total: 3200, metadata: {} }))).status, 200);
  enc = await ler();
  assert.equal(enc.estado, 'reembolsada');
  assert.equal(enc.stripe.reembolsado_cents, 3200);
  assert.deepEqual(assuntos(emails()).slice(2), [`${CLIENTE} | Reembolso feito — encomenda ${encomenda}`, `${LOJA_EMAIL} | Reembolso feito: ${encomenda} — 32,00 €`]);
  // um pagamento atrasado não desfaz o reembolso, nem manda nada
  await webhook(worker, env, eventoDaSessao('async_payment_succeeded', encomenda, sessao, { paga: true }));
  assert.equal((await ler()).estado, 'reembolsada');
  assert.equal(emails().length, 4);
});

test('um email que falha: 500 para a Stripe reentregar; a reentrega manda SÓ o que falhou, e depois a marca do evento', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  env.EMAIL.falhar = (m) => m.to === LOJA_EMAIL;
  const evento = eventoDaSessao('completed', encomenda, sessao, { paga: true });
  const r1 = await webhook(worker, env, evento);
  assert.equal(r1.status, 500);
  let enc = await ler();
  assert.equal(enc.estado, 'paga', 'o pagamento grava-se antes dos emails');
  assert.deepEqual({ ...enc.avisos.paga, em: 'x' }, { em: 'x', cliente: 'enviado', loja: 'falhou' });
  assert.equal(emails().length, 1);
  // ainda em baixo: 500 outra vez, e o cliente não recebe outra vez
  assert.equal((await webhook(worker, env, evento)).status, 500);
  assert.equal(emails().length, 1);
  env.EMAIL.falhar = null;
  const r3 = await webhook(worker, env, evento);
  assert.equal(r3.status, 200);
  assert.deepEqual(assuntos(emails()), [`${CLIENTE} | Encomenda paga — ${encomenda}`, `${LOJA_EMAIL} | Encomenda paga ${encomenda} — 32,00 €`]);
  enc = await ler();
  assert.deepEqual({ ...enc.avisos.paga, em: 'x' }, { em: 'x', cliente: 'enviado', loja: 'enviado' });
  assert.equal((await webhook(worker, env, evento)).texto, 'repetido');
});

test('o reembolso com o email a falhar: a reentrega (a encomenda já «reembolsada») ainda manda o que falhou', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true }));
  env.EMAIL.falhar = (m) => m.to === CLIENTE;
  const evento = eventoReembolso(encomenda, { devolvido: 3200, total: 3200 });
  assert.equal((await webhook(worker, env, evento)).status, 500);
  assert.equal((await ler()).estado, 'reembolsada');
  env.EMAIL.falhar = null;
  assert.equal((await webhook(worker, env, evento)).status, 200);
  assert.deepEqual(assuntos(emails()).filter((a) => /Reembolso/.test(a)), [`${LOJA_EMAIL} | Reembolso feito: ${encomenda} — 32,00 €`, `${CLIENTE} | Reembolso feito — encomenda ${encomenda}`]);
});

test('refund.failed, dias depois de a Stripe dar o reembolso como feito: a loja é avisada, uma vez, e o histórico di-lo', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true }));
  await webhook(worker, env, eventoReembolso(encomenda, { devolvido: 3200, total: 3200 }));
  const antes = emails().length;
  // feito no Dashboard: sem a nossa metadata, chega cá pelo índice do pagamento
  const falhou = eventoReembolsoFalhado(encomenda, { metadata: {} });
  const r = await webhook(worker, env, falhou);
  assert.deepEqual(r, { status: 200, texto: 'ok' });
  const enc = await ler();
  assert.equal(enc.estado, 'reembolsada');
  assert.deepEqual(enc.stripe.reembolsos_falhados.map((f) => ({ ...f, em: 'x' })), [{ id: 're_1', valor_cents: 3200, em: 'x', razao: 'expired_or_canceled_card' }]);
  assert.equal(enc.historico.at(-1).nota, 'O reembolso de 32,00 € falhou, e o cliente não recebeu o dinheiro. É preciso devolvê-lo de outra forma.');
  assert.deepEqual(assuntos(emails()).slice(antes), [`${LOJA_EMAIL} | O reembolso falhou: ${encomenda} — 32,00 €`], 'só à loja');
  // o mesmo evento outra vez, e outro do mesmo reembolso: nem histórico, nem email
  await webhook(worker, env, falhou);
  await webhook(worker, env, eventoReembolsoFalhado(encomenda));
  assert.deepEqual([(await ler()).historico.length, emails().length], [enc.historico.length, antes + 1]);
  // o de outro pagamento não é desta encomenda
  assert.equal((await webhook(worker, env, eventoReembolsoFalhado(encomenda, { pi: 'pi_doutro', re: 're_doutro' }))).texto, 'ignorado');
});

const reembolsar = (env, encomenda) => pedir(worker, env, 'POST', `/painel/encomendas/${encomenda}/reembolso`, { corpo: { por: 'loja@painel' }, cabecalhos: bearer() });

test('o reembolso pedido no painel que falha antes de a encomenda ficar «reembolsada»: pode pedir-se outra vez, e cada falha avisa', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true }));
  rede.stripe.estadoReembolso = 'pending';
  for (const vez of [1, 2]) {
    const pedido = await reembolsar(env, encomenda);
    assert.equal(pedido.status, 200, `vez ${vez}: ${pedido.texto}`);
    assert.equal(rede.stripe.reembolsos.length, vez, 'outra chave: a Stripe faz um reembolso novo');
    const re = rede.stripe.reembolsos.at(-1);
    re.status = 'failed';
    assert.equal((await webhook(worker, env, eventoReembolsoFalhado(encomenda, { re: re.id, razao: 'insufficient_funds' }))).status, 200);
    const enc = await ler();
    assert.deepEqual([enc.estado, enc.stripe.reembolso.estado, enc.stripe.reembolsos_falhados.length], ['paga', 'failed', vez]);
    assert.equal(assuntos(emails()).filter((a) => a.includes('O reembolso falhou')).length, vez);
  }
});

test('o refund.failed que chega antes de o painel gravar o pedido: o reembolso não fica «pedido»', async () => {
  const { env, encomenda, sessao } = await pendente();
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true }));
  rede.stripe.estadoReembolso = 'pending';
  const responder = rede.stripe.responder;
  rede.stripe.responder = async (...pedido) => {
    const r = await responder(...pedido);
    await webhook(worker, env, eventoReembolsoFalhado(encomenda, { re: rede.stripe.reembolsos.at(-1).id }));
    return r;
  };
  const r = await reembolsar(env, encomenda);
  assert.deepEqual([r.status, r.json.stripe.reembolso.estado], [200, 'failed']);
});

test('o «O reembolso falhou» que não seguiu vai na reentrega, e o histórico não se repete', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true }));
  await webhook(worker, env, eventoReembolso(encomenda, { devolvido: 3200, total: 3200 }));
  const antes = emails().length;
  const falhou = eventoReembolsoFalhado(encomenda);
  env.EMAIL.falhar = () => true;
  assert.equal((await webhook(worker, env, falhou)).status, 500);
  const linhas = (await ler()).historico.length;
  env.EMAIL.falhar = null;
  assert.equal((await webhook(worker, env, falhou)).status, 200);
  assert.deepEqual([(await ler()).historico.length, emails().length], [linhas, antes + 1]);
});

test('uma sessão que não é nossa ignora-se (Review Focus 3): outra sessão com o mesmo número na metadata, um PaymentIntent alheio, um evento sem encomenda, um tipo que não se trata', async () => {
  const { env, encomenda, sessao, ler, emails } = await pendente();
  const antes = await ler();
  const alheia = eventoDaSessao('completed', encomenda, 'cs_test_outra_integracao', { paga: true });
  const r = await webhook(worker, env, alheia);
  assert.equal(r.status, 200);
  assert.equal(r.texto, 'ignorado');
  assert.deepEqual(await ler(), antes, 'nada mudou');
  assert.equal(emails().length, 0);
  // e as outras três sessões alheias também (expirou, falhou, paga a seguir)
  for (const t of ['expired', 'async_payment_failed', 'async_payment_succeeded']) {
    assert.equal((await webhook(worker, env, eventoDaSessao(t, encomenda, 'cs_test_outra_integracao', { paga: true }))).texto, 'ignorado');
  }
  assert.deepEqual(await ler(), antes);
  // um requires_action de um PaymentIntent que não é o nosso
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true, pi: 'pi_nosso' }));
  const pago = await ler();
  assert.equal((await webhook(worker, env, eventoMultibanco(encomenda, { pi: 'pi_doutro' }))).texto, 'ignorado');
  assert.equal((await webhook(worker, env, eventoReembolso(encomenda, { pi: 'pi_doutro', devolvido: 3200, total: 3200 }))).texto, 'ignorado');
  assert.deepEqual(await ler(), pago);
  assert.equal(emails().length, 2, 'só os dois da paga');
  // sem encomenda nossa
  assert.equal((await webhook(worker, env, { id: 'evt_alheio', type: 'checkout.session.completed', data: { object: { id: 'cs_x', object: 'checkout.session', metadata: {} } } })).texto, 'sem encomenda');
  assert.equal((await webhook(worker, env, { id: 'evt_alheio2', type: 'checkout.session.completed', data: { object: { id: 'cs_x', object: 'checkout.session', metadata: { encomenda: 'CC-20261207-ABCDEF' } } } })).texto, 'sem encomenda');
  // um tipo que não se subscreve: não muda nada
  assert.equal((await webhook(worker, env, { id: 'evt_outro_tipo', type: 'customer.created', data: { object: { metadata: { encomenda } } } })).texto, 'ignorado');
  // eDestaEncomenda: só a sessão gravada
  assert.equal(eDestaEncomenda({ encomenda, stripe: {} }, alheia), false);
  assert.equal(eDestaEncomenda({ encomenda, stripe: { session_id: sessao } }, eventoDaSessao('completed', encomenda, sessao)), true);
});

test('a mesma sessão com um número doutra encomenda na metadata não mexe nessa outra encomenda', async () => {
  rede = redeFalsa();
  const env = envWorker();
  const a = await registar(worker, env);
  const b = await registar(worker, env, pedidoDoSite({ cliente: clienteValido({ email: 'rui@exemplo.pt' }) }));
  // um evento da sessão da A mas a dizer que é da B: a B não a reconhece como sua
  const r = await webhook(worker, env, eventoDaSessao('completed', b.encomenda, a.sessao, { paga: true }));
  assert.equal(r.texto, 'ignorado');
  assert.equal((await lerDoObjecto(env, b.encomenda)).estado, 'pendente');
  assert.equal((await lerDoObjecto(env, a.encomenda)).estado, 'pendente');
  assert.equal(env.EMAIL.enviados.length, 0);
});

test('a encomenda que ainda não se vê: 409 para a Stripe reentregar (na primeira hora); depois, 200 e desiste', async () => {
  rede = redeFalsa();
  const env = envWorker();
  const id = 'MA-20261207-ABCDEF';
  const novo = { id: 'evt_cedo', type: 'checkout.session.completed', data: { object: { id: 'cs_x', object: 'checkout.session', metadata: { encomenda: id } } } };
  assert.equal((await webhook(worker, env, novo)).status, 409);
  const velho = { ...novo, id: 'evt_velho', created: Math.floor(Date.now() / 1000) - 7200 };
  const r = await webhook(worker, env, velho);
  assert.equal(r.status, 200);
  assert.equal(r.texto, 'sem encomenda');
});

test('o travão do «Falta pagar»: no máximo 3 por endereço por dia; a referência grava-se na mesma', async () => {
  rede = redeFalsa();
  const env = envWorker();
  const ids = [];
  for (let i = 0; i <= MAX_EMAILS_POR_PAGAR; i++) {
    const x = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco' }));
    ids.push(x.encomenda);
    assert.equal((await webhook(worker, env, eventoMultibanco(x.encomenda, { pi: `pi_mb_${i}` }))).status, 200);
  }
  assert.equal(env.EMAIL.enviados.length, MAX_EMAILS_POR_PAGAR);
  const ultima = await lerDoObjecto(env, ids.at(-1));
  assert.equal(ultima.stripe.multibanco.referencia, '123 456 789');
  assert.match(ultima.avisos.porPagar.cliente, /^travado/);
});

test('aplicarEvento e multibancoDe: um 3-D Secure do cartão (requires_action sem referência) não muda nada', () => {
  const enc = { encomenda: 'MA-20261207-ABCDEF', estado: 'pendente', historico: [], stripe: { session_id: 'cs_1' } };
  const { avisos } = aplicarEvento(enc, { type: 'payment_intent.requires_action', data: { object: { id: 'pi_3ds', next_action: { type: 'use_stripe_sdk' } } } });
  assert.deepEqual(avisos, []);
  assert.equal(enc.stripe.payment_intent, undefined);
  assert.equal(enc.estado, 'pendente');
  assert.equal(multibancoDe({ next_action: { multibanco_display_details: { entity: '1' } } }), null, 'sem referência não há nada a pagar');
  assert.equal(multibancoDe(null), null);
});
