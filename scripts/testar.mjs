// Testes rápidos do conteúdo e das regras (correm antes de cada publicação):  node scripts/testar.mjs
// O caminho da compra no browser prova-se à parte (Playwright, no Chromium e no WebKit).
//
// O CONTEÚDO MUDA NO PAINEL (backoffice.mimartebaby.pt): os preços, os tecidos à venda, os portes e as peças no site
// são delas. No conteúdo de hoje confere-se só o que pararia ou estragaria o site (o que bloqueia, e uma peça à venda
// que o gerador esconderia); um aviso, ou uma peça fora do site («No site» desligado), não pára nada. As contas das
// regras (as opções, os suplementos, o nome, o batismo, os portes) conferem-se no «preçário 2026», CONGELADO AQUI como
// estava a 4 dez 2026: um preço novo no painel nunca pára a publicação. No GitHub Actions, cada falha vai também como
// anotação (::error), como as do gerador: é o que o painel lê para dizer porque é que a publicação parou.
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import * as R from '../src/lib/regras.mjs';
import { emLinha, paragrafos, marcadoresDe } from '../src/escrita.mjs';
import { carregarFotos, portesPT, fotosDoFolho, whatsappUrl, telefoneBonito, PRAZO_MAXIMO } from '../src/util.mjs';
import { paginasDeTexto } from '../src/textos.mjs';
import * as P from '../src/paginas.mjs';
import { PREFIXOS_ANTIGOS, CAMINHOS_ANTIGOS } from '../src/reencaminhar.mjs';
import { caminhoParaOGoogle, chat } from '../src/layout.mjs';
import { historia, dataDe } from '../src/datas.mjs';
import { BOTAO_ENCOMENDA, notaChamada } from '../legal-comum/index.mjs';

const { quemFaz, aviso, feitoPor } = P;
const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const ler = (f) => JSON.parse(readFileSync(RAIZ + f, 'utf8'));
const loja = ler('content/loja.json');
const catalogo = ler('content/catalogo.json');
const fotos = ler('content/fotos.json');
const inicio = ler(R.FICHEIROS.inicio);
const sobre = ler(R.FICHEIROS.sobre);
const como = ler(R.FICHEIROS.como);
const produtos = Object.fromEntries(readdirSync(RAIZ + 'content/produtos').filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), { slug: f.slice(0, -5), ...ler('content/produtos/' + f) }]));

let ok = 0;
const falhas = [];
const conferir = (cond, msg) => (cond ? ok++ : falhas.push(msg));

// 1. O conteúdo de hoje: nada que bloqueie, e nenhuma peça à venda escondida (também com o que há nas pastas de media/,
//    como o gerador). Os avisos e as peças fora do site não contam: o painel deixa gravá-los, e o gerador segue.
const conteudo = { loja, catalogo, produtos, fotos, inicio, sobre, como };
const nomesEm = (pasta) => { try { return readdirSync(RAIZ + pasta); } catch { return []; } };
const ficheiros = {
  fotos: nomesEm(R.PASTAS.fotos).filter((f) => /\.jpg$/i.test(f)).map((f) => f.replace(/\.jpg$/i, '')),
  amostras: [R.PASTAS.tecidos, R.PASTAS.batismo].flatMap((p) => nomesEm(p).map((f) => R.chaveDeAmostra(p, f)).filter(Boolean)),
  letras: nomesEm(R.PASTAS.letras),
};
const paramOSite = (lista) => lista.filter((p) => p.classe === 'bloqueia' || (p.classe === 'neutraliza' && R.noSite(produtos[String(p.chave).split(':')[1]])));
const doConteudo = [];
for (const [lista, oQue] of [[R.problemas(conteudo), 'problemas no conteúdo'], [R.problemas({ ...conteudo, ficheiros }), 'problemas com os ficheiros']]) {
  const maus = paramOSite(lista);
  doConteudo.push(...maus);
  conferir(!maus.length, `${oQue}: ${maus.map((p) => p.mensagem).join(' | ')}`);
}

