// O texto que elas escrevem no painel (content/inicio.json e content/paginas/*.json), em HTML.
//
// Cada campo é texto simples: parágrafos separados por uma linha em branco, **negrito**, *itálico* e
// [ligações](/loja/) — um endereço do site começa por «/»; um de fora, por «https://». Os marcadores trocam-se
// pelos dados da loja (content/loja.json), para não ficarem escritos em dois sítios:
//   {{pagamentos}}     «MB WAY, Multibanco ou cartão»
//   {{transportadora}} «CTT»
//   {{antecedencia}}   «cerca de dois meses» (o batismo)
//   {{mensagem}}       o endereço das mensagens do Instagram (para uma ligação: «[escreva-nos]({{mensagem}})»)
// A forma é a mesma do painel (que mostra a pré-visualização com as mesmas regras).
import { esc, url, instagramDM } from './util.mjs';

export function marcadoresDe(loja) {
  const meios = loja.pagamentos?.meios || [];
  return {
    pagamentos: meios.length > 1 ? `${meios.slice(0, -1).join(', ')} ou ${meios.at(-1)}` : meios[0] || '',
    transportadora: loja.entrega?.transportadora || '',
    antecedencia: loja.batismoAntecedencia || '',
    mensagem: instagramDM(loja.instagram),
  };
}

/** Uma linha em HTML (escapado): **negrito**, *itálico* e [ligações](…). */
export function emLinha(t, marcadores = {}) {
  let h = esc(String(t ?? '').replace(/\{\{(\w+)\}\}/g, (m, k) => (k in marcadores ? marcadores[k] : m)));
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
