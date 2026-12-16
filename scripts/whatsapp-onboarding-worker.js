/*
 * whatsapp-onboarding-worker.js — Cloudflare Worker que completa el registro insertado (Embedded Signup)
 * de WhatsApp para la app de Meta "Lazy Company Tech Provider" (ID 1852113949270624).
 * Lo llama conectar-whatsapp.js desde https://lazycompanies.com/conectar-whatsapp.html.
 *
 * NO lo sirve GitHub Pages: se despliega en Cloudflare con el nombre `lazy-wa-onboarding`
 *   → https://lazy-wa-onboarding.lazycompanies.workers.dev  (si cambia, actualizar WORKER_URL en conectar-whatsapp.js).
 *   Cuenta de Cloudflare: lazycompanies@gmail.com (Sofía está en otra cuenta). Workers & Pages → lazy-wa-onboarding → Edit code.
 *
 * Configuración en Cloudflare (Settings):
 *   Variables and Secrets
 *     META_APP_ID      (texto)   1852113949270624
 *     META_APP_SECRET  (secreto) Meta for Developers → la app → Configuración de la app → Básica → Clave secreta.
 *                                La pega Marcos directamente en Cloudflare; NUNCA va al repo (el repo es público).
 *     TOKEN_KEY        (secreto) 32 bytes aleatorios en base64 para cifrar tokens y PIN (AES-GCM).
 *                                Generar en PowerShell (queda en el portapapeles, no se muestra):
 *                                $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b) | Set-Clipboard
 *                                Si se pierde, los tokens guardados ya no se pueden descifrar.
 *   Bindings
 *     KV namespace "lazy-wa-clients" (ID 426c3dd543564331b5e3b22c9b4c2707) con nombre de variable WA_CLIENTS.
 *
 * Qué hace POST /onboard { code, waba_id?, phone_number_id?, business_id?, event? }:
 *   1. Canjea el `code` (vence en ~30 s) por el token de integración del negocio cliente.
 *   2. Si el navegador no mandó waba_id / phone_number_id, los averigua con debug_token y la Graph API.
 *   3. Suscribe la app a los webhooks de esa cuenta de WhatsApp Business (POST /{waba}/subscribed_apps).
 *   4. Registra el número en la Cloud API con un PIN de 6 dígitos aleatorio (salvo coexistencia o sin número).
 *   5. Guarda en KV `waba:<id>` el token y el PIN CIFRADOS + datos no sensibles. Nunca devuelve el token.
 *   → 200 { ok:true, waba_id, phone_number_id, display_phone_number, steps }  |  4xx/5xx { ok:false, error }
 *
 * GET /health → { ok, config_ok, key_ok, secret_ok }: comprueba que TOKEN_KEY sea válida y que Meta acepte
 *   META_APP_SECRET (pide GET /{app_id} con el token de app). Solo devuelve sí/no, nunca valores.
 *
 * /webhook — webhooks de WhatsApp de la app (Meta → caso de uso de WhatsApp → Configuración → Webhook):
 *   GET  verificación de Meta: devuelve hub.challenge si hub.verify_token === VERIFY_TOKEN. El token de
 *        verificación es público a propósito: lo que protege es la firma de cada aviso (abajo).
 *   POST solo acepta avisos firmados por Meta (X-Hub-Signature-256 = HMAC-SHA256 del cuerpo con
 *        META_APP_SECRET). Campo `account_update` con evento PARTNER_APP_UNINSTALLED (el negocio quitó la
 *        app), PARTNER_REMOVED (dejó de compartir la cuenta) o ACCOUNT_DELETED → borra `waba:<id>` del KV
 *        (token, PIN y datos). Responde 200 a todo aviso firmado, aunque no le interese.
 *   Campo `messages`: guarda en KV `inbox:<waba>` los mensajes entrantes y los estados (entregado, leído…)
 *        de los enviados, SOLO de clientes conectados (de otras cuentas no guarda nada). Máximo 100 por
 *        cliente; la clave vence sola a los 30 días sin movimiento.
 *   La URL de webhook es UNA por app: si otra plataforma necesita después los mensajes entrantes, este
 *   Worker tendrá que reenviárselos (no crear otra URL en Meta).
 *
 * /admin — consola interna del equipo de Lazy: https://lazy-wa-onboarding.lazycompanies.workers.dev/admin
 *   GET /admin, /admin/app.css, /admin/app.js → la página (sin secretos; CSP estricta, noindex, no se guarda en caché).
 *   /admin/api/* exige `Authorization: Bearer <ADMIN_KEY>` y el mismo origen. 10 claves erradas → 10 min de bloqueo por IP.
 *     GET    clients            clientes conectados (nunca devuelve tokens)
 *     POST   clients            cliente manual {waba_id, phone_number_id, token, label?}: número propio o de prueba que no
 *                               pasó por conectar-whatsapp.html. Meta valida el token antes de guardarlo cifrado.
 *     DELETE clients?waba=ID    quita al cliente: desuscribe la app de su cuenta y borra token, PIN y mensajes
 *                               (es el borrado "a mano" que promete la política de privacidad al terminar el servicio).
 *     GET    templates?waba=ID  plantillas de mensaje del cliente
 *     POST   templates          crea una plantilla {waba, name, category, language, body, examples[]} y la manda a revisión de Meta
 *     POST   send               envía {waba, to, kind:'template'|'text', template?, language?, params?, text?}
 *     GET    messages?waba=ID   conversación reciente del cliente
 *   ADMIN_KEY (secreto, ≥ 32 caracteres): se genera igual que TOKEN_KEY (comando de arriba). Marcos la pega en Cloudflare
 *   y la guarda en su gestor de contraseñas; es la clave para entrar a la consola.
 *   Workers KV gratis = 1000 escrituras al día (cada mensaje o estado es una): alcanza para pruebas y pocos clientes;
 *   con volumen real, pasar los mensajes a D1.
 *
 * Compromisos de la política de privacidad (privacidad.html, secciones 4, 5 y 7): tokens cifrados,
 * solo para prestar el servicio, y borrar token + datos en máximo 15 días hábiles si el negocio
 * desconecta la app (automático por /webhook) o termina el servicio (consola → Clientes → Quitar).
 */

const GRAPH = 'https://graph.facebook.com/v25.0';
const ALLOWED_ORIGINS = [
  'https://lazycompanies.com',
  'https://www.lazycompanies.com',
  'http://localhost:8761',
  'http://127.0.0.1:8761',
];
const VERIFY_TOKEN = 'lazy-wa-onboarding';           // público: la seguridad está en la firma
const REMOVAL_EVENTS = ['PARTNER_APP_UNINSTALLED', 'PARTNER_REMOVED', 'ACCOUNT_DELETED'];
const MAX_WEBHOOK_BYTES = 1024 * 1024;
const RATE = { max: 10, windowMs: 10 * 60 * 1000 };   // por IP y por instancia (freno básico de abuso)
const hits = new Map();
const ADMIN_FAILS = { max: 10, windowMs: 10 * 60 * 1000 };
const adminFails = new Map();
const INBOX_MAX = 100;
const INBOX_TTL = 30 * 24 * 60 * 60;                   // segundos
const STATUS_RANK = { accepted: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
const TEMPLATE_CATEGORIES = ['UTILITY', 'MARKETING'];
const LANG_RE = /^[a-z]{2,3}(_[A-Z]{2})?$/;
const TEMPLATE_NAME_RE = /^[a-z0-9_]{1,512}$/;
const ID_RE = /^\d{1,32}$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return handleAdmin(request, env, url);

    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method === 'GET' && url.pathname === '/') return json({ ok: true, service: 'lazy-wa-onboarding' }, 200, cors);
    if (url.pathname === '/webhook') return handleWebhook(request, env, url);   // Meta: sin CORS ni límite por IP
    const isHealth = request.method === 'GET' && url.pathname === '/health';
    if (!isHealth && (request.method !== 'POST' || url.pathname !== '/onboard')) return json({ ok: false, error: 'not_found' }, 404, cors);
    if (!isHealth && !ALLOWED_ORIGINS.includes(origin)) return json({ ok: false, error: 'origin_not_allowed' }, 403, cors);

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (rateLimited(ip)) return json({ ok: false, error: 'rate_limited' }, 429, cors);

    const missing = ['META_APP_ID', 'META_APP_SECRET', 'TOKEN_KEY', 'WA_CLIENTS'].filter((k) => !env[k]);
    if (missing.length) console.log('config_missing', missing.join(','));
    if (isHealth) return json(await health(env, missing), 200, cors);
    if (missing.length) return json({ ok: false, error: 'not_configured' }, 500, cors);

    let body;
    try { body = await request.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400, cors); }
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (code.length < 10 || code.length > 4096) return json({ ok: false, error: 'bad_code' }, 400, cors);
    const ids = {};
    for (const k of ['waba_id', 'phone_number_id', 'business_id']) {
      const v = body[k];
      if (v == null || v === '') continue;
      if (!/^\d{1,32}$/.test(String(v))) return json({ ok: false, error: 'bad_' + k }, 400, cors);
      ids[k] = String(v);
    }
    const event = typeof body.event === 'string' ? body.event.slice(0, 64) : '';

    try {
      const result = await onboard(env, code, ids, event);
      return json({ ok: true, ...result }, 200, cors);
    } catch (err) {
      console.log('onboard_failed', err && err.message);
      return json({ ok: false, error: 'onboard_failed' }, 502, cors);
    }
  },
};

