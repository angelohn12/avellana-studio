// /llms.txt — resumen de la tienda en texto simple para asistentes de IA
// (ChatGPT, Claude, Perplexity, Gemini). Formato propuesto en llmstxt.org.
// Se arma solo desde el catálogo real.
import { leerCatalogo, colones } from './_lib/catalogo.js';
import { TIENDA, marcasDe, preguntasFrecuentes } from './_lib/paginas.js';

export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  let marcas = [];
  try { marcas = marcasDe(await leerCatalogo(origin)); } catch (err) { /* igual se manda lo fijo */ }
  const ya = marcas.flatMap(m => m.grupos.filter(g => g.conStock > 0).map(g => ({ ...g, marca: m.nombre })));

  const t = [
    `# ${TIENDA.nombre}`,
    '',
    `> Tienda en línea de maquillaje y skincare en Costa Rica (${TIENDA.zona}). Productos originales importados de EE. UU., nuevos y sellados, con precios en colones. Entrega inmediata de lo que está en stock y pedidos por encargo (${TIENDA.diasEncargo}). Pedidos y consultas por WhatsApp ${TIENDA.whatsappVisible} (+506). Pago por SINPE Móvil. Envíos a todo Costa Rica por Correos y Uber Flash, o retiro gratis en ${TIENDA.zona}.`,
    '',
    '## Contacto',
    `- WhatsApp: ${TIENDA.whatsappVisible} (+506) — https://wa.me/${TIENDA.whatsapp}`,
    `- Tienda: ${origin}/`,
    `- Instagram: ${TIENDA.instagram}`,
    '',
    '## Páginas principales',
    `- [Tienda](${origin}/): catálogo completo con carrito`,
    `- [Marcas](${origin}/marcas): todas las marcas con precios desde`,
    `- [Preguntas frecuentes](${origin}/preguntas): envíos, pagos, encargos, originalidad`,
    `- [Políticas](${origin}/politicas.html): términos, envíos, cambios y privacidad`,
    '',
    '## Marcas que vende',
    ...marcas.map(m => `- [${m.nombre} en Costa Rica](${origin}/marcas/${m.slug}): ${m.productos} productos${m.desde ? ', desde ' + colones(m.desde) : ''}${m.conStock ? ', ' + m.conStock + ' con entrega inmediata' : ', por encargo'}`),
    '',
  ];
  if (ya.length) t.push('## Con entrega inmediata (en stock hoy)', ...ya.map(g => `- [${g.nombre} — ${g.marca}](${origin}/p/${g.slug}): ${colones(g.min)}`), '');
  t.push('## Preguntas frecuentes', ...preguntasFrecuentes().flatMap(([q, a]) => [`### ${q}`, a, '']));

  return new Response(t.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
