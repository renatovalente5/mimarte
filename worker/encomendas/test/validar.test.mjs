/* A validação do pedido (docs/ENCOMENDAS.md, §2): o Worker refaz as contas com as regras do site (src/lib/regras.mjs),
   sobre o catálogo congelado de test/catalogo.json. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { linhaDoCarrinho, LIMITES } from '../../../src/lib/regras.mjs';
import { validarPedido, ErroDoPedido, hojeLisboa, nifValido, emailValido, telefoneValido, METODO_STRIPE } from '../validar.js';
import { catalogoDeEnsaio, clienteValido } from './ajuda.mjs';

const HOJE = '2026-12-10';
const C = catalogoDeEnsaio();
const linha = (sobre = {}) => ({ slug: 'almofada-nuvem', qtd: 1, opcoes: {}, tecido: 'musselina-branca', detalhes: '', linha: '', laco: '', renda: '', texto: '', data: '', notas: '', ...sobre });
const pedido = (sobre = {}) => ({ linhas: [linha()], zona: 'pt', pagamento: 'mbway', cliente: clienteValido(), total_cents: 0, ...sobre });
const ok = (sobre, cat = C) => validarPedido(pedido(sobre), cat, { hoje: HOJE });
function recusa(sobre, esperado, cat = C) {
  assert.throws(() => ok(sobre, cat), (e) => {
    assert.ok(e instanceof ErroDoPedido, String(e));
    for (const [k, v] of Object.entries(esperado)) {
      if (v instanceof RegExp) assert.match(String(e[k]), v, k);
      else assert.equal(e[k], v, k);
    }
    return true;
  });
}

test('uma peça simples, qtd 2: 2 × preço + 6 € de portes', () => {
  const r = ok({ linhas: [linha({ qtd: 2 })] });
  assert.equal(r.linhas.length, 1);
  assert.equal(r.linhas[0].slug, 'almofada-nuvem');
  assert.equal(r.linhas[0].nome, 'Almofada nuvem');
  assert.equal(r.linhas[0].unitario_cents, 2600);
  assert.equal(r.linhas[0].total_cents, 5200);
  assert.equal(r.subtotal_cents, 5200);
  assert.equal(r.portes_cents, 600);
  assert.equal(r.total_cents, 5200 + 600);
  assert.equal(r.unidades, 2);
  assert.equal(r.zona, 'pt');
  assert.equal(r.pagamento, 'mbway');
  assert.equal(r.metodo, 'mb_way');
});

test('uma peça volumosa: portes de 8,50 €', () => {
  const r = ok({ linhas: [linha({ slug: 'protetor-de-grades', tecido: 'musselina-cru', detalhes: 'combinar' }), linha()] });
  assert.equal(r.portes_cents, 850);
  assert.equal(r.total_cents, r.subtotal_cents + 850);
});

test('o suplemento da opção e o do nome somam-se, como em linhaDoCarrinho', () => {
  const l = linha({ slug: 'colcha-dupla-face', qtd: 2, opcoes: { tamanho: 1 }, detalhes: 'combinar', texto: 'Matilde' });
  const esperado = linhaDoCarrinho(C.produtos['colcha-dupla-face'], l, C);
  assert.equal(esperado.ok, true);
  const r = ok({ linhas: [l] });
  assert.equal(r.linhas[0].unitario_cents, esperado.unitario);
  assert.equal(r.linhas[0].unitario_cents, 5800 - 1700 + 300);
  assert.equal(r.linhas[0].total_cents, esperado.unitario * 2);
  assert.deepEqual(r.linhas[0].escolha.opcoes, { tamanho: 1 });
});

test('a zona «europa» é sob consulta', () => {
  recusa({ zona: 'europa' }, { campo: 'zona', message: 'Para este país os portes são sob consulta: envie-nos uma mensagem antes de encomendar.' });
  recusa({ zona: 'marte' }, { campo: 'zona' });
  recusa({ zona: undefined }, { campo: 'zona' });
});

test('tecido que não existe ou não está à venda: a frase das regras, campo «tecido», linha 0', () => {
  recusa({ linhas: [linha({ tecido: 'nao-existe' })] }, { campo: 'tecido', linha: 0, message: 'Tecido: essa escolha não existe.' });
  const cat = catalogoDeEnsaio();
  cat.tecidos[0].disponivel = false;
  recusa({ linhas: [linha()] }, { campo: 'tecido', linha: 0, message: 'Tecido: essa escolha não existe.' }, cat);
  recusa({ linhas: [linha(), linha({ tecido: '' })] }, { campo: 'tecido', linha: 1, message: 'Escolha o tecido.' });
});

test('produto inexistente ou sem preço: «Este produto não se compra no site.»', () => {
  recusa({ linhas: [linha({ slug: 'nao-existe' })] }, { message: 'Este produto não se compra no site.', linha: 0 });
  recusa({ linhas: [linha({ slug: '__proto__' })] }, { message: 'Este produto não se compra no site.' });
  const cat = catalogoDeEnsaio();
  delete cat.produtos['almofada-nuvem'].preco;
  recusa({}, { message: 'Este produto não se compra no site.' }, cat);
});

test('uma peça em rotura de stock não se encomenda, e diz-se qual é a linha; as outras passam', () => {
  const cat = catalogoDeEnsaio();
  cat.produtos['colcha-dupla-face'].esgotado = true;
  const colcha = linha({ slug: 'colcha-dupla-face', opcoes: { tamanho: 1 }, detalhes: 'combinar', texto: 'Matilde' });
  recusa({ linhas: [linha(), colcha] }, { message: 'Esta peça está em rotura de stock.', linha: 1, campo: null }, cat);
  assert.equal(ok({ linhas: [linha()] }, cat).linhas.length, 1);
  assert.equal(ok({ linhas: [linha(), colcha] }).linhas.length, 2);
});

test('o nome obrigatório vazio: «Escreva …», campo «texto»', () => {
  const v = linha({ slug: 'vela-de-batismo', tecido: '', laco: 'verde-oliva', texto: '  ', data: '2027-03-20' });
  recusa({ linhas: [v] }, { campo: 'texto', linha: 0, message: /^Escreva /u });
});

test('a data do batismo: passada é recusada, hoje e futuro passam', () => {
  const v = (data) => linha({ slug: 'vela-de-batismo', tecido: '', laco: 'verde-oliva', texto: 'Matilde', data });
  recusa({ linhas: [v('2026-12-09')] }, { campo: 'data', linha: 0, message: 'A data do batismo já passou.' });
  recusa({ linhas: [v('')] }, { campo: 'data', message: 'Escolha a data do batismo.' });
  recusa({ linhas: [v('2027-02-31')] }, { campo: 'data' });
  assert.equal(ok({ linhas: [v('2026-12-10')] }).linhas[0].escolha.data, '2026-12-10');
  assert.equal(ok({ linhas: [v('2027-03-20')] }).linhas[0].escolha.data, '2027-03-20');
});

test('o conjunto de batismo: várias linhas com o mesmo nome e data, cada uma com a data no resumo', () => {
  const peca = (slug, extra = {}) => linha({ slug, tecido: '', laco: 'verde-oliva', texto: 'Matilde', data: '2027-03-20', ...extra });
  const r = ok({ linhas: [peca('vela-de-batismo'), peca('vela-de-batismo', { laco: 'amarelo-pastel' })] });
  assert.equal(r.linhas.length, 2);
  for (const l of r.linhas) {
    assert.ok(l.resumo.includes('Data: 20.03.2027'), l.resumo.join('|'));
    assert.equal(l.escolha.texto, 'Matilde');
  }
});

test('as notas ficam só em escolha.notas, nunca no resumo (que a página «obrigado» mostra)', () => {
  const r = ok({ linhas: [linha({ notas: 'Entregar ao vizinho do 2.º' })] });
  assert.equal(r.linhas[0].escolha.notas, 'Entregar ao vizinho do 2.º');
  assert.ok(!r.linhas[0].resumo.some((x) => /vizinho|Nota/u.test(x)), r.linhas[0].resumo.join('|'));
  recusa({ linhas: [linha({ notas: 'x'.repeat(LIMITES.notas + 1) })] }, { campo: 'notas', linha: 0 });
});

test('o texto vem limpo (controlo e invisíveis saem) e escolhas que o produto não pede não ficam', () => {
  const v = linha({ slug: 'vela-de-batismo', tecido: 'musselina-branca', laco: 'verde-oliva', texto: ' Ma​tilde\n ', data: '2027-03-20' });
  const r = ok({ linhas: [v] });
  assert.equal(r.linhas[0].escolha.texto, 'Matilde');
  assert.equal(r.linhas[0].escolha.tecido, '');
});

/* 28 dez 2026: a vela com os enfeites à escolha (um ou mais), a cor do laço só com o laço e o nome só com a medalha. */
const comEnfeites = () => {
  const cat = catalogoDeEnsaio();
  Object.assign(cat.produtos['vela-de-batismo'], {
    opcoes: [{ id: 'enfeites', nome: 'Enfeites', varias: true, valores: [{ nome: 'Cordão', suplemento: 0 }, { nome: 'Laço', suplemento: 0, marcado: true }, { nome: 'Renda', suplemento: 0 }, { nome: 'Flores', suplemento: 2 }, { nome: 'Medalha gravada', suplemento: 0, marcado: true }] }],
    escolhas: ['laco', 'renda'], escolhasSe: { laco: ['enfeites', 1], renda: ['enfeites', 2] },
  });
  cat.produtos['vela-de-batismo'].personalizacao.seOpcao = ['enfeites', 4];
  return cat;
};
const velaCom = (enfeites, sobre = {}) => linha({ slug: 'vela-de-batismo', tecido: '', opcoes: { enfeites }, laco: 'verde-oliva', renda: 'renda-2', texto: 'Matilde', data: '2027-03-20', ...sobre });

