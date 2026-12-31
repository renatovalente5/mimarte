/* Os emails (docs/ENCOMENDAS.md, §6): cada um em texto E HTML com os mesmos factos, curto, com o logótipo e as cores do
   site (os contrastes medidos), por «você», sem o NIF do cliente nos emails ao cliente, com a livre resolução certa
   para o que tem nome e o que não tem, e o da loja feito para produzir (cada peça com o seu nome e a sua data, a nota
   do cliente, o telefone e o email que se tocam). O ensaio nunca escreve à loja verdadeira. Sem rede e sem caixas. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mensagens, avisar, fraseDaDesistencia, MOMENTOS, MARCA, dataCurta, responderPara, podeAvisarCliente, MAX_EMAILS_POR_PAGAR } from '../email.js';
import { CORES, CORES_ESCURAS } from '../email-html.js';
import { envFalso as envBase, clone } from './ajuda.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const LOJA_EMAIL = 'caixa-da-loja@exemplo.pt';
const EMPRESA_EMAIL = 'loja@exemplo.pt';
const REMETENTE = 'encomendas@mimarte.example';
const NIF_CLIENTE = '245678905';
const FRASE_PROIBIDA = new RegExp(['obrigacao', 'de', 'pagar'].join('\\s+'));
const semAcentos = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function emailFalso() {
  const e = {
    enviados: [], falhar: null,
    async send(msg) {
      if (e.falhar && e.falhar(msg)) { const erro = new Error('a Cloudflare recusou'); erro.code = 'E_DELIVERY_FAILED'; throw erro; }
      e.enviados.push(structuredClone(msg));
      return { messageId: `msg_${e.enviados.length}` };
    },
  };
  return e;
}
const envFalso = (extra = {}) => envBase({ EMAIL: emailFalso(), STORE_EMAIL: LOJA_EMAIL, FROM_EMAIL: REMETENTE, ...extra });
const env = envFalso();

/* O texto de um HTML de email, para comparar os factos com os do texto. */
function textoDoHtml(html) {
  return String(html)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(style|title)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(a|strong|span|b|em|i)\b[^>]*>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ');
}
const so = (s) => String(s).replace(/\s+/g, ' ').trim();

/* Uma encomenda de um batismo (duas peças com o mesmo nome e a mesma data) e uma almofada com a nota do cliente. */
const BATISMO_VELA = { slug: 'vela-de-batismo', nome: 'Vela de batismo', qtd: 1, escolha: { opcoes: {}, tecido: '', laco: 'combinar', texto: 'Matilde', data: '2027-03-20', notas: '' }, resumo: ['Laço: combinar', 'Nome: Matilde', 'Data: 2027-03-20'], unitario_cents: 2800, total_cents: 2800 };
const BATISMO_TOALHA = { slug: 'toalha-de-batismo', nome: 'Toalha de batismo', qtd: 1, escolha: { opcoes: {}, tecido: 'musselina-branca', renda: 'renda-fina', texto: 'Matilde', data: '2027-03-20', notas: '' }, resumo: ['Tecido: Musselina branca', 'Renda: fina', 'Nome: Matilde', 'Data: 2027-03-20'], unitario_cents: 3600, total_cents: 3600 };
const ALMOFADA = { slug: 'almofada-nuvem', nome: 'Almofada nuvem', qtd: 2, escolha: { opcoes: {}, tecido: 'musselina-branca', detalhes: 'folho', linha: 'rosa', texto: '', data: '', notas: 'Quero as almofadas iguais à da foto.\nObrigada!' }, resumo: ['Tecido: Musselina branca', 'Folho: com folho', 'Cor do bordado: rosa'], unitario_cents: 2600, total_cents: 5200 };
const MANTA = { slug: 'manta-de-bebe', nome: 'Manta de bebé', qtd: 1, escolha: { opcoes: {}, tecido: 'musselina-azul', texto: '', data: '', notas: '' }, resumo: ['Tecido: Musselina azul'], unitario_cents: 3900, total_cents: 3900 };
const ENC = Object.freeze({
  v: 1, encomenda: 'MA-20261210-7K2Q9M', chave: 'ABCDEFGHJKLMNPQRSTUV', estado: 'paga', zona: 'pt', pagamento: 'mbway', metodo: 'mb_way',
  linhas: [BATISMO_VELA, BATISMO_TOALHA, ALMOFADA],
  subtotal_cents: 11600, portes_cents: 600, total_cents: 12200, unidades: 4,
  prazo: 'cerca de 3 semanas (4 a 5 nas encomendas maiores)',
  empresa: { nome: 'Ateliê de Ensaio, Lda.', nif: '500000000', email: EMPRESA_EMAIL },
  cliente: { nome: 'Ana Maria Sousa', email: 'ana.sousa@exemplo.pt', telefone: '912 345 678', nif: NIF_CLIENTE, morada: 'Rua das Flores, 10, 2.º Esq.', codigoPostal: '2735-000', localidade: 'Agualva-Cacém' },
  termos: { pagina: 'https://mimarte.example/termos/', aceites_em: '2026-12-10T15:02:11.000Z' },
  stripe: { session_id: 'cs_1', payment_intent: 'pi_1', metodo: 'mb_way', pago_em: '2026-12-10T15:05:00.000Z', reembolsado_cents: 12200 },
  historico: [{ em: '2026-12-10T15:02:11.000Z', estado: 'pendente', por: 'site' }, { em: '2026-12-10T15:05:00.000Z', estado: 'paga', por: 'stripe' }],
  notas_painel: [], avisos: {}, criada_em: '2026-12-10T15:02:11.000Z', actualizada_em: '2026-12-10T15:05:00.000Z',
});
const NOTA = 'Registo CTT: RR000111222PT';
const MB = Object.freeze({ entidade: '21312', referencia: '987654321', expira_em: '2026-12-13T22:59:59.000Z' });

