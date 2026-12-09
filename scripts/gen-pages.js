/*
 * gen-pages.js — genera las 7 paginas de servicio (servicios/*.html) y servicios/index.html (redirect),
 * las paginas por tipo de negocio (sectores/*.html, contenido en scripts/sectores.js), la pagina del producto
 * estrella lazy-commerce/index.html (contenido en scripts/commerce.js), llms.txt y llms-full.txt.
 *
 * ADVERTENCIA: SOBRESCRIBE servicios/*.html por completo. Cualquier cambio hecho a mano en esos
 * archivos se pierde al correrlo. Los cambios a las paginas de servicio se hacen AQUI (plantilla,
 * textos SEO, h1/lead, iconos) y luego se regenera.
 *
 * Cuando correrlo: al cambiar la plantilla comun (nav, footer, chat, <head>, versiones ?v=N de
 * css/js), los textos de cabecera de un servicio, o al agregar/quitar un servicio.
 * Tambien hay que correrlo al cambiar precios, niveles o features en servicios.js: el HTML sale
 * ya pintado en espanol (tarjetas, notas, preguntas frecuentes y schema) para que Google y los
 * robots de IA, que muchas veces no ejecutan JavaScript, lean los precios. service-page.js lo
 * vuelve a pintar igual en el navegador. Tambien regenera llms.txt (resumen para IAs).
 *
 * Uso (desde la raiz del repo):   node scripts/gen-pages.js
 * Probar sin tocar el repo:       node scripts/gen-pages.js <carpeta-de-salida>
 * Despues de correrlo: revisar `git diff servicios/` antes de hacer commit.
 */
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const SITE = 'https://lazycompanies.com';

// catalogo (servicios.js) y render de las tarjetas (service-page.js), los mismos que usa el navegador
global.window = global.window || {};
require(path.join(__dirname, '..', 'servicios.js'));
const C = global.window.LazyCatalog;
const { makeView } = require(path.join(__dirname, '..', 'service-page.js'));
const SECTORES = require('./sectores.js');
const LC = require('./commerce.js');   // Lazy Commerce (producto estrella)

const ICONS = {
  web: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M7 6.5h.01M10 6.5h.01"/>',
  crm: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="6" rx="1"/>',
  agentes: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V16h-.5A2.5 2.5 0 0 1 4 13.5z"/><path d="M7.5 10.2h2l1.5-3.2 2 6.4 1.5-3.2h2"/>',
  conversion: '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>',
  agendamiento: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  apps: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10 5.5h4M10.5 18.5h3"/>',
  procesos: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="12" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8.5 6H13a3 3 0 0 1 3 3v.5M8.5 18H13a3 3 0 0 0 3-3v-.5"/>'
};

const S = [
  { key:'web', faqWhat:{es:'una página web a la medida',en:'a custom website'}, num:'01',
    name:{es:'Web',en:'Web'},
    title:'Páginas web y sistemas web a la medida | Lazy Company',
    desc:'Páginas y sistemas web a la medida en Colombia: desde una web profesional hasta webs con IA, CRM y automatizaciones. Niveles de solución y rangos de inversión en COP.',
    ogdesc:'Webs a la medida, conectadas a CRM, agendamiento e IA. Explora niveles y rangos de inversión.',
    h1:{es:'Una web que <em>captura, responde y convierte</em>',en:'A website that <em>captures, responds and converts</em>'},
    lead:{es:'Sitios y sistemas web construidos a la medida. No vendemos plantillas: diseñamos y conectamos tu web con lo que tu negocio necesita para vender.',en:'Custom-built websites and web systems. We don’t sell templates: we design and connect your site to whatever your business needs to sell.'},
    drives:{es:'Tipo y complejidad del proyecto',en:'Project type and complexity'},
    sdesc:'Sitios y sistemas web a la medida, con diseño personalizado, CRM, automatizaciones, agendamiento e inteligencia artificial.' },
  { key:'crm', faqWhat:{es:'implementar un CRM',en:'implementing a CRM'}, num:'02',
    name:{es:'CRM',en:'CRM'},
    title:'Implementación de CRM con automatización e IA | Lazy Company',
    desc:'Implementamos, personalizamos, automatizamos y conectamos tu CRM: pipeline, seguimiento automático, WhatsApp e IA. Niveles y rangos de inversión en COP.',
    ogdesc:'Implementación de CRM con automatizaciones, WhatsApp e IA. Explora niveles y rangos de inversión.',
    h1:{es:'Un CRM <em>implementado, automatizado y conectado</em>',en:'A CRM that is <em>implemented, automated and connected</em>'},
    lead:{es:'No somos un software CRM: implementamos, personalizamos, automatizamos y conectamos el CRM de tu operación comercial con el resto de tus herramientas.',en:'We’re not CRM software: we implement, customize, automate and connect the CRM behind your sales operation with the rest of your tools.'},
    drives:{es:'Nivel de implementación, automatización e IA',en:'Implementation level, automation and AI'},
    sdesc:'Implementación, personalización, automatización y conexión de CRM con WhatsApp, email, APIs e inteligencia artificial.' },
  { key:'agentes', faqWhat:{es:'un agente de IA para WhatsApp',en:'an AI agent for WhatsApp'}, num:'03',
    name:{es:'Agentes Automatizados',en:'Automated Agents'},
    title:'Agentes de IA para WhatsApp y web | Lazy Company',
    desc:'Agentes de IA que atienden, califican y agendan por WhatsApp, Instagram y web, 24/7. Tres planes (Esencial, Automatizado e Integrado) con implementación y operación mensual en COP.',
    ogdesc:'Agentes de IA para WhatsApp, Instagram y web. Tres planes con implementación y operación mensual.',
    h1:{es:'Agentes de IA que <em>atienden, califican y agendan</em>',en:'AI agents that <em>answer, qualify and schedule</em>'},
    lead:{es:'Agentes de IA entrenados con tu información que atienden, califican y agendan por WhatsApp o web, las 24 horas. Separamos siempre lo que pagas una vez (implementación) de lo que pagas cada mes (operación).',en:'AI agents trained on your information that answer, qualify and schedule via WhatsApp or web, 24/7. We always separate what you pay once (implementation) from what you pay monthly (operation).'},
    drives:{es:'Implementación + conversaciones mensuales',en:'Implementation + monthly conversations'},
    sdesc:'Agentes de inteligencia artificial para WhatsApp y web que atienden, califican leads y agendan, con implementación única y operación mensual.' },
  { key:'conversion', faqWhat:{es:'un sistema de conversión de ventas',en:'a sales conversion system'}, num:'04',
    name:{es:'Conversión de Ventas',en:'Sales Conversion'},
    title:'Sistemas de conversión de ventas con IA | Lazy Company',
    desc:'Sistemas que capturan, califican, siguen y convierten leads automáticamente: CRM, WhatsApp, agentes de IA y automatización del funnel. Rangos de inversión en COP.',
    ogdesc:'Capturamos, calificamos, seguimos y convertimos leads automáticamente. Explora niveles y rangos.',
    h1:{es:'Sistemas que <em>convierten leads</em> automáticamente',en:'Systems that <em>convert leads</em> automatically'},
    lead:{es:'Construimos sistemas que capturan, califican, siguen y convierten leads automáticamente.',en:'We build systems that capture, qualify, follow up and convert leads automatically.'},
    drives:{es:'Complejidad del funnel y de las automatizaciones',en:'Funnel and automation complexity'},
    sdesc:'Sistemas de captura, calificación, seguimiento y conversión automática de leads con CRM, WhatsApp, email e inteligencia artificial.' },
  { key:'agendamiento', faqWhat:{es:'un sistema de agendamiento automático',en:'an automated scheduling system'}, num:'05',
    name:{es:'Agendamiento',en:'Scheduling'},
    title:'Sistemas de agendamiento automático con IA | Lazy Company',
    desc:'Citas que se agendan, confirman, recuerdan y reprograman solas, conectadas a tu CRM y WhatsApp, con agentes de IA opcionales. Rangos de inversión en COP.',
    ogdesc:'Citas que se agendan, confirman y reprograman solas. Explora niveles y rangos de inversión.',
    h1:{es:'Citas que se <em>agendan solas</em>',en:'Appointments that <em>book themselves</em>'},
    lead:{es:'Sistemas de citas que se agendan, confirman, recuerdan y reprograman solos, conectados a tu CRM y a tus canales.',en:'Appointment systems that book, confirm, remind and reschedule on their own, connected to your CRM and channels.'},
    drives:{es:'Complejidad del sistema y cantidad de integraciones',en:'System complexity and number of integrations'},
    sdesc:'Sistemas de agendamiento automático con confirmaciones, recordatorios y reprogramaciones, conectados a CRM, WhatsApp e inteligencia artificial.' },
  { key:'procesos', faqWhat:{es:'automatizar procesos internos',en:'automating internal processes'}, num:'06',
    name:{es:'Procesos Internos',en:'Internal Processes'},
    title:'Automatización de procesos internos con IA | Lazy Company',
    desc:'Automatizamos las tareas y procesos que hoy consumen horas de tu equipo: integraciones entre herramientas, APIs, documentos e IA. Rangos de inversión en COP.',
    ogdesc:'Automatizamos las tareas y procesos que hoy consumen horas de tu equipo. Explora niveles y rangos.',
    h1:{es:'Automatizamos lo que hoy <em>consume horas de tu equipo</em>',en:'We automate what today <em>consumes your team’s hours</em>'},
    lead:{es:'Automatizamos las tareas y procesos que hoy consumen horas de tu equipo.',en:'We automate the tasks and processes that today consume your team’s hours.'},
    drives:{es:'Complejidad del proceso y cantidad de sistemas conectados',en:'Process complexity and number of connected systems'},
    sdesc:'Automatización de procesos internos con integraciones entre herramientas, APIs, bases de datos, documentos e inteligencia artificial.' },
  { key:'apps', faqWhat:{es:'desarrollar una app',en:'developing an app'}, num:'07',
    name:{es:'Apps',en:'Apps'},
    title:'Desarrollo de apps: web app, PWA y app nativa iOS/Android | Lazy Company',
    desc:'Web apps, PWA y apps nativas para iOS y Android: tres tipos de aplicación con implementación y mantenimiento en COP. Elige el que tu negocio necesita.',
    ogdesc:'Web app simple, PWA o app nativa iOS/Android. Explora los tres tipos de aplicación y sus valores de referencia.',
    h1:{es:'Tu negocio en el <em>celular de tus clientes</em>',en:'Your business on <em>your customers’ phones</em>'},
    lead:{es:'Desde una web app simple hasta una app nativa en las tiendas: construimos el tipo de aplicación que tu negocio necesita para estar en el celular de tus clientes.',en:'From a simple web app to a native app in the stores: we build the type of application your business needs to be on your customers’ phones.'},
    drives:{es:'Tipo de aplicación y plataformas',en:'Application type and platforms'},
    sdesc:'Desarrollo de web apps, PWA y aplicaciones nativas para iOS y Android, con implementación y mantenimiento mensual.' }
];