/* ---------- webhooks de Meta ---------- */
async function handleWebhook(request, env, url) {
  const text = (body, status) => new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  if (request.method === 'GET') {
    const challenge = url.searchParams.get('hub.challenge') || '';
    const ok = url.searchParams.get('hub.mode') === 'subscribe'
      && url.searchParams.get('hub.verify_token') === VERIFY_TOKEN
      && /^[A-Za-z0-9_-]{1,256}$/.test(challenge);
    return ok ? text(challenge, 200) : text('forbidden', 403);
  }
  if (request.method !== 'POST') return text('not_found', 404);
  if (!env.META_APP_SECRET || !env.WA_CLIENTS) return text('not_configured', 500);

  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_WEBHOOK_BYTES) return text('too_large', 413);
  if (!(await validSignature(env.META_APP_SECRET, raw, request.headers.get('X-Hub-Signature-256') || ''))) {
    console.log('webhook_bad_signature');
    return text('bad_signature', 401);
  }
  let body;
  try { body = JSON.parse(new TextDecoder().decode(raw)); } catch { return text('bad_json', 400); }

  const inbox = new Map();   // wabaId → { add: [...], statuses: [...] }
  for (const entry of (body && body.entry) || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      if (change.field === 'account_update' && REMOVAL_EVENTS.includes(value.event)) {
        const wabaId = String((value.waba_info && value.waba_info.waba_id) || entry.id || '');
        if (!ID_RE.test(wabaId)) continue;
        await deleteClientData(env, wabaId);
        console.log('client_data_deleted', value.event, wabaId);
      } else if (change.field === 'messages') {
        const wabaId = String(entry.id || '');
        if (!ID_RE.test(wabaId)) continue;
        const b = inbox.get(wabaId) || { add: [], statuses: [] };
        /** @type {Record<string, string>} */
        const names = {};
        for (const ct of value.contacts || []) if (ct && ct.wa_id) names[ct.wa_id] = (ct.profile && ct.profile.name) || '';
        for (const m of value.messages || []) if (m) b.add.push(incomingEntry(m, names));
        for (const s of value.statuses || []) if (s && s.id) b.statuses.push(s);
        inbox.set(wabaId, b);
      }
    }
  }
  // Mensajes y estados: solo de clientes conectados; de cualquier otra cuenta no se guarda nada.
  for (const [wabaId, b] of inbox) {
    if (!b.add.length && !b.statuses.length) continue;
    if (!(await env.WA_CLIENTS.get('waba:' + wabaId))) continue;
    await updateInbox(env, wabaId, b.add, b.statuses);
  }
  return text('ok', 200);
}

async function deleteClientData(env, wabaId) {
  await env.WA_CLIENTS.delete('waba:' + wabaId);
  await env.WA_CLIENTS.delete('inbox:' + wabaId);
}

function incomingEntry(m, names) {
  const kind = String(m.type || 'unknown').slice(0, 32);
  let txt = '';
  if (kind === 'text') txt = m.text && m.text.body;
  else if (kind === 'button') txt = m.button && m.button.text;
  else if (kind === 'interactive') {
    const i = m.interactive || {};
    txt = (i.button_reply && i.button_reply.title) || (i.list_reply && i.list_reply.title) || '';
  } else if (kind === 'reaction') txt = m.reaction && m.reaction.emoji;
  else if (['image', 'video', 'document'].includes(kind)) txt = m[kind] && m[kind].caption;
  return {
    dir: 'in',
    id: String(m.id || '').slice(0, 128),
    peer: String(m.from || '').replace(/\D/g, '').slice(0, 20),
    name: String(names[m.from] || '').slice(0, 100),
    kind,
    text: String(txt || '').slice(0, 4096),
    ts: (Number(m.timestamp) || Math.floor(Date.now() / 1000)) * 1000,
  };
}

// Conversación reciente del cliente en KV `inbox:<waba>`: agrega mensajes nuevos y sube el estado de los
// enviados (accepted → sent → delivered → read; failed siempre gana). Los estados no bajan si llegan desordenados.
async function updateInbox(env, wabaId, add, statuses) {
  const key = 'inbox:' + wabaId;
  let list;
  try { list = JSON.parse((await env.WA_CLIENTS.get(key)) || '[]'); } catch { list = []; }
  if (!Array.isArray(list)) list = [];
  let changed = false;
  for (const e of add) {
    if (e.id && list.some((x) => x.id === e.id)) continue;
    list.push(e);
    changed = true;
  }
  for (const s of statuses) {
    const e = list.find((x) => x.dir === 'out' && x.id === s.id);
    const st = String(s.status || '');
    if (!e || !(st in STATUS_RANK) || e.status === st) continue;
    if (e.status === 'failed' || STATUS_RANK[st] < (STATUS_RANK[e.status] ?? -1)) continue;
    e.status = st;
    if (st === 'failed') {
      const er = (s.errors && s.errors[0]) || {};
      e.error = String(er.title || er.message || '').slice(0, 200);
    }
    changed = true;
  }
  if (!changed) return;
  list.sort((a, b) => a.ts - b.ts);
  if (list.length > INBOX_MAX) list = list.slice(-INBOX_MAX);
  await env.WA_CLIENTS.put(key, JSON.stringify(list), { expirationTtl: INBOX_TTL });
}

async function validSignature(secret, raw, header) {
  const m = /^sha256=([0-9a-f]{64})$/i.exec(header);
  if (!m) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const sig = new Uint8Array(m[1].match(/../g).map((h) => parseInt(h, 16)));
  return crypto.subtle.verify('HMAC', key, sig, raw);   // comparación en tiempo constante
}

async function health(env, missing) {
  const out = { ok: false, config_ok: missing.length === 0, key_ok: false, secret_ok: false };
  if (env.TOKEN_KEY) { try { await importKey(env.TOKEN_KEY); out.key_ok = true; } catch { /* clave inválida */ } }
  if (env.META_APP_ID && env.META_APP_SECRET) {
    const app = await graph('GET', '/' + env.META_APP_ID + '?fields=id', env.META_APP_ID + '|' + env.META_APP_SECRET);
    out.secret_ok = String(app.id || '') === String(env.META_APP_ID);
    if (!out.secret_ok) console.log('health_secret', errMsg(app));
  }
  out.ok = out.config_ok && out.key_ok && out.secret_ok;
  return out;
}

async function onboard(env, code, ids, event) {
  const steps = {};
  // La clave de cifrado se valida ANTES de canjear: el código del cliente solo sirve una vez.
  const key = await importKey(env.TOKEN_KEY);

  // 1. Canjear el código por el token del negocio cliente
  const tok = await graph('POST', '/oauth/access_token', null, {
    client_id: env.META_APP_ID,
    client_secret: env.META_APP_SECRET,
    code,
  });
  if (!tok.access_token) throw new Error('exchange: ' + errMsg(tok));
  const token = tok.access_token;
  steps.exchange = 'ok';

  // 2. Averiguar la cuenta de WhatsApp si el navegador no la mandó
  let wabaId = ids.waba_id || null;
  if (!wabaId) {
    const dbg = await graph('GET', '/debug_token?input_token=' + encodeURIComponent(token), env.META_APP_ID + '|' + env.META_APP_SECRET);
    const scope = ((dbg.data && dbg.data.granular_scopes) || []).find((g) => g.scope === 'whatsapp_business_management');
    wabaId = scope && scope.target_ids && scope.target_ids[0] ? String(scope.target_ids[0]) : null;
    if (!wabaId) throw new Error('no_waba: ' + errMsg(dbg));
  }

  let phoneId = ids.phone_number_id || null;
  if (!phoneId && event !== 'FINISH_ONLY_WABA') {
    const list = await graph('GET', '/' + wabaId + '/phone_numbers?fields=id', token);
    phoneId = list.data && list.data[0] ? String(list.data[0].id) : null;
  }

  // 3. Suscribir la app a los webhooks de la cuenta
  const sub = await graph('POST', '/' + wabaId + '/subscribed_apps', token);
  steps.subscribed = sub.success === true ? 'ok' : 'error: ' + errMsg(sub);

  // 4. Registrar el número en la Cloud API (no en coexistencia: ahí el número sigue en la app de WhatsApp)
  let pin = null;
  let displayPhone = null;
  if (phoneId) {
    if (event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING') {
      steps.registered = 'skipped: coexistence';
    } else {
      pin = randomPin();
      const reg = await graph('POST', '/' + phoneId + '/register', token, { messaging_product: 'whatsapp', pin });
      steps.registered = reg.success === true ? 'ok' : 'error: ' + errMsg(reg);
      if (reg.success !== true) pin = null;
    }
    const ph = await graph('GET', '/' + phoneId + '?fields=display_phone_number,verified_name', token);
    displayPhone = ph.display_phone_number || null;
  } else {
    steps.registered = 'skipped: no phone';
  }

  // 5. Guardar cifrado
  const record = {
    waba_id: wabaId,
    phone_number_id: phoneId,
    display_phone_number: displayPhone,
    business_id: ids.business_id || null,
    event: event || null,
    token_enc: await encrypt(key, token),
    pin_enc: pin ? await encrypt(key, pin) : null,
    steps,
    connected_at: new Date().toISOString(),
  };
  await env.WA_CLIENTS.put('waba:' + wabaId, JSON.stringify(record));
  console.log('onboarded', wabaId, phoneId, JSON.stringify(steps));

  return { waba_id: wabaId, phone_number_id: phoneId, display_phone_number: displayPhone, steps };
}

