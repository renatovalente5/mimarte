/* AS REGRAS DA LOJA DA MIM'ARTE, NUM SÓ SÍTIO.
 *
 * Quem as lê: o gerador (src/build.mjs), o carrinho no browser (assets/js/site.js recebe uma cópia em
 * assets/js/regras.mjs) e, quando houver, o Worker dos pagamentos. Por isso é um ES module puro: nenhum
 * import, nada de node:*.
 *
 * O preço de uma linha do carrinho NUNCA vem do browser: refaz-se aqui a partir do produto e da escolha.
 *
 * Um produto (content/produtos/<slug>.json):
 *   nome, categoria, ordem, destaque?, preco (euros), volumoso?, frase, nota?, detalhes[]?, fonte, fotos[],
 *   opcoes?: [{ id, nome, valores: [{ nome, suplemento (euros, pode ser negativo) }] }]   (uma escolha de cada)
 *   personalizacao?: { tipo: bordado|gravacao|estampagem, incluida, suplemento?, rotulo, max, obrigatoria?,
 *                      data?, seOpcao?: [idDaOpcao, índice] }
 *   escolhas?: ['tecido', 'detalhes', 'linha', 'laco', 'renda']
 *
 * A escolha de uma linha do carrinho:
 *   { opcoes: { <id>: <índice> }, tecido, detalhes, linha, laco, renda, texto, data (aaaa-mm-dd), notas }
 */

export const FICHEIROS = Object.freeze({ loja: 'content/loja.json', catalogo: 'content/catalogo.json', fotos: 'content/fotos.json' });
export const PASTAS = Object.freeze({ produtos: 'content/produtos', fotos: 'media/fotos' });
export const LIMITES = Object.freeze({ quantidade: [1, 20], notas: 300 });
export const ESCOLHAS = Object.freeze({
  tecido: { lista: 'tecidos', nome: 'Tecido', obrigatoria: true, pedido: 'Escolha o tecido.' },
  detalhes: { lista: 'detalhes', nome: 'Folho e laço', obrigatoria: false, omissao: 'combinar' },
  linha: { lista: 'linhas', nome: 'Cor do bordado', obrigatoria: false, omissao: 'combinar' },
  laco: { lista: 'lacos', nome: 'Cor do laço', obrigatoria: true, pedido: 'Escolha a cor do laço.' },
  renda: { lista: 'rendas', nome: 'Renda', obrigatoria: true, pedido: 'Escolha a renda da toalha.' },
});

export const centimos = (v) => Math.round(Number(v) * 100);
const eObjecto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const limpar = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();

export const noSite = (p) => eObjecto(p) && p.publicado !== false;
export const compravel = (p) => noSite(p) && typeof p.preco === 'number' && Number.isFinite(p.preco) && p.preco > 0;

/** As opções de um produto, já limpas (suplementos em cêntimos). */
export function opcoesDe(p) {
  return (Array.isArray(p?.opcoes) ? p.opcoes : []).filter((o) => eObjecto(o) && Array.isArray(o.valores) && o.valores.length)
    .map((o) => ({ id: String(o.id), nome: String(o.nome), valores: o.valores.map((v) => ({ nome: String(v.nome), suplemento: centimos(v.suplemento || 0) })) }));
}

/** O preço mais baixo (o «desde») e se há variação, em cêntimos. */
export function precoBase(p) {
  if (!compravel(p)) return null;
  let base = centimos(p.preco);
  let varia = false;
  for (const o of opcoesDe(p)) {
    const min = Math.min(...o.valores.map((v) => v.suplemento));
    if (o.valores.some((v) => v.suplemento !== o.valores[0].suplemento)) varia = true;
    base += Math.min(0, min);
  }
  return { base, desde: varia };
}

/** O nome é pedido nesta escolha? (o saquinho só pede o nome com a opção «com o nome bordado») */
export function pedeTexto(p, opcoes = {}) {
  const pers = p?.personalizacao;
  if (!eObjecto(pers)) return false;
  if (Array.isArray(pers.seOpcao)) return Number(opcoes?.[pers.seOpcao[0]] ?? 0) === pers.seOpcao[1];
  return true;
}

const dataLegivel = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; };

/**
 * Confere uma escolha e devolve o preço unitário (cêntimos) e o resumo legível.
 * → { ok: true, unitario, resumo: [linhas] } | { ok: false, erro, campo }
 */
export function conferirEscolha(p, escolha = {}, catalogo = {}) {
  if (!compravel(p)) return { ok: false, erro: 'Este produto não se compra no site.', campo: null };
  const e = eObjecto(escolha) ? escolha : {};
  let unitario = centimos(p.preco);
  const resumo = [];
  for (const o of opcoesDe(p)) {
    const i = Number(e.opcoes?.[o.id] ?? 0);
    if (!Number.isInteger(i) || i < 0 || i >= o.valores.length) return { ok: false, erro: `Escolha uma opção em «${o.nome}».`, campo: o.id };
    unitario += o.valores[i].suplemento;
    if (o.valores.length > 1) resumo.push(`${o.nome}: ${o.valores[i].nome}`);
  }
  for (const id of Array.isArray(p.escolhas) ? p.escolhas : []) {
    const def = ESCOLHAS[id];
    if (!def) continue;
    const lista = Array.isArray(catalogo[def.lista]) ? catalogo[def.lista] : [];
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

/* ── Problemas do conteúdo (o gerador pára com os que bloqueiam e esconde os produtos que não se podem mostrar) ── */
export function problemas({ loja, catalogo, produtos, fotos }) {
  const lista = [];
  const add = (classe, chave, mensagem) => lista.push({ classe, chave, mensagem });
  if (!eObjecto(loja) || !loja.nome) add('bloqueia', 'loja', 'Falta o nome da loja.');
  if (!eObjecto(catalogo) || !Array.isArray(catalogo.categorias)) add('bloqueia', 'catalogo', 'O catálogo não tem categorias.');
  const cats = new Set((catalogo?.categorias || []).map((c) => c.id));
  for (const [slug, p] of Object.entries(produtos || {})) {
    if (!eObjecto(p)) { add('bloqueia', `produto:${slug}`, `O produto «${slug}» não se lê.`); continue; }
    if (!p.nome) add('neutraliza', `produto:${slug}:nome`, `O produto «${slug}» não tem nome.`);
    if (!cats.has(p.categoria)) add('neutraliza', `produto:${slug}:categoria`, `«${p.nome}» está numa categoria que não existe (${p.categoria}).`);
    if (!compravel(p)) add('neutraliza', `produto:${slug}:preco`, `«${p.nome}» não tem preço.`);
    if (!Array.isArray(p.fotos) || !p.fotos.length) add('neutraliza', `produto:${slug}:fotos`, `«${p.nome}» não tem fotografias.`);
    for (const f of p.fotos || []) if (!fotos?.[f]) add('neutraliza', `produto:${slug}:foto`, `«${p.nome}» usa a fotografia «${f}», que não existe.`);
    for (const id of p.escolhas || []) if (!ESCOLHAS[id]) add('bloqueia', `produto:${slug}:escolha`, `«${p.nome}»: a escolha «${id}» não existe.`);
    const b = precoBase(p);
    if (b && b.base <= 0) add('bloqueia', `produto:${slug}:base`, `«${p.nome}»: o preço mais baixo não é positivo.`);
  }
  return lista;
}
