# legal-comum

As peças legais que os sites de clientes do Renato têm em comum, escritas uma vez e usadas por todos: o botão do Livro de Reclamações, a lista dos centros de arbitragem, a nota do custo das chamadas, as frases da garantia, os destinatários da política de privacidade, as guardas de publicação (identificação, promoções, fichas de produto), a fachada do mapa e os textos da encomenda à distância.

ESM, Node ≥ 18, sem dependências. Testes com `node --test` (`npm test`). Textos em português de Portugal.

Base: [Plano de correcções dos sites](../../reports/Plano%20de%20correcções%20dos%20sites.md) (grupo 1 e a adenda de 22 out 2026), as correcções P1–P13 da [Auditoria legal dos sites dos clientes](../../reports/Auditoria%20legal%20dos%20sites%20dos%20clientes.md) e as listas A–D de [Obrigações legais de sites e multas](../../reports/Obrigações%20legais%20de%20sites%20e%20multas.md). Não sou advogado: o que está aqui é a leitura dos diplomas citados; o que não se confirmou está marcado «verificar» na última secção.

## Como se usa

**Num gerador Node** (gerar.mjs, paginas.mjs, layout.mjs…): instala a cópia no repositório e importa dela.

```sh
node /Users/renatovalente/Websites/_ferramentas/legal-comum/instalar.mjs /Users/renatovalente/Websites/mimices
```

Isto copia `index.mjs` e `src/` para `<repo>/legal-comum/`, escreve `<repo>/legal-comum/VERSION` e `<repo>/.legal-comum.json` (versão, data, ficheiros). Não executa nada no repositório. Depois, nos scripts:

```js
import { livroReclamacoes, livroCss, ralHtml, telefoneHtml, verificarIdentificacao } from '../legal-comum/index.mjs';

const rodape = `
  ${livroReclamacoes({ classe: 'rodape__livro' })}
  ${telefoneHtml(site.telefone, { frase: 'com-a' })}
`;
const css = livroCss('rodape__livro', { cor: '#1d1d1f', fundo: '#f5c518' }); // lança erro se o contraste for < 4,5:1
verificarIdentificacao(site.empresa, { modo: 'bloquear', ecra: 'Definições › Empresa' }); // pára a publicação se faltar algo
```

**Num site estático** (HTML à mão): o CLI imprime cada peça entre marcadores, para colar e, mais tarde, sincronizar.

```sh
node cli.mjs lista
node cli.mjs livro
node cli.mjs livro-css
node cli.mjs ral --json '{"ambito":"local","concelhos":["Porto"]}'
node cli.mjs telefone --json '{"numero":"912 345 678","frase":"com-a"}'
node cli.mjs cookies --json '{"src":"https://www.google.com/maps/embed?pb=…","titulo":"Onde estamos"}'
node cli.mjs privacidade --ficheiro privacidade.json
```

Cada saída vem assim: `<!-- legal-comum:ral v<versão> --> … <!-- /legal-comum:ral -->` (o número da versão da biblioteca; aqui sem número, para o `verificar-versoes.mjs` não tomar o exemplo por um marcador desatualizado nas cópias que levam este README).

**Ver o que está desactualizado**, nas cópias e nos marcadores (só lê; código de saída 1 se houver desactualizados):

```sh
node verificar-versoes.mjs            # percorre /Users/renatovalente/Websites
node verificar-versoes.mjs /outra/raiz
```

## As peças

### 1. Livro de Reclamações — `src/livro.mjs`

| | |
|---|---|
| **O que é lei** | DL 156/2005, art. 5.º-B, n.º 2 (DL 74/2017): divulgar no sítio na Internet, «em local visível e de forma destacada», o acesso à plataforma; Portaria 201-A/2017, art. 11.º. Falta grave: micro 1 700–3 000 €, ENI 650–1 500 €, depois de advertência de 90 dias. |
| **O que é só a forma segura** | O ícone, o rodapé e a repetição nos Contactos vêm do *Manual de utilização do ícone* da DGC (entendimento da DGC, não norma): ícone «preferencialmente», nas cores vermelho, azul, branco ou preto, com contraste face ao fundo, na página inicial (cabeçalho ou rodapé), ligado a `https://www.livroreclamacoes.pt/inicio`, nunca tapado. Não dizer ao cliente que o ícone ou o rodapé são obrigatórios. |
| **O ícone** | É um **símbolo genérico de livro**, desenhado aqui. O manual da DGC (`amt-autoridade.pt/media/2053/manual_utilizacao_icone_lre.pdf`, descarregado a 22 out 2026) descreve o ícone oficial (Pantone 2925 azul, 1805 vermelho, Myriad Pro Semibold) mas remete-o para um «anexo 1» que não vem no PDF; as únicas imagens do ficheiro são os logótipos da DGC e da República. A lei não exige o ícone, só o acesso «visível e destacado». |
| **A conta** | É do cliente: regista-se em livroreclamacoes.pt com o NIF e a senha das Finanças; sem conta, a reclamação não chega a ninguém. Resposta em 15 dias úteis. |

