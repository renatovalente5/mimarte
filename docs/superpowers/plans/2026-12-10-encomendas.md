# As encomendas com pagamento da mim'arte — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o «Finalizar» do site abre a página segura da Stripe da Diana (MB WAY, Multibanco, cartão), o Worker grava a encomenda e manda os emails, e o backoffice mostra e marca as encomendas — tudo ensaiado na «Área restrita de Mimarte», sem ligar nada a sério antes do lançamento.

**Architecture:** cópia adaptada do sistema da Chama & Calma (em produção desde 8 dez 2026): um Worker Cloudflare sem dependências (`mimarte/worker/encomendas/`) que importa `src/lib/regras.mjs` do site e lê o catálogo publicado (`/assets/dados/catalogo.json`); objetos duráveis (UE) como verdade e KV como cópia; o site fala com o Worker quando o build recebe `--api`; o painel privado fala com o Worker por `ENCOMENDAS_URL` + `PAINEL_SEGREDO`.

**Tech Stack:** Node 22 (`node --test`), Cloudflare Workers (KV, Durable Objects SQLite, rate limit, `send_email`), Stripe Checkout (API `2026-08-26.dahlia`), Playwright (do `~/Websites/carimbo/node_modules`) para o ensaio.

**Spec:** `docs/superpowers/specs/2026-12-10-encomendas-design.md`. A fonte de quase todo o código é a Chama & Calma:
`~/Websites/chama-e-calma/worker/encomendas/` (Worker + testes), `~/Websites/chama-e-calma/docs/ENCOMENDAS.md` (contrato),
`~/Websites/chama-e-calma/assets/js/site.js` (checkout e «obrigado»), `~/Websites/chama-e-calma-painel` commit `d3bf25c`
(ecrã «Encomendas») e `~/Websites/_ferramentas/chama-e-calma/stripe-ensaio*.mjs` (ensaio). Ler a peça de lá antes de cada
tarefa: o plano só diz o que muda.

## Global Constraints

- Repositório do site PÚBLICO: nenhum segredo, email pessoal ou preço combinado em ficheiros versionados. Segredos em `mimarte/_cliente/segredos/` (já no `.gitignore`), passados com `wrangler secret put` pelo stdin.
- Nenhum email do Renato em comandos Bash (plugin de privacidade); publicar o painel só com `npm run publicar`.
- Textos para o cliente em português de Portugal, grafia nova, tratamento do site («você», «mandamos-lhe»); textos do painel por «tu». Curtos.
- Preço sempre recalculado no servidor com `linhaDoCarrinho` e `portesDe` de `src/lib/regras.mjs`; cêntimos inteiros.
- Ids `MA-AAAAMMDD-XXXXXX`, chave de 20 caracteres, alfabeto `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`.
- Workers `mimarte-encomendas` (a sério) e `mimarte-encomendas` `--env ensaio` (nome `mimarte-encomendas-ensaio`); rate limit `namespace_id` 1109 e 1110 (confirmar que não há outro igual em `~/Websites/**/wrangler.toml`).
- O site publicado continua SEM `--api` até ao lançamento; nada é posto na conta Stripe a sério neste plano.
- O ensaio nunca escreve à loja: `ENSAIO = "1"` e `STORE_EMAIL` do ensaio é um segredo (a caixa de ensaio, como na Chama & Calma).
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Trabalho no ramo `encomendas` (site e painel); nada de push para `main` sem o sim do Renato. Antes de juntar ao `main`, `git fetch` (o painel grava no `main`).
- Nunca duas baterias de testes ao mesmo tempo.

## Review Focus

