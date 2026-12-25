/* A encomenda: os ids, os estados e as transições do painel, a forma que se grava, o objeto durável e as vistas. */
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  RE_ID, RE_CHAVE, ALFABETO, novoId, novaChave, ESTADOS, TRANSICOES_PAINEL, razaoParaNao, mudarEstado, criarEncomenda,
  lerEncomenda, gravarEncomenda, alterarEncomenda, idLivre, vistaPublica, metadadosDe, resumoDeMetadados, MAX_METADADOS,
} from '../encomenda.js';
import { Encomenda, Contador, pedirAoObjecto } from '../objecto.js';
import { catalogoDeEnsaio, envFalso, pedidoValido, clienteValido, objectosFalsos } from './ajuda.mjs';

const EM = '2026-12-10T10:00:00.000Z';
const nova = (extra = {}) => criarEncomenda({ id: 'MA-20261210-ABCDEF', chave: novaChave(), pedido: pedidoValido(extra), catalogo: catalogoDeEnsaio(), termosPagina: '/termos/', em: EM });

test('novoId: MA-AAAAMMDD-XXXXXX, sem 0, 1, I nem O; a chave tem 20', () => {
  const id = novoId('2026-12-10');
  assert.match(id, RE_ID);
  assert.ok(id.startsWith('MA-20261210-'));
  assert.equal(ALFABETO, '23456789ABCDEFGHJKLMNPQRSTUVWXYZ');
  for (let i = 0; i < 200; i++) assert.match(novoId('2026-12-10'), RE_ID);
  assert.match(novaChave(), RE_CHAVE);
  assert.equal(novaChave().length, 20);
  assert.doesNotMatch('CC-20261210-ABCDEF', RE_ID);
  assert.doesNotMatch('MA-20261210-ABCDE0', RE_ID);
});

test('os estados: sem «pronta» nem «entregue»; as transições do painel são as do contrato', () => {
  assert.deepEqual([...ESTADOS], ['pendente', 'paga', 'enviada', 'anulada', 'reembolsada', 'falhou', 'expirou']);
  assert.deepEqual(TRANSICOES_PAINEL, {
    pendente: ['paga', 'anulada'], paga: ['enviada', 'anulada'], enviada: ['anulada'], falhou: ['paga', 'anulada'], expirou: ['paga', 'anulada'],
  });
});

test('razaoParaNao', () => {
  assert.equal(razaoParaNao({ estado: 'paga' }, 'enviada'), null);
  assert.equal(razaoParaNao({ estado: 'pendente' }, 'paga'), null);
  assert.equal(razaoParaNao({ estado: 'enviada' }, 'anulada'), null);
  assert.equal(razaoParaNao({ estado: 'expirou' }, 'paga'), null);
  const f = razaoParaNao({ estado: 'enviada' }, 'paga');
  assert.equal(typeof f, 'string');
  assert.match(f, /De «enviada» só se passa a «anulada»/);
  assert.equal(razaoParaNao({ estado: 'paga' }, 'pronta'), 'Esse estado não existe.');
  assert.equal(razaoParaNao({ estado: 'paga' }, 'entregue'), 'Esse estado não existe.');
  assert.equal(razaoParaNao({ estado: 'paga' }, 'paga'), 'A encomenda já está «paga».');
  assert.equal(razaoParaNao({ estado: 'anulada' }, 'paga'), 'Uma encomenda «anulada» não muda mais de estado.');
  assert.equal(razaoParaNao({ estado: 'reembolsada' }, 'paga'), 'Uma encomenda «reembolsada» não muda mais de estado.');
  assert.equal(razaoParaNao({ estado: 'pendente' }, 'enviada') === null, false);
});

test('mudarEstado junta uma linha ao histórico', () => {
  const enc = nova();
  mudarEstado(enc, 'paga', { por: 'stripe', em: '2026-12-10T11:00:00.000Z' });
  mudarEstado(enc, 'enviada', { por: 'loja@exemplo.pt', nota: 'CTT RR123', em: '2026-12-11T09:00:00.000Z' });
  assert.equal(enc.estado, 'enviada');
  assert.deepEqual(enc.historico.map((h) => [h.estado, h.por]), [['pendente', 'site'], ['paga', 'stripe'], ['enviada', 'loja@exemplo.pt']]);
  assert.equal(enc.historico[2].nota, 'CTT RR123');
  assert.equal(enc.actualizada_em, '2026-12-11T09:00:00.000Z');
});

