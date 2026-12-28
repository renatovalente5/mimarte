// Peças comuns do gerador: caminhos, escapes, fotografias, amostras, ícones, preços e o logótipo.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const RAIZ = fileURLToPath(new URL('..', import.meta.url));
// --base=/mimarte --site=https://… --producao
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
export const BASE = (arg('base') ?? process.env.BASE ?? '').replace(/\/$/, '');
export const SITE_URL = (arg('site') ?? process.env.SITE_URL ?? 'http://127.0.0.1:8991').replace(/\/$/, '');
export const PRODUCAO = process.argv.includes('--producao') || process.env.PRODUCAO === '1';
export const PREVIA = !PRODUCAO;
// --api=https://…  o Worker das encomendas (docs/ENCOMENDAS.md): com ele, «Finalizar» paga e «obrigado» mostra a encomenda;
// sem ele (a pré-visualização) nada se paga. Escreve-se no <html data-api>.
export const API = (arg('api') ?? '').replace(/\/+$/, '');

export const lerTexto = (f) => readFileSync(RAIZ + f, 'utf8');
export const ler = (f) => JSON.parse(lerTexto(f));

export const url = (caminho = '/') => BASE + caminho;
export const absoluto = (caminho = '/') => SITE_URL + BASE + caminho;

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** 1250 (cêntimos) → «12,50 €» */
export function euro(c) {
  const v = c / 100;
  return (Number.isInteger(v) ? v.toLocaleString('pt-PT') : v.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + ' €';
}
/** Os portes para Portugal (content/loja.json, que o painel muda), como os textos os escrevem, sem o «€»: { normal: '6',
 *  grande: '8,50' } (as peças grandes; sem valor próprio, os normais). */
export function portesPT(loja) {
  const z = (loja?.entrega?.zonas || []).find((x) => x?.id === 'pt') || {};
  const normal = typeof z.portes === 'number' ? z.portes : 0;
  const n = (v) => euro(Math.round(v * 100)).slice(0, -2);
  return { normal: n(normal), grande: n(typeof z.portesVolume === 'number' ? z.portesVolume : normal) };
}

/** O prazo máximo de entrega (DL 24/2014, art. 4.º, n.º 1, j)): é o da lei, quando não se combina outra data. */
export const PRAZO_MAXIMO = 'Chega no máximo em 30 dias; nas encomendas maiores, combinamos a data.';

/** As peças que pagam os portes das grandes («Peça grande» na ficha), como os textos as escrevem: «colcha dupla face,
 *  protetor de grades ou ninho almofadado». Saem das fichas, como no carrinho: o texto diz sempre o que se cobra. */
export function pecasGrandes(lista) {
  const nomes = lista.filter((p) => p.volumoso).map((p) => p.nome.charAt(0).toLowerCase() + p.nome.slice(1));
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} ou ${nomes.at(-1)}` : nomes.join('');
}

// ── Fotografias ──
export const MANIFESTO = RAIZ + '.cache/imagens/manifesto.json';
export const FOTOS = {};
export const AMOSTRAS = {};
export function carregarFotos(indice) {
  if (!existsSync(MANIFESTO)) throw new Error('faltam as imagens: correr python3 scripts/imagens.py');
  const m = JSON.parse(readFileSync(MANIFESTO, 'utf8'));
  for (const [nome, v] of Object.entries(m.fotos)) {
    if (!indice[nome]) continue;
    FOTOS[nome] = { ...v, alt: indice[nome].alt, foco: indice[nome].foco || '50% 50%' };
  }
  Object.assign(AMOSTRAS, m.amostras || {});
  return FOTOS;
}
const ficheiroDe = (f, nome, w, fmt) => `${BASE}/assets/img/${nome}-${f.resumo}-${w}.${fmt}`;
export const fotoJpg = (nome) => { const f = FOTOS[nome]; return f ? `${SITE_URL}${BASE}/assets/img/${nome}-${f.resumo}-${f.jpg}.jpg` : null; };
export const fotoPequena = (nome) => { const f = FOTOS[nome]; return f ? ficheiroDe(f, nome, f.larguras[0], 'webp') : ''; };

/** <picture> com AVIF + WebP em todas as larguras. alt '' = decorativa. */
export function foto(nome, { sizes = '100vw', classe = '', prioridade = false, lazy = !prioridade, alt, extra = '' } = {}) {
  const f = FOTOS[nome];
  if (!f) throw new Error('fotografia em falta: ' + nome);
  const set = (fmt) => f.larguras.map((w) => `${ficheiroDe(f, nome, w, fmt)} ${w}w`).join(', ');
  const meio = f.larguras[Math.min(1, f.larguras.length - 1)];
  const texto = alt === undefined ? f.alt : alt;
  return `<picture${classe ? ` class="${classe}"` : ''}>`
    + (f.formatos.includes('avif') ? `<source type="image/avif" srcset="${set('avif')}" sizes="${sizes}">` : '')
    + `<img src="${ficheiroDe(f, nome, meio, 'webp')}" srcset="${set('webp')}" sizes="${sizes}" width="${f.largura}" height="${f.altura}" alt="${esc(texto)}"`
    + ` style="object-position:${f.foco}"${prioridade ? ' fetchpriority="high"' : ''}${lazy && !prioridade ? ' loading="lazy" decoding="async"' : ''}${extra}>`
    + `</picture>`;
}

/** A «cor do folho» (o tapa ovo, o tapa pezinhos, o porta documentos): a base é sempre a do modelo mais vendido e
 *  escolhe-se só a cor do folho, que muda nas fotografias-base (scripts/folhos.py faz uma versão de cada uma em cada
 *  cor). Liga-se sozinha numa peça com «Folho e laço», sem «Tecido» e com fotografias que têm versões (o manifesto das
 *  imagens → folhos). → as fotografias da peça que mudam de cor, ou null. */
export function fotosDoFolho(p, folhos = {}) {
  const e = p?.escolhas || [];
  if (!e.includes('detalhes') || e.includes('tecido')) return null;
  const fs = (p.fotos || []).filter((f) => folhos[f]);
  return fs.length ? fs : null;
}

/** A amostra de um tecido, de um laço ou de uma renda (WebP pequena, já recortada). */
export function amostra(chave, altura = 160) {
  const a = AMOSTRAS[chave];
  if (!a) throw new Error('amostra em falta: ' + chave);
  return `${BASE}/assets/img/${a}-${altura}.webp`;
}

// ── O logótipo verdadeiro (recortado do fundo rosa: _cliente/ferramentas/logotipo.py) ──
const marca = (f) => url('/assets/marca/' + f);
/** «mim'arte», sem a frase (737×209): o cabeçalho. */
export function logoPalavra(classe = 'logo-palavra') {
  return `<picture class="${classe}"><source type="image/webp" srcset="${marca('palavra-240.webp')} 240w, ${marca('palavra-480.webp')} 480w" sizes="160px">`
    + `<img src="${marca('palavra-480.png')}" width="737" height="209" alt="mim'arte"></picture>`;
}
/** O logótipo inteiro, com «para o seu bebé» (748×266). */
export function logoCompleto(classe = 'logo-completo', sizes = '240px') {
  return `<picture class="${classe}"><source type="image/webp" srcset="${marca('logo-240.webp')} 240w, ${marca('logo-480.webp')} 480w" sizes="${sizes}">`
    + `<img src="${marca('logo-480.png')}" width="748" height="266" alt="mim'arte, para o seu bebé"></picture>`;
}

// ── Ícones (traço fino e redondo, como a linha do logótipo) ──
const TRACOS = {
  menu: '<path d="M4 8h16M4 16h16"/>',
  fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
  saco: '<path d="M5.5 8.5h13l-1 11.5h-11z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>',
  instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>',
  facebook: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M15.2 7.6h-1.4a2.3 2.3 0 0 0-2.3 2.3v10.6M9.3 12.6h5.4"/>',
  whatsapp: '<path d="M20.5 12a8.5 8.5 0 0 1-12.4 7.6L3.5 20.5l1-4.4A8.5 8.5 0 1 1 20.5 12z"/><path d="M9.1 8.3c.3-.3.8-.2 1 .2l.7 1.5c.1.3 0 .6-.2.8l-.5.5c.5 1.1 1.4 2 2.5 2.5l.5-.5c.2-.2.5-.3.8-.2l1.5.7c.4.2.5.7.2 1-.6.7-1.5 1-2.4.7-2.1-.7-3.8-2.4-4.5-4.5-.3-.9 0-1.8.4-2.4z"/>',
  certo: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  olho: '<path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.7"/>',
  carrinha: '<path d="M3 7h11v9H3zM14 10h3.5l3 3v3H14"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/>',
  // a faixa da página inicial: a máquina de costura e a carrinha com o coração
  maquina: '<path d="M3.2 17.2h17.6v2.6H3.2z"/><path d="M18.2 17.2V7.4a2 2 0 0 0-2-2H7.4a2.6 2.6 0 0 0-2.6 2.6v2.6h3.8V9.8h5.2v7.4"/><path d="M6.7 10.6v3.6M10 7.6h3.2M18.2 8.4h1.6M19.8 7.2v2.4M9 5.4V4M12 5.4V4.4"/>',
  carrinhaCoracao: '<path d="M4.6 17.2H2.4V6.2h12v11H9"/><path d="M14.4 9.4h3.4l3.8 3.8v4h-2M14.4 17.2h.8"/><circle cx="6.8" cy="17.6" r="1.9"/><circle cx="17.4" cy="17.6" r="1.9"/><path d="M8.4 14.1S5.7 12.5 5.7 10.6a1.4 1.4 0 0 1 2.7-.6 1.4 1.4 0 0 1 2.7.6c0 1.9-2.7 3.5-2.7 3.5z"/>',
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  voltar: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  menos: '<path d="M5 12h14"/>',
  coracao: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z"/>',
  agulha: '<path d="M18.5 5.5 7 17"/><path d="M19.8 4.2a1.6 1.6 0 0 1 0 2.3l-.9.9-2.3-2.3.9-.9a1.6 1.6 0 0 1 2.3 0z"/><path d="M7 17c-2 2-3.5 2.6-3.5 2.6S4.2 18 6 16"/><path d="M11 12c3 1 4 3.5 3 6"/>',
  camara: '<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4z"/><circle cx="12" cy="13.2" r="3.4"/>',
  presente: '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-1.5-3.5-6-3.5-5 0m5 0c1.5-3.5 6-3.5 5 0"/>',
  cadeado: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  aspas: '<path d="M10 7c-3 1-4.5 3.5-4.5 6.5V17H10v-4H7.5c0-2 1-3.5 2.5-4zM18.5 7c-3 1-4.5 3.5-4.5 6.5V17h4.5v-4H16c0-2 1-3.5 2.5-4z"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  lixo: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7"/>',
  mensagem: '<path d="M4.5 5.5h15v10.5H10l-4 3.5v-3.5H4.5z"/>',
  lupa: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
  tecido: '<path d="M4 7.5c3-2 5 2 8 0s5-2 8 0v9c-3-2-5 2-8 0s-5-2-8 0z"/>',
  vela: '<path d="M10 9.5h4V21h-4z"/><path d="M12 9.5V7.8"/><path d="M12 3c1.3 1.6 1.6 2.7.9 3.8-.4.6-1.4.6-1.8 0-.7-1.1-.4-2.2.9-3.8z"/><path d="M7.5 14.5 10 13M16.5 14.5 14 13"/>',
};
export function icone(nome, classe = 'icone') {
  return `<svg class="${classe}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${TRACOS[nome]}</svg>`;
}

