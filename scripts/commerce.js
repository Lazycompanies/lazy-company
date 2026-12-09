/* Lazy Commerce — producto estrella. FUENTE UNICA de sus planes y textos.
   Lo usa scripts/gen-pages.js para generar lazy-commerce/index.html, el bloque de llms.txt / llms-full.txt
   (base de conocimiento de Sofia) y la tarjeta destacada de sectores/tiendas-de-ropa.html.
   Los bloques destacados de index.html y servicios.html estan escritos a mano (buscar "lc-from").

   Reglas (decision de Marcos, dic-2026):
   - Producto aparte de "Agentes Automatizados".
   - SIN PRECIOS en el sitio (2026-12-09): cada plan tiene un boton "Cotizar" por WhatsApp.
     Los montos internos viven fuera del repo, en Desktop/Lazy company/precios-internos/.
   - Sin metricas ni promesas sin verificar (nada de "mas elegido", "garantizado" sin un tiempo definido, etc.). */
function b(es, en){ return {es, en}; }

const WA = '573014112090';
const wa = text => `https://wa.me/${WA}?text=${encodeURIComponent(text)}`;

module.exports = {
  key: 'lazy-commerce',
  name: 'Lazy Commerce',
  title: b('Lazy Commerce — Agente de ventas con IA y CRM para tiendas | Lazy Company',
           'Lazy Commerce — AI Sales Agent and CRM for Stores | Lazy Company'),
  desc: b('Atiende WhatsApp, Instagram y Web 24/7 con un agente de ventas con IA, reconocimiento de fotos y CRM completo. Vende más sin contratar más personal.',
          'Handle WhatsApp, Instagram and web 24/7 with an AI sales agent, photo recognition and a full CRM. Sell more without hiring more people.'),
  label: b('Producto estrella', 'Flagship product'),
  tagline: b('Convierte cada conversación en una <em>venta</em>.', 'Turn every conversation into a <em>sale</em>.'),
  lead: b('Cada mensaje sin responder a tiempo es una venta perdida. Cada cliente que preguntó y nunca volvió a escribir, también. Lazy Commerce es el sistema que recupera ese dinero: un agente de ventas con inteligencia artificial que atiende tus conversaciones de WhatsApp, Instagram y Web las 24 horas, y un CRM completo donde todo queda organizado.',
          'Every message left unanswered is a lost sale. So is every customer who asked and never wrote back. Lazy Commerce is the system that wins that money back: an AI sales agent that handles your WhatsApp, Instagram and web conversations 24/7, plus a complete CRM where everything stays organized.'),
  waDemo: wa('Hola, quiero ver una demo de Lazy Commerce'),
  waPlan: plan => wa(`Hola, quiero cotizar el plan ${plan} de Lazy Commerce`),
  waQuote: wa('Hola, quiero cotizar Lazy Commerce para mi tienda'),

  features: [
    {icon:'agent', t: b('Agente de ventas con IA', 'AI sales agent'),
     d: b('Responde al instante, recomienda productos, confirma talla, color y disponibilidad, y retoma a quien dejó la conversación a medias.',
          'Replies instantly, recommends products, confirms size, color and availability, and follows up with anyone who left a conversation halfway.')},
    {icon:'photo', t: b('Reconocimiento de fotos', 'Photo recognition'),
     d: b('Tu cliente manda la foto de lo que vio. El sistema encuentra el producto en tu catálogo.',
          'Your customer sends a photo of what they saw. The system finds the product in your catalog.')},
    {icon:'stock', t: b('Catálogo y stock', 'Catalog and stock'),
     d: b('El agente responde con tu catálogo y tu stock reales, no con suposiciones: si no hay, lo dice.',
          'The agent answers from your real catalog and stock, not from guesses: if it’s out, it says so.')},
    {icon:'inbox', t: b('Inbox unificado', 'Unified inbox'),
     d: b('WhatsApp, Instagram y Web en un solo lugar, con tu equipo entrando cuando haga falta.',
          'WhatsApp, Instagram and web in one place, with your team stepping in when needed.')},
    {icon:'orders', t: b('Ventas y clientes', 'Sales and customers'),
     d: b('Cada pedido y cada cliente con su historial completo.',
          'Every order and every customer with their full history.')},
    {icon:'chart', t: b('Analítica', 'Analytics'),
     d: b('Ves en tu panel cuántas ventas pasan por el agente, por canal y por producto.',
          'See in your dashboard how many sales go through the agent, by channel and by product.')},
    {icon:'plug', t: b('Integraciones a tu medida', 'Custom integrations'),
     d: b('Pagos, envíos y lo que tu negocio necesite.',
          'Payments, shipping and whatever your business needs.')}
  ],

  sell: {
    h: b('Vende más, <em>sin contratar a nadie más</em>', 'Sell more, <em>without hiring more people</em>'),
    p: b('Atiende más conversaciones sin aumentar tu equipo, recupera las ventas que hoy se pierden por falta de respuesta o seguimiento, y mide el resultado en tu propio panel.',
         'Handle more conversations without growing your team, recover the sales you lose today to slow replies or missing follow-up, and measure the result in your own dashboard.')
  },
  who: b('Hecho para tiendas de ropa, calzado, accesorios y todo negocio que vende producto por catálogo.',
         'Built for clothing, footwear and accessories stores, and any business that sells products from a catalog.'),

  plansH: b('Un sistema. Todas las herramientas. <em>Tú eliges cuánto necesitas.</em>',
            'One system. All the tools. <em>You choose how much you need.</em>'),
  plansSub: b('Los tres planes incluyen el mismo CRM completo y el mismo agente de ventas por WhatsApp, Instagram y Web. Cambia el volumen de conversaciones y la cantidad de integraciones personalizadas.',
              'All three plans include the same complete CRM and the same sales agent across WhatsApp, Instagram and web. What changes is conversation volume and the number of custom integrations.'),
  base: [b('Agente de ventas con IA por WhatsApp, Instagram y Web','AI sales agent on WhatsApp, Instagram and web'), b('Reconocimiento de fotos','Photo recognition'),
         b('Catálogo','Catalog'), b('Stock','Stock'), b('Inbox unificado','Unified inbox'), b('Ventas','Sales'), b('Clientes','Customers'), b('Analítica','Analytics')],

  // conv = conversaciones al mes incluidas; integ = integraciones personalizadas incluidas (sin montos)
  plans: [
    {name:'Starter', conv:500, integ:1,
     tag: b('Para empezar a vender sin perder ni una conversación.', 'Start selling without losing a single conversation.')},
    {name:'Growth', rec:true, conv:2000, integ:2,
     tag: b('Para tiendas que ya venden fuerte y necesitan que nada se les escape.', 'For stores already selling hard that can’t afford to miss anything.')},
    {name:'Pro', conv:5000, integ:3,
     extra: [b('Soporte prioritario', 'Priority support')],
     tag: b('Para operaciones grandes que no pueden fallar.', 'For large operations that can’t fail.')}
  ],
  plansNote: b('Las integraciones personalizadas (pasarela de pago, transportadora, calendario, etc.) se definen según tu negocio. Las que requieran desarrollo a medida se cotizan por separado.',
               'Custom integrations (payment gateway, carrier, calendar, etc.) are defined around your business. Anything requiring custom development is quoted separately.'),
  metaNote: b('Los costos de Meta/WhatsApp, cuando apliquen, pueden cobrarse por separado según las tarifas vigentes de Meta.',
              'Meta/WhatsApp costs, when applicable, may be charged separately according to Meta’s current rates.'),

  faq: [
    {q: b('¿En qué se diferencia de Agentes Automatizados?', 'How is it different from Automated Agents?'),
     a: b('Agentes Automatizados es el agente de IA solo, para cualquier tipo de negocio. Lazy Commerce es el sistema completo para vender producto: el agente de ventas más el CRM, el catálogo y el stock, el inbox unificado, el reconocimiento de fotos y la analítica, en un solo paquete.',
          'Automated Agents is the AI agent on its own, for any type of business. Lazy Commerce is the complete system for selling products: the sales agent plus the CRM, catalog and stock, unified inbox, photo recognition and analytics, in a single package.')},
    {q: b('¿Qué cuenta como una conversación?', 'What counts as a conversation?'),
     a: b('Una conversación es una interacción iniciada por un cliente dentro de una ventana de atención de 24 horas por canal. Los mensajes seguidos del mismo cliente en esa ventana cuentan como una sola conversación, no como mensajes sueltos.',
          'A conversation is an interaction started by a customer within a 24-hour service window per channel. Consecutive messages from the same customer in that window count as one conversation, not as individual messages.')},
    {q: b('¿Qué pasa si paso las conversaciones de mi plan?', 'What happens if I go over my plan’s conversations?'),
     a: b('Lo revisamos contigo y evaluamos pasar al plan siguiente antes de generar cualquier cargo adicional.',
          'We review it with you and assess moving to the next plan before any additional charge.')},
    {q: b('¿Los costos de WhatsApp están incluidos?', 'Are WhatsApp costs included?'),
     a: b('Meta cobra algunas conversaciones de WhatsApp según sus tarifas vigentes (por ejemplo, los mensajes que inicia tu negocio fuera de la ventana de 24 horas). Esos costos, cuando apliquen, pueden cobrarse por separado.',
          'Meta charges for some WhatsApp conversations according to its current rates (for example, messages your business starts outside the 24-hour window). Those costs, when applicable, may be charged separately.')},
    {q: b('¿Qué es una integración personalizada?', 'What is a custom integration?'),
     a: b('Conectar Lazy Commerce con otra herramienta de tu negocio: tu pasarela de pago, tu transportadora, tu calendario u otra que uses. Cada plan incluye un número de integraciones; las que requieran desarrollo a medida se cotizan por separado.',
          'Connecting Lazy Commerce to another tool your business uses: your payment gateway, your carrier, your calendar or another one. Each plan includes a number of integrations; those that require custom development are quoted separately.')},
    {q: b('¿Hay permanencia?', 'Is there a minimum term?'),
     a: b('No. La mensualidad se cancela con 15 días de aviso. La implementación es un pago único.',
          'No. The monthly fee can be cancelled with 15 days’ notice. Implementation is a one-time payment.')},
    {q: b('¿Cuánto cuesta?', 'How much does it cost?'),
     a: b('Cada plan se cotiza según tu tienda: tu catálogo, tus canales y las integraciones que necesites. Se paga una implementación única y una mensualidad. Toca «Cotizar» y te enviamos la propuesta por WhatsApp.',
          'Each plan is quoted around your store: your catalog, your channels and the integrations you need. There is a one-time implementation and a monthly fee. Tap “Get a quote” and we’ll send you the proposal on WhatsApp.')}
  ],

  // Tarjeta destacada en sectores/<key>.html
  sectors: ['tiendas-de-ropa']
};