function paraMomento(momento, base = ENC) {
  const e = clone(base);
  e.estado = { porPagar: 'pendente', pagaDepoisDeAnulada: 'anulada' }[momento] || momento;
  // dois reembolsos que falharam: o email é o do último
  if (momento === 'reembolsoFalhou') { e.estado = 'reembolsada'; e.stripe.reembolsos_falhados = [{ id: 're_1', valor_cents: 1000 }, { id: 're_2', valor_cents: 1250 }]; }
  if (momento === 'porPagar') { e.pagamento = 'multibanco'; e.metodo = 'multibanco'; e.stripe = { session_id: 'cs_1', payment_intent: 'pi_1', multibanco: { ...MB } }; e.historico = e.historico.slice(0, 1); }
  return e;
}
const EXTRAS = { nota: NOTA, origem: 'stripe' };
const todas = () => MOMENTOS.flatMap((momento) => {
  const m = mensagens(env, momento, paraMomento(momento), EXTRAS);
  return [['cliente', m.cliente], ['loja', m.loja]].filter(([, x]) => x).map(([quem, x]) => ({ momento, quem, ...x }));
});

test('os momentos: paga, porPagar, enviada, reembolsada, reembolsoFalhou, anulada e pagaDepoisDeAnulada; os outros não mandam nada; MARCA é «mim\'arte»', () => {
  assert.equal(MARCA, "mim'arte");
  assert.deepEqual([...MOMENTOS].sort(), ['anulada', 'enviada', 'paga', 'pagaDepoisDeAnulada', 'porPagar', 'reembolsada', 'reembolsoFalhou']);
  for (const momento of ['falhou', 'expirou', 'pendente', 'pronta']) assert.deepEqual(mensagens(env, momento, paraMomento(momento)), { cliente: null, loja: null }, momento);
});