const attr = s => s.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
const bi = o => `data-es="${attr(o.es)}" data-en="${attr(o.en)}"`;

const EXPLAINER = `
<section class="wrap">
  <div class="explainer">
    <h2 data-es="¿Qué es una conversación?" data-en="What is a conversation?">¿Qué es una conversación?</h2>
    <div class="explainer-grid">
      <div>
        <p data-es="Una conversación es una interacción iniciada por un usuario con el agente dentro de una ventana de atención de 24 horas por canal. Mensajes consecutivos del mismo usuario dentro de esa ventana cuentan como una conversación, no como mensajes individuales." data-en="A conversation is an interaction started by a user with the agent within a 24-hour service window per channel. Consecutive messages from the same user within that window count as one conversation, not as individual messages.">Una conversación es una interacción iniciada por un usuario con el agente dentro de una ventana de atención de 24 horas por canal. Mensajes consecutivos del mismo usuario dentro de esa ventana cuentan como una conversación, no como mensajes individuales.</p>
        <p class="fine" data-es="Esta definición es comercial y puede diferir de las reglas de medición de WhatsApp/Meta u otros proveedores." data-en="This definition is commercial and may differ from the measurement rules of WhatsApp/Meta or other providers.">Esta definición es comercial y puede diferir de las reglas de medición de WhatsApp/Meta u otros proveedores.</p>
        <p class="fine" data-es="Al superar el cupo de conversaciones, se evalúa en conjunto una ampliación del plan antes de generar cargos adicionales." data-en="When the conversation quota is exceeded, a plan upgrade is assessed together with you before any additional charges are generated.">Al superar el cupo de conversaciones, se evalúa en conjunto una ampliación del plan antes de generar cargos adicionales.</p>
      </div>
      <div class="mini-chat" role="img" aria-label="Ejemplo de una conversación">
        <div class="bub c" data-es="Hola, quiero saber el precio." data-en="Hi, I’d like to know the price.">Hola, quiero saber el precio.</div>
        <div class="bub a" data-es="Claro, ¿qué producto te interesa?" data-en="Sure, which product are you interested in?">Claro, ¿qué producto te interesa?</div>
        <div class="bub c" data-es="El plan premium." data-en="The premium plan.">El plan premium.</div>
        <div class="bub a" data-es="Te explico..." data-en="Let me explain...">Te explico...</div>
        <div class="mini-chat-eq" data-es="= 1 conversación, no 4 mensajes" data-en="= 1 conversation, not 4 messages">= 1 conversación, no 4 mensajes</div>
      </div>
    </div>
  </div>
</section>
`;

const CALC = `
<section class="wrap calc" id="calcula-tu-plan">
  <div class="calc-head">
    <span class="label" style="text-align:left;" data-es="Herramienta" data-en="Tool">Herramienta</span>
    <h2 data-es="Calcula <em>tu plan</em>" data-en="Calculate <em>your plan</em>">Calcula <em>tu plan</em></h2>
    <p data-es="Elige el volumen de conversaciones y el modelo de IA para estimar tu implementación y tu mensualidad. Complementa los tres planes de arriba." data-en="Choose your conversation volume and AI model to estimate your implementation and monthly fee. It complements the three plans above.">Elige el volumen de conversaciones y el modelo de IA para estimar tu implementación y tu mensualidad. Complementa los tres planes de arriba.</p>
  </div>
  <div id="agent-calc"></div>
</section>
`;

const COMPARE = `
<section class="wrap compare" id="tipos-de-app">
  <div class="compare-head">
    <h2 data-es="¿Qué tipo de app <em>necesitas</em>?" data-en="What type of app <em>do you need</em>?">¿Qué tipo de app <em>necesitas</em>?</h2>
    <p data-es="Cada nivel corresponde a un tipo de aplicación distinto, no a un tamaño. Estas son sus diferencias." data-en="Each level is a different type of application, not a different size. Here is how they differ.">Cada nivel corresponde a un tipo de aplicación distinto, no a un tamaño. Estas son sus diferencias.</p>
  </div>
  <div class="compare-grid">
    <article class="cmp">
      <span class="cmp-tier" data-es="Esencial" data-en="Essential">Esencial</span>
      <h3 data-es="Web App Simple" data-en="Simple Web App">Web App Simple</h3>
      <dl>
        <dt data-es="Qué es" data-en="What it is">Qué es</dt><dd data-es="Un sitio optimizado para verse y sentirse como app en el celular: responsive, sin instalación ni funciones offline." data-en="A site optimized to look and feel like an app on mobile: responsive, with no installation and no offline features.">Un sitio optimizado para verse y sentirse como app en el celular: responsive, sin instalación ni funciones offline.</dd>
        <dt data-es="Para qué sirve" data-en="What it’s for">Para qué sirve</dt><dd data-es="Lanzar rápido una experiencia móvil: consultas, formularios y servicios sencillos para tus clientes." data-en="Launching a mobile experience quickly: lookups, forms and simple services for your customers.">Lanzar rápido una experiencia móvil: consultas, formularios y servicios sencillos para tus clientes.</dd>
        <dt data-es="Diferencia clave" data-en="Key difference">Diferencia clave</dt><dd class="key" data-es="La más económica y la más rápida de lanzar." data-en="The most affordable and the fastest to launch.">La más económica y la más rápida de lanzar.</dd>
      </dl>
    </article>
    <article class="cmp">
      <span class="cmp-tier" data-es="Automatizado · Recomendado" data-en="Automated · Recommended">Automatizado · Recomendado</span>
      <h3 data-es="PWA (Progressive Web App)" data-en="PWA (Progressive Web App)">PWA (Progressive Web App)</h3>
      <dl>
        <dt data-es="Qué es" data-en="What it is">Qué es</dt><dd data-es="Una aplicación web instalable desde el navegador: funciona offline y puede enviar notificaciones push, sin pasar por las tiendas de apps." data-en="A web application installable from the browser: it works offline and can send push notifications, without going through app stores.">Una aplicación web instalable desde el navegador: funciona offline y puede enviar notificaciones push, sin pasar por las tiendas de apps.</dd>
        <dt data-es="Para qué sirve" data-en="What it’s for">Para qué sirve</dt><dd data-es="Dar una experiencia tipo app, con ícono en el celular y avisos, sin el costo ni los tiempos de publicar en las tiendas." data-en="Delivering an app-like experience, with a phone icon and notifications, without the cost or lead time of publishing in the stores.">Dar una experiencia tipo app, con ícono en el celular y avisos, sin el costo ni los tiempos de publicar en las tiendas.</dd>
        <dt data-es="Diferencia clave" data-en="Key difference">Diferencia clave</dt><dd class="key" data-es="El balance entre alcance y funcionalidad." data-en="The balance between reach and functionality.">El balance entre alcance y funcionalidad.</dd>
      </dl>
    </article>
    <article class="cmp">
      <span class="cmp-tier" data-es="Integrado" data-en="Integrated">Integrado</span>
      <h3 data-es="App Nativa iOS/Android" data-en="Native iOS/Android App">App Nativa iOS/Android</h3>
      <dl>
        <dt data-es="Qué es" data-en="What it is">Qué es</dt><dd data-es="Una app real publicada en App Store y/o Google Play, con acceso a funciones nativas del dispositivo." data-en="A real app published on the App Store and/or Google Play, with access to native device features.">Una app real publicada en App Store y/o Google Play, con acceso a funciones nativas del dispositivo.</dd>
        <dt data-es="Para qué sirve" data-en="What it’s for">Para qué sirve</dt><dd data-es="Ofrecer la mejor experiencia posible y tener presencia en las tiendas oficiales." data-en="Offering the best possible experience and having a presence in the official stores.">Ofrecer la mejor experiencia posible y tener presencia en las tiendas oficiales.</dd>
        <dt data-es="Diferencia clave" data-en="Key difference">Diferencia clave</dt><dd class="key" data-es="Máximo rendimiento y presencia en tiendas, pero es la más costosa y la más lenta de aprobar." data-en="Maximum performance and store presence, but it is the most expensive and the slowest to get approved.">Máximo rendimiento y presencia en tiendas, pero es la más costosa y la más lenta de aprobar.</dd>
      </dl>
    </article>
  </div>
</section>
`;