API:

- `livroReclamacoes({ variante = 'botao' | 'texto', texto = 'Livro de Reclamações', classe, href = LIVRO_URL, cor, icone, lingua = 'pt' })` → `<a … target="_blank" rel="noopener" lang="pt">` com o ícone SVG inline e um texto só para leitores de ecrã «(abre numa nova janela)». `cor` é um dos quatro presets do manual (`vermelho`, `azul`, `preto`, `branco`) e acrescenta a classe `<classe>--<cor>`.
- `livroCss(classe = 'lr-botao', { cor, fundo, contorno })` → CSS do botão: toque ≥ 44 px, letra ≥ 14 px, foco visível, as quatro classes dos presets, a ligação simples `.lr-texto` e `.lr-sr`. **Lança erro se o par letra/fundo não chegar a 4,5:1.** Sem estilos inline (passa numa CSP apertada).
- `contraste(hexA, hexB)` → rácio WCAG; `CORES_LIVRO`; `iconeLivro()`; `LIVRO_URL`.
- O preset `azul` é `#005a9c`, mais escuro do que o Pantone 2925 (≈ `#009ade`), porque esse só dá 3,2:1 com letra branca.

### 2. Centros de arbitragem (RAL) — `src/ral.mjs`

| | |
|---|---|
| **O que é lei** | Lei 144/2015, art. 18.º: informar o consumidor das entidades RAL, «de forma clara, compreensível e facilmente acessível» no sítio e nos contratos (leve). Lei 24/96, art. 14.º, n.º 2: até 5 000 €, a arbitragem ou mediação é obrigatória para o fornecedor se o consumidor a escolher. Competência: domicílio do consumidor ou local da contratação (Regulamento Harmonizado dos centros, art. 6.º, desde 1 jan 2026). |
| **Nunca** | «aderimos» (a vinculação vem da lei) e a plataforma ODR europeia, revogada a 20 jul 2025 (Regulamento (UE) 2024/3228). Há testes que o garantem. |
| **Onde** | Página de litígios ou termos, ligada do rodapé (a lei não impõe o rodapé). |

Os 12 da lista da DGC («Lista de contactos», actualizada a 2026-10-16, conferida no Portal do Consumidor a 2026-10-22 — a página é gerada por JavaScript, por isso abriu-se no browser):