1. Uma peça que mudou de preço, saiu do site ou cuja escolha (tecido, laço…) deixou de estar à venda entre o carrinho e o «Pagar»: o Worker responde com a frase das regras (400) ou 409 de total, e o site mostra-a sem perder o carrinho. — teste na Tarefa 3 e na 6.
2. O cliente do Multibanco fecha a página da referência: a página «obrigado» e o email «Falta pagar» têm a entidade e a referência; o pagamento dias depois dá «paga» e os dois emails. — teste na Tarefa 4 e no ensaio (Tarefa 8).
3. Eventos da Stripe repetidos, fora de ordem, ou de uma sessão que não é deste Worker: nada muda duas vezes e nada de fora entra. — testes portados na Tarefa 4.
4. O conjunto de batismo junta várias linhas com a mesma data e nome: cada linha confere-se sozinha e o email da loja mostra a data e o nome em cada peça. — teste na Tarefa 3 e na 5.
5. Data do batismo já passada (o formulário não tem `min`): o Worker recusa com «A data do batismo já passou.» e o site põe `min` = hoje nos dois campos de data. — teste na Tarefa 3 e na 6.

---

### Tarefa 1: O catálogo publicado leva o que o Worker precisa, e o contrato

**Files:**
- Modify: `src/build.mjs` (o objeto `dadosBrowser`, ~linha 146)
- Create: `docs/ENCOMENDAS.md`
- Modify: `scripts/testar.mjs`

**Interfaces:**
- Produces: `/assets/dados/catalogo.json` com `contrato: 1` e `loja: { nome, prazo, pagamentos: ['mbway','multibanco','cartao'], empresa: { nome, nif, email } }` (a morada nunca), além do que já tem (`produtos`, `tecidos`, `detalhes`, `linhas`, `lacos`, `rendas`, `entrega`).

- [ ] **Step 1: Teste em `scripts/testar.mjs`**: depois do build de ensaio que o script já faz, ler `_site/assets/dados/catalogo.json` e afirmar `contrato === 1`, `loja.pagamentos` igual a `['mbway','multibanco','cartao']`, `Object.keys(loja.empresa)` igual a `['nome','nif','email']`, e que o JSON não contém a chave `morada`.
- [ ] **Step 2:** `node scripts/testar.mjs` → falha nesse teste.
- [ ] **Step 3:** juntar `contrato` e `loja` ao `dadosBrowser` (os `pagamentos` vêm de `loja.pagamentos.meios` traduzidos: «MB WAY»→`mbway`, «Multibanco»→`multibanco`, «cartão»→`cartao`).
- [ ] **Step 4:** escrever `docs/ENCOMENDAS.md` a partir do da Chama & Calma e do §§1–6 do desenho: o pedido do `/checkout` (as linhas do carrinho como o `site.js` as guarda: `{ slug, qtd, opcoes, tecido, detalhes, linha, laco, renda, texto, data, notas }`), as respostas, `GET /encomenda`, `desistir`, a forma da encomenda (cada linha guarda `slug`, `nome`, `qtd`, a escolha tal como veio, `resumo` das regras, `unitario_cents`, `total_cents`), os estados sem `pronta`/`entregue`, as rotas do painel, os emails, as vars e segredos. Sem códigos nem descontos.
- [ ] **Step 5:** `node scripts/testar.mjs` → tudo verde. Commit.

### Tarefa 2: A base do Worker (encomenda, estados, catálogo, objetos)

**Files:**
- Create (copiados de `chama-e-calma/worker/encomendas/` e adaptados): `worker/encomendas/{package.json,http.js,objecto.js,encomenda.js,catalogo.js,README.md}`
- Test: `worker/encomendas/test/{ajuda.mjs,loja.test.mjs,encomenda.test.mjs}`, `worker/encomendas/test/catalogo.json` (fixture: um catálogo pequeno gerado pelo build, com uma peça simples, uma volumosa, uma com opções e suplemento de personalização, e uma do batismo com `data`)