test('cada email ao cliente: o número no assunto, a saudação, o logótipo, a data, o botão, o contacto e a assinatura; curto', () => {
  for (const momento of MOMENTOS) {
    const { cliente } = mensagens(env, momento, paraMomento(momento), EXTRAS);
    if (momento === 'pagaDepoisDeAnulada' || momento === 'reembolsoFalhou') { assert.equal(cliente, null, 'só à loja'); continue; }
    assert.ok(cliente, momento);
    const { assunto, texto, html } = cliente;
    assert.ok(assunto.includes('MA-20261210-7K2Q9M'), `${momento}: o assunto leva o número`);
    assert.match(texto, /^Olá Ana,\n/, momento);
    assert.match(texto, /Qualquer dúvida, responda a este email\.\nmim'arte$/, momento);
    assert.ok(texto.includes('Ver a encomenda: https://mimarte.example/obrigado/?e=MA-20261210-7K2Q9M&c=ABCDEFGHJKLMNPQRSTUV'), momento);
    assert.ok(texto.length > 150 && texto.length < 2200, `${momento}: curto (${texto.length})`);
    assert.match(html, /^<!DOCTYPE html/);
    assert.match(html, /<html lang="pt-PT"/);
    assert.ok(html.includes('<img src="https://mimarte.example/assets/marca/logo-email.png" width="200" alt="mim&#39;arte"'), `${momento}: o logótipo`);
    assert.ok(html.includes('Encomenda MA-20261210-7K2Q9M · 10 de dezembro de 2026'), momento);
    assert.ok(html.includes('href="https://mimarte.example/obrigado/?e=MA-20261210-7K2Q9M&amp;c=ABCDEFGHJKLMNPQRSTUV"'), `${momento}: o botão`);
    assert.doesNotMatch(html, /<script/i);
    assert.doesNotMatch(texto, /undefined|null|NaN|\[object/);
    assert.doesNotMatch(html, /undefined|NaN|\[object|>null</);
  }
  // LOGO_URL manda no logótipo
  const comLogo = mensagens(envFalso({ LOGO_URL: 'https://cdn.exemplo.pt/l.png' }), 'paga', paraMomento('paga'), EXTRAS).cliente;
  assert.ok(comLogo.html.includes('src="https://cdn.exemplo.pt/l.png"'));
});

test('«Encomenda paga» ao cliente: cada peça com o seu resumo, os portes, o total, o prazo, as fotografias, a livre resolução e quem vende; sem a nota nem o NIF', () => {
  const { cliente } = mensagens(env, 'paga', paraMomento('paga'), EXTRAS);
  const factos = [
    '1 × Vela de batismo', '28,00 €', '1 × Toalha de batismo', '36,00 €', '2 × Almofada nuvem', '52,00 €',
    'Laço: combinar', 'Nome: Matilde', 'Data: 2027-03-20', 'Tecido: Musselina branca', 'Renda: fina', 'Folho: com folho', 'Cor do bordado: rosa',
    'Portes', '6,00 €', 'Total', '122,00 €',
    'cerca de 3 semanas (4 a 5 nas encomendas maiores)',
    'As fotografias da peça seguem para a sua aprovação antes do envio.',
    'Rua das Flores, 10, 2.º Esq., 2735-000 Agualva-Cacém',
    'Vendido por Ateliê de Ensaio, Lda., NIF 500000000.',
    'Qualquer dúvida, responda a este email.',
  ].filter(Boolean);
  const texto = so(cliente.texto);
  const html = so(textoDoHtml(cliente.html));
  for (const f of factos) {
    assert.ok(texto.includes(so(f)), `o texto não diz «${f}»`);
    assert.ok(html.includes(so(f)), `o HTML não diz «${f}»`);
  }
  // a nota do cliente e o NIF não vão ao cliente
  for (const parte of [cliente.assunto, cliente.texto, cliente.html]) {
    assert.ok(!parte.includes(NIF_CLIENTE));
    assert.ok(!parte.includes('iguais à da foto'));
  }
  assert.match(cliente.assunto, /^Encomenda paga — MA-20261210-7K2Q9M$/);
});

test('o tom: por «você», «Enviámos a sua encomenda pelos CTT», nunca «Combino consigo», nunca a frase do botão da lei, nada de «tu»', () => {
  const enviada = mensagens(env, 'enviada', paraMomento('enviada'), EXTRAS).cliente;
  assert.ok(enviada.texto.includes('Enviámos a sua encomenda pelos CTT para Rua das Flores, 10, 2.º Esq., 2735-000 Agualva-Cacém.'));
  assert.ok(enviada.texto.includes(NOTA));
  assert.ok(so(textoDoHtml(enviada.html)).includes(NOTA));
  for (const m of todas()) {
    for (const parte of [m.assunto, m.texto, textoDoHtml(m.html)]) {
      assert.doesNotMatch(parte, /Combino consigo/i, `${m.momento}/${m.quem}`);
      assert.doesNotMatch(parte, /(?<!\p{L})(tu|teu|tua|contigo|recebeste|fizeste)(?!\p{L})/iu, `${m.momento}/${m.quem}`);
    }
    for (const parte of [m.assunto, m.texto, m.html]) assert.doesNotMatch(semAcentos(parte), FRASE_PROIBIDA, `${m.momento}/${m.quem}`);
  }
});

test('o texto e o HTML dizem os mesmos factos em cada email', () => {
  const porMomento = {
    paga: { cliente: ['Recebemos o seu pagamento.', 'Envio por CTT'], loja: ['Encomenda paga MA-20261210-7K2Q9M — 122,00 €.', 'Pagamento: MB WAY · Stripe: pi_1'] },
    porPagar: { cliente: ['Para concluir a encomenda, pague a referência Multibanco abaixo.', 'Entidade', '21312', 'Referência', '987 654 321', 'Valor', '122,00 €', 'Válida até', dataCurta('2026-12-13T22:59:59.000Z')] },
    enviada: { cliente: [NOTA] },
    anulada: { cliente: ['A sua encomenda foi anulada. Como já estava paga, devolvemos-lhe o valor e enviamos-lhe um email quando estiver feito.', NOTA] },
    reembolsada: { cliente: ['Devolvemos 122,00 € ao meio de pagamento que usou. O banco pode demorar alguns dias a mostrá-lo.'], loja: ['A Stripe devolveu 122,00 € da encomenda MA-20261210-7K2Q9M ao cliente.'] },
    reembolsoFalhou: { loja: ['O reembolso de 12,50 € da encomenda MA-20261210-7K2Q9M falhou, e o cliente não recebeu o dinheiro. É preciso devolvê-lo de outra forma, por exemplo por MB WAY.', '912 345 678', 'ana.sousa@exemplo.pt', 'Pagamento: MB WAY · Stripe: pi_1'] },
    pagaDepoisDeAnulada: { loja: ['entrou depois de a encomenda ser anulada. É preciso devolvê-lo: no painel, na encomenda, «Reembolsar».'] },
  };
  let conferidos = 0;
  for (const m of todas()) {
    const factos = ['MA-20261210-7K2Q9M', ...(m.quem === 'cliente' ? ['Total', '122,00 €', 'Portes', '6,00 €'] : []), ...((porMomento[m.momento] || {})[m.quem] || [])];
    const texto = so(m.texto);
    const html = so(textoDoHtml(m.html));
    for (const f of factos) {
      assert.ok(texto.includes(so(f)), `${m.momento}/${m.quem}: o texto não diz «${f}»`);
      assert.ok(html.includes(so(f)), `${m.momento}/${m.quem}: o HTML não diz «${f}»`);
      conferidos += 1;
    }
  }
  assert.ok(conferidos >= 40, `${conferidos} factos`);
});

test('a livre resolução numa frase, só no «Encomenda paga»: as peças com nome não têm; as outras, 14 dias; sem empurrar a desistência', () => {
  const comLinhas = (linhas) => ({ ...paraMomento('paga'), linhas });
  const casos = [
    [[BATISMO_VELA, BATISMO_TOALHA], 'As peças com nome não têm devolução por desistência.'],
    [[MANTA, ALMOFADA], 'Tem 14 dias, a contar da entrega, para desistir da compra.'],
    [[BATISMO_VELA, MANTA], 'Tem 14 dias, a contar da entrega, para desistir das peças sem nome; as peças com nome não têm devolução por desistência.'],
  ];
  for (const [linhas, frase] of casos) {
    const e = comLinhas(linhas);
    assert.equal(fraseDaDesistencia(e), frase);
    const { cliente } = mensagens(env, 'paga', e, EXTRAS);
    assert.ok(cliente.texto.includes(frase));
    assert.ok(so(textoDoHtml(cliente.html)).includes(frase));
  }
  for (const m of todas().filter((x) => x.momento !== 'paga')) assert.doesNotMatch(m.texto, /desist/i, `${m.momento}/${m.quem}`);
  for (const m of todas()) assert.doesNotMatch(semAcentos(m.texto), /pode devolver|devolucao gratuita|garantid/, `${m.momento}/${m.quem}`);
});

test('antes do lançamento (sem empresa.nome) não há «Vendido por»: o fim diz só «mim\'arte»', () => {
  for (const empresa of [{ nome: '', nif: '', email: '' }, { nome: null, nif: null, email: null }, undefined]) {
    const e = { ...paraMomento('paga'), empresa };
    const { cliente } = mensagens(env, 'paga', e, EXTRAS);
    for (const parte of [cliente.texto, textoDoHtml(cliente.html)]) {
      assert.doesNotMatch(parte, /Vendido por|NIF/);
    }
    assert.match(cliente.texto, /Qualquer dúvida, responda a este email\.\nmim'arte$/);
  }
  // com o nome mas sem o NIF: o nome sozinho
  const semNif = mensagens(env, 'paga', { ...paraMomento('paga'), empresa: { nome: 'Ateliê X', nif: '', email: '' } }, EXTRAS).cliente;
  assert.ok(semNif.texto.includes('Vendido por Ateliê X.'));
});

test('o email à loja é para produzir: cada peça com o seu nome e a sua data (o batismo), a nota do cliente, o cliente com o NIF; o telefone e o email tocam-se', () => {
  const { loja } = mensagens(env, 'paga', paraMomento('paga'), EXTRAS);
  assert.equal(loja.assunto, 'Encomenda paga MA-20261210-7K2Q9M — 122,00 €');
  const texto = loja.texto;
  const html = so(textoDoHtml(loja.html));
  // o nome e a data em CADA peça do batismo (duas peças → duas vezes)
  assert.equal(texto.split('Nome: Matilde').length - 1, 2);
  assert.equal(texto.split('Data: 2027-03-20').length - 1, 2);
  assert.equal(html.split('Nome: Matilde').length - 1, 2);
  assert.equal(html.split('Data: 2027-03-20').length - 1, 2);
  assert.match(texto, /^ {2}1 × Vela de batismo — 28,00 €\n {6}Laço: combinar\n {6}Nome: Matilde\n {6}Data: 2027-03-20\n {2}1 × Toalha de batismo — 36,00 €$/m);
  // as peças, os tecidos, o folho, a renda, a cor do bordado
  for (const f of ['Tecido: Musselina branca', 'Renda: fina', 'Folho: com folho', 'Cor do bordado: rosa']) { assert.ok(texto.includes(f), f); assert.ok(html.includes(f), f); }
  // a nota do cliente (de escolha.notas), com as mudanças de linha
  assert.match(texto, /Nota do cliente: Quero as almofadas iguais à da foto\.\n {8}Obrigada!/);
  assert.ok(loja.html.includes('Nota do cliente: Quero as almofadas iguais à da foto.<br>Obrigada!'));
  // o cliente
  for (const f of ['Ana Maria Sousa', '912 345 678', 'ana.sousa@exemplo.pt', 'Rua das Flores, 10, 2.º Esq., 2735-000 Agualva-Cacém', NIF_CLIENTE, 'Prazo: cerca de 3 semanas (4 a 5 nas encomendas maiores)']) {
    assert.ok(texto.includes(f), f);
    assert.ok(html.includes(f), f);
  }
  assert.ok(texto.includes(`NIF: ${NIF_CLIENTE}`));
  assert.ok(loja.html.includes('href="tel:912345678"'));
  assert.ok(loja.html.includes('href="mailto:ana.sousa@exemplo.pt"'));
  assert.ok(loja.html.includes('Responder a este email é responder ao cliente.'));
  const semNif = paraMomento('paga');
  delete semNif.cliente.nif;
  assert.ok(mensagens(env, 'paga', semNif, EXTRAS).loja.texto.includes('NIF: (não indicado)'));
  // pelo painel não vai à loja (foi ela que marcou); a loja só recebe o que lhe pede alguma coisa
  assert.equal(mensagens(env, 'paga', paraMomento('paga'), { origem: 'painel' }).loja, null);
  for (const momento of ['porPagar', 'enviada', 'anulada']) assert.equal(mensagens(env, momento, paraMomento(momento), EXTRAS).loja, null, momento);
});

test('«Encomenda anulada»: só promete a devolução se a Stripe recebeu o pagamento (uma «paga» à mão não tem reembolso)', () => {
  const porStripe = mensagens(env, 'anulada', paraMomento('anulada'), EXTRAS).cliente;
  assert.match(porStripe.texto, /devolvemos-lhe o valor/);
  const aMao = paraMomento('anulada');
  delete aMao.stripe.pago_em;
  const m = mensagens(env, 'anulada', aMao, EXTRAS).cliente;
  assert.ok(!/devolvemos|reembols/i.test(m.texto + m.html), 'sem pagamento da Stripe, nada de devolução');
  assert.match(m.texto, /foi anulada/);
});

test('o pagamento que chega a uma encomenda anulada: só a loja, para devolver', () => {
  const m = mensagens(env, 'pagaDepoisDeAnulada', paraMomento('pagaDepoisDeAnulada'), EXTRAS);
  assert.equal(m.cliente, null);
  assert.match(m.loja.assunto, /^Pagamento numa encomenda anulada: MA-20261210-7K2Q9M — 122,00 €$/);
  assert.match(m.loja.texto, /entrou depois de a encomenda ser anulada\. É preciso devolvê-lo: no painel, na encomenda, «Reembolsar»\./);
  // o «paga» numa anulada faz o mesmo (só pela Stripe)
  const pelaPaga = mensagens(env, 'paga', paraMomento('pagaDepoisDeAnulada'), EXTRAS);
  assert.equal(pelaPaga.cliente, null);
  assert.ok(pelaPaga.loja);
  assert.equal(mensagens(env, 'paga', paraMomento('pagaDepoisDeAnulada'), { origem: 'painel' }).loja, null);
});

test('«Falta pagar»: a entidade, a referência com espaços, o valor e a validade, em texto e em HTML; sem email à loja; sem referência, nada se manda', async () => {
  const { cliente, loja } = mensagens(env, 'porPagar', paraMomento('porPagar'), EXTRAS);
  assert.equal(loja, null);
  assert.match(cliente.assunto, /^Falta pagar: referência Multibanco da encomenda MA-20261210-7K2Q9M$/);
  assert.match(cliente.texto, /PAGAR POR MULTIBANCO\n {2}Entidade: 21312\n {2}Referência: 987 654 321\n {2}Valor: 122,00 €\n {2}Válida até: 13\/12\/2026/);
  assert.ok(cliente.html.includes('>21312<'));
  assert.ok(cliente.html.includes('>987 654 321<'));
  assert.ok(cliente.html.includes('122,00&nbsp;€') || cliente.html.includes('>122,00 €<'));
  // sem validade, sem a linha
  const semValidade = paraMomento('porPagar');
  delete semValidade.stripe.multibanco.expira_em;
  assert.doesNotMatch(mensagens(env, 'porPagar', semValidade, EXTRAS).cliente.texto, /Válida até/);
  // sem a referência (a Stripe ainda não a deu), o email não promete uma caixa vazia
  const semMb = paraMomento('porPagar');
  delete semMb.stripe.multibanco;
  assert.equal(mensagens(env, 'porPagar', semMb, EXTRAS).cliente, null);
  const incompleta = paraMomento('porPagar');
  incompleta.stripe.multibanco = { entidade: '21312' };
  const e = envFalso();
  for (const enc of [semMb, incompleta]) {
    const r = await avisar(e, 'porPagar', enc, EXTRAS);
    assert.deepEqual({ ...r, em: 'x' }, { em: 'x', cliente: 'sem referência', loja: 'não se aplica' });
  }
  assert.equal(e.EMAIL.enviados.length, 0, 'não se manda um email sem referência');
});

test('o meio de pagamento vem de stripe.metodo e, sem ele, de metodo; as notas da loja dizem qual', () => {
  const stripeGanha = { ...paraMomento('paga'), metodo: 'card', stripe: { ...ENC.stripe, metodo: 'multibanco' } };
  assert.ok(mensagens(env, 'paga', stripeGanha, EXTRAS).loja.texto.includes('Pagamento: Multibanco · Stripe: pi_1'));
  const semStripe = { ...paraMomento('paga'), metodo: 'card', stripe: { payment_intent: 'pi_9' } };
  assert.ok(mensagens(env, 'paga', semStripe, EXTRAS).loja.texto.includes('Pagamento: cartão · Stripe: pi_9'));
  const nenhum = { ...paraMomento('paga'), metodo: undefined, stripe: {} };
  assert.ok(mensagens(env, 'paga', nenhum, EXTRAS).loja.texto.includes('Pagamento: — · Stripe: —'));
});

/* O contraste (WCAG 2.x). */
const luminancia = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => { const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('as cores: o creme e o rosa-velho escuro vêm do CSS do site; cada par de texto mede 4,5:1 ou mais, no claro e no escuro; o HTML não usa outras', () => {
  const css = fs.readFileSync(path.resolve(AQUI, '../../../assets/css/site.css'), 'utf8');
  const doSite = (v) => (new RegExp(`--${v}:\\s*(#[0-9a-fA-F]{6})`).exec(css) || [])[1].toLowerCase();
  assert.equal(CORES.fundo.toLowerCase(), doSite('fundo'));
  assert.equal(CORES.acento.toLowerCase(), doSite('acento-escuro'));
  assert.equal(CORES.cartao.toLowerCase(), doSite('superficie'));
  assert.equal(CORES.tinta.toLowerCase(), doSite('tinta'));
  assert.equal(CORES.tintaSuave.toLowerCase(), doSite('tinta-2'));
  assert.equal(CORES.rotuloAcento.toLowerCase(), doSite('rosa'));
  assert.equal(CORES.linha.toLowerCase(), doSite('linha'));
  const C = CORES, E = CORES_ESCURAS;
  const pares = [
    ['texto no cartão', C.tinta, C.cartao], ['texto secundário no cartão', C.tintaSuave, C.cartao], ['ligações no cartão', C.acento, C.cartao],
    ['rodapé no fundo', C.tintaSuave, C.fundo], ['texto do botão', C.botaoTexto, C.acento],
    ['caixa Multibanco: os números', C.botaoTexto, C.acento], ['caixa Multibanco: os rótulos', C.rotuloAcento, C.acento],
    ['escuro: texto no cartão', E.tinta, E.cartao], ['escuro: secundário no cartão', E.tintaSuave, E.cartao], ['escuro: rodapé no fundo', E.tintaSuave, E.fundo],
    ['escuro: ligações no cartão', E.ligacao, E.cartao],
  ];
  for (const [nome, a, b] of pares) assert.ok(contraste(a, b) >= 4.5, `${nome}: ${contraste(a, b).toFixed(2)}:1`);
  // o logótipo (escuro, sem fundo) fica sempre numa faixa clara, também no modo escuro
  for (const m of todas()) assert.ok(/<td align="center" class="logo"[^>]*>\s*<img /.test(m.html) && m.html.includes(`.logo:not([class^="x_"]){background-color:${C.cartao} !important;`), `${m.momento}/${m.quem}: a faixa do logótipo`);
  const medidas = new Set([...Object.values(C), ...Object.values(E)].map((x) => x.toUpperCase()));
  for (const m of todas()) {
    for (const [cor] of m.html.matchAll(/#[0-9A-Fa-f]{6}\b/g)) assert.ok(medidas.has(cor.toUpperCase()), `${m.momento}/${m.quem}: ${cor} não está nas cores medidas`);
  }
});

test('o logótipo dos emails existe, é PNG e tem 400 px (200 a 2×)', () => {
  const f = fs.readFileSync(path.resolve(AQUI, '../../../assets/marca/logo-email.png'));
  assert.deepEqual([...f.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.equal(f.readUInt32BE(16), 400);
});

test('avisar(): o remetente «mim\'arte» <FROM_EMAIL>; ao cliente responde-se à loja, à loja responde-se ao cliente', async () => {
  const e = envFalso();
  const r = await avisar(e, 'paga', paraMomento('paga'), { origem: 'stripe' });
  assert.deepEqual({ ...r, em: 'x' }, { em: 'x', cliente: 'enviado', loja: 'enviado' });
  const [cliente, loja] = e.EMAIL.enviados;
  assert.deepEqual(cliente.from, { email: REMETENTE, name: "mim'arte" });
  assert.equal(cliente.to, 'ana.sousa@exemplo.pt');
  assert.equal(cliente.replyTo, LOJA_EMAIL);
  assert.equal(typeof cliente.text, 'string');
  assert.equal(typeof cliente.html, 'string');
  assert.deepEqual(loja.from, { email: REMETENTE, name: "mim'arte" });
  assert.equal(loja.to, LOJA_EMAIL);
  assert.equal(loja.replyTo, 'ana.sousa@exemplo.pt');
});

test('avisar(): o «Responder para» igual ao destinatário não vai; diferente, vai', async () => {
  const e = envFalso();
  await avisar(e, 'paga', { ...paraMomento('paga'), cliente: { ...paraMomento('paga').cliente, email: ` ${LOJA_EMAIL.toUpperCase()} ` } }, { origem: 'stripe' });
  const [cliente, loja] = e.EMAIL.enviados;
  assert.equal(cliente.replyTo, undefined);
  assert.equal(loja.replyTo, undefined);
  assert.equal(responderPara('a@exemplo.pt', 'b@exemplo.pt'), 'b@exemplo.pt');
  assert.equal(responderPara('a@exemplo.pt', ' A@Exemplo.pt '), undefined);
  assert.equal(responderPara('a@exemplo.pt', ''), undefined);
});

test('avisar(): sem STORE_EMAIL vai para o email da empresa; sem nenhum, «sem destinatário»; sem binding, remetente ou email do cliente, di-lo; a Cloudflare recusa: «falhou»', async () => {
  let e = envFalso({ STORE_EMAIL: '' });
  await avisar(e, 'paga', paraMomento('paga'), { origem: 'stripe' });
  assert.equal(e.EMAIL.enviados[1].to, EMPRESA_EMAIL);
  e = envFalso({ STORE_EMAIL: '' });
  const semLoja = await avisar(e, 'paga', { ...paraMomento('paga'), empresa: { nome: 'X', nif: '', email: '' } }, { origem: 'stripe' });
  assert.equal(semLoja.loja, 'sem destinatário');
  assert.equal(semLoja.cliente, 'enviado');
  assert.deepEqual({ ...(await avisar(envFalso({ EMAIL: undefined }), 'paga', paraMomento('paga'), { origem: 'stripe' })), em: 'x' }, { em: 'x', cliente: 'sem chave', loja: 'sem chave' });
  assert.deepEqual({ ...(await avisar(envFalso({ FROM_EMAIL: ' ' }), 'paga', paraMomento('paga'), { origem: 'stripe' })), em: 'x' }, { em: 'x', cliente: 'sem remetente', loja: 'sem remetente' });
  const semEmail = paraMomento('paga');
  semEmail.cliente.email = '';
  assert.equal((await avisar(envFalso(), 'paga', semEmail, { origem: 'stripe' })).cliente, 'sem email');
  const recusa = envFalso();
  recusa.EMAIL.falhar = () => true;
  assert.deepEqual({ ...(await avisar(recusa, 'enviada', paraMomento('enviada'), EXTRAS)), em: 'x' }, { em: 'x', cliente: 'falhou', loja: 'não se aplica' });
  const reenvio = envFalso();
  assert.deepEqual({ ...(await avisar(reenvio, 'paga', paraMomento('paga'), { origem: 'stripe', so: { cliente: false, loja: true } })), em: 'x' }, { em: 'x', cliente: 'não se aplica', loja: 'enviado' });
  assert.equal(reenvio.EMAIL.enviados.length, 1);
});

test('o ensaio (ENSAIO = "1") nunca escreve à loja verdadeira: só ao STORE_EMAIL; sem ele, ninguém', async () => {
  // com o STORE_EMAIL de ensaio: a loja recebe aí, e nunca no email da empresa que o catálogo publicado traz
  let e = envFalso({ ENSAIO: '1' });
  await avisar(e, 'paga', paraMomento('paga'), { origem: 'stripe' });
  assert.deepEqual(e.EMAIL.enviados.map((x) => x.to), ['ana.sousa@exemplo.pt', LOJA_EMAIL]);
  // sem STORE_EMAIL: a loja fica sem aviso, e o email da empresa NÃO é usado
  e = envFalso({ ENSAIO: '1', STORE_EMAIL: '' });
  const r = await avisar(e, 'paga', paraMomento('paga'), { origem: 'stripe' });
  assert.equal(r.loja, 'sem destinatário');
  assert.ok(!e.EMAIL.enviados.some((x) => x.to === EMPRESA_EMAIL));
  assert.equal(e.EMAIL.enviados.length, 1);
  // o reembolso e o pagamento depois de anulada também
  for (const momento of ['reembolsada', 'pagaDepoisDeAnulada']) {
    e = envFalso({ ENSAIO: '1', STORE_EMAIL: '' });
    await avisar(e, momento, paraMomento(momento), { origem: 'stripe' });
    assert.ok(!e.EMAIL.enviados.some((x) => x.to === EMPRESA_EMAIL), momento);
  }
});

test('o travão do «Falta pagar»: no máximo MAX_EMAILS_POR_PAGAR por endereço (maiúsculas e espaços contam como o mesmo)', async () => {
  const e = envFalso();
  for (let i = 0; i < MAX_EMAILS_POR_PAGAR; i += 1) assert.equal(await podeAvisarCliente(e, i % 2 ? ' ANA@exemplo.pt ' : 'ana@exemplo.pt'), true);
  assert.equal(await podeAvisarCliente(e, 'ana@exemplo.pt'), false);
  assert.equal(await podeAvisarCliente(e, 'outra@exemplo.pt'), true);
  assert.equal(await podeAvisarCliente(e, ''), true);
});
