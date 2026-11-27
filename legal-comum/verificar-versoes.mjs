#!/usr/bin/env node
// Lista os repositórios com cópias desactualizadas da biblioteca. Só lê: não executa nada nos repositórios.
// Vê (1) <repo>/.legal-comum.json ou <repo>/legal-comum/VERSION e (2) os marcadores do CLI
// (<!-- legal-comum:<peça> v<versão> -->) nos ficheiros .html/.mjs/.js/.md, até 4 níveis de profundidade.
//
//   node verificar-versoes.mjs [raiz=/Users/renatovalente/Websites]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { VERSAO } from './src/versao.mjs';

const RAIZ_POR_OMISSAO = '/Users/renatovalente/Websites';
const IGNORAR = new Set(['node_modules', '.git', '.wrangler', '.cache', 'coverage']);
const EXTENSOES = /\.(html?|mjs|js|md)$/i;
const MARCADOR = /<!--\s*legal-comum:([\w-]+)\s+v(\d+\.\d+\.\d+)\s*-->/g;
const TAMANHO_MAXIMO = 2 * 1024 * 1024;

/**
 * Compara duas versões «x.y.z»: negativo se a < b, 0 se iguais, positivo se a > b.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function compararVersoes(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

function* ficheiros(pasta, profundidade) {
  if (profundidade < 0) return;
  let entradas;
  try {
    entradas = readdirSync(pasta, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entradas) {
    if (IGNORAR.has(e.name)) continue;
    const caminho = join(pasta, e.name);
    if (e.isDirectory()) yield* ficheiros(caminho, profundidade - 1);
    else if (e.isFile() && EXTENSOES.test(e.name)) yield caminho;
  }
}

/**
 * O estado de um repositório.
 * @param {string} repo
 * @returns {{ repo: string, copia: string|null, pecas: { peca: string, versao: string, ficheiro: string }[], desactualizado: boolean, estado: string }}
 */
export function verificarRepositorio(repo) {
  let copia = null;
  const manifesto = join(repo, '.legal-comum.json');
  const versionFicheiro = join(repo, 'legal-comum', 'VERSION');
  if (existsSync(manifesto)) {
    try {
      copia = JSON.parse(readFileSync(manifesto, 'utf8')).versao || null;
    } catch {
      copia = 'ilegível';
    }
  } else if (existsSync(versionFicheiro)) {
    copia = readFileSync(versionFicheiro, 'utf8').trim();
  }
  const pecas = [];
  for (const f of ficheiros(repo, 4)) {
    let tamanho;
    try {
      tamanho = statSync(f).size;
    } catch {
      continue;
    }
    if (tamanho > TAMANHO_MAXIMO) continue;
    const texto = readFileSync(f, 'utf8');
    for (const m of texto.matchAll(MARCADOR)) pecas.push({ peca: m[1], versao: m[2], ficheiro: f });
  }
  const copiaDesactualizada = copia !== null && (copia === 'ilegível' || compararVersoes(copia, VERSAO) < 0);
  const pecasDesactualizadas = pecas.filter((p) => compararVersoes(p.versao, VERSAO) < 0);
  const desactualizado = copiaDesactualizada || pecasDesactualizadas.length > 0;
  let estado;
  if (copia === null && !pecas.length) estado = 'sem cópia';
  else if (!desactualizado) estado = 'actualizado';
  else {
    const partes = [];
    if (copiaDesactualizada) partes.push(`cópia v${copia}`);
    if (pecasDesactualizadas.length) {
      const versoes = [...new Set(pecasDesactualizadas.map((p) => `v${p.versao}`))].join(', ');
      partes.push(`${pecasDesactualizadas.length} marcador(es) ${versoes}`);
    }
    estado = `desactualizado: ${partes.join('; ')}`;
  }
  return { repo, copia, pecas, desactualizado, estado };
}

/**
 * Verifica todos os repositórios (pastas de 1.º nível) de uma raiz.
 * @param {string} [raiz]
 * @returns {ReturnType<typeof verificarRepositorio>[]}
 */
export function verificarTodos(raiz = RAIZ_POR_OMISSAO) {
  const base = resolve(raiz);
  return readdirSync(base, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !e.name.startsWith('_'))
    .map((e) => verificarRepositorio(join(base, e.name)))
    .sort((a, b) => a.repo.localeCompare(b.repo));
}

const souOPrincipal = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (souOPrincipal) {
  const raiz = process.argv[2] || RAIZ_POR_OMISSAO;
  const resultados = verificarTodos(raiz);
  const comCopia = resultados.filter((r) => r.estado !== 'sem cópia');
  process.stdout.write(`legal-comum v${VERSAO} — ${raiz}\n\n`);
  if (!comCopia.length) process.stdout.write('Nenhum repositório tem cópia nem marcadores.\n');
  for (const r of comCopia) process.stdout.write(`${r.estado.padEnd(44)} ${r.repo}\n`);
  const desactualizados = comCopia.filter((r) => r.desactualizado);
  process.stdout.write(`\n${desactualizados.length} desactualizado(s), ${comCopia.length - desactualizados.length} actualizado(s), ${resultados.length - comCopia.length} sem cópia.\n`);
  process.exit(desactualizados.length ? 1 : 0);
}
