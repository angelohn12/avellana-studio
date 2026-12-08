// Cloudflare Pages Function: /api/catalogo
//
// Antes, la tienda le preguntaba directo a Google Apps Script en cada visita.
// Apps Script a veces responde lento o falla bajo carga (cuenta gratuita,
// límite de ejecuciones simultáneas) — eso dejaba a las clientas viendo el
// catálogo de ejemplo en vez del real.
//
// Ahora esta función hace de intermediario: guarda una copia del catálogo
// en el borde de Cloudflare (compartida entre TODAS las visitas, no una
// por navegador) y la reparte así:
//
//   · Copia de menos de 2 minutos  → se entrega tal cual, sin tocar Apps Script.
//   · Copia de más de 2 min (hasta 24 h) → se entrega AL INSTANTE y, por
//                                    detrás, se pide una nueva a Apps Script.
//   · Sin copia en el borde         → se espera a Apps Script como máximo
//                                    ESPERA_MAX_MS; si no llega a tiempo se
//                                    entrega catalogo-respaldo.json (copia
//                                    publicada con la tienda) y la lectura
//                                    sigue por detrás para la próxima visita.
//
// Por qué (14/10/2026): con pocas visitas, Cloudflare bota la copia del
// borde o la copia pasaba de 30 min, y la siguiente clienta esperaba a
// Apps Script en frío: se midieron 13–20 s. Nadie que llega de un anuncio
// espera eso. Una copia de minutos u horas se corrige sola en segundos,
// y el pedido igual se confirma por WhatsApp.
//
// Antes la copia se guardaba con "max-age=300": Cloudflare la botaba a los
// 5 min y el plan B de "copia vieja si Apps Script falla" nunca tenía qué
// entregar. Ahora el borde la guarda 24 h y la frescura la decide este
// archivo con la marca x-cacheado-en.
//
// Mismo patrón que /api/proxy de belleza-panel — no reinventar si se toca.

const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxQVdDsH_Qgg9MnRgb0rDyzYPkvRESEi2FGD-ENHeT9L7CMbZl_xTaVxDs0wfNe3tflMg/exec';
const FRESCURA_MS = 8 * 1000;               // hasta acá la copia es "fresca": se entrega tal cual
const TOPE_RENOVAR_DETRAS_MS = 90 * 1000; // entre 1 y 3 min: se entrega ya y se renueva por detrás
const ESPERA_MAX_MS = 12000;                // copia más vieja (o sin copia): se espera a Apps Script (tarda 4-6 s)
const VIDA_EN_BORDE_S = 24 * 60 * 60;       // cuánto Cloudflare conserva la copia (solo como plan B)
const NAVEGADOR_S = 5;                      // cuánto la reutiliza el navegador de la clienta

// Indicador de diagnóstico (x-kv): dice si la función ve el KV y si el último guardado falló.
let KV_ULTIMO = 'sin-intentos';
let ORIGEN = '';
export async function onRequest(context) {
  const r = await atender(context);
  const h = new Headers(r.headers);
  h.set('x-kv', (context.env && context.env.CATALOGO ? 'enlazado' : 'sin-binding') + '; ' + KV_ULTIMO);
  h.set('x-origen', ORIGEN);
  return new Response(r.body, { status: r.status, headers: h });
}

