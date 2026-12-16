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
 *   La URL de webhook es UNA por app: si la plataforma necesita después los mensajes entrantes, este
 *   Worker tendrá que reenviárselos (no crear otra URL en Meta).
 *
 * Compromisos de la política de privacidad (privacidad.html, secciones 4, 5 y 7): tokens cifrados,
 * solo para prestar el servicio, y borrar token + datos en máximo 15 días hábiles si el negocio
 * desconecta la app (automático por /webhook) o termina el servicio (a mano: Cloudflare → Workers KV →
 * lazy-wa-clients → borrar la clave waba:<id>, y DELETE /{waba}/subscribed_apps con el token).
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

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin);
    const url = new URL(request.url);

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

  for (const entry of (body && body.entry) || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      if (change.field !== 'account_update' || !REMOVAL_EVENTS.includes(value.event)) continue;
      const wabaId = String((value.waba_info && value.waba_info.waba_id) || entry.id || '');
      if (!/^\d{1,32}$/.test(wabaId)) continue;
      await env.WA_CLIENTS.delete('waba:' + wabaId);
      console.log('client_data_deleted', value.event, wabaId);
    }
  }
  return text('ok', 200);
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

/* ---------- Graph API ---------- */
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
// Para la plataforma que lea los tokens (sin `export`: Cloudflare trata los exports con nombre como entrypoints).
// eslint-disable-next-line no-unused-vars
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