| Sigla | Sítio (o da lista da DGC) | Área | Fonte da área |
|---|---|---|---|
| CICAP | cicap.pt | Área Metropolitana do Porto: Arouca, Espinho, Gondomar, Maia, Matosinhos, Oliveira de Azeméis, Paredes, Porto, Póvoa de Varzim, Santa Maria da Feira, Santo Tirso, São João da Madeira, Trofa, Vale de Cambra, Valongo, Vila do Conde, Vila Nova de Gaia | cicap.pt, 22 out 2026 |
| CNIACC | cniacc.pt | Supletivo nacional (delegações em Braga e Viseu) | lista da DGC |
| CACCL | centroarbitragemlisboa.pt | Área Metropolitana de Lisboa (os 18 concelhos da Lei 75/2013; inclui Setúbal, logo Azeitão) | centroarbitragemlisboa.pt, 22 out 2026 |
| CIAB | ciab.pt | Amares, Arcos de Valdevez, Barcelos, Boticas, Braga, Caminha, Chaves, Esposende, Melgaço, Monção, Montalegre, Paredes de Coura, Ponte da Barca, Ponte de Lima, Póvoa de Lanhoso, Ribeira de Pena, Terras de Bouro, Valença, Valpaços, Viana do Castelo, Vieira do Minho, Vila Nova de Cerveira, Vila Pouca de Aguiar, Vila Verde | ciab.pt/abrangencia-territorial/, 22 out 2026 |
| TRIAVE | triave.pt | Amarante, Baião, Cabeceiras de Basto, Castelo de Paiva, Celorico de Basto, Cinfães, Fafe, Felgueiras, Guimarães, Lousada, Marco de Canaveses, Mondim de Basto, Paços de Ferreira, Penafiel, Póvoa de Lanhoso, Póvoa de Varzim, Resende, Santo Tirso, Trofa, Vieira do Minho, Vila do Conde, **Vila Nova de Famalicão**, Vizela | triave.pt/ambito-territorial/, 22 out 2026 |
| CACRC | cacrc.pt | Distrito de Coimbra (Pampilhosa da Serra fora, até se confirmar a ampliação pedida em 2024) | cacrc.pt, 22 out 2026 |
| CIMAAL | consumoalgarve.pt | Algarve (os 16 concelhos do distrito de Faro) | nome do centro; lista da DGC |
| CACC RAM | madeira.gov.pt/cacc | Região Autónoma da Madeira | lista da DGC |
| CIMARA | ocimara.pt | Região Autónoma dos Açores | lista da DGC (o sítio não respondia a 8 out nem a 22 out) |
| CAUAL | arbitragem.grupoautonoma.pt (arbitragem.autonoma.pt redirecciona para aqui) | Lisboa (Universidade Autónoma) — área por confirmar; **não entra no mapa dos concelhos** | lista da DGC |
| CIMPAS (opcional) | cimpas.pt | Seguros | lista da DGC |
| Provedor da APAVT (opcional) | provedor.apavtnet.pt | Viagens e turismo | lista da DGC |

Respostas às dúvidas do plano: **Famalicão é TRIAVE** (está na lista do TRIAVE, não na do CIAB); **Braga e Vila Verde são CIAB**; **Santo Tirso e Trofa estão nas duas listas (CICAP e TRIAVE)**, tal como Póvoa de Lanhoso e Vieira do Minho (CIAB e TRIAVE) e Póvoa de Varzim e Vila do Conde (CICAP e TRIAVE) — `centrosPorConcelho` devolve os dois; **Setúbal/Azeitão é CACCL** (AML); **Grândola, Leiria, Castelo Branco, Ovar e Aveiro são CNIACC** (fora de todas as áreas regionais).

API:

- `ralHtml({ ambito = 'nacional' | 'local', concelhos, centros, extra: ['CIMPAS', 'APAVT'], lingua = 'pt', comCec, textos, classe })` → a frase de enquadramento (`FRASE_RAL`, com as fontes), a lista (os 10 no nacional; no local, o(s) centro(s) da zona + o CNIACC «para quem resida fora da área do centro acima») e a ligação para a lista da DGC. **Um concelho desconhecido lança erro**, em vez de adivinhar. `textos` permite traduzir o enquadramento (Picnic).
- `ralTexto(mesmas opções)` → o mesmo em texto, para emails e PDF.
- `centroPorConcelho(concelho)` → o centro (o primeiro, quando há dois) ou `null`; `centrosPorConcelho(concelho)` → todos; `concelhosConhecidos()`. Aceita «Famalicão», «Gaia», «S. João da Madeira», sem acentos. «Calheta» e «Lagoa» sozinhos dão `null` (existem em duas regiões): usar «Calheta (Madeira)», «Calheta (Açores)», «Lagoa (Algarve)», «Lagoa (Açores)». Para o CNIACC só estão os concelhos que se conferiu estarem fora de todas as áreas regionais; o resto dá `null`.
- `CENTROS`, `CENTROS_SECTORIAIS`, `LISTA_DGC_URL`, `CEC_URL`.

### 3. Nota do custo da chamada — `src/telefone.mjs`

| | |
|---|---|
| **O que é lei** | DL 59/2021, art. 3.º, n.º 3: junto de cada número, «Chamada para rede móvel nacional», «Chamada para a rede fixa nacional» ou «Chamada gratuita» (leve; só linha paga: muito grave). Vale para os botões `tel:`, os emails, o PDF e as outras línguas (A8, P11). |
| **A decisão do Renato** | Os sites usam «Chamada para **a** rede móvel nacional»; a letra da lei não tem o «a». Ele decidiu manter (substância igual, risco quase nulo): `{ frase: 'com-a' }`. Por omissão sai a forma da lei. |

API:

