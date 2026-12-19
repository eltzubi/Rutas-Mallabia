// One filter state feeds the list, map, result count and mobile dialog.
(function(){
  var finder = document.querySelector('.finder');
  if (!finder) return;
  var cards = Array.from(finder.querySelectorAll('.route-card[data-activity]'));
  var activityButtons = Array.from(finder.querySelectorAll('.activity-chip'));
  var distanceButtons = Array.from(finder.querySelectorAll('.distance-chip'));
  var viewButtons = Array.from(finder.querySelectorAll('.view-toggle-btn'));
  var difficulty = document.getElementById('difficultySelect');
  var elevation = document.getElementById('elevationSelect');
  var results = document.getElementById('routeResults');
  var mapWrap = document.getElementById('routeMapWrap');
  var mapLegend = document.querySelector('.map-legend');
  var viewFab = document.getElementById('viewFab');
  var dialog = document.getElementById('filterDialog');
  var openButton = document.getElementById('openFilters');
  var controls = document.getElementById('filterControls');
  var advanced = document.getElementById('advancedFilters');
  var empty = document.getElementById('filterEmpty');
  var recover = document.getElementById('recoverFilters');
  var searchInput = document.getElementById('routeSearch');
  if (!cards.length || !difficulty || !elevation) return;
  var searchTerm = '';

  // La lupa de la cabecera abre el buscador encima de la propia barra. El
  // boton y la tira van con hidden en el HTML: sin JavaScript el filtrado no
  // funciona, asi que no se ensena un campo que no haria nada. Al cerrar se
  // vacia la busqueda y se avisa con un evento input, para que el listado
  // vuelva a estar entero y no se quede filtrado por algo que ya no se ve.
  var openSearch = document.getElementById('openSearch');
  var searchBar = document.getElementById('searchBar');
  var closeSearch = document.getElementById('closeSearch');
  if (openSearch && searchBar && searchInput) {
    openSearch.hidden = false;
    searchBar.hidden = false;      // deja de estar oculto por el atributo;
    searchBar.classList.remove('is-open');  // lo oculta la clase, que si anima
    var abre = function (si) {
      searchBar.classList.toggle('is-open', si);
      openSearch.setAttribute('aria-expanded', si ? 'true' : 'false');
      if (si) {
        searchInput.focus();
      } else {
        // Al cerrar se vacia la busqueda y se vuelve a filtrar, como hace
        // «Ver todas»: si no, el listado se quedaria recortado por algo que
        // ya no se ve escrito en ningun sitio.
        if (searchInput.value || searchTerm) {
          searchInput.value = '';
          searchTerm = '';
          apply();
        }
        openSearch.focus();
      }
    };
    openSearch.addEventListener('click', function () {
      abre(!searchBar.classList.contains('is-open'));
    });
    if (closeSearch) closeSearch.addEventListener('click', function () { abre(false); });
    searchBar.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' || ev.key === 'Esc') { ev.stopPropagation(); abre(false); }
    });
  }
  // La descripcion de cada tarjeta ya nombra los barrios/pueblos por los que
  // pasa la ruta ("Circuito ... por Goierri, Elgeta, ... y Berriz"), asi que
  // una busqueda por un lugar que no esta en el titulo pero si en el
  // recorrido tambien debe encontrar la ruta. data-places cubre ademas los
  // lugares por los que el GPX real pasa muy cerca sin que el texto visible
  // los mencione (verificado contra el track, sin tocar titulo ni
  // descripcion): solo alimenta la busqueda, nunca se muestra en pantalla.
  // Sin tildes, sin mayusculas y sin guiones: "Bolíbar", "bolibar" y
  // "BOLIBAR" son la misma busqueda, y "Markina-Xemein" se encuentra con
  // "markina xemein".
  function fold(s){
    s = (s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return s.replace(/[^a-z0-9]+/g, ' ').trim();
  }
  var cardNames = new Map();
  cards.forEach(function(c){
    var name = (c.querySelector('.route-card-name') || {}).textContent || '';
    var desc = (c.querySelector('.route-card-desc') || {}).textContent || '';
    var places = c.dataset.places || '';
    // Y el nombre y la descripcion del OTRO idioma, que los escribe el build
    // en data-busca: sin eso, «Gereako» o «Trabakuatik» no encontraban nada
    // en la pagina castellana -la palabra declinada es mas larga que la
    // guardada, y esto busca por trozo-. No se ve en pantalla.
    var otro = c.dataset.busca || '';
    cardNames.set(c, ' ' + fold(name + ' ' + desc + ' ' + places + ' ' + otro) + ' ');
  });
  // Varias palabras: la ruta tiene que tenerlas todas, en cualquier orden
  // ("oiz zenarruza" encuentra las que pasan por los dos).
  function matchesSearch(card){
    if (!searchTerm) return true;
    var hay = cardNames.get(card);
    return searchTerm.split(' ').every(function(w){ return hay.indexOf(w) !== -1; });
  }
  var eu = document.documentElement.lang === 'eu';
  var words = eu ? {
    one: 'ibilbide', many: 'ibilbide', show: function(n){ return n + ' ibilbide ikusi'; },
    distance: 'Distantzia zabaldu', difficulty: 'Zailtasun guztiak ikusi',
    elevation: 'Desnibel guztiak ikusi', extra: 'Distantzia, zailtasuna eta desnibela kendu',
    all: 'Jarduera guztiak ikusi'
  } : {
    one: 'ruta', many: 'rutas', show: function(n){ return 'Ver ' + n + (n === 1 ? ' ruta' : ' rutas'); },
    distance: 'Ampliar distancia', difficulty: 'Ver todas las dificultades',
    elevation: 'Ver todos los desniveles', extra: 'Quitar distancia, dificultad y desnivel',
    all: 'Ver todas las actividades'
  };
  var mapWords = eu ? {
    inMap: function(n){ return n + ' ibilbide mapan'; }, bici: 'bizikletaz', pie: 'oinez', ambas: 'bietan'
  } : {
    inMap: function(n){ return n + ' rutas en el mapa'; }, bici: 'en bici', pie: 'a pie', ambas: 'en ambas'
  };
  var fabWords = eu ? { map: 'Mapa', list: 'Zerrenda', toMap: 'Ikusi mapa gisa', toList: 'Ikusi zerrenda gisa' }
    : { map: 'Mapa', list: 'Lista', toMap: 'Ver como mapa', toList: 'Ver como lista' };
  var MAP_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 20l-5.447-2.724A1 1 0 0 1 3 16.382V5.618a1 1 0 0 1 1.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0 0 21 18.382V7.618a1 1 0 0 0-.553-.894L15 4m0 13V4m0 0L9 7"/></svg>';
  var LIST_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>';
  var defaults = {activity:'all', distance:'all', difficulty:'all', elevation:'all', view:'list', fav:false};
  var state = Object.assign({}, defaults);
  var allowed = {
    activity:['all','senderismo','bici'], distance:['all','corto','media1','media2','larga'],
    difficulty:['all','facil','media','dificil'], elevation:['all','low','medium','high'], view:['list','map'], fav:[false]
  };
  try {
    var saved = JSON.parse(localStorage.getItem('trabakutik_filters'));
    if (saved && typeof saved === 'object') {
      if (saved.version !== 2) {
        saved.activity = Array.isArray(saved.activities) && saved.activities.length === 1 ? saved.activities[0] : 'all';
        saved.difficulty = Array.isArray(saved.difficulties) && saved.difficulties.length === 1 ? saved.difficulties[0] : 'all';
        saved.distance = saved.distancePreset || 'all';
      }
      Object.keys(defaults).forEach(function(k){ if (allowed[k].indexOf(saved[k]) !== -1) state[k] = saved[k]; });
    }
  } catch (_) { /* Storage may be unavailable or malformed. */ }

  function matches(card, s){
    var km = Number(card.dataset.distanceKm), gain = Number(card.dataset.desnivelM);
    var distanceOK = s.distance === 'all' ||
      (s.distance === 'corto' && km <= 10) ||
      (s.distance === 'media1' && km > 10 && km <= 20) ||
      (s.distance === 'media2' && km > 20 && km <= 30) ||
      (s.distance === 'larga' && km > 30);
    var elevationOK = s.elevation === 'all' ||
      (s.elevation === 'low' && gain <= 500) ||
      (s.elevation === 'medium' && gain > 500 && gain <= 1000) ||
      (s.elevation === 'high' && gain > 1000);
    var searchOK = matchesSearch(card);
    if (s.fav && window.trabakutikFavs && !window.trabakutikFavs.has(window.trabakutikFavs.slugOf(card.getAttribute('href')))) return false;
    return (s.activity === 'all' || card.dataset.activity.split(',').indexOf(s.activity) !== -1) &&
      (s.difficulty === 'all' || card.dataset.difficulty === s.difficulty) && distanceOK && elevationOK && searchOK;
  }
  function selectedLabel(buttons, key, value){
    var button = buttons.find(function(b){ return b.dataset[key] === value; });
    return button ? button.textContent.trim() : '';
  }
  function optionLabel(select){
    var option = select.querySelector('option[value="' + select.value + '"]');
    return option ? option.textContent.trim() : '';
  }
  function paintButtons(buttons, key, value){
    buttons.forEach(function(b){
      var on = b.dataset[key] === value;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
    });
  }
  function badge(id, n){
    var el = document.getElementById(id); el.textContent = n ? ' (' + n + ')' : ''; el.hidden = !n;
  }
  var recoveryState = null;
  function apply(){
    difficulty.value = state.difficulty; elevation.value = state.elevation;
    paintButtons(activityButtons, 'activity', state.activity);
    paintButtons(distanceButtons, 'distancePreset', state.distance);
    paintButtons(viewButtons, 'view', state.view);
    var visible = [];
    var totalKm = 0, totalGain = 0, bici = 0, pie = 0, ambas = 0;
    cards.forEach(function(card){
      var show = matches(card, state); card.classList.toggle('is-hidden', !show);
      if (show) {
        visible.push(card.getAttribute('href').replace(/\.eu\.html$/, '.html'));
        totalKm += Number(card.dataset.distanceKm) || 0;
        totalGain += Number(card.dataset.desnivelM) || 0;
        var acts = card.dataset.activity.split(',');
        var hasBici = acts.indexOf('bici') !== -1, hasPie = acts.indexOf('senderismo') !== -1;
        if (hasBici) bici++;
        if (hasPie) pie++;
        if (hasBici && hasPie) ambas++;
      }
    });
    results.hidden = state.view !== 'list'; mapWrap.hidden = state.view !== 'map';
    // En vista de mapa, el mapa se lleva la pantalla. Lo pidio el autor:
    // «quisiera aprovechar todo lo mas posible, sobre todo trazado,
    // kilometros y plantillas». El CSS hace el resto; aqui solo se marca el
    // estado y se avisa al mapa de que ha cambiado de tamano.
    document.body.classList.toggle('vista-mapa', state.view === 'map');
    if (window.__avisaMapaTamano) window.__avisaMapaTamano();
    if (viewFab) {
      var toMap = state.view === 'list';
      viewFab.innerHTML = (toMap ? MAP_ICON : LIST_ICON) + '<span>' + (toMap ? fabWords.map : fabWords.list) + '</span>';
      viewFab.setAttribute('aria-label', toMap ? fabWords.toMap : fabWords.toList);
    }
    var n = visible.length;
    document.getElementById('showResults').textContent = words.show(n);
    if (mapLegend) {
      var legendHtml = '<p class="map-summary"><b>' + mapWords.inMap(n) + '</b></p>' +
        '<p class="map-legend-line">' +
        '<span class="map-legend-item"><span class="dot bici"></span>' + bici + ' ' + mapWords.bici + '</span>' +
        '<span class="map-legend-item"><span class="dot senderismo"></span>' + pie + ' ' + mapWords.pie + '</span>' +
        (ambas ? '<span class="map-legend-item">' + ambas + ' ' + mapWords.ambas + '</span>' : '') +
        '</p>';
      mapLegend.innerHTML = legendHtml;
    }
    var totals = document.querySelector('[data-route-totals]');
    if (totals) {
      // toLocaleString('es-ES') deja los numeros de cuatro cifras sin separar
      // (1209, no 1.209), que es lo correcto en espanol pero no lo que hace el
      // resto de la web: las fichas escriben +1.453 m y +2.291 m a mano. Se
      // iguala a eso para que la portada no cante al lado de las tarjetas.
      var miles = function(x){
        return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      };
      totals.textContent = n + ' ' + (eu ? 'ibilbide' : 'rutas') + ' · ' +
        miles(totalKm) + ' km · ' + miles(totalGain) + ' m+';
    }
    var extraCount = ['distance','difficulty','elevation'].filter(function(k){return state[k] !== 'all';}).length;
    badge('filterBadge', extraCount);
    badge('advancedBadge', Number(state.difficulty !== 'all') + Number(state.elevation !== 'all'));
    var labels = [];
    if (state.activity !== 'all') labels.push(selectedLabel(activityButtons,'activity',state.activity));
    if (state.distance !== 'all') labels.push(selectedLabel(distanceButtons,'distancePreset',state.distance));
    if (state.difficulty !== 'all') labels.push(optionLabel(difficulty));
    if (state.elevation !== 'all') labels.push((eu ? 'Desnibela: ' : 'Desnivel: ') + optionLabel(elevation));
    if (searchTerm && searchInput) labels.push((eu ? 'Bilaketa: ' : 'Buscando: ') + '\u00ab' + searchInput.value.trim() + '\u00bb');
    // La unica forma de volver a verlas todas estaba al fondo del dialogo de
    // filtros, detras del boton «Filtrar»: nadie la encontraba. Ahora, en
    // cuanto hay algo filtrado, sale aqui mismo encima de las tarjetas lo que
    // esta puesto y un boton para quitarlo todo de una vez.
    var summary = document.getElementById('activeFilters');
    if (summary) {
      summary.querySelector('.filters-active-text').textContent = labels.join(' \u00b7 ');
      summary.hidden = !labels.length;
    }
    finder.querySelectorAll('[data-extra-reset]').forEach(function(b){b.disabled = !labels.length;});
    empty.hidden = n !== 0; empty.classList.toggle('visible', n === 0);
    if (!n) {
      // Offer one relaxation that actually yields results. Keep the selected
      // activity unless there are no routes at all for that activity.
      recoveryState = null;
      ['distance','difficulty','elevation'].some(function(k){
        if (state[k] === 'all') return false;
        var candidate = Object.assign({}, state); candidate[k] = 'all';
        if (!cards.some(function(c){return matches(c,candidate);})) return false;
        recoveryState = candidate; recover.textContent = words[k]; return true;
      });
      if (!recoveryState && searchTerm) {
        var savedSearch = searchTerm; searchTerm = '';
        if (cards.some(function(c){return matches(c,state);})) {
          recoveryState = 'clear-search';
          recover.textContent = eu ? 'Bilaketa kendu' : 'Quitar búsqueda';
        }
        searchTerm = savedSearch;
      }
      if (!recoveryState) {
        recoveryState = Object.assign({}, defaults, {activity:state.activity, view:state.view});
        recover.textContent = words.extra;
        if (!cards.some(function(c){return matches(c,recoveryState);})) {
          recoveryState.activity = 'all'; recover.textContent = words.all;
        }
      }
    }
    pintaFilas();
    window.trabakutikVisibleRoutes = visible.slice();
    window.trabakutikActivity = state.activity;
    document.dispatchEvent(new CustomEvent('routefilters:apply', {detail:{visibleHrefs:visible, activity:state.activity}}));
    try { localStorage.setItem('trabakutik_filters', JSON.stringify(Object.assign({version:2},state))); } catch (_) {}
  }
  // El boton «Mis rutas» estaba aqui, encima de las tarjetas, y se quito el
  // 21 de octubre de 2026: con «Lo mio» en la barra de arriba, que ya enseña
  // cuantas hay guardadas y las lista, ocupaba pantalla sin aportar nada. El
  // filtro por favoritas se queda apagado para siempre (state.fav siempre
  // false), que si no, a quien lo tuviera encendido se le quedaria la portada
  // enseñando solo las suyas y sin boton para soltarlo.
  document.addEventListener('DOMContentLoaded', function(){
    state.fav = false;
    apply();
  });

  // Dentro de la app Trabakutik Pro la barra de abajo cambia «Todas» por
  // «Navegador», que vuelve al navegador GPS de la app. Se sabe que es la app
  // porque esta mete el puente TrabakutikRoutes con volverAlNavegador; en un
  // navegador normal no existe y la barra queda como siempre. Sin «Todas», se
  // vuelve a ver todo tocando otra vez «A pie» o «E-bike». Lo pidio el autor
  // el 17 de diciembre de 2026 (opcion A de las muestras).
  var puenteApp = window.TrabakutikRoutes;
  var enApp = !!(puenteApp && typeof puenteApp.volverAlNavegador === 'function');
  activityButtons.forEach(function(b){b.addEventListener('click',function(){
    var elegida = b.dataset.activity;
    state.activity = (enApp && elegida !== 'all' && state.activity === elegida) ? 'all' : elegida;
    apply();
  });});
  if (enApp) {
    document.documentElement.classList.add('en-app');
    var barraApp = finder.querySelector('.finder-toolbar');
    var vuelveApp = document.createElement('button');
    vuelveApp.type = 'button';
    vuelveApp.className = 'vuelve-app';
    vuelveApp.textContent = eu ? 'Nabigatzailea' : 'Navegador';
    vuelveApp.addEventListener('click', function(){ puenteApp.volverAlNavegador(); });
    if (barraApp) barraApp.insertBefore(vuelveApp, barraApp.firstChild);
    // La app esconde su boton flotante mientras la barra lleve el suyo; en
    // pantalla ancha la barra va arriba sin el, y entonces vuelve el flotante.
    var avisaApp = function(){
      if (typeof puenteApp.barraPropia !== 'function') return;
      try { puenteApp.barraPropia(!!barraApp && getComputedStyle(vuelveApp).display !== 'none'); } catch (e) {}
    };
    avisaApp();
    window.addEventListener('resize', avisaApp);
  }
  distanceButtons.forEach(function(b){b.addEventListener('click',function(){state.distance=b.dataset.distancePreset;apply();});});
  difficulty.addEventListener('change',function(){state.difficulty=difficulty.value;apply();});
  elevation.addEventListener('change',function(){state.elevation=elevation.value;apply();});
  viewButtons.forEach(function(b){b.addEventListener('click',function(){
    state.view=b.dataset.view;apply();
    // Al pasar a mapa desde cualquier punto de la pagina (p.ej. con la lista
    // larga ya desplazada), la propia barra de filtros -- sticky, con el
    // toggle lista/mapa -- se queda siempre visible arriba; centrar el mapa
    // en el resto de la pantalla es lo que faltaba para que no se quedara
    // fuera de la vista.
    if (state.view === 'map' && mapWrap) mapWrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });});
  if (viewFab) {
    // Un solo boton, fijo en el mismo punto de la pantalla, que alterna entre
    // vistas: hace click por programa sobre el boton oculto correspondiente,
    // reutilizando su logica (estado + scroll al mapa) en vez de duplicarla.
    viewFab.addEventListener('click', function(){
      var target = state.view === 'list' ? 'map' : 'list';
      var btn = viewButtons.find(function(b){ return b.dataset.view === target; });
      if (btn) btn.click();
    });
  }
  finder.querySelectorAll('[data-extra-reset]').forEach(function(b){b.addEventListener('click',function(){state=Object.assign({},defaults,{view:state.view,activity:state.activity});apply();});});
  // Este quita todo, tambien la actividad y lo escrito en el buscador: es el
  // «volver a empezar», no el «quitar los filtros de dentro del dialogo».
  var clearAll = document.getElementById('clearFilters');
  if (clearAll) clearAll.addEventListener('click', function(){
    state = Object.assign({}, defaults, { view: state.view });
    searchTerm = '';
    if (searchInput) searchInput.value = '';
    apply();
  });
  recover.addEventListener('click',function(){
    if(!recoveryState) return;
    if (recoveryState === 'clear-search') { searchTerm=''; if(searchInput) searchInput.value=''; }
    else { state=recoveryState; }
    apply();
  });
  if (searchInput) {
    searchInput.addEventListener('input', function(){ searchTerm = fold(searchInput.value); apply(); });
  }

  // The same controls move into a native modal on small screens. Native
  // dialog supplies focus trapping, Escape, and an inert page behind it.
  var mobile = window.matchMedia('(max-width: 659px)');
  function placeControls(){
    if (dialog.open) dialog.close();
    document.getElementById(mobile.matches ? 'mobileFilters' : 'desktopFilters').appendChild(controls);
    advanced.open = mobile.matches || state.difficulty !== 'all' || state.elevation !== 'all';
    // Al pasar de movil a ancho (o al reves) cambian tambien las filas.
    if (typeof pintaFilas === 'function') pintaFilas();
  }
  openButton.addEventListener('click',function(){dialog.showModal();document.body.classList.add('filters-open');});
  function close(){dialog.close();}
  document.getElementById('closeFilters').addEventListener('click',close);
  document.getElementById('showResults').addEventListener('click',close);
  dialog.addEventListener('close',function(){document.body.classList.remove('filters-open');openButton.focus({preventScroll:true});});
  dialog.addEventListener('click',function(e){
    var r=dialog.getBoundingClientRect();
    if(e.target===dialog && (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom))close();
  });
  if (mobile.addEventListener) mobile.addEventListener('change',placeControls);
  else if (mobile.addListener) mobile.addListener(placeControls);

  // FILAS EN EL MOVIL (19 dic 2026, opcion C de las muestras; lo pidio el
  // autor: «opcion BTT y andando en horizontal, con facilidad media y demas»).
  // Con la portada sin filtrar, el movil enseña una fila deslizable por
  // actividad -«A pie» y «E-bike»- en vez de la rejilla, y encima los
  // botones de esfuerzo. «Ver todas →» elige esa actividad y vuelve la
  // rejilla de siempre, filtrada; «Todas» abajo devuelve las filas. Las filas
  // son copias de las tarjetas de la rejilla (una ruta de las dos actividades
  // sale en las dos filas) y siguen su filtro de esfuerzo. Lo demas no cambia:
  // el ordenador (660 px o mas), el mapa, la busqueda y los demas filtros.
  var filas = null, botonesEsfuerzo = [], nombresEsfuerzo = {};

  /* «Desde Trabakua» (19 dic 2026): el trazado de cada ruta que sale de
     Trabakua, todas desde el mismo punto y a escala, con aros cada 5 km.
     Tocando cerca de una linea se elige esa ruta y sale su ficha debajo.
     Los puntos vienen de data/rosa.json, que escribe build.py en pequeno
     (unos kB) para no bajar data/trailhead.json en la portada. */
  var rosa = null;
  var SVG = 'http://www.w3.org/2000/svg';
  function slugDe(href){ return (href || '').split('/').pop().split('?')[0].replace('.eu.html', '').replace('.html', ''); }
  function nodo(tipo, attrs){
    var n = document.createElementNS(SVG, tipo);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function montaRosa(caja){
    var url = results.dataset && results.dataset.rosa;
    if (!url || typeof fetch !== 'function' || !document.createElementNS) return;
    var bloque = document.createElement('div');
    bloque.className = 'rosa'; bloque.hidden = true;
    var cab = document.createElement('div');
    cab.className = 'fila-cabecera';
    var titulo = document.createElement('p');
    titulo.className = 'fila-titulo';
    titulo.setAttribute('role', 'heading'); titulo.setAttribute('aria-level', '2');
    titulo.innerHTML = '<span class="fila-nombre"></span> <span class="fila-cuenta"></span>';
    titulo.querySelector('.fila-nombre').textContent = eu ? 'Trabakutik' : 'Desde Trabakua';
    var pista = document.createElement('span');
    pista.className = 'rosa-pista';
    pista.textContent = eu ? 'Ukitu marra bat' : 'Toca una línea';
    cab.appendChild(titulo); cab.appendChild(pista);
    var ficha = document.createElement('a');
    ficha.className = 'rosa-ficha';
    ficha.innerHTML = '<span class="rosa-nombre"></span><span class="rosa-datos"></span><span class="rosa-ir" aria-hidden="true">→</span>';
    bloque.appendChild(cab);
    caja.appendChild(bloque);
    fetch(url).then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); }).then(function(datos){
      var porSlug = {};
      cards.forEach(function(c){ porSlug[slugDe(c.getAttribute('href'))] = c; });
      // El dibujo se ajusta a donde llegan las rutas, no a un circulo
      // entero: casi todas van al sur y al oeste, y un circulo dejaba media
      // pantalla vacia. El aparcamiento sigue siendo el 0,0.
      var x0 = 0, x1 = 0, y0 = 0, y1 = 0;
      datos.t.forEach(function(t){
        for (var i = 0; i < t[1].length; i += 2){
          x0 = Math.min(x0, t[1][i]); x1 = Math.max(x1, t[1][i]);
          y0 = Math.min(y0, t[1][i + 1]); y1 = Math.max(y1, t[1][i + 1]);
        }
      });
      var mg = Math.max(x1 - x0, y1 - y0) * 0.05;
      x0 -= mg; y0 -= mg; x1 += mg; y1 += mg;
      var R = Math.max(x1 - x0, y1 - y0);
      var dibujo = nodo('svg', { viewBox: [x0, y0, x1 - x0, y1 - y0].join(' '), class: 'rosa-dibujo', role: 'img',
        'aria-label': eu ? 'Trabakutik abiatzen diren ibilbideen trazadura' : 'Trazado de las rutas que salen de Trabakua' });
      for (var km = 5; km * 100 < datos.r + 500; km += 5){
        dibujo.appendChild(nodo('circle', { cx: 0, cy: 0, r: km * 100, class: 'rosa-aro' }));
        // La etiqueta, en la primera diagonal del aro que cae dentro.
        var rr = km * 100, pos = null;
        [[1, -1], [1, 1], [-1, 1], [-1, -1]].some(function(d){
          var x = d[0] * rr * 0.7071, y = d[1] * rr * 0.7071;
          if (x > x0 + R * 0.08 && x < x1 - R * 0.08 && y > y0 + R * 0.05 && y < y1 - R * 0.03){ pos = [x, y]; return true; }
          return false;
        });
        if (!pos) continue;
        var et = nodo('text', { x: pos[0], y: pos[1], class: 'rosa-km' });
        et.textContent = km + ' km';
        dibujo.appendChild(et);
      }
      var lineas = nodo('g', { class: 'rosa-lineas' });
      dibujo.appendChild(lineas);
      var rutas = [];
      datos.t.forEach(function(t){
        var card = porSlug[t[0]];
        if (!card) return;
        var p = t[1], d = 'M' + p[0] + ' ' + p[1];
        for (var i = 2; i < p.length; i += 2) d += 'L' + p[i] + ' ' + p[i + 1];
        var act = card.dataset.activity.split(',')[0] === 'bici' ? 'bici' : 'pie';
        var path = nodo('path', { d: d, class: 'rosa-linea ' + act });
        lineas.appendChild(path);
        rutas.push({ card: card, puntos: p, path: path });
      });
      dibujo.appendChild(nodo('circle', { cx: 0, cy: 0, r: R * 0.022, class: 'rosa-origen' }));
      var norte = nodo('text', { x: x1 - R * 0.04, y: y0 + R * 0.07, class: 'rosa-km rosa-n' });
      norte.textContent = 'N';
      dibujo.appendChild(norte);
      bloque.appendChild(dibujo);
      bloque.appendChild(ficha);
      rosa = { bloque: bloque, rutas: rutas, cuenta: titulo.querySelector('.fila-cuenta'),
               ficha: ficha, elegida: null, dibujo: dibujo, lineas: lineas };
      dibujo.addEventListener('click', function(ev){
        var m = dibujo.getScreenCTM && dibujo.getScreenCTM();
        if (!m) return;
        var pt = dibujo.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        pt = pt.matrixTransform(m.inverse());
        var mejor = null, dmin = Infinity;
        rosa.rutas.forEach(function(r){
          if (r.path.style.display === 'none') return;
          var p = r.puntos;
          for (var i = 2; i < p.length; i += 2){
            var d = distSegmento(pt.x, pt.y, p[i - 2], p[i - 1], p[i], p[i + 1]);
            if (d < dmin){ dmin = d; mejor = r; }
          }
        });
        // Solo si se toca cerca de una linea: 28 px de la pantalla.
        if (mejor && dmin <= 28 / m.a) eligeRosa(mejor);
      });
      pintaRosa();
    }).catch(function(){ /* sin la rosa, la portada sigue igual */ });
  }
  function distSegmento(px, py, ax, ay, bx, by){
    var dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    var t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  }
  function eligeRosa(r){
    if (rosa.elegida) rosa.elegida.path.classList.remove('elegida');
    rosa.elegida = r;
    r.path.classList.add('elegida');
    rosa.lineas.appendChild(r.path);
    var c = r.card, f = rosa.ficha;
    f.href = c.getAttribute('href');
    f.dataset.difficulty = c.dataset.difficulty;
    f.querySelector('.rosa-nombre').textContent = c.querySelector('.route-card-name').textContent.trim();
    var datos = f.querySelector('.rosa-datos');
    datos.textContent = c.querySelector('.route-card-stats').textContent.trim();
    var nivel = nombresEsfuerzo[c.dataset.difficulty];
    if (nivel){
      var pas = document.createElement('span');
      pas.className = 'fila-esfuerzo'; pas.textContent = nivel;
      datos.appendChild(pas);
    }
  }
  function pintaRosa(){
    if (!rosa) return;
    var n = 0, primera = null;
    rosa.rutas.forEach(function(r){
      var ve = !r.card.classList.contains('is-hidden');
      r.path.style.display = ve ? '' : 'none';
      if (ve){ n++; if (!primera) primera = r; }
    });
    rosa.cuenta.textContent = '· ' + n;
    rosa.bloque.hidden = !n;
    if (!rosa.elegida || rosa.elegida.path.style.display === 'none'){
      // La primera visible en el orden de la rejilla: la ultima que entro.
      var orden = rosa.rutas.slice().sort(function(a, b){ return cards.indexOf(a.card) - cards.indexOf(b.card); });
      primera = orden.filter(function(r){ return r.path.style.display !== 'none'; })[0];
      if (primera) eligeRosa(primera);
    }
  }
  function etiquetaActividad(valor){
    return selectedLabel(activityButtons, 'activity', valor) || valor;
  }
  function montaFilas(){
    if (typeof results.cloneNode !== 'function' || !document.createElement) return null;
    var caja = document.createElement('section');
    caja.className = 'filas-rutas';
    caja.setAttribute('aria-label', eu ? 'Ibilbideak jardueraka' : 'Rutas por actividad');
    var tira = document.createElement('div');
    tira.className = 'esfuerzo-filtro';
    tira.setAttribute('role', 'group');
    tira.setAttribute('aria-label', eu ? 'Esfortzua' : 'Esfuerzo');
    Array.prototype.forEach.call(difficulty.options, function(opt){
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'distance-chip esfuerzo-chip';
      b.dataset.esfuerzo = opt.value;
      b.textContent = opt.value === 'all' ? etiquetaActividad('all') : opt.textContent.trim();
      b.addEventListener('click', function(){ state.difficulty = opt.value; apply(); });
      botonesEsfuerzo.push(b); tira.appendChild(b);
    });
    caja.appendChild(tira);
    Array.prototype.forEach.call(difficulty.options, function(opt){
      if (opt.value !== 'all') nombresEsfuerzo[opt.value] = opt.textContent.trim();
    });
    montaRosa(caja);
    ['senderismo', 'bici'].forEach(function(act){
      var cab = document.createElement('div');
      cab.className = 'fila-cabecera';
      var titulo = document.createElement('p');
      titulo.className = 'fila-titulo';
      titulo.setAttribute('role', 'heading'); titulo.setAttribute('aria-level', '2');
      titulo.innerHTML = '<span class="fila-nombre"></span> <span class="fila-cuenta"></span>';
      titulo.querySelector('.fila-nombre').textContent = etiquetaActividad(act);
      var ver = document.createElement('button');
      ver.type = 'button'; ver.className = 'fila-ver';
      ver.textContent = eu ? 'Guztiak ikusi →' : 'Ver todas →';
      ver.addEventListener('click', function(){
        state.activity = act; apply();
        var arriba = results.getBoundingClientRect().top + window.pageYOffset - 120;
        window.scrollTo(0, Math.max(0, arriba));
      });
      cab.appendChild(titulo); cab.appendChild(ver);
      var fila = document.createElement('div');
      fila.className = 'fila-tarjetas';
      fila.dataset.actividad = act;
      cards.forEach(function(card){
        if (card.dataset.activity.split(',').indexOf(act) === -1) return;
        var copia = card.cloneNode(true);
        copia.classList.add('fila-tarjeta');
        copia.classList.remove('is-hidden');
        // El corazon lo pone despues app.js a todas las tarjetas, copias
        // incluidas, y va a la par con el de la rejilla (favs:change).
        // La tarjeta de la fila mide el 80 % de la pantalla: con «80vw»
        // un movil normal se baja la talla de 800, no la de 1100.
        copia.querySelectorAll('source[sizes], img[sizes]').forEach(function(x){ x.setAttribute('sizes', '80vw'); });
        // La pastilla del esfuerzo, con el texto del propio desplegable
        // para que en euskera salga en euskera.
        var est = copia.querySelector('.route-card-stats');
        var nivel = nombresEsfuerzo[copia.dataset.difficulty];
        if (est && nivel){
          var pas = document.createElement('span');
          pas.className = 'fila-esfuerzo'; pas.textContent = nivel;
          est.appendChild(pas);
        }
        copia.querySelectorAll('img').forEach(function(x){ x.setAttribute('loading', 'lazy'); });
        copia.__original = card;
        fila.appendChild(copia);
      });
      caja.appendChild(cab); caja.appendChild(fila);
    });
    results.parentNode.insertBefore(caja, results);
    return caja;
  }
  function pintaFilas(){
    if (!mobile) return;
    var enFilas = mobile.matches && state.view === 'list' && state.activity === 'all' &&
      !searchTerm && state.distance === 'all' && state.elevation === 'all' && !state.fav;
    if (enFilas && !filas) filas = montaFilas();
    if (!filas) return;
    filas.hidden = !enFilas;
    results.classList.toggle('en-filas', enFilas);
    if (!enFilas) return;
    botonesEsfuerzo.forEach(function(b){
      var on = b.dataset.esfuerzo === state.difficulty;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
    });
    pintaRosa();
    filas.querySelectorAll('.fila-tarjetas').forEach(function(fila){
      var n = 0;
      Array.prototype.forEach.call(fila.children, function(copia){
        var ve = !copia.__original.classList.contains('is-hidden');
        copia.classList.toggle('is-hidden', !ve);
        if (ve) n++;
      });
      var cab = fila.previousElementSibling;
      cab.querySelector('.fila-cuenta').textContent = '· ' + n;
      cab.hidden = fila.hidden = !n;
    });
  }
  placeControls(); apply();
})();
