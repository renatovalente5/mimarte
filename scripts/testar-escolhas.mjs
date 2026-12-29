// As escolhas de uma peça no browser: as opções em que se pode escolher mais do que um valor (os enfeites da vela, o da
// concha), o que só se pede com um deles (a cor do laço só com o laço, o nome e a data só com a medalha) e o conjunto de
// batismo, que junta tudo numa página. E uma peça em rotura de stock: a ficha, e o carrinho de quem já a tinha.
//   node scripts/testar-escolhas.mjs      (NAVEGADOR=webkit para o motor do iPhone; --capturas=<pasta> guarda os ecrãs)
// As peças e as opções vêm do catálogo publicado e as contas das regras do site: um conteúdo mudado no painel não o parte.
// Faz um build de ensaio numa pasta fora do git, serve-o numa porta local e fecha tudo no fim.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as R from '../src/lib/regras.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const PORTA = 8994, SITE = `http://127.0.0.1:${PORTA}`, SAIDA = '.cache/ensaio-escolhas';
const capturas = process.argv.find((a) => a.startsWith('--capturas='))?.slice(11);
const motores = await import(pathToFileURL(process.env.PLAYWRIGHT ?? join(process.env.WEBSITES_DIR ?? join(homedir(), 'Websites'), 'carimbo', 'node_modules', 'playwright', 'index.mjs')).href);
const motor = motores[process.env.NAVEGADOR ?? 'chromium'];