/* ---------- consola interna (/admin) ---------- */
const PAGE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; "
    + "font-src https://fonts.gstatic.com; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const API_HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

async function handleAdmin(request, env, url) {
  const p = url.pathname.replace(/\/+$/, '') || '/admin';
  if (request.method === 'GET') {
    if (p === '/admin') return asset(CONSOLE_HTML, 'text/html; charset=utf-8');
    if (p === '/admin/app.css') return asset(CONSOLE_CSS, 'text/css; charset=utf-8');
    if (p === '/admin/app.js') return asset('(' + consoleApp.toString() + ')();\n', 'text/javascript; charset=utf-8');
  }
  if (!p.startsWith('/admin/api/')) return json({ ok: false, error: 'not_found' }, 404, API_HEADERS);

  // Solo la propia página: otro sitio no puede llamar la API desde el navegador de alguien.
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ ok: false, error: 'origin_not_allowed' }, 403, API_HEADERS);
  if (!env.ADMIN_KEY || String(env.ADMIN_KEY).length < 32) return json({ ok: false, error: 'admin_not_configured' }, 503, API_HEADERS);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (adminLocked(ip)) return json({ ok: false, error: 'rate_limited' }, 429, API_HEADERS);
  if (!(await adminAuthorized(String(env.ADMIN_KEY), request.headers.get('Authorization') || ''))) {
    adminFailed(ip);
    console.log('admin_unauthorized');
    return json({ ok: false, error: 'unauthorized' }, 401, API_HEADERS);
  }
  const missing = ['META_APP_ID', 'META_APP_SECRET', 'TOKEN_KEY', 'WA_CLIENTS'].filter((k) => !env[k]);
  if (missing.length) return json({ ok: false, error: 'not_configured' }, 500, API_HEADERS);

  let body = {};
  if (request.method === 'POST') {
    try { body = await request.json(); } catch { return json({ ok: false, error: 'bad_json' }, 400, API_HEADERS); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
  }
  const route = request.method + ' ' + p.slice('/admin/api'.length);
  try {
    const [status, out] = await adminRoute(route, env, url, body);
    return json(out, status, API_HEADERS);
  } catch (err) {
    console.log('admin_failed', route, err && err.message);
    return json({ ok: false, error: 'server_error' }, 500, API_HEADERS);
  }
}

async function adminRoute(route, env, url, body) {
  const waba = url.searchParams.get('waba') || '';
  switch (route) {
    case 'GET /clients': return [200, { ok: true, clients: await listClients(env) }];
    case 'POST /clients': return addManualClient(env, body);
    case 'DELETE /clients': return removeClient(env, waba);
    case 'GET /templates': return listTemplates(env, waba);
    case 'POST /templates': return createTemplate(env, body);
    case 'POST /send': return sendMessage(env, body);
    case 'GET /messages': return listMessages(env, waba);
    default: return [404, { ok: false, error: 'not_found' }];
  }
}

