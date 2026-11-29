// /preguntas — preguntas frecuentes, escritas como las hace la gente
// («¿dónde comprar maquillaje en Costa Rica?», «¿cuál es su WhatsApp?»).
// Google y las IA citan respuestas cortas y directas como estas.
import { leerCatalogo, esc } from './_lib/catalogo.js';
import { TIENDA, marcasDe, datosTienda, preguntasFrecuentes, esquemaPreguntas, pagina, respuestaHtml } from './_lib/paginas.js';

export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  let marcas = [];
  try { marcas = marcasDe(await leerCatalogo(origin)); } catch (err) { /* sin catálogo: igual se muestran las preguntas */ }

  const lista = preguntasFrecuentes();
  if (marcas.length) lista.splice(3, 0, ['¿Qué marcas venden?',
    `${marcas.map(m => m.nombre).join(', ')}. La lista completa con precios está en avellana-studio.pages.dev/marcas.`]);

  const canonical = origin + '/preguntas';
  const resumen = `Preguntas frecuentes de Avellana Studio, tienda en línea de maquillaje en Costa Rica: WhatsApp ${TIENDA.whatsappVisible}, envíos, pagos por SINPE Móvil, entrega inmediata y encargos.`;
  const cuerpo = `
<h1>Preguntas frecuentes</h1>
<p class="lead">${esc(resumen)}</p>
${lista.map(([q, a]) => `<details open><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}`;

  return respuestaHtml(pagina({ titulo: 'Preguntas frecuentes — Maquillaje en Costa Rica | Avellana Studio', descripcion: resumen, canonical, esquemas: [datosTienda(origin), esquemaPreguntas(lista)], cuerpo }));
}
