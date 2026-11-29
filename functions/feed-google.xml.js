// /feed-google.xml — lista de productos para Google Merchant Center
// (fichas gratis en Google Shopping, Imágenes y el modo IA de Google).
// Una línea por tono, agrupadas por producto (item_group_id).
// En Merchant Center: Productos → Agregar fuente → «Recuperación programada»
// con esta dirección, una vez al día.
//
// Reglas de Google: «preorder» exige availability_date, así que los encargos
// llevan hoy + 28 días (los encargos tardan 15–20 días hábiles).
import { leerCatalogo, agrupar, precioFinal, hayStock, slugDe } from './_lib/catalogo.js';

const x = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]))
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

export async function onRequest({ request }) {
  const origin = new URL(request.url).origin;
  let productos = [];
  try { productos = await leerCatalogo(origin); }
  catch (err) { return new Response('sin catálogo', { status: 503, headers: { 'retry-after': '120' } }); }

  const llegada = new Date(Date.now() + 28 * 864e5).toISOString().slice(0, 10) + 'T12:00-0600';
  const items = [];
  for (const g of agrupar(productos)) {
    for (const p of g.variantes) {
      const precio = precioFinal(p), base = Number(p.precioVenta) || 0;
      if (!precio || !p.foto) continue;               // Google rechaza sin precio o sin foto
      const stock = hayStock(p);
      const titulo = `${g.marca ? g.marca + ' ' : ''}${g.nombre}${p.tono ? ' - ' + p.tono : ''}`.slice(0, 150);
      const desc = (p.descripcion || `${g.nombre}${g.marca ? ' de ' + g.marca : ''}. Original, importado de EE. UU., nuevo y sellado. Pedidos por WhatsApp 7166-3526, pago por SINPE Móvil, envíos a todo Costa Rica.`).slice(0, 5000);
      items.push(`<item>
<g:id>${x(p.id)}</g:id>
<g:title>${x(titulo)}</g:title>
<g:description>${x(desc)}</g:description>
<g:link>${x(origin + '/p/' + slugDe(p))}</g:link>
<g:image_link>${x(p.foto)}</g:image_link>
<g:availability>${stock ? 'in_stock' : 'preorder'}</g:availability>${stock ? '' : `\n<g:availability_date>${llegada}</g:availability_date>`}
<g:price>${base > precio ? base : precio} CRC</g:price>${base > precio ? `\n<g:sale_price>${precio} CRC</g:sale_price>` : ''}
<g:condition>new</g:condition>
${g.marca ? `<g:brand>${x(g.marca)}</g:brand>\n` : ''}<g:identifier_exists>no</g:identifier_exists>
<g:item_group_id>${x(g.slug)}</g:item_group_id>${p.tono ? `\n<g:color>${x(String(p.tono).slice(0, 100))}</g:color>` : ''}
<g:google_product_category>${g.categoria === 'Cuidado personal' ? 'Health &amp; Beauty &gt; Personal Care &gt; Cosmetics &gt; Skin Care' : 'Health &amp; Beauty &gt; Personal Care &gt; Cosmetics &gt; Makeup'}</g:google_product_category>
<g:product_type>${x(g.categoria || 'Maquillaje')}</g:product_type>
</item>`);
    }
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>Avellana Studio</title>
<link>${origin}/</link>
<description>Maquillaje y skincare en Costa Rica</description>
${items.join('\n')}
</channel>
</rss>
`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
