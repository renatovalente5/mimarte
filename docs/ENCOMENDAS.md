# As encomendas da mim'arte: o contrato entre o site, o Worker e o painel

Escrito a 10 dez 2026. Vem do contrato da Chama & Calma (`~/Websites/chama-e-calma/docs/ENCOMENDAS.md`), que recebe
pagamentos pela Stripe desde 8 dez 2026, e é mais simples: só pagamento online, só envio pelos CTT, sem códigos de
desconto nem descontos de quantidade. Desenho: `docs/superpowers/specs/2026-12-10-encomendas-design.md`. São três peças,
e cada uma constrói-se a partir deste ficheiro, sem ver as outras.

- **O site** (este repositório). O `assets/js/site.js` guarda o carrinho no browser, em
  `localStorage['mimarte-carrinho-v2']`, como `{ linhas: [{ id, slug, qtd, opcoes, tecido, detalhes, linha, laco, renda, texto, data, notas }] }`.
  Lê o catálogo publicado (§1), recalcula tudo com `src/lib/regras.mjs` e fala com o Worker no endereço que o build
  recebe em `--api=` (`<html data-api="…">`). Sem `--api`, o «Encomendar e pagar» (`BOTAO_ENCOMENDA`, de
  `legal-comum/src/encomenda.mjs`) abre a pré-visualização de hoje: nada se paga.
- **O Worker das encomendas** (Worker `mimarte-encomendas`; o de ensaio é o mesmo código com `--env ensaio`):
  - refaz as contas com o `regras.mjs` e o catálogo publicado;
  - grava a encomenda num objeto durável e no KV;
  - abre a página segura da Stripe;
  - ouve os webhooks e manda os emails.
- **O painel** (`mimarte-painel`, privado): lista e marca as encomendas através do Worker, com o segredo partilhado
  `PAINEL_SEGREDO`. Nunca lê o KV diretamente.

Os preços estão sempre em cêntimos inteiros. O preço nunca vem do browser.

## 1. O catálogo que o Worker lê (`SITE_URL/assets/dados/catalogo.json`; `CATALOGO_URL` se vier de outro sítio)

Faz-se em `src/build.mjs` (`dadosBrowser`). O Worker lê só o `contrato: 1`; com outro, responde 503 nas encomendas e a
`/painel/saude` diz porquê.

```json
{
  "contrato": 1,
  "versao": "…",
  "loja": {
    "nome": "mim'arte",
    "prazo": "cerca de 3 semanas (4 a 5 nas encomendas maiores)",
    "pagamentos": ["mbway", "multibanco", "cartao"],
    "empresa": { "nome": "…", "nif": "…", "email": "…" }
  },
  "produtos": { "manta-de-bebe": { "nome": "…", "preco": 45, "categoria": "…", "volumoso": false, "opcoes": [], "personalizacao": null, "escolhas": ["tecido"], "foto": "…", "url": "…" } },
  "tecidos": [], "detalhes": [], "linhas": [], "lacos": [], "rendas": [],
  "entrega": { "transportadora": "CTT", "zonas": [{ "id": "pt", "nome": "Portugal", "portes": 6, "portesVolume": 8.5 },
                                                 { "id": "europa", "nome": "Outro país da Europa", "portes": null }] }
}
```

- `produtos[…].esgotado: true` (só nas que o estão): a peça está em rotura de stock. Vê-se no site, com o preço, e as regras
  recusam a linha com «Esta peça está em rotura de stock.», no carrinho e no Worker.
- `loja.pagamentos`: os meios que o finalizar mostra, já como ids. `mbway` → `mb_way` na Stripe, `multibanco` →
  `multibanco`, `cartao` → `card` (com o Apple Pay e o Google Pay).
- `loja.empresa` é quem vende, para os emails: o nome, o NIF e o email da loja. **A morada nunca vai** (nem no
  catálogo, nem em nenhum ficheiro público). Antes do lançamento os valores são `null`.
- `produtos`, `tecidos`, `detalhes`, `linhas`, `lacos`, `rendas` e `entrega` são o que o carrinho do site já usa. O
  Worker importa `src/lib/regras.mjs` (o wrangler junta-o no pacote) e usa `linhaDoCarrinho` e `portesDe`: as contas
  do site, do painel e do Worker são as mesmas.
