// Contactos e páginas legais. Os dados da empresa e os portes vêm de content/loja.json (o que ainda não foi
// dito aparece «[por confirmar: …]» na pré-visualização); os textos da lei vêm da legal-comum.
// Regras do Renato: a identificação NÃO vai no rodapé (vai aqui: Contactos, Termos, Privacidade); o Livro de
// Reclamações só no rodapé, discreto.
import {
  LIVRE_RESOLUCAO, SEM_LIVRE_RESOLUCAO_PERSONALIZADO, FORMULARIO_LIVRE_RESOLUCAO, formularioLivreResolucao, BOTAO_ENCOMENDA,
  textoGarantia, ralHtml, destinatariosHtml, direitosHtml, LIVRO_URL, notaChamada, correioDe,
} from '../legal-comum/index.mjs';
import { url, esc, icone, porConfirmar, instagramDM, portesPT, pecasGrandes, FORA, whatsappUrl, telefoneBonito, PRAZO_MAXIMO, ornato, localidadeDe } from './util.mjs';

const valor = (v, falta) => (typeof v === 'string' && v.trim() ? esc(v.trim()) : porConfirmar(falta));
// A morada completa vai só nos Termos, com a nota (pedido da Diana, 28 dez 2026: é um atelier, não vá alguém lá sem marcação);
// nas outras páginas fica a terra. Se a terra não se conseguir tirar da morada, a linha não aparece.
// (o Chrome partia o código postal no hífen, «2495-» numa linha e «184» na outra)
const moradaCompleta = (m) => valor(m, 'morada').replace(/n\.º \d+|\d{4}-\d{3}/g, '<span class="junto">$&</span>');
const NOTA_ATELIER = '<p>É um atelier, sem loja aberta ao público: só recebemos com marcação.</p>';
function identificacao(e, { completa = false } = {}) {
  const morada = completa || !e.morada ? moradaCompleta(e.morada) : esc(localidadeDe(e.morada));
  return `<ul class="identificacao">
  <li><span>Nome</span> ${valor(e.nome, 'nome ou firma')}</li>
  <li><span>NIF</span> ${valor(e.nif, 'NIF')}</li>${morada ? `
  <li><span>Morada</span> ${morada}</li>` : ''}
  <li><span>Email</span> ${e.email ? `<a href="mailto:${esc(e.email)}">${esc(e.email)}</a>` : porConfirmar('email')}</li>
</ul>`;
}
const paragrafos = (t) => t.split('\n\n').map((x) => `<p>${esc(x)}</p>`).join('');

function texto(caminho, titulo, frase, html, descricao, { indexar = true } = {}) {
  return {
    caminho, titulo, descricao: descricao || frase, indexar, id: 'texto', classe: 'pg-texto',
    corpo: `<section class="pagina-topo"><div class="contentor texto-medio"><h1>${esc(titulo)}</h1>${ornato()}${frase ? `<p class="pagina-topo__frase">${frase}</p>` : ''}</div></section>
<section class="seccao seccao--primeira"><div class="contentor texto-medio"><div class="texto">${html}</div></div></section>`,
  };
}

