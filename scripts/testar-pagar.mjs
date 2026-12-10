// O caminho do pagamento no browser, contra um Worker falso (docs/ENCOMENDAS.md): «Finalizar» manda o pedido e segue para o
// pagamento, mostra as recusas sem perder o carrinho, volta da Stripe sem pagar; «obrigado» mostra a encomenda e a
// referência Multibanco. As datas do batismo têm `min` = hoje em Lisboa.
//   node scripts/testar-pagar.mjs [--capturas=<pasta>]      (as capturas de ecrã só se pedidas)
// Faz um build de ensaio com `--api=` numa pasta fora do git, serve-o numa porta local e fecha tudo no fim.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync, rmSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, extname, normalize } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as R from '../src/lib/regras.mjs';
import { BOTAO_ENCOMENDA } from '../legal-comum/index.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const PORTA_API = 8992, PORTA_SITE = 8993;
const API = `http://127.0.0.1:${PORTA_API}`, SITE = `http://127.0.0.1:${PORTA_SITE}`;
const SAIDA = '.cache/ensaio-pagar';
const capturas = process.argv.find((a) => a.startsWith('--capturas='))?.slice(11);
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT ?? join(process.env.WEBSITES_DIR ?? join(homedir(), 'Websites'), 'carimbo', 'node_modules', 'playwright', 'index.mjs')).href);

let ok = 0;
const falhas = [];
const conferir = (cond, msg) => (cond ? ok++ : falhas.push(msg));
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function ate(fn, msg, ms = 6000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) { try { if (await fn()) return true; } catch {} await espera(50); }
  falhas.push(`tempo esgotado: ${msg}`);
  return false;
}

