#!/usr/bin/env node
// Copia a biblioteca para um repositório de cliente: <repo>/legal-comum/ (index.mjs + src/), com um
// ficheiro VERSION, e escreve <repo>/.legal-comum.json com a versão e a data. Não executa nada no repositório.
//
//   node instalar.mjs <pasta-do-repo>
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSAO } from './src/versao.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));

/**
 * Instala (ou actualiza) a cópia num repositório.
 * @param {string} pastaDoRepo
 * @param {{ destino?: string }} [opcoes] a subpasta dentro do repo (por omissão, «legal-comum»)
 * @returns {{ pasta: string, versao: string, ficheiros: string[] }}
 */
export function instalar(pastaDoRepo, { destino = 'legal-comum' } = {}) {
  const repo = resolve(pastaDoRepo);
  if (!existsSync(repo) || !statSync(repo).isDirectory()) throw new Error(`Não é uma pasta: ${repo}`);
  if (repo === AQUI) throw new Error('Não instalo a biblioteca dentro dela própria');
  const pasta = join(repo, destino);
  mkdirSync(pasta, { recursive: true });
  rmSync(join(pasta, 'src'), { recursive: true, force: true });
  cpSync(join(AQUI, 'src'), join(pasta, 'src'), { recursive: true });
  cpSync(join(AQUI, 'index.mjs'), join(pasta, 'index.mjs'));
  writeFileSync(join(pasta, 'VERSION'), `${VERSAO}\n`);
  const ficheiros = ['index.mjs', 'VERSION', ...readdirSync(join(pasta, 'src')).map((f) => `src/${f}`)].sort();
  const manifesto = {
    versao: VERSAO,
    instaladoEm: new Date().toISOString().slice(0, 10),
    origem: AQUI,
    pasta: destino,
    ficheiros,
  };
  writeFileSync(join(repo, '.legal-comum.json'), `${JSON.stringify(manifesto, null, 2)}\n`);
  return { pasta, versao: VERSAO, ficheiros };
}

const souOPrincipal = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (souOPrincipal) {
  const alvo = process.argv[2];
  if (!alvo) {
    process.stderr.write('Uso: node instalar.mjs <pasta-do-repo>\n');
    process.exit(1);
  }
  try {
    const r = instalar(alvo);
    process.stdout.write(`legal-comum v${r.versao} instalada em ${r.pasta} (${r.ficheiros.length} ficheiros; ${basename(resolve(alvo))}/.legal-comum.json escrito)\n`);
  } catch (erro) {
    process.stderr.write(`${erro.message}\n`);
    process.exit(1);
  }
}