**Interfaces:**
- Produces (`encomenda.js`): `RE_ID` (`/^MA-\d{8}-[…]{6}$/`), `novoId(hoje)`, `novaChave()`, `ESTADOS = ['pendente','paga','enviada','anulada','reembolsada','falhou','expirou']`, `TRANSICOES_PAINEL = { pendente: ['paga','anulada'], paga: ['enviada','anulada'], enviada: ['anulada'], falhou: ['paga','anulada'], expirou: ['paga','anulada'] }`, `razaoParaNao(enc, novo) → string|null`, `mudarEstado`, `criarEncomenda({ id, chave, pedido, catalogo, termosPagina, em })`, `lerEncomenda`, `gravarEncomenda`, `alterarEncomenda`, `idLivre`, `vistaPublica(enc)`, `metadadosDe`, `resumoDeMetadados`.
- Produces (`catalogo.js`): `CONTRATO = 1`, `urlDoCatalogo(env)` (`CATALOGO_URL` ou `SITE_URL + '/assets/dados/catalogo.json'`), `lerCatalogo(env) → { ok, catalogo } | { ok: false, razao }`, `empresaDe(catalogo)`, `prazoDe(catalogo)`.
- Produces (`objecto.js`): `Encomenda`, `Contador` (sem `Codigos`), `espelhar`, `pedirAoObjecto`.

- [ ] **Step 1:** portar `test/loja.test.mjs` (agora: `lerCatalogo` recusa `contrato` ≠ 1 e catálogo sem `produtos`) e criar `test/encomenda.test.mjs` com: `novoId('2026-12-10')` casa `RE_ID` e começa por `MA-20261210-`; `razaoParaNao({estado:'paga'},'enviada') === null`; `razaoParaNao({estado:'enviada'},'paga')` é uma frase; `razaoParaNao({estado:'paga'},'pronta')` é «Esse estado não existe.»; `vistaPublica` não tem `email`, `telefone`, `morada`, `nif`, `notas` e dá só o primeiro nome.
- [ ] **Step 2:** `cd worker/encomendas && node --test test/*.test.mjs` → falha.
- [ ] **Step 3:** copiar e adaptar (tirar `codigo.js`, os descontos, `pronta`/`entregue`, `ENTREGAS_SEM_CTT`; o `CODIGOS` sai do `objecto.js`). `criarEncomenda` guarda `zona`, `portes_cents`, `subtotal_cents`, `total_cents`, `unidades` e as linhas da Tarefa 3.
- [ ] **Step 4:** testes verdes. Commit.

### Tarefa 3: A validação com as regras do site

**Files:**
- Create: `worker/encomendas/validar.js`
- Test: `worker/encomendas/test/validar.test.mjs`

**Interfaces:**
- Consumes: `linhaDoCarrinho(p, linha, catalogo)`, `portesDe(loja, zonaId, linhas, produtos)`, `LIMITES` de `../../src/lib/regras.mjs`; o catálogo da Tarefa 2.
- Produces: `validarPedido(corpo, catalogo, { hoje }) → { linhas: [{ slug, nome, qtd, escolha, resumo, unitario_cents, total_cents }], zona, portes_cents, subtotal_cents, total_cents, unidades, pagamento, metodo, cliente }`; lança `ErroDoPedido(mensagem, campo, linha?)`. Mais `ErroDoPedido`, `hojeLisboa`, `nifValido`, `emailValido`, `telefoneValido`, `METODO_STRIPE = { mbway: 'mb_way', multibanco: 'multibanco', cartao: 'card' }` (copiados).

- [ ] **Step 1: testes** (com o catálogo da fixture):
  - uma peça simples `qtd: 2` → `total_cents = 2 × preço + 600`;
  - com uma peça volumosa → `portes_cents === 850`;
  - opção com suplemento e nome com suplemento → o unitário soma os dois (o mesmo número que `linhaDoCarrinho` dá);
  - `zona: 'europa'` → `ErroDoPedido` com `campo: 'zona'` e «Para este país os portes são sob consulta: envie-nos uma mensagem antes de encomendar.»;
  - tecido que não existe ou está `disponivel: false` → a frase das regras, `campo: 'tecido'`, `linha: 0`;
  - produto inexistente ou sem preço → «Este produto não se compra no site.»;
  - nome obrigatório vazio → «Escreva …», `campo: 'texto'`;
  - data do batismo anterior a `hoje` → «A data do batismo já passou.», `campo: 'data'` (Review Focus 5);
  - o conjunto de batismo (várias linhas com o mesmo `texto` e `data`) → todas aceites, cada uma com a data no `resumo` (Review Focus 4);
  - 0 linhas ou mais de 30 → erro; `qtd` fora de `LIMITES.quantidade` → «Quantidade inválida.»;
  - cliente: nome em falta, email inválido, telefone com menos de 9 algarismos, código postal `1000000` aceite e gravado `1000-000`, `9999-999` aceite (Açores/Madeira pagam os mesmos portes), NIF com controlo errado → cada um com o seu `campo`;
  - `pagamento` fora de `loja.pagamentos` → erro.
