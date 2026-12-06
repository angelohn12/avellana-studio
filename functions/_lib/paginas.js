// Piezas compartidas por las páginas para buscadores e IA:
// /marcas, /marcas/<marca>, /preguntas, /llms.txt y la lista para Google.
//
// Todo sale del catálogo real (por /api/catalogo) y de los datos de abajo,
// que son los mismos de la tienda y de politicas.html. Si cambia un dato
// (WhatsApp, envíos, plazos), se cambia AQUÍ y se actualizan todas.
import { agrupar, precioFinal, hayStock, esc, colones } from './catalogo.js';

export const TIENDA = {
  nombre: 'Avellana Studio',
  whatsapp: '50671663526',          // mismo de CONFIG.WHATSAPP en index.html
  whatsappVisible: '7166-3526',
  telefono: '+506 7166-3526',
  instagram: 'https://instagram.com/avellana.sstudio',
  zona: 'Calle Blancos, San José',
  envioGam: 3390,
  envioFueraGam: 3650,
  envioGratisDesde: 50000,
  diasCorreos: '2 a 3 días hábiles',
  diasEncargo: '15 a 20 días hábiles',
};

// Enlace de WhatsApp con mensaje ya escrito (sin emojis: se rompen en wa.me)
export function linkWhats(texto) {
  return 'https://wa.me/' + TIENDA.whatsapp + '?text=' + encodeURIComponent(texto || 'Hola, vi la tienda Avellana Studio en internet y quisiera información.');
}

export function slugTexto(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

// Marcas con sus productos (agrupados por tono como en la tienda)
export function marcasDe(productos) {
  const grupos = agrupar(productos);
  const mapa = new Map();
  for (const g of grupos) {
    if (!g.marca) continue;
    const slug = slugTexto(g.marca);
    if (!mapa.has(slug)) mapa.set(slug, { slug, nombre: g.marca, grupos: [] });
    mapa.get(slug).grupos.push(g);
  }
  for (const m of mapa.values()) {
    m.grupos.forEach(g => {
      g.conStock = g.variantes.filter(hayStock).length;
      const precios = g.variantes.map(precioFinal).filter(n => n > 0);
      g.min = precios.length ? Math.min(...precios) : 0;
      g.max = precios.length ? Math.max(...precios) : 0;
      g.foto = (g.variantes.find(v => v.foto) || {}).foto || '';
    });
    // Primero lo que hay para entrega inmediata, después por precio
    m.grupos.sort((a, b) => (b.conStock > 0) - (a.conStock > 0) || a.min - b.min);
    m.productos = m.grupos.length;
    m.conStock = m.grupos.filter(g => g.conStock > 0).length;
    const ps = m.grupos.map(g => g.min).filter(n => n > 0);
    m.desde = ps.length ? Math.min(...ps) : 0;
  }
  return [...mapa.values()].sort((a, b) => b.productos - a.productos);
}

// Datos de la tienda para Google y las IA (schema.org)
export function datosTienda(origin) {
  return {
    '@context': 'https://schema.org',
    '@type': 'OnlineStore',
    '@id': origin + '/#tienda',
    name: TIENDA.nombre,
    url: origin + '/',
    logo: origin + '/icon-512.png',
    image: origin + '/icon-512.png',
    description: 'Tienda en línea de maquillaje y skincare en Costa Rica. Productos originales importados de EE. UU., nuevos y sellados. Entrega inmediata de lo que está en stock y pedidos por encargo. Pedidos por WhatsApp ' + TIENDA.whatsappVisible + '. Pago por SINPE Móvil. Envíos a todo el país.',
    telephone: TIENDA.telefono,
    areaServed: { '@type': 'Country', name: 'Costa Rica' },
    address: { '@type': 'PostalAddress', addressLocality: 'Calle Blancos, Goicoechea', addressRegion: 'San José', addressCountry: 'CR' },
    currenciesAccepted: 'CRC',
    paymentAccepted: 'SINPE Móvil, efectivo al retirar',
    sameAs: [TIENDA.instagram],
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: TIENDA.telefono,
      contactType: 'customer service',
      availableLanguage: 'es',
      areaServed: 'CR',
      url: 'https://wa.me/' + TIENDA.whatsapp,
    },
  };
}

