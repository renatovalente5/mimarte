/* AS REGRAS DA LOJA DA MIM'ARTE, NUM SÓ SÍTIO.
 *
 * Quem as lê: o gerador (src/build.mjs), o carrinho no browser (assets/js/site.js recebe uma cópia em
 * assets/js/regras.mjs) e, quando houver, o Worker dos pagamentos. Por isso é um ES module puro: nenhum
 * import, nada de node:*.
 *
 * O preço de uma linha do carrinho NUNCA vem do browser: refaz-se aqui a partir do produto e da escolha.
 *
 * Um produto (content/produtos/<slug>.json):
 *   nome, categoria, ordem, publicado?, esgotado?, destaque?, preco (euros), volumoso?, frase, nota?, detalhes[]?, fonte, fotos[],
 *   («publicado: false» tira-a do site; «esgotado: true» deixa-a lá, com o preço e «Rotura de stock», sem se poder comprar)
 *   opcoes?: [{ id, nome, varias?, valores: [{ nome, suplemento (euros, pode ser negativo), marcado? }] }]
 *            uma escolha de cada; numa de «várias» (os enfeites da vela), uma ou mais, e somam-se. «marcado» é o valor
 *            que já vem escolhido numa dessas: um que soma ao preço nunca vem (DL 24/2014, art. 28.º)
 *   personalizacao?: { tipo: bordado|gravacao|estampagem|acrilico, incluida, suplemento?, rotulo, max, obrigatoria?,
 *                      data?, seOpcao?: [idDaOpcao, índice] }
 *   escolhas?: ['tecido', 'detalhes', 'linha', 'laco', 'renda']
 *   escolhasSe?: { <escolha>: [idDaOpcao, índice] }   (a cor do laço só se pede com o valor «Laço»; sem isto, sempre)
 *
 * A escolha de uma linha do carrinho:
 *   { opcoes: { <id>: <índice> | [índices] (numa de «várias») }, tecido, detalhes, linha, laco, renda, texto,
 *     data (aaaa-mm-dd), notas }
 *
 * As listas do catálogo (content/catalogo.json: tecidos, detalhes, linhas, lacos, rendas) aceitam
 * «disponivel: false»: a escolha sai do site sem se apagar (um tecido que acabou e pode voltar).
 *
 * O resto do conteúdo, que o painel também edita:
 *   content/inicio.json                 capa { sobretitulo, titulo, texto, foto, legenda }, faixa [], pedidos [slugs],
 *                                       batismo { foto, titulo, texto }, tecidos [ids], citacao { texto, quem }, nos
 *   content/paginas/sobre.json          titulo, frase, descricao, texto, pessoas [{ nome, frase }], fotos [2],
 *                                       valores [{ titulo, texto }] (até 3)
 *   content/paginas/como-encomendar.json titulo, frase, descricao, passos [{ titulo, texto }], perguntas [{ pergunta, resposta }]
 *   loja.bordado                        { letra: ficheiro de media/letras/ ou null (a Comforter), escala: 0,6 a 1,6 }
 *
 * O PAINEL (backoffice.mimartebaby.pt) usa uma cópia byte a byte deste ficheiro: os mesmos problemas, os mesmos
 * MARCADORES, e o ecrã do painel onde cada problema se corrige (ecraDe).
 */

export const FICHEIROS = Object.freeze({
  loja: 'content/loja.json', catalogo: 'content/catalogo.json', fotos: 'content/fotos.json', inicio: 'content/inicio.json',
  sobre: 'content/paginas/sobre.json', como: 'content/paginas/como-encomendar.json',
});
export const PASTAS = Object.freeze({ produtos: 'content/produtos', fotos: 'media/fotos', tecidos: 'media/tecidos', batismo: 'media/batismo', letras: 'media/letras' });
export const LETRA_FICHEIRO = /^[a-z0-9][a-z0-9._-]{0,60}\.(woff2|woff|ttf|otf)$/i;
export const ESCALA_LETRA = Object.freeze([0.6, 1.6]);
export const LIMITES = Object.freeze({ quantidade: [1, 20], notas: 300 });
export const ESCOLHAS = Object.freeze({
  tecido: { lista: 'tecidos', nome: 'Tecido', obrigatoria: true, pedido: 'Escolha o tecido.' },
  detalhes: { lista: 'detalhes', nome: 'Folho e laço', obrigatoria: false, omissao: 'combinar' },
  linha: { lista: 'linhas', nome: 'Cor do bordado', obrigatoria: false, omissao: 'combinar' },
  laco: { lista: 'lacos', nome: 'Cor do laço', obrigatoria: true, pedido: 'Escolha a cor do laço.' },
  renda: { lista: 'rendas', nome: 'Renda', obrigatoria: true, pedido: 'Escolha a renda.' },
});

