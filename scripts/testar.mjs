// Testes rápidos do conteúdo e das regras (correm antes de cada publicação):  node scripts/testar.mjs
// O caminho da compra no browser prova-se à parte (Playwright, no Chromium e no WebKit).
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as R from '../src/lib/regras.mjs';
import { emLinha, paragrafos, marcadoresDe } from '../src/escrita.mjs';
import { PREFIXOS_ANTIGOS, CAMINHOS_ANTIGOS } from '../src/reencaminhar.mjs';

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

// 1. Nenhum problema que bloqueie ou esconda produtos
const conteudo = { loja, catalogo, produtos, fotos, inicio, sobre, como };
const probs = R.problemas(conteudo);
conferir(!probs.length, 'problemas no conteúdo: ' + probs.map((p) => p.mensagem).join(' | '));

// 2. Os preços do «preçário 2026» e do «preçário batismo» (destaques do Instagram)
const T = 'vichy-rosa';
const preco = (slug, escolha = {}) => R.conferirEscolha(produtos[slug], { tecido: T, ...escolha }, catalogo);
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
conferir(R.precoBase(produtos['colcha-dupla-face']).base === 4000 && R.precoBase(produtos['colcha-dupla-face']).desde, 'colcha «desde 40 €»');
const B = { laco: 'bege', renda: 'renda-1', texto: 'Maria', data: '2026-05-23' };
conferir(euros('vela-de-batismo', B) === 2700 && euros('toalha-de-batismo', B) === 2800 && euros('concha-de-batismo', B) === 1600, 'vela 27 €, toalha 28 €, concha 16 €');
conferir(euros('caixa-de-batismo', B) === 4500 && euros('caixa-de-batismo', { ...B, opcoes: { tamanho: 1 } }) === 6500, 'caixa 45 € / 65 €');

// 3. As regras recusam o que a página não deixa fazer
conferir(!R.conferirEscolha(produtos['tapa-ovo'], {}, catalogo).ok, 'sem tecido é recusado');
conferir(!preco('tapa-ovo', { tecido: 'nao-existe' }).ok, 'tecido que não existe é recusado');
conferir(!preco('vela-de-batismo', { ...B, laco: '' }).ok, 'vela sem a cor do laço é recusada');
conferir(!preco('vela-de-batismo', { ...B, texto: '' }).ok, 'vela sem o nome é recusada');
conferir(!preco('vela-de-batismo', { ...B, data: '' }).ok, 'vela sem a data é recusada');
conferir(!preco('toalha-de-batismo', { ...B, renda: 'renda-99' }).ok, 'renda que não existe é recusada');
conferir(!preco('fralda-dupla', { texto: 'x'.repeat(40) }).ok, 'nome comprido demais é recusado');
conferir(!preco('colcha-dupla-face', { opcoes: { tamanho: 7 } }).ok, 'opção que não existe é recusada');
conferir(R.linhaDoCarrinho(produtos['babete'], { tecido: T, qtd: 0 }, catalogo).ok === false, 'quantidade 0 recusada');
conferir(R.linhaDoCarrinho(produtos['babete'], { tecido: T, qtd: 21 }, catalogo).ok === false, 'quantidade 21 recusada');

// 4. Os portes: 6 € em Portugal, 8,50 € com peças grandes, a combinar para a Europa
conferir(R.portesDe(loja, 'pt', [{ slug: 'fralda-dupla' }], produtos) === 600, 'portes 6 €');
conferir(R.portesDe(loja, 'pt', [{ slug: 'fralda-dupla' }, { slug: 'colcha-dupla-face' }], produtos) === 850, 'portes 8,50 € com a colcha');
conferir(R.portesDe(loja, 'europa', [{ slug: 'fralda-dupla' }], produtos) === null, 'Europa: a combinar');

