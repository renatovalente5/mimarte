// O texto que elas escrevem no painel (content/inicio.json e content/paginas/*.json), em HTML.
//
// Cada campo é texto simples: parágrafos separados por uma linha em branco, **negrito**, *itálico* e
// [ligações](/loja/) — um endereço do site começa por «/»; um de fora, por «https://». Os marcadores trocam-se
// pelos dados da loja (content/loja.json), para não ficarem escritos em dois sítios:
//   {{pagamentos}}     «MB WAY, Multibanco ou cartão»
//   {{transportadora}} «CTT»
//   {{antecedencia}}   «cerca de dois meses» (o batismo)
//   {{mensagem}}       o endereço das mensagens do Instagram (para uma ligação: «[escreva-nos]({{mensagem}})»)
// A lista dos marcadores é a das regras (MARCADORES, em src/lib/regras.mjs): a mesma que o painel confere; um que não
// esteja lá fica escrito tal e qual (e as regras param a publicação).
// A forma é a mesma do painel (que mostra a pré-visualização com as mesmas regras).
import { esc, url, instagramDM } from './util.mjs';
import { MARCADORES } from './lib/regras.mjs';

const VALORES = {
  pagamentos: (loja) => { const meios = loja.pagamentos?.meios || []; return meios.length > 1 ? `${meios.slice(0, -1).join(', ')} ou ${meios.at(-1)}` : meios[0] || ''; },
  transportadora: (loja) => loja.entrega?.transportadora || '',
  antecedencia: (loja) => loja.batismoAntecedencia || '',
  mensagem: (loja) => instagramDM(loja.instagram),
};
/** O valor de cada marcador de MARCADORES, a partir dos dados da loja. */
export function marcadoresDe(loja) {
  return Object.fromEntries(MARCADORES.map((k) => [k, VALORES[k](loja)]));
}

/** Uma linha em HTML (escapado): **negrito**, *itálico* e [ligações](…). */
export function emLinha(t, marcadores = {}) {
  let h = esc(String(t ?? '').replace(/\{\{(\w+)\}\}/g, (m, k) => (MARCADORES.includes(k) && k in marcadores ? marcadores[k] : m)));
  h = h.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, u) => {
    const externo = /^https?:/.test(u);
    if (!externo && !/^(mailto|tel):/.test(u) && !u.startsWith('/')) return txt;   // um endereço que não se percebe: fica só o texto
    return `<a href="${externo || !u.startsWith('/') ? u : url(u)}"${externo ? ' rel="noopener" target="_blank"' : ''}>${txt}</a>`;
  });
  return h;
}

/** Vários parágrafos em HTML. */
export const paragrafos = (t, marcadores, classe = '') => String(t ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
  .map((p) => `<p${classe ? ` class="${classe}"` : ''}>${emLinha(p.replace(/\n/g, ' '), marcadores)}</p>`).join('\n');