/* Os marcadores que o texto delas pode levar ({{pagamentos}}…): o src/escrita.mjs troca-os pelos dados da loja.
   Um que não esteja aqui ficava escrito tal e qual na página: pára a publicação, e o painel recusa-o. */
export const MARCADORES = Object.freeze(['pagamentos', 'transportadora', 'antecedencia', 'mensagem']);
/** Os marcadores de um texto que não existem (sem repetidos). */
export function marcadoresDesconhecidos(t) {
  const fora = new Set();
  for (const m of String(t ?? '').matchAll(/\{\{(\w+)\}\}/g)) if (!MARCADORES.includes(m[1])) fora.add(m[1]);
  return [...fora];
}

/* A amostra que o scripts/imagens.py faz de cada ficheiro (o nome é o identificador da escolha):
   media/tecidos/<id>.jpg → «tecido:<id>»; media/batismo/laco-<id>.jpg → «laco:<id>»; media/batismo/<id>.jpg → «renda:<id>». */
export function chaveDeAmostra(pasta, ficheiro) {
  const m = /^(.+)\.jpg$/i.exec(String(ficheiro ?? ''));
  if (!m) return null;
  if (pasta === PASTAS.tecidos) return `tecido:${m[1]}`;
  if (pasta !== PASTAS.batismo) return null;
  return m[1].startsWith('laco-') ? `laco:${m[1].slice(5)}` : `renda:${m[1]}`;
}
/* A amostra que cada lista do catálogo pede (os folhos e laços usam a do tecido com o mesmo identificador). */
const AMOSTRA_DE = Object.freeze({ tecidos: 'tecido', detalhes: 'tecido', lacos: 'laco', rendas: 'renda' });

/* O ecrã do painel onde se corrige cada problema (pelo princípio da chave). */
export const ECRAS = Object.freeze({
  loja: 'Dados da loja', catalogo: 'Categorias', categoria: 'Categorias',
  tecido: 'Tecidos e escolhas', detalhes: 'Tecidos e escolhas', linha: 'Tecidos e escolhas', laco: 'Tecidos e escolhas', renda: 'Tecidos e escolhas',
  inicio: 'Página inicial', sobre: 'Sobre nós', como: 'Como encomendar', produto: 'Peças', foto: 'Peças',
});
export const ecraDe = (chave) => ECRAS[String(chave ?? '').split(':')[0]] ?? '';

/* O QUE A LEI PEDE EM PRODUÇÃO (o --producao do gerador): a identificação de quem vende, os portes confirmados e o
   prazo. Fora de produção, o que falta aparece no site «[por confirmar: …]». O painel usa-o quando o site constrói
   em produção (SITE_PRODUCAO), para não gravar o que pararia a publicação. */
export function problemasDeProducao(loja) {
  const out = [];
  const add = (chave, mensagem) => out.push({ classe: 'bloqueia', chave, mensagem, ecra: ecraDe(chave) });
  const falta = ['nome', 'nif', 'morada', 'email'].filter((k) => !loja?.empresa?.[k]);
  if (falta.length) add('loja:legal', 'Dados da loja: faltam os dados legais (' + falta.join(', ') + ').');
  if (loja?.entrega?.porConfirmar) add('loja:entrega:porConfirmar', 'Dados da loja: os portes têm de estar confirmados.');
  if (!loja?.prazo) add('loja:prazo', 'Dados da loja: falta o prazo de confeção.');
  return out;
}

export const centimos = (v) => Math.round(Number(v) * 100);
const eObjecto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const limpar = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();

export const noSite = (p) => eObjecto(p) && p.publicado !== false;
/** Uma escolha do catálogo (tecido, laço…) que está à venda. */
export const disponivel = (x) => eObjecto(x) && x.disponivel !== false;
/** Em rotura de stock: fica no site, com o preço e a etiqueta, e não se compra (conferirEscolha recusa-a). */
export const esgotado = (p) => eObjecto(p) && p.esgotado === true;
export const compravel = (p) => noSite(p) && typeof p.preco === 'number' && Number.isFinite(p.preco) && p.preco > 0;

