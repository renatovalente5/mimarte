#!/usr/bin/env node
// Imprime o HTML ou o texto de cada peça, para colar nos sites estáticos, sempre entre marcadores
// <!-- legal-comum:<peça> v<versão> --> … <!-- /legal-comum:<peça> --> (para uma futura sincronização).
//
//   node cli.mjs <peça> [--json '{...}'] [--ficheiro opcoes.json] [--sem-marcadores]
//   node cli.mjs lista
import { readFileSync } from 'node:fs';
import { VERSAO } from './src/versao.mjs';
import { esc } from './src/util.mjs';
import { livroReclamacoes, livroCss } from './src/livro.mjs';
import { ralHtml, ralTexto } from './src/ral.mjs';
import { telefoneHtml, telefoneTexto } from './src/telefone.mjs';
import { textoGarantia } from './src/garantia.mjs';
import { destinatariosHtml, direitosHtml, fraseFormularioHtml } from './src/privacidade.mjs';
import { fachadaMapa, textoSemCookies, textoDefinicoesCookies } from './src/cookies.mjs';
import {
  BOTAO_ENCOMENDA,
  COMO_SE_FAZ_A_ENCOMENDA,
  AVISO_RETOMA,
  LIVRE_RESOLUCAO,
  SEM_LIVRE_RESOLUCAO_PERSONALIZADO,
  SEM_LIVRE_RESOLUCAO_LAZER,
  FORMULARIO_LIVRE_RESOLUCAO,
  formularioLivreResolucao,
  confirmacaoHtml,
  TEXTO_ENCOMENDA_WHATSAPP,
} from './src/encomenda.mjs';

const paragrafos = (texto) => texto.split(/\n\n+/).map((p) => `<p>${esc(p)}</p>`).join('\n');

export const PECAS = {
  livro: { descricao: 'O Livro de Reclamações, discreto por omissão: ícone + texto (HTML); opções: variante botao|texto', gerar: (o) => livroReclamacoes(o) },
  'livro-texto': { descricao: 'A ligação simples ao Livro (HTML)', gerar: (o) => livroReclamacoes({ ...o, variante: 'texto' }) },
  'livro-css': { descricao: 'O CSS do botão, dentro de <style>', gerar: (o) => `<style>\n${livroCss(o.classe, o)}\n</style>` },
  ral: { descricao: 'O bloco da resolução alternativa de litígios (HTML); opções: ambito, concelhos, extra, comCec', gerar: (o) => ralHtml(o) },
  'ral-texto': { descricao: 'O mesmo em texto, para emails e PDF', gerar: (o) => ralTexto(o) },
  telefone: { descricao: 'Ligação tel: com a nota legal (HTML); opções: numero, texto, frase', gerar: (o) => telefoneHtml(exigir(o, 'numero'), o) },
  'telefone-texto': { descricao: 'O número com a nota, em texto', gerar: (o) => telefoneTexto(exigir(o, 'numero'), o) },
  garantia: { descricao: 'O texto da garantia (HTML); opções: usados, servicos, feitoAMao, comercial', gerar: (o) => paragrafos(textoGarantia(o)) },
  privacidade: { descricao: 'A tabela dos destinatários (HTML); opções: a configuração do site e formato', gerar: (o) => destinatariosHtml(o, { formato: o.formato || 'tabela' }) },
  direitos: { descricao: 'O bloco dos direitos (HTML); opções: email', gerar: (o) => direitosHtml(o) },
  'frase-formulario': { descricao: 'A frase para junto de cada formulário (HTML); opções: urlPolitica, meses', gerar: (o) => fraseFormularioHtml(o) },
  cookies: { descricao: 'A fachada do mapa (HTML + CSS + JS); opções: src, titulo, chave, altura…', gerar: (o) => fachadaMapa(o) },
  'cookies-texto': { descricao: 'Os textos «sem cookies» e «definições de cookies» (HTML)', gerar: (o) => `<p>${esc(textoSemCookies(o))}</p>\n<p>${esc(textoDefinicoesCookies(o))}</p>` },
  'encomenda-botao': { descricao: 'O texto do botão que fecha a encomenda', gerar: () => esc(BOTAO_ENCOMENDA) },
  'encomenda-passos': { descricao: '«Como se faz a encomenda» (HTML); opções: canal, pagamentos, urlTermos', gerar: (o) => COMO_SE_FAZ_A_ENCOMENDA(o) },
  'encomenda-retoma': { descricao: 'O aviso de retoma (HTML); opções: tipos', gerar: (o) => `<p>${esc(AVISO_RETOMA(o))}</p>` },
  'encomenda-livre-resolucao': {
    descricao: 'A livre resolução (HTML); opções: personalizado, lazer',
    gerar: (o) => [LIVRE_RESOLUCAO, o.personalizado ? SEM_LIVRE_RESOLUCAO_PERSONALIZADO : null, o.lazer ? SEM_LIVRE_RESOLUCAO_LAZER : null].filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join('\n'),
  },
  'encomenda-formulario': { descricao: 'O formulário de livre resolução (HTML <pre>); opções: nome, morada, email', gerar: (o) => `<pre>${esc(o.nome ? formularioLivreResolucao(o) : FORMULARIO_LIVRE_RESOLUCAO)}</pre>` },
  'encomenda-confirmacao': { descricao: 'A confirmação da encomenda (HTML); opções: a encomenda', gerar: (o) => confirmacaoHtml(o) },
  'encomenda-whatsapp': { descricao: 'O texto para o WhatsApp; opções: a encomenda', gerar: (o) => TEXTO_ENCOMENDA_WHATSAPP(o) },
};