// 2. As contas das regras, no «preçário 2026» e no «preçário batismo» (destaques do Instagram), congelados aqui: só os
//    campos que as regras lêem, e as escolhas, os laços e as rendas que os testes usam.
const PRECARIO = {
  'fralda-dupla': {"nome":"Fralda dupla","preco":16,"personalizacao":{"tipo":"bordado","incluida":true,"rotulo":"Nome a bordar","max":22},"escolhas":["tecido","detalhes","linha"]},
  'tapa-ovo': {"nome":"Tapa ovo","preco":26,"personalizacao":{"tipo":"bordado","incluida":false,"suplemento":3,"rotulo":"Nome a bordar","max":22},"escolhas":["tecido","detalhes","linha"]},
  'colcha-dupla-face': {"nome":"Colcha dupla face","preco":57,"volumoso":true,"opcoes":[{"id":"tamanho","nome":"Tamanho","valores":[{"nome":"Berço, 60×120 cm","suplemento":0},{"nome":"Mini berço, 50×80 cm","suplemento":-17}]}],"personalizacao":{"tipo":"bordado","incluida":false,"suplemento":3,"rotulo":"Nome a bordar","max":22},"escolhas":["tecido","detalhes","linha"]},
  'lencois': {"nome":"Conjunto de lençóis","preco":37,"opcoes":[{"id":"tamanho","nome":"Tamanho","valores":[{"nome":"Berço","suplemento":0},{"nome":"Mini berço, 50×80 cm","suplemento":-9}]}],"personalizacao":{"tipo":"bordado","incluida":true,"rotulo":"Nome a bordar","max":22},"escolhas":["tecido","detalhes","linha"]},
  'protetor-de-grades': {"nome":"Protetor de grades","preco":47,"volumoso":true,"opcoes":[{"id":"folho","nome":"Acabamento","valores":[{"nome":"Sem folho","suplemento":0},{"nome":"Com folho","suplemento":4}]}],"escolhas":["tecido","detalhes"]},
  'saquinho-multiusos': {"nome":"Saquinho multiusos","preco":12.5,"opcoes":[{"id":"bordado","nome":"Nome bordado","valores":[{"nome":"Sem nome","suplemento":0},{"nome":"Com o nome bordado","suplemento":3.5}]}],"personalizacao":{"tipo":"bordado","incluida":true,"rotulo":"Nome a bordar","max":22,"seOpcao":["bordado",1]},"escolhas":["tecido","detalhes","linha"]},
  'envelope-primeira-roupinha': {"nome":"Envelope da primeira roupinha","preco":22,"opcoes":[{"id":"folho","nome":"Acabamento","valores":[{"nome":"Sem folho","suplemento":0},{"nome":"Com folho","suplemento":3}]}],"personalizacao":{"tipo":"bordado","incluida":true,"rotulo":"Nome a bordar","max":22},"escolhas":["tecido","detalhes","linha"]},
  'manta-personalizada': {"nome":"Manta personalizada","preco":30,"opcoes":[{"id":"folho","nome":"Acabamento","valores":[{"nome":"Sem folho","suplemento":0},{"nome":"Com folho","suplemento":5}]}],"personalizacao":{"tipo":"bordado","incluida":true,"rotulo":"Nome a bordar","max":22},"escolhas":["tecido","detalhes","linha"]},
  'toalha-de-banho': {"nome":"Toalha de banho com capuz","preco":22,"opcoes":[{"id":"tamanho","nome":"Tamanho","valores":[{"nome":"80 cm","suplemento":0},{"nome":"100 cm","suplemento":3}]}],"personalizacao":{"tipo":"bordado","incluida":true,"rotulo":"Nome a bordar","max":22},"escolhas":["tecido","detalhes","linha"]},
  'almofada-de-amamentacao': {"nome":"Almofada de amamentação","preco":40,"volumoso":true,"opcoes":[{"id":"folho","nome":"Acabamento","valores":[{"nome":"Sem folho","suplemento":0},{"nome":"Com folho","suplemento":5}]}],"personalizacao":{"tipo":"bordado","incluida":false,"suplemento":3,"rotulo":"Nome a bordar","max":22},"escolhas":["tecido","detalhes","linha"]},
  'prende-chupeta': {"nome":"Prende chupeta","preco":13,"opcoes":[{"id":"laco","nome":"Laço","valores":[{"nome":"Com laço","suplemento":0},{"nome":"Sem laço","suplemento":0}]}],"personalizacao":{"tipo":"gravacao","incluida":true,"rotulo":"Nome a gravar","max":14},"escolhas":["tecido","detalhes"]},
  'babete': {"nome":"Babete","preco":7.5,"escolhas":["tecido"]},
  'escova': {"nome":"Escova de cabelo","preco":10,"personalizacao":{"tipo":"gravacao","incluida":true,"rotulo":"Nome a gravar","max":14}},
  'vela-de-batismo': {"nome":"Vela de batismo","preco":27,"personalizacao":{"tipo":"acrilico","incluida":true,"rotulo":"Nome","max":22,"obrigatoria":true,"data":true},"escolhas":["laco"]},
  'toalha-de-batismo': {"nome":"Toalha de batismo","preco":28,"personalizacao":{"tipo":"bordado","incluida":true,"rotulo":"Nome","max":22,"obrigatoria":true,"data":true},"escolhas":["renda","linha"]},
  'concha-de-batismo': {"nome":"Concha de batismo","preco":16,"opcoes":[{"id":"concha","nome":"Concha","valores":[{"nome":"Vieira","suplemento":0},{"nome":"Madrepérola","suplemento":0}]},{"id":"enfeite","nome":"Enfeite","valores":[{"nome":"Com laço","suplemento":0},{"nome":"Com flores","suplemento":0}]}],"escolhas":["laco"]},
  'caixa-de-batismo': {"nome":"Caixa de batismo","preco":45,"volumoso":true,"opcoes":[{"id":"tamanho","nome":"Para guardar","valores":[{"nome":"A vela, a toalha e a concha","suplemento":0},{"nome":"Os acessórios e a roupa","suplemento":20}]}],"personalizacao":{"tipo":"bordado","incluida":true,"rotulo":"Nome","max":22,"obrigatoria":true,"data":true},"escolhas":["linha"]},
};
const CAT = {"tecidos":[{"id":"vichy-rosa","nome":"Vichy rosa","grupo":"vichy","cor":"#CAB7B6"},{"id":"vichy-bege","nome":"Vichy bege","grupo":"vichy","cor":"#BFC0BB"}],"detalhes":[{"id":"combinar","nome":"A combinar com o tecido","cor":null}],"linhas":[{"id":"combinar","nome":"A combinar com o tecido","cor":null}],"lacos":[{"id":"bege","nome":"Bege","cor":"#D3C3B9"}],"rendas":[{"id":"renda-1","nome":"Renda 1"}]};
const LOJA_2026 = {"instagram":"mimarte.geral","entrega":{"porConfirmar":true,"transportadora":"CTT","zonas":[{"id":"pt","nome":"Portugal","portes":6,"portesVolume":8.5},{"id":"europa","nome":"Outro país da Europa","portes":null}]},"pagamentos":{"meios":["MB WAY","Multibanco","cartão"]},"prazo":null,"batismoAntecedencia":"cerca de dois meses","empresa":{"nome":null,"nif":null,"morada":null,"email":null,"localidade":null}};
const T = 'vichy-rosa';
const preco = (slug, escolha = {}) => R.conferirEscolha(PRECARIO[slug], { tecido: T, ...escolha }, CAT);
const euros = (slug, escolha) => preco(slug, escolha).unitario;
conferir(euros('fralda-dupla') === 1600, 'fralda dupla 16 €');
conferir(euros('fralda-dupla', { texto: 'Matilde' }) === 1600, 'fralda com o nome continua 16 € (bordado incluído)');
conferir(euros('tapa-ovo') === 2600, 'tapa ovo 26 €');
conferir(euros('tapa-ovo', { texto: 'Francisco' }) === 2900, 'tapa ovo com o nome 29 € (+3 €)');
conferir(euros('colcha-dupla-face') === 5700 && euros('colcha-dupla-face', { opcoes: { tamanho: 1 } }) === 4000, 'colcha 57 € / mini berço 40 €');
conferir(euros('lencois') === 3700 && euros('lencois', { opcoes: { tamanho: 1 } }) === 2800, 'lençóis 37 € / 28 €');
conferir(euros('protetor-de-grades') === 4700 && euros('protetor-de-grades', { opcoes: { folho: 1 } }) === 5100, 'protetor 47 € / 51 €');
conferir(euros('saquinho-multiusos') === 1250, 'saquinho sem bordado 12,50 €');
conferir(euros('saquinho-multiusos', { opcoes: { bordado: 1 }, texto: 'Rita' }) === 1600, 'saquinho com bordado 16 €');
conferir(!preco('saquinho-multiusos', { opcoes: { bordado: 1 } }).ok, 'saquinho «com o nome» sem nome é recusado');
conferir(euros('envelope-primeira-roupinha') === 2200 && euros('envelope-primeira-roupinha', { opcoes: { folho: 1 } }) === 2500, 'envelope 22 € / 25 €');
conferir(euros('manta-personalizada') === 3000 && euros('manta-personalizada', { opcoes: { folho: 1 } }) === 3500, 'manta 30 € / 35 €');
conferir(euros('toalha-de-banho') === 2200 && euros('toalha-de-banho', { opcoes: { tamanho: 1 } }) === 2500, 'toalha 22 € / 25 €');
conferir(euros('almofada-de-amamentacao') === 4000 && euros('almofada-de-amamentacao', { opcoes: { folho: 1 } }) === 4500, 'amamentação 40 € / 45 €');
conferir(euros('prende-chupeta') === 1300 && euros('babete') === 750 && euros('escova') === 1000, 'prende chupeta 13 €, babete 7,50 €, escova 10 €');
conferir(R.precoBase(PRECARIO['colcha-dupla-face']).base === 4000 && R.precoBase(PRECARIO['colcha-dupla-face']).desde, 'colcha «desde 40 €»');
const B = { laco: 'bege', renda: 'renda-1', texto: 'Maria', data: '2026-05-23' };
conferir(euros('vela-de-batismo', B) === 2700 && euros('toalha-de-batismo', B) === 2800 && euros('concha-de-batismo', B) === 1600, 'vela 27 €, toalha 28 €, concha 16 €');
conferir(euros('caixa-de-batismo', B) === 4500 && euros('caixa-de-batismo', { ...B, opcoes: { tamanho: 1 } }) === 6500, 'caixa 45 € / 65 €');

// 3. As regras recusam o que a página não deixa fazer
conferir(!R.conferirEscolha(PRECARIO['tapa-ovo'], {}, CAT).ok, 'sem tecido é recusado');
conferir(!preco('tapa-ovo', { tecido: 'nao-existe' }).ok, 'tecido que não existe é recusado');
conferir(!preco('vela-de-batismo', { ...B, laco: '' }).ok, 'vela sem a cor do laço é recusada');
conferir(!preco('vela-de-batismo', { ...B, texto: '' }).ok, 'vela sem o nome é recusada');
conferir(!preco('vela-de-batismo', { ...B, data: '' }).ok, 'vela sem a data é recusada');
conferir(!preco('toalha-de-batismo', { ...B, renda: 'renda-99' }).ok, 'renda que não existe é recusada');
conferir(!preco('fralda-dupla', { texto: 'x'.repeat(40) }).ok, 'nome comprido demais é recusado');
conferir(!preco('colcha-dupla-face', { opcoes: { tamanho: 7 } }).ok, 'opção que não existe é recusada');
conferir(R.linhaDoCarrinho(PRECARIO['babete'], { tecido: T, qtd: 0 }, CAT).ok === false, 'quantidade 0 recusada');
conferir(R.linhaDoCarrinho(PRECARIO['babete'], { tecido: T, qtd: 21 }, CAT).ok === false, 'quantidade 21 recusada');