// Preguntas frecuentes: solo datos que ya publica la tienda (politicas.html
// y el pie de index.html). No agregar promesas que no estén allí.
export function preguntasFrecuentes() {
  const T = TIENDA;
  return [
    ['¿Dónde puedo comprar maquillaje en línea en Costa Rica?',
      `En Avellana Studio (avellana-studio.pages.dev), una tienda en línea de maquillaje y skincare con base en ${T.zona}. Haces tu pedido en la página o directamente por WhatsApp al ${T.whatsappVisible}.`],
    ['¿Cuál es el WhatsApp de Avellana Studio?',
      `El WhatsApp de Avellana Studio es ${T.whatsappVisible} (+506). Por ahí se confirman pedidos, precios, tonos y entregas.`],
    ['¿Los productos son originales?',
      'Sí. Todo es original, importado de Estados Unidos, nuevo y sellado.'],
    ['¿Tienen entrega inmediata?',
      `Sí, en los productos que están en stock: en la tienda aparecen como «Entrega inmediata». Te los enviamos a domicilio por mensajería a todo el país (${T.diasCorreos}), con pago anticipado o contra entrega. También puedes retirarlos gratis en ${T.zona}.`],
    ['¿Qué pasa si el producto que quiero no está en stock?',
      `Lo traemos por encargo. Tarda de ${T.diasEncargo} en llegar. Se paga el 70 % al confirmar y el 30 % cuando el producto ya está en Costa Rica, antes de la entrega. El precio y el plazo se confirman por WhatsApp antes de pagar.`],
    ['¿Cuánto cuesta el envío?',
      `Dentro de GAM: ${colones(T.envioGam)}. Fuera de GAM: ${colones(T.envioFueraGam)}. Se recoge a domicilio y se entrega en todo el país. También puedes elegir pago contra entrega: se suma 3 % del total (producto más envío) y se paga al recibir.`],
    ['¿Cómo se paga?',
      'Por SINPE Móvil, o al recibir el pedido si eliges contra entrega. Si retiras en nuestro punto, también puedes pagar en efectivo. No pedimos datos de tarjeta ni de cuenta bancaria.'],
    ['¿Venden al por mayor?',
      'Sí. Hay precio al por mayor desde 5 piezas (o 3 iguales) y cajas mixtas de maquillaje para revender. Se consulta por WhatsApp.'],
    ['¿Aceptan cambios o devoluciones?',
      'Solo por defecto de fábrica, reportado con fotos por WhatsApp dentro del día siguiente a la entrega.'],
  ];
}

export function esquemaPreguntas(lista) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: lista.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
}

const ld = obj => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

