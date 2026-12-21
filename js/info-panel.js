// Un solo acceso para el aviso y la información práctica de la portada.
// Mueve el contenido existente: sin JS siguen funcionando los desplegables
// y sus enlaces originales. No duplica textos, teléfonos ni mapas.
(function(){
  'use strict';
  var dialog = document.getElementById('tripInfoDialog');
  var badge = document.getElementById('tripInfoBadge');
  var header = document.querySelector('.masthead');
  if (!dialog || !badge || !header || typeof dialog.showModal !== 'function') return;
  var trigger = badge.querySelector('button');
  var close = document.getElementById('tripInfoClose');
  var VUELTA = 'trabakutik-info-vuelta';
  var tabs = Array.prototype.slice.call(dialog.querySelectorAll('[role="tab"]'));
  var panels = Array.prototype.slice.call(dialog.querySelectorAll('[role="tabpanel"]'));
  var sources = ['#beforeYouGo .info-details-body', '#info-aparcar .info-details-body',
    '#info-comer .info-details-body', '#info-dormir .info-details-body',
    '#info-agua .info-details-body', '#info-preguntas .info-details-body']
    .map(function(selector){ return document.querySelector(selector); });
  if (!trigger || !close || tabs.length !== 6 || panels.length !== 6 ||
      sources.some(function(source){ return !source; })) return;

  sources.forEach(function(source, i){ panels[i].appendChild(source); });
  header.insertBefore(badge, header.firstChild);
  badge.hidden = false;
  document.body.classList.add('trip-info-ready');

  try {
    var nav = window.performance && window.performance.getEntriesByType &&
      window.performance.getEntriesByType('navigation')[0];
    if (nav && nav.type === 'reload') sessionStorage.removeItem('rutas-mallabia-aviso');
    if (sessionStorage.getItem('rutas-mallabia-aviso')) badge.classList.add('ya-visto');
  } catch(err){}

  var overflowBefore = '';
  var scrollBefore = 0;
  function select(index, focus){
    tabs.forEach(function(tab, i){
      tab.setAttribute('aria-selected', i === index ? 'true' : 'false');
      tab.setAttribute('tabindex', i === index ? '0' : '-1');
      panels[i].hidden = i !== index;
      if (i === index) panels[i].scrollTop = 0;
    });
    if (focus) tabs[index].focus();
    // Con las pestañas en una fila que se desliza, la elegida se trae a la vista.
    try { tabs[index].scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch(err){}
    if (index === 0) {
      badge.classList.add('ya-visto');
      try { sessionStorage.setItem('rutas-mallabia-aviso', '1'); } catch(err){}
    }
  }
  function open(index){
    if (!dialog.open) {
      overflowBefore = document.body.style.overflow;
      scrollBefore = window.scrollY || window.pageYOffset || 0;
      dialog.showModal();
      document.body.style.overflow = 'hidden';
      trigger.setAttribute('aria-expanded', 'true');
    }
    select(index || 0, false);
    close.focus({ preventScroll: true });
  }
  function shut(){ if (dialog.open) dialog.close(); }
  trigger.addEventListener('click', function(){ if (dialog.open) shut(); else open(0); });
  close.addEventListener('click', shut);
  dialog.querySelectorAll('.notice-close').forEach(function(button){
    button.addEventListener('click', shut);
  });
  dialog.addEventListener('close', function(){
    document.body.style.overflow = overflowBefore;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus({ preventScroll: true });
    if (Math.abs((window.scrollY || 0) - scrollBefore) > 1) {
      window.scrollTo({ top: scrollBefore, behavior: 'instant' });
    }
  });
  dialog.addEventListener('click', function(ev){
    if (ev.target !== dialog) return;
    var rect = dialog.getBoundingClientRect();
    if (ev.clientX < rect.left || ev.clientX > rect.right ||
        ev.clientY < rect.top || ev.clientY > rect.bottom) shut();
  });
  tabs.forEach(function(tab, i){
    // Agua no tiene mas que un texto corto y el boton al mapa: la pestaña
    // abre el mapa de fuentes directamente (lo pidio el autor el 21 dic 2026).
    var mapaAgua = tab.getAttribute('aria-controls') !== 'tripPanel-agua' ? null :
      Array.prototype.filter.call(panels[i].querySelectorAll('a'), function(a){
        return /(^|\/)agua(\.eu)?\.html$/.test(a.getAttribute('href') || '');
      })[0];
    tab.addEventListener('click', function(){
      if (mapaAgua) {
        // Al volver del mapa (con «← Rutas» o con atras) se reabre el panel
        // en la pestaña en que se estaba (lo pidio el autor el 21 dic 2026).
        var antes = 0;
        tabs.forEach(function(t, k){ if (t.getAttribute('aria-selected') === 'true') antes = k; });
        try { sessionStorage.setItem(VUELTA, JSON.stringify({ t: Date.now(), tab: antes })); } catch(err){}
        window.location.href = mapaAgua.getAttribute('href');
        return;
      }
      select(i, false);
    });
    tab.addEventListener('keydown', function(ev){
      // Las pestañas van en una sola fila: arriba y abajo hacen de izquierda y derecha.
      var columns = 1;
      var delta = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
      var index = ev.key === 'Home' ? 0 : ev.key === 'End' ? tabs.length - 1 :
        delta[ev.key] !== undefined ? (i + delta[ev.key] + tabs.length) % tabs.length : null;
      if (index === null) return;
      ev.preventDefault();
      select(index, true);
    });
  });
  // Conserva los enlaces que ya apuntaban a #info-aparcar, etc.
  function fromHash(){
    var ids = ['beforeYouGo', 'info-aparcar', 'info-comer', 'info-dormir', 'info-agua', 'info-preguntas'];
    var index = ids.indexOf((window.location.hash || '').slice(1));
    if (index !== -1) open(index);
  }
  window.addEventListener('hashchange', fromHash);
  fromHash();
  // La vuelta desde el mapa de fuentes. Solo si se llega desde alli (enlace
  // o atras) y en la media hora siguiente; si no, se olvida.
  function vuelta(desdeCache){
    var nota = null;
    try { nota = JSON.parse(sessionStorage.getItem(VUELTA) || 'null'); sessionStorage.removeItem(VUELTA); } catch(err){}
    if (!nota || Date.now() - nota.t > 1800000) return;
    var atras = desdeCache;
    try { var nav = performance.getEntriesByType('navigation')[0]; atras = atras || (nav && nav.type === 'back_forward'); } catch(err){}
    if (atras || /agua(\.eu)?\.html/.test(document.referrer || '')) open(nota.tab || 0);
  }
  vuelta(false);
  window.addEventListener('pageshow', function(ev){ if (ev.persisted) vuelta(true); });
})();