async function adminAuthorized(expected, header) {
  const m = /^Bearer (\S{1,512})$/.exec(header);
  if (!m) return false;
  const [a, b] = await Promise.all([sha256(m[1]), sha256(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];   // tiempo constante
  return diff === 0;
}
function adminLocked(ip) {
  const now = Date.now();
  const arr = (adminFails.get(ip) || []).filter((t) => now - t < ADMIN_FAILS.windowMs);
  adminFails.set(ip, arr);
  return arr.length >= ADMIN_FAILS.max;
}
function adminFailed(ip) {
  const arr = adminFails.get(ip) || [];
  arr.push(Date.now());
  adminFails.set(ip, arr);
}
async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

async function loadClient(env, wabaId) {
  if (!ID_RE.test(String(wabaId))) return null;
  const raw = await env.WA_CLIENTS.get('waba:' + wabaId);
  if (!raw) return null;
  let rec;
  try { rec = JSON.parse(raw); } catch { return null; }
  if (!rec || !rec.token_enc) return null;
  const token = await decrypt(await importKey(env.TOKEN_KEY), rec.token_enc);
  return { rec, token };
}

async function listClients(env) {
  const out = [];
  let cursor;
  do {
    const page = await env.WA_CLIENTS.list({ prefix: 'waba:', cursor });
    for (const k of page.keys) {
      let r = null;
      try { r = JSON.parse((await env.WA_CLIENTS.get(k.name)) || 'null'); } catch { r = null; }
      if (!r || !r.waba_id) continue;
      out.push({
        waba_id: String(r.waba_id),
        phone_number_id: r.phone_number_id || null,
        display_phone_number: r.display_phone_number || null,
        label: r.label || null,
        source: r.source || 'embedded_signup',
        registered: (r.steps && r.steps.registered) || null,
        connected_at: r.connected_at || null,
      });
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  out.sort((a, b) => String(b.connected_at).localeCompare(String(a.connected_at)));
  return out;
}

async function addManualClient(env, body) {
  const wabaId = String(body.waba_id || '').trim();
  const phoneId = String(body.phone_number_id || '').trim();
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  const label = typeof body.label === 'string' ? body.label.trim().slice(0, 60) : '';
  if (!ID_RE.test(wabaId)) return [400, { ok: false, error: 'bad_waba_id' }];
  if (!ID_RE.test(phoneId)) return [400, { ok: false, error: 'bad_phone_number_id' }];
  if (!/^[A-Za-z0-9_|.-]{20,2048}$/.test(token)) return [400, { ok: false, error: 'bad_token' }];
  const existing = await env.WA_CLIENTS.get('waba:' + wabaId);
  if (existing) {
    let r = {};
    try { r = JSON.parse(existing) || {}; } catch { r = {}; }
    if (r.source !== 'manual') return [409, { ok: false, error: 'client_exists' }];   // no pisar un registro de Meta
  }
  const key = await importKey(env.TOKEN_KEY);
  // Meta confirma que el token ve esa cuenta y que el número es de ella
  const list = await graph('GET', '/' + wabaId + '/phone_numbers?fields=id,display_phone_number', token);
  if (!Array.isArray(list.data)) return [400, { ok: false, error: 'token_check_failed', detail: errMsg(list) }];
  const phone = list.data.find((x) => String(x.id) === phoneId);
  if (!phone) return [400, { ok: false, error: 'phone_not_in_waba' }];
  const sub = await graph('POST', '/' + wabaId + '/subscribed_apps', token);
  const record = {
    waba_id: wabaId,
    phone_number_id: phoneId,
    display_phone_number: phone.display_phone_number || null,
    business_id: null,
    event: null,
    label: label || null,
    source: 'manual',
    token_enc: await encrypt(key, token),
    pin_enc: null,
    steps: { manual: 'ok', subscribed: sub.success === true ? 'ok' : 'error: ' + errMsg(sub) },
    connected_at: new Date().toISOString(),
  };
  await env.WA_CLIENTS.put('waba:' + wabaId, JSON.stringify(record));
  console.log('manual_client_saved', wabaId, phoneId, record.steps.subscribed);
  return [200, { ok: true, waba_id: wabaId, phone_number_id: phoneId, display_phone_number: record.display_phone_number, steps: record.steps }];
}

async function removeClient(env, wabaId) {
  if (!ID_RE.test(wabaId)) return [400, { ok: false, error: 'bad_waba_id' }];
  if (!(await env.WA_CLIENTS.get('waba:' + wabaId))) return [404, { ok: false, error: 'client_not_found' }];
  let unsubscribed = 'skipped';
  try {
    const c = await loadClient(env, wabaId);
    if (c) {
      const r = await graph('DELETE', '/' + wabaId + '/subscribed_apps', c.token);
      unsubscribed = r.success === true ? 'ok' : 'error: ' + errMsg(r);
    }
  } catch (err) {
    unsubscribed = 'error: ' + (err && err.message);
  }
  await deleteClientData(env, wabaId);
  console.log('client_removed', wabaId, unsubscribed);
  return [200, { ok: true, unsubscribed }];
}

async function listTemplates(env, wabaId) {
  const c = await loadClient(env, wabaId);
  if (!c) return [404, { ok: false, error: 'client_not_found' }];
  const r = await graph('GET', '/' + c.rec.waba_id + '/message_templates?fields=name,status,category,language,components,rejected_reason&limit=100', c.token);
  if (!Array.isArray(r.data)) return [502, graphError(r)];
  const templates = r.data.map((tp) => {
    const b = (tp.components || []).find((x) => x.type === 'BODY') || {};
    const text = String(b.text || '');
    return {
      id: String(tp.id || ''),
      name: String(tp.name || ''),
      status: String(tp.status || ''),
      category: String(tp.category || ''),
      language: String(tp.language || ''),
      rejected_reason: tp.rejected_reason && tp.rejected_reason !== 'NONE' ? String(tp.rejected_reason) : null,
      body: text,
      variables: templateVars(text).length,
    };
  });
  return [200, { ok: true, templates }];
}

async function createTemplate(env, body) {
  const c = await loadClient(env, String(body.waba || ''));
  if (!c) return [404, { ok: false, error: 'client_not_found' }];
  const name = String(body.name || '').trim();
  const category = String(body.category || '').toUpperCase();
  const language = String(body.language || '').trim();
  const text = typeof body.body === 'string' ? body.body.trim() : '';
  if (!TEMPLATE_NAME_RE.test(name)) return [400, { ok: false, error: 'bad_name' }];
  if (!TEMPLATE_CATEGORIES.includes(category)) return [400, { ok: false, error: 'bad_category' }];
  if (!LANG_RE.test(language)) return [400, { ok: false, error: 'bad_language' }];
  if (!text || text.length > 1024) return [400, { ok: false, error: 'bad_body' }];
  const nums = templateVars(text);
  if (nums.some((n, i) => n !== i + 1)) return [400, { ok: false, error: 'bad_variables' }];
  const examples = Array.isArray(body.examples) ? body.examples.map((x) => String(x).trim()) : [];
  if (examples.length !== nums.length || examples.some((x) => !x || x.length > 200)) return [400, { ok: false, error: 'bad_examples' }];
  /** @type {Record<string, any>} */
  const component = { type: 'BODY', text };
  if (nums.length) component.example = { body_text: [examples] };
  const r = await graphJson('POST', '/' + c.rec.waba_id + '/message_templates', c.token, { name, category, language, components: [component] });
  if (!r.id) return [502, graphError(r)];
  console.log('template_created', c.rec.waba_id, name, r.status);
  return [200, { ok: true, id: String(r.id), status: String(r.status || 'PENDING'), category: String(r.category || category) }];
}

async function sendMessage(env, body) {
  const c = await loadClient(env, String(body.waba || ''));
  if (!c) return [404, { ok: false, error: 'client_not_found' }];
  if (!c.rec.phone_number_id) return [400, { ok: false, error: 'no_phone' }];
  const to = String(body.to || '').replace(/[\s()+.-]/g, '');
  if (!/^\d{8,15}$/.test(to)) return [400, { ok: false, error: 'bad_to' }];
  /** @type {Record<string, any>} */
  let payload;
  let logText;
  if (body.kind === 'text') {
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > 4096) return [400, { ok: false, error: 'bad_text' }];
    payload = { messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'text', text: { preview_url: false, body: text } };
    logText = text;
  } else if (body.kind === 'template') {
    const name = String(body.template || '');
    const language = String(body.language || '');
    if (!TEMPLATE_NAME_RE.test(name) || !LANG_RE.test(language)) return [400, { ok: false, error: 'bad_template' }];
    const params = Array.isArray(body.params) ? body.params.map((x) => String(x).trim()) : [];
    if (params.length > 20 || params.some((x) => !x || x.length > 1024)) return [400, { ok: false, error: 'bad_params' }];
    payload = { messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'template', template: { name, language: { code: language } } };
    if (params.length) payload.template.components = [{ type: 'body', parameters: params.map((x) => ({ type: 'text', text: x })) }];
    // `preview` = texto de la plantilla ya rellenado que muestra la consola; solo sirve para el historial.
    const preview = typeof body.preview === 'string' ? body.preview.trim() : '';
    logText = preview ? name + ': ' + preview : '[' + name + ']' + (params.length ? ' ' + params.join(' · ') : '');
  } else {
    return [400, { ok: false, error: 'bad_kind' }];
  }
  const r = await graphJson('POST', '/' + c.rec.phone_number_id + '/messages', c.token, payload);
  const id = r.messages && r.messages[0] && r.messages[0].id;
  if (!id) return [502, graphError(r)];
  await updateInbox(env, c.rec.waba_id, [{ dir: 'out', id: String(id), peer: to, name: '', kind: body.kind, text: logText.slice(0, 4096), status: 'accepted', ts: Date.now() }], []);
  console.log('message_sent', c.rec.waba_id, body.kind);
  return [200, { ok: true, message_id: String(id) }];
}

async function listMessages(env, wabaId) {
  if (!ID_RE.test(wabaId)) return [400, { ok: false, error: 'bad_waba_id' }];
  if (!(await env.WA_CLIENTS.get('waba:' + wabaId))) return [404, { ok: false, error: 'client_not_found' }];
  let list;
  try { list = JSON.parse((await env.WA_CLIENTS.get('inbox:' + wabaId)) || '[]'); } catch { list = []; }
  return [200, { ok: true, messages: Array.isArray(list) ? list.slice().reverse() : [] }];
}

function templateVars(text) {
  return [...new Set([...String(text).matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
}
function graphError(r) {
  return { ok: false, error: 'graph_error', detail: errMsg(r), code: (r && r.error && r.error.code) || null };
}
function asset(body, type) {
  return new Response(body, { status: 200, headers: { 'Content-Type': type, ...PAGE_HEADERS } });
}

/* ---------- Graph API ---------- */
async function graphJson(method, path, token, obj) {
  const r = await fetch(GRAPH + path, {
    method,
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: obj ? JSON.stringify(obj) : undefined,
  });
  let j;
  try { j = await r.json(); } catch { j = { error: { message: 'http_' + r.status } }; }
  return j;
}
async function graph(method, path, token, params) {
  /** @type {Record<string, string>} */
  const headers = {};
  if (token) headers['Authorization'] = 'Bearer ' + token;
  let body;
  if (params) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(params).toString();
  }
  const r = await fetch(GRAPH + path, { method, headers, body });
  let j;
  try { j = await r.json(); } catch { j = { error: { message: 'http_' + r.status } }; }
  return j;
}
function errMsg(j) { return (j && j.error && (j.error.message || j.error.type)) || 'unknown'; }

/* ---------- cifrado AES-GCM (iv de 12 bytes + texto cifrado, en base64) ---------- */
async function importKey(b64) {
  const raw = b64ToBytes(b64);
  if (raw.length !== 32) throw new Error('TOKEN_KEY must be 32 bytes in base64');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function encrypt(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv); out.set(ct, iv.length);
  return bytesToB64(out);
}
// Sin `export`: Cloudflare trata los exports con nombre como entrypoints.
async function decrypt(key, b64) {
  const all = b64ToBytes(b64);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12));
  return new TextDecoder().decode(pt);
}
function b64ToBytes(b64) { return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); }
function bytesToB64(bytes) { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); }
function randomPin() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(n).padStart(6, '0');
}

/* ---------- utilidades ---------- */
function corsHeaders(origin) {
  const h = { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
  if (ALLOWED_ORIGINS.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}
function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}
function rateLimited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < RATE.windowMs);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > RATE.max;
}

/* =====================================================================================================
 * Página de la consola (/admin). Sin secretos: la clave la escribe la persona y vive en sessionStorage.
 * El JS se escribe como función normal y se sirve con consoleApp.toString(): el Worker NUNCA la ejecuta.
 * ===================================================================================================== */
const CONSOLE_HTML = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Lazy Company · WhatsApp</title>
<link rel="icon" href="data:,">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&family=Playfair+Display:wght@500&display=swap">
<link rel="stylesheet" href="/admin/app.css">
</head>
<body>
<header class="top">
  <div class="brand"><strong>Lazy Company</strong><span data-i18n="subtitle">Consola de WhatsApp</span></div>
  <div class="top-actions">
    <button type="button" id="lang">EN</button>
    <button type="button" id="logout" hidden data-i18n="logout">Salir</button>
  </div>