test('criarEncomenda guarda a forma do contrato (§4), com as linhas, as contas e quem vende', () => {
  const enc = nova();
  assert.equal(enc.v, 1);
  assert.equal(enc.encomenda, 'MA-20261210-ABCDEF');
  assert.equal(enc.estado, 'pendente');
  assert.equal(enc.zona, 'pt');
  assert.equal(enc.pagamento, 'mbway');
  assert.equal(enc.metodo, 'mb_way');
  assert.equal(enc.portes_cents, 600);
  assert.equal(enc.subtotal_cents, 8000);
  assert.equal(enc.total_cents, 8600);
  assert.equal(enc.unidades, 3);
  assert.deepEqual(enc.linhas[0], pedidoValido().linhas[0]);
  assert.deepEqual(enc.linhas[1].resumo, ['Nome: Matilde', 'Data: 2027-03-20']);
  assert.equal(enc.prazo, 'cerca de 3 semanas (4 a 5 nas encomendas maiores)');
  assert.deepEqual(enc.empresa, { nome: 'Ateliê de Ensaio, Lda.', nif: '500000000', email: 'loja@exemplo.pt' });
  assert.equal(enc.cliente.codigoPostal, '2735-000');
  assert.deepEqual(enc.termos, { pagina: '/termos/', aceites_em: EM });
  assert.deepEqual(enc.historico, [{ em: EM, estado: 'pendente', por: 'site' }]);
  assert.deepEqual(enc.notas_painel, []);
  assert.deepEqual(enc.avisos, {});
  assert.equal(enc.criada_em, EM);
  assert.equal(enc.actualizada_em, EM);
  assert.ok(!('desconto' in enc) && !('entrega' in enc));
  assert.equal(JSON.stringify(enc).includes('PRIMEIRA'), false);
});

test('criarEncomenda não muda o pedido (as linhas são cópias)', () => {
  const pedido = pedidoValido();
  const enc = criarEncomenda({ id: 'MA-20261210-ABCDEF', chave: novaChave(), pedido, catalogo: catalogoDeEnsaio(), termosPagina: '/termos/', em: EM });
  enc.linhas[0].resumo.push('x');
  enc.linhas[0].escolha.opcoes.a = 1;
  assert.deepEqual(pedido, pedidoValido());
});

test('vistaPublica: sem email, telefone, morada, NIF, notas nem chave; só o primeiro nome', () => {
  const enc = nova({ cliente: clienteValido({ nif: '123456789' }) });
  enc.notas_painel.push({ em: EM, por: 'loja@exemplo.pt', texto: 'nota privada' });
  const v = vistaPublica(enc);
  assert.deepEqual(v.cliente, { nome: 'Ana' });
  const texto = JSON.stringify(v);
  for (const proibido of ['email', 'telefone', 'morada', 'nif', 'notas', 'chave', 'ana@exemplo.pt', '912345678', '123456789', 'Rua das Flores', 'nota privada', 'Sousa']) {
    assert.equal(texto.includes(proibido), false, proibido);
  }
  assert.deepEqual(Object.keys(v).sort(), ['cliente', 'encomenda', 'estado', 'linhas', 'pagamento', 'portes_cents', 'subtotal_cents', 'total_cents', 'zona']);
  assert.deepEqual(v.linhas[1], { slug: 'vela-de-batismo', nome: 'Vela de batismo', qtd: 1, total_cents: 2800, resumo: ['Nome: Matilde', 'Data: 2027-03-20'] });
  assert.equal(v.total_cents, 8600);
});

test('vistaPublica: a referência Multibanco só numa pendente', () => {
  const enc = nova();
  enc.stripe = { multibanco: { entidade: '12345', referencia: '123 456 789', validade: 1800600000 } };
  assert.deepEqual(vistaPublica(enc).multibanco, { entidade: '12345', referencia: '123 456 789', validade: 1800600000 });
  mudarEstado(enc, 'paga', { por: 'stripe' });
  assert.equal('multibanco' in vistaPublica(enc), false);
});