const view = (key, l) => makeView(C, key, () => l);
const tierName = (v, l) => v.name[l] + (v.sub ? ` (${v.sub[l]})` : '');
const sentence = x => /[.!?]$/.test(x) ? x : x + '.';
const lower1 = x => x.charAt(0).toLowerCase() + x.slice(1);

// Preguntas frecuentes de cada servicio: solo datos que ya estan publicados (precios, features, notas).
function faqs(s){
  const out = [];
  const add = (q, a) => out.push({q, a});
  const cat = C.SERVICES[s.key], vs = cat.variants;
  const rec = vs.find(v => v.rec) || vs[0], recI = vs.indexOf(rec);
  const listOf = (v, l) => v.features.map(f => f === C.PREV
    ? (l === 'en' ? `everything in the ${vs[recI-1].name.en} level` : `todo lo del nivel ${vs[recI-1].name.es}`)
    : f[l]).join('; ');

  add({es:`¿Cuánto cuesta ${s.faqWhat.es} con Lazy Company?`, en:`How much does ${s.faqWhat.en} cost with Lazy Company?`},
      {es:`Hay ${vs.length} niveles con valores de referencia en pesos colombianos. ` + vs.map(v => `${tierName(v,'es')}: ${view(s.key,'es').describe(v,'es')}`).join('. ') + '. ' + C.NOTE_RANGE.es,
       en:`There are ${vs.length} levels with reference prices (approximate USD; billed in Colombian pesos). ` + vs.map(v => `${tierName(v,'en')}: ${view(s.key,'en').describe(v,'en')}`).join('. ') + '. ' + C.NOTE_RANGE.en});
  add({es:`¿Qué incluye el nivel ${tierName(rec,'es')}?`, en:`What does the ${tierName(rec,'en')} level include?`},
      {es:sentence(`${sentence(rec.tag.es)} Detalle: ${listOf(rec,'es')}`), en:sentence(`${sentence(rec.tag.en)} Details: ${listOf(rec,'en')}`)});
  if(rec.excl) add({es:`¿Qué no incluye el nivel ${tierName(rec,'es')}?`, en:`What is not included in the ${tierName(rec,'en')} level?`},
      {es:sentence(rec.excl.map(x => x.es).join('; ')), en:sentence(rec.excl.map(x => x.en).join('; '))});
  add({es:'¿Hay costos adicionales?', en:'Are there additional costs?'},
      {es:(cat.extraNote ? cat.extraNote.es + ' ' : '') + C.NOTE_GENERAL.es, en:(cat.extraNote ? cat.extraNote.en + ' ' : '') + C.NOTE_GENERAL.en});
  add({es:'¿De qué depende el precio final?', en:'What does the final price depend on?'},
      {es:`Principalmente de: ${lower1(s.drives.es)}. ${C.NOTE_RANGE.es}`, en:`Mainly on: ${lower1(s.drives.en)}. ${C.NOTE_RANGE.en}`});
  return out;
}

const htmlEsc = x => String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

function faqSection(list){
  return `
<section class="wrap svc-faq" id="preguntas-frecuentes">
  <h2 data-es="Preguntas frecuentes" data-en="Frequently asked questions">Preguntas frecuentes</h2>
  <div class="svc-faq-list">
${list.map(f => `    <details class="svc-faq-item">
      <summary ${bi({es:htmlEsc(f.q.es), en:htmlEsc(f.q.en)})}>${htmlEsc(f.q.es)}</summary>
      <p ${bi({es:htmlEsc(f.a.es), en:htmlEsc(f.a.en)})}>${htmlEsc(f.a.es)}</p>
    </details>`).join('\n')}
  </div>
</section>
`;
}

// ---- piezas comunes de las paginas generadas (servicios/ y sectores/) ----
const WA_GENERAL = 'https://wa.me/573014112090?text=Hola%2C%20quiero%20automatizar%20mi%20negocio';
// o = {title, desc, ogdesc, url, ld}
const headHTML = o => `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">

<title${o.titleEn ? ` data-es="${attr(o.title)}" data-en="${attr(o.titleEn)}"` : ''}>${o.title}</title>
<meta name="description" content="${attr(o.desc)}">
<meta name="robots" content="index, follow">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<link rel="canonical" href="${o.url}">
<link rel="icon" href="../favicon.ico?v=3" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="../favicon-32.png?v=3">
<link rel="icon" type="image/png" sizes="16x16" href="../favicon-16.png?v=3">
<link rel="apple-touch-icon" sizes="180x180" href="../favicon-180.png?v=3">

<meta property="og:type" content="website">
<meta property="og:url" content="${o.url}">
<meta property="og:title" content="${attr(o.title)}">
<meta property="og:description" content="${attr(o.ogdesc)}">
<meta property="og:image" content="${SITE}/og-lazy.png">
<meta property="og:locale" content="es_CO">
<meta property="og:site_name" content="Lazy Company">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${attr(o.title)}">
<meta name="twitter:description" content="${attr(o.ogdesc)}">
<meta name="twitter:image" content="${SITE}/og-lazy.png">

<script type="application/ld+json">
${JSON.stringify(o.ld, null, 2)}
</script>

<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@300;400;500;600&family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400;1,500&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../brand.css?v=5">
<link rel="stylesheet" href="../service-page.css?v=10">${(o.css || []).map(h => `\n<link rel="stylesheet" href="${h}">`).join('')}
</head>
`;
const navHTML = active => { const wa = WA_GENERAL; return `<nav>
  <a class="logo" href="../index.html" aria-label="Lazy Company"><!-- PENDIENTE LOGO: images/brand/logo-lazy.svg es un vector AUTOTRAZADO desde la referencia aprobada del brand book (provisional). El archivo maestro debe revisarlo/redibujarlo A MANO un diseñador (curvas, ligadura "la", espaciado). Ver brand.css, bloque .logo --><span class="logo-mark" aria-hidden="true"></span></a>
  <ul class="nav-links">
    <li><a href="../index.html" data-es="Inicio" data-en="Home">Inicio</a></li>
    <li><a${active==='commerce' ? ' class="active"' : ''} href="../lazy-commerce/">Lazy Commerce</a></li>
    <li><a${active==='servicios' ? ' class="active"' : ''} href="../servicios.html" data-es="Servicios" data-en="Services">Servicios</a></li>
    <li><a href="../nosotros.html" data-es="Nosotros" data-en="About">Nosotros</a></li>
    <li><a class="nav-cta" href="${wa}" target="_blank" data-es="Hablar por WhatsApp" data-en="Talk on WhatsApp">Hablar por WhatsApp</a></li>
    <li><button id="lang-toggle" aria-label="Change language">EN</button></li>
  </ul>
  <button class="lang-toggle-m" aria-label="Change language">EN</button>
  <button class="nav-hamburger" id="hamburger" aria-label="Menu" onclick="toggleMobileMenu()"><span></span><span></span><span></span></button>
</nav>

<div class="mobile-menu" id="mobile-menu">
  <a href="../index.html" data-es="Inicio" data-en="Home">Inicio</a>
  <a href="../lazy-commerce/">Lazy Commerce</a>
  <a href="../servicios.html" data-es="Servicios" data-en="Services">Servicios</a>
  <a href="../nosotros.html" data-es="Nosotros" data-en="About">Nosotros</a>
  <a class="m-cta" href="${wa}" target="_blank" data-es="Hablar por WhatsApp" data-en="Talk on WhatsApp">Hablar por WhatsApp</a>
</div>

`; };
const FOOTER = `<footer class="site-footer">
  <div class="footer-inner">
    <div class="footer-top">
      <a class="logo" href="../index.html" aria-label="Lazy Company"><!-- PENDIENTE LOGO: images/brand/logo-lazy.svg es un vector AUTOTRAZADO desde la referencia aprobada del brand book (provisional). El archivo maestro debe revisarlo/redibujarlo A MANO un diseñador (curvas, ligadura "la", espaciado). Ver brand.css, bloque .logo --><span class="logo-mark" aria-hidden="true"></span></a>
      <p class="footer-tag" data-es="Trabaja menos. Vende más. Vive mejor." data-en="Work less. Sell more. Live better.">Trabaja menos. Vende más. Vive mejor.</p>
    </div>
    <div class="footer-links">
      <a href="../index.html" data-es="Inicio" data-en="Home">Inicio</a>
      <a href="../lazy-commerce/">Lazy Commerce</a>
      <a href="../servicios.html" data-es="Servicios" data-en="Services">Servicios</a>
      <a href="../nosotros.html" data-es="Nosotros" data-en="About">Nosotros</a>
      <a href="https://wa.me/573014112090" target="_blank" rel="noopener" data-es="Contacto" data-en="Contact">Contacto</a>
    </div>
    <div class="footer-bottom">
      <span>© 2026 Lazy Company</span>
      <a href="../privacidad.html" data-es="Política de privacidad" data-en="Privacy policy">Política de privacidad</a>
    </div>
  </div>
</footer>

`;
const CHAT = `<div id="chat-widget">
  <div id="chat-box">
    <div id="chat-header">
      <div class="chat-avatar">S</div>
      <div class="chat-header-info">
        <span class="chat-name">Sofía</span>
        <span class="chat-status"><span class="status-dot"></span><span data-es="En línea · Lazy Company" data-en="Online · Lazy Company">En línea · Lazy Company</span></span>
      </div>
      <button id="chat-close" onclick="toggleChat()" aria-label="Cerrar chat">×</button>
    </div>
    <div id="chat-messages">
      <div class="msg sofia" data-es="¡Hola! Soy Sofía, asesora de Lazy Company. ¿En qué te puedo ayudar hoy?" data-en="Hi! I'm Sofía, Lazy Company's advisor. How can I help you today?">¡Hola! Soy Sofía, asesora de Lazy Company. ¿En qué te puedo ayudar hoy?</div>
    </div>
    <div id="chat-input-area">
      <textarea id="chat-input" placeholder="Escribe tu pregunta..." rows="1"></textarea>
      <button id="chat-send" onclick="sendMessage()" aria-label="Enviar"><svg viewBox="0 0 24 24"><path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/></svg></button>
    </div>
  </div>
  <button id="chat-toggle" onclick="toggleChat()" aria-label="Chat"><svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z"/></svg></button>
</div>

`;