// 5. Cada fotografia tem descrição; cada tecido tem amostra e cor
for (const [slug, p] of Object.entries(produtos)) for (const f of p.fotos) conferir(Boolean(fotos[f]?.alt), `${slug}: a fotografia ${f} tem descrição`);
for (const t of catalogo.tecidos) conferir(/^#[0-9A-F]{6}$/i.test(t.cor), `tecido ${t.id} com cor`);

// 6. O que o painel pode estragar: o gerador pára (bloqueia) ou só avisa
const com = (mudar) => { const c = structuredClone(conteudo); mudar(c); return R.problemas(c); };
const tem = (lista, classe, chave) => lista.some((p) => p.classe === classe && p.chave === chave);
conferir(tem(com((c) => { c.loja.bordado = { letra: 'adelia.exe', escala: 1 }; }), 'bloqueia', 'loja:bordado:letra'), 'letra do bordado que não é letra: bloqueia');
conferir(!com((c) => { c.loja.bordado = { letra: 'adelia.woff2', escala: 1.2 }; }).length, 'letra adelia.woff2 com escala 1,2: aceite');
conferir(tem(com((c) => { c.loja.bordado.escala = 2; }), 'bloqueia', 'loja:bordado:escala'), 'escala 2: bloqueia');
conferir(tem(com((c) => { c.inicio.capa.titulo = ' '; }), 'bloqueia', 'inicio:capa:titulo'), 'capa sem título: bloqueia');
conferir(tem(com((c) => { c.inicio.capa.foto = 'nao-existe'; }), 'bloqueia', 'inicio:capa:foto'), 'capa sem fotografia: bloqueia');
conferir(tem(com((c) => { c.inicio.pedidos.push('nao-existe'); }), 'avisa', 'inicio:pedidos:nao-existe'), 'mais pedidos com uma peça que não existe: avisa');
conferir(tem(com((c) => { c.catalogo.tecidos.find((t) => t.id === inicio.tecidos[0]).disponivel = false; }), 'avisa', `inicio:tecidos:${inicio.tecidos[0]}`), 'tecido esgotado na página inicial: avisa');
conferir(tem(com((c) => { c.sobre.titulo = ''; }), 'bloqueia', 'sobre:titulo'), 'Sobre nós sem título: bloqueia');
conferir(tem(com((c) => { c.como.passos = []; }), 'avisa', 'como:passos'), 'Como encomendar sem passos: avisa');
conferir(tem(com((c) => { c.catalogo.tecidos.push({ ...c.catalogo.tecidos[0] }); }), 'bloqueia', `tecido:${catalogo.tecidos[0].id}:repetido`), 'tecido repetido: bloqueia');
conferir(tem(com((c) => { c.catalogo.categorias[0].foto = ''; }), 'bloqueia', `categoria:${catalogo.categorias[0].id}:foto`), 'categoria sem fotografia: bloqueia');

// 7. Um tecido esgotado («disponivel: false») sai das escolhas sem se apagar
const esgotado = structuredClone(catalogo);
esgotado.tecidos.find((t) => t.id === T).disponivel = false;
conferir(!R.conferirEscolha(produtos['tapa-ovo'], { tecido: T }, esgotado).ok, 'tecido esgotado é recusado');
conferir(R.conferirEscolha(produtos['tapa-ovo'], { tecido: 'vichy-bege' }, esgotado).ok, 'os outros tecidos continuam');
const semLaco = structuredClone(catalogo);
semLaco.lacos.find((l) => l.id === B.laco).disponivel = false;
conferir(!R.conferirEscolha(produtos['vela-de-batismo'], B, semLaco).ok, 'laço esgotado é recusado');

// 8. O texto que elas escrevem: marcadores, negrito, ligações e nada de HTML
const M = marcadoresDe(loja);
conferir(M.pagamentos && M.transportadora && M.antecedencia && M.mensagem.startsWith('https://'), 'os marcadores têm valor');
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

// 9. Os endereços antigos das propostas (60 em cada) continuam a dar
conferir(PREFIXOS_ANTIGOS.length === 2 && CAMINHOS_ANTIGOS.length === 60 && new Set(CAMINHOS_ANTIGOS).size === 60, '60 endereços antigos, sem repetidos');

// 10. Nada de frases proibidas pelo Renato
const tudo = JSON.stringify({ loja, catalogo, produtos, inicio, sobre, como });
conferir(!/obrigação de pagar/i.test(tudo), 'sem «obrigação de pagar»');
conferir(!/ecol[óo]gic|sustent[áa]ve|eco-?friendly|biodegrad/i.test(tudo), 'sem alegações ecológicas');

console.log(`${ok} testes certos${falhas.length ? `, ${falhas.length} falhas:\n - ` + falhas.join('\n - ') : ''}`);
process.exit(falhas.length ? 1 : 0);