- Uma zona com `portes: null` não se paga no site (a mensagem diz que é sob consulta). Só a zona `pt` paga online.

## 2. O que o site envia: `POST /checkout`

```json
{
  "linhas": [{ "slug": "manta-de-bebe", "qtd": 1, "opcoes": { "tamanho": 0 }, "tecido": "musselina-azul-po",
               "detalhes": "combinar", "linha": "", "laco": "", "renda": "", "texto": "Matilde", "data": "", "notas": "" }],
  "zona": "pt",
  "pagamento": "mbway",
  "cliente": { "nome": "…", "email": "…", "telefone": "…", "nif": "123456789",
               "morada": "…", "codigoPostal": "2735-000", "localidade": "…" },
  "total_cents": 4500
}
```

O site tira o `id` de cada linha do carrinho antes de enviar o `/checkout`.

As regras de cada linha:
- Entre 1 e 30 linhas.
- Cada linha confere-se com `linhaDoCarrinho(produto, linha, catalogo)` das regras do site:
  - o produto tem de estar no catálogo e ter preço (`compravel`);
  - `qtd`: um inteiro entre 1 e 20 (`LIMITES.quantidade`);
  - `opcoes`: o índice de cada opção do produto (`{ "tamanho": 0 }`), dentro dos valores que ela tem. Numa opção com
    `varias: true` escolhe-se mais do que um valor, e vai a lista dos índices (`{ "enfeites": [1, 4] }`): pelo menos um,
    e os suplementos somam-se. O Worker guarda-a por ordem e sem repetidos;
  - `tecido`, `detalhes`, `linha`, `laco`, `renda`: só os que o produto pede (`escolhas`), e cada um tem de existir e
    estar à venda; `detalhes` e `linha` omitem-se como `combinar`. Com `escolhasSe` (`{ "laco": ["enfeites", 1] }`) a
    escolha só se pede com esse valor da opção; sem ele, o que vier nesse campo não conta;
  - `texto`: o nome bordado, limpo, com no máximo o `max` da personalização do produto (22 por omissão, 40 no
    máximo); obrigatório quando a personalização o é. Com `personalizacao.seOpcao` (`["enfeites", 4]`) só se pede com esse valor;
  - `data`: a data do batismo (`AAAA-MM-DD`), só nas peças que a pedem;
  - `notas`: até 300 caracteres.
- O erro volta com a frase das regras e o `campo` (por exemplo «Escolha o tecido.», `campo: "tecido"`).

As regras do resto:
- `zona`: um dos ids de `entrega.zonas`. Com portes `null`, 400 «Para este país os portes são sob consulta…».
- `pagamento`: um dos ids de `loja.pagamentos`.
- `cliente`:
  - `nome`: obrigatório, até 120 caracteres;
  - `email`: válido;
  - `telefone`: 9 a 15 algarismos (aceita `+` e espaços);
  - `nif`: opcional, com o algarismo de controlo certo;
  - `morada` (até 200 caracteres), `codigoPostal` e `localidade` (até 80): obrigatórios. O código postal aceita
    `2735000`, `2735 000` e `2735-000`, e grava-se `2735-000`.

**As contas** (em cêntimos), com as regras do site:
- `unitario` e `total = unitario × qtd` de cada linha, vindos de `linhaDoCarrinho`;
- `portes` = `portesDe(loja, zona, linhas, produtos)`: 6 € ou 8,50 € se houver uma peça volumosa (os valores do
  `loja.json` publicado);
- `total` = Σ `total` das linhas + `portes`.

O `total_cents` que o site mostrou serve só para comparar. Se o Worker chegar a outro, responde 409:
`{ erro: 'Os preços mudaram entretanto. Confirme o total e carregue outra vez em «Encomendar e pagar».' }`.

Recusas: 400 com `{ erro, campo? }`, frases em português de Portugal, para o site mostrar tal e qual junto do campo ou
da linha do carrinho. Sem `STRIPE_SECRET_KEY`: 503 `{ erro: 'O pagamento no site ainda não está ligado.' }`.