/** As opções de um produto, já limpas (suplementos em cêntimos). */
export function opcoesDe(p) {
  return (Array.isArray(p?.opcoes) ? p.opcoes : []).filter((o) => eObjecto(o) && Array.isArray(o.valores) && o.valores.length)
    .map((o) => ({ id: String(o.id), nome: String(o.nome), varias: o.varias === true && o.valores.length > 1, valores: o.valores.map((v) => {
      const suplemento = centimos(v.suplemento || 0);
      return { nome: String(v.nome), suplemento, marcado: v.marcado === true && suplemento <= 0 };
    }) }));
}

/** As opções como vêm ao abrir a peça: { <id>: 0 } (o primeiro valor), ou, numa de «várias», [as que já vêm marcadas]. */
export const opcoesIniciais = (p) => Object.fromEntries(opcoesDe(p).map((o) => [o.id, o.varias ? o.valores.flatMap((v, i) => (v.marcado ? [i] : [])) : 0]));

/** Os valores escolhidos numa opção: [índices], por ordem e sem repetidos; null se não servem (numa de «várias», pelo menos um). */
export function valoresEscolhidos(o, bruto) {
  const lista = o.varias ? (Array.isArray(bruto) ? bruto : []) : [bruto ?? 0];
  const indices = [...new Set(lista.map(Number))].sort((a, b) => a - b);
  return indices.length && indices.every((i) => Number.isInteger(i) && i >= 0 && i < o.valores.length) ? indices : null;
}

/* A condição [idDaOpcao, índice] cumpre-se? Sem condição, ou com uma que aponta para um valor que já não existe, sim: antes
   pedir a mais do que perder o nome ou a cor. */
function comOValor(p, opcoes, condicao) {
  if (!Array.isArray(condicao)) return true;
  const o = opcoesDe(p).find((x) => x.id === condicao[0]);
  return !o?.valores[condicao[1]] || Boolean(valoresEscolhidos(o, opcoes?.[o.id])?.includes(condicao[1]));
}

/** O preço mais baixo (o «desde») e se há variação, em cêntimos. */
export function precoBase(p) {
  if (!compravel(p)) return null;
  let base = centimos(p.preco);
  let varia = false;
  for (const o of opcoesDe(p)) {
    const suplementos = o.valores.map((v) => v.suplemento);
    const min = Math.min(...suplementos);
    if (o.varias) {   // pelo menos um: os que descontam juntam-se todos; sem nenhum desses, o mais barato
      if (suplementos.some((s) => s !== 0)) varia = true;
      base += min < 0 ? suplementos.filter((s) => s < 0).reduce((a, s) => a + s, 0) : min;
      continue;
    }
    if (suplementos.some((s) => s !== suplementos[0])) varia = true;
    base += Math.min(0, min);
  }
  return { base, desde: varia };
}

/** O nome é pedido nesta escolha? (o saquinho só pede o nome com a opção «com o nome bordado») */
export function pedeTexto(p, opcoes = {}) {
  return eObjecto(p?.personalizacao) && comOValor(p, opcoes, p.personalizacao.seOpcao);
}

/** Esta escolha do catálogo (a cor do laço, a renda…) é pedida? (na concha, a cor do laço só com o laço) */
export function pedeEscolha(p, id, opcoes = {}) {
  return Array.isArray(p?.escolhas) && p.escolhas.includes(id) && comOValor(p, opcoes, eObjecto(p.escolhasSe) ? p.escolhasSe[id] : null);
}

const dataLegivel = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };

/**
 * Confere uma escolha e devolve o preço unitário (cêntimos) e o resumo legível.
 * → { ok: true, unitario, resumo: [linhas] } | { ok: false, erro, campo }
 */