/** O enfeite por baixo dos títulos: linha, coração, linha, como nas publicações delas no Instagram. */
export const ornato = () => `<span class="ornato" aria-hidden="true">${icone('coracao')}</span>`;

// O que ainda não foi dito (os dados legais, o prazo): na pré-visualização, um marcador à vista.
export const porConfirmar = (o_que) => `<span class="por-confirmar">[por confirmar: ${esc(o_que)}]</span>`;
export const instagramDM = (conta) => `https://ig.me/m/${conta}`;

// As ligações para outros sites abrem num separador novo (regra do Renato).
export const FORA = 'target="_blank" rel="noopener noreferrer"';
/** A página do Facebook delas (a «Mim'arte», sem nome curto; o painel não a edita). */
export const FACEBOOK = 'https://www.facebook.com/profile.php?id=100052728076670';
/** O WhatsApp da loja: content/loja.json → whatsapp, com o indicativo («351912981867»; o painel não o muda). Com
 *  `texto`, a conversa abre com ele já escrito (quem escreve ainda carrega em enviar). */
export const whatsappUrl = (n, texto = '') => `https://wa.me/${String(n ?? '').replace(/\D/g, '')}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
/** «351912981867» → «912 981 867» */
export function telefoneBonito(n) {
  const d = String(n ?? '').replace(/\D/g, '').replace(/^351(?=\d{9}$)/, '');
  return d.length === 9 ? d.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : d;
}
/** A terra de uma morada («Rua X, 1, 3800-000 Aveiro» → «Aveiro»): o que o site mostra fora dos Termos. Uma morada sem algarismos
 *  nem vírgulas já é só a terra; de outra sem código postal não se tira nada (null): vale mais faltar a terra do que mostrar a rua. */
export function localidadeDe(morada) {
  const m = String(morada ?? '').trim();
  return m.match(/\d{4}-\d{3}[\s,]+(\S.*)$/)?.[1] ?? (/[\d,]/.test(m) ? null : m || null);
}
/** O WhatsApp e as redes, por esta ordem (o menu do telemóvel, o rodapé e os contactos). */
export function redesDe(loja) {
  return [
    loja.whatsapp && { id: 'whatsapp', nome: 'WhatsApp', href: whatsappUrl(loja.whatsapp), detalhe: telefoneBonito(loja.whatsapp) },
    loja.instagram && { id: 'instagram', nome: 'Instagram', href: `https://www.instagram.com/${loja.instagram}/`, detalhe: `@${loja.instagram}` },
    { id: 'facebook', nome: 'Facebook', href: FACEBOOK, detalhe: "Mim'arte" },
  ].filter(Boolean);
}