// Plantilla común (mismos colores y letras que las fichas /p/)
export function pagina({ titulo, descripcion, canonical, esquemas = [], cuerpo, textoWhats }) {
  return `<!doctype html>
<html lang="es-CR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(String(descripcion).slice(0, 300))}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" href="/favicon.png" type="image/png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Avellana Studio">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(String(descripcion).slice(0, 200))}">
<meta property="og:image" content="${esc(new URL(canonical).origin + '/compartir.jpg')}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:locale" content="es_CR">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500&family=DM+Serif+Display&display=swap">
${esquemas.map(ld).join('\n')}
<style>
:root{--vino:#3B0F1F;--baya:#6E1D3B;--tinta:#0F0F0F;--tinta-2:#5B5852;--linea:#E2E0DC;--hueso:#F7F6F4;--verde:#1E6B47}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--tinta);font:400 16px/1.55 'DM Sans',system-ui,sans-serif}
header{border-bottom:1px solid var(--linea);padding:14px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px}
header .logo{color:var(--vino);font:400 22px 'DM Serif Display',serif;text-decoration:none}
header nav a{color:var(--tinta-2);font-size:14px;margin-left:14px}
main{max-width:960px;margin:0 auto;padding:24px 16px 48px}
h1{font:400 32px/1.15 'DM Serif Display',serif;color:var(--vino);margin:0 0 12px}
h2{font:400 24px/1.2 'DM Serif Display',serif;color:var(--vino);margin:32px 0 12px}
.lead{font-size:18px;margin:0 0 18px}
.btn{display:inline-block;background:var(--baya);color:#fff;text-decoration:none;font-weight:500;padding:13px 22px;border-radius:999px}
.btn.sec{background:#fff;color:var(--baya);border:1px solid var(--baya);margin-left:8px}
.datos{display:flex;flex-wrap:wrap;gap:8px;padding:0;margin:18px 0;list-style:none}
.datos li{background:var(--hueso);border-radius:999px;padding:5px 12px;font-size:14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px;padding:0;margin:0;list-style:none}
.grid a{color:var(--tinta);text-decoration:none;display:block}
.grid img{width:100%;aspect-ratio:1;object-fit:cover;background:var(--hueso);border-radius:10px;display:block}
.grid .n{font-size:15px;margin:8px 0 2px;line-height:1.3}
.grid .p{font-weight:500;font-variant-numeric:tabular-nums}
.grid .e{font-size:13px;color:var(--tinta-2)}
.grid .e.ya{color:var(--verde);font-weight:500}
.marcas{columns:2 180px;padding:0;margin:0;list-style:none}
.marcas li{padding:4px 0;break-inside:avoid}
.marcas a{color:var(--tinta)}
.marcas small{color:var(--tinta-2)}
details{border-bottom:1px solid var(--linea);padding:12px 0}
summary{cursor:pointer;font-weight:500}
details p{margin:8px 0 0;color:var(--tinta-2)}
.cta{background:var(--hueso);border-radius:14px;padding:20px;margin:32px 0 0}
.cta p{margin:0 0 12px}
footer{text-align:center;color:var(--tinta-2);font-size:14px;padding:24px 16px;border-top:1px solid var(--linea)}
footer a{color:var(--tinta-2)}
@media(max-width:520px){h1{font-size:27px}.btn.sec{margin:10px 0 0}}
</style>
</head>
<body>
<header><a class="logo" href="/">avellana studio</a><nav><a href="/marcas">Marcas</a><a href="/preguntas">Preguntas</a></nav></header>
<main>
${cuerpo}
<div class="cta">
  <p><b>¿Tienes dudas o quieres pedir?</b> Escríbenos al WhatsApp <b>${esc(TIENDA.whatsappVisible)}</b>. Te confirmamos precio, tono y entrega.</p>
  <a class="btn" href="${esc(linkWhats(textoWhats))}" rel="noopener">Escribir por WhatsApp</a><a class="btn sec" href="/">Ver la tienda</a>
</div>
</main>
<footer>Avellana Studio · Maquillaje y skincare en Costa Rica · WhatsApp ${esc(TIENDA.whatsappVisible)} · ${esc(TIENDA.zona)} · <a href="/marcas">Marcas</a> · <a href="/preguntas">Preguntas frecuentes</a> · <a href="/politicas.html">Políticas</a></footer>
</body>
</html>`;
}

export function tarjetas(grupos) {
  return `<ul class="grid">${grupos.map(g => `<li><a href="/p/${g.slug}">
  ${g.foto ? `<img src="${esc(g.foto.replace(/=w\d+(-rw)?$/, '=w400-rw'))}" alt="${esc(g.nombre + ' de ' + g.marca)}" loading="lazy" width="400" height="400">` : ''}
  <p class="n">${esc(g.nombre)}</p>
  <span class="p">${g.min === g.max ? esc(colones(g.min)) : 'Desde ' + esc(colones(g.min))}</span><br>
  <span class="e${g.conStock ? ' ya' : ''}">${g.conStock ? 'Entrega inmediata' : 'Por encargo'}</span>
</a></li>`).join('')}</ul>`;
}

export const respuestaHtml = html => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600' } });