async function atender(context) {
  const { request } = context;

  if (request.method !== 'GET') {
    return json({ ok: false, error: 'method not allowed' }, 405);
  }

  const cache = caches.default;
  const url = new URL(request.url);
  // La clave NO incluye el query string ni las cabeceras de quien pide: la respuesta es
  // siempre la misma, y con una clave por variante cualquiera podía forzar una lectura
  // del Sheet por petición (?x=1, ?x=2…) y llenar el borde de copias.
  const cacheKey = new Request(url.origin + url.pathname, { method: 'GET' });
  // Marca de "ya hay alguien renovando la copia": evita que 20 visitas
  // seguidas disparen 20 pedidos a Apps Script a la vez.
  const marcaKey = new Request(url.origin + '/__catalogo_renovando', { method: 'GET' });

  // REGLA (05/11/2026): el stock que ve la clienta tiene que estar al día. Una copia de
  // más de 3 minutos NUNCA se entrega como si fuera buena: se espera a Apps Script
  // (4-6 s) y solo si no responde se entrega la copia vieja MARCADA (x-catalogo: viejo
  // o respaldo), para que la tienda siga reintentando hasta tener la fresca.
  // Caso real: la tienda mostró una vaselina "disponible" que ya estaba vendida porque
  // una visita sin copia en el borde cayó al respaldo de hacía una semana.

  // 1. ¿Hay algo guardado en el borde de Cloudflare?
  const cachedLocal = await cache.match(cacheKey);
  const edadLocal = cachedLocal ? Date.now() - Number(cachedLocal.headers.get('x-cacheado-en') || 0) : Infinity;

  // KV (opcional): si el borde de ESTE centro de datos no tiene copia buena, se mira la copia
  // compartida por todos los centros (Cloudflare KV, binding CATALOGO). Sin binding no hace nada.
  let cachedResp = cachedLocal, edad = edadLocal;
  if (context.env && context.env.CATALOGO && (!cachedLocal || edadLocal >= TOPE_RENOVAR_DETRAS_MS)) {
    const kv = await leerKV(context.env);
    if (kv && (!cachedLocal || kv.t > Number(cachedLocal.headers.get('x-cacheado-en') || 0))) {
      cachedResp = new Response(kv.text, { headers: { 'content-type': 'application/json', 'x-cacheado-en': String(kv.t) } });
      edad = Date.now() - kv.t;
      context.waitUntil(cache.put(cacheKey, new Response(kv.text, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=' + VIDA_EN_BORDE_S, 'x-cacheado-en': String(kv.t) } })));
    }
  }

  ORIGEN = (cachedResp === cachedLocal ? 'borde' : 'kv') + ' edad=' + (isFinite(edad) ? Math.round(edad / 1000) + 's' : 'sin-copia') + ' local=' + (isFinite(edadLocal) ? Math.round(edadLocal / 1000) + 's' : 'no');

  // 1a. Fresca: directo, sin tocar Apps Script
  if (cachedResp && edad < FRESCURA_MS) return paraNavegador(cachedResp, 'fresco');

  // 1b. De hace pocos minutos: se entrega ya y se renueva por detrás
  if (cachedResp && edad < TOPE_RENOVAR_DETRAS_MS) {
    if (!(await cache.match(marcaKey))) {
      context.waitUntil((async () => {
        await cache.put(marcaKey, new Response('1', { headers: { 'cache-control': 'public, max-age=8' } }));
        try { await renovar(cache, cacheKey, context.env); } catch (err) { /* la copia sigue sirviendo unos minutos */ }
      })());
    }
    return paraNavegador(cachedResp, 'fresco');
  }

  // 2. (20/11/2026) NUNCA se hace esperar a la clienta. Copia vieja o sin copia: se entrega
  //    AL INSTANTE lo que haya, marcado ('viejo' o 'respaldo'), y la lectura de la copia
  //    nueva corre por detrás. La tienda pinta ya y se corrige sola en segundos; comprar
  //    queda en pausa hasta que llegue la fresca (ver agregar() en index.html).
  const yaRenovando = !!(await cache.match(marcaKey));
  if (!yaRenovando) {
    context.waitUntil((async () => {
      await cache.put(marcaKey, new Response('1', { headers: { 'cache-control': 'public, max-age=8' } }));
      try { await renovar(cache, cacheKey, context.env); } catch (err) { /* se reintenta en la próxima visita */ }
    })());
  }
  if (cachedResp) return paraNavegador(cachedResp, 'viejo');
  const respaldo = await leerRespaldo(context, url);
  if (respaldo) return respaldo;
  // Sin copia y sin respaldo (no debería pasar): no queda más que esperar a Apps Script
  try {
    const text = await renovar(cache, cacheKey, context.env);
    return paraNavegador(new Response(text, { headers: { 'content-type': 'application/json' } }), 'fresco');
  } catch (err) {
    return json({ ok: false, error: 'no se pudo cargar el catálogo: ' + (err && err.message || String(err)) }, 502);
  }
}

// Sondea el borde hasta que aparezca una copia más nueva que "desde" (la está guardando
// otra visita) o se acabe la espera.
async function esperarCopiaNueva(cache, cacheKey, desde) {
  while (Date.now() - desde < ESPERA_MAX_MS) {
    await new Promise(r => setTimeout(r, 600));
    const c = await cache.match(cacheKey);
    if (c && Number(c.headers.get('x-cacheado-en') || 0) >= desde - 2000) return { text: await c.text() };
  }
  return { tarde: true };
}

// catalogo-respaldo.json: copia del catálogo que se publica con la tienda.
// Se marca con x-catalogo: respaldo para que el navegador no la guarde.
async function leerRespaldo(context, url) {
  try {
    const r = await context.env.ASSETS.fetch(new Request(url.origin + '/catalogo-respaldo.json'));
    if (!r.ok) return null;
    const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store', 'x-catalogo': 'respaldo' });
    return new Response(r.body, { status: 200, headers: h });
  } catch (err) { return null; }
}

// Pide el catálogo a Apps Script, lo valida y lo guarda en el borde.
async function renovar(cache, cacheKey, env) {
  const text = await fetchFollow(APPS_SCRIPT_URL + '?accion=catalogo', { method: 'GET' });
  const data = JSON.parse(text); // valida que sea JSON de verdad antes de guardarlo
  if (!data || !data.ok || !Array.isArray(data.productos)) throw new Error('respuesta sin catálogo válido');
  await cache.put(cacheKey, new Response(text, {
    headers: {
      'content-type': 'application/json',
      'cache-control': 'public, max-age=' + VIDA_EN_BORDE_S,
      'x-cacheado-en': String(Date.now())
    }
  }));
  await guardarKV(env, text);
  return text;
}

// Cloudflare KV (opcional): copia compartida por TODOS los centros de datos.
// 08/12/2026: Cloudflare avisó «50 % del límite diario de KV». El plan gratis permite 1.000
// escrituras al día y antes se escribían 2 llaves cada 2 min (hasta 1.440/día con visitas
// constantes + el monitor de GitHub cada 15 min). Ahora: UNA sola llave con la hora guardada
// como metadato, y solo si la copia de KV tiene más de 10 min → máximo 144 escrituras/día.
// No afecta el stock que ve la clienta: la frescura se sigue midiendo con la hora real de la
// copia, y una copia vieja se entrega marcada y se renueva desde Apps Script.
const KV_CADA_MS = 10 * 60 * 1000;
async function leerKV(env) {
  try {
    const r = await env.CATALOGO.getWithMetadata('catalogo');
    const t = Number(r && r.metadata && r.metadata.t) || 0;
    return r && r.value && t ? { text: r.value, t } : null;
  } catch (err) { return null; }
}
async function guardarKV(env, text) {
  try {
    if (!env || !env.CATALOGO) return;
    const r = await env.CATALOGO.getWithMetadata('catalogo', { type: 'stream' });
    if (r && r.value) { try { await r.value.cancel(); } catch (e) {} } // solo interesa la hora, no el contenido
    const t = Number(r && r.metadata && r.metadata.t) || 0;
    if (Date.now() - t < KV_CADA_MS) { KV_ULTIMO = 'reciente'; return; }
    await env.CATALOGO.put('catalogo', text, { expirationTtl: 7 * 24 * 3600, metadata: { t: Date.now() } });
    KV_ULTIMO = 'guardado';
  } catch (err) { KV_ULTIMO = 'error: ' + String(err && err.message || err).slice(0, 80); /* KV es un extra: si falla, la tienda sigue igual */ }
}

// Lo que ve el navegador: una copia con vida corta. Si la copia es vieja o de respaldo
// (estado != 'fresco') no se guarda en el navegador y se marca en x-catalogo.
function paraNavegador(resp, estado) {
  const h = new Headers(resp.headers);
  h.set('cache-control', estado === 'fresco' ? 'public, max-age=' + NAVEGADOR_S : 'no-store');
  h.set('x-catalogo', estado || 'fresco');
  return new Response(resp.body, { status: resp.status, headers: h });
}

// Sigue redirects manualmente hasta 5 saltos — Apps Script devuelve 302
// hacia script.googleusercontent.com, y `redirect:'follow'` da problemas
// en el runtime de Cloudflare Workers.
async function fetchFollow(url, init) {
  let r = await fetch(url, Object.assign({}, init, { redirect: 'manual' }));
  for (let i = 0; i < 5; i++) {
    if (r.status !== 301 && r.status !== 302 && r.status !== 303 && r.status !== 307 && r.status !== 308) break;
    const loc = r.headers.get('location');
    if (!loc) break;
    r = await fetch(loc, { method: 'GET', redirect: 'manual' });
  }
  return await r.text();
}

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { 'content-type': 'application/json' }
  });
}