- `tipoDeLinha(numero)` → `'movel'` (9…), `'fixo'` (2…), `'gratuita'` (800…), `'desconhecido'`. Aceita espaços, pontos, hífenes, `+351`, `00351`, `351`.
- `notaChamada(numero, { frase = 'lei' | 'com-a' })` → a frase exacta, ou `null`.
- `telefoneHtml(numero, { texto, classe = 'telefone', classeNota = 'nota-chamada', comIndicativo = true, frase })` → `<a href="tel:+351912345678" class="telefone">+351 912 345 678 <span class="nota-chamada">(Chamada para rede móvel nacional)</span></a>`. Lança erro num número sem nota (707, 760, 808, estrangeiro).
- `telefoneTexto(numero, { comIndicativo, frase })` → `+351 912 345 678 (Chamada para rede móvel nacional)`; `numeroLegivel`, `telefoneHref`, `normalizarNumero`.

### 4. Garantia — `src/garantia.mjs`

| | |
|---|---|
| **O que é lei** | DL 84/2021: 3 anos a contar da entrega (art. 12.º); presunção de 2 anos (art. 13.º); 18 meses nos bens em segunda mão só por acordo prévio, com presunção de 1 ano; 6 meses por cada reparação; a garantia comercial acresce e nunca reduz a legal. DL 57/2008, art. 8.º: apresentar um direito legal como vantagem é prática enganosa (A15). |
| **Frases proibidas** | D21 e P6: «não aceitamos devoluções», «garantia de 1 ano», «fotografias/imagens meramente ilustrativas», «alterar sem aviso prévio» (DL 446/85; DL 24/2014, art. 29.º — muito grave), «oferecemos garantia» / «garantia incluída no preço» (DL 57/2008), «não são falta de conformidade» (DL 84/2021), «dados carecem de confirmação» (LR). |

API: `GARANTIA_BENS`, `GARANTIA_USADOS_18`, `GARANTIA_SERVICOS`, `GARANTIA_COMERCIAL_NOTA`, `VARIACOES_DO_FEITO_A_MAO`, `textoGarantia({ usados, servicos, feitoAMao, comercial })`, `frasesProibidas`, `procurarFrasesProibidas(texto, { frases })` → `[{ frase, indice, contexto }]` (ignora acentos e maiúsculas).

### 5. Privacidade — `src/privacidade.mjs`

| | |
|---|---|
| **O que é lei** | RGPD, arts. 12.º–14.º: responsável, finalidades, destinatários reais (incluindo os terceiros que o site carrega), transferências e a sua base, prazos, direitos, reclamação à CNPD (A11; P10). Art. 28.º: quem mantém o site com acesso aos dados é subcontratante. Art. 12.º, n.º 3: resposta em um mês. Lei 34/2013, art. 31.º: gravações de videovigilância guardadas 30 dias. CIVA, art. 52.º: facturas guardadas 10 anos. Páginas de Facebook/Instagram: co-responsabilidade pelas estatísticas (TJUE, Wirtschaftsakademie C-210/16 e Fashion ID C-40/17; adenda «Page Insights» da Meta). |

API:

- `destinatarios(config)` → `[{ chave, nome, finalidade, pais, transferencia: 'DPF' | 'SCC' | 'UE' | 'verificar', fonte, verificado }]`, a partir de `{ alojamento, dns, email, emailNome, mapas, whatsapp, instagram, facebookPage, envioEmails, pagamentos, analytics, manutencao: { nome, papel }, videovigilancia }`. A mesma entidade sai uma vez com as finalidades juntas (a Google do email e do mapa; a Cloudflare do alojamento e do DNS). Valores fora do catálogo saem como «por indicar» com `transferencia: 'verificar'`.
- `destinatariosHtml(config, { formato = 'tabela' | 'lista' })`.
- `FRASE_FORMULARIO` e `fraseFormularioHtml({ urlPolitica, meses = 12, finalidade })` (B1: frase curta com ligação, sem caixa de consentimento para responder ao pedido). **Opcional:** a lei (RGPD, arts. 12.º e 13.º) pede a informação acessível no momento da recolha, e a ligação «Política de privacidade» no rodapé da mesma página chega; a frase é boa prática. Desde 8 nov 2026 nenhum site a usa (decisão do Renato). Junto de uma caixa de **consentimento** (newsletter, publicar uma opinião), o texto da caixa tem de dizer o que se autoriza.
- `FRASE_FOTOGRAFIAS`, `FRASE_PAGINA_META`, `FRASE_VIDEOVIGILANCIA` / `fraseVideovigilancia({ responsavel, dias = 30 })`, `FRASE_REPOSITORIO_PUBLICO`, `frasesPrivacidade(config)`.
- `DIREITOS`, `direitosHtml({ email })` (um mês; CNPD), `prazos` (pedidos de contacto 12 meses; encomendas 10 anos; registos técnicos 90 dias), `CATALOGO_DESTINATARIOS`.