</header>
<main>
  <section id="login" class="card narrow" aria-labelledby="login-title">
    <h1 id="login-title" data-i18n="loginTitle">Entrar a la consola</h1>
    <p class="hint" data-i18n="loginText"></p>
    <form id="login-form">
      <input type="text" name="username" autocomplete="username" value="lazy-admin" hidden>
      <label for="key" data-i18n="keyLabel">Clave de administrador</label>
      <input id="key" name="password" type="password" autocomplete="current-password" required>
      <button class="primary" type="submit" data-i18n="enter">Entrar</button>
      <p id="login-msg" class="msg" role="status" aria-live="polite"></p>
    </form>
  </section>

  <section id="app" hidden>
    <div class="bar">
      <div class="field">
        <label for="client" data-i18n="client">Cliente</label>
        <select id="client"></select>
      </div>
      <p id="client-meta" class="meta"></p>
      <button type="button" id="refresh" data-i18n="refresh">Actualizar</button>
    </div>
    <div class="tabs" role="tablist">
      <button type="button" role="tab" id="t-messages" data-tab="messages" aria-controls="tab-messages" aria-selected="true" data-i18n="tabMessages">Mensajes</button>
      <button type="button" role="tab" id="t-templates" data-tab="templates" aria-controls="tab-templates" aria-selected="false" tabindex="-1" data-i18n="tabTemplates">Plantillas</button>
      <button type="button" role="tab" id="t-clients" data-tab="clients" aria-controls="tab-clients" aria-selected="false" tabindex="-1" data-i18n="tabClients">Clientes</button>
    </div>

    <div id="tab-messages" role="tabpanel" aria-labelledby="t-messages" class="grid2">
      <form id="send-form" class="card" novalidate>
        <h2 data-i18n="sendTitle">Enviar mensaje</h2>
        <label for="to" data-i18n="to">Para</label>
        <input id="to" type="tel" inputmode="numeric" autocomplete="off" placeholder="573001234567">
        <fieldset>
          <legend data-i18n="kind">Tipo de mensaje</legend>
          <label class="radio"><input type="radio" name="kind" value="template" checked> <span data-i18n="kindTemplate">Plantilla</span></label>
          <label class="radio"><input type="radio" name="kind" value="text"> <span data-i18n="kindText">Texto libre</span></label>
        </fieldset>
        <div id="tpl-fields">
          <label for="tpl" data-i18n="template">Plantilla aprobada</label>
          <select id="tpl"></select>
          <p id="tpl-none" class="hint" data-i18n="noApproved" hidden></p>
          <div id="tpl-vars"></div>
          <p id="tpl-preview" class="preview" hidden></p>
        </div>
        <div id="text-fields" hidden>
          <label for="text" data-i18n="textLabel">Mensaje</label>
          <textarea id="text" maxlength="4096"></textarea>
          <p class="hint" data-i18n="textHint"></p>
        </div>
        <button id="send-btn" class="primary" type="submit" data-i18n="send">Enviar</button>
        <p id="send-msg" class="msg" role="status" aria-live="polite"></p>
      </form>
      <section class="card" aria-labelledby="conv-title">
        <div class="card-head"><h2 id="conv-title" data-i18n="convTitle">Conversación reciente</h2><button type="button" id="msgs-refresh" data-i18n="refresh">Actualizar</button></div>
        <p class="hint" data-i18n="convHint"></p>
        <p id="msgs-empty" class="empty" data-i18n="convEmpty" hidden></p>
        <ul id="msgs" class="list"></ul>
      </section>
    </div>

    <div id="tab-templates" role="tabpanel" aria-labelledby="t-templates" class="grid2" hidden>
      <form id="tpl-form" class="card" novalidate>
        <h2 data-i18n="newTpl">Nueva plantilla</h2>
        <label for="tpl-name" data-i18n="tplName">Nombre</label>
        <input id="tpl-name" type="text" maxlength="512" autocomplete="off" placeholder="pedido_listo">
        <p class="hint" data-i18n="tplNameHint"></p>
        <label for="tpl-category" data-i18n="category">Categoría</label>
        <select id="tpl-category">
          <option value="UTILITY" data-i18n="catUtilityLong">Utilidad</option>
          <option value="MARKETING" data-i18n="catMarketingLong">Marketing</option>
        </select>
        <label for="tpl-language" data-i18n="language">Idioma</label>
        <select id="tpl-language">
          <option value="es">es · Español</option>
          <option value="es_MX">es_MX · Español (México)</option>
          <option value="es_AR">es_AR · Español (Argentina)</option>
          <option value="es_ES">es_ES · Español (España)</option>
          <option value="en_US">en_US · English (US)</option>
          <option value="en">en · English</option>
        </select>
        <label for="tpl-body" data-i18n="body">Texto</label>
        <textarea id="tpl-body" maxlength="1024"></textarea>
        <p class="hint" data-i18n="bodyHint"></p>
        <div id="tpl-examples"></div>
        <button id="tpl-btn" class="primary" type="submit" data-i18n="createTpl">Enviar a revisión de Meta</button>
        <p id="tpl-msg" class="msg" role="status" aria-live="polite"></p>
      </form>
      <section class="card" aria-labelledby="tpls-title">
        <div class="card-head"><h2 id="tpls-title" data-i18n="tplTitle">Plantillas</h2><button type="button" id="tpl-refresh" data-i18n="refresh">Actualizar</button></div>
        <p id="tpl-list-msg" class="msg" role="status" aria-live="polite"></p>
        <ul id="tpl-rows" class="list"></ul>
      </section>
    </div>

    <div id="tab-clients" role="tabpanel" aria-labelledby="t-clients" class="grid2" hidden>
      <section class="card" aria-labelledby="clients-title">
        <h2 id="clients-title" data-i18n="clientsTitle">Clientes conectados</h2>
        <p class="hint"><span data-i18n="connectHint"></span> <a href="https://lazycompanies.com/conectar-whatsapp.html" target="_blank" rel="noopener">lazycompanies.com/conectar-whatsapp.html</a></p>
        <p id="clients-empty" class="empty" data-i18n="noClients" hidden></p>
        <ul id="client-list" class="list"></ul>
        <p id="clients-msg" class="msg" role="status" aria-live="polite"></p>
      </section>
      <form id="manual-form" class="card" autocomplete="off" novalidate>
        <h2 data-i18n="manualTitle">Agregar cliente manualmente</h2>
        <p class="hint" data-i18n="manualText"></p>
        <label for="m-waba" data-i18n="wabaId"></label>
        <input id="m-waba" inputmode="numeric" autocomplete="off">
        <label for="m-phone" data-i18n="phoneId"></label>
        <input id="m-phone" inputmode="numeric" autocomplete="off">
        <label for="m-token" data-i18n="token"></label>
        <input id="m-token" type="password" autocomplete="off">
        <label for="m-label" data-i18n="labelName"></label>
        <input id="m-label" maxlength="60" autocomplete="off">
        <button id="manual-btn" class="primary" type="submit" data-i18n="save">Guardar</button>
        <p id="manual-msg" class="msg" role="status" aria-live="polite"></p>
      </form>
    </div>
  </section>