function page(s){
  const url = `${SITE}/servicios/${s.key}.html`;
  const name = s.name.es;
  const cat = C.SERVICES[s.key], V = view(s.key, 'es'), sel = V.recIndex;
  const list = faqs(s);
  // precio de implementacion de cada nivel: valor fijo, "desde" o rango
  const priceOf = p => p.exact ? {price:String(p.min)}
    : {priceSpecification:{'@type':'PriceSpecification', priceCurrency:'COP', minPrice:String(p.min), ...(p.max ? {maxPrice:String(p.max)} : {})}};
  const lows = cat.variants.map(v => v.impl.min), highs = cat.variants.map(v => v.impl.max || v.impl.min);
  const ld = {
    '@context':'https://schema.org',
    '@graph':[
      {
        '@type':'Service',
        name: `${name} · Lazy Company`, serviceType: name, description: s.sdesc, url,
        provider:{'@type':'Organization', name:'Lazy Company', url:SITE, logo:`${SITE}/logo.png`},
        areaServed:'CO',
        offers:{'@type':'AggregateOffer', priceCurrency:'COP', lowPrice:String(Math.min(...lows)), highPrice:String(Math.max(...highs)), offerCount:cat.variants.length},
        hasOfferCatalog:{
          '@type':'OfferCatalog', name:`Niveles de ${name}`,
          itemListElement: cat.variants.map(v => ({
            '@type':'Offer', name:`${name} · ${tierName(v,'es')}`, priceCurrency:'COP', ...priceOf(v.impl),
            description: V.describe(v,'es'), url:`${url}#var-grid`
          }))
        }
      },
      {
        '@type':'FAQPage',
        mainEntity: list.map(f => ({'@type':'Question', name:f.q.es, acceptedAnswer:{'@type':'Answer', text:f.a.es}}))
      }
    ]
  };
  const others = S.filter(o=>o.key!==s.key).map(o=>`<a href="${o.key}.html" ${bi(o.name)}>${o.name.es}</a>`).join('\n      ');
  const chipsLabel = s.key==='apps' ? {es:'Elige tu tipo de app',en:'Choose your app type'} : {es:'Elige tu nivel',en:'Choose your level'};
  const wa = 'https://wa.me/573014112090?text=Hola%2C%20quiero%20automatizar%20mi%20negocio';
  return `${headHTML({title:s.title, desc:s.desc, ogdesc:s.ogdesc, url, ld})}<body data-service="${s.key}">

${navHTML('servicios')}<div class="wrap crumb">
  <a class="back" href="../servicios.html" data-es="← Volver a servicios" data-en="← Back to services">← Volver a servicios</a>
</div>

<header class="head">
  <svg class="svc-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[s.key]}</svg>
  <span class="label" data-es="Servicio" data-en="Service">Servicio</span>
  <h1 ${bi(s.h1)}>${s.h1.es}</h1>
  <p class="lead" ${bi(s.lead)}>${s.lead.es}</p>
  <div class="drives"><span data-es="Lo que define el precio" data-en="What drives the price">Lo que define el precio</span><em style="font-style:normal;" ${bi(s.drives)}>${s.drives.es}</em></div>
</header>
${s.key==='agentes' ? EXPLAINER : (s.key==='apps' ? COMPARE : '')}
<main class="wrap build">
  <span class="chips-label" ${bi(chipsLabel)}>${chipsLabel.es}</span>
  <div class="chips" id="chips" role="group">${V.chipsHTML(sel)}</div>
  <h2 class="build-h" data-es="¿Qué podemos construir?" data-en="What can we build?">¿Qué podemos construir?</h2>
  <p id="fx-note" class="fx-note" hidden></p>
  <div class="var-grid" id="var-grid" data-n="${cat.variants.length}">${V.gridHTML(sel)}</div>
${cat.tierNote ? `  <p id="tier-note" class="tier-note">${V.tierNoteHTML()}</p>\n` : ''}  <div class="notes" id="notes">${V.notesHTML()}</div>
</main>

${s.key==='agentes' ? CALC : ''}${faqSection(list)}
<section class="wrap others">
  <h2 data-es="Otros servicios" data-en="Other services">Otros servicios</h2>
  <div class="others-list">
      ${others}
  </div>
  <h2 class="others-h2" data-es="Por tipo de negocio" data-en="By type of business">Por tipo de negocio</h2>
  <div class="others-list">
      ${SECTORES.map(x => `<a href="../sectores/${x.key}.html" ${bi(x.name)}>${x.name.es}</a>`).join('\n      ')}
  </div>
</section>

${FOOTER}<div class="quote-bar" id="quote-bar" aria-live="polite">${V.barHTML(sel)}</div>

${CHAT}<script src="../lang.js?v=2"></script>
<script src="../site.js?v=2"></script>
<script src="../servicios.js?v=8"></script>
<script src="../service-page.js?v=7"></script>
${s.key==='agentes' ? '<script src="../agent-calculator.js?v=3"></script>' : ''}
</body>
</html>
`;
}

fs.mkdirSync(path.join(ROOT,'servicios'),{recursive:true});
for(const s of S){ fs.writeFileSync(path.join(ROOT,'servicios',s.key+'.html'), page(s)); }

// /servicios/ -> servicios.html
fs.writeFileSync(path.join(ROOT,'servicios','index.html'),
`<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><title>Servicios | Lazy Company</title>
<meta name="robots" content="noindex"><link rel="canonical" href="${SITE}/servicios.html">
<meta http-equiv="refresh" content="0; url=../servicios.html"></head>
<body><a href="../servicios.html">Servicios</a><script>location.replace('../servicios.html');</script></body></html>
`);