let ok = 0;
const falhas = [];
const conferir = (cond, msg) => (cond ? ok++ : falhas.push(msg));
const igual = (a, b, msg) => conferir(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} em vez de ${JSON.stringify(b)}`);
const euro = (c) => { const v = c / 100; return (Number.isInteger(v) ? v.toLocaleString('pt-PT') : v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + ' €'; };
const semEspacos = (t) => String(t ?? '').replace(/\s/g, '');

let browser, servidor;
try {
  execFileSync(process.execPath, ['src/build.mjs', `--saida=${SAIDA}`, `--site=${SITE}`], { cwd: RAIZ, stdio: 'pipe' });
  servidor = spawn(process.execPath, ['scripts/servir.mjs', String(PORTA), join(RAIZ, SAIDA)], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((pronto, mal) => { servidor.stdout.once('data', pronto); servidor.once('exit', () => mal(new Error('o servidor de ensaio não abriu'))); });
  browser = await motor.launch();
  const cat = JSON.parse(readFileSync(join(RAIZ, SAIDA, 'assets/dados/catalogo.json'), 'utf8'));
  const aVenda = Object.entries(cat.produtos).filter(([, p]) => !R.esgotado(p));   // as em rotura de stock não têm o que escolher

  const erros = [];
  const abrir = async (caminho, { js = true, viewport = { width: 390, height: 844 }, catalogo = null, espera = true } = {}) => {
    const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', locale: 'pt-PT', timezoneId: 'Europe/Lisbon', javaScriptEnabled: js });
    ctx.setDefaultTimeout(4000);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => erros.push(`${caminho}: ${e.message}`));
    if (catalogo) await page.route('**/assets/dados/catalogo.json', (r) => r.fulfill({ json: catalogo }));
    await page.goto(SITE + caminho);
    if (js && espera) await page.waitForFunction(() => document.querySelector('[data-total-botao], [data-total]')?.textContent.includes('€'));
    return { ctx, page };
  };
  const carrinho = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('mimarte-carrinho-v2') || '{"linhas":[]}').linhas);
  const fotografia = async (page, nome) => { if (!capturas) return; mkdirSync(capturas, { recursive: true }); await page.screenshot({ path: join(capturas, `${nome}.png`), fullPage: true }); };
  // o que uma linha completa leva: cada escolha pedida com a primeira da lista, e o nome e a data se forem pedidos
  const NOME = 'Maria Leonor', DATA = '2031-05-23';
  const completa = (p, opcoes) => {
    const l = { opcoes };
    for (const id of p.escolhas || []) if (R.pedeEscolha(p, id, opcoes)) l[id] = cat[R.ESCOLHAS[id].lista][0].id;
    if (R.pedeTexto(p, opcoes)) { l.texto = NOME; if (p.personalizacao.data) l.data = DATA; }
    return l;
  };

  // ── 1. A ficha de cada peça com escolhas que dependem de uma opção, ou com uma opção de «várias» ──
  const comCondicoes = aVenda.filter(([, p]) => R.opcoesDe(p).some((o) => o.varias) || p.escolhasSe || Array.isArray(p.personalizacao?.seOpcao));
  const estadoDaFicha = (page) => page.evaluate(() => {
    const vis = (el) => Boolean(el) && el.getClientRects().length > 0;
    const f = document.querySelector('[data-configurar]');
    return {
      opcoes: Object.fromEntries([...f.querySelectorAll('[data-opcao]')].map((fs) => {
        const marcados = [...fs.querySelectorAll('input:checked')].map((i) => Number(i.value));
        return [fs.dataset.opcao, fs.querySelector('input').type === 'checkbox' ? marcados : marcados[0]];
      })),
      escolhas: Object.fromEntries([...f.querySelectorAll('[data-escolha]')].map((fs) => [fs.dataset.escolha, vis(fs)])),
      texto: vis(f.querySelector('#texto')), data: vis(f.querySelector('#data')), previa: vis(f.querySelector('[data-previa]')),
      preco: document.querySelector('[data-preco]').textContent,
    };
  });
  for (const [slug, p] of comCondicoes) {
    const iniciais = R.opcoesIniciais(p);
    const confere = (estado, opcoes, quando) => {
      igual(estado.opcoes, opcoes, `${slug}, ${quando}: o que está escolhido`);
      for (const id of (p.escolhas || []).filter((x) => x !== 'linha')) conferir(estado.escolhas[id] === R.pedeEscolha(p, id, opcoes), `${slug}, ${quando}: «${id}» ${estado.escolhas[id] ? 'aparece' : 'não aparece'}`);
      conferir(estado.texto === R.pedeTexto(p, opcoes) && estado.previa === R.pedeTexto(p, opcoes) && estado.data === (R.pedeTexto(p, opcoes) && Boolean(p.personalizacao?.data)), `${slug}, ${quando}: o nome, a data e a prévia (${JSON.stringify(estado)})`);
    };
    // sem JavaScript, a página já vem no estado certo (não salta ao abrir)
    const semJs = await abrir(p.url, { js: false });
    confere(await estadoDaFicha(semJs.page), iniciais, 'sem JavaScript');
    await semJs.ctx.close();

    const { ctx, page } = await abrir(p.url);
    confere(await estadoDaFicha(page), iniciais, 'ao abrir');
    await fotografia(page, `ficha-${slug}`);
    for (const o of R.opcoesDe(p).filter((x) => x.varias)) {
      const pilula = (i) => page.locator(`[data-opcao="${o.id}"] label`).nth(i);
      const deixar = async (quais) => { for (let i = 0; i < o.valores.length; i++) if (await page.locator(`[data-opcao="${o.id}"] input`).nth(i).isChecked() !== quais.includes(i)) await pilula(i).click(); };
      conferir(/mais do que um/.test(await page.locator(`[data-opcao="${o.id}"] legend`).textContent()), `${slug}: «${o.nome}» diz que se pode escolher mais do que um`);
      for (let i = 0; i < o.valores.length; i++) {
        await deixar([i]);
        const opcoes = { ...iniciais, [o.id]: [i] };
        const estado = await estadoDaFicha(page);
        confere(estado, opcoes, `só com «${o.valores[i].nome}»`);
        igual(semEspacos(estado.preco), semEspacos(euro(R.conferirEscolha(p, completa(p, opcoes), cat).unitario)), `${slug}, só com «${o.valores[i].nome}»: o preço`);
      }
      // sem nenhum: não se junta ao carrinho, e a frase aparece na opção
      await deixar([]);
      await page.click('[data-juntar]');
      const erro = page.locator(`[data-opcao="${o.id}"] [data-erro]`);
      conferir(await erro.isVisible() && /pelo menos uma/.test(await erro.textContent()), `${slug}: sem nenhum valor em «${o.nome}», diz o que falta`);
      igual(await carrinho(page), [], `${slug}: sem nenhum valor em «${o.nome}», nada vai para o carrinho`);
      // com todos: a linha do carrinho é a que as regras pedem; e com um só não leva o que deixou de se pedir
      for (const quais of [o.valores.map((_, i) => i), [o.valores.findIndex((_, i) => !(p.escolhas || []).some((id) => p.escolhasSe?.[id]?.[0] === o.id && p.escolhasSe[id][1] === i))].filter((i) => i >= 0)]) {
        if (!quais.length) continue;
        await deixar(quais);
        const opcoes = { ...iniciais, [o.id]: quais };
        const l = completa(p, opcoes);
        for (const id of ['laco', 'renda', 'tecido']) if (l[id]) await page.locator(`[data-escolha="${id}"] label`).first().click();
        if (l.texto) await page.fill('#texto', l.texto);
        if (l.data) await page.fill('#data', l.data);
        if (quais.length > 1) await fotografia(page, `ficha-${slug}-tudo`);
        const antes = (await carrinho(page)).length;
        await page.click('[data-juntar]');
        const linhas = await carrinho(page);
        conferir(linhas.length === antes + 1, `${slug}, com ${quais.length} de «${o.nome}»: vai para o carrinho`);
        const { id, slug: s, qtd, ...resto } = linhas.at(-1) || {};
        const ordenada = (x) => Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)));
        igual(ordenada(resto), ordenada(l), `${slug}, com ${quais.length} de «${o.nome}»: a linha do carrinho`);
        const conta = R.linhaDoCarrinho(p, linhas.at(-1), cat);
        conferir(conta.ok && conta.resumo.some((x) => x === `${o.nome}: ${quais.map((i) => o.valores[i].nome).join(', ')}`), `${slug}: as regras aceitam a linha (${JSON.stringify(conta)})`);
        await page.locator('[data-gaveta][open]').waitFor();
        conferir((await page.locator('[data-gaveta] .linha-carrinho__resumo').last().innerText()).includes(quais.map((i) => o.valores[i].nome).join(', ')), `${slug}: o carrinho diz os valores escolhidos`);
        await page.evaluate(() => document.querySelector('[data-gaveta]').close());
      }
    }
    await ctx.close();
  }
  conferir(comCondicoes.length > 0, 'há pelo menos uma peça com escolhas que dependem de uma opção');

  // a cor do bordado também se pode pedir só com um valor (no painel, qualquer escolha): some o bloco inteiro, sem deixar um espaço vazio
  const comLinha = aVenda.find(([, p]) => (p.escolhas || []).includes('linha') && p.personalizacao && !p.personalizacao.data && R.opcoesDe(p).some((o) => o.valores.length > 1));
  if (comLinha) {
    const [slug, p] = comLinha, o = R.opcoesDe(p).find((x) => x.valores.length > 1);
    const mudado = { ...cat, produtos: { ...cat.produtos, [slug]: { ...p, escolhasSe: { linha: [o.id, 1] } } } };
    const { ctx, page } = await abrir(p.url, { catalogo: mudado });
    await page.fill('#texto', NOME.slice(0, p.personalizacao.max));
    const bloco = () => page.evaluate(() => document.querySelector('[data-bloco-linha]').hidden);
    const antes = await bloco();
    await page.locator(`[data-opcao="${o.id}"] label`).nth(1).click();
    igual([antes, await bloco()], [true, false], `${slug}: a cor do bordado só com «${o.valores[1].nome}»`);
    await ctx.close();
  }

  // ── 2. A pré-visualização: o nome mais comprido que a peça aceita cabe lá dentro, inteiro, nas peças com o nome e a data ──
  for (const [slug, p] of aVenda.filter(([, p]) => p.personalizacao?.data)) {
    const { ctx, page } = await abrir(p.url);
    await page.fill('#texto', 'Maria Leonor Constança Pimentel de Vasconcelos'.slice(0, p.personalizacao.max));
    await page.fill('#data', DATA);
    await page.waitForTimeout(80);
    const fora = await page.evaluate(() => {
      const f = document.querySelector('[data-previa] .previa__fundo'), q = f.getBoundingClientRect();
      return [...f.children].filter((el) => { const r = document.createRange(); r.selectNodeContents(el); const t = r.getBoundingClientRect(); return t.left < q.left || t.right > q.right || t.top < q.top - 1 || t.bottom > q.bottom + 1; }).map((el) => `${el.className}: ${el.textContent}`);
    });
    igual(fora, [], `${slug}: o que não cabe na pré-visualização com um nome de ${p.personalizacao.max} letras`);
    await fotografia(page, `previa-${slug}`);
    await ctx.close();
  }

  // ── 3. O conjunto de batismo ──
  {
    const { ctx, page } = await abrir('/batismo/');
    const slugs = await page.locator('input[name="peca"]').evaluateAll((is) => is.map((i) => i.value));
    const escolher = async (quais) => { for (const s of slugs) if (await page.locator(`input[name="peca"][value="${s}"]`).isChecked() !== quais.includes(s)) await page.locator(`label.peca:has(input[value="${s}"])`).click(); };
    const lerConjunto = () => page.evaluate(() => {
      const vis = (el) => Boolean(el) && el.getClientRects().length > 0;
      return {
        opcoes: Object.fromEntries([...document.querySelectorAll('[data-opcoes-de]')].map((el) => [el.dataset.opcoesDe, vis(el)])),
        passos: { laco: vis(document.querySelector('[data-escolha="laco"]')), renda: vis(document.querySelector('[data-escolha="renda"]')), linha: vis(document.querySelector('[data-escolha="linha"]')), nome: vis(document.querySelector('#b-nome')) },
        total: document.querySelector('[data-total]').textContent,
      };
    });
    const confere = async (quais, opcoesDe_, quando) => {
      const e = await lerConjunto();
      for (const s of slugs) if (R.opcoesDe(cat.produtos[s]).length) conferir(e.opcoes[s] === quais.includes(s), `conjunto, ${quando}: as opções de ${s} ${e.opcoes[s] ? 'aparecem' : 'não aparecem'}`);
      const pede = (id) => quais.some((s) => R.pedeEscolha(cat.produtos[s], id, opcoesDe_(s)));
      igual(e.passos, { laco: pede('laco'), renda: pede('renda'), linha: pede('linha'), nome: quais.some((s) => R.pedeTexto(cat.produtos[s], opcoesDe_(s))) }, `conjunto, ${quando}: os passos que se pedem`);
      const total = quais.reduce((t, s) => { const r = R.conferirEscolha(cat.produtos[s], completa(cat.produtos[s], opcoesDe_(s)), cat); return t + (r.ok ? r.unitario : R.precoBase(cat.produtos[s]).base); }, 0);
      igual(semEspacos(e.total), quais.length ? semEspacos(euro(total)) : '—', `conjunto, ${quando}: o total`);
    };
    const iniciais = (s) => R.opcoesIniciais(cat.produtos[s]);
    await confere(await page.locator('input[name="peca"]:checked').evaluateAll((is) => is.map((i) => i.value)), iniciais, 'ao abrir');
    await fotografia(page, 'conjunto');
    for (const s of slugs) { await escolher([s]); await confere([s], iniciais, `só com ${s}`); }
    await escolher([]); await confere([], iniciais, 'sem peças');

    // sem nenhum valor numa opção de «várias»: a frase aparece na opção dessa peça, e nada vai para o carrinho
    const [comVarias, daPeca] = slugs.map((s) => [s, R.opcoesDe(cat.produtos[s]).find((o) => o.varias)]).find(([, o]) => o) || [];
    if (comVarias) {
      await escolher([comVarias]);
      const caixas = page.locator(`[data-opcoes-de="${comVarias}"] [data-opcao="${daPeca.id}"]`);
      for (let i = 0; i < daPeca.valores.length; i++) if (await caixas.locator('input').nth(i).isChecked()) await caixas.locator('label').nth(i).click();
      await page.click('.conjunto__resumo button[type="submit"]');
      conferir(await caixas.locator('[data-erro]').isVisible(), `conjunto: ${comVarias} sem nenhum valor em «${daPeca.nome}» diz o que falta, na peça`);
      igual(await carrinho(page), [], 'conjunto: com uma peça por acabar, nada vai para o carrinho');
    }

    // tudo escolhido: cada peça vai para o carrinho com o que pede, e o total é a soma
    await page.reload();
    await page.waitForFunction(() => document.querySelector('[data-total]')?.textContent.includes('€'));
    await escolher(slugs);
    for (const s of slugs) for (const o of R.opcoesDe(cat.produtos[s])) {
      const grupo = page.locator(`[data-opcoes-de="${s}"] [data-opcao="${o.id}"]`);
      if (o.varias) { for (let i = 0; i < o.valores.length; i++) if (!await grupo.locator('input').nth(i).isChecked()) await grupo.locator('label').nth(i).click(); }
      else await grupo.locator('label').last().click();
    }
    const tudo = (s) => Object.fromEntries(R.opcoesDe(cat.produtos[s]).map((o) => [o.id, o.varias ? o.valores.map((_, i) => i) : o.valores.length - 1]));
    await confere(slugs, tudo, 'com tudo');
    await page.fill('#b-nome', NOME); await page.fill('#b-data', DATA);
    for (const id of ['laco', 'renda']) await page.locator(`[data-escolha="${id}"] label`).first().click();
    await fotografia(page, 'conjunto-tudo');
    await page.click('.conjunto__resumo button[type="submit"]');
    const linhas = await carrinho(page);
    igual(linhas.map((l) => l.slug), slugs, 'conjunto: cada peça escolhida vai para o carrinho');
    for (const l of linhas) {
      const p = cat.produtos[l.slug], r = R.linhaDoCarrinho(p, l, cat);
      conferir(r.ok, `conjunto: as regras aceitam ${l.slug} (${JSON.stringify(r)})`);
      igual(l.opcoes, tudo(l.slug), `conjunto: as opções de ${l.slug}`);
      for (const id of ['laco', 'renda', 'linha']) conferir(Boolean(l[id]) === R.pedeEscolha(p, id, l.opcoes), `conjunto: ${l.slug} ${l[id] ? 'leva' : 'não leva'} «${id}»`);
      conferir(Boolean(l.texto) === R.pedeTexto(p, l.opcoes) && Boolean(l.data) === (R.pedeTexto(p, l.opcoes) && Boolean(p.personalizacao?.data)), `conjunto: o nome e a data de ${l.slug}`);
    }
    // no computador, só para a fotografia
    if (capturas) { await page.evaluate(() => document.querySelector('[data-gaveta]').close()); await page.setViewportSize({ width: 1280, height: 900 }); await fotografia(page, 'conjunto-computador'); }
    await ctx.close();
  }

  // ── 4. Rotura de stock: a peça que alguém já tinha no carrinho sai dele, e diz-se porquê (o total mudou) ──
  {
    const [[fica, pf], [acaba, pa]] = aVenda;
    const linha = (s, p, id) => ({ slug: s, ...completa(p, R.opcoesIniciais(p)), qtd: 1, id });
    const semStock = { ...cat, produtos: { ...cat.produtos, [acaba]: { ...pa, esgotado: true } } };
    const { [acaba]: _, ...outros } = cat.produtos;
    const semEla = { ...cat, produtos: outros };
    const comCarrinho = async (caminho, catalogo, linhas) => {
      const { ctx, page } = await abrir('/termos/', { catalogo, espera: false });
      await page.evaluate((l) => localStorage.setItem('mimarte-carrinho-v2', JSON.stringify({ linhas: l })), linhas);
      await page.goto(SITE + caminho);
      await page.waitForFunction(() => { const q = document.querySelector('[data-linhas], [data-resumo-finalizar], .vazio'); return q && q.children.length && !/A carregar/.test(q.textContent); });
      const v = await page.evaluate(() => ({
        nota: document.querySelector('main .carrinho__nota:not([hidden])')?.textContent.trim() ?? '', linhas: document.querySelectorAll('main [data-linha], [data-resumo-finalizar] li').length,
        vazio: /O carrinho está vazio/.test(document.querySelector('main').textContent), conta: document.querySelector('[data-conta]')?.textContent, guardadas: JSON.parse(localStorage.getItem('mimarte-carrinho-v2')).linhas.map((l) => l.slug),
      }));
      await fotografia(page, `carrinho-${caminho.replace(/\W/g, '')}-${linhas.length}-${catalogo === semEla ? 'saiu' : 'stock'}`);
      await ctx.close();
      return v;
    };
    const DISSE = `«${pa.nome}» está em rotura de stock e saiu do carrinho.`;
    for (const caminho of ['/carrinho/', '/finalizar/']) {
      igual(await comCarrinho(caminho, semStock, [linha(fica, pf, 'a'), linha(acaba, pa, 'b')]), { nota: DISSE, linhas: 1, vazio: false, conta: '1', guardadas: [fica] }, `${caminho}, com uma peça que ficou em rotura de stock`);
      igual(await comCarrinho(caminho, semStock, [linha(acaba, pa, 'b')]), { nota: DISSE, linhas: 0, vazio: true, conta: '0', guardadas: [] }, `${caminho}, só com ela`);
      igual(await comCarrinho(caminho, semEla, [linha(fica, pf, 'a'), linha(acaba, pa, 'b')]), { nota: 'Uma peça do carrinho já não está à venda e saiu.', linhas: 1, vazio: false, conta: '1', guardadas: [fica] }, `${caminho}, com uma peça que saiu da loja`);
      igual(await comCarrinho(caminho, cat, [linha(fica, pf, 'a')]), { nota: '', linhas: 1, vazio: false, conta: '1', guardadas: [fica] }, `${caminho}, sem nada que mudasse`);
    }
    // a ficha de uma em rotura de stock (a de hoje, se houver): a galeria funciona, e a página não rebenta sem o formulário
    for (const [slug, p] of Object.entries(cat.produtos).filter(([, p]) => R.esgotado(p)).slice(0, 2)) {
      const { ctx, page } = await abrir(p.url, { espera: false });
      await page.waitForTimeout(300);
      const minis = page.locator('[data-miniatura]');
      if (await minis.count() > 1) { await minis.nth(1).click(); await page.waitForTimeout(400); igual(await minis.nth(1).getAttribute('aria-current'), 'true', `${slug}: a galeria muda de fotografia`); }
      igual([await page.locator('.ficha__stock').innerText(), await page.locator('[data-juntar]').count()], ['Rotura de stock', 0], `${slug}: diz «Rotura de stock», e não há o que adicionar`);
      await fotografia(page, `ficha-${slug}-sem-stock`);
      await ctx.close();
    }
  }
  // ── 5. Os tecidos da página inicial, no telemóvel: quatro em cada linha, e nenhuma palavra do nome partida a meio ──
  // (os nomes são destes testes, para não dependerem dos que estiverem no catálogo)
  const NOMES = ['Musselina verde-menta', 'Musselina rosa-pálido', 'Floral campestre', 'Estrelinhas', 'Florinhas mostarda', 'Musselina terracota'];
  for (const width of [360, 390, 440]) {
    const { ctx, page } = await abrir('/', { viewport: { width, height: 844 }, espera: false });
    const fila = await page.evaluate((nomes) => {
      const ul = document.querySelector('.tecidos-fila'), modelo = ul?.querySelector('li');
      if (!modelo) return null;
      ul.replaceChildren(...nomes.map((n) => { const li = modelo.cloneNode(true); li.querySelector('span').textContent = n; return li; }));
      const lis = [...ul.children], topo = lis[0].getBoundingClientRect().top;
      const partidas = lis.flatMap((li) => {
        const texto = li.querySelector('span').firstChild;
        return [...texto.data.matchAll(/[^\s-]+/g)].filter((m) => {
          const r = document.createRange();
          r.setStart(texto, m.index);
          r.setEnd(texto, m.index + m[0].length);
          return new Set([...r.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top))).size > 1;
        }).map((m) => m[0]);
      });
      return { porLinha: lis.filter((li) => Math.abs(li.getBoundingClientRect().top - topo) < 2).length, partidas };
    }, NOMES);
    if (fila) igual(fila, { porLinha: 4, partidas: [] }, `página inicial a ${width} px, os tecidos`);
    await ctx.close();
  }
  conferir(!erros.length, `sem erros nas páginas: ${erros.join(' | ')}`);
} catch (e) {
  falhas.push(`o ensaio parou: ${e.stderr || e.stack || e.message}`);
} finally {
  await browser?.close().catch(() => {});
  servidor?.kill();
  rmSync(join(RAIZ, SAIDA), { recursive: true, force: true });
}

console.log(`${ok} testes certos${falhas.length ? `, ${falhas.length} falhas:\n - ` + falhas.join('\n - ') : ''}`);
process.exit(falhas.length ? 1 : 0);