test('uma opção com vários valores: ficam os escolhidos, somam-se, e o que não se pede não fica na encomenda', () => {
  const cat = comEnfeites();
  const cheia = ok({ linhas: [velaCom([1, 2, 4])] }, cat).linhas[0];
  assert.deepEqual(cheia.escolha.opcoes, { enfeites: [1, 2, 4] });
  assert.equal(cheia.unitario_cents, 2800);
  assert.deepEqual(cheia.resumo, ['Enfeites: Laço, Renda, Medalha gravada', 'Cor do laço: Verde-oliva', 'Renda: Renda 2', 'Nome: Matilde', 'Data: 20.03.2027']);
  const simples = ok({ linhas: [velaCom([0, 3])] }, cat).linhas[0];
  assert.equal(simples.unitario_cents, 3000);
  assert.deepEqual(simples.resumo, ['Enfeites: Cordão, Flores']);
  assert.deepEqual([simples.escolha.laco, simples.escolha.renda, simples.escolha.texto, simples.escolha.data], ['', '', '', '']);
});

test('uma opção com vários valores: sem nenhum, com um que não existe ou sem ser uma lista, recusa-se na opção', () => {
  const cat = comEnfeites();
  for (const mau of [[], [9], [-1], 1, 'x', null, undefined, { 0: 1 }, [1, 'x'], Array.from({ length: 5000 }, () => 9)]) recusa({ linhas: [velaCom(mau)] }, { campo: 'enfeites', linha: 0, message: 'Escolha pelo menos uma opção em «Enfeites».' }, cat);
  recusa({ linhas: [velaCom([1], { laco: '' })] }, { campo: 'laco', message: 'Escolha a cor do laço.' }, cat);
  recusa({ linhas: [velaCom([4], { texto: '' })] }, { campo: 'texto' }, cat);
  // repetidos e fora de ordem são a mesma escolha: não se pagam duas vezes, e a encomenda guarda-os por ordem
  const r = ok({ linhas: [velaCom([3, 1, 3, '1'])] }, cat).linhas[0];
  assert.equal(r.unitario_cents, 3000);
  assert.deepEqual(r.escolha.opcoes, { enfeites: [1, 3] });
});