// ==== LAZY COMMERCE (lazy-commerce/index.html) — producto estrella, contenido en scripts/commerce.js ====
// Solo COP (tambien en ingles). Los bloques destacados de index.html y servicios.html son a mano (buscar "lc-from").
const copES = n => '$' + n.toLocaleString('es-CO');
const copEN = n => '$' + n.toLocaleString('en-US');
const lcFrom = () => Math.min(...LC.plans.map(p => p.monthly));
const LC_ICONS = {
  agent: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V16h-.5A2.5 2.5 0 0 1 4 13.5z"/><path d="M7.5 10.2h2l1.5-3.2 2 6.4 1.5-3.2h2"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 15l-5-5-9 9"/>',
  stock: '<path d="M3 8l9-4 9 4-9 4z"/><path d="M3 8v8l9 4 9-4V8M12 12v8"/>',
  inbox: '<path d="M3 13l3-8h12l3 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>',
  orders: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.8-3.5 3.2-5.5 6-5.5s5.2 2 6 5.5"/><path d="M16 6h5M16 10h5M17 14h4"/>',
  chart: '<path d="M3 20h18M6.5 20v-6M11.5 20V8M16.5 20V10"/>',
  plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>'
};
// Maqueta de conversacion. Tambien va pegada a mano en index.html: si cambia aqui, copiarla desde lazy-commerce/index.html.
const LC_PHOTO = '<svg viewBox="0 0 140 150" aria-hidden="true"><rect width="140" height="150" fill="#C9BFAB"/><rect y="100" width="140" height="50" fill="#BCB29D"/><path d="M70 10c-4 0-6 3-6 5.5S70 18 70 22M52 26l18-6 18 6" fill="none" stroke="#55574F" stroke-width="1.6" stroke-linecap="round"/><path d="M58 28l4-3 4 11q4 4 8 0l4-11 4 3-2 26 24 78q-34 9-68 0l24-78z" fill="#F4EFE7" stroke="#8C8470"/><path d="M60 54q10 5 20 0" fill="none" stroke="#8C8470"/><path d="M66 60l-9 70M74 60l9 70M70 59v76" stroke="#DDD4C4" stroke-width="1.3"/></svg>';
const lcBubble = (cls, o) => '      <div class="lc-b ' + cls + ' lc-step" ' + bi(o) + '>' + o.es + '</div>';
const LC_TYPING = '      <div class="lc-typing" aria-hidden="true"><i></i><i></i><i></i></div>';
const lcDemo = () => [
  '<figure class="lc-demo" data-lc-demo>',
  '    <div class="lc-phone">',
  '      <div class="lc-phone-top"><span class="av">A</span><div><b>Tienda Arena</b><span ' + bi({es:'Agente de ventas · en línea', en:'Sales agent · online'}) + '>Agente de ventas · en línea</span></div><span class="lc-chan">WhatsApp</span></div>',
  '      <div class="lc-thread">',
  '      <div class="lc-b c photo lc-step">' + LC_PHOTO + '<span ' + bi({es:'¿Lo tienes en M?', en:'Do you have it in M?'}) + '>¿Lo tienes en M?</span></div>',
  LC_TYPING,
  lcBubble('a', {es:'¡Sí! Es el <b>Vestido Lino</b> (ref. VL-24). En talla M lo tengo en arena y en negro. ¿Cuál prefieres?', en:'Yes! It’s the <b>Linen Dress</b> (ref. VL-24). In size M I have it in sand and black. Which one do you prefer?'}),
  lcBubble('c', {es:'Arena', en:'Sand'}),
  LC_TYPING,
  lcBubble('a', {es:'Perfecto. Con envío a Medellín te queda en <b>$189.000</b>. ¿Te mando el link de pago?', en:'Perfect. With shipping to Medellín it comes to <b>COP $189,000</b>. Shall I send you the payment link?'}),
  lcBubble('c', {es:'¡Sí, de una!', en:'Yes, please!'}),
  '      </div>',
  '    </div>',
  '    <div class="lc-order lc-step">',
  '      <span class="k"><span ' + bi({es:'Pedido nuevo', en:'New order'}) + '>Pedido nuevo</span><em>WhatsApp</em></span>',
  '      <b ' + bi({es:'Vestido Lino · M · Arena', en:'Linen Dress · M · Sand'}) + '>Vestido Lino · M · Arena</b>',
  '      <p ' + bi({es:'La clienta y su pedido quedan en el CRM, con todo el historial.', en:'The customer and her order are saved in the CRM, with the full history.'}) + '>La clienta y su pedido quedan en el CRM, con todo el historial.</p>',
  '      <span class="st" ' + bi({es:'Cerrado por el agente', en:'Closed by the agent'}) + '>Cerrado por el agente</span>',
  '    </div>',
  '    <figcaption class="lc-cap" ' + bi({es:'Ejemplo ilustrativo de una conversación con Lazy Commerce.', en:'Illustrative example of a Lazy Commerce conversation.'}) + '>Ejemplo ilustrativo de una conversación con Lazy Commerce.</figcaption>',
  '  </figure>'
].join('\n');
// Script de la maqueta: muestra los pasos en orden al entrar en pantalla (sin JS o con movimiento reducido se ve completa).
// Tambien va pegado en index.html.
const LC_DEMO_JS = `<script>
(function(){
  var d=document.querySelector('[data-lc-demo]'); if(!d||!('IntersectionObserver' in window)) return;
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  d.classList.add('lc-anim');
  var kids=[].slice.call(d.querySelectorAll('.lc-step, .lc-typing'));
  var io=new IntersectionObserver(function(es){ if(!es[0].isIntersecting) return; io.disconnect();
    var t=300; kids.forEach(function(k){
      if(k.classList.contains('lc-typing')){ setTimeout(function(){k.classList.add('on');},t); t+=900; setTimeout(function(){k.classList.remove('on');},t); }
      else { setTimeout(function(){k.classList.add('in');},t); t+= k.classList.contains('a') ? 1500 : 800; }
    });
  },{threshold:.35});
  io.observe(d);
})();
</script>`;
const LC_STRIP_D = {es:'El sistema completo para vender por WhatsApp, Instagram y Web: agente de ventas con IA, reconocimiento de fotos, catálogo, stock y CRM en un solo paquete.',
                    en:'The complete system to sell on WhatsApp, Instagram and web: AI sales agent, photo recognition, catalog, stock and CRM in one package.'};
const lcFromText = () => ({es:`Planes desde <b>${copES(lcFrom())}</b> COP/mes`, en:`Plans from <b>COP ${copEN(lcFrom())}</b>/month`});
const lcStrip = () => {
  const p = lcFromText();
  return `
<section class="wrap lc-strip-wrap">
  <a class="lc-strip" href="../lazy-commerce/">
    <span class="lc-strip-k" ${bi(LC.label)}>${LC.label.es}</span>
    <span class="lc-strip-name">Lazy Commerce</span>
    <span class="lc-strip-d" ${bi(LC_STRIP_D)}>${LC_STRIP_D.es}</span>
    <span class="lc-strip-p" ${bi({es:p.es + ' →', en:p.en + ' →'})}>${p.es} →</span>
  </a>
</section>
`;
};

function lcPlanCard(p){
  const items = [
    {es:'Hasta ' + p.conv.toLocaleString('es-CO') + ' conversaciones al mes', en:'Up to ' + p.conv.toLocaleString('en-US') + ' conversations per month'},
    {es:p.integ + (p.integ === 1 ? ' integración personalizada incluida' : ' integraciones personalizadas incluidas'),
     en:p.integ + (p.integ === 1 ? ' custom integration included' : ' custom integrations included')},
    ...(p.extra || []),
    {es:'Todo el sistema base (CRM + agente omnicanal)', en:'Full base system (CRM + omnichannel agent)'}
  ];
  const impl = {es:`<b>Implementación única</b> ${copES(p.impl)} COP`, en:`<b>One-time setup</b> COP ${copEN(p.impl)}`};
  return `    <article class="var-card lc-plan${p.rec ? ' on' : ''}">
      <div class="var-top"><h3>${p.name}</h3>${p.rec ? '<span class="badge rec" data-es="Recomendado" data-en="Recommended">Recomendado</span>' : ''}</div>
      <div class="var-desc"><p class="var-tag" ${bi(p.tag)}>${p.tag.es}</p></div>
      <div class="price-wrap">
        <span class="price-label" data-es="Mensualidad" data-en="Monthly fee">Mensualidad</span>
        <div class="price-box"><div class="price"><span class="pn" ${bi({es:copES(p.monthly), en:copEN(p.monthly)})}>${copES(p.monthly)}</span><span class="cop" data-es="COP / mes" data-en="COP / month">COP / mes</span></div></div>
        <p class="maint-line" ${bi(impl)}>${impl.es}</p>
      </div>
      <span class="inc-label" data-es="Incluye" data-en="Includes">Incluye</span>
      <ul class="feat grow">
${items.map(i => `        <li ${bi(i)}>${i.es}</li>`).join('\n')}
      </ul>
      <a class="btn-card" href="${attr(LC.waPlan(p.name))}" target="_blank" rel="noopener" data-es="Quiero este plan" data-en="I want this plan">Quiero este plan</a>
    </article>`;
}

const LC_INBOX = [
  ['WA', 'Laura G.', {es:'Vestido Lino, talla M', en:'Linen Dress, size M'}, 'ok', {es:'Vendido', en:'Sold'}],
  ['IG', '@camila.r', {es:'Mandó una foto: bolso negro', en:'Sent a photo: black bag'}, '', {es:'Producto encontrado', en:'Product found'}],
  ['Web', 'Andrés P.', {es:'Retomado: tenis blancos talla 42', en:'Followed up: white sneakers size 42'}, '', {es:'Seguimiento', en:'Follow-up'}],
  ['WA', 'Daniela M.', {es:'Quiere cambiar la talla de su pedido', en:'Wants to change her order’s size'}, 'hu', {es:'Tu equipo', en:'Your team'}]
];

