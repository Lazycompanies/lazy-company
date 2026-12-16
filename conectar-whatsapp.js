/* Lazy Company — conectar-whatsapp.html: registro insertado (Embedded Signup) de WhatsApp.
   App de Meta "Lazy Company Tech Provider" + configuración de Inicio de sesión con Facebook para empresas
   creada desde la plantilla "token que caduca en 60 días".
   Flujo: FB.login devuelve un `code` (vence en ~30 s) y Meta envía por postMessage el waba_id y el
   phone_number_id. Ambos se mandan al Worker (scripts/whatsapp-onboarding-worker.js), que canjea el
   código con la clave secreta de la app; la clave nunca toca el navegador.
   Requisito en Meta: Inicio de sesión con Facebook para empresas → Configuración →
   "Iniciar sesión con el SDK para JavaScript" activo y lazycompanies.com en dominios permitidos. */
(function(){
  var APP_ID = '1852113949270624';
  var CONFIG_ID = '1732696401895750';
  var GRAPH_VERSION = 'v25.0';
  var WORKER_URL = 'https://lazy-wa-onboarding.lazycompanies.workers.dev/onboard';
  var WA_URL = 'https://wa.me/573014112090?text=' + encodeURIComponent('Hola, tuve un problema al conectar mi WhatsApp');

  var btn = document.getElementById('cw-connect');
  var statusEl = document.getElementById('cw-status');
  if(!btn || !statusEl) return;

  var T = {
    es: {
      loading: 'Cargando la conexión con Meta…',
      sdkFail: 'No pudimos cargar la ventana de Meta. Desactiva el bloqueador de anuncios o prueba en otro navegador.',
      open: 'Sigue los pasos en la ventana de Meta. Si no la ves, revisa que tu navegador no haya bloqueado la ventana emergente.',
      cancel: 'Cerraste la ventana antes de terminar. Puedes intentarlo de nuevo cuando quieras.',
      saving: 'Guardando la conexión…',
      ok: '¡Listo! Tu WhatsApp Business quedó conectado a Lazy Company. Ya puedes cerrar esta página; te escribiremos para los siguientes pasos.',
      okNum: '¡Listo! Conectamos el número {n} a Lazy Company. Ya puedes cerrar esta página; te escribiremos para los siguientes pasos.',
      err: 'No pudimos completar la conexión. <a href="' + WA_URL + '" target="_blank" rel="noopener">Escríbenos por WhatsApp</a> y lo resolvemos contigo.',
      metaErr: 'Meta reportó un problema: {m}. <a href="' + WA_URL + '" target="_blank" rel="noopener">Escríbenos por WhatsApp</a> si necesitas ayuda.'
    },
    en: {
      loading: 'Loading the Meta connection…',
      sdkFail: "We couldn't load the Meta window. Turn off your ad blocker or try another browser.",
      open: "Follow the steps in the Meta window. If you don't see it, check that your browser didn't block the pop-up.",
      cancel: 'You closed the window before finishing. You can try again anytime.',
      saving: 'Saving the connection…',
      ok: "Done! Your WhatsApp Business is connected to Lazy Company. You can close this page; we'll message you about next steps.",
      okNum: "Done! We connected {n} to Lazy Company. You can close this page; we'll message you about next steps.",
      err: 'We couldn\'t complete the connection. <a href="' + WA_URL + '" target="_blank" rel="noopener">Message us on WhatsApp</a> and we\'ll sort it out with you.',
      metaErr: 'Meta reported a problem: {m}. <a href="' + WA_URL + '" target="_blank" rel="noopener">Message us on WhatsApp</a> if you need help.'
    }
  };
  function lang(){ return document.documentElement.lang === 'en' ? 'en' : 'es'; }
  function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function say(key, kind, vars){
    var msg = T[lang()][key] || '';
    if(vars) Object.keys(vars).forEach(function(k){ msg = msg.replace('{' + k + '}', esc(vars[k])); });
    statusEl.innerHTML = msg;
    if(kind) statusEl.setAttribute('data-kind', kind); else statusEl.removeAttribute('data-kind');
  }

  /* ---- estado de una sesión de registro ---- */
  var session = null;   // { code, info, sent, timer }
  function newSession(){ session = { code:null, info:null, event:null, sent:false, timer:null }; }

  /* Meta envía el resultado del registro por postMessage desde facebook.com */
  window.addEventListener('message', function(event){
    if(!/^https:\/\/([a-z0-9-]+\.)*facebook\.com$/.test(event.origin)) return;
    var data;
    try{ data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; }catch(e){ return; }
    if(!data || data.type !== 'WA_EMBEDDED_SIGNUP' || !session) return;
    if(data.event === 'FINISH' || data.event === 'FINISH_ONLY_WABA' || data.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'){
      session.info = data.data || {};
      session.event = data.event;
      maybeSend();
    } else if(data.event === 'CANCEL'){
      var d = data.data || {};
      if(d.error_message) say('metaErr', 'error', { m: d.error_message });
    } else if(data.event === 'ERROR'){
      say('metaErr', 'error', { m: (data.data && data.data.error_message) || 'error' });
    }
  });

  /* El código vence en ~30 s: se envía en cuanto llega. Si la info de la sesión aún no llegó,
     se espera un momento; si no llega, el Worker la busca con el token. */
  function maybeSend(){
    if(!session || session.sent || !session.code) return;
    if(session.info){ if(session.timer) clearTimeout(session.timer); send(); return; }
    if(!session.timer){
      var s = session;
      s.timer = setTimeout(function(){ if(!s.sent) send(); }, 2500);
    }
  }

  function send(){
    session.sent = true;
    var info = session.info || {};
    say('saving');
    fetch(WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: session.code,
        waba_id: info.waba_id || null,
        phone_number_id: info.phone_number_id || null,
        business_id: info.business_id || null,
        event: session.event || null,
        lang: lang()
      })
    }).then(function(r){
      return r.json().catch(function(){ return {}; }).then(function(j){ return { ok:r.ok, body:j }; });
    }).then(function(res){
      if(res.ok && res.body && res.body.ok){
        var n = res.body.display_phone_number;
        if(n) say('okNum', 'ok', { n: n }); else say('ok', 'ok');
        btn.disabled = true;
      } else {
        say('err', 'error'); btn.disabled = false;
      }
    }).catch(function(){ say('err', 'error'); btn.disabled = false; });
  }

  /* FB.login no acepta funciones async como callback */
  function onLogin(response){
    if(response && response.authResponse && response.authResponse.code){
      session.code = response.authResponse.code;
      maybeSend();
    } else if(!session.sent){
      if(statusEl.getAttribute('data-kind') !== 'error') say('cancel');
      btn.disabled = false;
    }
  }

  btn.addEventListener('click', function(){
    if(!window.FB) return;
    newSession();
    btn.disabled = true;
    say('open');
    window.FB.login(onLogin, {
      config_id: CONFIG_ID,
      response_type: 'code',
      override_default_response_type: true,
      extras: { setup: {}, featureType: '', sessionInfoVersion: '3' }
    });
  });

  /* ---- SDK de Meta ---- */
  window.fbAsyncInit = function(){
    window.FB.init({ appId: APP_ID, autoLogAppEvents: true, xfbml: false, version: GRAPH_VERSION });
    btn.disabled = false;
    if(!statusEl.getAttribute('data-kind')) statusEl.textContent = '';
  };
  say('loading');
  var s = document.createElement('script');
  s.async = true; s.defer = true; s.crossOrigin = 'anonymous';
  s.src = 'https://connect.facebook.net/' + (lang() === 'en' ? 'en_US' : 'es_LA') + '/sdk.js';
  s.onerror = function(){ say('sdkFail', 'error'); };
  document.head.appendChild(s);
})();