test('0 linhas ou mais de 30; quantidade fora dos limites', () => {
  recusa({ linhas: [] }, { campo: 'linhas' });
  recusa({ linhas: undefined }, { campo: 'linhas' });
  recusa({ linhas: Array.from({ length: 31 }, () => linha()) }, { campo: 'linhas' });
  assert.equal(ok({ linhas: Array.from({ length: 30 }, () => linha()) }).unidades, 30);
  recusa({ linhas: [linha({ qtd: 0 })] }, { message: 'Quantidade inválida.', linha: 0 });
  recusa({ linhas: [linha({ qtd: LIMITES.quantidade[1] + 1 })] }, { message: 'Quantidade inválida.' });
  recusa({ linhas: [linha({ qtd: 1.5 })] }, { message: 'Quantidade inválida.' });
  recusa({ linhas: [linha({ qtd: '2' })] }, { message: 'Quantidade inválida.' });
  recusa({ linhas: [null] }, { campo: null });
});

test('o cliente: cada falha com o seu campo', () => {
  const cli = (sobre) => ({ cliente: clienteValido(sobre) });
  recusa(cli({ nome: ' ' }), { campo: 'nome' });
  recusa(cli({ nome: 'a'.repeat(121) }), { campo: 'nome' });
  recusa(cli({ email: 'ana@' }), { campo: 'email' });
  recusa(cli({ telefone: '91234567' }), { campo: 'telefone' });
  recusa(cli({ nif: '123456780' }), { campo: 'nif' });
  recusa(cli({ morada: '' }), { campo: 'morada' });
  recusa(cli({ codigoPostal: '27350' }), { campo: 'codigoPostal' });
  recusa(cli({ localidade: '' }), { campo: 'localidade' });
  recusa({ cliente: null }, { campo: 'nome' });
});