**Resposta (200):** `{ "encomenda": "MA-20261210-7K2Q9M", "chave": "…", "url": "https://checkout.stripe.com/…", "total_cents": 4500 }`.
- O site segue para o `url`.
- A Stripe volta para `SITE_URL/obrigado/?e=<id>&c=<chave>&s={CHECKOUT_SESSION_ID}` quando corre bem, e para
  `SITE_URL/finalizar/?cancelado=<id>&c=<chave>` quando a pessoa cancela.

**A sessão da Stripe** (`POST /v1/checkout/sessions`):
- `mode: payment`, `locale: pt`, `payment_method_types: [o meio escolhido]`, `customer_email`;
- `client_reference_id` e `metadata.encomenda` = o id;
- `expires_at` = agora + 31 min (os 30 da sessão e 1 de margem);
- uma linha por linha do carrinho: o nome do produto, a quantidade e o preço da unidade. As escolhas vão na
  `description` («Musselina azul · «Matilde»»);
- os portes numa linha à parte («Portes (CTT)»), quando são mais de 0.

O webhook só aceita sessões que foram abertas por este Worker: vê o índice `session:` e o `metadata`.

**`POST /encomenda/desistir` `{ "e": "<id>", "c": "<chave>" }`**:
- fecha a página da Stripe (`/expire`) e passa a encomenda pendente a `expirou`, sem emails;
- se a sessão já estiver completa (pagou nesse instante, ou o Multibanco já tem referência), não mexe em nada e
  responde `{ estado, feita: true, s }`;
- sem a chave certa, 404.

O site espera por esta resposta antes de abrir outra encomenda e diz o que aconteceu onde a pessoa está: no topo, ou por
cima do botão de pagar. Sem resposta (ou com `pendente`), diz que não conseguiu ver se o pagamento ficou feito e tenta outra
vez ao pagar. A prova, no browser: `node scripts/testar-voltar.mjs`.

**CORS e travão:**
- CORS só para as origens de `ALLOWED_ORIGINS`: o site a sério no Worker `mimarte-encomendas`, e o site de ensaio local
  no `--env ensaio`.
- `OPTIONS` responde às rotas públicas.
- No `/checkout`, um travão de pedidos por minuto por IP (rate limit binding, os valores da Chama & Calma).

## 3. O que o site lê: `GET /encomenda?e=<id>&c=<chave>` ou `?s=<sessão Stripe>`

Só o que a pessoa já sabe. Não leva email, telefone, morada, NIF nem notas. Sem a chave certa, 404.

```json
{ "encomenda": "MA-20261210-7K2Q9M", "estado": "paga", "zona": "pt", "pagamento": "mbway",
  "linhas": [{ "slug": "manta-de-bebe", "nome": "Manta de bebé", "qtd": 1, "total_cents": 3900, "resumo": ["Tecido: Musselina azul", "Nome: Matilde"] }],
  "subtotal_cents": 3900, "portes_cents": 600, "total_cents": 4500, "cliente": { "nome": "Ana" } }
```

- `cliente.nome` é só o primeiro nome.
- Uma encomenda `pendente` à espera do Multibanco leva também
  `"multibanco": { "entidade": "12345", "referencia": "123 456 789", "validade": 1800600000 }`. Vem da encomenda ou, se
  o webhook ainda não chegou, do PaymentIntent da sessão.

## 4. Onde fica a encomenda

Como na Chama & Calma (§4 de lá):
- a verdade é um objeto durável por encomenda, na jurisdição da UE, com escritas que conferem a `versao`;
- `order:<id>` no KV `ORDERS` é a cópia, com os metadados que fazem a lista do painel;
- `session:` e `pi:` são os índices, e `evt:` guarda os eventos já tratados.