function commercePage(){
  const url = SITE + '/lazy-commerce/';
  const faq = LC.faq;
  const ld = {
    '@context':'https://schema.org',
    '@graph':[
      {
        '@type':'Service', name:'Lazy Commerce', serviceType:'Agente de ventas con IA y CRM para tiendas', description:LC.desc.es, url,
        provider:{'@type':'Organization', name:'Lazy Company', url:SITE, logo:SITE + '/logo.png'},
        areaServed:'CO',
        audience:{'@type':'BusinessAudience', audienceType:'Tiendas de ropa, calzado, accesorios y negocios que venden producto por catálogo'},
        offers: LC.plans.map(p => ({'@type':'Offer', name:'Lazy Commerce ' + p.name, url: url + '#planes',
          description: p.tag.es + ' Hasta ' + p.conv.toLocaleString('es-CO') + ' conversaciones al mes. Implementación única ' + copES(p.impl) + ' COP.',
          priceSpecification:{'@type':'UnitPriceSpecification', price:p.monthly, priceCurrency:'COP', unitText:'MONTH'}}))
      },
      {'@type':'FAQPage', mainEntity: faq.map(f => ({'@type':'Question', name:f.q.es, acceptedAnswer:{'@type':'Answer', text:f.a.es}}))},
      {'@type':'BreadcrumbList', itemListElement:[
        {'@type':'ListItem', position:1, name:'Inicio', item:SITE + '/'},
        {'@type':'ListItem', position:2, name:'Lazy Commerce', item:url}
      ]}
    ]
  };
  const btns = `<div class="sx-actions">
    <a class="sx-btn" href="${attr(LC.waDemo)}" target="_blank" rel="noopener" data-es="Quiero ver una demo" data-en="See a demo">Quiero ver una demo</a>
    <a class="sx-btn ghost" href="#planes" data-es="Ver planes" data-en="See plans">Ver planes</a>
  </div>`;
  const from = lcFromText();
  const htmlEscLite = x => x; // los textos de commerce.js son de confianza (pueden llevar <em>)

  return `${headHTML({title:LC.title.es, titleEn:LC.title.en, desc:LC.desc.es, ogdesc:LC.desc.es, url, ld, css:['../commerce.css?v=5']})}<body class="sector-page lc-page">

${navHTML('commerce')}<header class="lc-hero">
  <div class="wrap lc-hero-grid">
    <div class="lc-hero-text">
      <span class="label" ${bi(LC.label)}>${LC.label.es}</span>
      <h1>Lazy Commerce</h1>
      <p class="lc-tag" ${bi(LC.tagline)}>${LC.tagline.es}</p>
      <p class="lead" ${bi(LC.lead)}>${LC.lead.es}</p>
      ${btns}
      <p class="lc-from" ${bi(from)}>${from.es}</p>
    </div>
    ${lcDemo()}
  </div>
</header>

<main>
<section class="wrap lc-feats">
  <div class="lc-sec-head">
    <h2 data-es="Qué <em>incluye</em>" data-en="What’s <em>included</em>">Qué <em>incluye</em></h2>
  </div>
  <div class="lc-feat-grid">
${LC.features.map(x => `    <article class="lc-feat">
      <svg class="lc-ico" viewBox="0 0 24 24" aria-hidden="true">${LC_ICONS[x.icon]}</svg>
      <h3 ${bi(x.t)}>${htmlEscLite(x.t.es)}</h3>
      <p ${bi(x.d)}>${htmlEscLite(x.d.es)}</p>
    </article>`).join('\n')}
  </div>
</section>

<section class="lc-sell">
  <div class="wrap lc-sell-grid">
    <div>
      <h2 ${bi(LC.sell.h)}>${LC.sell.h.es}</h2>
      <p ${bi(LC.sell.p)}>${LC.sell.p.es}</p>
      <div class="lc-for"><span data-es="Para quién" data-en="Who it’s for">Para quién</span><p ${bi(LC.who)}>${LC.who.es}</p></div>
    </div>
    <figure style="margin:0">
      <div class="lc-inbox" role="img" aria-label="Inbox unificado de Lazy Commerce (ejemplo)">
        <div class="lc-inbox-top"><span data-es="Inbox · Hoy" data-en="Inbox · Today">Inbox · Hoy</span><span>WhatsApp · Instagram · Web</span></div>
        <ul>
${LC_INBOX.map(r => `          <li><span class="lc-ch">${r[0]}</span><div><div class="nm">${r[1]}</div><div class="ms" ${bi(r[2])}>${r[2].es}</div></div><span class="lc-st${r[3] ? ' ' + r[3] : ''}" ${bi(r[4])}>${r[4].es}</span></li>`).join('\n')}
        </ul>
      </div>
      <figcaption class="lc-cap" data-es="Ejemplo ilustrativo del inbox unificado." data-en="Illustrative example of the unified inbox.">Ejemplo ilustrativo del inbox unificado.</figcaption>
    </figure>
  </div>
</section>

<section class="wrap lc-plans" id="planes">
  <div class="lc-sec-head">
    <span class="label" data-es="Planes" data-en="Plans">Planes</span>
    <h2 ${bi(LC.plansH)}>${LC.plansH.es}</h2>
    <p ${bi(LC.plansSub)}>${LC.plansSub.es}</p>
  </div>
  <ul class="lc-base">
    <li class="t" data-es="Todo plan incluye" data-en="Every plan includes">Todo plan incluye</li>
${LC.base.map(x => `    <li ${bi(x)}>${x.es}</li>`).join('\n')}
  </ul>
  <div class="var-grid">
${LC.plans.map(lcPlanCard).join('\n')}
  </div>
  <div class="notes">
    <p ${bi(LC.plansNote)}>${LC.plansNote.es}</p>
    <p ${bi(LC.metaNote)}>${LC.metaNote.es}</p>
  </div>
</section>
${faqSection(faq)}
<section class="wrap sx-cta">
  <h2 data-es="¿Cuántas ventas se te están <em>escapando hoy</em>?" data-en="How many sales are <em>slipping away today</em>?">¿Cuántas ventas se te están <em>escapando hoy</em>?</h2>
  <p data-es="Te mostramos Lazy Commerce funcionando con productos como los tuyos." data-en="We’ll show you Lazy Commerce working with products like yours.">Te mostramos Lazy Commerce funcionando con productos como los tuyos.</p>
  ${btns}
</section>
</main>

<section class="wrap others">
  <h2 data-es="También te puede interesar" data-en="You may also like">También te puede interesar</h2>
  <div class="others-list">
      <a href="../sectores/tiendas-de-ropa.html" data-es="Tiendas de ropa" data-en="Clothing stores">Tiendas de ropa</a>
      <a href="../servicios/agentes.html" data-es="Agentes Automatizados" data-en="Automated Agents">Agentes Automatizados</a>
      <a href="../servicios.html" data-es="Todos los servicios" data-en="All services">Todos los servicios</a>
  </div>
</section>

${FOOTER}
${CHAT}<script src="../lang.js?v=2"></script>
<script src="../site.js?v=2"></script>
${LC_DEMO_JS}
</body>
</html>
`;
}
fs.mkdirSync(path.join(ROOT,'lazy-commerce'),{recursive:true});
fs.writeFileSync(path.join(ROOT,'lazy-commerce','index.html'), commercePage());

// ==== PAGINAS POR SECTOR (sectores/*.html) ====
// Precios "desde" = implementacion del primer nivel de cada servicio en servicios.js.
const svcName = k => S.find(o => o.key === k).name;
const fromPrice = (k, l) => {
  const v0 = C.SERVICES[k].variants[0], V = view(k, l);
  return V.rangeTextIn({min:v0.impl.min, from:true}, l) + ' ' + (l === 'en' ? 'USD' : 'COP');
};

function sectorFaqs(x){
  const out = [];
  out.push({q:x.costQ, a:{
    es:'Depende de qué automatices primero. Como referencia, el nivel de entrada de cada servicio es: ' +
       x.services.map(sv => `${svcName(sv.key).es}: ${view(sv.key,'es').describe(C.SERVICES[sv.key].variants[0],'es')}`).join('. ') + '. ' + C.NOTE_RANGE.es,
    en:'It depends on what you automate first. As a reference, the entry level of each service is (approximate USD; billed in Colombian pesos): ' +
       x.services.map(sv => `${svcName(sv.key).en}: ${view(sv.key,'en').describe(C.SERVICES[sv.key].variants[0],'en')}`).join('. ') + '. ' + C.NOTE_RANGE.en
  }});
  x.faq.forEach(f => out.push(f));
  // canales: salen de las features de cada nivel de Agentes
  const ag = C.SERVICES.agentes.variants, ch = (v, l) => lower1(v.features.find(f => f !== C.PREV && /canal|channel/i.test(f[l]))[l]);
  out.push({q:{es:'¿Funciona por WhatsApp e Instagram?', en:'Does it work on WhatsApp and Instagram?'}, a:{
    es:'Sí. En Agentes Automatizados, ' + ag.map(v => `el nivel ${v.name.es} incluye ${ch(v,'es')}`).join('; ') + '.',
    en:'Yes. In Automated Agents, ' + ag.map(v => `the ${v.name.en} level includes ${ch(v,'en')}`).join('; ') + '.'
  }});
  out.push({q:{es:'¿Por dónde empiezo?', en:'Where do I start?'}, a:{
    es:'Haz el diagnóstico gratuito: son 7 preguntas, toma un minuto y te dice qué conviene automatizar primero. Si prefieres, escríbenos por WhatsApp.',
    en:'Take the free diagnosis: 7 questions, one minute, and it tells you what to automate first. If you prefer, message us on WhatsApp.'
  }});
  return out;
}