test('o código postal: 1000000 grava-se 1000-000; 9999-999 (ilhas) passa; o NIF certo e vazio passam', () => {
  assert.equal(ok({ cliente: clienteValido({ codigoPostal: '1000000' }) }).cliente.codigoPostal, '1000-000');
  assert.equal(ok({ cliente: clienteValido({ codigoPostal: '9999-999' }) }).cliente.codigoPostal, '9999-999');
  assert.equal(ok({ cliente: clienteValido({ codigoPostal: '2735 000' }) }).cliente.codigoPostal, '2735-000');
  const r = ok({ cliente: clienteValido({ nif: '999 999 990', email: 'ANA@Exemplo.PT' }) });
  assert.equal(r.cliente.nif, '999999990');
  assert.equal(r.cliente.email, 'ana@exemplo.pt');
  assert.equal(ok({ cliente: clienteValido({ nif: '' }) }).cliente.nif, '');
  assert.deepEqual(Object.keys(ok().cliente).sort(), ['codigoPostal', 'email', 'localidade', 'morada', 'nif', 'nome', 'telefone']);
});

test('o pagamento tem de ser um dos da loja', () => {
  recusa({ pagamento: 'paypal' }, { campo: 'pagamento' });
  recusa({ pagamento: undefined }, { campo: 'pagamento' });
  recusa({ pagamento: 'cartao' }, { campo: 'pagamento' }, catalogoDeEnsaio({ loja: { ...C.loja, pagamentos: ['mbway'] } }));
  assert.equal(ok({ pagamento: 'cartao' }).metodo, 'card');
  assert.equal(ok({ pagamento: 'multibanco' }).metodo, 'multibanco');
});

test('um corpo que não é objeto é recusado', () => {
  assert.throws(() => validarPedido(null, C, { hoje: HOJE }), ErroDoPedido);
  assert.throws(() => validarPedido([], C, { hoje: HOJE }), ErroDoPedido);
});

test('o erro tem o corpo para o site: { erro, campo?, linha? }', () => {
  try { ok({ linhas: [linha({ tecido: '' })] }); assert.fail('devia recusar'); } catch (e) {
    assert.deepEqual(e.corpo, { erro: 'Escolha o tecido.', campo: 'tecido', linha: 0 });
    assert.equal(e.status, 400);
  }
});

test('hojeLisboa, os validadores e o mapa dos meios', () => {
  assert.equal(hojeLisboa(new Date('2026-07-01T23:30:00Z')), '2026-07-02');
  assert.equal(hojeLisboa(new Date('2026-12-10T23:30:00Z')), '2026-12-10');
  assert.equal(nifValido('999999990'), true);
  assert.equal(nifValido('123456780'), false);
  assert.equal(emailValido('a@b.pt'), true);
  assert.equal(emailValido('a@b'), false);
  assert.equal(telefoneValido('+351 912 345 678'), true);
  assert.equal(telefoneValido('12345678'), false);
  assert.deepEqual({ ...METODO_STRIPE }, { mbway: 'mb_way', multibanco: 'multibanco', cartao: 'card' });
});

test('limpar com `linhas` (as notas do painel) guarda as mudanças de linha, com uma linha em branco no máximo; sem ele, tudo numa linha', async () => {
  const { limpar } = await import('../validar.js');
  assert.equal(limpar('Ligar antes\r\nde entregar.', 1000, { linhas: true }), 'Ligar antes\nde entregar.');
  assert.equal(limpar('a  \n\n\n\n b\t\u0007c', 1000, { linhas: true }), 'a\n\nb c');
  assert.equal(limpar('a\nb\r\nc'), 'a b c');
  assert.equal(limpar(' \n ', 10, { linhas: true }), '');
  assert.equal(limpar('abcdef', 3, { linhas: true }), 'abc');
});
