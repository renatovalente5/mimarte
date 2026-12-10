# mimarte-encomendas — o Worker das encomendas da mim'arte

O contrato (as rotas, a forma da encomenda, os estados, os emails, as vars) está em
[`docs/ENCOMENDAS.md`](../../docs/ENCOMENDAS.md) e o desenho em
[`docs/superpowers/specs/2026-12-10-encomendas-design.md`](../../docs/superpowers/specs/2026-12-10-encomendas-design.md).
A base é o Worker da Chama & Calma (`~/Websites/chama-e-calma/worker/encomendas/`), sem códigos de desconto, sem
entrega em mão nem recolha: só pagamento online e envio pelos CTT.

**Publicado** (10 dez 2026), pelo `wrangler.toml` desta pasta (lá está como): o `mimarte-encomendas-ensaio`, com a
Stripe de teste, provado de ponta a ponta; e o `mimarte-encomendas` a sério, ainda SEM as chaves da Stripe (o
`/checkout` dá 503 e o site publicado ainda não tem o `--api`). Os ficheiros:

- `encomenda.js`: os ids (`MA-AAAAMMDD-XXXXXX`) e a chave (20 caracteres), os estados e as transições do painel, a forma
  da encomenda (`criarEncomenda`), ler e gravar com a versão, e as vistas (a pública e a dos metadados do painel).
- `objecto.js`: os objetos duráveis `Encomenda` (a verdade de cada encomenda, na UE, com a cópia no KV `ORDERS`) e
  `Contador` (o travão dos emails «Falta pagar»).
- `catalogo.js`: lê o catálogo publicado (`SITE_URL/assets/dados/catalogo.json`, ou `CATALOGO_URL`) com a cache a 60 s;
  só o `contrato: 1`.
- `http.js`: a resposta JSON e a leitura de um corpo com teto de tamanho.

Sem dependências npm.

## Segredos do painel

O Worker a sério e o de ensaio têm cada um o seu `PAINEL_SEGREDO`, postos pelo stdin. Os ficheiros em `_cliente/segredos/`
(só os nomes aqui): `PAINEL_SEGREDO` (o a sério, que o painel publicado usa) e `PAINEL_SEGREDO_ENSAIO` (só o Worker de
ensaio, o `scripts/painel-ensaio.mjs` do painel e as ferramentas de ensaio da Stripe).

## Testar

```sh
cd ~/Websites/mimarte/worker/encomendas && npm test
```

`node --test`, sem rede: o KV, os objetos e o fetch do catálogo são de faz-de-conta (`test/ajuda.mjs`). O catálogo dos
testes é `test/catalogo.json`: quatro peças do build (uma simples, uma volumosa, uma com opções e suplemento de
personalização, e uma do batismo com data) e uma empresa inventada. O script lista os ficheiros (`test/*.test.mjs`)
porque o Node 22 não aceita a pasta.