function sectorPage(x){
  const url = `${SITE}/sectores/${x.key}.html`;
  const list = sectorFaqs(x);
  const wa = 'https://wa.me/573014112090?text=' + encodeURIComponent(x.waText);
  const ld = {
    '@context':'https://schema.org',
    '@graph':[
      {
        '@type':'Service',
        name: x.title.replace(' | Lazy Company', ''), serviceType: x.title.replace(' | Lazy Company', ''), description: x.desc, url,
        provider:{'@type':'Organization', name:'Lazy Company', url:SITE, logo:`${SITE}/logo.png`},
        areaServed:'CO',
        audience:{'@type':'BusinessAudience', audienceType:x.audience},
        hasOfferCatalog:{
          '@type':'OfferCatalog', name:`Servicios para ${x.name.es.toLowerCase()}`,
          itemListElement: x.services.map(sv => ({'@type':'Offer', itemOffered:{'@type':'Service', name:svcName(sv.key).es, url:`${SITE}/servicios/${sv.key}.html`},
            priceSpecification:{'@type':'PriceSpecification', priceCurrency:'COP', minPrice:String(C.SERVICES[sv.key].variants[0].impl.min)}}))
        }
      },
      {'@type':'FAQPage', mainEntity: list.map(f => ({'@type':'Question', name:f.q.es, acceptedAnswer:{'@type':'Answer', text:f.a.es}}))},
      {'@type':'BreadcrumbList', itemListElement:[
        {'@type':'ListItem', position:1, name:'Inicio', item:`${SITE}/`},
        {'@type':'ListItem', position:2, name:x.name.es, item:url}
      ]}
    ]
  };
  const btns = `<div class="sx-actions">
    <a class="sx-btn" href="../diagnostico.html" data-es="Diagnóstico gratis" data-en="Free diagnosis">Diagnóstico gratis</a>
    <a class="sx-btn ghost" href="${wa}" target="_blank" rel="noopener" data-es="Hablar por WhatsApp" data-en="Talk on WhatsApp">Hablar por WhatsApp</a>
  </div>`;
  return `${headHTML({title:x.title, desc:x.desc, ogdesc:x.ogdesc, url, ld})}<body class="sector-page">

${navHTML('')}<div class="wrap crumb">
  <a class="back" href="../index.html" data-es="← Inicio" data-en="← Home">← Inicio</a>
</div>

<header class="head sx-head">
  <span class="label" ${bi(x.label)}>${x.label.es}</span>
  <h1 ${bi(x.h1)}>${x.h1.es}</h1>
  <p class="lead" ${bi(x.lead)}>${x.lead.es}</p>
  ${btns}
</header>
${LC.sectors.includes(x.key) ? lcStrip() : ''}
<main>
<section class="wrap sx-pains">
  <h2 ${bi(x.painsTitle)}>${x.painsTitle.es}</h2>
  <div class="sx-pain-grid">
${x.pains.map((pn, i) => `    <article class="sx-pain">
      <span class="sx-n">0${i + 1}</span>
      <h3 ${bi(pn.t)}>${pn.t.es}</h3>
      <p ${bi(pn.d)}>${pn.d.es}</p>
    </article>`).join('\n')}
  </div>
</section>

<section class="sx-day">
  <div class="wrap">
    <h2 ${bi(x.dayTitle)}>${x.dayTitle.es}</h2>
    <ol class="sx-timeline">
${x.day.map(d => `      <li><span class="sx-when" ${bi(d.when)}>${d.when.es}</span><p ${bi(d.what)}>${d.what.es}</p></li>`).join('\n')}
    </ol>
    <p class="sx-note" ${bi(x.dayNote)}>${x.dayNote.es}</p>
  </div>
</section>

<section class="wrap sx-svcs">
  <h2 data-es="Qué <em>implementamos</em>" data-en="What we <em>implement</em>">Qué <em>implementamos</em></h2>
  <div class="sx-svc-list">
${x.services.map((sv, i) => `    <a class="sx-svc" href="../servicios/${sv.key}.html">
      <span class="sx-n">0${i + 1}</span>
      <span class="sx-svc-name" ${bi(svcName(sv.key))}>${svcName(sv.key).es}</span>
      <p ${bi(sv.d)}>${sv.d.es}</p>
      <span class="sx-price" ${bi({es:`<b>${fromPrice(sv.key,'es')}</b>implementación`, en:`<b>${fromPrice(sv.key,'en')}</b>implementation`})}><b>${fromPrice(sv.key,'es')}</b>implementación</span>
      <span class="sx-more" data-es="Ver niveles y precios →" data-en="See levels and prices →">Ver niveles y precios →</span>
    </a>`).join('\n')}
  </div>
</section>
${faqSection(list)}
<section class="wrap sx-cta">
  <h2 ${bi(x.ctaTitle)}>${x.ctaTitle.es}</h2>
  <p data-es="El diagnóstico tarda un minuto y te dice qué automatizar primero." data-en="The diagnosis takes one minute and tells you what to automate first.">El diagnóstico tarda un minuto y te dice qué automatizar primero.</p>
  ${btns}
</section>
</main>

<section class="wrap others">
  <h2 data-es="Otros sectores" data-en="Other sectors">Otros sectores</h2>
  <div class="others-list">
      ${SECTORES.filter(o => o.key !== x.key).map(o => `<a href="${o.key}.html" ${bi(o.name)}>${o.name.es}</a>`).join('\n      ')}
      <a href="../servicios.html" data-es="Todos los servicios" data-en="All services">Todos los servicios</a>
  </div>
</section>

${FOOTER}
${CHAT}<script src="../lang.js?v=2"></script>
<script src="../site.js?v=2"></script>
<script src="../service-page.js?v=7"></script>
</body>
</html>
`;
}

fs.mkdirSync(path.join(ROOT,'sectores'),{recursive:true});
for(const x of SECTORES){ fs.writeFileSync(path.join(ROOT,'sectores',x.key+'.html'), sectorPage(x)); }
// /sectores/ -> inicio
fs.writeFileSync(path.join(ROOT,'sectores','index.html'),
`<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><title>Lazy Company</title>
<meta name="robots" content="noindex"><link rel="canonical" href="${SITE}/">
<meta http-equiv="refresh" content="0; url=../index.html"></head>
<body><a href="../index.html">Lazy Company</a><script>location.replace('../index.html');</script></body></html>
`);

// llms.txt: resumen del sitio para asistentes de IA (formato llmstxt.org). Precios desde servicios.js.
const LLMS = `# Lazy Company

> Lazy Company es una empresa colombiana que construye sistemas de IA, agentes de IA para WhatsApp e Instagram, automatizaciones, CRM, páginas web y apps para negocios. Atiende en español e inglés. Todos los precios están en pesos colombianos (COP) y son valores de referencia: el precio final depende del alcance.

Cada servicio tiene tres niveles: Esencial, Automatizado (el recomendado) e Integrado. Los costos de plataformas externas (por ejemplo Meta/WhatsApp, licencias o tiendas de apps) pueden cobrarse por separado.

## Producto estrella

- [Lazy Commerce](${SITE}/lazy-commerce/): ${LC.desc.es} Para tiendas de ropa, calzado, accesorios y negocios que venden producto por catálogo. Planes (mensualidad + implementación única, en COP): ${LC.plans.map(p => `${p.name}: ${copES(p.monthly)} COP/mes + ${copES(p.impl)} COP, hasta ${p.conv.toLocaleString('es-CO')} conversaciones al mes`).join('; ')}.

## Servicios

${S.map(s => {
  const vs = C.SERVICES[s.key].variants, V = view(s.key, 'es');
  return `- [${s.name.es}](${SITE}/servicios/${s.key}.html): ${s.sdesc} Precios de referencia: ` + vs.map(v => `${tierName(v,'es')}: ${V.describe(v,'es')}`).join('; ') + '.';
}).join('\n')}

## Por tipo de negocio

${SECTORES.map(x => `- [${x.name.es}](${SITE}/sectores/${x.key}.html): ${x.desc}`).join('\n')}

## Herramientas

- [Diagnóstico gratuito](${SITE}/diagnostico.html): 7 preguntas que estiman el potencial de automatización de un negocio (0 a 100) y recomiendan 3 servicios.
- [Calculadora de agentes de IA](${SITE}/servicios/agentes.html#calcula-tu-plan): estima implementación y mensualidad según conversaciones al mes y el modelo de IA.

## Empresa

- [Inicio](${SITE}/): qué hace Lazy Company y preguntas frecuentes.
- [Lazy Commerce](${SITE}/lazy-commerce/): el producto estrella, con sus planes.
- [Servicios](${SITE}/servicios.html): los 7 servicios y sus niveles.
- [Nosotros](${SITE}/nosotros.html): quiénes somos y cómo trabajamos.
- Contacto: WhatsApp +57 301 411 2090 (https://wa.me/573014112090), correo lazycompanies@gmail.com, Instagram https://www.instagram.com/lazycompany
- Ubicación: Colombia. Trabaja 100 % remoto y atiende negocios de cualquier país, en español e inglés.
- Horario: lunes a viernes, 8:00 a. m. a 6:00 p. m. (hora de Colombia, GMT-5).

## Opcional

- [Información completa](${SITE}/llms-full.txt): cada nivel con lo que incluye y no incluye, notas de costos, sectores y políticas.
`;
fs.writeFileSync(path.join(ROOT, 'llms.txt'), LLMS);

// llms-full.txt: version completa (cada nivel con lo que incluye/excluye, notas, sectores, politicas).
// Es ademas la BASE DE CONOCIMIENTO de Sofia: el Worker de Cloudflare (scripts/sofia-worker.js) la descarga
// de lazycompanies.com/llms-full.txt, asi que basta regenerar y publicar para que el chat quede al dia.
// Solo datos publicados en el sitio. Nada de metricas sin verificar (tiempos de entrega, % de resolucion, clientes).
const strip = x => String(x).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const featList = (vs, i, l) => vs[i].features.map(f => f === C.PREV
  ? (l === 'en' ? `everything in ${vs[i-1].name.en}` : `todo lo del nivel ${vs[i-1].name.es}`) : f[l]).join('; ');