// ── o Worker falso: responde como o verdadeiro (worker/encomendas/index.js) ──
const worker = { checkout: null, encomenda: null, desistir: null, pedidos: [] };
const servidorApi = createServer(async (req, res) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
  const url = new URL(req.url, API);
  const caminho = url.pathname.replace(/\/+$/, '');
  let corpo = '';
  for await (const parte of req) corpo += parte;
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); res.end(); return; }
  const registo = { metodo: req.method, caminho, query: Object.fromEntries(url.searchParams), corpo: corpo ? JSON.parse(corpo) : null };
  worker.pedidos.push(registo);
  const dar = ([estado, json]) => { res.writeHead(estado, { ...cors, 'Content-Type': 'application/json' }); res.end(JSON.stringify(json)); };
  if (caminho === '/checkout' && worker.checkout) return dar(worker.checkout(registo.corpo));
  if (caminho === '/encomenda' && worker.encomenda) return dar(worker.encomenda(registo.query));
  if (caminho === '/encomenda/desistir' && worker.desistir) return dar(worker.desistir(registo.corpo));
  dar([404, { erro: 'Rota desconhecida.' }]);
});
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const servidorSite = createServer(async (req, res) => {
  try {
    const caminho = normalize(decodeURIComponent(new URL(req.url, SITE).pathname)).replace(/^(\.\.[/\\])+/, '');
    let f = join(RAIZ, SAIDA, caminho);
    let s = await stat(f).catch(() => null);
    if (s?.isDirectory()) { f = join(f, 'index.html'); s = await stat(f).catch(() => null); }
    if (!s) { res.writeHead(404, { 'Content-Type': TIPOS['.html'] }); res.end('não existe'); return; }
    res.writeHead(200, { 'Content-Type': TIPOS[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(f));
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
const ouvir = (srv, porta) => new Promise((ok_, mal) => { srv.once('error', mal); srv.listen(porta, '127.0.0.1', ok_); });

let browser;
try {
  execFileSync(process.execPath, ['src/build.mjs', `--saida=${SAIDA}`, `--api=${API}`, `--site=${SITE}`], { cwd: RAIZ, stdio: 'pipe' });
  await ouvir(servidorApi, PORTA_API);
  await ouvir(servidorSite, PORTA_SITE);
  browser = await chromium.launch();

  // ── uma peça que se compra: a primeira com a escolha mais simples, conferida com as regras ──
  const cat = JSON.parse(readFileSync(RAIZ + SAIDA + '/assets/dados/catalogo.json', 'utf8'));
  const escolhaDe = (p) => {
    const e = { opcoes: Object.fromEntries((p.opcoes || []).map((o) => [o.id, 0])), qtd: 2 };
    for (const [chave, lista] of [['tecido', cat.tecidos], ['detalhes', cat.detalhes], ['linha', cat.linhas], ['laco', cat.lacos], ['renda', cat.rendas]]) if ((p.escolhas || []).includes(chave)) e[chave] = lista[0]?.id;
    return e;
  };
  const slug = Object.keys(cat.produtos).find((s) => { const p = cat.produtos[s]; return !p.volumoso && !p.personalizacao?.obrigatoria && R.linhaDoCarrinho(p, escolhaDe(p), cat).ok; });
  const produto = cat.produtos[slug];
  const linha = { id: 'abc123', slug, ...escolhaDe(produto) };
  const conta = R.linhaDoCarrinho(produto, linha, cat);
  const portes = R.portesDe({ entrega: cat.entrega }, 'pt', [linha], cat.produtos);
  const TOTAL = conta.total + portes;
  const euro = (c) => { const v = c / 100; return (Number.isInteger(v) ? v.toLocaleString('pt-PT') : v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + ' €'; };
  conferir(Boolean(slug) && conta.ok, 'o ensaio encontra uma peça que se compra');

  const novaPagina = async ({ carrinho = [linha], viewport = { width: 1280, height: 900 } } = {}) => {
    const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', locale: 'pt-PT', timezoneId: 'Europe/Lisbon' });
    const page = await ctx.newPage();
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await page.goto(SITE + '/loja/');
    await page.evaluate(([c]) => { localStorage.setItem('mimarte-carrinho-v2', JSON.stringify({ linhas: c })); }, [carrinho]);
    return { ctx, page, erros };
  };
  const carrinhoGuardado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('mimarte-carrinho-v2') || '{"linhas":[]}').linhas);
  const preencher = async (page) => {
    await page.fill('#f-nome', 'Ana Teste');
    await page.fill('#f-email', 'ana@example.com');
    await page.fill('#f-tel', '912345678');
    await page.fill('#f-morada', 'Rua do Ensaio 1');
    await page.fill('#f-cp', '2735000');
    await page.fill('#f-local', 'Cacém');
  };
  const abrirFinalizar = async (page, query = '') => {
    await page.goto(`${SITE}/finalizar/${query}`);
    await page.waitForSelector('[data-resumo-finalizar] li');
  };
  const IDS = { id: 'MA-20261210-7K2Q9M', chave: 'ABCDEFGHJKLMNPQRSTUV' };
  const vista = (extra = {}) => ({
    encomenda: IDS.id, estado: 'paga', zona: 'pt', pagamento: 'mbway',
    linhas: [{ slug, nome: produto.nome, qtd: linha.qtd, total_cents: conta.total, resumo: conta.resumo }],
    subtotal_cents: conta.total, portes_cents: portes, total_cents: TOTAL, cliente: { nome: 'Ana' }, ...extra,
  });

  // ── 1. «Encomendar e pagar»: o corpo do contrato, o total da página, e segue para o url ──
  {
    const { ctx, page, erros } = await novaPagina();
    worker.pedidos = [];
    worker.checkout = () => [200, { encomenda: IDS.id, chave: IDS.chave, url: `${SITE}/stripe-falsa/`, total_cents: TOTAL }];
    await abrirFinalizar(page);
    conferir((await page.textContent('[data-pagar]')).startsWith(BOTAO_ENCOMENDA), 'o botão diz «Encomendar e pagar» (BOTAO_ENCOMENDA)');
    conferir(await page.locator('[data-janela-previa]').count() === 0, 'com --api não há janela de pré-visualização');
    await preencher(page);
    await page.fill('#f-nif', '123456789');
    await page.click('input[name="pagamento"][value="multibanco"]');
    const totalMostrado = (await page.textContent('[data-f-total]')).replace(/\s/g, ' ');
    await page.click('[data-pagar]');
    await ate(() => worker.pedidos.some((p) => p.caminho === '/checkout'), '«Encomendar» chama /checkout');
    const pedido = worker.pedidos.find((p) => p.caminho === '/checkout')?.corpo;
    const { id, ...semId } = linha;
    conferir(JSON.stringify(pedido?.linhas) === JSON.stringify([semId]), `o pedido leva as linhas do carrinho sem o id (${JSON.stringify(pedido?.linhas)})`);
    conferir(pedido?.zona === 'pt' && pedido?.pagamento === 'multibanco', 'o pedido leva a zona e o meio de pagamento');
    conferir(JSON.stringify(pedido?.cliente) === JSON.stringify({ nome: 'Ana Teste', email: 'ana@example.com', telefone: '912345678', nif: '123456789', morada: 'Rua do Ensaio 1', codigoPostal: '2735-000', localidade: 'Cacém' }), `o pedido leva o cliente (${JSON.stringify(pedido?.cliente)})`);
    conferir(pedido?.total_cents === TOTAL && totalMostrado === euro(TOTAL).replace(/\s/g, ' '), 'o total do pedido é o que a página mostrou');
    await ate(() => page.url().startsWith(`${SITE}/stripe-falsa/`), 'segue para o url do pagamento');
    conferir(JSON.stringify((await carrinhoGuardado(page)).map((l) => l.slug)) === JSON.stringify([slug]), 'antes de pagar, o carrinho fica (só se esvazia no «obrigado»)');
    conferir(!erros.length, `sem erros no «Finalizar»: ${erros.join(' | ')}`);
    await ctx.close();
  }

  // ── 2. Uma peça recusada (400, com `linha` e `campo`): a frase aparece, o carrinho fica (Review Focus 1) ──
  for (const [frase, campo] of [['Escolha o tecido.', 'tecido'], ['Esta peça já não está no site.', null], ['A data do batismo já passou.', 'data']]) {
    const { ctx, page } = await novaPagina();
    worker.checkout = () => [400, { erro: frase, ...(campo ? { campo } : {}), linha: 0 }];
    await abrirFinalizar(page);
    await preencher(page);
    const antes = JSON.stringify(await carrinhoGuardado(page));
    await page.click('[data-pagar]');
    await ate(async () => (await page.textContent('[data-erro-geral]')).includes(frase) && !(await page.locator('[data-erro-geral]').isHidden()), `a frase «${frase}» aparece`);
    conferir(JSON.stringify(await carrinhoGuardado(page)) === antes, `«${frase}»: o carrinho fica como estava`);
    conferir(await page.locator('[data-resumo-finalizar] li').first().getAttribute('aria-invalid') === 'true', `«${frase}»: a peça fica assinalada no resumo`);
    conferir(await page.locator('[data-erro-geral] a[href$="/carrinho/"]').count() === 1, `«${frase}»: há a ligação «Ver o carrinho»`);
    conferir(await page.locator('[data-pagar]').isEnabled() && (await page.textContent('[data-pagar]')).startsWith(BOTAO_ENCOMENDA), `«${frase}»: o botão volta a poder carregar-se`);
    conferir(page.url().startsWith(`${SITE}/finalizar/`), `«${frase}»: a pessoa fica no «Finalizar»`);
    if (capturas && frase === 'Escolha o tecido.') {
      mkdirSync(capturas, { recursive: true });
      await page.screenshot({ path: join(capturas, 'finalizar-erro-computador.png'), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('[data-erro-geral]').scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(capturas, 'finalizar-erro-telemovel.png'), fullPage: true });
    }
    await ctx.close();
  }

  // ── 3. Um campo do formulário recusado (400 só com `campo`): marca o campo ──
  {
    const { ctx, page } = await novaPagina();
    worker.checkout = () => [400, { erro: 'Escreva um email como nome@exemplo.pt.', campo: 'email' }];
    await abrirFinalizar(page);
    await preencher(page);
    await page.click('[data-pagar]');
    await ate(async () => (await page.textContent('[data-erro-geral]')).includes('nome@exemplo.pt'), 'a frase do email aparece');
    conferir(await page.locator('#f-email').getAttribute('aria-invalid') === 'true', 'o campo do email fica assinalado');
    await ctx.close();
  }

  // ── 4. 409 (os preços mudaram): a frase do total, o catálogo volta a ler-se, o resumo redesenha-se e o carrinho fica ──
  {
    const { ctx, page } = await novaPagina();
    let pedidosCatalogo = 0, subiu = false;
    await page.route('**/assets/dados/catalogo.json*', async (rota) => {
      pedidosCatalogo += 1;
      const r = await rota.fetch();
      const c = await r.json();
      if (subiu) c.produtos[slug].preco += 1;
      await rota.fulfill({ response: r, json: c });
    });
    const FRASE = 'Os preços mudaram entretanto. Confirme o total e carregue outra vez em «Encomendar e pagar».';
    worker.checkout = (corpo) => { if (corpo.total_cents === TOTAL) { subiu = true; return [409, { erro: FRASE }]; } return [200, { encomenda: IDS.id, chave: IDS.chave, url: `${SITE}/stripe-falsa/`, total_cents: corpo.total_cents }]; };
    await abrirFinalizar(page);
    await preencher(page);
    const antes = JSON.stringify(await carrinhoGuardado(page));
    const lidos = pedidosCatalogo;
    await page.click('[data-pagar]');
    await ate(async () => (await page.textContent('[data-erro-geral]')).includes('Os preços mudaram'), 'a frase do 409 aparece');
    await ate(async () => (await page.textContent('[data-f-total]')).replace(/\s/g, ' ') === euro(TOTAL + 200).replace(/\s/g, ' '), 'o resumo redesenha-se com o preço novo (peça × 2)');
    conferir(pedidosCatalogo > lidos, 'o catálogo volta a ler-se');
    conferir(JSON.stringify(await carrinhoGuardado(page)) === antes, '409: o carrinho fica como estava');
    conferir(await page.locator('[data-pagar]').isEnabled(), '409: o botão volta a poder carregar-se');
    worker.pedidos = [];
    await page.click('[data-pagar]');
    await ate(() => worker.pedidos.some((p) => p.caminho === '/checkout'), 'o segundo pedido chega ao Worker');
    conferir(worker.pedidos.find((p) => p.caminho === '/checkout')?.corpo.total_cents === TOTAL + 200, 'o segundo pedido leva o total novo');
    await ctx.close();
  }

  // ── 5. «obrigado» de uma encomenda paga: as peças e o total, e o carrinho esvazia-se ──
  {
    const { ctx, page, erros } = await novaPagina();
    worker.pedidos = [];
    worker.encomenda = () => [200, vista()];
    await page.goto(`${SITE}/obrigado/?e=${IDS.id}&c=${IDS.chave}&s=cs_test_1234567890`);
    await ate(async () => (await page.textContent('[data-obrigado-corpo]')).includes(produto.nome), 'o «obrigado» mostra a peça');
    const texto = (await page.textContent('[data-obrigado]')).replace(/\s+/g, ' ');
    conferir(texto.includes(IDS.id) && texto.includes('Ana') && texto.includes(euro(TOTAL).replace(/\s/g, ' ')), 'o «obrigado» mostra o número, o nome e o total');
    conferir(await page.locator('[data-obrigado-passos]').isVisible(), 'paga: os passos aparecem');
    conferir(!texto.includes('Pré-visualização'), 'sem a nota de pré-visualização');
    conferir((await carrinhoGuardado(page)).length === 0, 'o carrinho esvazia-se depois da encomenda feita');
    const pedido = worker.pedidos.find((p) => p.caminho === '/encomenda');
    conferir(pedido?.query.e === IDS.id && pedido?.query.c === IDS.chave && pedido?.query.s === 'cs_test_1234567890', 'o «obrigado» pergunta com o número, a chave e a sessão');
    conferir(!erros.length, `sem erros no «obrigado»: ${erros.join(' | ')}`);
    await ctx.close();
  }

  // ── 5b. «obrigado» aberto de um email («Ver a encomenda», sem «s»): mostra a encomenda e NÃO esvazia o carrinho novo ──
  {
    const { ctx, page } = await novaPagina();
    worker.encomenda = () => [200, vista()];
    await page.goto(`${SITE}/obrigado/?e=${IDS.id}&c=${IDS.chave}`);
    await ate(async () => (await page.textContent('[data-obrigado-corpo]')).includes(produto.nome), 'o «obrigado» vindo do email mostra a peça');
    conferir((await carrinhoGuardado(page)).length === 1, 'o link do email não esvazia o carrinho');
    await ctx.close();
  }

  // ── 6. «obrigado» com Multibanco por pagar: a entidade, a referência e o valor (Review Focus 2) ──
  {
    const { ctx, page } = await novaPagina();
    worker.encomenda = () => [200, vista({ estado: 'pendente', pagamento: 'multibanco', multibanco: { entidade: '12345', referencia: '123 456 789', validade: 1800600000 } })];
    await page.goto(`${SITE}/obrigado/?e=${IDS.id}&c=${IDS.chave}&s=cs_test_1234567890`);
    await ate(async () => (await page.locator('.obrigado__multibanco').count()) === 1, 'o «obrigado» mostra o Multibanco');
    const mb = (await page.textContent('.obrigado__multibanco')).replace(/\s+/g, ' ');
    conferir(mb.includes('12345') && mb.includes('123 456 789') && mb.includes(euro(TOTAL).replace(/\s/g, ' ')), `Multibanco: entidade, referência e valor (${mb})`);
    conferir((await page.textContent('[data-obrigado-titulo]')) === 'Falta pagar', 'Multibanco: o título diz «Falta pagar»');
    conferir(!(await page.locator('[data-obrigado-passos]').isVisible()), 'Multibanco por pagar: os passos ainda não aparecem');
    conferir((await carrinhoGuardado(page)).length === 0, 'Multibanco: o carrinho esvazia-se (a encomenda ficou registada)');
    if (capturas) {
      await page.screenshot({ path: join(capturas, 'obrigado-multibanco-computador.png'), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.screenshot({ path: join(capturas, 'obrigado-multibanco-telemovel.png'), fullPage: true });
    }
    await ctx.close();
  }

  // ── 7. «obrigado» de uma encomenda que não existe, ou sem endereço: não diz que recebeu nada e o carrinho fica ──
  {
    const { ctx, page } = await novaPagina();
    worker.encomenda = () => [404, { erro: 'Encomenda não encontrada.' }];
    await page.goto(`${SITE}/obrigado/?e=${IDS.id}&c=${IDS.chave}`);
    await ate(async () => (await page.textContent('[data-obrigado-corpo]')).includes('Não encontrámos'), 'encomenda desconhecida: avisa');
    conferir((await carrinhoGuardado(page)).length === 1, 'encomenda desconhecida: o carrinho fica');
    await page.goto(`${SITE}/obrigado/`);
    await ate(async () => (await page.textContent('[data-obrigado-corpo]')).includes('logo depois de a fazer'), 'sem endereço: não diz que recebeu');
    conferir((await carrinhoGuardado(page)).length === 1, 'sem endereço: o carrinho fica');
    await ctx.close();
  }

  // ── 8. De volta da Stripe sem pagar: desistir e «O pagamento não se concluiu. O seu carrinho continua aqui.» ──
  {
    const { ctx, page } = await novaPagina();
    worker.pedidos = [];
    worker.desistir = () => [200, { estado: 'expirou' }];
    await page.goto(`${SITE}/finalizar/?cancelado=${IDS.id}&c=${IDS.chave}`);
    await ate(async () => (await page.textContent('[data-aviso-pagamento]')).includes('O pagamento não se concluiu. O seu carrinho continua aqui.'), 'a frase do pagamento não concluído aparece');
    const d = worker.pedidos.find((p) => p.caminho === '/encomenda/desistir');
    conferir(d?.corpo?.e === IDS.id && d?.corpo?.c === IDS.chave, 'chama o desistir com o número e a chave');
    conferir(!page.url().includes('c=') && !page.url().includes('cancelado'), 'a chave sai da barra de endereço');
    conferir((await carrinhoGuardado(page)).length === 1, 'cancelado: o carrinho fica');
    await page.waitForSelector('[data-resumo-finalizar] li');
    conferir(await page.locator('[data-resumo-finalizar] li').count() === 1, 'cancelado: o resumo continua lá');
    await ctx.close();
  }
  // … e se a encomenda afinal ficou feita (pagou nesse instante), vai para o «obrigado»
  {
    const { ctx, page } = await novaPagina();
    worker.encomenda = () => [200, vista()];
    worker.desistir = () => [200, { estado: 'paga', feita: true, s: 'cs_test_1234567890' }];
    await page.goto(`${SITE}/finalizar/?cancelado=${IDS.id}&c=${IDS.chave}`);
    await ate(() => page.url().startsWith(`${SITE}/obrigado/`) && page.url().includes('s=cs_test_1234567890'), 'uma encomenda já feita leva ao «obrigado»');
    await ctx.close();
  }
  // … e o «voltar» do browser (sem ?cancelado) também: o que ficou neste separador chama o desistir e devolve os campos
  {
    const { ctx, page } = await novaPagina();
    worker.pedidos = [];
    worker.checkout = () => [200, { encomenda: IDS.id, chave: IDS.chave, url: `${SITE}/stripe-falsa/`, total_cents: TOTAL }];
    worker.desistir = () => [200, { estado: 'expirou' }];
    await abrirFinalizar(page);
    await preencher(page);
    await page.click('[data-pagar]');
    await ate(() => page.url().startsWith(`${SITE}/stripe-falsa/`), 'segue para o pagamento');
    await page.goBack();
    await ate(() => worker.pedidos.some((p) => p.caminho === '/encomenda/desistir'), 'o «voltar» do browser chama o desistir');
    await ate(async () => (await page.textContent('[data-aviso-pagamento]')).includes('continua aqui'), 'o «voltar» diz que o carrinho continua');
    conferir(await page.inputValue('#f-nome') === 'Ana Teste' && await page.inputValue('#f-email') === 'ana@example.com', 'o «voltar» devolve o que se escreveu');
    conferir(await page.locator('[data-pagar]').isEnabled(), 'o «voltar» devolve o botão');
    await ctx.close();
  }

  // ── 9. As datas do batismo: `min` = hoje em Lisboa, posto ao abrir a página (Review Focus 5) ──
  {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const { ctx, page } = await novaPagina();
    const comData = Object.values(cat.produtos).find((p) => p.personalizacao?.data);
    await page.goto(SITE + comData.url);
    conferir(await page.locator('#data').count() === 1 && await page.getAttribute('#data', 'min') === hoje, `a ficha com data: #data tem min=${hoje}`);
    await page.goto(SITE + '/batismo/');
    conferir(await page.locator('#b-data').count() === 1 && await page.getAttribute('#b-data', 'min') === hoje, `o conjunto de batismo: #b-data tem min=${hoje}`);
    await ctx.close();
  }
} catch (e) {
  falhas.push(`o ensaio parou: ${e.stack || e.message}`);
} finally {
  await browser?.close().catch(() => {});
  servidorApi.closeAllConnections?.();
  servidorSite.closeAllConnections?.();
  await new Promise((r) => servidorApi.close(r));
  await new Promise((r) => servidorSite.close(r));
  rmSync(RAIZ + SAIDA, { recursive: true, force: true });
}

console.log(`${ok} testes certos${falhas.length ? `, ${falhas.length} falhas:\n - ` + falhas.join('\n - ') : ''}`);
process.exit(falhas.length ? 1 : 0);