export function conferirEscolha(p, escolha = {}, catalogo = {}) {
  if (!compravel(p)) return { ok: false, erro: 'Este produto não se compra no site.', campo: null };
  if (esgotado(p)) return { ok: false, erro: 'Esta peça está em rotura de stock.', campo: null };
  const e = eObjecto(escolha) ? escolha : {};
  let unitario = centimos(p.preco);
  const resumo = [];
  for (const o of opcoesDe(p)) {
    const escolhidos = valoresEscolhidos(o, e.opcoes?.[o.id]);
    if (!escolhidos) return { ok: false, erro: `Escolha ${o.varias ? 'pelo menos ' : ''}uma opção em «${o.nome}».`, campo: o.id };
    for (const i of escolhidos) unitario += o.valores[i].suplemento;
    if (o.valores.length > 1) resumo.push(`${o.nome}: ${escolhidos.map((i) => o.valores[i].nome).join(', ')}`);
  }
  for (const id of Array.isArray(p.escolhas) ? p.escolhas : []) {
    const def = ESCOLHAS[id];
    if (!def || !pedeEscolha(p, id, e.opcoes)) continue;
    const lista = (Array.isArray(catalogo[def.lista]) ? catalogo[def.lista] : []).filter(disponivel);
    let v = String(e[id] ?? '') || def.omissao || '';
    if (id === 'linha' && !(pedeTexto(p, e.opcoes) && limpar(e.texto)) && p.personalizacao?.tipo === 'bordado' && !p.personalizacao?.data) v = '';
    if (!v) { if (def.obrigatoria) return { ok: false, erro: def.pedido, campo: id }; continue; }
    const item = lista.find((x) => x.id === v);
    if (!item) return { ok: false, erro: `${def.nome}: essa escolha não existe.`, campo: id };
    if (v !== 'combinar') resumo.push(`${def.nome}: ${item.nome}`);
  }
  const pers = p.personalizacao;
  if (eObjecto(pers) && pedeTexto(p, e.opcoes)) {
    const t = limpar(e.texto);
    const max = Math.min(Number(pers.max) || 22, 40);
    const obrigatoria = pers.obrigatoria || Array.isArray(pers.seOpcao);
    if (obrigatoria && !t) return { ok: false, erro: `Escreva ${String(pers.rotulo).toLowerCase()}.`, campo: 'texto' };
    if (t.length > max) return { ok: false, erro: `No máximo ${max} letras.`, campo: 'texto' };
    if (t) {
      resumo.push(`${pers.rotulo}: ${t}`);
      if (!pers.incluida && pers.suplemento) unitario += centimos(pers.suplemento);
    }
    if (pers.data) {
      const d = dataLegivel(e.data);
      if (!d) return { ok: false, erro: 'Escolha a data do batismo.', campo: 'data' };
      resumo.push(`Data: ${d}`);
    }
  }
  const notas = limpar(e.notas);
  if (notas.length > LIMITES.notas) return { ok: false, erro: 'A nota é comprida demais.', campo: 'notas' };
  if (notas) resumo.push(`Nota: ${notas}`);
  return { ok: true, unitario, resumo };
}

/** Uma linha do carrinho recalculada: { ok, unitario, total, resumo, qtd } */
export function linhaDoCarrinho(p, linha, catalogo) {
  const q = Number(linha?.qtd);
  if (!Number.isInteger(q) || q < LIMITES.quantidade[0] || q > LIMITES.quantidade[1]) return { ok: false, erro: 'Quantidade inválida.' };
  const r = conferirEscolha(p, linha, catalogo);
  return r.ok ? { ...r, qtd: q, total: r.unitario * q } : r;
}

/** Os portes (cêntimos) de uma zona para estas linhas; null = a combinar por mensagem. */
export function portesDe(loja, zonaId, linhas = [], produtos = {}) {
  const z = (loja?.entrega?.zonas || []).find((x) => x.id === zonaId);
  if (!z || typeof z.portes !== 'number') return null;
  const volume = linhas.some((l) => produtos[l.slug]?.volumoso);
  return centimos(volume && typeof z.portesVolume === 'number' ? z.portesVolume : z.portes);
}

/* ── Problemas do conteúdo (o gerador pára com os que bloqueiam e esconde os produtos que não se podem mostrar;
 *    o painel avisa e o Worker recusa só os problemas NOVOS que bloqueiam) ──
 * `ficheiros` (opcional; o gerador e o painel dão-no) é o que há nas pastas de media/:
 *   { fotos: [nomes de media/fotos/, sem .jpg], amostras: [chaveDeAmostra(…)], letras: [ficheiros de media/letras/] }
 * Com ele confere-se também que cada fotografia usada existe e tem descrição, e que cada escolha à venda tem amostra. */