test('metadadosDe cabe em 1 024 bytes mesmo com muitas linhas; resumoDeMetadados devolve o resumo do painel', () => {
  const enc = nova();
  const m = metadadosDe(enc);
  assert.equal(m.estado, 'pendente');
  assert.equal(m.zona, 'pt');
  const r = resumoDeMetadados('order:MA-20261210-ABCDEF', m);
  assert.deepEqual(r.linhas, [{ nome: 'Almofada nuvem', qtd: 2, slug: 'almofada-nuvem' }, { nome: 'Vela de batismo', qtd: 1, slug: 'vela-de-batismo' }]);
  assert.equal(r.encomenda, 'MA-20261210-ABCDEF');
  assert.deepEqual(r.cliente, { nome: 'Ana Rita Sousa', telefone: '912345678' });
  assert.equal(r.zona, 'pt');
  assert.equal(r.linhas_a_mais, 0);
  assert.deepEqual(resumoDeMetadados('order:MA-1', null), { encomenda: 'MA-1' });
  enc.linhas = Array.from({ length: 30 }, (_, i) => ({ slug: `peca-com-um-nome-bem-comprido-numero-${i}`, nome: `Peça com um nome bem comprido número ${i} ãõç`, qtd: 1 }));
  const grande = metadadosDe(enc);
  assert.ok(new TextEncoder().encode(JSON.stringify(grande)).length <= MAX_METADADOS);
  assert.ok(grande.mais > 0 && grande.linhas.length > 0);
  assert.equal(resumoDeMetadados('order:x', grande).linhas_a_mais, grande.mais);
});

test('gravar e ler: o objeto durável é a verdade e o KV recebe a cópia, com os metadados', async () => {
  const env = envFalso();
  const enc = nova();
  await gravarEncomenda(env, enc, { em: EM });
  assert.equal(enc.versao, 1);
  const lida = await lerEncomenda(env, enc.encomenda);
  assert.equal(lida.versao, 1);
  assert.equal(lida.total_cents, 8600);
  const copia = env.ORDERS.dados.get('order:MA-20261210-ABCDEF');
  assert.equal(JSON.parse(copia.valor).encomenda, 'MA-20261210-ABCDEF');
  assert.equal(copia.metadata.estado, 'pendente');
  assert.equal(await lerEncomenda(env, 'MA-20261210-ZZZZZZ'), null);
});

test('gravar com a versão velha dá conflito; alterarEncomenda volta a ler e repete', async () => {
  const env = envFalso();
  const enc = nova();
  await gravarEncomenda(env, enc);
  const velha = structuredClone(enc);
  await alterarEncomenda(env, enc.encomenda, (e) => { e.notas_painel.push({ texto: 'a' }); });
  await assert.rejects(gravarEncomenda(env, velha), /mudou entretanto/);
  let vezes = 0;
  env.ENCOMENDA.antes = async (id, corpo) => {
    if (corpo.op !== 'gravar' || vezes++) return;
    env.ENCOMENDA.antes = null;
    await alterarEncomenda(env, id, (e) => { e.notas_painel.push({ texto: 'b' }); });
  };
  const r = await alterarEncomenda(env, enc.encomenda, (e) => { mudarEstado(e, 'paga', { por: 'stripe' }); });
  assert.equal(r.enc.estado, 'paga');
  const final = await lerEncomenda(env, enc.encomenda);
  assert.deepEqual(final.notas_painel.map((n) => n.texto), ['a', 'b']);
  assert.equal(final.estado, 'paga');
  assert.equal((await alterarEncomenda(env, 'MA-20261210-ZZZZZZ', () => ({}))).enc, null);
});

test('idLivre devolve um id que ainda não existe', async () => {
  const env = envFalso();
  const id = await idLivre(env, '2026-12-10');
  assert.match(id, RE_ID);
  assert.equal(await lerEncomenda(env, id), null);
});

test('o objeto Contador conta por dia até ao máximo; um corpo mau dá 400', async () => {
  const env = envFalso();
  const c = (corpo) => pedirAoObjecto(env, 'CONTADOR', 'ana@exemplo.pt', corpo);
  assert.deepEqual(await c({ max: 2 }), { ok: true, n: 1 });
  assert.deepEqual(await c({ max: 2 }), { ok: true, n: 2 });
  assert.deepEqual(await c({ max: 2 }), { ok: false, n: 2 });
  const o = objectosFalsos(Encomenda, env).get('x');
  const r = await o.fetch('https://objecto.interno/', { method: 'POST', body: JSON.stringify({ op: 'apagar', enc: {} }) });
  assert.equal(r.status, 400);
  assert.equal(typeof Contador, 'function');
});