- [ ] **Step 2:** falham.
- [ ] **Step 3:** escrever `validarPedido`: limpar o texto como na Chama & Calma (`limpar`), passar cada linha por `linhaDoCarrinho` (o erro das regras vira `ErroDoPedido` com `campo` e `linha`), conferir a data contra `hoje`, somar, portes com `portesDe(catalogo, zona, linhas, catalogo.produtos)` (`null` → o erro da Europa). O total do site compara-se no `index.js` (Tarefa 4), não aqui.
- [ ] **Step 4:** verdes. Commit.

### Tarefa 4: A Stripe, o `/checkout`, a página «obrigado» e o webhook

**Files:**
- Create: `worker/encomendas/{stripe.js,index.js}`
- Test: `worker/encomendas/test/{checkout.test.mjs,stripe.test.mjs}` (portados; o `ajuda.mjs` da Tarefa 2 já simula a Stripe, o KV e os objetos)

**Interfaces:**
- Consumes: Tarefas 2 e 3.
- Produces: as rotas do contrato (`POST /checkout`, `GET /encomenda`, `POST /encomenda/desistir`, `POST /stripe/webhook`, `/painel/*` delegado ao `painel.js` da Tarefa 5); `criarSessao(env, enc)` com `success_url = SITE_URL/obrigado/?e=&c=&s={CHECKOUT_SESSION_ID}` e `cancel_url = SITE_URL/finalizar/?cancelado=<id>&c=<chave>`; `descricaoDaLinha(l)` = o `resumo` da linha sem a «Nota», juntado por « · », cortado a 500.

- [ ] **Step 1:** portar os testes da Chama & Calma, tirando os de códigos, descontos, `mao` e `recolha`, e juntar: total diferente do `total_cents` → 409 «Os preços mudaram entretanto. Confirme o total e carregue outra vez em «Encomendar e pagar».» (o texto do botão é `BOTAO_ENCOMENDA` de `legal-comum/src/encomenda.mjs`; importá-lo, não o repetir); a sessão leva uma linha por peça + «Portes (CTT)»; `payment_method_types` só o meio escolhido; o `requires_action` do Multibanco grava entidade/referência e manda «Falta pagar» uma vez (Review Focus 2); eventos repetidos e de sessões alheias não mudam nada (Review Focus 3); pago depois de `anulada` não a põe paga e avisa só a loja.
- [ ] **Step 2:** falham.
- [ ] **Step 3:** copiar `stripe.js` e `index.js` sem os cupões e sem `codigo.js`; `ALLOWED_ORIGINS` e `SITE_URL` da config; o 503 sem chave.
- [ ] **Step 4:** `node --test test/*.test.mjs` verde. Commit.

### Tarefa 5: Os emails e as rotas do painel

**Files:**
- Create: `worker/encomendas/{email.js,email-html.js,painel.js}`, `assets/marca/logo-email.png` (PNG do logótipo do site, 2× para ~180 px de largura)
- Test: `worker/encomendas/test/{email.test.mjs,encomenda-e-painel.test.mjs}`

**Interfaces:**
- Produces: `avisar(env, aviso, enc, extras)` com os avisos `paga`, `porPagar`, `enviada`, `reembolsada`, `anulada`, `pagaDepoisDeAnulada`; `MARCA = "mim'arte"`; `rotaPainel(request, env, url, caminho)` com as rotas do §5 do contrato.