Estado de verificação dos destinatários (lista do Data Privacy Framework, consultada pela API pública do sítio dataprivacyframework.gov a 22 out 2026; «Active» = certificação UE-EUA activa):

| Entidade | Base | Estado | Fonte |
|---|---|---|---|
| GitHub, Inc. | DPF | **Verificado**: «GitHub», Active | lista DPF, 22 out 2026 |
| Cloudflare, Inc. | DPF | **Verificado**: Active (recertificação em análise, mas activa) | lista DPF, 22 out 2026 |
| Google LLC (Google Ireland Ltd. na UE) | DPF | **Verificado**: Active | lista DPF, 22 out 2026 |
| Meta Platforms, Inc. (Meta Platforms Ireland Ltd., WhatsApp Ireland Ltd. na UE) | DPF | **Verificado**: Active (recertificação em análise) | lista DPF, 22 out 2026 |
| Microsoft Corporation (Microsoft Ireland Operations Ltd. na UE) | DPF | **Verificado**: Active | lista DPF, 22 out 2026 |
| Resend | DPF (+ SCC no DPA) | **Verificado**: Active (recertificação em análise) | lista DPF, 22 out 2026 |
| Stripe, LLC (Stripe Payments Europe, Ltd. na UE) | DPF | **Verificado**: Active | lista DPF, 22 out 2026 |
| Associação DNS.PT, Ifthenpay, SIBS (MB WAY), Plausible | UE | Sem transferência (entidades na UE) | — |
| MEO / SAPO Mail | UE | Sem transferência; **denominação social por confirmar** | — |
| Hostinger International Ltd. | **verificar** | Não consta da lista DPF; sede em Chipre (UE); o centro de dados depende do plano — confirmar no hPanel e no DPA | — |

A tabela gerada nunca escreve «certificado» para quem está em «verificar»: escreve «Por confirmar».

### 6. Guardas de publicação — `src/guardas.mjs`

| | |
|---|---|
| **Identificação** | DL 7/2004, art. 10.º: nome ou firma, morada geográfica (não apartado), email em texto (não só `mailto:`), NIF — «permanentemente em linha, em condições que permitam um acesso fácil e directo» (2 500–50 000 €; ANACOM). CSC, art. 171.º: nas sociedades, tipo, sede, conservatória, matrícula/NIPC e capital (250–1 500 €). **O rodapé não é imposto pela lei** (segunda verificação): é a forma segura; uma página «Informação legal» a dois cliques cumpre. |
| **Promoções** | DL 70/2007, art. 5.º: data de início e duração; preço anterior = o mais baixo dos 30 dias anteriores; art. 5.º-A, n.º 1, al. b): num conjunto, o preço anterior não pode ser a soma dos preços unitários (grave). Saldos e liquidações não passam por aqui: têm declaração prévia no ePortugal (arts. 10.º e 13.º). |
| **Fichas** | Regulamento (UE) 2023/988 (GPSR), art. 19.º: fabricante (nome, morada, email), referência, avisos. DL 43/2011 (brinquedos): idade, avisos a começar por «Atenção», marcação CE (anunciar sem CE é muito grave para quem fabrica). Regulamento (UE) 1007/2011: composição têxtil em %. Regulamento (CE) 1272/2008 (CLP): tipos de perigo e avisos nas misturas (velas, fragrâncias). DL 152-D/2017, art. 13.º: aviso de retoma nos EEE, pilhas, pneus e baterias. DL 138/90 e Lei 24/96, art. 8.º: preço total com IVA; sem «sob consulta» em artigos à venda (D1, P7). |

API (todas devolvem `{ problemas: [{ campo, mensagem, ecra, nivel: 'erro' | 'aviso' }], ok }`; `ok` é falso só com erros; `{ modo: 'bloquear' }` lança um `Error` com todos os problemas; `{ ecra }` — um texto ou um mapa campo → ecrã — entra nas mensagens: «… (corrige em «Definições › Empresa»)»):