export function problemas({ loja, catalogo, produtos, fotos, inicio, sobre, como, ficheiros = null }) {
  const lista = [];
  const add = (classe, chave, mensagem) => lista.push({ classe, chave, mensagem, ecra: ecraDe(chave) });
  const naPasta = eObjecto(ficheiros) && Array.isArray(ficheiros.fotos) ? new Set(ficheiros.fotos) : null;
  const temFoto = (f) => typeof f === 'string' && Boolean(fotos?.[f]) && (!naPasta || naPasta.has(f));
  const texto = (v) => typeof v === 'string' && v.trim().length > 0;
  if (!eObjecto(loja) || !loja.nome) add('bloqueia', 'loja', 'Falta o nome da loja.');
  const pt = (loja?.entrega?.zonas || []).find((z) => z?.id === 'pt');
  if (eObjecto(loja) && !(typeof pt?.portes === 'number' && pt.portes >= 0)) add('bloqueia', 'loja:entrega:pt', 'Dados da loja: faltam os portes para Portugal.');
  if (pt && pt.portesVolume != null && !(typeof pt.portesVolume === 'number' && pt.portesVolume >= 0)) add('bloqueia', 'loja:entrega:volume', 'Dados da loja: os portes das peças grandes têm de ser um valor em euros.');
  if (eObjecto(loja) && !texto(loja.entrega?.transportadora)) add('bloqueia', 'loja:entrega:transportadora', 'Dados da loja: falta a transportadora.');
  if (eObjecto(ficheiros)) {
    const letra = loja?.bordado?.letra;
    if (typeof letra === 'string' && LETRA_FICHEIRO.test(letra) && Array.isArray(ficheiros.letras) && !ficheiros.letras.includes(letra)) add('avisa', 'loja:bordado:ficheiro', `Dados da loja: a letra do bordado «${letra}» não está carregada; fica a de origem.`);
    if (naPasta) for (const n of naPasta) if (!texto(fotos?.[n]?.alt)) add('bloqueia', `foto:${n}:alt`, `A fotografia «${n}» não tem descrição.`);
    const amostras = new Set(Array.isArray(ficheiros.amostras) ? ficheiros.amostras : []);
    for (const [id, def] of Object.entries(ESCOLHAS)) {
      const tipo = AMOSTRA_DE[def.lista];
      if (!tipo) continue;   // as cores do bordado não têm amostra
      for (const x of catalogo?.[def.lista] || []) {
        if (!disponivel(x) || x.id === 'combinar' || typeof x.id !== 'string') continue;
        if (!amostras.has(`${tipo}:${x.id}`)) add('bloqueia', `${id}:${x.id}:amostra`, `${def.nome}: «${x.nome || x.id}» não tem amostra.`);
      }
    }
  }
  for (const [doc, obj, nome] of [['inicio', inicio, 'Página inicial'], ['sobre', sobre, 'Sobre nós'], ['como', como, 'Como encomendar']]) {
    const ver = (v, caminho) => {
      if (typeof v === 'string') { for (const m of marcadoresDesconhecidos(v)) add('bloqueia', `${doc}:marcador:${caminho.join('.')}:${m}`, `${nome}: o marcador {{${m}}} não existe.`); }
      else if (Array.isArray(v)) v.forEach((x, i) => ver(x, [...caminho, i]));
      else if (eObjecto(v)) for (const [k, x] of Object.entries(v)) ver(x, [...caminho, k]);
    };
    ver(obj, []);
  }
  if (eObjecto(loja?.bordado)) {
    const { letra, escala } = loja.bordado;
    if (letra != null && !(typeof letra === 'string' && LETRA_FICHEIRO.test(letra))) add('bloqueia', 'loja:bordado:letra', 'A letra do bordado tem de ser um ficheiro .woff2, .woff, .ttf ou .otf.');
    if (escala != null && !(typeof escala === 'number' && escala >= ESCALA_LETRA[0] && escala <= ESCALA_LETRA[1])) add('bloqueia', 'loja:bordado:escala', `O tamanho da letra do bordado vai de ${ESCALA_LETRA[0]} a ${ESCALA_LETRA[1]}.`);
  }
  if (!eObjecto(catalogo) || !Array.isArray(catalogo.categorias)) add('bloqueia', 'catalogo', 'O catálogo não tem categorias.');
  for (const c of catalogo?.categorias || []) {
    if (!texto(c?.nome)) add('bloqueia', `categoria:${c?.id}:nome`, `Uma categoria (${c?.id}) não tem nome.`);
    if (!temFoto(c?.foto)) add('bloqueia', `categoria:${c?.id}:foto`, `A categoria «${c?.nome || c?.id}» não tem fotografia.`);
  }
  for (const id of Object.keys(ESCOLHAS)) {
    const vistos = new Set();
    for (const x of catalogo?.[ESCOLHAS[id].lista] || []) {
      if (!eObjecto(x) || !/^[a-z0-9-]+$/.test(String(x.id || ''))) { add('bloqueia', `${id}:id`, `${ESCOLHAS[id].nome}: uma escolha sem identificador.`); continue; }
      if (vistos.has(x.id)) add('bloqueia', `${id}:${x.id}:repetido`, `${ESCOLHAS[id].nome}: «${x.id}» aparece duas vezes.`);
      vistos.add(x.id);
      if (!texto(x.nome)) add('bloqueia', `${id}:${x.id}:nome`, `${ESCOLHAS[id].nome}: «${x.id}» não tem nome.`);
    }
  }
  if (eObjecto(inicio)) {
    if (!texto(inicio.capa?.titulo)) add('bloqueia', 'inicio:capa:titulo', 'Página inicial: falta o título da capa.');
    if (!temFoto(inicio.capa?.foto)) add('bloqueia', 'inicio:capa:foto', 'Página inicial: falta a fotografia da capa.');
    if (!temFoto(inicio.batismo?.foto)) add('bloqueia', 'inicio:batismo:foto', 'Página inicial: falta a fotografia do batismo.');
    if (!texto(inicio.batismo?.titulo)) add('bloqueia', 'inicio:batismo:titulo', 'Página inicial: falta o título do batismo.');
    for (const s of inicio.pedidos || []) if (!noSite(produtos?.[s])) add('avisa', `inicio:pedidos:${s}`, `Página inicial: «${produtos?.[s]?.nome || s}» está nos mais pedidos, mas não está no site.`);
    const tecidos = new Set((catalogo?.tecidos || []).filter(disponivel).map((t) => t.id));
    for (const t of inicio.tecidos || []) if (!tecidos.has(t)) add('avisa', `inicio:tecidos:${t}`, `Página inicial: o tecido «${t}» não está à venda e não aparece.`);
  }
  if (eObjecto(sobre)) {
    if (!texto(sobre.titulo)) add('bloqueia', 'sobre:titulo', 'Sobre nós: falta o título.');
    for (const f of sobre.fotos || []) if (!temFoto(f)) add('avisa', `sobre:foto:${f}`, `Sobre nós: a fotografia «${f}» não existe e não aparece.`);
  }
  if (eObjecto(como) && !(como.passos || []).length) add('avisa', 'como:passos', 'Como encomendar: não há passos.');
  const cats = new Set((catalogo?.categorias || []).map((c) => c.id));
  for (const [slug, p] of Object.entries(produtos || {})) {
    if (!eObjecto(p)) { add('bloqueia', `produto:${slug}`, `O produto «${slug}» não se lê.`); continue; }
    if (!p.nome) add('neutraliza', `produto:${slug}:nome`, `O produto «${slug}» não tem nome.`);
    if (!cats.has(p.categoria)) add('neutraliza', `produto:${slug}:categoria`, `«${p.nome}» está numa categoria que não existe (${p.categoria}).`);
    if (!compravel(p)) add('neutraliza', `produto:${slug}:preco`, `«${p.nome}» não tem preço.`);
    if (!Array.isArray(p.fotos) || !p.fotos.length) add('neutraliza', `produto:${slug}:fotos`, `«${p.nome}» não tem fotografias.`);
    for (const f of p.fotos || []) if (!temFoto(f)) add('neutraliza', `produto:${slug}:foto`, `«${p.nome}» usa a fotografia «${f}», que não existe.`);
    for (const id of p.escolhas || []) if (!ESCOLHAS[id]) add('bloqueia', `produto:${slug}:escolha`, `«${p.nome}»: a escolha «${id}» não existe.`);
    const b = precoBase(p);
    if (b && b.base <= 0) add('bloqueia', `produto:${slug}:base`, `«${p.nome}»: o preço mais baixo não é positivo.`);
  }
  return lista;
}
