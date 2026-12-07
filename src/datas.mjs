// AS DATAS DO SITEMAP (o <lastmod> de cada página): a do último commit que mexeu no que faz a página — os ficheiros
// dela (o `fontes` de cada página, em src/paginas.mjs e src/textos.mjs) e o que entra em todas (COMUM). Vêm do git, e
// não do relógio: com a data da construção, cada publicação dizia «mudou hoje» em todas, e o Google deixa de ler uma
// data que mente. Os ?v= da folha de estilos e do código não contam: não mudam o que a página diz.
//
// Sem a história, as páginas ficam SEM data (mais vale nenhuma do que uma falsa):
//   · uma pasta que não é a raiz de um repositório (a cópia do site no ensaio do painel não é um repositório);
//   · um checkout raso: com o fetch-depth 1 do actions/checkout só há um commit, e todas as páginas sairiam com a data
//     dele, sem aviso nenhum. Por isso o publicar.yml faz o checkout com fetch-depth: 0 (e filter: blob:none: a
//     história dos commits e das pastas, sem descarregar as fotografias antigas).
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';

/** O que entra em todas as páginas: o código do gerador (os moldes, as regras), o texto legal do rodapé, as imagens
 *  (os nomes das versões que vão nas páginas) e os dados da loja (as redes, o WhatsApp, o prazo). */
export const COMUM = Object.freeze(['src/', 'legal-comum/', 'scripts/imagens.py', 'scripts/folhos.py', 'content/loja.json']);

/** Os commits do repositório em `raiz`: [{ data (ISO 8601 com a hora e o fuso), ficheiros }]. Sem a história inteira,
 *  `commits` é null e `porque` diz porquê (`raso` quando é o checkout que a cortou). */
export function historia(raiz) {
  const git = (...args) => execFileSync('git', ['-C', raiz, '-c', 'core.quotePath=false', ...args],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 }).trim();
  let topo;
  try { topo = git('rev-parse', '--show-toplevel'); } catch { return { commits: null, porque: 'a pasta não é um repositório git' }; }
  if (realpathSync(topo) !== realpathSync(raiz)) return { commits: null, porque: 'a pasta não é a raiz do repositório' };
  try {
    if (git('rev-parse', '--is-shallow-repository') !== 'false') {
      return { commits: null, raso: true, porque: 'o checkout é raso: falta o fetch-depth: 0 no actions/checkout do publicar.yml' };
    }
    // --no-renames: sem comparar o conteúdo dos ficheiros (no checkout sem as fotografias antigas, não as vai buscar)
    const commits = git('log', '--no-renames', '--name-only', '--format=%x00%cI').split('\0').slice(1).map((bloco) => {
      const [data, ...ficheiros] = bloco.split('\n');
      return { data: data.trim(), ficheiros: ficheiros.map((f) => f.trim()).filter(Boolean) };
    });
    return commits.length ? { commits } : { commits: null, porque: 'o repositório ainda não tem commits' };
  } catch (e) {
    return { commits: null, porque: `o git falhou (${String(e.message).split('\n')[0]})` };
  }
}

/** A data do último commit que mexeu nalgum destes caminhos (um caminho que acaba em «/» é uma pasta, com tudo o que
 *  está dentro); '' se nenhum mexeu. Ganha a mais recente, mesmo que a ordem dos commits seja outra. */
export function dataDe(commits, caminhos) {
  const toca = (f) => caminhos.some((c) => (c.endsWith('/') ? f.startsWith(c) : f === c));
  let data = '';
  let quando = -Infinity;
  for (const c of commits) {
    const t = Date.parse(c.data);
    if (t > quando && c.ficheiros.some(toca)) { quando = t; data = c.data; }
  }
  return data;
}