- `validarNif(nif)` — 9 dígitos, dígito de controlo do algoritmo português, recusa 000000000 e 123456789 (que passa no algoritmo) e os inícios 0 e 4 (excepto 45).
- `verificarIdentificacao({ nome, formaJuridica: 'eni' | 'lda' | 'unipessoal' | 'sa' | 'sem-actividade', nif, morada: { rua, numero, codigoPostal, localidade } | string, email, telefone, sociedade: { sede, conservatoria, matricula, capital } }, { modo, ecra })`. Recusa «(por indicar)», «a indicar», «—», «exemplo»; Apartado, Caixa Postal, «ao cuidado»; código postal fora de 0000-000. `sem-actividade` é aviso (o site não deve fechar vendas até abrir actividade). Decisão do grupo 4: `avisar` nos sites já no ar, `bloquear` nos novos.
- `verificarPromocao({ precoAntes, precoAgora, inicio, fim, historico: [{ data, preco }], tipo: 'artigo' | 'conjunto', precosUnitarios }, { modo, ecra })` → também `precoMaisBaixo30Dias` e `percentagem` (sobre o preço mais baixo). Sem início: erro. Sem fim: erro. Histórico vazio: aviso «sem prova do preço anterior». Preço anterior acima do mínimo dos 30 dias: erro. Conjunto com soma: erro.
- `verificarProduto(produto, { categoria: 'geral' | 'brinquedo' | 'textil' | 'mistura-clp' | 'eee' | 'pilhas' | 'pneus' | 'baterias', modo, ecra })`, `vendavel(produto, { categoria })`. Um artigo marcado à venda sem preço dá «não vendável: sem preço».

### 7. Cookies e mapa — `src/cookies.mjs`

| | |
|---|---|
| **O que é lei** | Lei 41/2004, art. 5.º: nada se grava nem se lê no aparelho antes do consentimento (ENI 1 500–25 000 €; sociedade 5 000–5 000 000 €; CNPD). Onde o único terceiro é o mapa, a fachada substitui o banner (A12, P9). Retirar tem de ser tão fácil como dar. |

API:

- `fachadaMapa({ src, titulo = 'Mapa', chave = 'mapa-autorizado', textoBotao = 'Carregar o mapa', textoRetirar = 'Deixar de carregar o mapa', altura = 360, texto, classe, id, retirarSempreVisivel, comCss, comJs })` → HTML + CSS + JS inline. O JS: lê a chave ao arrancar (só para honrar uma escolha anterior), **grava `localStorage[chave] = 'sim'` só no clique**, cria o iframe (`loading="lazy"`), mostra o controlo «Deixar de carregar o mapa», que apaga a chave e tira o iframe na hora; expõe `window.legalComum.mapa.retirar()`, `.carregar()` e `.autorizado()`. O controlo de retirar fica escondido enquanto não há nada para retirar (`retirarSempreVisivel: true` deixa-o sempre à vista). Testado com `node:vm` e um DOM mínimo: antes do clique só há uma leitura; nenhuma escrita.
- `fachadaMapaCss()`, `fachadaMapaJs()` para quem prefira os ficheiros à parte.
- `textoSemCookies({ comMapa })` e `textoDefinicoesCookies()` para a política.

### 8. Encomenda à distância — `src/encomenda.mjs`

| | |
|---|---|
| **O que é lei** | DL 7/2004, art. 27.º (passos, arquivo do contrato, línguas, correcção de erros), art. 28.º (termos), art. 29.º (aviso de recepção) e art. 31.º (termos armazenáveis) — 2 500–50 000 €. DL 24/2014, art. 5.º, n.º 4 (o botão tem de dizer sem ambiguidade que encomendar obriga a pagar: «encomenda com obrigação de pagar» ou fórmula equivalente, como «Encomendar e pagar» ou «Pagar agora»; sem isso o consumidor não fica vinculado), art. 6.º (confirmação em suporte duradouro até 5 dias e antes da entrega; o WhatsApp não é suporte duradouro seguro), arts. 10.º–13.º (14 dias, reembolso em 14 dias pelo mesmo meio), art. 17.º, n.º 1 (excepções: só o feito segundo especificações do cliente e o lazer com data marcada; escolher cor, tamanho ou modelo do catálogo não afasta — Möbel Kraft, C-529/19), Anexo, Parte B (formulário). DL 152-D/2017, art. 13.º (retoma). |

API:

