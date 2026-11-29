// /marcas — todas las marcas que vende Avellana, con enlace a su página.
import { leerCatalogo, esc, colones } from '../_lib/catalogo.js';
import { TIENDA, marcasDe, datosTienda, pagina, tarjetas, respuestaHtml } from '../_lib/paginas.js';

export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  let marcas;
  try { marcas = marcasDe(await leerCatalogo(origin)); }
  catch (err) { return Response.redirect(origin + '/', 302); }

  const canonical = origin + '/marcas';
  const total = marcas.reduce((s, m) => s + m.productos, 0);
  const ya = marcas.flatMap(m => m.grupos.filter(g => g.conStock > 0));
  const resumen = `Avellana Studio vende ${marcas.length} marcas de maquillaje y skincare en Costa Rica (${total} productos): ${marcas.slice(0, 8).map(m => m.nombre).join(', ')} y más. Originales, importados de EE. UU. Entrega inmediata de lo que está en stock, el resto por encargo. WhatsApp ${TIENDA.whatsappVisible}.`;

  const esquemas = [datosTienda(origin), {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Marcas de maquillaje en Costa Rica', url: canonical, description: resumen,
    isPartOf: { '@id': origin + '/#tienda' },
    mainEntity: { '@type': 'ItemList', numberOfItems: marcas.length, itemListElement: marcas.map((m, i) => ({ '@type': 'ListItem', position: i + 1, url: origin + '/marcas/' + m.slug, name: m.nombre })) },
  }];

  const cuerpo = `
<h1>Marcas de maquillaje en Costa Rica</h1>
<p class="lead">${esc(resumen)}</p>
<ul class="marcas">${marcas.map(m => `<li><a href="/marcas/${m.slug}">${esc(m.nombre)}</a> <small>${m.productos} producto${m.productos === 1 ? '' : 's'}${m.desde ? ' · desde ' + esc(colones(m.desde)) : ''}${m.conStock ? ' · ' + m.conStock + ' entrega inmediata' : ''}</small></li>`).join('')}</ul>
${ya.length ? `<h2>Con entrega inmediata</h2>${tarjetas(ya.slice(0, 24))}` : ''}`;

  return respuestaHtml(pagina({ titulo: 'Marcas de maquillaje en Costa Rica | Avellana Studio', descripcion: resumen, canonical, esquemas, cuerpo }));
}
