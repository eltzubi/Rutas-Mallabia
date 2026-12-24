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

  /* «Elige un monte» (19 dic 2026; ocupa el sitio de la rosa de trazados):
     el horizonte que se ve desde Trabakua, con cada cima por la que pasa
     alguna ruta en su rumbo real y a su altura real. La silueta entre cima y
     cima es un dibujo, no el terreno. El sol va donde esta ahora (se calcula
     aqui, sin pedir nada fuera) y el cielo cambia con la hora. Tocando una
     cima salen las rutas que suben a ella. Los datos vienen de
     data/montes.json, que escribe build.py (escribe_montes). */
  var monte = null;
  var SVG = 'http://www.w3.org/2000/svg';
  var GRADO = 10, ALTO = 420, SUELO = 330;       // unidades del dibujo
  function slugDe(href){ return (href || '').split('/').pop().split('?')[0].replace('.eu.html', '').replace('.html', ''); }
  function nodo(tipo, attrs){
    var n = document.createElementNS(SVG, tipo);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  function yDe(ele){ return SUELO - (ele - 250) / 800 * 250; }
  // Posicion del sol (formulas de la NOAA; un minuto de error sobra para
  // esto): azimut y altura en grados, y salida y puesta en minutos UTC.
  function sol(fecha, lat, lon){
    var rad = Math.PI / 180;
    var dia = Math.floor((fecha - Date.UTC(fecha.getUTCFullYear(), 0, 1)) / 864e5) + 1;
    var horaUTC = fecha.getUTCHours() + fecha.getUTCMinutes() / 60;
    var g = 2 * Math.PI / 365 * (dia - 1 + (horaUTC - 12) / 24);
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    var ha = ((horaUTC * 60 + eq + 4 * lon) / 4 - 180) * rad;
    var cosz = Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(ha);
    var zen = Math.acos(Math.max(-1, Math.min(1, cosz)));
    var a = Math.acos(Math.max(-1, Math.min(1, (Math.sin(lat * rad) * Math.cos(zen) - Math.sin(dec)) / (Math.cos(lat * rad) * Math.sin(zen))))) / rad;
    var az = ha > 0 ? (a + 180) % 360 : (540 - a) % 360;
    var arco = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad;
    var medio = 720 - 4 * lon - eq;
    return { az: az, alt: 90 - zen / rad, sale: medio - 4 * arco, pone: medio + 4 * arco,
             azPuesta: 360 - Math.acos(Math.sin(dec) / Math.cos(lat * rad)) / rad };
  }
  /* El cielo del horizonte con el tiempo de ahora (20 dic 2026). Lo pide a
     Open-Meteo, el mismo servicio del pronostico de las fichas, y lo guarda
     media hora. La hora pone la luz (data-fase) y el tiempo las nubes, la
     lluvia, la niebla o la nieve (data-tiempo). Sin respuesta, se queda el
     cielo de la hora. ?tiempo=lluvia fuerza una plantilla para verla. */
  var TIEMPOS = ['despejado','nubes','cubierto','niebla','llovizna','lluvia','nieve','tormenta'];
  var NOMBRE_TIEMPO = { despejado: ['despejado','oskarbi'], nubes: ['algunas nubes','hodei batzuk'],
    cubierto: ['cubierto','estalita'], niebla: ['niebla','lainoa'], llovizna: ['llovizna','zirimiria'],
    lluvia: ['lluvia','euria'], nieve: ['nieve','elurra'], tormenta: ['tormenta','ekaitza'] };
  function tiempoDeCodigo(c){
    return c <= 1 ? 'despejado' : c === 2 ? 'nubes' : c === 3 ? 'cubierto' : c <= 48 ? 'niebla'
      : c <= 57 ? 'llovizna' : c <= 67 ? 'lluvia' : c <= 77 ? 'nieve' : c <= 82 ? 'lluvia'
      : c <= 86 ? 'nieve' : 'tormenta';
  }
  /* El cielo animado, en dos lienzos: detras de los montes, el degradado y
     las nubes; delante, la lluvia, la nieve y la niebla. Sale del prototipo
     «Cielo en movimiento» del autor (20 dic 2026), estilo «Natural»: nubes
     con textura de ruido (procedurales, no una foto), gotas sueltas con
     profundidad, y la animacion parada si el bloque no se ve, si la pestaña
     esta oculta o si el movil pide reducir el movimiento. */
  var CIELO_COLORES = {
    claro: { day: ['#2165ad','#b8d7e9'], dusk: ['#3c4272','#ecaa72'], night: ['#08152b','#283d63'] },
    gris: { day: ['#64778b','#b9c9d6'], dusk: ['#414656','#b5a093'], night: ['#0b1528','#334157'] },
    tormenta: { day: ['#2a313c','#6b7480'], dusk: ['#2a2833','#6e5f5c'], night: ['#05080f','#1c2330'] }
  };
  function azar(semilla){
    return function(){ semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0; return semilla / 4294967296; };
  }
  function texturaNube(semilla){
    var c = document.createElement('canvas'); c.width = 640; c.height = 200;
    var x = c.getContext('2d'), im = x.createImageData(c.width, c.height), r = azar(semilla);
    var capas = [4, 8, 16, 32, 64].map(function(k){
      var hh = Math.max(3, k / 2), v = new Float32Array(k * (hh + 1));
      for (var i = 0; i < v.length; i++) v[i] = r();
      return { k: k, h: hh, v: v };
    });
    for (var j = 0; j < c.height; j++) for (var i = 0; i < c.width; i++){
      var f = 0, amp = 0.53;
      for (var n = 0; n < capas.length; n++){
        var l = capas[n], u = i / c.width * l.k, v = j / c.height * l.h, a = Math.floor(u), b = Math.floor(v),
            tx = u - a, ty = v - b;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        var p = l.v[b * l.k + a], q = l.v[b * l.k + (a + 1) % l.k], s2 = l.v[(b + 1) * l.k + a], t2 = l.v[(b + 1) * l.k + (a + 1) % l.k];
        f += amp * ((p + (q - p) * tx) * (1 - ty) + (s2 + (t2 - s2) * tx) * ty); amp *= 0.52;
      }
      var z = (j * c.width + i) * 4, k2 = Math.max(0, Math.min(1, (f - 0.34) * 2.65));
      var tono = 105 + Math.max(0, Math.min(1, (f - 0.25) * 2)) * 125;
      im.data[z] = tono; im.data[z + 1] = tono + 5; im.data[z + 2] = Math.min(255, tono + 13);
      im.data[z + 3] = 255 * k2 * Math.min(1, j / 24, (c.height - 1 - j) / 35);
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  var nubesHechas = null;
  function cieloAnimado(bloque, tipo){
    var cielo = bloque.querySelector('.monte-cielo');
    if (!cielo || !document.createElement('canvas').getContext) return;
    var fase = bloque.dataset.fase || 'dia';
    var luz = fase === 'noche' ? 'night' : fase === 'ocaso' ? 'dusk' : 'day';
    var fondo = cielo.querySelector('canvas.cielo-fondo'), frente = cielo.querySelector('canvas.cielo-frente');
    if (!fondo){
      fondo = document.createElement('canvas'); frente = document.createElement('canvas');
      fondo.className = 'cielo-fondo'; frente.className = 'cielo-frente';
      fondo.setAttribute('aria-hidden', 'true'); frente.setAttribute('aria-hidden', 'true');
      cielo.insertBefore(fondo, cielo.firstChild); cielo.appendChild(frente);
    }
    var despejado = tipo === 'despejado', nubes = tipo === 'nubes', niebla = tipo === 'niebla',
        nieve = tipo === 'nieve', tormenta = tipo === 'tormenta',
        lluvia = tipo === 'lluvia' || tormenta, llovizna = tipo === 'llovizna';
    var paleta = (despejado || nubes ? CIELO_COLORES.claro : tormenta ? CIELO_COLORES.tormenta : CIELO_COLORES.gris)[luz];
    bloque.querySelector('.monte-cabecera').style.background = paleta[0];
    if (!despejado && !nubesHechas) nubesHechas = [texturaNube(173), texturaNube(829)];
    var cx = fondo.getContext('2d'), px = frente.getContext('2d'), w = 0, h = 0, t = 0, gotas = [];
    var quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    function preparaGotas(){
      var r = azar(1234), n = lluvia ? (tormenta ? 150 : 120) : llovizna ? 65 : nieve ? 45 : 0;
      gotas = [];
      for (var i = 0; i < n; i++) gotas.push({ x: r() * w, y: r() * h, z: 0.3 + r() * 0.7, vaiven: r() * 6.28 });
    }
    function medida(){
      var b = cielo.getBoundingClientRect(), ratio = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.round(b.width); h = Math.round(b.height);
      [fondo, frente].forEach(function(c){
        c.width = Math.round(w * ratio); c.height = Math.round(h * ratio);
        c.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
      });
      preparaGotas(); pinta();
    }
    function nube(img, vel, y, alto, opac, escala){
      var ancho = w * escala, mueve = ((t * vel) % ancho + ancho) % ancho;
      cx.globalAlpha = opac;
      for (var x = -mueve - ancho; x < w; x += ancho) cx.drawImage(img, x, y, ancho + 1, alto);
      cx.globalAlpha = 1;
    }
    function pinta(){
      if (!w || !h) return;
      var g = cx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, paleta[0]); g.addColorStop(1, paleta[1]);
      cx.fillStyle = g; cx.fillRect(0, 0, w, h);
      if (despejado && luz === 'night'){
        var r = azar(19);
        for (var i = 0; i < 55; i++){
          cx.fillStyle = 'rgba(237,242,255,' + (0.18 + r() * 0.57) + ')';
          cx.beginPath(); cx.arc(r() * w, r() * h * 0.62, 0.3 + r() * 0.8, 0, Math.PI * 2); cx.fill();
        }
      }
      if (!despejado){
        var noche = luz === 'night', f = nubes ? 0.5 : 1;
        nube(nubesHechas[0], 3, -h * 0.23, h * 0.92, (noche ? 0.26 : 0.85) * f, 1.75);
        nube(nubesHechas[1], 8, -h * 0.04, h * 0.65, (noche ? 0.22 : 0.58) * f, 1.25);
      }
      /* El cielo llega al horizonte con el color de los montes lejanos (la
         bruma), para que no se corte contra la foto del terreno; al atardecer,
         un toque calido muy leve. Solo se pinta el cielo. */
      var bruma = luz === 'night' ? [44,62,88] : luz === 'dusk' ? [200,196,200] : [190,210,218];
      var peso = luz === 'night' ? 0.7 : tormenta ? 0.6 : 0.92;
      var hz = cx.createLinearGradient(0, h * 0.10, 0, h * 0.46);
      [[0,0],[0.35,0.18],[0.65,0.52],[0.85,0.82],[1,1]].forEach(function(p){
        hz.addColorStop(p[0], 'rgba(' + bruma + ',' + p[1] * peso + ')'); });
      cx.fillStyle = hz; cx.fillRect(0, h * 0.10, w, h * 0.90);
      if (luz === 'dusk'){
        var ca = cx.createLinearGradient(0, h * 0.14, 0, h * 0.46);
        ca.addColorStop(0, 'rgba(236,170,130,0)'); ca.addColorStop(0.7, 'rgba(236,178,134,.22)'); ca.addColorStop(1, 'rgba(236,190,150,.08)');
        cx.fillStyle = ca; cx.fillRect(0, h * 0.14, w, h * 0.32);
      }
      if (lluvia || llovizna){
        var q = cx.createLinearGradient(0, 0, 0, h);
        q.addColorStop(0, luz === 'night' ? '#0007' : '#16263835'); q.addColorStop(1, '#0000');
        cx.fillStyle = q; cx.fillRect(0, 0, w, h);
      }
      px.clearRect(0, 0, w, h);
      if (niebla){
        var nb = px.createLinearGradient(0, h * 0.30, 0, h);
        nb.addColorStop(0, '#aab9c500'); nb.addColorStop(0.62, '#bdc9d19a'); nb.addColorStop(1, '#d4dfe2a8');
        px.fillStyle = nb; px.fillRect(0, 0, w, h);
      }
      for (var k = 0; k < gotas.length; k++){
        var a = gotas[k], vel = nieve ? 13 + a.z * 22 : lluvia ? 95 + a.z * 300 : 60 + a.z * 160;
        var y = (a.y + t * vel) % (h + 34) - 17;
        var x = ((a.x + t * (nieve ? 12 : lluvia ? -48 * a.z : -22 * a.z) + Math.sin(t * 1.4 + a.vaiven) * (nieve ? 9 : 1)) % (w + 30) + w + 30) % (w + 30) - 15;
        if (nieve){
          px.fillStyle = 'rgba(240,247,255,' + (0.25 + a.z * 0.43) + ')';
          px.beginPath(); px.arc(x, y, 0.6 + a.z * 2, 0, Math.PI * 2); px.fill();
        } else {
          var largo = (lluvia ? 9 : 4) + a.z * (lluvia ? 18 : 8), ang = lluvia ? 0.17 : 0.12;
          px.strokeStyle = 'rgba(208,225,242,' + (0.10 + a.z * 0.25) + ')';
          px.lineWidth = 0.4 + a.z * 0.65;
          px.beginPath(); px.moveTo(x, y); px.lineTo(x - largo * ang, y + largo); px.stroke();
        }
      }
      if (tormenta){
        var fase7 = t % 7;
        var destello = fase7 > 6.4 && fase7 < 6.5 ? 0.5 : fase7 > 6.6 && fase7 < 6.68 ? 0.3 : 0;
        if (destello){ px.fillStyle = 'rgba(255,255,240,' + destello + ')'; px.fillRect(0, 0, w, h); }
      }
    }
    var visible = true, raf = 0, ultimo = 0;
    function anima(ts){
      raf = 0;
      if (quieto || !visible || document.hidden || cielo.dataset.fijo) return;
      if (!ultimo) ultimo = ts;
      if (ts - ultimo >= 32){ t += Math.min(0.075, (ts - ultimo) / 1000); ultimo = ts; pinta(); }
      raf = requestAnimationFrame(anima);
    }
    function arranca(){ if (!raf && !quieto && visible && !document.hidden && !cielo.dataset.fijo){ ultimo = 0; raf = requestAnimationFrame(anima); } }
    function para(){ if (raf) cancelAnimationFrame(raf); raf = 0; ultimo = 0; }
    if (cielo.__paraCielo) cielo.__paraCielo();
    cielo.__paraCielo = para;
    cielo.__arrancaCielo = arranca;
    document.addEventListener('visibilitychange', function(){ if (document.hidden) para(); else arranca(); });
    if ('IntersectionObserver' in window){
      new IntersectionObserver(function(es){ visible = es[0].isIntersecting; if (visible) arranca(); else para(); }).observe(cielo);
    }
    if ('ResizeObserver' in window) new ResizeObserver(medida).observe(cielo);
    else window.addEventListener('resize', medida);
    medida(); arranca();
  }
  function cieloConTiempo(bloque, lat, lon){
    function pon(tipo, temp){
      bloque.dataset.tiempo = tipo;
      try { cieloAnimado(bloque, tipo); } catch (e) { /* sin canvas: el cielo de la hora */ }
      if (bloque.__revisaPaisaje) bloque.__revisaPaisaje();
      if (bloque.__repinta) bloque.__repinta();
      var linea = bloque.querySelector('.monte-ahora');
      if (!linea){
        linea = document.createElement('span'); linea.className = 'monte-ahora';
        bloque.querySelector('.monte-cabecera').appendChild(linea);
      }
      linea.textContent = (eu ? 'Orain Trabakuan: ' : 'Ahora en Trabakua: ') +
        (typeof temp === 'number' ? Math.round(temp) + ' °C, ' : '') + NOMBRE_TIEMPO[tipo][eu ? 1 : 0];
    }
    var forzado = null;
    try { forzado = new URLSearchParams(location.search).get('tiempo'); } catch (e) {}
    if (TIEMPOS.indexOf(forzado) >= 0){ pon(forzado, null); return; }
    var clave = 'cielo-ahora';
    try {
      var g = JSON.parse(sessionStorage.getItem(clave) || 'null');
      if (g && Date.now() - g.t < 30 * 60e3 && TIEMPOS.indexOf(g.tipo) >= 0){ pon(g.tipo, g.temp); return; }
    } catch (e) {}
    if (navigator.onLine === false || typeof fetch !== 'function') return;
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + Number(lat).toFixed(2) +
      '&longitude=' + Number(lon).toFixed(2) + '&current=weather_code,temperature_2m&timezone=Europe%2FMadrid';
    fetch(url, { mode: 'cors' }).then(function(r){ return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function(d){
        var c = d && d.current;
        if (!c || typeof c.weather_code !== 'number') return;
        var tipo = tiempoDeCodigo(c.weather_code);
        try { sessionStorage.setItem(clave, JSON.stringify({ t: Date.now(), tipo: tipo, temp: c.temperature_2m })); } catch (e) {}
        pon(tipo, c.temperature_2m);
      })
      .catch(function(){ /* sin cobertura o servicio caido: el cielo de la hora */ });
  }
  function horaLocal(minUTC, fecha){
    var d = new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()) + minUTC * 6e4);
    return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Madrid' });
  }
  function rumbo(b){
    var es = ['al norte', 'al nordeste', 'al este', 'al sureste', 'al sur', 'al suroeste', 'al oeste', 'al noroeste'];
    var ek = ['iparraldera', 'ipar-ekialdera', 'ekialdera', 'hego-ekialdera', 'hegoaldera', 'hego-mendebaldera', 'mendebaldera', 'ipar-mendebaldera'];
    return (eu ? ek : es)[Math.round(b / 45) % 8];
  }
  /* La vista de 360 grados desde 200 m por encima de Trabakua. Las imágenes
     cilíndricas usan la misma escala en ambos ejes. Mientras se descargan,
     o si no hay cobertura, sigue el dibujo de las franjas de relieve
     (data/vista-trabakua.json, de scripts/make_vistas.py con un
     modelo de elevacion), en 24 franjas de distancia que se dibujan de la mas
     lejana a la mas cercana, cada vez mas tapadas por la bruma. En alto, el
     doble que en la realidad: a escala, en un movil, el horizonte seria una
     raya. Solo llevan nombre, y se pueden elegir, las cimas que nombran tus
     fichas. Se gira deslizando; las flechas y los nombres eligen monte y la
     vista gira hasta el. */
  var VISTA_ALTO = 2;
  var VISTA_LUZ = {
    dia:   { cerca: [38, 70, 46],   bruma: [190, 205, 215], cresta: 'rgba(255,255,255,.28)' },
    ocaso: { cerca: [42, 34, 48],   bruma: [206, 146, 132], cresta: 'rgba(255,214,170,.30)' },
    noche: { cerca: [10, 14, 24],   bruma: [44, 56, 88],    cresta: 'rgba(170,190,220,.10)' },
    nieve: { cerca: [120, 132, 142], bruma: [226, 231, 236], cresta: 'rgba(255,255,255,.55)' },
    gris:  { cerca: [40, 58, 50],   bruma: [160, 168, 174], cresta: 'rgba(255,255,255,.16)' }
  };
  var VISTA_SIGNOS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-';
  function decodificaFranja(texto, unidad){
    var sale = [], v = 0, i = 0;
    while (i < texto.length){
      var ch = texto.charAt(i);
      if (ch === '!'){ var j = texto.indexOf('.', i); v += +texto.slice(i + 1, j); i = j + 1; }
      else { v += VISTA_SIGNOS.indexOf(ch) - 31; i++; }
      sale.push(v * unidad);
    }
    return sale;
  }
  /* EL VALLE CON EL COLOR DE LA ESTACION (21 dic 2026, pedido por el autor: «el fondo del valle verde o rojo
     otoñal en la parte baja de las cumbres»). Cada monte va del color de su luz en la cresta al de la estacion
     abajo: verde de marzo a septiembre, hayas y helechos de otoño en octubre y noviembre (un tono por franja,
     para que no salga todo igual), y un verde apagado tirando a pardo en invierno. De noche, con la mitad de
     fuerza (mas apagado deja de verse; mas fuerte parece iluminado). Solo colores: ni datos ni servicios nuevos. */
  var VALLE_FUERZA = { dia: 1, gris: 0.9, nieve: 0.5, ocaso: 0.8, noche: 0.62 };
  var VALLE_OTONO = [[196, 58, 20], [206, 128, 26], [60, 122, 38], [170, 36, 20]];
  function colorValle(mes, k){
    if (mes >= 2 && mes <= 8) return [62, 162, 48];
    if (mes === 9 || mes === 10) return VALLE_OTONO[(k * 3) % 4];
    return k % 2 ? [112, 108, 52] : [76, 122, 52];
  }
  function mezclaRgb(a, b, t){ return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function mezcla(a, b, t){
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * t) + ',' + Math.round(a[1] + (b[1] - a[1]) * t) + ',' +
      Math.round(a[2] + (b[2] - a[2]) * t) + ')';
  }
  function montaMonte(caja){
    var url = results.dataset && results.dataset.montes;
    if (!url || typeof fetch !== 'function' || !document.createElement('canvas').getContext) return;
    var base = url.replace(/montes\.json.*$/, '');
    var bloque = document.createElement('div');
    bloque.className = 'monte'; bloque.hidden = true;
    bloque.innerHTML = '<div class="fila-cabecera monte-cabecera"><p class="fila-titulo" role="heading" aria-level="2"></p>' +
      '<span class="monte-sol"></span></div>' +
      '<div class="monte-cielo"><canvas class="monte-paisaje" aria-hidden="true"></canvas><canvas class="monte-marcas"></canvas>' +
      '<label class="monte-estilo" hidden><span aria-hidden="true"></span><select></select></label>' +
      '<span class="monte-aviso" role="status"></span></div>' +
      '<div class="monte-ficha"><div class="monte-fila"><p class="monte-nombre"><b></b> <span></span></p>' +
      '<span class="monte-flechas"><button type="button" class="monte-ant"></button><button type="button" class="monte-sig"></button></span></div>' +
      '<p class="monte-cuenta"></p><ul class="monte-rutas"></ul>' +
      '<button type="button" class="monte-mas" hidden></button></div>';
    bloque.querySelector('.fila-titulo').textContent = eu ? 'Aukeratu mendi bat' : 'Elige un monte';
    var ant = bloque.querySelector('.monte-ant'), sig = bloque.querySelector('.monte-sig');
    ant.textContent = '‹'; sig.textContent = '›';
    ant.setAttribute('aria-label', eu ? 'Aurreko mendia' : 'Monte anterior');
    sig.setAttribute('aria-label', eu ? 'Hurrengo mendia' : 'Monte siguiente');
    caja.appendChild(bloque);
    fetch(url).then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); }).then(function(datos){
      var porSlug = {};
      cards.forEach(function(c){ porSlug[slugDe(c.getAttribute('href'))] = c; });
      var cimas = datos.c.map(function(c){
        return { n: c.n, e: c.e, d: c.d, b: c.b, v: !!c.v,
          rutas: c.r.map(function(s){ return porSlug[s]; }).filter(Boolean) };
      }).filter(function(c){ return c.rutas.length; });
      var porNombre = {};
      cimas.forEach(function(c){ porNombre[c.n] = c; });
      var cielo = bloque.querySelector('.monte-cielo');
      var paisaje = bloque.querySelector('.monte-paisaje'), marcas = bloque.querySelector('.monte-marcas');
      var selector = cielo.querySelector('.monte-estilo'), estilos = selector.querySelector('select');
      var rotulo = selector.querySelector('span'), aviso = cielo.querySelector('.monte-aviso');
      var modos = eu ? { natural: 'Naturala', tarde: 'Ilunabarra', topo: 'Topografikoa' }
                     : { natural: 'Natural', tarde: 'Atardecer', topo: 'Topográfico' };
      estilos.setAttribute('aria-label', eu ? 'Ikuspegiaren estiloa' : 'Estilo del paisaje');
      Object.keys(modos).forEach(function(k){ estilos.add(new Option(modos[k], k)); });
      var imagen = null, modo = '', pendiente = null, quitaAviso;
      /* De dia, despejado o con algunas nubes, la vista natural lleva el cielo
         pintado en la propia imagen (el autor lo prefirio al dibujado). El
         resto del tiempo, el cielo animado. */
      function ficheroDe(tipo){
        if (tipo === 'topo') return 'topo2';
        var t = bloque.dataset.tiempo;
        return tipo === 'natural' && bloque.dataset.fase === 'dia' && (t === 'despejado' || t === 'nubes') ? 'natural-nubes' : tipo;
      }
      function cabeceraPintada(){
        if (imagen && imagen.__fichero === 'natural-nubes')
          bloque.querySelector('.monte-cabecera').style.background = '#4e7fb4';
      }
      bloque.__revisaPaisaje = function(){
        if (pendiente && pendiente.__fichero !== ficheroDe(estilos.value)) cargaPaisaje();
        else cabeceraPintada();
      };
      function cargaPaisaje(){
        // Una sola descarga por elección. Nunca dejar que una respuesta
        // tardía sustituya la vista que se acaba de escoger.
        var tipo = estilos.value;
        var foto = pendiente = new Image();
        foto.__fichero = ficheroDe(tipo);
        selector.setAttribute('aria-busy', 'true');
        rotulo.textContent = modos[tipo];
        aviso.textContent = '';
        foto.onload = function(){
          if (pendiente !== foto) return;
          imagen = foto; modo = tipo;
          selector.removeAttribute('aria-busy');
          if (tipo === 'natural'){
            delete cielo.dataset.fijo;
            if (cielo.__arrancaCielo) cielo.__arrancaCielo();
          } else {
            cielo.dataset.fijo = tipo;
            if (cielo.__paraCielo) cielo.__paraCielo();
          }
          cabeceraPintada();
          dibuja();
        };
        foto.onerror = function(){
          if (pendiente !== foto) return;
          selector.removeAttribute('aria-busy');
          estilos.value = modo;
          rotulo.textContent = modos[modo] || (eu ? 'Marrazkia' : 'Dibujo');
          aviso.textContent = eu ? 'Ezin izan da kargatu' : 'No se pudo cargar';
          clearTimeout(quitaAviso);
          quitaAviso = setTimeout(function(){ aviso.textContent = ''; }, 3000);
        };
        foto.src = 'img/trabakua-360-' + foto.__fichero + '.webp';
      }
      estilos.addEventListener('change', cargaPaisaje);
      function iniciaPaisajes(){
        selector.hidden = false;
        estilos.value = 'natural';
        rotulo.textContent = modos.natural;
        if (!('IntersectionObserver' in window)){ cargaPaisaje(); return; }
        var cerca = new IntersectionObserver(function(entradas){
          if (!entradas[0].isIntersecting) return;
          cerca.disconnect();
          if (!pendiente) cargaPaisaje();
        }, { rootMargin: '200px' });
        cerca.observe(cielo);
      }
      marcas.setAttribute('role', 'img');
      var W = 0, H = 0, PPG = 5.6, s = null, objetivos = [], anim = 0;
      var quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      // La diferencia entre dos rumbos, entre -180 y 180. El % de JavaScript da
      // negativos: con el «(a - b + 540) % 360» de antes, a la segunda vuelta
      // (rumbo acumulado de mas de 540) los nombres y los puntos se iban fuera
      // del cuadro y solo quedaba el relieve. Lo vio el autor el 20-dic-2026.
      function dif(a, b){ return ((((a - b) % 360) + 540) % 360) - 180; }
      function vuelta(r){ return ((r % 360) + 360) % 360; }
      function X(b){ return W / 2 + dif(b, monte.centro) * PPG; }
      var horizonte;
      function Y(a){ return horizonte - a * PPG * (imagen ? 1 : VISTA_ALTO); }
      // 360° en horizontal, de +32° a -40° en vertical. Al cruzar el norte
      // se unen el final y el principio de la misma imagen sin mover las marcas.
      function pintaPaisaje(cx){
        var escala = imagen.naturalWidth / 360, ancho = W / PPG;
        var x = vuelta(monte.centro - ancho / 2), y = 32 - horizonte / PPG;
        var tramo = Math.min(360 - x, ancho), corte = Math.round(tramo * PPG);
        if (corte > 0) cx.drawImage(imagen, x * escala, y * escala, tramo * escala, H / PPG * escala, 0, 0, corte, H);
        if (corte < W) cx.drawImage(imagen, 0, y * escala, (ancho - tramo) * escala, H / PPG * escala, corte, 0, W - corte, H);
      }
      function topeEn(v, rumbo){
        var p = ((rumbo % 360) + 360) % 360 / v.paso, i0 = Math.floor(p) % v.topes.length, i1 = (i0 + 1) % v.topes.length;
        return v.topes[i0] + (v.topes[i1] - v.topes[i0]) * (p - Math.floor(p));
      }
      function marcaDe(c){ return monte.vista && monte.vista.c.filter(function(m){ return m.n === c.n; })[0]; }
      function lienzos(){
        var r = cielo.getBoundingClientRect(), ratio = Math.min(window.devicePixelRatio || 1, 2);
        W = Math.round(r.width); H = Math.round(r.height);
        PPG = Math.max(H / 72, W < 560 ? W / 70 : W / 100);
        [paisaje, marcas].forEach(function(c){
          c.width = Math.round(W * ratio); c.height = Math.round(H * ratio);
          c.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
        });
      }
      // La altura de la vista cambia con el rumbo: la cresta mas alta en 35
      // grados a cada lado, suavizada, queda arriba. Asi ni Oiz se sale ni, hacia
      // el mar, queda medio cuadro de cielo vacio; al girar sube y baja poco a poco.
      function cargaVista(){
        if (!datos.w) return Promise.reject(new Error('sin vista'));
        return fetch(base + datos.w).then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); })
          .then(function(d){
            var f = d.f.map(function(t){ return decodificaFranja(t, d.unidad); }), arriba = [];
            for (var i = 0; i < f[0].length; i++){
              var m = -90;
              for (var k = 0; k < f.length; k++) if (f[k][i] > m) m = f[k][i];
              arriba.push(m);
            }
            var n = arriba.length, ven = Math.round(35 / d.paso), suave = Math.round(15 / d.paso), local = [], topes = [], j;
            for (i = 0; i < n; i++){
              var mm = -90;
              for (j = -ven; j <= ven; j++) mm = Math.max(mm, arriba[(i + j + n) % n]);
              local.push(mm);
            }
            for (i = 0; i < n; i++){
              var suma = 0;
              for (j = -suave; j <= suave; j++) suma += local[(i + j + n) % n];
              topes.push(suma / (2 * suave + 1));
            }
            d.c.forEach(function(c){
              // El modelo de 30 m redondea las cumbres más afiladas.
              c.marca = Math.min(c.a, arriba[Math.round(c.b / d.paso) % n]);
            });
            return { paso: d.paso, f: f, topes: topes, c: d.c, h: d.h };
          });
      }
      function azar(n){ var q = Math.sin(n * 12.9898) * 43758.5453; return q - Math.floor(q); }
      // Bosque de primer plano (lo pidio el autor el 21 dic 2026, sobre una
      // muestra ilustrada): dos franjas de pinos abajo, con claros de prado.
      // Es decorado, no terreno medido. Cada pino va atado a su rumbo, asi que
      // al girar el paisaje se mueve con el y no salta.
      function bosque(cx, capa, luzde, fuerzaValle){
        var alto = capa === 0 ? 34 : 17, cada = capa === 0 ? 0.9 : 0.5, base = H - (capa === 0 ? 26 : 50);
        var oscuro = mezclaRgb(mezclaRgb(luzde.cerca, [10, 30, 20], 0.55 * fuerzaValle), [0, 0, 0], capa === 0 ? 0.45 : 0.2);
        cx.fillStyle = mezcla(oscuro, luzde.bruma, capa === 0 ? 0.05 : 0.28);
        function suelo(r){ return base + Math.sin(r * 0.11 + capa * 2) * 7 + Math.sin(r * 0.37 + capa) * 3; }
        var media = W / 2 / PPG + 4, r0 = monte.centro - media, r1 = monte.centro + media;
        cx.beginPath(); cx.moveTo(-5, H);
        for (var x = -5; x <= W + 5; x += 4) cx.lineTo(x, suelo(monte.centro + (x - W / 2) / PPG));
        cx.lineTo(W + 5, H); cx.closePath();
        for (var j = Math.floor(r0 / cada); j <= Math.ceil(r1 / cada); j++){
          var rumbo = j * cada, semilla = j * 1.31 + capa * 1000;
          if (azar(Math.floor(rumbo / 6) + capa * 77.7) < 0.22 || azar(semilla * 1.7) < 0.08) continue;
          var px = X(rumbo) + (azar(semilla * 3.1) - 0.5) * cada * PPG;
          if (px < -20 || px > W + 20) continue;
          var py = suelo(rumbo) + 2, h = alto * (0.5 + 0.5 * azar(semilla * 5.3)), b = h * 0.24;
          for (var t = 0; t < 3; t++){
            var arriba = py - h * (1 - t * 0.27), abajo = py - h * (0.52 - t * 0.26), ancho = b * (0.55 + t * 0.3);
            cx.moveTo(px, arriba); cx.lineTo(px + ancho, abajo); cx.lineTo(px - ancho, abajo); cx.closePath();
          }
          cx.rect(px - 0.7, py - h * 0.1, 1.4, h * 0.1 + 3);
        }
        cx.fill();
      }
      function pintaFranjas(cx, v, luzde, gris, nieve, fase){
        var n = v.f.length, cols = v.f[0].length, paso = v.paso;
        var bruma = gris ? 0.95 : 0.85;
        var mes = new Date().getMonth(), fuerzaValle = VALLE_FUERZA[nieve ? 'nieve' : gris && fase === 'dia' ? 'gris' : fase] || 1;
        for (var k = n - 1; k >= 0; k--){
          var fila = v.f[k], t = k / (n - 1);
          cx.beginPath(); cx.moveTo(0, H);
          for (var x = 0; x <= W; x += 1){
            var az = (((monte.centro + (x - W / 2) / PPG) % 360) + 360) % 360, p = az / paso;
            var i0 = Math.floor(p) % cols, i1 = (i0 + 1) % cols, fr = p - Math.floor(p);
            cx.lineTo(x, Y(fila[i0] + (fila[i1] - fila[i0]) * fr));
          }
          cx.lineTo(W, H); cx.closePath();
          // de la cresta (el color de la luz) a la parte baja (el de la estacion), en 65 px bajo la cumbre
          var tope = H;
          for (var xx = 0; xx <= W; xx += 8){
            var az2 = (((monte.centro + (xx - W / 2) / PPG) % 360) + 360) % 360;
            tope = Math.min(tope, Y(fila[Math.floor(az2 / paso) % cols]));
          }
          var lejos = bruma * Math.pow(t, 0.8);
          var valle = mezclaRgb(mezclaRgb(luzde.cerca, colorValle(mes, k), fuerzaValle), luzde.cerca, Math.min(1, t * 1.1));
          var ladera = cx.createLinearGradient(0, tope, 0, Math.min(H, tope + 65));
          ladera.addColorStop(0, mezcla(luzde.cerca, luzde.bruma, lejos));
          ladera.addColorStop(1, mezcla(valle, luzde.bruma, lejos));
          cx.fillStyle = ladera;
          cx.fill();
          // la cresta, marcada en las lejanas y apenas en las de cerca
          cx.globalAlpha = 0.35 + 0.65 * t;
          cx.strokeStyle = luzde.cresta; cx.lineWidth = 1; cx.stroke();
          cx.globalAlpha = 1;
        }
        bosque(cx, 1, luzde, fuerzaValle); bosque(cx, 0, luzde, fuerzaValle);
      }
      function dibuja(){
        if (!W || !H || !monte) return;
        var cx = paisaje.getContext('2d'), mx = marcas.getContext('2d');
        cx.clearRect(0, 0, W, H); mx.clearRect(0, 0, W, H);
        var v = monte.vista;
        var tiempo = bloque.dataset.tiempo || '', fase = bloque.dataset.fase || 'dia';
        var nieve = tiempo === 'nieve', gris = /^(cubierto|llovizna|lluvia|tormenta|niebla)$/.test(tiempo);
        var luzde = VISTA_LUZ[nieve ? 'nieve' : gris && fase === 'dia' ? 'gris' : fase];
        objetivos = [];
        if (v){
          var topeLocal = topeEn(v, monte.centro);
          horizonte = imagen ? Math.min(32 * PPG, Math.max(H - 40 * PPG, 99 + topeLocal * PPG))
                            : 88 + topeLocal * PPG * VISTA_ALTO;
          // el sol, a su altura de verdad: al ponerse se esconde tras las crestas
          if (!cielo.dataset.fijo && s && s.alt > -2 && !gris && !nieve){
            var sx = X(s.az), sy = Math.max(46, Y(s.alt));
            if (sx > -60 && sx < W + 60){
              var halo = cx.createRadialGradient(sx, sy, 2, sx, sy, 55);
              halo.addColorStop(0, 'rgba(255,240,200,.9)'); halo.addColorStop(0.25, 'rgba(253,230,138,.35)'); halo.addColorStop(1, 'rgba(253,230,138,0)');
              cx.fillStyle = halo; cx.fillRect(sx - 60, sy - 60, 120, 120);
              cx.fillStyle = '#fff7d6'; cx.beginPath(); cx.arc(sx, sy, 8, 0, Math.PI * 2); cx.fill();
            }
          }
          if (imagen) pintaPaisaje(cx);
          else pintaFranjas(cx, v, luzde, gris, nieve, fase);
          // Las cimas de las fichas: primero los puntos; despues, en cuatro
          // alturas, los nombres que caben sin pisarse (la elegida y luego las
          // mas altas): el resto se queda en punto, que tambien se toca.
          var sel = monte.elegida;
          var lista = v.c.filter(function(m){ var c = porNombre[m.n]; return c && c.v; })
            .sort(function(a, b){ return (porNombre[b.n] === sel) - (porNombre[a.n] === sel) || porNombre[b.n].e - porNombre[a.n].e; });
          var puntos = [];
          lista.forEach(function(m){
            var c = porNombre[m.n], x = X(m.b), y = Y(imagen ? m.marca : m.a);
            if (x < 6 || x > W - 6) return;
            mx.beginPath(); mx.arc(x, y, c === sel ? 4.5 : 2.5, 0, Math.PI * 2);
            if (m.o){ mx.strokeStyle = c === sel ? '#fde68a' : 'rgba(255,255,255,.55)'; mx.lineWidth = 1.2; mx.stroke(); }
            else {
              mx.fillStyle = c.off ? 'rgba(255,255,255,.35)' : c === sel ? '#fde68a' : '#fff';
              mx.fill();
              if (!c.off){ mx.strokeStyle = 'rgba(7,19,32,.8)'; mx.lineWidth = 1; mx.stroke(); }
            }
            if (!c.off) puntos.push({ x: x, y: y, arriba: y - 10, ancho: 16, alto: 0, c: c });
          });
          mx.textAlign = 'center';
          lista.forEach(function(m){
            var c = porNombre[m.n], x = X(m.b), y = Y(imagen ? m.marca : m.a), elegida = c === sel;
            if (c.off || (m.o && !elegida)) return;
            mx.font = elegida ? '700 13px Karla,sans-serif' : '700 11px Karla,sans-serif';
            var texto = m.n + (m.o ? (eu ? ' (ezkutuan)' : ' (no se ve)') : ' ' +
              String(Math.round(m.d * (m.d < 10 ? 10 : 1)) / (m.d < 10 ? 10 : 1)).replace('.', ',') + ' km');
            var ancho = mx.measureText(texto).width + 12, alto = elegida ? 22 : 18;
            if (x < ancho / 2 + 3 || x > W - ancho / 2 - 3) return;
            var sitio = [38, 60, 82, 104].filter(function(arriba){
              if (arriba + alto > y - 6) return false;
              return !objetivos.some(function(o){
                return (Math.abs(o.x - x) < (ancho + o.ancho) / 2 + 4 && Math.abs(o.arriba - arriba) < Math.max(alto, o.alto)) ||
                  (o.arriba < arriba && Math.abs(o.x - x) < ancho / 2 + 2) ||
                  (arriba < o.arriba && Math.abs(x - o.x) < o.ancho / 2 + 2);
              });
            })[0];
            if (sitio === undefined) return;
            mx.fillStyle = elegida ? 'rgba(9,25,40,.92)' : 'rgba(9,25,40,.8)';
            mx.beginPath();
            if (mx.roundRect) mx.roundRect(x - ancho / 2, sitio, ancho, alto, 10); else mx.rect(x - ancho / 2, sitio, ancho, alto);
            mx.fill();
            if (elegida){ mx.strokeStyle = '#fde68a'; mx.lineWidth = 1; mx.stroke(); }
            mx.fillStyle = elegida ? '#fde68a' : '#fff';
            mx.fillText(texto, x, sitio + alto - (elegida ? 7 : 5));
            mx.fillStyle = elegida ? '#fde68a' : 'rgba(255,255,255,.7)';
            mx.fillRect(x - (elegida ? 1 : 0.5), sitio + alto, elegida ? 2 : 1, Math.max(0, y - sitio - alto - 5));
            objetivos.push({ x: x, y: y, arriba: sitio, ancho: ancho, alto: alto, c: c });
          });
          objetivos = objetivos.concat(puntos);
          // donde estas
          mx.textAlign = 'left'; mx.font = '700 12px Karla,sans-serif';
          var aqui = eu ? 'Trabakuatik 200 m gora' : '200 m sobre Trabakua';
          mx.fillStyle = 'rgba(9,25,40,.6)';
          mx.fillRect(0, H - 24, mx.measureText(aqui).width + 20, 24);
          mx.fillStyle = '#fde68a'; mx.fillText(aqui, 10, H - 8);
        }
        // la brujula de arriba
        mx.fillStyle = 'rgba(9,25,40,.55)'; mx.fillRect(0, 0, W, 32);
        mx.textAlign = 'center';
        var card = eu ? ['I', 'E', 'H', 'M'] : ['N', 'E', 'S', 'O'];
        for (var d0 = Math.floor(monte.centro - W / 2 / PPG) - 1; d0 <= monte.centro + W / 2 / PPG + 1; d0++){
          var gx = X(d0), gd = ((d0 % 360) + 360) % 360;
          mx.fillStyle = 'rgba(255,255,255,.7)';
          mx.fillRect(Math.round(gx), 0, 1, gd % 10 === 0 ? 10 : gd % 5 === 0 ? 6 : 3);
          if (gd % 10 === 0 && gx > 15 && gx < W - 15 && Math.abs(gx - W / 2) > 80){
            mx.fillStyle = gd % 90 === 0 ? '#fff' : 'rgba(255,255,255,.62)';
            mx.font = gd % 90 === 0 ? '800 13px Karla,sans-serif' : '600 11px "IBM Plex Mono",monospace';
            mx.fillText(gd % 90 === 0 ? card[gd / 90] : gd + '°', gx, 25);
          }
        }
        var rc = ((Math.round(monte.centro) % 360) + 360) % 360;
        mx.fillStyle = '#fde68a'; mx.fillRect(W / 2 - 1, 0, 2, 12);
        mx.font = '700 12px "IBM Plex Mono",monospace';
        mx.fillText(rc + '° ' + rumbo(rc).replace(/^(al?|alla) /, '').replace(/ra$/, ''), W / 2, 26);
      }
      function gira(hacia){
        if (anim) cancelAnimationFrame(anim);
        var desde = monte.centro, salto = dif(hacia, desde), t0 = 0;
        if (quieto || !W || Math.abs(salto) < 0.5){ monte.centro = hacia; dibuja(); return; }
        function paso(ts){
          if (!t0) t0 = ts;
          var p = Math.min(1, (ts - t0) / 420), e = 1 - Math.pow(1 - p, 3);
          monte.centro = vuelta(desde + salto * e);
          dibuja();
          anim = p < 1 ? requestAnimationFrame(paso) : 0;
        }
        anim = requestAnimationFrame(paso);
      }
      function vecina(n){
        var lista = cimas.filter(function(c){ return c.v && !c.off; }).sort(function(a, b){ return a.b - b.b; });
        if (!lista.length) return null;
        var i = lista.indexOf(monte.elegida);
        if (i < 0) return lista[0];
        return lista[(i + n + lista.length) % lista.length];
      }
      // Gira la vista hasta la cima elegida.
      function mira(c){
        var m = marcaDe(c);
        if (monte.vista) gira(m ? m.b : c.b);
        else monte.centro = c.b;
      }
      /* La luz (dia, ocaso, noche), el sol y el tiempo. Se vuelven a
         calcular al volver a la pagina y cada 10 minutos: si no, una pagina
         abierta al atardecer seguia en atardecer de noche. */
      function textoSol(){
        if (!s) return;
        var ahora = new Date(), minAhora = ahora.getUTCHours() * 60 + ahora.getUTCMinutes(), cercana = null;
        (monte.vista ? monte.vista.c : []).forEach(function(m){
          var c = porNombre[m.n], db = Math.abs(dif(m.b, s.azPuesta));
          if (c && c.v && !m.o && db < 8 && (!cercana || db < cercana.db)) cercana = { n: m.n, db: db };
        });
        var texto;
        if (minAhora > s.pone + 40 || minAhora < s.sale - 30)
          texto = (eu ? 'Egunsentia: ' : 'Amanece a las ') + horaLocal(s.sale + (minAhora > s.pone ? 1440 : 0), ahora);
        else texto = (eu ? 'Eguzkia ' + horaLocal(s.pone, ahora) + 'etan sartzen da' : 'El sol se pone a las ' + horaLocal(s.pone, ahora)) +
          (cercana ? (eu ? ', ' + cercana.n + ' atzean' : ' tras ' + cercana.n) : '');
        bloque.querySelector('.monte-sol').textContent = texto;
      }
      function luz(){
        var ahora = new Date();
        s = sol(ahora, datos.lat, datos.lon);
        var minAhora = ahora.getUTCHours() * 60 + ahora.getUTCMinutes();
        var fase = (minAhora < s.sale - 30 || minAhora > s.pone + 40) ? 'noche'
          : (minAhora > s.pone - 75 || minAhora < s.sale + 45) ? 'ocaso' : 'dia';
        var cambia = bloque.dataset.fase && bloque.dataset.fase !== fase;
        cielo.dataset.fase = fase;
        bloque.dataset.fase = fase;
        textoSol();
        if (cambia && bloque.dataset.tiempo){
          try { cieloAnimado(bloque, bloque.dataset.tiempo); } catch (e) {}
        }
        cieloConTiempo(bloque, datos.lat, datos.lon);
        if (bloque.__revisaPaisaje) bloque.__revisaPaisaje();
        dibuja();
      }
      monte = { bloque: bloque, cimas: cimas, elegida: null, abierta: false, centro: 0, vista: null, dibuja: dibuja, mira: mira };
      marcas.setAttribute('aria-label', eu ? 'Trabakuatik 200 m gorago ikusten diren mendiak' : 'Los montes que se ven desde 200 m sobre Trabakua');
      bloque.__repinta = dibuja;
      lienzos();
      if ('ResizeObserver' in window) new ResizeObserver(function(){ lienzos(); dibuja(); }).observe(cielo);
      else window.addEventListener('resize', function(){ lienzos(); dibuja(); });
      luz();
      var ultimaLuz = Date.now();
      function refresca(){
        if (document.hidden || !bloque.isConnected || Date.now() - ultimaLuz < 60e3) return;
        ultimaLuz = Date.now();
        luz();
      }
      document.addEventListener('visibilitychange', refresca);
      window.addEventListener('pageshow', refresca);
      setInterval(refresca, 10 * 60e3);
      // Deslizar gira la vista; tocar un nombre o un punto elige esa cima y la
      // vista gira hasta ella; las flechas pasan al monte de al lado.
      var abajo = null;
      cielo.addEventListener('pointerdown', function(ev){
        if (selector.contains(ev.target)) return;
        abajo = { x: ev.clientX, y: ev.clientY, centro: monte.centro, movido: false };
        if (anim){ cancelAnimationFrame(anim); anim = 0; }
      });
      cielo.addEventListener('pointermove', function(ev){
        if (!abajo) return;
        var dx = ev.clientX - abajo.x, dy = ev.clientY - abajo.y;
        if (!abajo.movido && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)){
          abajo.movido = true;
          try { cielo.setPointerCapture(ev.pointerId); } catch (e) {}
        }
        if (abajo.movido){ monte.centro = vuelta(abajo.centro - dx / PPG); dibuja(); }
      });
      cielo.addEventListener('pointercancel', function(){ abajo = null; });
      cielo.addEventListener('pointerup', function(ev){
        if (!abajo) return;
        var movido = abajo.movido;
        abajo = null;
        if (movido) return;
        var r = cielo.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top, mejor = null, dmin = Infinity;
        objetivos.forEach(function(o){
          var dentro = Math.abs(px - o.x) < o.ancho / 2 + 6 && py > o.arriba - 8 && py < o.y + 14;
          var dd = Math.abs(px - o.x);
          if (dentro && dd < dmin){ dmin = dd; mejor = o.c; }
        });
        if (mejor){ monte.abierta = false; eligeMonte(mejor); }
      });
      ant.addEventListener('click', function(){ monte.abierta = false; eligeMonte(vecina(-1)); });
      sig.addEventListener('click', function(){ monte.abierta = false; eligeMonte(vecina(1)); });
      bloque.querySelector('.monte-mas').addEventListener('click', function(){ monte.abierta = true; eligeMonte(monte.elegida, true); });
      pintaMonte();
      var alta = cimas.filter(function(c){ return c.v && !c.off; }).sort(function(a, b){ return b.e - a.e; })[0];
      eligeMonte(alta);
      cargaVista().then(function(v){
        monte.vista = v;
        iniciaPaisajes();
        if (monte.elegida){ var m = marcaDe(monte.elegida); monte.centro = m ? m.b : monte.elegida.b; }
        textoSol();
        dibuja();
      }).catch(function(){ /* sin la vista: el cielo y la ficha siguen */ });
    }).catch(function(){ /* sin las vistas, la portada sigue igual */ });
  }
  function eligeMonte(c, mismo){
    if (!monte || !c) return;
    var nueva = monte.elegida !== c;
    monte.elegida = c;
    if (nueva && !mismo) monte.mira(c);
    else monte.dibuja();
    var f = monte.bloque;
    f.querySelector('.monte-nombre b').textContent = c.n;
    f.querySelector('.monte-nombre span').textContent = String(c.e) + ' m · ' +
      String(c.d).replace('.', ',') + ' km ' + rumbo(c.b);
    var vis = c.rutas.filter(function(card){ return !card.classList.contains('is-hidden'); })
      .sort(function(a, b){ return +a.dataset.distanceKm - +b.dataset.distanceKm; });
    f.querySelector('.monte-cuenta').textContent = eu
      ? vis.length + ' ibilbidek igotzen dute' : (vis.length === 1 ? 'Una ruta sube' : vis.length + ' rutas suben');
    var ul = f.querySelector('.monte-rutas');
    ul.textContent = '';
    var tope = monte.abierta ? vis.length : 4;
    vis.slice(0, tope).forEach(function(card){
      var li = document.createElement('li'), a = document.createElement('a');
      a.href = card.getAttribute('href');
      a.className = 'monte-ruta';
      a.dataset.difficulty = card.dataset.difficulty;
      a.dataset.act = card.dataset.activity.split(',')[0] === 'bici' ? 'bici' : 'pie';
      var nm = document.createElement('span'); nm.className = 'monte-ruta-nombre';
      nm.textContent = card.querySelector('.route-card-name').textContent.trim();
      var dt = document.createElement('span'); dt.className = 'monte-ruta-datos';
      dt.textContent = card.querySelector('.route-card-stats').textContent.trim();
      var pas = document.createElement('span'); pas.className = 'fila-esfuerzo';
      pas.textContent = nombresEsfuerzo[card.dataset.difficulty] || '';
      a.appendChild(nm); a.appendChild(dt); a.appendChild(pas);
      li.appendChild(a); ul.appendChild(li);
    });
    var mas = f.querySelector('.monte-mas');
    mas.hidden = vis.length <= tope;
    mas.textContent = eu ? 'Guztiak ikusi (' + vis.length + ') ↓' : 'Ver las ' + vis.length + ' ↓';
  }
  function pintaMonte(){
    if (!monte) return;
    var hay = 0;
    monte.cimas.forEach(function(c){
      var n = c.rutas.filter(function(card){ return !card.classList.contains('is-hidden'); }).length;
      c.off = !n;
      if (n && c.v) hay++;
    });
    monte.bloque.hidden = !hay;
    var e = monte.elegida;
    if (e && e.off){
      var otra = monte.cimas.filter(function(c){ return c.v && !c.off; })
        .sort(function(a, b){ return b.e - a.e; })[0];
      if (otra) eligeMonte(otra);
    } else if (e) eligeMonte(e, true);
    monte.dibuja();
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
    ['senderismo', 'bici'].forEach(function(act){
      var cab = document.createElement('div');
      cab.className = 'fila-cabecera';
      var titulo = document.createElement('p');
      titulo.className = 'fila-titulo';
      titulo.setAttribute('role', 'heading'); titulo.setAttribute('aria-level', '2');
      titulo.innerHTML = '<span class="fila-nombre"></span> <span class="fila-cuenta"></span>';
      titulo.querySelector('.fila-nombre').textContent = etiquetaActividad(act);
      titulo.querySelector('.fila-nombre').classList.add(act === 'bici' ? 'fila-bici' : 'fila-pie');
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
    // Debajo de las dos filas: primero las rutas (22 dic 2026).
    montaMonte(caja);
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
    pintaMonte();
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