const tierLine = (k, v, i, vs) => {
  const es = view(k,'es').describe(v,'es'), en = view(k,'en').describe(v,'en');
  let t = `- ${tierName(v,'es')} (EN: ${tierName(v,'en')})${v.rec ? ' — RECOMENDADO' : ''}\n` +
          `  Precio: ${es}\n  Aprox. en USD (solo referencia, se factura en COP): ${en}\n` +
          `  ${/^Incluye/.test(v.tag.es) ? 'Resumen' : 'Para quién'}: ${v.tag.es}\n  Incluye: ${featList(vs, i, 'es')}.`;
  if(v.excl) t += `\n  No incluye: ${v.excl.map(x => x.es).join('; ')}.`;
  if(v.implFor) t += `\n  El precio de implementación es para: ${v.implFor.es}.`;
  if(v.note) t += `\n  Nota: ${v.note.es}`;
  return t;
};
const svcBlock = s => {
  const cat = C.SERVICES[s.key], vs = cat.variants;
  let t = `### ${s.name.es} (EN: ${s.name.en})\n${SITE}/servicios/${s.key}.html\n\n` +
          `${s.sdesc} ${strip(s.lead.es)}\nLo que define el precio: ${s.drives.es}.\n\nNiveles:\n` +
          vs.map((v, i) => tierLine(s.key, v, i, vs)).join('\n') + '\n';
  const notes = [cat.extraNote && cat.extraNote.es, cat.tierNote && strip(cat.tierNote.es), C.NOTE_GENERAL.es, C.NOTE_RANGE.es].filter(Boolean);
  t += `\nNotas: ${notes.join(' ')}\n`;
  if(cat.calc){
    t += `\nQué es una conversación: una interacción iniciada por un usuario con el agente dentro de una ventana de 24 horas por canal; los mensajes consecutivos del mismo usuario en esa ventana cuentan como una sola conversación (definición comercial, puede diferir de la medición de WhatsApp/Meta). Si se supera el cupo, se evalúa con el cliente una ampliación del plan antes de generar cargos adicionales.\n` +
         `Calculadora (${SITE}/servicios/agentes.html#calcula-tu-plan): estima implementación y mensualidad entre ${cat.calc.min} y ${cat.calc.max.toLocaleString('es-CO')} conversaciones al mes. Modelos de IA: ` +
         cat.calc.models.map(m => `${m.name.es} (${m.label.es}): ${m.desc.es}`).join(' ') +
         ` Los precios de los niveles están calculados con Haiku; con Sonnet 5 el valor sube y se ve en la calculadora. Por encima de ${cat.calc.highVolume.toLocaleString('es-CO')} conversaciones al mes el valor se confirma con el equipo.\n`;
  }
  return t;
};
const sectorBlock = x => {
  const f = sectorFaqs(x).slice(1, 1 + x.faq.length);   // las preguntas propias del sector (sin la de costo ni las genericas)
  return `### ${x.name.es} (EN: ${x.name.en})\n${SITE}/sectores/${x.key}.html\n\n${strip(x.lead.es)}\n\n` +
    `Problemas que resolvemos:\n${x.pains.map(p => `- ${strip(p.t.es)}: ${strip(p.d.es)}`).join('\n')}\n\n` +
    `Un día con el sistema:\n${x.day.map(d => `- ${strip(d.when.es)}: ${strip(d.what.es)}`).join('\n')}\n${strip(x.dayNote.es)}\n\n` +
    `Servicios que recomendamos:\n${x.services.map(sv => `- ${svcName(sv.key).es}: ${strip(sv.d.es)} ${fromPrice(sv.key,'es')} de implementación.`).join('\n')}\n` +
    (f.length ? `\nPreguntas frecuentes:\n${f.map(q => `- ${strip(q.q.es)} ${strip(q.a.es)}`).join('\n')}\n` : '');
};
// Bloque de Lazy Commerce para llms-full.txt (base de conocimiento de Sofia). Datos desde scripts/commerce.js.
const lcBlock = () => {
  const plan = p => `- ${p.name}${p.rec ? ' — RECOMENDADO' : ''}\n` +
    `  Precio: ${copES(p.monthly)} COP/mes + implementación única ${copES(p.impl)} COP. Se publica solo en COP (también en inglés: COP ${copEN(p.monthly)}/month).\n` +
    `  Para quién: ${p.tag.es}\n` +
    `  Incluye: hasta ${p.conv.toLocaleString('es-CO')} conversaciones al mes; ${p.integ} ${p.integ === 1 ? 'integración personalizada incluida' : 'integraciones personalizadas incluidas'}; ` +
    (p.extra || []).map(x => x.es.toLowerCase() + '; ').join('') + 'todo el sistema base (CRM + agente omnicanal).';
  return `${SITE}/lazy-commerce/\n\n${LC.desc.es} ${strip(LC.lead.es)}\n\n` +
    `Es un producto aparte de Agentes Automatizados (que es solo el agente, para cualquier tipo de negocio): Lazy Commerce es el paquete completo para vender producto. Si el negocio vende producto por catálogo (ropa, calzado, accesorios u otros productos), Lazy Commerce es la recomendación principal.\n\n` +
    `Qué incluye:\n${LC.features.map(x => `- ${x.t.es}: ${x.d.es}`).join('\n')}\n\n` +
    `Para quién: ${LC.who.es}\n\n` +
    `Todo plan incluye: ${LC.base.map(x => x.es).join(', ')}. ${strip(LC.plansSub.es)}\n\n` +
    `Planes:\n${LC.plans.map(plan).join('\n')}\n\n` +
    `Notas: ${LC.plansNote.es} ${LC.metaNote.es} No hay permanencia: la mensualidad se cancela con 15 días de aviso.\n\n` +
    `Preguntas frecuentes:\n${LC.faq.map(q => `- ${q.q.es} ${q.a.es}`).join('\n')}\n\n` +
    `Cómo pedirlo: una demo o un plan por WhatsApp (https://wa.me/573014112090).\n`;
};
const LLMS_FULL = `# Lazy Company — información completa

> Lazy Company construye sistemas digitales que atraen, atienden, venden, agendan y hacen seguimiento por un negocio: agentes de IA para WhatsApp e Instagram, CRM, agendamiento automático, conversión de ventas, automatización de procesos internos, páginas web y apps. Empresa colombiana, 100 % remota, atiende negocios de cualquier país en español e inglés.

## Empresa

- Nombre: Lazy Company. Sitio: ${SITE}
- WhatsApp: +57 301 411 2090 (https://wa.me/573014112090). Correo: lazycompanies@gmail.com. Instagram: https://www.instagram.com/lazycompany
- Ubicación: Colombia. 100 % remoto: atiende negocios de cualquier país, en español e inglés.
- Horario de atención del equipo: lunes a viernes, 8:00 a. m. a 6:00 p. m. (hora de Colombia, GMT-5).
- Qué somos: una firma de ingeniería de automatización, no una agencia de marketing. No vendemos herramientas sueltas ni plantillas: diseñamos, conectamos y dejamos funcionando el sistema completo, a la medida del negocio (su tono, sus procesos, sus clientes).
- Cómo trabajamos: 1) Diagnóstico: entender cómo opera el negocio hoy, qué se repite, qué se pierde y dónde está la mayor fricción. 2) Diseño a medida: nada se copia de una plantilla. 3) Implementación técnica: integramos, probamos y afinamos cada flujo. 4) Evolución continua: monitoreamos, ajustamos y escalamos el sistema con el tiempo.
- Sectores con los que trabajamos: clínicas y centros de estética, inmobiliarias, restaurantes, tiendas de ropa y negocios de servicios en general.
- No hace falta saber de tecnología: nosotros configuramos todo; el cliente nos cuenta cómo funciona su negocio.
- Contratos: no hay contratos de permanencia. Los servicios mensuales se cancelan con 15 días de aviso. Los proyectos únicos son pagos puntuales, sin recurrencia obligatoria.
- Soporte: las incidencias se atienden por WhatsApp; si el error fue nuestro, lo arreglamos sin costo adicional.
- Datos: se manejan con los estándares de seguridad de cada plataforma que integramos. Nunca vendemos ni compartimos información con terceros. Política: ${SITE}/privacidad.html
- Tiempos de implementación: dependen del alcance y de las integraciones; el equipo entrega un cronograma claro al iniciar.
- Formas de pago, medios de pago, descuentos y promociones: no están publicados; el equipo los confirma por WhatsApp (https://wa.me/573014112090). No afirmar ni negar ninguno (por ejemplo, si se acepta tarjeta).

## Cómo leer los precios

Lazy Commerce tiene sus propios planes (Starter, Growth —el recomendado— y Pro), publicados solo en COP. Cada uno de los 7 servicios tiene tres niveles: Esencial, Automatizado (el recomendado) e Integrado. En Apps cada nivel es un tipo de app distinto (web app simple, PWA, app nativa). Los precios están en pesos colombianos (COP) y son valores de referencia; el precio final depende del alcance. "Implementación" o "inversión" es un pago único; "mensualidad", "operación mensual" o "mantenimiento" es mensual. Los valores en USD son aproximados (tasa de referencia ${C.USD_COP_RATE.toLocaleString('es-CO')} COP por USD) y la facturación es en COP. ${C.NOTE_GENERAL.es}

## Producto estrella: Lazy Commerce

${lcBlock()}
## Servicios

${S.map(svcBlock).join('\n')}
## Por tipo de negocio

${SECTORES.map(sectorBlock).join('\n')}
## Herramientas

- Diagnóstico gratuito (${SITE}/diagnostico.html): 7 preguntas, toma un minuto; estima el potencial de automatización del negocio (0 a 100) y recomienda 3 servicios para empezar.
- Calculadora de agentes de IA (${SITE}/servicios/agentes.html#calcula-tu-plan).

## Páginas

- Inicio: ${SITE}/
- Lazy Commerce: ${SITE}/lazy-commerce/
- Servicios: ${SITE}/servicios.html
- Nosotros: ${SITE}/nosotros.html
`;
fs.writeFileSync(path.join(ROOT, 'llms-full.txt'), LLMS_FULL);

console.log('ok', S.length);