- `BOTAO_ENCOMENDA` = «Encomendar e pagar» — fórmula equivalente que as Orientações da Comissão (2021/C 525/01, 4.2.2) aceitam, como «Pagar agora». A literal «com obrigação de pagar» não se usa nos sites (decisão do Renato, 8 nov 2026).
- `COMO_SE_FAZ_A_ENCOMENDA({ canal: 'site' | 'whatsapp' | 'email', pagamentos, linguas, urlTermos, prazoConfirmacao, arquivo })` → `<ol>` com os seis passos.
- `AVISO_RETOMA({ tipos: ['eee', 'pilhas', 'pneus', 'baterias'], como })` → texto; `como` é a frase que diz como se pede a retoma (por omissão «diga-nos ao encomendar», só verdadeira quando o checkout tem onde o dizer; pode ser uma frase ou uma por tipo, v1.1.2).
- `TEXTO_ENCOMENDA_WHATSAPP({ artigos, portes, total, nome, morada, notas })` → começa por «Olá! Quero fazer esta encomenda:» e traz os artigos, os portes, o total com IVA e a entrega (só para os sites que o adoptarem: Pokóto, Mimices, AMMA); a loja responde com o resumo e o cliente confirma por mensagem.
- `CONFIRMACAO_MODELO({ vendedor, numero, data, artigos: [{ nome, referencia, quantidade, preco, livreResolucao, motivoSemLivreResolucao }], portes, total, prazoEntrega, pagamento, garantia, ral, anexos })` → texto com identidade, artigos, total com portes, prazo, pagamento, livre resolução ou a sua ausência, garantia, Livro, RAL e os anexos; `confirmacaoHtml(encomenda)` para email.
- `LIVRE_RESOLUCAO`, `LIVRE_RESOLUCAO_EXCEPCOES`, `SEM_LIVRE_RESOLUCAO_PERSONALIZADO`, `SEM_LIVRE_RESOLUCAO_LAZER`, `FORMULARIO_LIVRE_RESOLUCAO`, `formularioLivreResolucao({ nome, morada, email })`.

## O que é lei e o que é só a forma segura

| Dever | Lugar imposto pela lei? | O que cumpre | A forma segura (a que a biblioteca gera) |
|---|---|---|---|
| Identificação (DL 7/2004, art. 10.º; CSC, art. 171.º) | Não | Página «Contactos»/«Informação legal» a um ou dois cliques, completa, em texto | Rodapé em todas as páginas |
| Livro de Reclamações (DL 156/2005, art. 5.º-B) | **Sim**: «página de entrada … visível e destacada» | Ligação visível na página inicial, não tapada | Ligação discreta com ícone, só no rodapé |
| RAL (Lei 144/2015, art. 18.º) | Não | Página de litígios ou termos, ligada do rodapé | Também no rodapé |
| Custo das chamadas (DL 59/2021, art. 3.º) | Junto de cada número | A nota ao lado de cada número e botão | — |
| Cookies (Lei 41/2004, art. 5.º) | — | Nada antes do «sim»; «Rejeitar» na mesma camada | Fachada no mapa e sem banner onde ele é o único terceiro |

## O que ficou por verificar

- **CAUAL**: a área territorial exacta (a lista da DGC só dá a morada em Lisboa). Não entra no mapa dos concelhos; aparece na lista nacional.
- **CACRC e Pampilhosa da Serra**: a ampliação foi pedida em julho de 2024 com parecer favorável; não se confirmou o despacho. Dá `null`.
- **CIMAAL**: os 16 concelhos vêm do nome («do Algarve») e do distrito de Faro; o sítio não os enumera.
- **CIMARA**: o sítio ocimara.pt não respondia (8 out e 22 out 2026); a ligação é a da lista da DGC.
- **Concelhos em duas áreas** (Santo Tirso, Trofa, Póvoa de Varzim, Vila do Conde no CICAP e no TRIAVE; Póvoa de Lanhoso e Vieira do Minho no CIAB e no TRIAVE): a biblioteca lista os dois; qual prevalece é o Regulamento Harmonizado a dizer (domicílio do consumidor).
- **Hostinger**: base da transferência; **SAPO/MEO**: denominação social.
- **DL 84/2021**: os números dos artigos dos 18 meses por acordo, dos 6 meses por reparação e da garantia comercial (os textos não os citam; só o diploma).
- **DL 24/2014, art. 17.º, n.º 1**: as alíneas exactas das duas excepções (os textos citam só o n.º 1).
- **DL 59/2021**: os números nómadas (30…) e de custo partilhado (808) ficam `desconhecido`; a biblioteca só afirma o que o plano fixou (2…, 9…, 800…).
- **Ícone oficial do Livro**: não se obteve; o da biblioteca é genérico. Se a DGC publicar o vector, substitui-se `iconeLivro()` sem mudar a API.