// 3b. As opções em que se pode escolher mais do que um valor (`varias`) e as escolhas que só se pedem com um valor
//     (`escolhasSe`): a vela e a concha como a Diana as descreveu a 28 dez 2026 («as velas podem ter cordão, laço, renda, flores
//     e medalha gravada»; «as conchas (…) opção de ter laço, renda ou ambos»). O preço não muda com os enfeites.
{
  const c2 = { ...CAT, rendas: [{ id: 'renda-1', nome: 'Renda 1' }] };
  const vela = (extra = {}) => ({ nome: 'Vela', preco: 28, opcoes: [{ id: 'enfeites', nome: 'Enfeites', varias: true, valores: [
    { nome: 'Cordão', suplemento: 0 }, { nome: 'Laço', suplemento: 0, marcado: true }, { nome: 'Renda', suplemento: 0 }, { nome: 'Flores', suplemento: 0 }, { nome: 'Medalha gravada', suplemento: 0, marcado: true }] }],
  personalizacao: { tipo: 'acrilico', incluida: true, rotulo: 'Nome', max: 22, obrigatoria: true, data: true, seOpcao: ['enfeites', 4] },
  escolhas: ['laco', 'renda'], escolhasSe: { laco: ['enfeites', 1], renda: ['enfeites', 2] }, ...extra });
  const com = (enfeites, resto = {}, p = vela()) => R.conferirEscolha(p, { opcoes: { enfeites }, ...resto }, c2);

  const simples = com([0, 3]);
  conferir(simples.ok && simples.unitario === 2800 && simples.resumo.join(' | ') === 'Enfeites: Cordão, Flores', `vela só com cordão e flores: não pede laço, renda, nome nem data (${JSON.stringify(simples)})`);
  const cheia = com([4, 2, 1, 1, 0], { laco: 'bege', renda: 'renda-1', texto: 'Maria', data: '2027-05-23' });
  conferir(cheia.ok && cheia.unitario === 2800 && cheia.resumo.join(' | ') === `Enfeites: Cordão, Laço, Renda, Medalha gravada | Cor do laço: ${CAT.lacos.find((l) => l.id === 'bege').nome} | Renda: Renda 1 | Nome: Maria | Data: 23.05.2027`,
    `vela com quase tudo, por ordem e sem repetidos (${JSON.stringify(cheia)})`);
  for (const [enfeites, porque] of [[[], 'nada escolhido'], [undefined, 'sem a opção'], [[9], 'um valor que não existe'], [1, 'um número em vez de uma lista'], [['x'], 'um valor que não é número']]) {
    const r = com(enfeites, { laco: 'bege' });
    conferir(!r.ok && r.campo === 'enfeites' && /pelo menos uma/.test(r.erro), `vela com ${porque}: é recusada, na opção (${JSON.stringify(r)})`);
  }
  conferir(com([1]).campo === 'laco' && com([2]).campo === 'renda' && com([4]).campo === 'texto' && com([4], { texto: 'Maria' }).campo === 'data', 'vela: o laço pede a cor, a renda pede a renda, e a medalha pede o nome e a data');
  conferir(!/toalha/i.test(com([2]).erro), 'a renda pede-se sem falar da toalha (também é da vela e da concha)');
  const sobra = com([0], { laco: 'bege', renda: 'renda-1', texto: 'Maria', data: '2027-05-23' });
  conferir(sobra.ok && sobra.resumo.join() === 'Enfeites: Cordão', 'o que não se pede não aparece no resumo');
  conferir(JSON.stringify(R.opcoesIniciais(vela())) === '{"enfeites":[1,4]}' && JSON.stringify(R.opcoesIniciais(PRECARIO['concha-de-batismo'])) === '{"concha":0,"enfeite":0}', 'ao abrir: as marcadas numa de «várias», a primeira nas outras');
  conferir(R.pedeEscolha(vela(), 'laco', { enfeites: [1, 4] }) && !R.pedeEscolha(vela(), 'renda', { enfeites: [1, 4] }) && !R.pedeEscolha(vela(), 'tecido', { enfeites: [1, 4] })
    && R.pedeTexto(vela(), { enfeites: [4] }) && !R.pedeTexto(vela(), { enfeites: [1] }), 'o que se pede com cada valor');

  // os suplementos: somam-se os dos valores escolhidos, e um que soma ao preço nunca vem marcado
  const paga = vela({ opcoes: [{ id: 'enfeites', nome: 'Enfeites', varias: true, valores: [{ nome: 'Cordão', suplemento: 0 }, { nome: 'Flores', suplemento: 3, marcado: true }, { nome: 'Renda', suplemento: 2.5 }] }], personalizacao: undefined, escolhas: [], escolhasSe: undefined });
  conferir(com([1, 2], {}, paga).unitario === 3350 && com([0], {}, paga).unitario === 2800, 'os suplementos dos valores escolhidos somam-se');
  conferir(JSON.stringify(R.opcoesIniciais(paga)) === '{"enfeites":[]}', 'um valor que soma ao preço não vem marcado');
  const base = (...suplementos) => { const b = R.precoBase(vela({ opcoes: [{ id: 'enfeites', nome: 'Enfeites', varias: true, valores: suplementos.map((s, i) => ({ nome: `v${i}`, suplemento: s })) }] })); return `${b.base}${b.desde ? ' desde' : ''}`; };
  conferir(base(0, 0, 0) === '2800' && base(0, 3) === '2800 desde' && base(2, 3) === '3000 desde' && base(-1, -2, 4) === '2500 desde' && base(3, 3) === '3100 desde', 'o «desde» de uma opção de várias: pelo menos uma, e as que descontam juntam-se');

  // uma condição que aponta para um valor que já não existe pede-se sempre: antes a mais do que perder o nome
  const perdida = vela({ escolhasSe: { laco: ['enfeites', 9], renda: ['outra', 0] } });
  conferir(R.pedeEscolha(perdida, 'laco', { enfeites: [0] }) && R.pedeEscolha(perdida, 'renda', { enfeites: [0] }) && R.pedeTexto(vela({ opcoes: [] }), {}), 'uma condição sem o valor pede-se sempre');

  // com um só valor à escolha (as opções de sempre) também se pode pedir só com um deles; e a caixa sem `varias` continua igual
  const fita = { nome: 'Fita', preco: 5, opcoes: [{ id: 'laco', nome: 'Laço', valores: [{ nome: 'Sem laço', suplemento: 0 }, { nome: 'Com laço', suplemento: 1 }] }], escolhas: ['laco'], escolhasSe: { laco: ['laco', 1] } };
  conferir(R.conferirEscolha(fita, {}, c2).ok && R.conferirEscolha(fita, { opcoes: { laco: 1 } }, c2).campo === 'laco' && R.conferirEscolha(fita, { opcoes: { laco: 1 }, laco: 'bege' }, c2).unitario === 600, 'com uma opção de um só valor, a escolha pede-se só com o valor dela');
}

// 4. Os portes: 6 € em Portugal, 8,50 € com peças grandes, a combinar para a Europa
conferir(R.portesDe(LOJA_2026, 'pt', [{ slug: 'fralda-dupla' }], PRECARIO) === 600, 'portes 6 €');
conferir(R.portesDe(LOJA_2026, 'pt', [{ slug: 'fralda-dupla' }, { slug: 'colcha-dupla-face' }], PRECARIO) === 850, 'portes 8,50 € com a colcha');
conferir(R.portesDe(LOJA_2026, 'europa', [{ slug: 'fralda-dupla' }], PRECARIO) === null, 'Europa: a combinar');