Os ids são `MA-AAAAMMDD-XXXXXX` e a chave tem 20 caracteres. Ambos usam o alfabeto
`23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (sem 0, 1, I nem O).

```json
{
  "v": 1, "encomenda": "MA-20261210-7K2Q9M", "chave": "…", "estado": "pendente",
  "zona": "pt", "pagamento": "mbway",
  "linhas": [{ "slug": "manta-de-bebe", "nome": "Manta de bebé", "qtd": 1,
               "escolha": { "opcoes": { "tamanho": 0 }, "tecido": "musselina-azul-po", "detalhes": "combinar", "linha": "",
                            "laco": "", "renda": "", "texto": "Matilde", "data": "", "notas": "" },
               "resumo": ["Tecido: Musselina azul", "Nome: Matilde"],
               "unitario_cents": 3900, "total_cents": 3900 }],
  "subtotal_cents": 3900, "portes_cents": 600, "total_cents": 4500,
  "cliente": { "nome": "…", "email": "…", "telefone": "…", "nif": "…", "morada": "…", "codigoPostal": "…", "localidade": "…" },
  "stripe": { "session_id": "cs_…", "payment_intent": "pi_…", "metodo": "mb_way", "pago_em": "…" },
  "historico": [{ "em": "…", "estado": "pendente", "por": "site" }],
  "notas_painel": [], "avisos": {}, "criada_em": "…", "actualizada_em": "…", "versao": 1
}
```

Cada linha guarda o `slug`, o `nome`, a `qtd`, a `escolha` tal como veio do carrinho, o `resumo` que as regras
escreveram («Tecido: …», «Nome: …», «Data: …»; as observações do cliente não entram no `resumo`, ficam só em `escolha.notas`), o `unitario_cents` e o `total_cents`. Assim a encomenda
continua a ler-se mesmo que as listas do catálogo mudem depois.

Os estados:

| estado | quem o põe | quando |
|---|---|---|
| `pendente` | Worker | a sessão da Stripe abriu (com o Multibanco, até a referência ser paga) |
| `paga` | webhook (ou o painel) | o pagamento entrou |
| `enviada` | painel | seguiu pelos CTT; a nota pode levar o registo |
| `anulada` | painel | a loja anulou |
| `reembolsada` | webhook | a Stripe devolveu o dinheiro |
| `falhou` / `expirou` | webhook (ou o desistir) | o pagamento falhou, ou a página fechou sem pagar |

Não há `pronta` nem `entregue`: a mim'arte só envia pelos CTT, e `enviada` é o último estado normal.

Cada mudança junta uma linha ao `historico`: `por` diz `site`, `stripe`, `cliente` ou o email de quem marcou no painel,
e pode levar uma `nota`.

`avisos` guarda o resultado de cada email (`{ em, cliente, loja }`). Enquanto o webhook manda um, a encomenda leva por
uns segundos `avisando: { <aviso>: "<quando>" }`, a reserva que impede duas entregas da Stripe ao mesmo tempo de mandar o
mesmo email duas vezes; o painel ignora-a.

O painel só pode pedir estas transições (o Worker recusa as outras com 409):
- `pendente` → `paga` ou `anulada`;
- `paga` → `enviada` ou `anulada`;
- `enviada` → `anulada`;
- `falhou` ou `expirou` → `paga` ou `anulada`.

`anulada` e `reembolsada` são finais. As outras regras são as da Chama & Calma:
- um pagamento atrasado nunca rebaixa um estado;
- um pagamento numa encomenda anulada não a põe paga: avisa só a loja;
- anular uma pendente fecha a página da Stripe, ou cancela a referência Multibanco.

## 5. O que o painel usa (`Authorization: Bearer <PAINEL_SEGREDO>`; sem ele, 401; sem CORS)

- `GET /painel/saude` → `{ ok, stripe, webhook, email, loja, catalogo }`;
- `GET /painel/encomendas?estado=&desde=&ate=&q=&pagina=` → `{ encomendas: [resumo…], pagina, paginas, total }`.
  - Vêm as mais recentes primeiro.
  - O resumo leva: `encomenda`, `estado`, `zona`, `pagamento`, `total_cents`, `cliente.nome`, `cliente.telefone`,
    `criada_em`, `actualizada_em`, `linhas: [{ nome, qtd, slug? }]` e `linhas_a_mais`. O `slug` é o da peça, e falta
    nas encomendas de antes de 25 dez 2026.
  - O `q` procura no id, no nome, no email e no telefone, sem acentos nem maiúsculas.
- `GET /painel/encomendas/<id>` → a encomenda inteira;
- `GET /painel/exportar?cursor=` → `{ encomendas: [inteiras…], cursor }`: todas, para o ficheiro que a loja descarrega no painel;
  - Vêm 40 de cada vez, pela ordem do número, cada uma como está nesse momento. Pede-se outra vez com o `cursor` que veio,
    até ele vir `null`.
  - Se uma não se conseguir ler, falha o pedido inteiro: não sai um ficheiro com encomendas a menos.
  - A lista do KV atrasa-se até um minuto, e uma encomenda acabada de fazer pode ainda não vir.
- `POST /painel/encomendas/<id>/estado` `{ estado, nota?, por, avisar? }` → a encomenda depois de mudar.
  - Manda ao cliente o email que a transição pede (§6). Com `avisar: false`, não manda.
  - Se a encomenda mudou entretanto, responde 409 «A encomenda mudou entretanto: está «…».».
- `POST /painel/encomendas/<id>/nota` `{ texto, por }`;
- `POST /painel/encomendas/<id>/reembolso` `{ por }`: pede o reembolso à Stripe. O estado muda no webhook.
  - Se a Stripe recusar, responde 409 com a razão, e pode pedir-se outra vez.
  - Um reembolso que falha depois de pedido (`refund.failed`: o banco recusou-o, ou o saldo não chegou) não muda o
    estado. Fica em `stripe.reembolsos_falhados` (`[{ id, valor_cents, em, razao }]`) e no histórico, avisa a loja, e o
    `stripe.reembolso` passa a `estado: "failed"`: o painel deixa de o dar como pedido.

## 6. Emails (pela Cloudflare, o binding `EMAIL`)

- **O que levam:** texto e HTML com os mesmos factos, em português de Portugal, curtos, com o logótipo (`LOGO_URL`, um
  PNG: o Outlook não mostra WebP nem SVG) e as cores do site. O tratamento é o do site.
- **Ao cliente:**
  - «Encomenda paga»: as peças com as escolhas (o `resumo`), o total, os portes, o prazo de confeção (`loja.prazo`),
    a nota de que as fotografias da peça seguem para aprovar antes do envio, a livre resolução numa frase, sem empurrar a
    desistência (as peças com nome não têm livre resolução), e «Vendido por <empresa.nome>, NIF <empresa.nif>».
  - «Falta pagar»: a referência Multibanco. Manda-se uma vez, com um travão de emails por endereço.
  - «Enviada», com a nota do registo.
  - «Reembolso feito» e «Encomenda anulada».
- **À loja** (`STORE_EMAIL`, o email do backoffice, ou `empresa.email` do catálogo):
  - «Nova encomenda paga»: tudo o que é preciso para a fazer. São as peças com o tecido, o folho, o laço, a renda, a
    cor do bordado, o nome, a data e a nota, e o cliente com o nome, o telefone e o email, a morada e o NIF.
  - Os avisos raros: o pagamento depois de anulada, o reembolso feito, e o que falhou (a loja tem de o devolver de outra
    forma).
- **Endereços:**
  - o remetente é «mim'arte» <`FROM_EMAIL`>, do domínio do site;
  - nos emails ao cliente, o «Responder para» é o email da loja;
  - nos emails à loja, o «Responder para» é o cliente.

## 7. Vars e segredos

**Vars:**
- `SITE_URL`: o do site; no de ensaio, o endereço local do site de ensaio.
- `ALLOWED_ORIGINS`.
- `LOGO_URL`.
- `FROM_EMAIL`: `encomendas@` mais o domínio do site.
- `STRIPE_API_VERSION`: a da Chama & Calma.

**Segredos:** `STRIPE_SECRET_KEY` (uma chave restrita), `STRIPE_WEBHOOK_SECRET`, `PAINEL_SEGREDO` e `STORE_EMAIL` (o
email do backoffice: nunca vai para o `wrangler.toml`, porque o repositório é público). No Worker de ensaio há ainda
`CATALOGO_URL`, também um segredo (o endereço de um catálogo de ensaio que a Cloudflare consiga ler). Nunca ficam no
repositório: passam pelo stdin a partir de ficheiros em `_cliente/segredos/`. O Worker de ensaio tem o seu próprio
`PAINEL_SEGREDO`, diferente do do Worker a sério (`PAINEL_SEGREDO_ENSAIO` para o painel e as ferramentas de ensaio).

**Eventos do webhook:** os 7 da Chama & Calma, que são `checkout.session.completed`,
`checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`,
`payment_intent.requires_action`, `charge.refunded` e `refund.failed`.