</main>
<script src="/admin/app.js"></script>
</body>
</html>
`;

const CONSOLE_CSS = `:root{--carbon:#292A26;--oliva:#686B50;--oliva-aa:#585B43;--beige:#CFC5B3;--crema:#EDE7DC;--claro:#F7F4EF;--carbon-mid:#55574F;
--error:#8B2E22;--ok:#3F5A2E;--line:rgba(41,42,38,.14);--serif:'Playfair Display',Georgia,serif;--sans:'Montserrat',system-ui,sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
[hidden]{display:none!important}
body{background:var(--crema);color:var(--carbon);font:15px/1.55 var(--sans);min-height:100vh}
a{color:var(--oliva-aa)}
h1,h2{font-family:var(--serif);font-weight:500;line-height:1.2}
h1{font-size:28px;margin-bottom:6px}
h2{font-size:20px;margin-bottom:12px}
.top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px clamp(16px,4vw,40px);background:var(--claro);border-bottom:1px solid var(--line)}
.brand strong{display:block;font:500 21px/1.1 var(--serif)}
.brand span{font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--carbon-mid)}
.top-actions{display:flex;gap:8px}
main{max-width:1180px;margin:0 auto;padding:28px clamp(16px,4vw,40px) 64px}
.card{background:var(--claro);border:1px solid var(--line);border-radius:14px;padding:22px}
.narrow{max-width:440px;margin:48px auto}
.card-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px}
.card-head h2{margin:0}
label{display:block;font-size:13px;font-weight:600;margin:14px 0 6px}
input,select,textarea{width:100%;font:inherit;color:inherit;background:#fff;border:1px solid rgba(41,42,38,.28);border-radius:8px;padding:10px 12px}
textarea{min-height:120px;resize:vertical}
input:focus-visible,select:focus-visible,textarea:focus-visible,button:focus-visible,a:focus-visible{outline:2px solid var(--oliva);outline-offset:2px}
button{font:inherit;font-size:14px;font-weight:500;cursor:pointer;color:var(--carbon);background:transparent;border:1px solid var(--carbon);border-radius:999px;padding:8px 16px;transition:background-color .15s,color .15s}
button:hover{background:rgba(41,42,38,.06)}
button.primary{margin-top:18px;background:var(--carbon);border-color:var(--carbon);color:var(--claro);padding:11px 22px}
button.primary:hover{background:var(--oliva);border-color:var(--oliva)}
button:disabled{opacity:.55;cursor:default}
button.link{border:0;border-radius:0;padding:0;margin-top:6px;background:none;color:var(--oliva-aa);text-decoration:underline;font-size:13px}
button.danger{border-color:var(--error);color:var(--error)}
.hint{font-size:13px;color:var(--carbon-mid);margin-top:6px}
.msg{min-height:1.4em;margin-top:12px;font-size:14px}
.msg[data-kind=ok]{color:var(--ok)}
.msg[data-kind=error]{color:var(--error)}
.bar{display:flex;flex-wrap:wrap;align-items:flex-end;gap:10px 20px;margin-bottom:18px}
.bar .field{flex:0 1 380px;min-width:240px}
.bar label{margin-top:0}
.meta{font-size:13px;color:var(--carbon-mid);padding-bottom:10px}
.bar .meta{flex:1 1 200px}
.tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin-bottom:20px}
.tabs button{border:0;border-radius:0;background:none;padding:10px 16px;margin-bottom:-1px;border-bottom:2px solid transparent;color:var(--carbon-mid)}
.tabs button[aria-selected=true]{color:var(--carbon);border-bottom-color:var(--oliva);font-weight:600}
.grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:20px;align-items:start}
@media (max-width:900px){.grid2{grid-template-columns:1fr}}
fieldset{border:0;display:flex;flex-wrap:wrap;gap:8px 20px;margin-top:14px}
legend{font-size:13px;font-weight:600;margin-bottom:6px;width:100%}
label.radio{display:flex;align-items:center;gap:8px;margin:0;font-size:14px;font-weight:500}
label.radio input{width:auto}
.preview{white-space:pre-wrap;background:var(--crema);border-radius:8px;padding:10px 12px;margin-top:12px;font-size:14px}
.list{list-style:none;display:grid;gap:10px;margin-top:12px;max-height:620px;overflow:auto}
.item{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:#fff}
.item.out{background:var(--crema)}
.item-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;font-size:13px}
.item p{margin-top:4px;white-space:pre-wrap;overflow-wrap:anywhere}
.when{color:var(--carbon-mid)}
.badge{display:inline-block;font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;padding:2px 8px;border-radius:999px;background:var(--beige);color:var(--carbon)}
.badge.in{background:var(--carbon);color:var(--claro)}
.badge.approved,.badge.delivered,.badge.read{background:#DDE3CF;color:var(--ok)}
.badge.rejected,.badge.failed,.badge.disabled{background:#F1DDD8;color:var(--error)}
.empty{margin-top:12px;color:var(--carbon-mid);font-size:14px}
.row-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:13px}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;

function consoleApp() {
  'use strict';
  /** @type {Record<string, Record<string, string>>} */
  const T = {
    es: {
      subtitle: 'Consola de WhatsApp', switchLang: 'Switch to English', logout: 'Salir',
      loginTitle: 'Entrar a la consola', loginText: 'Solo para el equipo de Lazy Company.', keyLabel: 'Clave de administrador', enter: 'Entrar', checking: 'Comprobando…',
      client: 'Cliente', refresh: 'Actualizar', noClients: 'Todavía no hay clientes conectados.', phoneIdShort: 'número',
      tabMessages: 'Mensajes', tabTemplates: 'Plantillas', tabClients: 'Clientes',
      sendTitle: 'Enviar mensaje', to: 'Para (número con indicativo del país, solo dígitos)', kind: 'Tipo de mensaje', kindTemplate: 'Plantilla', kindText: 'Texto libre',
      template: 'Plantilla aprobada', noApproved: 'Este cliente todavía no tiene plantillas aprobadas. Créalas en la pestaña Plantillas.', varLabel: 'Valor para',
      textLabel: 'Mensaje', textHint: 'El texto libre solo llega si la persona le escribió al negocio en las últimas 24 horas. Si no, usa una plantilla.',
      send: 'Enviar', sending: 'Enviando…', sent: 'Mensaje enviado a WhatsApp.',
      convTitle: 'Conversación reciente', convHint: 'Se actualiza sola cada 15 segundos. Los mensajes se guardan 30 días.', convEmpty: 'Todavía no hay mensajes.',
      incoming: 'Recibido', outgoing: 'Enviado', reply: 'Responder',
      st_accepted: 'aceptado', st_sent: 'enviado', st_delivered: 'entregado', st_read: 'leído', st_failed: 'falló',
      newTpl: 'Nueva plantilla', tplName: 'Nombre', tplNameHint: 'Solo minúsculas, números y guion bajo. Ej.: pedido_listo',
      category: 'Categoría', catUtilityLong: 'Utilidad: avisos de pedidos, citas o cuentas', catMarketingLong: 'Marketing: promociones y novedades',
      language: 'Idioma', body: 'Texto', bodyHint: 'Usa {{1}}, {{2}}… para los datos que cambian en cada envío (nombre, número de pedido…).', example: 'Ejemplo para',
      createTpl: 'Enviar a revisión de Meta', creating: 'Enviando a Meta…', tplCreated: 'Plantilla enviada a revisión de Meta. Estado:',
      tplTitle: 'Plantillas del cliente', rejectedReason: 'Motivo del rechazo',
      tplEmpty: 'Este cliente no tiene plantillas.', loading: 'Cargando…',
      cat_UTILITY: 'Utilidad', cat_MARKETING: 'Marketing', cat_AUTHENTICATION: 'Autenticación',
      ts_APPROVED: 'Aprobada', ts_PENDING: 'En revisión', ts_REJECTED: 'Rechazada', ts_PAUSED: 'Pausada', ts_DISABLED: 'Desactivada', ts_IN_APPEAL: 'En apelación',
      clientsTitle: 'Clientes conectados', connectHint: 'Los clientes se conectan solos desde', connected: 'conectado el',
      sourceEs: 'Registro de Meta', sourceManual: 'Manual', remove: 'Quitar', confirmRemove: 'Sí, borrar su acceso y sus datos', cancel: 'Cancelar', removed: 'Cliente quitado: su acceso y sus mensajes se borraron.',
      manualTitle: 'Agregar cliente manualmente', manualText: 'Para números propios o de prueba que no pasaron por la página de conexión. Meta valida el token; se guarda cifrado y nunca se vuelve a mostrar.',
      wabaId: 'ID de la cuenta de WhatsApp Business (WABA)', phoneId: 'ID del número de teléfono', token: 'Token de acceso', labelName: 'Nombre para reconocerlo (opcional)',
      save: 'Guardar', saving: 'Comprobando el token con Meta…', savedClient: 'Cliente guardado.',
      errUnauthorized: 'Clave incorrecta o sesión vencida.', errRate: 'Demasiados intentos. Espera 10 minutos.', errAdmin: 'Falta configurar ADMIN_KEY en Cloudflare.',
      errConfig: 'Al servidor le falta configuración.', errNetwork: 'No hay conexión con el servidor.', errGraph: 'Meta respondió',
      errTo: 'Escribe el número con el indicativo del país, solo dígitos (ej.: 573001234567).', errText: 'Escribe el mensaje.', errTemplate: 'Elige una plantilla aprobada.',
      errParams: 'Completa todos los valores de la plantilla.', errName: 'El nombre solo admite minúsculas, números y guion bajo.', errBody: 'Escribe el texto (máximo 1024 caracteres).',
      errVars: 'Las variables deben ir en orden: {{1}}, {{2}}…', errExamples: 'Escribe un ejemplo para cada variable.', errClient: 'No se encontró el cliente.',
      errExists: 'Ese cliente ya está conectado por la página de registro.', errToken: 'Meta no aceptó el token', errPhone: 'Ese número no pertenece a esa cuenta de WhatsApp Business.',
      errIds: 'Revisa los ID: solo dígitos.', errTokenFormat: 'El token no tiene un formato válido.', errNoPhone: 'Este cliente no tiene un número conectado.', errGeneric: 'Algo salió mal',
    },
    en: {
      subtitle: 'WhatsApp console', switchLang: 'Cambiar a español', logout: 'Log out',
      loginTitle: 'Sign in to the console', loginText: 'For the Lazy Company team only.', keyLabel: 'Admin key', enter: 'Sign in', checking: 'Checking…',
      client: 'Client', refresh: 'Refresh', noClients: 'No connected clients yet.', phoneIdShort: 'phone',
      tabMessages: 'Messages', tabTemplates: 'Templates', tabClients: 'Clients',
      sendTitle: 'Send a message', to: 'To (number with country code, digits only)', kind: 'Message type', kindTemplate: 'Template', kindText: 'Free text',
      template: 'Approved template', noApproved: 'This client has no approved templates yet. Create one in the Templates tab.', varLabel: 'Value for',
      textLabel: 'Message', textHint: 'Free text is only delivered if the person messaged the business in the last 24 hours. Otherwise, use a template.',
      send: 'Send', sending: 'Sending…', sent: 'Message sent to WhatsApp.',
      convTitle: 'Recent conversation', convHint: 'Refreshes every 15 seconds. Messages are kept for 30 days.', convEmpty: 'No messages yet.',
      incoming: 'Received', outgoing: 'Sent', reply: 'Reply',
      st_accepted: 'accepted', st_sent: 'sent', st_delivered: 'delivered', st_read: 'read', st_failed: 'failed',
      newTpl: 'New template', tplName: 'Name', tplNameHint: 'Lowercase letters, numbers and underscores only. E.g. order_ready',
      category: 'Category', catUtilityLong: 'Utility: order, appointment or account updates', catMarketingLong: 'Marketing: promotions and news',
      language: 'Language', body: 'Text', bodyHint: 'Use {{1}}, {{2}}… for the details that change on each message (name, order number…).', example: 'Example for',
      createTpl: 'Submit to Meta for review', creating: 'Submitting to Meta…', tplCreated: 'Template submitted to Meta for review. Status:',
      tplTitle: 'Client templates', rejectedReason: 'Rejection reason',
      tplEmpty: 'This client has no templates.', loading: 'Loading…',
      cat_UTILITY: 'Utility', cat_MARKETING: 'Marketing', cat_AUTHENTICATION: 'Authentication',
      ts_APPROVED: 'Approved', ts_PENDING: 'In review', ts_REJECTED: 'Rejected', ts_PAUSED: 'Paused', ts_DISABLED: 'Disabled', ts_IN_APPEAL: 'In appeal',
      clientsTitle: 'Connected clients', connectHint: 'Clients connect themselves at', connected: 'connected on',
      sourceEs: 'Meta signup', sourceManual: 'Manual', remove: 'Remove', confirmRemove: 'Yes, delete their access and data', cancel: 'Cancel', removed: 'Client removed: their access and messages were deleted.',
      manualTitle: 'Add a client manually', manualText: 'For our own or test numbers that did not go through the connection page. Meta validates the token; it is stored encrypted and never shown again.',
      wabaId: 'WhatsApp Business Account ID (WABA)', phoneId: 'Phone number ID', token: 'Access token', labelName: 'Name to recognize it (optional)',
      save: 'Save', saving: 'Checking the token with Meta…', savedClient: 'Client saved.',
      errUnauthorized: 'Wrong key or expired session.', errRate: 'Too many attempts. Wait 10 minutes.', errAdmin: 'ADMIN_KEY is not set in Cloudflare.',
      errConfig: 'The server is missing configuration.', errNetwork: 'Cannot reach the server.', errGraph: 'Meta replied',
      errTo: 'Enter the number with the country code, digits only (e.g. 573001234567).', errText: 'Write the message.', errTemplate: 'Choose an approved template.',
      errParams: 'Fill in every template value.', errName: 'The name only allows lowercase letters, numbers and underscores.', errBody: 'Write the text (1024 characters max).',
      errVars: 'Variables must be in order: {{1}}, {{2}}…', errExamples: 'Write an example for each variable.', errClient: 'Client not found.',
      errExists: 'That client is already connected through the signup page.', errToken: 'Meta did not accept the token', errPhone: 'That number does not belong to that WhatsApp Business Account.',
      errIds: 'Check the IDs: digits only.', errTokenFormat: 'The token format is not valid.', errNoPhone: 'This client has no connected number.', errGeneric: 'Something went wrong',
    },
  };
  const ERRORS = {
    unauthorized: 'errUnauthorized', rate_limited: 'errRate', admin_not_configured: 'errAdmin', not_configured: 'errConfig', network: 'errNetwork',
    bad_to: 'errTo', bad_text: 'errText', bad_template: 'errTemplate', bad_params: 'errParams', bad_name: 'errName', bad_body: 'errBody',
    bad_variables: 'errVars', bad_examples: 'errExamples', client_not_found: 'errClient', client_exists: 'errExists', phone_not_in_waba: 'errPhone',
    bad_waba_id: 'errIds', bad_phone_number_id: 'errIds', bad_token: 'errTokenFormat', no_phone: 'errNoPhone',
  };
  const VAR_RE = /\{\{\s*(\d+)\s*\}\}/g;

  const $ = (id) => /** @type {any} */ (document.getElementById(id));
  let lang = localStorage.getItem('lazyWaLang') === 'en' ? 'en' : 'es';
  let key = sessionStorage.getItem('lazyWaKey') || '';
  /** @type {any[]} */ let clients = [];
  /** @type {any} */ let current = null;
  /** @type {any[] | null} */ let templates = null;
  let tplError = '';
  /** @type {any[]} */ let messages = [];
  /** @type {string | null} */ let pendingRemove = null;
  let activeTab = 'messages';
  /** @type {any} */ let timer = null;

  const t = (k) => (T[lang][k] != null ? T[lang][k] : k);
  const label = (prefix, v) => T[lang][prefix + v] || v || '';
  const fmtPhone = (d) => (d ? '+' + d : '');
  const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString(lang === 'es' ? 'es-CO' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '');

  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v);
    }
    for (const kid of kids) if (kid != null) n.append(kid);
    return n;
  }
  function setMsg(node, text, kind) {
    node.textContent = text || '';
    if (kind) node.dataset.kind = kind; else delete node.dataset.kind;
  }
  function errorText(j) {
    if (j.error === 'graph_error') return t('errGraph') + ': ' + (j.detail || '');
    if (j.error === 'token_check_failed') return t('errToken') + ': ' + (j.detail || '');
    return ERRORS[j.error] ? t(ERRORS[j.error]) : t('errGeneric') + ' (' + (j.error || '?') + ')';
  }

  async function api(path, method, body) {
    let res;
    try {
      res = await fetch('/admin/api/' + path, {
        method: method || 'GET',
        headers: Object.assign({ Authorization: 'Bearer ' + key }, body ? { 'Content-Type': 'application/json' } : {}),
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      });
    } catch (e) {
      return { ok: false, error: 'network' };
    }
    let j;
    try { j = await res.json(); } catch (e) { j = { ok: false, error: 'http_' + res.status }; }
    if (res.status === 401 && key) logout(t('errUnauthorized'));
    return j;
  }

  /* ----- sesión ----- */
  function logout(message) {
    key = '';
    sessionStorage.removeItem('lazyWaKey');
    clearInterval(timer);
    timer = null;
    clients = []; current = null; messages = []; templates = null;
    $('key').value = '';
    $('app').hidden = true;
    $('logout').hidden = true;
    $('login').hidden = false;
    setMsg($('login-msg'), message || '', message ? 'error' : '');
    $('key').focus();
  }
  function showApp(list) {
    $('login').hidden = true;
    $('app').hidden = false;
    $('logout').hidden = false;
    setClients(list);
    if (!timer) {
      timer = setInterval(() => {
        if (document.visibilityState === 'visible' && current && activeTab === 'messages') loadMessages();
      }, 15000);
    }
  }
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = $('key').value.trim();
    if (!v) return;
    key = v;
    setMsg($('login-msg'), t('checking'));
    const j = await api('clients');
    if (!j.ok) {
      if (j.error !== 'unauthorized') { key = ''; setMsg($('login-msg'), errorText(j), 'error'); }
      return;
    }
    sessionStorage.setItem('lazyWaKey', key);
    showApp(j.clients || []);
  });
  $('logout').addEventListener('click', () => logout(''));

  /* ----- clientes ----- */
  const clientName = (c) => (c.display_phone_number || c.phone_number_id || 'WABA ' + c.waba_id) + (c.label ? ' · ' + c.label : '');
  function renderClientSelect(keep) {
    const sel = $('client');
    sel.replaceChildren();
    if (!clients.length) {
      sel.append(el('option', { value: '', text: t('noClients') }));
      sel.disabled = true;
      return;
    }
    sel.disabled = false;
    for (const c of clients) sel.append(el('option', { value: c.waba_id, text: clientName(c) }));
    sel.value = clients.some((c) => c.waba_id === keep) ? keep : clients[0].waba_id;
  }
  function setClients(list, selectId) {
    clients = list;
    renderClientSelect(selectId || (current && current.waba_id) || localStorage.getItem('lazyWaClient'));
    renderClientList();
    selectClient($('client').value);
  }
  function selectClient(id) {
    current = clients.find((c) => c.waba_id === id) || null;
    if (current) localStorage.setItem('lazyWaClient', current.waba_id);
    templates = null; tplError = ''; messages = [];
    renderClientMeta(); renderTemplates(); renderTplOptions(); renderMessages();
    if (current) { loadTemplates(); loadMessages(); }
  }
  function renderClientMeta() {
    $('client-meta').textContent = current
      ? 'WABA ' + current.waba_id + (current.phone_number_id ? ' · ' + t('phoneIdShort') + ' ' + current.phone_number_id : '')
      : '';
  }
  async function reloadClients(selectId) {
    const j = await api('clients');
    if (j.ok) setClients(j.clients || [], selectId);
  }
  function renderClientList() {
    const ul = $('client-list');
    ul.replaceChildren();
    $('clients-empty').hidden = clients.length > 0;
    for (const c of clients) {
      const actions = el('div', { class: 'row-actions' });
      if (pendingRemove === c.waba_id) {
        actions.append(
          el('button', { type: 'button', class: 'danger', text: t('confirmRemove'), onclick: () => removeClient(c.waba_id) }),
          el('button', { type: 'button', text: t('cancel'), onclick: () => { pendingRemove = null; renderClientList(); } }));
      } else {
        actions.append(el('button', { type: 'button', class: 'danger', text: t('remove'), onclick: () => { pendingRemove = c.waba_id; renderClientList(); } }));
      }
      ul.append(el('li', { class: 'item' },
        el('div', { class: 'item-head' },
          el('strong', { text: clientName(c) }),
          el('span', { class: 'badge', text: c.source === 'manual' ? t('sourceManual') : t('sourceEs') })),
        el('p', { class: 'meta', text: 'WABA ' + c.waba_id
          + (c.phone_number_id ? ' · ' + t('phoneIdShort') + ' ' + c.phone_number_id : '')
          + (c.connected_at ? ' · ' + t('connected') + ' ' + fmtDate(Date.parse(c.connected_at)) : '') }),
        actions));
    }
  }
  async function removeClient(id) {
    const msg = $('clients-msg');
    setMsg(msg, t('loading'));
    const j = await api('clients?waba=' + encodeURIComponent(id), 'DELETE');
    pendingRemove = null;
    if (!j.ok) { setMsg(msg, errorText(j), 'error'); renderClientList(); return; }
    setMsg(msg, t('removed'), 'ok');
    await reloadClients();
  }
  $('client').addEventListener('change', (e) => selectClient(e.target.value));
  $('refresh').addEventListener('click', () => reloadClients());
  $('manual-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('manual-msg');
    const btn = $('manual-btn');
    const body = { waba_id: $('m-waba').value.trim(), phone_number_id: $('m-phone').value.trim(), token: $('m-token').value.trim(), label: $('m-label').value.trim() };
    btn.disabled = true;
    setMsg(msg, t('saving'));
    const j = await api('clients', 'POST', body);
    btn.disabled = false;
    $('m-token').value = '';
    if (!j.ok) { setMsg(msg, errorText(j), 'error'); return; }
    $('manual-form').reset();
    setMsg(msg, t('savedClient'), 'ok');
    await reloadClients(j.waba_id);
  });

  /* ----- plantillas ----- */
  async function loadTemplates() {
    const id = current && current.waba_id;
    if (!id) return;
    const j = await api('templates?waba=' + encodeURIComponent(id));
    if (!current || current.waba_id !== id) return;
    templates = j.ok ? j.templates || [] : [];
    tplError = j.ok ? '' : errorText(j);
    renderTemplates();
    renderTplOptions();
  }
  function renderTemplates() {
    const rows = $('tpl-rows');
    const note = $('tpl-list-msg');
    rows.replaceChildren();
    if (!current) { setMsg(note, ''); return; }
    if (templates === null) { setMsg(note, t('loading')); return; }
    if (tplError) { setMsg(note, tplError, 'error'); return; }
    setMsg(note, templates.length ? '' : t('tplEmpty'));
    for (const tp of templates) {
      rows.append(el('li', { class: 'item' },
        el('div', { class: 'item-head' },
          el('strong', { class: 'mono', text: tp.name }),
          el('span', { class: 'badge ' + String(tp.status).toLowerCase(), text: label('ts_', tp.status) }),
          el('span', { class: 'when', text: label('cat_', tp.category) + ' · ' + tp.language })),
        el('p', { text: tp.body }),
        tp.rejected_reason ? el('p', { class: 'hint', text: t('rejectedReason') + ': ' + tp.rejected_reason }) : null));
    }
  }
  const approved = () => (templates || []).filter((tp) => tp.status === 'APPROVED');
  function selectedTpl() {
    const [n, l] = String($('tpl').value || '').split('|');
    return approved().find((tp) => tp.name === n && tp.language === l) || null;
  }
  function renderTplOptions() {
    const sel = $('tpl');
    const prev = sel.value;
    sel.replaceChildren();
    const list = approved();
    for (const tp of list) sel.append(el('option', { value: tp.name + '|' + tp.language, text: tp.name + ' (' + tp.language + ')' }));
    if (list.some((tp) => tp.name + '|' + tp.language === prev)) sel.value = prev;
    sel.disabled = !list.length;
    $('tpl-none').hidden = list.length > 0 || templates === null || !current;
    renderTplVars();
  }
  function renderTplVars() {
    const box = $('tpl-vars');
    const keep = [...box.querySelectorAll('input')].map((i) => i.value);
    box.replaceChildren();
    const tp = selectedTpl();
    for (let i = 1; i <= (tp ? tp.variables : 0); i++) {
      const input = el('input', { id: 'var-' + i, type: 'text', maxlength: '1024', oninput: renderPreview });
      input.value = keep[i - 1] || '';
      box.append(el('label', { for: 'var-' + i, text: t('varLabel') + ' {{' + i + '}}' }), input);
    }
    renderPreview();
  }
  function renderPreview() {
    const tp = selectedTpl();
    const p = $('tpl-preview');
    if (!tp) { p.hidden = true; return; }
    const vals = [...$('tpl-vars').querySelectorAll('input')].map((i) => i.value);
    p.textContent = tp.body.replace(VAR_RE, (m, d) => vals[Number(d) - 1] || m);
    p.hidden = false;
  }
  $('tpl').addEventListener('change', renderTplVars);
  $('tpl-refresh').addEventListener('click', () => { templates = null; renderTemplates(); loadTemplates(); });

  function bodyVars() {
    return [...new Set([...$('tpl-body').value.matchAll(VAR_RE)].map((m) => Number(m[1])))].sort((a, b) => a - b);
  }
  function renderExamples() {
    const box = $('tpl-examples');
    /** @type {Record<string, string>} */
    const keep = {};
    box.querySelectorAll('input').forEach((i) => { keep[i.dataset.n] = i.value; });
    box.replaceChildren();
    for (const n of bodyVars()) {
      const input = el('input', { id: 'ex-' + n, type: 'text', maxlength: '200', 'data-n': String(n) });
      input.value = keep[n] || '';
      box.append(el('label', { for: 'ex-' + n, text: t('example') + ' {{' + n + '}}' }), input);
    }
  }
  const normalizeName = () => {
    $('tpl-name').value = $('tpl-name').value.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  };
  $('tpl-body').addEventListener('input', renderExamples);
  $('tpl-name').addEventListener('blur', normalizeName);
  $('tpl-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!current) return;
    normalizeName();
    const msg = $('tpl-msg');
    const btn = $('tpl-btn');
    const body = {
      waba: current.waba_id,
      name: $('tpl-name').value,
      category: $('tpl-category').value,
      language: $('tpl-language').value,
      body: $('tpl-body').value,
      examples: [...$('tpl-examples').querySelectorAll('input')].map((i) => i.value),
    };
    btn.disabled = true;
    setMsg(msg, t('creating'));
    const j = await api('templates', 'POST', body);
    btn.disabled = false;
    if (!j.ok) { setMsg(msg, errorText(j), 'error'); return; }
    $('tpl-form').reset();
    renderExamples();
    setMsg(msg, t('tplCreated') + ' ' + label('ts_', j.status) + '.', 'ok');
    loadTemplates();
  });

  /* ----- mensajes ----- */
  function kindChanged() {
    const kind = document.querySelector('input[name="kind"]:checked').value;
    $('tpl-fields').hidden = kind !== 'template';
    $('text-fields').hidden = kind !== 'text';
  }
  document.querySelectorAll('input[name="kind"]').forEach((r) => r.addEventListener('change', kindChanged));
  $('send-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!current) return;
    const msg = $('send-msg');
    const btn = $('send-btn');
    const kind = document.querySelector('input[name="kind"]:checked').value;
    /** @type {Record<string, any>} */
    const body = { waba: current.waba_id, to: $('to').value, kind };
    if (kind === 'text') {
      body.text = $('text').value;
    } else {
      const tp = selectedTpl();
      if (!tp) { setMsg(msg, t('errTemplate'), 'error'); return; }
      body.template = tp.name;
      body.language = tp.language;
      body.params = [...$('tpl-vars').querySelectorAll('input')].map((i) => i.value);
      body.preview = $('tpl-preview').textContent;
    }
    btn.disabled = true;
    setMsg(msg, t('sending'));
    const j = await api('send', 'POST', body);
    btn.disabled = false;
    if (!j.ok) { setMsg(msg, errorText(j), 'error'); return; }
    setMsg(msg, t('sent'), 'ok');
    if (kind === 'text') $('text').value = '';
    loadMessages();
  });
  async function loadMessages() {
    const id = current && current.waba_id;
    if (!id) return;
    const j = await api('messages?waba=' + encodeURIComponent(id));
    if (!current || current.waba_id !== id || !j.ok) return;
    messages = j.messages || [];
    renderMessages();
  }
  function renderMessages() {
    const ul = $('msgs');
    ul.replaceChildren();
    $('msgs-empty').hidden = messages.length > 0 || !current;
    for (const m of messages) {
      const inbound = m.dir === 'in';
      const item = el('li', { class: 'item ' + (inbound ? 'in' : 'out') },
        el('div', { class: 'item-head' },
          el('span', { class: 'badge ' + (inbound ? 'in' : 'out'), text: inbound ? t('incoming') : t('outgoing') }),
          el('strong', { text: (inbound ? '' : '→ ') + fmtPhone(m.peer) + (m.name ? ' · ' + m.name : '') }),
          el('span', { class: 'when', text: fmtDate(m.ts) }),
          !inbound && m.status ? el('span', { class: 'badge ' + m.status, text: label('st_', m.status) }) : null),
        el('p', { text: m.text || '[' + m.kind + ']' }));
      if (m.error) item.append(el('p', { class: 'hint', text: m.error }));
      if (inbound) item.append(el('button', { type: 'button', class: 'link', text: t('reply'), onclick: () => replyTo(m.peer) }));
      ul.append(item);
    }
  }
  function replyTo(peer) {
    $('to').value = peer;
    document.querySelector('input[name="kind"][value="text"]').checked = true;
    kindChanged();
    $('text').focus();
  }
  $('msgs-refresh').addEventListener('click', loadMessages);

  /* ----- pestañas e idioma ----- */
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  function showTab(name) {
    activeTab = name;
    for (const b of tabs) {
      const on = b.dataset.tab === name;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    document.querySelectorAll('[role="tabpanel"]').forEach((p) => { p.hidden = p.id !== 'tab-' + name; });
    if (name === 'messages') loadMessages();
  }
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => showTab(b.dataset.tab));
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      showTab(next.dataset.tab);
    });
  });
  function applyLang() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = t(n.dataset.i18n); });
    $('lang').textContent = lang === 'es' ? 'EN' : 'ES';
    $('lang').setAttribute('aria-label', t('switchLang'));
    renderClientSelect(current && current.waba_id);
    renderClientMeta(); renderClientList(); renderTemplates(); renderTplVars(); renderMessages(); renderExamples();
  }
  $('lang').addEventListener('click', () => {
    lang = lang === 'es' ? 'en' : 'es';
    localStorage.setItem('lazyWaLang', lang);
    applyLang();
  });

  /* ----- arranque ----- */
  applyLang();
  kindChanged();
  if (key) {
    api('clients').then((j) => {
      if (j.ok) showApp(j.clients || []);
      else if (j.error !== 'unauthorized') logout(errorText(j));
    });
  } else {
    $('key').focus();
  }
}
