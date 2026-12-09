/* Lazy Company — render de las paginas servicios/*.html
   Lee niveles y funcionalidades de servicios.js (window.LazyCatalog). SIN PRECIOS: cada nivel muestra
   "Precio a la medida", la forma de cobro (pago unico / mensualidad) y un boton "Cotizar" que abre WhatsApp.
   Parte 1 (makeView) es pura: la usa el navegador y tambien scripts/gen-pages.js en Node, que deja
   el HTML ya pintado en espanol para buscadores y robots de IA que no ejecutan JavaScript.
   En el navegador se vuelve a pintar igual (y en ingles si se cambia el idioma). */
(function(root){
  function b(es,en){ return {es:es,en:en}; }

  var UI = {
    priceLabel: b('Precio','Price'),
    custom: b('A la medida','Tailored'),
    oneTime: b('Pago único','One-time'),
    implOnce: b('Implementación (pago único)','Implementation (one-time)'),
    investOnce: b('Inversión única','One-time investment'),
    plus: b('+','+'),
    optional: b('opcional','optional'),
    maint: b('mantenimiento mensual opcional','optional monthly maintenance'),
    rec: b('Recomendado','Recommended'),
    selected: b('Seleccionado','Selected'),
    include: b('Puede incluir','May include'),
    exclude: b('No incluye','Not included'),
    reference: b('Tu selección','Your selection'),
    exact: b('Te enviamos la cotización por WhatsApp según el alcance, las integraciones y el volumen.','We send you the quote on WhatsApp based on scope, integrations and volume.'),
    cta: b('Cotizar','Get a quote'),
    ctaCard: b('Cotizar','Get a quote'),
    allPrev: b('Todo lo del nivel anterior','Everything in the previous level')
  };

  /* ================= PARTE 1 · HTML DE CADA BLOQUE (sin DOM) ================= */
  // C = LazyCatalog, key = servicio, getLang() -> 'es' | 'en'
  function makeView(C, key, getLang){
    var s = C && C.SERVICES[key];
    if(!s) return null;

    function lang(){ return getLang() === 'en' ? 'en' : 'es'; }
    function t(o){ return typeof o === 'string' ? o : o[lang()]; }
    function esc(x){ return String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

    // forma de cobro del nivel, sin montos (tarjetas, mensaje de WhatsApp, preguntas frecuentes y llms)
    var describe = function(v, l){
      var en = l==='en';
      var lab = (v.monthlyLabel || s.monthlyLabel || b('Mensualidad','Monthly fee'))[l].toLowerCase();
      var out = v.monthly ? (en ? 'one-time implementation' : 'implementación de pago único') : (en ? 'one-time investment' : 'inversión de pago único');
      if(v.implFor) out += v.implAlt ? (en ? ' (one platform or both)' : ' (una plataforma o ambas)') : ' (' + v.implForShort[l] + ')';
      if(v.monthly) out += ' + ' + lab + (v.monthlyOptional ? (en ? ' (optional)' : ' (opcional)') : '');
      if(v.maint) out += ' + ' + t(UI.maint);
      return out;
    };
    var billing = function(v){
      var l = lang(), d = describe(v, l);
      return d.charAt(0).toUpperCase() + d.slice(1);
    };

    var priceBlock = function(v){
      return '<div class="price-box quote-box"><span class="price-label">'+esc(t(UI.priceLabel))+'</span>'+
        '<div class="price"><span class="pn">'+esc(t(UI.custom))+'</span></div>'+
        '<p class="maint-line">'+esc(billing(v))+'</p></div>';
    };

    var waLink = function(v){
      var en = lang()==='en';
      var msg = (en ? 'Hi, I’d like a quote for: ' : 'Hola, quiero cotizar: ') + t(s.name) + ' – ' + (en ? 'level ' : 'nivel ') + t(v.name) + (v.sub ? ' (' + t(v.sub) + ')' : '') + '.';
      return 'https://wa.me/'+C.WA+'?text='+encodeURIComponent(msg);
    };

    var li = function(f){ return '<li>'+esc(f === C.PREV ? t(UI.allPrev) : t(f))+'</li>'; };

    return {
      service: s, UI: UI, describe: describe, waLink: waLink, esc: esc,
      // arranca en el nivel recomendado
      recIndex: Math.max(0, s.variants.map(function(v){ return !!v.rec; }).indexOf(true)),

      chipsHTML: function(sel){
        return s.variants.map(function(vr,i){
          return '<button type="button" class="chip'+(i===sel?' on':'')+'" data-i="'+i+'" aria-pressed="'+(i===sel)+'">'+esc(t(vr.name) + (vr.sub ? ' · ' + t(vr.sub) : ''))+'</button>';
        }).join('');
      },

      gridHTML: function(sel){
        return s.variants.map(function(vr,i){
          var on = i===sel;
          return '<article class="var-card'+(on?' on':'')+(vr.rec?' rec':'')+'" data-i="'+i+'">'+
            '<div class="var-top"><h3>'+esc(t(vr.name))+'</h3>'+
              (vr.rec ? '<span class="badge rec">'+esc(t(UI.rec))+'</span>' : '')+
              (on ? '<span class="sel">✓ '+esc(t(UI.selected))+'</span>' : '')+'</div>'+
            (vr.sub ? '<p class="var-sub">'+esc(t(vr.sub))+'</p>' : '')+
            '<div class="price-wrap">'+priceBlock(vr)+'</div>'+
            '<div class="var-desc"><p class="var-tag">'+esc(t(vr.tag))+'</p>'+
            (vr.note ? '<p class="var-note">'+esc(t(vr.note))+'</p>' : '')+'</div>'+
            '<span class="inc-label">'+esc(t(UI.include))+'</span>'+
            '<ul class="feat'+(vr.excl ? '' : ' grow')+'">'+vr.features.map(li).join('')+'</ul>'+
            (vr.excl ? '<span class="inc-label exc-label">'+esc(t(UI.exclude))+'</span><ul class="feat excl grow">'+vr.excl.map(li).join('')+'</ul>' : '')+
            '<a class="btn-card" href="'+waLink(vr)+'" target="_blank" rel="noopener">'+esc(t(UI.ctaCard))+' →</a>'+
          '</article>';
        }).join('');
      },

      // nota al pie de las tarjetas (si el servicio la define; HTML de confianza)
      tierNoteHTML: function(){ return s.tierNote ? t(s.tierNote) : ''; },

      notesHTML: function(){
        return (s.extraNote ? '<p>'+esc(t(s.extraNote))+'</p>' : '')+
          '<p>'+esc(t(C.NOTE_RANGE))+'</p>'+
          '<p>'+esc(t(C.NOTE_GENERAL))+'</p>';
      },

      barHTML: function(sel){
        var v = s.variants[sel];
        return '<div class="quote-inner"><div class="bar-info"><span class="bar-ref">'+esc(t(UI.reference))+' · '+esc(t(s.name))+' · '+esc(t(v.name) + (v.sub ? ' · ' + t(v.sub) : ''))+'</span>'+
          '<span class="bar-exact">'+esc(t(UI.exact))+'</span></div>'+
          '<a class="btn-primary bar-cta" href="'+waLink(v)+'" target="_blank" rel="noopener">'+esc(t(UI.cta))+' →</a></div>';
      }
    };
  }

  var api = { makeView:makeView, UI:UI };
  if(typeof module !== 'undefined' && module.exports){ module.exports = api; return; }
  root.LazyServiceView = api;

  /* ================= PARTE 2 · NAVEGADOR ================= */
  var key = document.body.getAttribute('data-service');
  var V = makeView(window.LazyCatalog, key, function(){ return document.documentElement.lang; });

  if(V){
    var s = V.service;
    var elChips = document.getElementById('chips');
    var elGrid = document.getElementById('var-grid');
    var elNotes = document.getElementById('notes');
    var elBar = document.getElementById('quote-bar');
    var sel = V.recIndex;

    var render = function(){
      elChips.innerHTML = V.chipsHTML(sel);

      elGrid.setAttribute('data-n', s.variants.length);
      elGrid.innerHTML = V.gridHTML(sel);

      var tn = document.getElementById('tier-note');
      if(s.tierNote){
        if(!tn){ tn = document.createElement('p'); tn.id = 'tier-note'; tn.className = 'tier-note'; elNotes.parentNode.insertBefore(tn, elNotes); }
        tn.innerHTML = V.tierNoteHTML();
      }

      elNotes.innerHTML = V.notesHTML();
      elBar.innerHTML = V.barHTML(sel);

      syncBarHeight();
      equalize();
    };

    // tarjetas del mismo alto: precio y descripcion alinean sus bloques entre columnas
    var equalize = function(){
      ['.price-wrap','.var-desc','.feat:not(.excl)'].forEach(function(sel){
        var els = [].slice.call(elGrid.querySelectorAll(sel));
        els.forEach(function(e){ e.style.minHeight = ''; });
        if(window.matchMedia('(max-width:700px)').matches) return;
        var h = Math.max.apply(null, els.map(function(e){ return e.offsetHeight; }));
        els.forEach(function(e){ e.style.minHeight = h + 'px'; });
      });
    };

    var syncBarHeight = function(){
      document.documentElement.style.setProperty('--bar-h', elBar.offsetHeight + 'px');
    };

    var choose = function(i, scroll){
      sel = i; render();
      if(scroll){
        var on = elGrid.querySelector('.var-card.on');
        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if(on) on.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block:'center'});
      }
    };

    elChips.addEventListener('click', function(e){
      var c = e.target.closest('.chip'); if(c) choose(+c.getAttribute('data-i'), true);
    });
    elGrid.addEventListener('click', function(e){
      if(e.target.closest('a')) return; // los CTA siguen su enlace
      var c = e.target.closest('.var-card'); if(c && !c.classList.contains('on')) choose(+c.getAttribute('data-i'), false);
    });
    window.addEventListener('resize', function(){ syncBarHeight(); equalize(); });
    window.addEventListener('load', equalize);
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(equalize);
    new MutationObserver(render).observe(document.documentElement, {attributes:true, attributeFilter:['lang']});

    render();
  }

  /* ---- reveal (menu movil y chat de Sofia: site.js) ---- */
  document.querySelectorAll('.head > *, .explainer, .svc-faq, .others > *').forEach(function(el){ el.classList.add('fade-in'); });
  var revealObserver = new IntersectionObserver(function(entries){
    entries.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('visible'); revealObserver.unobserve(e.target); } });
  }, {threshold:0.12, rootMargin:'0px 0px -30px 0px'});
  document.querySelectorAll('.fade-in').forEach(function(el){ revealObserver.observe(el); });

})(this);
