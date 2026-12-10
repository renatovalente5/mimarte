# As encomendas com pagamento da mim'arte — o desenho

Escrito a 10 dez 2026, depois do «Sim, avança» do Renato ao desenho curto. A loja abre em janeiro de 2027.

## Porquê

A Diana e a Tânia fazem por encomenda enxoval de bebé e peças de batismo, com o nome bordado. Hoje o site
mostra as peças, as escolhas e o carrinho, mas o «Finalizar» só abre uma pré-visualização: nada se paga nem
chega a elas. Querem que o cliente pague no site e que elas recebam cada encomenda paga, com tudo o que é
preciso para a fazer: o tecido, o folho, o laço, a renda, o nome, a data do batismo e a nota.

A conta Stripe é da Diana (a conta a sério, ativa a 10 dez 2026, com pagamentos e MB WAY; o Renato é
«Developer»). Para os ensaios há a «Área restrita de Mimarte».

## Objetivos

- O cliente paga o total no «Finalizar», por MB WAY, Multibanco ou cartão (com Apple Pay e Google Pay), na página
  segura da Stripe.
- O preço refaz-se sempre do lado do servidor, com as mesmas regras do site (`src/lib/regras.mjs`). Nunca vem do
  browser.
- Elas recebem um email por cada encomenda paga e veem todas no backoffice, num ecrã «Encomendas».
- O cliente recebe a confirmação por email e um aviso quando a encomenda segue pelos CTT.

## Fora do âmbito