## Testes

`npm test` corre `node --test test/*.test.mjs`: 72 testes, entre eles NIF válido/inválido (dígito de controlo, 123456789), números de telefone em nove formatos, a frase exacta sem «a», promoções com histórico e a janela dos 30 dias, conjuntos cuja soma é o riscado, a fachada do mapa num DOM simulado (`node:vm`: nenhuma escrita antes do clique, escrita no clique, remoção ao retirar), o CLI com marcadores, a instalação numa pasta temporária (dentro de `test/.tmp`) e o verificador de versões.

## Livro de Reclamações: discreto por omissão (v1.1.0, 22 out 2026)

A pedido do Renato, a peça `livroReclamacoes()` passou a ser **discreta** por omissão: um pequeno ícone de livro e o texto,
com a mesma letra e a mesma cor das outras ligações do rodapé, sem caixa nem fundo (classe `.lr-discreto`). O ícone é o
que a destaca, o que chega para «visível e destacada» (DL 156/2005, art. 5.º-B, n.º 2). Regras: nunca mais pequena nem
mais esbatida (sem `opacity`) do que as ligações vizinhas, e na página de entrada. O botão com caixa continua disponível
com `variante: 'botao'`.

**Só no rodapé** (27 out 2026, a pedido do Renato): não se repete nos contactos nem na página de Contactos. O rodapé
da página inicial já é a «página de entrada» que a lei pede.

**Sem «sem dar justificação» (v1.1.3, 22 nov 2026, a pedido do Renato):** a livre resolução diz o prazo e como se
faz (é o que o DL 24/2014, art. 4.º, n.º 1, al. l), pede), sem frases que empurram o cliente para desistir: nada de
«sem dar justificação», «sem indicar o motivo» nem «basta dizer-nos». O mesmo nos emails das encomendas de cada site.

**Sem «obrigação de pagar» (v1.1.1, 8 nov 2026, a pedido do Renato):** nenhum texto da biblioteca usa a fórmula literal. O botão é «Encomendar e pagar» (ou «Pagar agora» nos sites que já o têm); nas encomendas por WhatsApp ou email, a mensagem leva os artigos, o total com IVA e a forma de pagamento, a loja responde com o resumo e o cliente confirma. É o que o art. 5.º, n.os 3 e 4, do DL 24/2014 pede (reconhecimento expresso da obrigação de pagar), sem a frase feita.

**A grafia nova e o «você» até ao fim (v1.1.4, 1 dez 2026, a revisão do site da Franja Kids):** os textos que vão
para as páginas e para os emails passam à grafia do Acordo Ortográfico, como o resto dos sites: «atualizada»,
«diretamente», «retificação», «afetar», «Proteção de Dados», «receção», «exceção», «elétrico ou eletrónico» e
«Livro de Reclamações Eletrónico» (o nome oficial). A livre resolução dizia «diga-nos… envie… devolve o bem»: agora
«devolva». A Stripe na privacidade deixa de dizer «pagamentos por cartão» (também faz MB WAY, Multibanco, Apple Pay e
Google Pay): «pagamentos online (os dados de pagamento vão diretamente para a Stripe)». O teste `test/grafia.test.mjs`
pára se voltar uma palavra da grafia antiga a um texto (os comentários não contam). Um site que compare frases do
módulo (como o `AVISO_COMUM` da Franja Kids, que procura «aviso de receção») tem de passar à 1.1.4 com a frase nova.

**Duas palavras que tinham escapado (v1.1.5, 1 dez 2026, a revisão do site da ÚNICA):** os prazos da privacidade
diziam «Encomendas e facturas» (agora «faturas») e o aviso da forma jurídica `sem-actividade` dizia «Actividade por
abrir… (sem factura…)» (agora «Atividade… fatura»). O teste da grafia procura agora também «factur» e «activ». Ficam de
fora, de propósito, o valor `'sem-actividade'` da `formaJuridica`, que os sites escrevem na configuração (é um nome do
código: mudá-lo partia-os), e o estado «Active» da lista do Data Privacy Framework, que se cita em inglês. O erro do
teste aponta agora a linha certa do ficheiro (os comentários `/* */` apagavam as mudanças de linha).