export function paginasDeTexto(loja, lista = []) {
  const e = loja.empresa;
  const ent = loja.entrega;
  const meios = loja.pagamentos.meios;
  const meiosTexto = `${meios.slice(0, -1).join(', ')} ou ${meios.at(-1)}`;
  const emailOu = e.email ? `<a href="mailto:${esc(e.email)}">${esc(e.email)}</a>` : porConfirmar('email');
  // o modelo da lei com quem vende já escrito; enquanto faltar um dos três dados, em branco
  const terra = localidadeDe(e.morada);
  const formulario = e.nome && terra && e.email ? formularioLivreResolucao({ ...e, morada: terra }) : FORMULARIO_LIVRE_RESOLUCAO;
  const pp = portesPT(loja);
  const grandes = pecasGrandes(lista);
  const pelos = esc(ent.transportadora);
  // O número do WhatsApp aparece à vista nos Contactos, e por isso leva o custo da chamada junto dele
  // (DL 59/2021, art. 3.º). Um número que a legal-comum não reconhece pára a construção: sem nota certa, não se publica.
  const notaWhatsapp = loja.whatsapp ? notaChamada(loja.whatsapp, { frase: 'com-a' }) : '';
  if (loja.whatsapp && !notaWhatsapp) throw new Error(`O número do WhatsApp (${loja.whatsapp}) não é um número português reconhecido: sem ele não há nota do custo da chamada.`);
  const notaExemplo = ent.porConfirmar ? `<p class="nota-previa">${porConfirmar(`a divisão dos portes entre ${pp.normal} € e ${pp.grande} €; os valores são os do Instagram`)}</p>` : '';

  const contactos = {
    // só os dados da loja (o WhatsApp, as redes), que já entram em todas as páginas (src/datas.mjs)
    caminho: '/contactos/', id: 'contactos', titulo: 'Contactos', classe: 'pg-contactos', fontes: [],
    descricao: `Fale com a mim'arte por ${loja.whatsapp ? 'WhatsApp ou ' : ''}mensagem no Instagram: encomendas, peças especiais e batismos.`,
    corpo: `<section class="pagina-topo"><div class="contentor texto-medio">
  <h1>Contactos</h1>${ornato()}
  <p class="pagina-topo__frase">Para uma peça especial, uma dúvida sobre tecidos ou um batismo, fale connosco. Respondemos assim que possível.</p>
  <div class="cartoes-contacto">
    ${loja.whatsapp ? `<a class="cartao-contacto" href="${whatsappUrl(loja.whatsapp)}" ${FORA}><span class="cartao-contacto__icone">${icone('whatsapp')}</span><span><strong>WhatsApp</strong>${esc(telefoneBonito(loja.whatsapp))}<small class="nota-chamada">${esc(notaWhatsapp)}</small></span>${icone('seta', 'icone icone--p')}</a>` : ''}
    <a class="cartao-contacto" href="${instagramDM(loja.instagram)}" ${FORA}><span class="cartao-contacto__icone">${icone('instagram')}</span><span><strong>Mensagem no Instagram</strong>@${esc(loja.instagram)}</span>${icone('seta', 'icone icone--p')}</a>
    <div class="cartao-contacto"><span class="cartao-contacto__icone">${icone('mensagem')}</span><span><strong>Email</strong>${emailOu}</span></div>
  </div>
</div></section>
<section class="seccao seccao--primeira"><div class="contentor texto-medio"><div class="texto"><h2>Quem vende</h2>${identificacao(e)}</div></div></section>`,
  };

  return [
    contactos,
    texto('/envios-e-devolucoes/', 'Envios e devoluções', `Enviamos pelos ${pelos} para Portugal e para a Europa.`, `
<h2>Portes</h2>
<ul>
  <li>Portugal: ${pp.normal} €, ou ${pp.grande} € quando a encomenda leva peças grandes${grandes ? ` (${esc(grandes)})` : ''}.</li>
  <li>Restante Europa: sob consulta. Fale connosco antes de encomendar e dizemos-lhe o valor.</li>
</ul>
${notaExemplo}
<p>Os portes aparecem antes de pagar.</p>
<h2>Prazos</h2>
<p>As peças são feitas por encomenda, pela ordem de chegada. ${loja.prazo ? `Ficam prontas em ${esc(loja.prazo)}.` : porConfirmar('prazo de confeção')} ${PRAZO_MAXIMO} Quando a peça estiver pronta, enviamos-lhe fotografias e só a enviamos depois da sua aprovação. Para batismos, encomende com ${esc(loja.batismoAntecedencia)} de antecedência.</p>
<h2>Devoluções</h2>
<p>${esc(LIVRE_RESOLUCAO)}</p>
<p>${esc(SEM_LIVRE_RESOLUCAO_PERSONALIZADO)}</p>
<h2>Se chegar com defeito ou diferente do que pediu</h2>
<p>Diga-nos logo, com uma fotografia, e resolvemos.</p>
${paragrafos(textoGarantia({ feitoAMao: true }))}
<h2>Como pedir</h2>
<p>Por <a href="${instagramDM(loja.instagram)}" ${FORA}>mensagem no Instagram</a> ou por email para ${emailOu}. Também pode usar este formulário:</p>
<pre>${esc(formulario)}</pre>`, `Portes, prazos e devoluções na mim'arte: envios pelos ${ent.transportadora}; as peças com o nome são personalizadas.`, { indexar: false }),

    texto('/termos/', 'Termos e condições', "As condições das compras na loja online da mim'arte.", `
<h2>1. Quem vende</h2>
${identificacao(e, { completa: true })}
${NOTA_ATELIER}
<h2>2. Como se faz a encomenda</h2>
<ol>
  <li>Escolhe as peças e, em cada uma, o tecido, as cores e o nome, e junta-as ao carrinho.</li>
  <li>Antes de pagar, vê o resumo com as peças, as escolhas, os preços e os portes, e pode corrigir qualquer erro.</li>
  <li>A encomenda fica feita quando carrega em «${esc(BOTAO_ENCOMENDA)}» e paga por ${esc(meiosTexto)}.</li>
  <li>Recebe logo a confirmação por email, com estas condições.</li>
  <li>O contrato é feito em português. Guardamos a encomenda durante o tempo que a lei obriga e pode pedir-nos uma cópia a qualquer momento.</li>
</ol>
<h2>3. Preços e pagamento</h2>
<p>Os preços são finais, com os impostos incluídos. Os portes aparecem antes de pagar. Com Multibanco, a encomenda só avança depois de a referência ser paga.</p>
<h2>4. Peças personalizadas</h2>
<p>As peças são feitas por encomenda com o tecido, as cores e o texto escolhidos. O nome e a data são bordados exatamente como foram escritos na encomenda. Quando a peça estiver pronta, enviamos-lhe fotografias para aprovar antes do envio.</p>
<h2>5. Prazos e entrega</h2>
<p>${loja.prazo ? `As peças ficam prontas em ${esc(loja.prazo)}.` : porConfirmar('prazo de confeção')} ${PRAZO_MAXIMO} Enviamos pelos ${pelos} para Portugal e, com portes sob consulta, para o resto da Europa.</p>
<h2>6. Direito de livre resolução</h2>
<p>${esc(LIVRE_RESOLUCAO)}</p>
<p>${esc(SEM_LIVRE_RESOLUCAO_PERSONALIZADO)}</p>
<h2>7. Garantia</h2>
${paragrafos(textoGarantia({ feitoAMao: true }))}
<h2>8. Litígios e reclamações</h2>
${ralHtml({ ambito: 'nacional' })}
<p>Pode também usar o <a href="${LIVRO_URL}" ${FORA}>Livro de Reclamações Eletrónico</a>.</p>`,
    "Termos e condições da loja online da mim'arte.", { indexar: false }),

    texto('/privacidade/', 'Política de privacidade', 'Que dados pedimos, para quê, e os seus direitos.', `
<h2>Quem trata os dados</h2>
${identificacao(e)}
<h2>Que dados e para quê</h2>
<ul>
  <li><strong>Encomendas:</strong> nome, email, telemóvel, NIF (se o der), morada e o texto das peças personalizadas, para fazer, enviar e faturar a encomenda (execução do contrato e obrigações fiscais). Guardamos as encomendas o tempo que a lei obriga; as faturas, 10 anos.</li>
  <li><strong>Mensagens:</strong> o que nos escreve no ${loja.whatsapp ? 'WhatsApp, no ' : ''}Instagram ou por email, para responder. Guardamos estas mensagens enquanto fizerem falta para isso.</li>
  <li><strong>Carrinho:</strong> fica guardado só no seu browser (armazenamento local), para não o perder entre páginas. Não usamos cookies.</li>
  <li><strong>Visitas:</strong> para saber quantas são, contamos as páginas vistas no próprio site, sem guardar nada no seu browser nem o endereço IP: só a página, de onde veio a visita (por exemplo, do Google) e o país (interesse legítimo).</li>
</ul>
<h2>A quem os damos</h2>
${destinatariosHtml({ alojamento: 'cloudflare', dns: 'cloudflare', encomendas: 'cloudflare', email: correioDe(e.email), pagamentos: 'stripe', entregas: 'ctt', faturas: true, instagram: true, facebookPage: true, whatsapp: Boolean(loja.whatsapp), manutencao: { nome: 'R-Digital' } }, { formato: 'lista' })}
<h2>Os seus direitos</h2>
${direitosHtml({ email: e.email || '[por confirmar: email]' })}`,
    "Política de privacidade da mim'arte.", { indexar: false }),
  ];
}