function exigir(o, campo) {
  if (o[campo] === undefined) throw new Error(`Falta a opção «${campo}» (passa --json '{"${campo}": …}')`);
  return o[campo];
}

/**
 * Envolve o conteúdo nos marcadores.
 * @param {string} peca
 * @param {string} conteudo
 * @returns {string}
 */
export function comMarcadores(peca, conteudo) {
  return `<!-- legal-comum:${peca} v${VERSAO} -->\n${conteudo}\n<!-- /legal-comum:${peca} -->`;
}

function lerArgumentos(argv) {
  const args = { opcoes: {}, semMarcadores: false };
  const resto = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--sem-marcadores') args.semMarcadores = true;
    else if (a === '--json') args.opcoes = { ...args.opcoes, ...JSON.parse(argv[++i] ?? '{}') };
    else if (a.startsWith('--json=')) args.opcoes = { ...args.opcoes, ...JSON.parse(a.slice(7)) };
    else if (a === '--ficheiro') args.opcoes = { ...args.opcoes, ...JSON.parse(readFileSync(argv[++i], 'utf8')) };
    else if (a.startsWith('--ficheiro=')) args.opcoes = { ...args.opcoes, ...JSON.parse(readFileSync(a.slice(11), 'utf8')) };
    else resto.push(a);
  }
  args.peca = resto[0];
  return args;
}

function ajuda() {
  const linhas = ['Uso: node cli.mjs <peça> [--json \'{...}\'] [--ficheiro opcoes.json] [--sem-marcadores]', '', 'Peças:'];
  for (const [nome, p] of Object.entries(PECAS)) linhas.push(`  ${nome.padEnd(26)} ${p.descricao}`);
  linhas.push('  lista                      esta lista');
  return linhas.join('\n');
}

/**
 * Gera uma peça (para uso programático e para o CLI).
 * @param {string} peca
 * @param {object} [opcoes]
 * @param {{ marcadores?: boolean }} [extra]
 * @returns {string}
 */
export function gerarPeca(peca, opcoes = {}, { marcadores = true } = {}) {
  const p = PECAS[peca];
  if (!p) throw new Error(`Peça desconhecida: ${peca}\n\n${ajuda()}`);
  const conteudo = p.gerar(opcoes);
  return marcadores ? comMarcadores(peca, conteudo) : conteudo;
}

const souOPrincipal = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (souOPrincipal) {
  try {
    const args = lerArgumentos(process.argv.slice(2));
    if (!args.peca || args.peca === 'lista' || args.peca === '--help' || args.peca === '-h') {
      process.stdout.write(`${ajuda()}\n`);
      process.exit(args.peca ? 0 : 1);
    }
    process.stdout.write(`${gerarPeca(args.peca, args.opcoes, { marcadores: !args.semMarcadores })}\n`);
  } catch (erro) {
    process.stderr.write(`${erro.message}\n`);
    process.exit(1);
  }
}