// 5. Cada fotografia das peças no site tem descrição; a cor de um tecido, quando a tem, é #RRGGBB
for (const p of Object.values(produtos).filter(R.noSite)) for (const f of p.fotos || []) conferir(Boolean(fotos[f]?.alt), `${p.slug}: a fotografia ${f} tem descrição`);
for (const t of catalogo.tecidos) conferir(t.cor == null || /^#[0-9A-F]{6}$/i.test(t.cor), `tecido ${t.id}: a cor é #RRGGBB`);

// 6. O que o painel pode estragar: o gerador pára (bloqueia) ou só avisa (os problemas que o conteúdo de hoje já tem
//    não contam: um aviso de hoje não é deste teste)
const com = (mudar) => { const c = structuredClone(conteudo); mudar(c); return R.problemas(c); };
const tem = (lista, classe, chave) => lista.some((p) => p.classe === classe && p.chave === chave);
const deHoje = new Set(R.problemas(conteudo).map((p) => p.chave));
const novos = (lista) => lista.filter((p) => !deHoje.has(p.chave));
conferir(tem(com((c) => { c.loja.bordado = { letra: 'adelia.exe', escala: 1 }; }), 'bloqueia', 'loja:bordado:letra'), 'letra do bordado que não é letra: bloqueia');
conferir(!novos(com((c) => { c.loja.bordado = { letra: 'adelia.woff2', escala: 1.2 }; })).length, 'letra adelia.woff2 com escala 1,2: aceite');
conferir(tem(com((c) => { c.loja.bordado = { ...c.loja.bordado, escala: 2 }; }), 'bloqueia', 'loja:bordado:escala'), 'escala 2: bloqueia');
conferir(tem(com((c) => { c.inicio.capa.titulo = ' '; }), 'bloqueia', 'inicio:capa:titulo'), 'capa sem título: bloqueia');
conferir(tem(com((c) => { c.inicio.capa.foto = 'nao-existe'; }), 'bloqueia', 'inicio:capa:foto'), 'capa sem fotografia: bloqueia');
conferir(tem(com((c) => { c.inicio.pedidos = [...(c.inicio.pedidos || []), 'nao-existe']; }), 'avisa', 'inicio:pedidos:nao-existe'), 'mais pedidos com uma peça que não existe: avisa');
const T0 = catalogo.tecidos[0].id;
conferir(tem(com((c) => { c.inicio.tecidos = [T0]; c.catalogo.tecidos[0].disponivel = false; }), 'avisa', `inicio:tecidos:${T0}`), 'tecido esgotado na página inicial: avisa');
conferir(tem(com((c) => { c.sobre.titulo = ''; }), 'bloqueia', 'sobre:titulo'), 'Sobre nós sem título: bloqueia');
conferir(tem(com((c) => { c.como.passos = []; }), 'avisa', 'como:passos'), 'Como encomendar sem passos: avisa');
conferir(tem(com((c) => { c.catalogo.tecidos.push({ ...c.catalogo.tecidos[0] }); }), 'bloqueia', `tecido:${T0}:repetido`), 'tecido repetido: bloqueia');
conferir(tem(com((c) => { c.catalogo.categorias[0].foto = ''; }), 'bloqueia', `categoria:${catalogo.categorias[0].id}:foto`), 'categoria sem fotografia: bloqueia');

// 7. Um tecido esgotado («disponivel: false») sai das escolhas sem se apagar
const esgotado = structuredClone(CAT);
esgotado.tecidos.find((t) => t.id === T).disponivel = false;
conferir(!R.conferirEscolha(PRECARIO['tapa-ovo'], { tecido: T }, esgotado).ok, 'tecido esgotado é recusado');
conferir(R.conferirEscolha(PRECARIO['tapa-ovo'], { tecido: 'vichy-bege' }, esgotado).ok, 'os outros tecidos continuam');
const semLaco = structuredClone(CAT);
semLaco.lacos.find((l) => l.id === B.laco).disponivel = false;
conferir(!R.conferirEscolha(PRECARIO['vela-de-batismo'], B, semLaco).ok, 'laço esgotado é recusado');

// 7b. Uma peça em rotura de stock («esgotado: true», a Diana, 28 dez 2026, para o Amiguinho): continua no site, com o preço e a
//     etiqueta, e não se compra (o carrinho e o Worker usam estas mesmas regras). As páginas veem-se no build de ensaio (12b).
{
  const semStock = { ...PRECARIO['babete'], esgotado: true };
  conferir(R.esgotado(semStock) && !R.esgotado(PRECARIO['babete']) && !R.esgotado({ ...semStock, esgotado: false }), 'rotura de stock: só com «esgotado: true»');
  conferir(R.noSite(semStock) && R.precoBase(semStock)?.base === R.precoBase(PRECARIO['babete']).base, 'rotura de stock: continua no site, com o preço');
  const linha = { tecido: T, qtd: 1 };
  const r = R.linhaDoCarrinho(semStock, linha, CAT);
  conferir(R.linhaDoCarrinho(PRECARIO['babete'], linha, CAT).ok && !r.ok && r.erro === 'Esta peça está em rotura de stock.', 'rotura de stock: não se compra, e diz porquê');
  const uma = Object.keys(produtos).find((k) => R.noSite(produtos[k]) && !R.esgotado(produtos[k]));
  conferir(!novos(com((c) => { c.produtos[uma].esgotado = true; })).length, 'rotura de stock: não é um problema do conteúdo (publica-se)');
}

// 8. O texto que elas escrevem: marcadores, negrito, ligações e nada de HTML
const M = marcadoresDe(LOJA_2026);
conferir(M.pagamentos && M.transportadora && M.antecedencia && M.mensagem.startsWith('https://'), 'os marcadores têm valor');
conferir(R.MARCADORES.every((k) => typeof marcadoresDe(loja)[k] === 'string'), 'os marcadores da loja de hoje lêem-se');
conferir(emLinha('Pagamento por {{pagamentos}}.', M) === `Pagamento por ${M.pagamentos}.`, 'marcador trocado');
conferir(emLinha('{{desconhecido}}', M) === '{{desconhecido}}', 'marcador desconhecido fica como está');
conferir(emLinha('<b>x</b> & "y"') === '&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;', 'o HTML escapa-se');
conferir(emLinha('**muito** e *pouco*') === '<strong>muito</strong> e <em>pouco</em>', 'negrito e itálico');
conferir(/^<a href="[^"]*\/loja\/">a loja<\/a>$/.test(emLinha('[a loja](/loja/)')), 'ligação do site');
conferir(emLinha('[ig](https://ig.me/m/x)').includes('target="_blank"'), 'ligação de fora abre noutro separador');
conferir(emLinha('[mau](javascript:void0)') === 'mau' && !emLinha('[mau](javascript:alert(1))').includes('<a'), 'ligação estranha fica só o texto');
conferir(paragrafos('um\n\ndois') === '<p>um</p>\n<p>dois</p>', 'parágrafos');
const marcadoresUsados = JSON.stringify({ inicio, sobre, como }).match(/\{\{\w+\}\}/g) || [];
conferir(marcadoresUsados.every((m) => m.slice(2, -2) in M), 'só marcadores que existem: ' + marcadoresUsados.join(' '));

conferir(JSON.stringify(Object.keys(M)) === JSON.stringify(R.MARCADORES), 'os marcadores são os das regras (MARCADORES)');
conferir(emLinha('{{transportadora}}', { transportadora: 'X', outro: 'Y' }) === 'X' && emLinha('{{outro}}', { outro: 'Y' }) === '{{outro}}', 'só se trocam os marcadores das regras');

// 8b. As regras que o painel também usa: o marcador que não existe, os ficheiros, os portes e o ecrã de cada problema
const comMarcador = R.problemas({ ...conteudo, sobre: { ...sobre, valores: [{ titulo: 'a', texto: 'Pago com {{pagamento}}.' }] } });
const pm = comMarcador.find((p) => p.chave === 'sobre:marcador:valores.0.texto:pagamento');
conferir(pm && pm.classe === 'bloqueia' && pm.ecra === 'Sobre nós' && pm.mensagem.includes('{{pagamento}}'), 'marcador que não existe bloqueia, no ecrã Sobre nós');
conferir(R.marcadoresDesconhecidos('{{pagamentos}} {{x}} {{x}} {{Mensagem}}').join() === 'x,Mensagem', 'marcadores desconhecidos, sem repetidos');
conferir(R.chaveDeAmostra('media/tecidos', 'vichy-rosa.jpg') === 'tecido:vichy-rosa' && R.chaveDeAmostra('media/batismo', 'laco-bege.jpg') === 'laco:bege'
  && R.chaveDeAmostra('media/batismo', 'renda-3.jpg') === 'renda:renda-3' && R.chaveDeAmostra('media/batismo', 'x.png') === null, 'a chave de cada amostra (como o imagens.py)');
const catA = { ...catalogo, ...CAT };
const amostrasA = ['tecido:vichy-rosa', 'tecido:vichy-bege', 'laco:bege', 'renda:renda-1'];
const semAmostra = R.problemas({ ...conteudo, catalogo: catA, ficheiros: { ...ficheiros, amostras: amostrasA.filter((a) => a !== 'tecido:vichy-rosa' && a !== 'laco:bege') } });
conferir(semAmostra.some((p) => p.chave === 'tecido:vichy-rosa:amostra' && p.classe === 'bloqueia' && p.ecra === 'Tecidos e escolhas')
  && semAmostra.some((p) => p.chave === 'laco:bege:amostra'), 'um tecido ou um laço à venda sem amostra bloqueia');
const fora = { ...catA, tecidos: catA.tecidos.map((t) => (t.id === 'vichy-rosa' ? { ...t, disponivel: false } : t)) };
conferir(!R.problemas({ ...conteudo, catalogo: fora, ficheiros: { ...ficheiros, amostras: amostrasA.filter((a) => a !== 'tecido:vichy-rosa') } }).some((p) => p.chave === 'tecido:vichy-rosa:amostra'), 'um tecido que não está à venda não precisa de amostra');
const umaFoto = Object.values(produtos).find((p) => R.noSite(p) && p.fotos?.length)?.fotos[0];
const semFicheiro = R.problemas({ ...conteudo, ficheiros: { ...ficheiros, fotos: ficheiros.fotos.filter((f) => f !== umaFoto) } });
conferir(umaFoto && semFicheiro.some((p) => p.classe === 'neutraliza' && p.mensagem.includes(umaFoto)), 'uma fotografia sem ficheiro esconde a peça');
conferir(R.problemas({ ...conteudo, ficheiros: { ...ficheiros, fotos: [...ficheiros.fotos, 'sem-descricao'] } }).some((p) => p.chave === 'foto:sem-descricao:alt' && p.classe === 'bloqueia'), 'uma fotografia sem descrição bloqueia (como o imagens.py)');
const comLetra = { ...loja, bordado: { letra: 'adelia.woff2', escala: 1.2 } };
const deHojeF = new Set(R.problemas({ ...conteudo, ficheiros }).map((p) => p.chave));
conferir(R.problemas({ ...conteudo, loja: comLetra, ficheiros: { ...ficheiros, letras: ficheiros.letras.filter((l) => l !== 'adelia.woff2') } }).some((p) => p.chave === 'loja:bordado:ficheiro' && p.classe === 'avisa')
  && !R.problemas({ ...conteudo, loja: comLetra, ficheiros: { ...ficheiros, letras: [...ficheiros.letras, 'adelia.woff2'] } }).some((p) => !deHojeF.has(p.chave)), 'a letra que não está carregada só avisa');
const semPortes = { ...loja, entrega: { ...loja.entrega, zonas: loja.entrega.zonas.map((z) => (z.id === 'pt' ? { ...z, portes: null } : z)) } };
conferir(R.problemas({ ...conteudo, loja: semPortes }).some((p) => p.chave === 'loja:entrega:pt' && p.ecra === 'Dados da loja'), 'sem os portes de Portugal bloqueia');
conferir(portesPT(LOJA_2026).normal === '6' && portesPT(LOJA_2026).grande === '8,50', 'os portes nos textos: 6 e 8,50');
conferir(Object.values(R.ECRAS).every(Boolean) && R.ecraDe('produto:x:preco') === 'Peças' && R.ecraDe('nada') === '', 'o ecrã de cada problema');
{
  const prod = R.problemasDeProducao(LOJA_2026).map((p) => p.chave).sort().join();
  const pronta = { ...LOJA_2026, prazo: '3 semanas', entrega: { ...LOJA_2026.entrega, porConfirmar: false }, empresa: { nome: 'A', nif: '1', morada: 'M', email: 'e@x.pt' } };
  conferir(prod === 'loja:entrega:porConfirmar,loja:legal,loja:prazo' && R.problemasDeProducao(pronta).length === 0 && R.problemasDeProducao(LOJA_2026).every((p) => p.classe === 'bloqueia' && p.ecra === 'Dados da loja'),
    'em produção: os dados legais, os portes confirmados e o prazo param a publicação');
}

// 9. Os endereços antigos das propostas (60 em cada) continuam a dar
conferir(PREFIXOS_ANTIGOS.length === 2 && CAMINHOS_ANTIGOS.length === 60 && new Set(CAMINHOS_ANTIGOS).size === 60, '60 endereços antigos, sem repetidos');

// 10. Nada de alegações que se têm de provar, nem de frases proibidas, nos textos: cada uma diz o ecrã do painel onde se
//     corrige e a palavra que sai. Uma peça fora do site não conta.
const PROIBIDAS = [
  [/ecol[óo]gic\p{L}*|sustent[áa]ve\p{L}*|biodegrad\p{L}*|eco-?friendly/iu, 'que é uma alegação que se tem de provar: tira-a do texto.'],
  [/obrigação de pagar/iu, 'que não se pode dizer aqui: tira-o do texto.'],
];
const dosTextos = [];
const procurar = (onde, obj) => { const t = JSON.stringify(obj); for (const [re, porque] of PROIBIDAS) { const m = re.exec(t); if (m) dosTextos.push(`${onde} diz «${m[0]}», ${porque}`); } };
const { categorias = [], ...escolhas } = catalogo;
for (const [chave, obj] of Object.entries({ loja, inicio, sobre, como })) procurar(`${R.ecraDe(chave)}: um texto`, obj);
for (const c of categorias) procurar(`${R.ecraDe('categoria')}: «${c.nome}»`, c);
procurar(`${R.ecraDe('tecido')}: um texto`, escolhas);
for (const p of Object.values(produtos).filter(R.noSite)) procurar(`${R.ecraDe('produto')}: «${p.nome}»`, p);
for (const t of dosTextos) conferir(false, t);
conferir(PROIBIDAS[0][0].test('Algodão ecológico') && PROIBIDAS[0][0].test('sustentável') && !PROIBIDAS[0][0].test('Feito à mão') && PROIBIDAS[1][0].test('com obrigação de pagar'), 'as palavras procuradas');

// 11. A cor do folho (o tapa ovo, o tapa pezinhos, o porta documentos): cada fotografia-base de media/folhos/folhos.json
//     diz a cor que lá está, onde está o branco e de que fotografia é, e tem a máscara do folho. Só mudam com a cor as
//     peças sem «tecido» e com «detalhes» (fotosDoFolho). Uma fotografia que elas troquem no painel deixa de mudar de
//     cor (o imagens.py avisa), mas nada pára.
{
  const F = ler('media/folhos/folhos.json');
  for (const [foto, c] of Object.entries(F)) {
    conferir(typeof c.cor === 'string' && Array.isArray(c.branco) && c.branco.length > 0 && c.branco.every((b) => Array.isArray(b) && b.length === 4 && b.every(Number.isInteger))
      && /^[0-9a-f]{12}$/.test(c.origem || ''), `folho ${foto}: a cor, o branco e a origem`);
    conferir(existsSync(RAIZ + `media/folhos/${foto}.png`), `folho ${foto}: tem a máscara`);
    conferir(!c.alt || c.alt.includes('{cor}'), `folho ${foto}: a descrição diz a {cor}`);
    conferir(!c.foco || /^\d{1,3}% \d{1,3}%$/.test(c.foco), `folho ${foto}: o foco é «x% y%»`);
  }
  const vs = { a: {}, b: {} };
  conferir(fotosDoFolho({ escolhas: ['detalhes', 'linha'], fotos: ['a', 'c', 'b'] }, vs)?.join() === 'a,b', 'cor do folho: só as fotografias com versões');
  conferir(fotosDoFolho({ escolhas: ['tecido', 'detalhes', 'linha'], fotos: ['a'] }, vs) === null, 'com o tecido à escolha, as fotografias não mudam');
  conferir(fotosDoFolho({ escolhas: ['detalhes', 'linha'], fotos: ['c'] }, vs) === null, 'sem versões, nada muda');
}

// 12. Para o Google: o caminho até à página (BreadcrumbList) e a data de cada página no sitemap (src/datas.mjs), a do
//     último commit que mexeu no que a faz. Sem a história inteira, sem datas: mais vale nenhuma do que uma falsa.
{
  const nomes = (pg) => caminhoParaOGoogle(pg)[0]?.itemListElement.map((x) => `${x.position}:${x.name}`).join(' › ') ?? '';
  conferir(caminhoParaOGoogle({ caminho: '/', titulo: "mim'arte" }).length === 0, 'Google: a página inicial não leva o caminho');
  conferir(caminhoParaOGoogle({ caminho: '/termos/', titulo: 'Termos', indexar: false }).length === 0, 'Google: as páginas fora do Google não o levam');
  conferir(nomes({ caminho: '/sobre/', titulo: 'Sobre nós' }) === '1:Início › 2:Sobre nós', 'Google: «Início › <título>» nas outras', nomes({ caminho: '/sobre/', titulo: 'Sobre nós' }));
  const ficha = caminhoParaOGoogle({ caminho: '/loja/mantas/manta/', titulo: 'Manta', migalhas: [['Loja', '/loja/'], ['Mantas', '/loja/mantas/'], ['Manta', '/loja/mantas/manta/']] })[0];
  conferir(ficha?.itemListElement.map((x) => x.name).join(' › ') === 'Início › Loja › Mantas › Manta' && ficha.itemListElement.every((x) => /^https?:\/\/[^/]+\//.test(x.item))
    && ficha.itemListElement.at(-1).item.endsWith('/loja/mantas/manta/'), 'Google: na ficha, o caminho que se vê (com o Início), em endereços completos');

  const C = [
    { data: '2026-12-07T10:00:00+00:00', ficheiros: ['content/produtos/manta.json'] },
    { data: '2026-12-06T09:00:00+00:00', ficheiros: ['media/fotos/manta-1.jpg', 'content/catalogo.json'] },
    { data: '2026-12-05T08:00:00+00:00', ficheiros: ['src/layout.mjs'] },
  ];
  conferir(dataDe(C, ['content/catalogo.json']) === '2026-12-06T09:00:00+00:00', 'sitemap: a data do último commit que mexeu no ficheiro');
  conferir(dataDe(C, ['src/', 'content/produtos/fralda.json']) === '2026-12-05T08:00:00+00:00', 'sitemap: uma pasta («/» no fim) conta o que está dentro');
  conferir(dataDe(C, ['src', 'content/produtos/fralda.json']) === '', 'sitemap: sem a barra, é um ficheiro; nenhum commit mexeu: sem data');
  conferir(dataDe(C, ['content/produtos/', 'media/fotos/manta-1.jpg']) === '2026-12-07T10:00:00+00:00', 'sitemap: ganha a mais recente');
  conferir(dataDe([{ data: '2026-12-07T10:00:00+01:00', ficheiros: ['a'] }, { data: '2026-12-07T09:30:00+00:00', ficheiros: ['a'] }], ['a']) === '2026-12-07T09:30:00+00:00',
    'sitemap: compara as horas com o fuso, seja qual for a ordem dos commits');
  // uma pasta dentro do repositório (e a cópia do ensaio do painel, que não é um repositório): sem datas
  conferir(historia(RAIZ + 'src/').commits === null, 'sitemap: uma pasta que não é a raiz de um repositório não dá datas');
  const h = historia(RAIZ);
  conferir(h.commits === null || (h.commits.length > 0 && h.commits.every((c) => !Number.isNaN(Date.parse(c.data)) && /T\d{2}:\d{2}:\d{2}/.test(c.data))),
    'sitemap: os commits do repositório, cada um com a data e a hora', h.porque);
}

// 13. O chat (a Diana, 9 dez 2026: «queria ter chat no site»): o botão do canto abre o WhatsApp delas, já com o texto da
//     página (na ficha, a peça e o endereço), e o Instagram
{
  const LOJA = { whatsapp: '351912981867', instagram: 'mimarte.geral' };
  conferir(whatsappUrl('351 912 981 867') === 'https://wa.me/351912981867', 'chat: o WhatsApp sem texto');
  conferir(whatsappUrl('351912981867', 'Olá & até já') === 'https://wa.me/351912981867?text=Ol%C3%A1%20%26%20at%C3%A9%20j%C3%A1', 'chat: o texto vai codificado no endereço');
  const inicio = chat({ id: 'inicio' }, LOJA);
  conferir(inicio.includes('href="https://wa.me/351912981867?text=Ol%C3%A1!"') && inicio.includes('href="https://ig.me/m/mimarte.geral"'), 'chat: o WhatsApp (com «Olá!») e o Instagram delas');
  conferir(inicio.includes('<div class="chat" data-chat hidden>') && inicio.includes('aria-expanded="false" aria-controls="chat"') && inicio.includes('id="chat"'),
    'chat: escondido até o JavaScript o ligar; o botão diz o que abre');
  conferir((inicio.match(/target="_blank" rel="noopener noreferrer"/g) || []).length === 2, 'chat: as duas ligações abrem num separador novo');
  const texto = 'Olá! Tenho uma dúvida sobre a peça «Tapa ovo»: https://mimartebaby.pt/loja/passeio/tapa-ovo/';
  const ficha = chat({ id: 'produto', conversa: texto }, LOJA);
  conferir(ficha.includes(`?text=${encodeURIComponent(texto)}"`) && ficha.includes('sobre esta peça'), 'chat: na ficha, o WhatsApp abre já com a peça e o endereço');
  conferir(chat({ id: 'contactos' }, LOJA) === '', 'chat: nos contactos não aparece (a página já é isso)');
  conferir(chat({ id: 'inicio' }, {}) === '', 'chat: sem WhatsApp nem Instagram, não há chat');
  const so = chat({ id: 'inicio' }, { instagram: 'mimarte.geral' });
  conferir(so.includes('ig.me/m/mimarte.geral') && !so.includes('wa.me'), 'chat: sem WhatsApp, fica o Instagram');
}

// 12. O catálogo que o site publica leva o que o Worker das encomendas precisa (docs/ENCOMENDAS.md §1): a versão do
//     contrato e a loja (nome, prazo, meios de pagamento e quem vende, sem a morada). Faz-se um build de ensaio
//     numa pasta fora do git.
{
  const SAIDA_ENSAIO = '.cache/ensaio-catalogo';
  try {
    execFileSync(process.execPath, ['src/build.mjs', `--saida=${SAIDA_ENSAIO}`], { cwd: RAIZ, stdio: 'pipe' });
    const texto = readFileSync(RAIZ + SAIDA_ENSAIO + '/assets/dados/catalogo.json', 'utf8');
    const c = JSON.parse(texto);
    const pag = c.loja?.pagamentos;
    conferir(c.contrato === 1, 'catálogo publicado: contrato 1');
    conferir(Array.isArray(pag) && pag.length > 0 && pag.every((m) => ['mbway', 'multibanco', 'cartao'].includes(m)), 'catálogo publicado: os meios de pagamento são ids conhecidos (mbway, multibanco, cartao)');
    conferir(JSON.stringify(Object.keys(c.loja?.empresa || {})) === JSON.stringify(['nome', 'nif', 'email']), 'catálogo publicado: a empresa leva só nome, NIF e email');
    conferir(c.loja?.nome === loja.nome && c.loja?.prazo === (loja.prazo || null), 'catálogo publicado: a loja leva o nome e o prazo');
    conferir(!/"morada"/.test(texto), 'catálogo publicado: a morada nunca vai');
    conferir(c.produtos && c.tecidos && c.detalhes && c.linhas && c.lacos && c.rendas && c.entrega, 'catálogo publicado: mantém produtos, escolhas e entrega');
    conferir(Object.entries(c.produtos).every(([k, p]) => (p.esgotado === true) === R.esgotado(produtos[k])), 'catálogo publicado: diz as peças em rotura de stock (o carrinho e o Worker recusam-nas)');
    // O separador e o ecrã do iPhone levam só o «m» do logótipo (29 dez 2026, o Renato: o logótipo inteiro não se lê a 16 px), com o
    // resumo do ficheiro na ligação: sem isso, quem já cá esteve fica cerca de uma semana com o antigo.
    const inicioHtml = readFileSync(RAIZ + SAIDA_ENSAIO + '/index.html', 'utf8');
    const versaoDe = (f) => createHash('sha256').update(readFileSync(RAIZ + 'assets/marca/' + f)).digest('hex').slice(0, 10);
    conferir(['favicon.ico', 'favicon-192.png', 'icone-180.png'].every((f) => inicioHtml.includes(`/assets/marca/${f}?v=${versaoDe(f)}"`)), 'ícones: o separador e o iPhone pedem o «m», com o resumo de cada ficheiro');
    conferir((readFileSync(RAIZ + 'assets/marca/icone-180.png')[25] & 4) === 0, 'ícones: o do iPhone não tem transparência (ele pinta-a de preto)');
  } catch (e) {
    conferir(false, `catálogo publicado: o build de ensaio falhou (${String(e.stderr || e.message).trim().split('\n')[0]})`);
  } finally {
    rmSync(RAIZ + SAIDA_ENSAIO, { recursive: true, force: true });
  }
}

// 12b. Uma peça em rotura de stock nas páginas: a etiqueta no cartão e na ficha, sem o formulário; para o Google, sem stock; e não
//      entra no conjunto de batismo. (No catálogo publicado, que o carrinho e o Worker leem: em cima, no 12.)
{
  carregarFotos(fotos);
  const daLoja = Object.values(produtos).filter((p) => R.compravel(p) && p.fotos?.length);
  const d = { loja, catalogo, fotos, inicio, produtos: Object.fromEntries(daLoja.map((p) => [p.slug, p])), lista: daLoja, folhos: {}, letraPropria: true };
  const uma = daLoja.find((p) => p.categoria !== 'batismo');
  const [com, sem] = [{ ...uma, esgotado: false }, { ...uma, esgotado: true }];
  const [fCom, fSem] = [P.produto(d, com), P.produto(d, sem)];
  conferir(/<p class="ficha__stock">Rotura de stock<\/p>/.test(fSem.corpo) && !fSem.corpo.includes('data-configurar') && fSem.corpo.includes('data-preco'), 'rotura de stock: a ficha diz «Rotura de stock» e já não tem o formulário');
  conferir(!fCom.corpo.includes('ficha__stock') && fCom.corpo.includes('data-configurar') && fCom.corpo.includes('data-juntar'), 'com stock: a ficha fica como estava');
  conferir(JSON.stringify(fSem.ld).includes('schema.org/OutOfStock') && JSON.stringify(fCom.ld).includes('schema.org/MadeToOrder'), 'rotura de stock: para o Google, sem stock');
  conferir(P.cartaoProduto(sem).includes('Rotura de stock') && !P.cartaoProduto(com).includes('Rotura de stock'), 'rotura de stock: o cartão diz «Rotura de stock»');
  // «enviamos-lhe» fica inteiro na linha (no telemóvel partia-se no hífen: «enviamos-» e, em baixo, «lhe»)
  conferir(fCom.corpo.includes('enviamos-lhe') && !/(?<!<span class="junto">)enviamos-lhe/.test(fCom.corpo), 'ficha: «enviamos-lhe» não se parte ao meio');
  const conjunto = daLoja.find((p) => P.batismo(d).corpo.includes(`value="${p.slug}"`));
  if (conjunto) conferir(!P.batismo({ ...d, produtos: { ...d.produtos, [conjunto.slug]: { ...conjunto, esgotado: true } } }).corpo.includes(`value="${conjunto.slug}"`), 'rotura de stock: não entra no conjunto de batismo');
}

// 12c. A lista dos tecidos muda (a Diana trocou-a inteira a 29 dez 2026): a página «Os tecidos» só mostra os grupos que têm
//      tecidos, e a descrição para o Google diz esses, em vez de uma lista fixa.
{
  carregarFotos(fotos);
  const gruposTecidos = [['a', 'Musselinas lisas'], ['b', 'Vichy'], ['c', 'Riscas'], ['d', 'Estampados']].map(([id, nome]) => ({ id, nome }));
  const pagina = (letras) => P.tecidos({ loja, catalogo: { ...catalogo, gruposTecidos, tecidos: [...letras].map((g, i) => ({ ...catalogo.tecidos[i], grupo: g })) } });
  const tres = pagina('abd');
  conferir(tres.descricao.startsWith("Os 3 tecidos da mim'arte: musselinas lisas, vichy e estampados,"), 'tecidos: a descrição diz os grupos que têm tecidos', tres.descricao);
  conferir(!tres.corpo.includes('>Riscas <span>') && ['Musselinas lisas', 'Vichy', 'Estampados'].every((n) => tres.corpo.includes(`>${n} <span>1</span>`)), 'tecidos: um grupo sem tecidos não aparece');
  conferir(pagina('aa').descricao.startsWith("Os 2 tecidos da mim'arte: musselinas lisas,"), 'tecidos: com um só grupo, a descrição diz esse');
}

// 13. O build sem `--api` é o de hoje (a janela de pré-visualização em «Finalizar», a «nota-previa» em «obrigado», sem
//     `data-api`); com `--api=` o <html> leva `data-api`, a janela e a nota saem, e a página «obrigado» traz o bloco da
//     encomenda. O botão leva sempre o texto de legal-comum (BOTAO_ENCOMENDA). O `min` das datas do batismo não vem
//     fixo no HTML (envelhecia): o site.js põe-no ao abrir a página, com o dia de hoje em Lisboa.
{
  const API_ENSAIO = 'http://127.0.0.1:8992';
  const construir = (saida, extra = []) => execFileSync(process.execPath, ['src/build.mjs', `--saida=${saida}`, ...extra], { cwd: RAIZ, stdio: 'pipe' });
  const pagina = (saida, caminho) => readFileSync(RAIZ + saida + caminho, 'utf8');
  const SEM = '.cache/ensaio-sem-api', COM = '.cache/ensaio-com-api';
  try {
    construir(SEM);
    construir(COM, [`--api=${API_ENSAIO}`]);
    const [fSem, oSem, fCom, oCom] = [pagina(SEM, '/finalizar/index.html'), pagina(SEM, '/obrigado/index.html'), pagina(COM, '/finalizar/index.html'), pagina(COM, '/obrigado/index.html')];
    const comApi = new RegExp(`<html[^>]* data-api="${API_ENSAIO}"`);
    conferir(!/data-api/.test(fSem + oSem), 'sem --api: nenhuma página leva data-api');
    conferir(fSem.includes('data-janela-previa') && fSem.includes('data-previa-obrigado'), 'sem --api: o «Finalizar» tem a janela de pré-visualização');
    conferir(oSem.includes('nota-previa') && !oSem.includes('data-obrigado'), 'sem --api: o «obrigado» tem a nota de pré-visualização e nada mais');
    conferir(comApi.test(fCom) && comApi.test(oCom), 'com --api: o <html> leva data-api');
    conferir(!fCom.includes('data-janela-previa') && !fCom.includes('Esta é uma pré-visualização'), 'com --api: o «Finalizar» já não tem a janela');
    conferir(!oCom.includes('nota-previa') && oCom.includes('data-obrigado') && oCom.includes('data-obrigado-corpo'), 'com --api: o «obrigado» tem o bloco da encomenda e já não a nota');
    conferir(fCom.includes(`>${BOTAO_ENCOMENDA}<`) && fSem.includes(`>${BOTAO_ENCOMENDA}<`), 'o botão do «Finalizar» diz o texto de legal-comum (BOTAO_ENCOMENDA)');
    const site = readFileSync(RAIZ + 'assets/js/site.js', 'utf8');
    conferir(/Europe\/Lisbon/.test(site) && /\.min\s*=/.test(site), 'site.js: o `min` das datas do batismo põe-se em tempo de execução (Europe/Lisbon)');
    conferir(/type="date"/.test(pagina(COM, '/batismo/index.html')) && !/type="date"[^>]*\smin=/.test(pagina(COM, '/batismo/index.html')), 'o campo da data do batismo existe e o `min` não vem fixo no HTML');
  } catch (e) {
    conferir(false, `--api: o build de ensaio falhou (${String(e.stderr || e.message).trim().split('\n')[0]})`);
  } finally {
    rmSync(RAIZ + SEM, { recursive: true, force: true });
    rmSync(RAIZ + COM, { recursive: true, force: true });
  }
}

// 14. O custo da chamada (DL 59/2021, art. 3.º) junto de CADA número que se vê: o WhatsApp dos Contactos mostra o número
// 23 dez 2026: com o nome, a morada e o email de quem vende, o formulário de livre resolução já vai preenchido (é o que
// a lei pede); se faltar um dos três, fica o modelo em branco, em vez de parar a construção.
{
  const formulario = (empresa) => paginasDeTexto({ ...loja, empresa }).find((p) => p.caminho === '/envios-e-devolucoes/').corpo.match(/<pre>([\s\S]*?)<\/pre>/)?.[1] ?? '';
  const quem = { nome: 'Nome de Ensaio', nif: '500000000', morada: 'Terra de Ensaio', email: 'ensaio@exemplo.pt' };
  conferir(formulario(quem).includes('Para Nome de Ensaio, Terra de Ensaio, ensaio@exemplo.pt:') && !formulario(quem).includes('['), 'devoluções: o formulário vai com o nome, a morada e o email de quem vende');
  conferir(['nome', 'morada', 'email'].every((k) => formulario({ ...quem, [k]: null }).includes('Para [nome, endereço geográfico')), 'devoluções: sem um dos três, fica o modelo em branco');
}

// 28 dez 2026 (pedido da Diana): a morada completa aparece só nos Termos, com a nota de que é um atelier e só recebe com
// marcação; no resto do site fica a terra (o que vem depois do código postal). De uma morada completa sem código postal não se
// tira a terra: vale mais faltar do que mostrar a rua.
{
  const quem = { nome: 'Nome de Ensaio', nif: '500000000', morada: 'Rua de Ensaio, n.º 1, Lugar de Ensaio, 3800-000 Terra de Ensaio', email: 'ensaio@exemplo.pt' };
  const textosCom = (morada) => paginasDeTexto({ ...loja, empresa: { ...quem, morada } });
  const corpo = (paginas, caminho) => paginas.find((p) => p.caminho === caminho).corpo;
  const foraDosTermos = (paginas) => paginas.filter((p) => p.caminho !== '/termos/').map((p) => p.corpo).join('\n');
  const linha = (morada) => `<li><span>Morada</span> ${morada}</li>`;

  const completa = textosCom(quem.morada);
  conferir(corpo(completa, '/termos/').includes(linha('Rua de Ensaio, <span class="junto">n.º 1</span>, Lugar de Ensaio, <span class="junto">3800-000</span> Terra de Ensaio')),
    'termos: a morada completa, com o número da porta e o código postal que não se partem na linha');
  conferir(/atelier[^<]*só recebemos com marcação/i.test(corpo(completa, '/termos/')), 'termos: a nota de que é um atelier e só recebe com marcação');
  conferir(!/Rua de Ensaio|Lugar de Ensaio|3800-000/.test(foraDosTermos(completa)), 'morada: a completa só aparece nos Termos');
  conferir(['/contactos/', '/privacidade/'].every((c) => corpo(completa, c).includes(linha('Terra de Ensaio'))), 'contactos e privacidade: fica a terra');
  conferir(corpo(completa, '/envios-e-devolucoes/').includes('Para Nome de Ensaio, Terra de Ensaio, ensaio@exemplo.pt:'), 'devoluções: o formulário leva a terra, e não a rua');
  conferir(feitoPor({ nome: 'Loja', empresa: quem }, { slug: 'uma-peca' }) === 'Feito por: Loja · Terra de Ensaio · ensaio@exemplo.pt', 'ficha: fica a terra');

  const semCodigo = 'Rua de Ensaio, 1, Terra de Ensaio';
  conferir(corpo(textosCom(semCodigo), '/termos/').includes(linha(semCodigo)) && !/Rua de Ensaio/.test(foraDosTermos(textosCom(semCodigo)))
    && !/Rua de Ensaio/.test(feitoPor({ nome: 'Loja', empresa: { ...quem, morada: semCodigo } }, { slug: 'uma-peca' })), 'morada: sem código postal, a rua também só aparece nos Termos');
  conferir(['/contactos/', '/privacidade/', '/termos/'].every((c) => corpo(textosCom('Terra de Ensaio'), c).includes(linha('Terra de Ensaio'))), 'morada: a que é só a terra aparece em todas');
  conferir(['/contactos/', '/privacidade/', '/termos/'].every((c) => corpo(textosCom(null), c).includes('[por confirmar: morada]')), 'morada: sem ela, o «por confirmar» em todas');
}

// 27 dez 2026: a ficha diz quem faz a peça e o aviso que ela pede (Reg. (UE) 2023/988, art. 19.º); os prazos têm um máximo; e a
// privacidade nomeia quem leva as encomendas, quem recebe as faturas e quem mantém o site.
{
  const de = (slug, nome) => aviso({ slug, nome });
  conferir(/deitá-la fora ao primeiro sinal de dano/.test(de('prende-chupeta', 'Prende chupeta')) && /deitá-la fora/.test(de('prende-chupeta-de-linho', 'Prende chupeta de linho')), 'avisos: os dois prende chupeta');
  conferir(/por fora das grades/.test(de('protetor-de-grades', 'Protetor de grades')) && /menos de 12 meses/.test(de('colcha-dupla-face', 'Colcha dupla face')) && /adulto a ver/.test(de('ninho-almofadado', 'Ninho almofadado')), 'avisos: o protetor de grades, a colcha e o ninho');
  const DA_COLCHA = 'Em bebés com menos de 12 meses, prender bem a colcha debaixo do colchão, sem ultrapassar a altura das axilas.';
  conferir(de('colcha-dupla-face', 'Colcha dupla face') === DA_COLCHA && de('peca-nova', 'Colcha de verão') === DA_COLCHA, 'avisos: as colchas com as palavras da Diana (28 dez 2026)');
  const DO_PROTETOR = 'Prender todos os laços por fora das grades, justos e com as pontas fora do alcance do bebé.';
  conferir(de('protetor-de-grades', 'Protetor de grades') === DO_PROTETOR, 'avisos: o protetor de grades só com a frase que a Diana deixou (28 dez 2026)');
  conferir(/Não usar com bebés/.test(de('peca-nova', 'Edredão de berço')) && de('peca-nova', 'Colcha com protetor de berço') === `${DA_COLCHA} ${DO_PROTETOR}`, 'avisos: um edredão fica com o de sempre, e uma peça com os dois leva os dois');
  conferir(de('peca-nova', 'Ninho com colcha').startsWith('Usar só com um adulto a ver.') && de('peca-nova', 'Ninho com colcha').endsWith(DA_COLCHA), 'avisos: o da Diana junta-se ao que o resto do nome pede');
  conferir(de('tapa-pezinhos', 'Tapa pezinhos') === 'Tirar dentro do carro e em sítios quentes.' && de('tapa-ovo', 'Tapa ovo') === 'Tirar dentro do carro e em sítios quentes.' && /Afastar da chama/.test(de('vela-de-batismo', 'Vela de batismo')) && /Não o deixar a dormir/.test(de('almofada-de-amamentacao', 'Almofada de amamentação')), 'avisos: o tapa ovo, o tapa pezinhos, a vela e a almofada de amamentação');
  conferir(/deitá-la fora/.test(de('peca-nova', 'Porta-chupetas em crochet')) && de('babete', 'Babete') === '' && de('necessaire', 'Necessaire') === '', 'avisos: uma peça nova traz o do nome dela, e um babete não leva nenhum');
  conferir(quemFaz({ slug: 'babete' }) === 'Feito por' && quemFaz({ slug: 'roca' }) === 'Personalizado por' && quemFaz({ slug: 'essencia' }) === 'Vendido por' && quemFaz({ slug: 'peca-nova' }) === 'Feito por', 'quem faz: feito, personalizado ou vendido');
  const corpo = (c) => paginasDeTexto(loja).find((p) => p.caminho === c).corpo;
  conferir(corpo('/termos/').includes(PRAZO_MAXIMO) && corpo('/envios-e-devolucoes/').includes(PRAZO_MAXIMO), 'prazos: os Termos e os Envios dizem até quando chega');
  conferir(['CTT – Correios de Portugal, S.A.', 'Autoridade Tributária e Aduaneira', 'R-Digital'].every((n) => corpo('/privacidade/').includes(`<strong>${n}</strong>`)) && corpo('/privacidade/').includes('guardar as encomendas feitas no site'), 'privacidade: quem recebe os dados, por inteiro');
  conferir(!/(durante|encomendas) 10 anos/.test(corpo('/termos/') + corpo('/privacidade/')) && corpo('/privacidade/').includes('as faturas, 10 anos'), 'prazos: só as faturas ficam 10 anos (o servidor apaga as encomendas aos 400 dias)');
}

//     (o botão do menu e o chat não, e esses não precisam), e por isso leva a nota dele logo a seguir.
if (loja.whatsapp) {
  const contactos = paginasDeTexto(loja).find((p) => p.caminho === '/contactos/');
  const nota = new RegExp(`${telefoneBonito(loja.whatsapp)}<small class="nota-chamada">([^<]+)</small>`).exec(contactos?.corpo ?? '');
  conferir(Boolean(nota) && nota[1] === notaChamada(loja.whatsapp, { frase: 'com-a' }), 'Contactos: o número do WhatsApp à vista leva a nota do custo da chamada logo a seguir');
}

console.log(`${ok} testes certos${falhas.length ? `, ${falhas.length} falhas:\n - ` + falhas.join('\n - ') : ''}`);
// As anotações (no GitHub Actions): os problemas do conteúdo com a frase das regras (o ecrã antes de «: »), como as do
// gerador; o resto, com «(Só o Renato pode corrigir.)».
if (falhas.length && process.env.GITHUB_ACTIONS === 'true') {
  const dados = (t) => String(t).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  const propriedade = (t) => dados(t).replace(/:/g, '%3A').replace(/,/g, '%2C');
  const anotar = (t) => { const m = /^([^:]{3,80}?): (.+)$/s.exec(String(t)); console.log(m ? `::error title=${propriedade(m[1])}::${dados(m[2])}` : `::error::${dados(t)}`); };
  const doConteudoSo = [...new Map(doConteudo.map((p) => [p.chave, p])).values()];
  for (const p of doConteudoSo.slice(0, 10)) anotar(p.mensagem);
  for (const t of dosTextos.slice(0, Math.max(0, 10 - doConteudoSo.length))) anotar(t);
  const outras = falhas.filter((f) => !/^problemas (no conteúdo|com os ficheiros): /.test(f) && !dosTextos.includes(f));
  for (const f of outras.slice(0, Math.max(0, 10 - doConteudoSo.length - dosTextos.length))) anotar(`${f} (Só o Renato pode corrigir.)`);
}
process.exit(falhas.length ? 1 : 0);