- [ ] **Step 1: testes**: o email «paga» ao cliente tem cada peça com o seu `resumo` (tecido, folho, cor do bordado, laço, renda, nome, data), os portes, o total, o prazo do catálogo, a frase das fotografias para aprovar antes do envio, a livre resolução numa frase (as peças com nome não têm; as outras, 14 dias) e «Vendido por …, NIF …»; o email à loja tem tudo isso mais a nota e o cliente (nome, telemóvel, email, morada, NIF) e o `Responder para` do cliente; sem `empresa.nome` (antes do lançamento) o rodapé diz só «mim'arte»; o ensaio (`ENSAIO = "1"`) nunca manda à loja verdadeira; as cores vêm de `assets/css` do site (fundo linho e o tom do logótipo; confirmar no CSS). Painel: lista, procura sem acentos, ficha, `estado` (409 numa transição recusada, `avisar: false`), `nota`, `reembolso` só com `stripe.pago_em`, 401 sem segredo.
- [ ] **Step 2:** falham.
- [ ] **Step 3:** copiar e adaptar (as frases por «você», nunca «Combino consigo»; «Enviámos a sua encomenda pelos CTT»).
- [ ] **Step 4:** verdes. Commit.

### Tarefa 6: O site fala com o Worker

**Files:**
- Modify: `src/build.mjs` (`--api=` → `<html data-api>`; o `src/layout.mjs` escreve-o), `src/paginas.mjs` (`finalizar`: a janela de pré-visualização só sem `--api`; `obrigado`: o bloco da encomenda e do Multibanco, a «nota-previa» só sem `--api`; `min` nos dois campos de data), `assets/js/site.js` (`ligarFinalizar`, uma função nova `ligarObrigado`), `assets/css/site.css`
- Test: `scripts/testar.mjs`, e um teste Playwright novo `scripts/testar-pagar.mjs` contra um Worker falso local

**Interfaces:**
- Consumes: o contrato (Tarefa 1) e o Worker (Tarefa 4).

- [ ] **Step 1: testes**: build sem `--api` igual ao de hoje (o HTML do `/finalizar/` tem a janela); com `--api=http://127.0.0.1:8992`, `<html data-api>` e sem janela. No `testar-pagar.mjs` (um servidor Node que responde como o Worker): «Encomendar» manda o corpo do contrato com as linhas do carrinho e o total que a página mostrou, segue para o `url`; um 400 com `linha: 0, campo: 'tecido'` mostra a frase e mantém o carrinho (Review Focus 1); um 409 mostra a frase do total e redesenha; `/obrigado/?e=&c=` mostra as peças e o total e esvazia o carrinho; com `multibanco`, mostra entidade e referência; `/finalizar/?cancelado=&c=` chama `desistir` e diz «O pagamento não se concluiu. O seu carrinho continua aqui.»
- [ ] **Step 2:** falham.
- [ ] **Step 3:** implementar como na Chama & Calma (`site.js` dela: o `fetch` ao `/checkout`, o `desistir`, o «obrigado»), com as linhas do carrinho da mim'arte e os campos do formulário que já existem (`nome`, `email`, `telemovel`, `zona`, `morada`, `cp`, `localidade`, `nif`, `pagamento`).
- [ ] **Step 4:** `node scripts/testar.mjs && node scripts/testar-pagar.mjs` verdes; capturas do «Finalizar» e do «obrigado» no telemóvel e no computador conferidas. Commit.

### Tarefa 7: O ecrã «Encomendas» do backoffice

**Files (em `~/Websites/mimarte-painel`, ramo `encomendas`):** os do commit `d3bf25c` da Chama & Calma: `src/admin/rotas-encomendas.js`, `estatico/js/ecras/{encomendas,encomenda}.js`, `estatico/js/app.js` (menu), `estatico/css/painel.css`, `src/saude.js`, `fixtures/encomendas/*.json`, `scripts/test-encomendas.mjs` (e entrar no `testar-tudo.mjs`), `wrangler.toml` (`ENCOMENDAS_URL`), `README.md`, `docs/PLANO.md`.