- Pagar envios para fora de Portugal: «Outro país da Europa» continua «sob consulta», por mensagem, como hoje.
- Sinal ou pagamento em duas vezes: paga-se o total na encomenda (o site já o diz).
- Códigos de desconto e descontos de quantidade (a Chama & Calma tem; a mim'arte não pediu).
- Faturação: o NIF fica na encomenda para elas passarem a fatura. O site não a emite.
- Stock: tudo é feito por encomenda.

## Anti-objetivos (falha, mesmo que funcione)

- Cobrar um preço diferente do que o carrinho mostrou sem o dizer ao cliente.
- Perder uma encomenda paga: o pagamento entrou e elas não sabem. A encomenda tem de ficar no backoffice, mesmo que
  o email falhe.
- Ligar os pagamentos a sério antes do lançamento. A lei pede o nome, o NIF, a morada e o email de quem vende, e o
  gerador recusa construir em produção sem eles.
- Empurrar a desistência nos emails (as peças com nome não têm livre resolução; diz-se numa frase, sem destaque).

## Restrições

- O repositório do site é PÚBLICO: nenhum segredo, email pessoal ou preço combinado entra nele. Os segredos ficam
  em `_cliente/segredos/` (fora do git) e passam ao Worker pelo stdin.
- O backoffice (`mimarte-painel`) é PRIVADO e fala com o Worker com um segredo partilhado. Nunca lê o KV
  diretamente.
- Tudo na Cloudflare, como as outras lojas: Worker, KV, objetos duráveis na jurisdição da UE, emails pelo Email
  Sending.
- Ensaios só na «Área restrita de Mimarte» e num Worker de ensaio, com um site de ensaio local. Os emails de ensaio
  vão para a caixa de ensaio, nunca para a da loja.
- Até ao lançamento, o site publicado continua em pré-visualização (sem `--api`): o botão abre a janela de hoje.

## Abordagens

1. **Copiar o sistema da Chama & Calma** (escolhida). O Worker de lá (`chama-e-calma/worker/encomendas/`), a
   página «obrigado» do site e o ecrã «Encomendas» do painel estão no ar com pagamentos a sério desde 8 dez 2026.
   Troca-se a validação e as contas pelas regras da mim'arte, que já foram escritas para um Worker as importar.
   Tira-se o que a mim'arte não usa (códigos, quantidades, entrega em mão e recolha).
2. Links de pagamento da Stripe (Payment Links) sem Worker: não servem, porque cada peça tem escolhas e nome
   próprios e o preço muda com as opções. A encomenda não chegaria ao backoffice.
3. Encomenda por email e pagamento por MB WAY à mão: é o que elas fazem hoje no Instagram. Não é o que pediram.

## O desenho

Três peças, como na Chama & Calma. O contrato entre elas fica em `docs/ENCOMENDAS.md` (público, sem segredos),
adaptado do da Chama & Calma.

### 1. O que o Worker lê

O catálogo que o site já publica para o carrinho, `/assets/dados/catalogo.json`, passa a levar também o que o
Worker e os emails precisam:

- `contrato: 1` (o Worker só lê esta versão; com outra, 503 nas encomendas e a saúde diz porquê);
- `loja: { nome, prazo, pagamentos: ['mbway','multibanco','cartao'], empresa: { nome, nif, email } }`
  (a morada não vai);
- a `entrega` (zonas e portes) e as listas (tecidos, detalhes, linhas, laços, rendas) já lá estão.

O Worker importa `src/lib/regras.mjs` (o wrangler junta-o no pacote) e usa `linhaDoCarrinho` e `portesDe`. Assim as
contas do site, do painel e do Worker são as mesmas.

### 2. `POST /checkout`

```json
{
  "linhas": [{ "slug": "manta-de-bebe", "qtd": 1, "opcoes": { "tamanho": 0 }, "tecido": "musselina-azul",
               "detalhes": "combinar", "linha": "", "laco": "", "renda": "", "texto": "Matilde", "data": "", "notas": "" }],
  "zona": "pt",
  "pagamento": "mbway",
  "cliente": { "nome": "…", "email": "…", "telefone": "…", "nif": "", "morada": "…", "codigoPostal": "…", "localidade": "…" },
  "total_cents": 4500
}
```

- Cada linha confere-se com `linhaDoCarrinho` (o produto tem de estar no site e ter preço; as escolhas têm de
  existir e estar à venda; o nome e a data seguem a personalização). O erro volta com a frase das regras.
- Só a zona `pt` paga no site. Uma zona com portes `null` dá 400 «Para este país os portes são sob consulta…».
- Os portes vêm de `portesDe` (6 € ou 8,50 € se houver uma peça volumosa, segundo o `loja.json` publicado).
- `total = Σ unitário × qtd + portes`. Se não bater com `total_cents`, 409 «Os preços mudaram entretanto…».
- O cliente: nome, email e telemóvel obrigatórios; morada, código postal (`0000-000`, Portugal) e localidade
  obrigatórios; NIF opcional com o algarismo de controlo.
- Abre a sessão da Stripe com o meio escolhido, `locale: pt`, 30 minutos, uma linha por peça (o nome, e as
  escolhas na descrição) e os portes numa linha à parte.
- Responde `{ encomenda, chave, url, total_cents }`; o site segue para o `url`.
- Ids `MA-AAAAMMDD-XXXXXX`. CORS só para o site (e para o site de ensaio no Worker de ensaio). Travão de pedidos por
  IP no `/checkout`. Sem chave da Stripe: 503 «O pagamento no site ainda não está ligado.».

O resto do contrato público é o da Chama & Calma: `GET /encomenda` para a página «obrigado» (sem dados pessoais
além do primeiro nome), `POST /encomenda/desistir`, a referência Multibanco tirada do PaymentIntent, os 6 eventos
do webhook.

### 3. Os estados

| estado | quem o põe | quando |
|---|---|---|
| `pendente` | Worker | a sessão abriu (com o Multibanco, até pagar) |
| `paga` | webhook (ou o painel) | o pagamento entrou |
| `enviada` | painel | seguiu pelos CTT; a nota pode levar o registo |
| `anulada` | painel | a loja anulou |
| `reembolsada` | webhook | a Stripe devolveu o dinheiro |
| `falhou` / `expirou` | webhook (ou o desistir) | o pagamento falhou, ou a página fechou sem pagar |

O painel pode pedir: `pendente` → `paga` ou `anulada`; `paga` → `enviada` ou `anulada`; `enviada` → `anulada`;
`falhou`/`expirou` → `paga` ou `anulada`. Não há `pronta` nem `entregue`: a mim'arte só envia pelos CTT.

### 4. Os emails

Pela Cloudflare (Email Sending), remetente «mim'arte» <encomendas@mimartebaby.pt>. Curtos, em português de
Portugal, com o logótipo e as cores do site. O tratamento é o do site.

- Ao cliente: «Encomenda paga» (as peças com as escolhas, o total, os portes, o prazo de confeção, as fotografias
  para aprovar antes do envio, a livre resolução numa frase, «Vendido por <nome>, NIF <nif>»); «Falta pagar» (a
  referência Multibanco, uma vez, com travão); «Enviada» (com o registo); «Reembolso feito»; «Encomenda anulada».
- À loja (`STORE_EMAIL`, o email do backoffice; ou `empresa.email`): «Nova encomenda paga» com tudo para a fazer:
  cada peça com o tecido, o folho, o laço, a renda, a cor do bordado, o nome, a data e a nota, e o cliente com nome,
  telemóvel, email, morada e NIF. O «Responder para» é o cliente. Mais os avisos raros (pago depois de anulada,
  reembolso).

### 5. O backoffice

O ecrã «Encomendas» do painel da Chama & Calma, adaptado: a lista (as mais recentes primeiro, procurar por nome,
email, telefone ou id, filtrar por estado), a ficha com as escolhas de cada peça como elas as leem, mudar o estado
(«Enviada» com o registo), uma nota, anular e reembolsar. Fala com o Worker por `ENCOMENDAS_URL` e `PAINEL_SEGREDO`.
O painel trata a Diana por «tu».

### 6. O site

- O build aceita `--api=<Worker>` (`<html data-api>`). Com ele, o «Pagar» envia o `POST /checkout` e segue para a
  Stripe; sem ele, fica a pré-visualização de hoje.
- A página «obrigado» lê `GET /encomenda` e mostra a encomenda e, no Multibanco por pagar, a entidade e a
  referência. O carrinho só se esvazia quando a encomenda existe.
- Os erros do Worker aparecem junto do campo ou da linha do carrinho, como os de hoje.

## O que fica para o lançamento (janeiro, com um sim novo do Renato)

- Os dados legais no site (nome, NIF, email; a morada no fim) e o build em produção com `--api`.
- Na conta a sério: a marca, os emails da Stripe em pt-PT sem recibos nem instruções do Multibanco, só MB WAY,
  Multibanco e cartão ligados, a chave restrita e o webhook. Prova sem cobrar, como na Chama & Calma.
- Confirmar com elas o email onde querem receber as encomendas (o do backoffice é um SAPO que quase não usam).

## Decisões minhas (o Renato pode mudar)

- Pagamento do total na encomenda; só Portugal paga no site.
- Sem «pronta» nem «entregue»: o último estado normal é «enviada».
- O destinatário dos emails à loja é um segredo do Worker (`STORE_EMAIL`), mudável quando elas disserem outro.
- O remetente é `encomendas@mimartebaby.pt` (o domínio já está na Cloudflare).

## O que fica para quem constrói

- Os nomes dos ficheiros e a divisão do Worker (seguir a da Chama & Calma).
- As frases exatas dos emails e dos erros, dentro do tratamento do site.
- O travão dos emails «Falta pagar» e do `/checkout` (copiar os valores da Chama & Calma).
