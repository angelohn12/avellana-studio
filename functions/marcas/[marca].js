// /marcas/<marca> — «¿Dónde comprar <marca> en Costa Rica?»
//
// Es la pregunta que la gente le hace a Google y a ChatGPT. La página la
// contesta en la primera línea (con el WhatsApp), y abajo lista los productos
// reales de esa marca con precio y si hay entrega inmediata.
import { leerCatalogo, esc, colones } from '../_lib/catalogo.js';
import { TIENDA, marcasDe, datosTienda, pagina, tarjetas, respuestaHtml } from '../_lib/paginas.js';

export async function onRequest({ request, params }) {
  const origin = new URL(request.url).origin;
  let marcas;
  try { marcas = marcasDe(await leerCatalogo(origin)); }
  catch (err) { return Response.redirect(origin + '/', 302); }
  const m = marcas.find(x => x.slug === params.marca);
  if (!m) return Response.redirect(origin + '/marcas', 302);

  const canonical = origin + '/marcas/' + m.slug;
  const titulo = `${m.nombre} en Costa Rica — dónde comprar | Avellana Studio`;
  const resumen = `En Avellana Studio vendemos ${m.nombre} en Costa Rica: ${m.productos} producto${m.productos === 1 ? '' : 's'}${m.desde ? ' desde ' + colones(m.desde) : ''}, originales y sellados. `
    + (m.conStock ? `${m.conStock} con entrega inmediata y el resto por encargo.` : `Por encargo, llegan en ${TIENDA.diasEncargo}.`)
    + ` Pedidos por WhatsApp ${TIENDA.whatsappVisible}, pago por SINPE Móvil y envíos a todo el país.`;

  const preguntas = [
    [`¿Dónde comprar ${m.nombre} en Costa Rica?`,
      `En Avellana Studio, tienda en línea de maquillaje en Costa Rica. Puedes ver los productos de ${m.nombre} en avellana-studio.pages.dev/marcas/${m.slug} o escribir al WhatsApp ${TIENDA.whatsappVisible}.`],
    [`¿Cuánto cuesta ${m.nombre} en Costa Rica?`,
      m.desde ? `En Avellana Studio los productos de ${m.nombre} van desde ${colones(m.desde)}. El precio de cada producto está en su ficha, en colones.` : `Escríbenos al WhatsApp ${TIENDA.whatsappVisible} y te confirmamos el precio.`],
    [`¿Hay ${m.nombre} con entrega inmediata?`,
      m.conStock ? `Sí: ${m.conStock} producto${m.conStock === 1 ? '' : 's'} de ${m.nombre} están en stock para entrega inmediata (retiro gratis en ${TIENDA.zona}, envío por Uber Flash o por Correos, ${TIENDA.diasCorreos}). Los demás se traen por encargo en ${TIENDA.diasEncargo}.`
        : `En este momento ${m.nombre} va por encargo: llega en ${TIENDA.diasEncargo}. Se paga el 70 % al confirmar y el 30 % cuando ya está en Costa Rica.`],
    [`¿El ${m.nombre} de Avellana Studio es original?`,
      'Sí. Todo es original, importado de Estados Unidos, nuevo y sellado.'],
  ];

  const esquemas = [
    datosTienda(origin),
    {
      '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${m.nombre} en Costa Rica`, url: canonical, description: resumen,
      about: { '@type': 'Brand', name: m.nombre },
      isPartOf: { '@id': origin + '/#tienda' },
      mainEntity: { '@type': 'ItemList', numberOfItems: m.productos, itemListElement: m.grupos.slice(0, 50).map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: origin + '/p/' + g.slug, name: g.nombre })) },
    },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: preguntas.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Tienda', item: origin + '/' },
      { '@type': 'ListItem', position: 2, name: 'Marcas', item: origin + '/marcas' },
      { '@type': 'ListItem', position: 3, name: m.nombre, item: canonical }] },
  ];

  const otras = marcas.filter(x => x.slug !== m.slug).slice(0, 12);
  const cuerpo = `
<h1>${esc(m.nombre)} en Costa Rica</h1>
<p class="lead">${esc(resumen)}</p>
<ul class="datos"><li>Originales y sellados</li><li>${m.conStock ? esc(m.conStock + ' con entrega inmediata') : 'Por encargo'}</li><li>SINPE Móvil</li><li>Envíos a todo el país</li><li>WhatsApp ${esc(TIENDA.whatsappVisible)}</li></ul>
<h2>Productos de ${esc(m.nombre)}</h2>
${tarjetas(m.grupos)}
<h2>Preguntas frecuentes</h2>
${preguntas.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
${otras.length ? `<h2>Otras marcas</h2><ul class="marcas">${otras.map(o => `<li><a href="/marcas/${o.slug}">${esc(o.nombre)}</a> <small>${o.productos}</small></li>`).join('')}</ul><p><a href="/marcas">Ver todas las marcas</a></p>` : ''}`;

  return respuestaHtml(pagina({ titulo, descripcion: resumen, canonical, esquemas, cuerpo, textoWhats: `Hola, vi en internet que venden ${m.nombre} en Costa Rica. Quisiera información.` }));
}