**Interfaces:**
- Consumes: as rotas `/painel/*` do Worker (Tarefa 5).

- [ ] **Step 1:** fixtures da mim'arte (uma por estado; peças com tecido, laço, nome e data; Multibanco por pagar) e `test-encomendas.mjs` portado: lista, ficha com as escolhas de cada peça em linhas legíveis, botões só das transições permitidas («Enviada» pede o registo), nota, reembolso, as respostas 409/502/503. O menu só mostra «Encomendas» quando `/health` diz `encomendas: true` (antes do lançamento fica escondido: o painel mostra só o que ela edita).
- [ ] **Step 2:** falham.
- [ ] **Step 3:** portar do `d3bf25c` (frases por «tu»; sem `pronta`/`entregue`; sem códigos).
- [ ] **Step 4:** `npm test` do painel verde (a bateria inteira, sozinha). Commit no ramo. NÃO publicar.

### Tarefa 8: O ensaio de ponta a ponta na «Área restrita de Mimarte»

**Files:**
- Modify: `worker/encomendas/wrangler.toml` (a sério + `[env.ensaio]`, como o da Chama & Calma: KV e objetos próprios, `SITE_URL = "http://127.0.0.1:8993"`, `CATALOGO_URL` para o catálogo do site de ensaio servido no mesmo sítio, `ALLOWED_ORIGINS`, `ENSAIO = "1"`, `FROM_EMAIL = "encomendas@mimartebaby.pt"`)
- Create: `~/Websites/_ferramentas/mimarte/{stripe-ensaio.mjs,stripe-ensaio-extra.mjs}` (portados; FORA dos repositórios)

- [ ] **Step 1:** na Cloudflare: Email Sending ligado ao `mimartebaby.pt` (se ainda não estiver; os registos que a Cloudflare pede, sem tocar nos do Email Routing) e o KV do ensaio.
- [ ] **Step 2:** na «Área restrita de Mimarte» (Chrome do Renato; receita em `stripe-ligar-uma-loja` da memória): marca (logótipo e cores do site), emails de clientes em pt-PT sem recibos nem instruções do Multibanco, só cartão (com Apple/Google Pay), MB WAY e Multibanco ligados, chave restrita «Worker das encomendas (ensaio)» com Checkout Sessions, Payment Intents e Charges and Refunds em escrever, webhook Snapshot `2026-08-26.dahlia` com os 6 eventos para o Worker de ensaio. Segredos para `_cliente/segredos/*_ENSAIO` sem os mostrar.
- [ ] **Step 3:** publicar o Worker de ensaio (`wrangler deploy --config worker/encomendas/wrangler.toml --env ensaio`, com o wrangler do painel) e os segredos (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAINEL_SEGREDO`, `STORE_EMAIL` = caixa de ensaio) pelo stdin.
- [ ] **Step 4:** site de ensaio (`node src/build.mjs --saida=_site-ensaio --api=<Worker de ensaio>`, servido em 127.0.0.1:8993) e `stripe-ensaio.mjs` nos 3 meios: encomenda «paga» nos três, emails ao cliente e «à loja» na caixa de ensaio, a página «obrigado» certa, o Multibanco com a referência e pago depois; `stripe-ensaio-extra.mjs`: preço mudado (409), desistir, enviada, anulada, reembolso, cartão recusado. O painel em ensaio (`npm run ensaio` apontado ao Worker de ensaio) mostra e marca as encomendas.
- [ ] **Step 5:** capturas em `_cliente/provas/`, e o Worker a sério publicado SEM chaves da Stripe (o `/checkout` dá 503; o `/painel/saude` diz `stripe:false`), para o painel o poder ver no lançamento. Commit (site no ramo `encomendas`). Relatório ao Renato: o que passou, e o que falta para o lançamento (dados legais, conta a sério, `--api` no site publicado, juntar os ramos ao `main`, publicar o painel).
