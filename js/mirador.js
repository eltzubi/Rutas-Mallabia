/* El relieve de Trabakua. Se monta una sola vez cuando hacen falta las filas
   móviles o cuando se abre el enlace directo. No se piden datos del mapa. */
(function () {
  'use strict';
  window.Trabakua360 = function (grid, cards, nombresEsfuerzo, eu) {
    const bloque = document.createElement('section');
    bloque.className = 'monte';
    bloque.id = 'mirador';
    bloque.hidden = true;
    grid.before(bloque);
    const t = (es, eus) => (eu ? eus : es);
    const $ = (id) => document.getElementById('tr-' + id);
    const names = eu
      ? { natural: 'Naturala', tarde: 'Ilunabarra', topo: 'Topografikoa' }
      : { natural: 'Natural', tarde: 'Atardecer', topo: 'Topográfico' };
    const dibujos = {
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/>',
      mount: '<path d="M1.5 20 8 8l3 5L15 5l7.5 15zM8 20l5-10 2.5 2 2-2"/>',
      down: '<path d="m6 9 6 6 6-6"/>',
      left: '<path d="m14.5 6-6 6 6 6"/>',
      right: '<path d="m9.5 6 6 6-6 6"/>',
      minus: '<path d="M5 12h14"/>',
      plus: '<path d="M5 12h14M12 5v14"/>',
      eye: '<path d="M2 12Q12 -4 22 12 12 28 2 12Z"/><circle cx="12" cy="12" r="3.1"/>',
      noeye: '<path d="M3 3l18 18M6 7q-2.5 2-4 5 6 10 14 7m-6-14q7-2 12 7l-2.5 3.5M9 10a3.1 3.1 0 0 0 4 5"/>',
      expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/>',
      exit: '<path d="M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5"/>',
      external: '<path d="M6 18 18 6m-10 0h10v10"/>',
      move: '<path d="M2 12h20m-16-4-4 4 4 4m12-8 4 4-4 4"/>',
      route:
        '<circle cx="5" cy="17.5" r="2.5"/><circle cx="19" cy="6.5" r="2.5"/><path d="M8 17.5h9a2.75 2.75 0 1 0 0-5.5H7a2.75 2.75 0 0 1 0-5.5h9"/>',
      close: '<path d="m6 6 12 12M6 18 18 6"/>'
    };
    const icon = (n) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + dibujos[n] + '</svg>';
    const mar = t('Cantábrico', 'Kantauri');
    const elegir = t('Elige un monte', 'Aukeratu mendi bat');
    const buscar = t('Buscar por nombre', 'Bilatu izenaren arabera');
    const abrir = t('Ampliar a pantalla completa', 'Ikusi pantaila osoan');
    const cerrar = t('Cerrar', 'Itxi');
    const ocultar = t('Ocultar nombres', 'Ezkutatu izenak');
    const rutaImg = 'img/mirador/';
    const botonCerrar = `<button class="round close" aria-label="${cerrar}">${icon('close')}</button>`;
    const muestra = (attr, key, label, file) =>
      `<button class="tile" data-${attr}="${key}"><img alt="" loading="lazy" src="${rutaImg}mini-${file}.jpg">${label}</button>`;
    const portadas = Object.keys(names)
      .map((k) => muestra('mode', k, names[k], k))
      .join('');
    const atajos =
      muestra('target', mar, mar, 'mar') +
      muestra('target', 'Anboto', 'Anboto', 'anboto') +
      muestra('target', 'Oiz', 'Oiz', 'oiz');
    let listado = false,
      refresca,
      anclado = false;
    function actualiza(mostrar) {
      listado = mostrar;
      if (refresca) refresca();
      if (location.hash !== '#mirador') anclado = false;
      if (!anclado && listado && !bloque.hidden && location.hash === '#mirador') {
        anclado = true;
        requestAnimationFrame(() => bloque.scrollIntoView({ block: 'center', behavior: 'instant' }));
      }
    }
    const json = (url) =>
      fetch(url).then((r) => {
        if (!r.ok) throw Error(r.status);
        return r.json();
      });
    Promise.all([json(grid.dataset.montes), json(grid.dataset.mirador)])
      .then(([datos, modelo]) => {
        const porSlug = new Map(
          cards.map((c) => [
            c
              .getAttribute('href')
              .split('/')
              .pop()
              .split('?')[0]
              .replace(/(?:\.eu)?\.html$/, ''),
            c
          ])
        );
        const peaks = datos.c
          .filter((c) => modelo.cimas[c.n])
          .map((c) => ({
            ...c,
            ...modelo.cimas[c.n],
            rutas: c.r.map((k) => porSlug.get(k)).filter(Boolean)
          }))
          .filter((p) => p.rutas.length)
          .sort((a, b) => a.b - b.b);
        if (!peaks.length) return;
        peaks.push({
          n: mar,
          e: 0,
          b: 29.8,
          rutas: [],
          sea: true,
          alto: [-0.98, false],
          cerca: [-0.81, false]
        });
        bloque.innerHTML = `
    <div class="monte-cabecera">
     <div class="cab">
      <svg class="symbol" viewBox="0 0 39 32" aria-hidden="true"><path d="M1 27 12 8l5 8L24 4l14 23H1Z"/><path d="m11 27 8-14 3 3 3-4 4 3 1-1M7 17l4 2 3-4"/></svg>
      <h2>Trabakua <b>360°</b></h2>
      <button id="tr-info" aria-label="${t('Cómo usar el mirador y fuentes', 'Begiratokiaren erabilera eta iturriak')}" class="round">${icon('info')}</button>
     </div>
     <span class="monte-sol"></span>
    </div>
    <div id="tr-panel">
      <div id="tr-scene" class="monte-cielo" role="group" aria-label="${t('Panorámica de 360 grados. Arrastra para girar o usa las flechas. Amplía con dos dedos o con la tecla más.', '360 graduko ikuspegia. Arrastatu edo erabili geziak biratzeko. Handitu bi hatzekin edo gehi teklarekin.')}" tabindex="0">
       <canvas id="tr-view" aria-hidden="true"></canvas><div class="shading"></div>
       <canvas id="tr-tape" aria-hidden="true"></canvas><div id="tr-tags"></div>
       <div class="peek">
        <button id="tr-settings" aria-haspopup="dialog">${icon('mount')}<span id="tr-mode">${names.natural}</span><span id="tr-altitude">+200 m</span>${icon('down').replace('<svg', '<svg class="down"')}</button>
        <div class="zoomers">
         <button id="tr-minus" aria-label="${t('Alejar', 'Urrundu')}">${icon('minus')}</button>
         <button id="tr-reset" aria-label="${t('Restablecer el zoom', 'Itzuli hasierako zoomera')}">1×</button>
         <button id="tr-plus" aria-label="${t('Acercar', 'Hurbildu')}">${icon('plus')}</button>
        </div>
        <button id="tr-eye" class="round" aria-label="${ocultar}" aria-pressed="true">${icon('eye')}</button>
        <button id="tr-expand" class="round" aria-label="${abrir}">${icon('expand')}</button>
       </div>
       <div id="tr-zoomToast" role="status"></div>
      </div>
      <div class="detail">
       <button id="tr-pick" aria-haspopup="dialog">
        <span class="fila"><span id="tr-name"></span>${icon('down')}</span>
        <span id="tr-facts"></span>
        <span id="tr-occ" hidden>${t('Tras otra ladera', 'Beste mendi baten atzean')}</span>
       </button>
       <button class="round" id="tr-prev" aria-label="${t('Monte anterior', 'Aurreko mendia')}">${icon('left')}</button>
       <button class="round" id="tr-next" aria-label="${t('Monte siguiente', 'Hurrengo mendia')}">${icon('right')}</button>
      </div>
      <details id="tr-routes"><summary>${icon('route')}<span id="tr-count"></span>${icon('down')}</summary><ul id="tr-links" class="monte-rutas"></ul></details>
    </div>
    <div class="infoBar">${icon('move')}<span>${t('Arrastra para girar · Doble toque para ampliar', 'Arrastatu biratzeko · Sakatu bitan handitzeko')}</span></div>`;
        const dialogs = document.createElement('div');
        dialogs.innerHTML = `
    <dialog class="tr-full" id="tr-full" aria-label="Trabakua 360°"></dialog>
    <dialog class="tr-dialog" id="tr-options" aria-labelledby="tr-optitle">
     <div class="layout"><h2 id="tr-optitle">${t('Vista del paisaje', 'Paisaiaren ikuspegia')}</h2>${botonCerrar}</div>
     <div class="styles">${portadas}</div>
     <h3>${t('Altura sobre el puerto de Trabakua', 'Altuera Trabakua mendatetik gora')}</h3>
     <div class="settings"><button data-high="cerca">+80 m</button><button data-high="alto">+200 m</button></div>
    </dialog>
    <dialog class="tr-dialog" id="tr-chooser" aria-labelledby="tr-chtitle">
     <div class="layout"><h2 id="tr-chtitle">${elegir}</h2>${botonCerrar}</div>
     <div class="shortcuts">${atajos}</div>
     <input type="search" autocapitalize="off" autocomplete="off" id="tr-search" placeholder="${buscar}" aria-label="${buscar}">
     <div id="tr-results"></div>
    </dialog>
    <dialog class="tr-dialog" id="tr-method" aria-labelledby="tr-infotitle">
     <div class="layout"><h2 id="tr-infotitle">${t('Mirador de Trabakua', 'Trabakuako begiratokia')}</h2>${botonCerrar}</div>
     <p>${t('Gira con un dedo y separa dos dedos para acercarte. Toca dos veces para cambiar el zoom. Con el botón del ojo puedes ocultar los nombres.', 'Mugitu hatz bat biratzeko eta bereizi bi hatz hurbiltzeko. Sakatu bitan zooma aldatzeko. Begiaren botoiarekin izenak ezkuta ditzakezu.')}</p>
     <p>${t('Toca una cima para centrarla. Pulsa su nombre debajo del paisaje para buscar otro monte. Las flechas recorren todas las cimas. Un círculo hueco indica que otra ladera tapa la cima. La distancia se mide en línea recta desde el puerto.', 'Sakatu tontorra erdian jartzeko. Beste mendi bat bilatzeko, sakatu paisaiaren azpian dagoen izena. Geziekin tontor guztietatik pasa zaitezke. Zirkulu hutsa agertzen bada, beste mendi batek ezkutatzen du tontorra. Distantzia mendatetik neurtzen da, lerro zuzenean.')}</p>
     <p>${t('Cambia la altura en el botón de la vista. A 80 m, una ladera oculta Akarregi. A 200 m se asoma de nuevo. El modo topográfico marca curvas cada 25 m.', 'Aldatu altuera ikuspegiaren botoian. 80 metrora beste mendi batek Akarregi ezkutatzen du. 200 metrora berriz ikusten da. Ikuspegi topografikoan sestra-kurbak 25 metrotik behin ageri dira.')}</p>
     <p>${t('Es una simulación del relieve. La visibilidad estimada no tiene en cuenta árboles, edificios ni el tiempo que hace.', 'Erliebearen simulazioa da. Ikuspena kalkulatzeko ez dira kontuan hartu zuhaitzak, eraikinak eta eguraldia.')}</p>
     <div class="fuentes">MDT05 · MDT25 PNOA-LiDAR © IGN / SCN (CC BY 4.0). geoEuskadi 2025 · Eusko Jaurlaritza / Gobierno Vasco. © OpenStreetMap. <a href="${eu ? 'aviso-legal.eu.html' : 'aviso-legal.html'}">${t('Fuentes y aviso legal', 'Iturriak eta lege-oharra')}</a></div>
    </dialog>`;
        document.body.append(dialogs);
        const target = normalize(new URLSearchParams(location.search).get('monte') || '');
        const peakNames = (p) => [p.n, ...(p.alias || [])];
        const scene = $('scene'),
          tags = $('tags'),
          initial =
            (target && peaks.find((p) => peakNames(p).some((n) => normalize(n) === target))) ||
            peaks.find((p) => p.n === 'Mendibil') ||
            peaks[0];
        const limit = (v, lo, hi) => Math.max(lo, Math.min(v, hi)),
          wrap = (v) => ((v % 360) + 360) % 360,
          delta = (a, b) => wrap(a - b + 180) - 180;
        const dir = (a) =>
          (eu ? ['I', 'IE', 'E', 'HE', 'H', 'HM', 'M', 'IM'] : ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'])[
            Math.round(wrap(a) / 45) % 8
          ];
        const degrees = (a) => (Math.round(a) % 360) + '° ' + dir(a);
        const distance = (p) => p.d.toFixed(1).replace('.', ',') + ' km';
        const preferred = [
          'Mendibil',
          'Kalamua',
          'Akarregi',
          'Anboto',
          'Oiz',
          'Urko',
          'Aketegi',
          'Zengotitagane',
          'Urregarai',
          'Intxorta',
          'Egoarbitza',
          'Santamañazar',
          'Urkiolamendi',
          'Zapola',
          'Astarloko Atxa',
          'Osmagain',
          mar
        ];
        let mode = 'natural',
          height = 'alto',
          selected = initial,
          center = initial.b,
          zoom = 1,
          show = true,
          wide = false,
          px = 0,
          w = 0,
          h = 0,
          ratio = 1,
          view,
          tape,
          frame = 0,
          anim = 0;
        let images,
          request = 0,
          dragged = false,
          ended = 0,
          zoomTimer,
          s;
        const hidden = (p) => p[height][1];
        const heading = () => peaks.filter((p) => !p.off && !p.sea);
        // Una muestra por columna del panorama. La cota angular se guarda en
        // medios píxeles para recortar las crestas con el cielo de la hora.
        const ridge = {};
        for (const key of ['alto', 'cerca']) {
          const arr = modelo.perfil[key];
          ridge[key] = Array.from(
            { length: 360 },
            (_, i) => Math.max(...arr.slice(i * 26, i * 26 + 26)) / 52
          );
        }
        function getImage(file) {
          return new Promise((ok, fail) => {
            const img = new Image();
            img.onload = () => ok(img);
            img.onerror = fail;
            img.src = rutaImg + file + '.webp';
          });
        }
        function menu() {
          $('mode').textContent = names[mode];
          const altitude = height === 'alto' ? '+200 m' : '+80 m';
          $('altitude').textContent = altitude;
          $('settings').setAttribute(
            'aria-label',
            t('Cambiar vista. ', 'Aldatu ikuspegia. ') + names[mode] + ', ' + altitude
          );
          dialogs
            .querySelectorAll('[data-mode]')
            .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
          dialogs
            .querySelectorAll('[data-high]')
            .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.high === height)));
        }
        // Los cuatro cuadrantes se sustituyen juntos. Una respuesta tardía o
        // un corte de cobertura nunca debe borrar la última vista completa.
        async function load(style, level) {
          const id = ++request;
          $('settings').setAttribute('aria-busy', 'true');
          try {
            const fresh = await Promise.all([0, 1, 2, 3].map((i) => getImage(level + '-' + style + i)));
            if (id !== request) return;
            images = fresh;
            mode = style;
            height = level;
            peaks.forEach(marker);
            menu();
            weatherLayers();
            textoSol();
            panel();
            update();
          } catch (e) {
            if (id === request)
              flash(t('No se pudo cargar la vista', 'Ezin izan da ikuspegia kargatu'), 3100);
          } finally {
            if (id === request) $('settings').removeAttribute('aria-busy');
          }
        }
        function begin() {
          getImage('avance')
            .then((preview) => {
              if (!images) {
                images = [preview];
                update();
              }
            })
            .catch(() => {
              /* Se mantiene el perfil de las cumbres. */
            });
          load(mode, height);
        }
        function panel() {
          const p = selected;
          $('name').textContent = p ? p.n : elegir;
          $('name').classList.toggle('long', !!p && p.n.length >= 14);
          $('facts').textContent = p
            ? p.sea
              ? t('Horizonte', 'Zerumuga') + ' · ' + degrees(p.b)
              : p.e + ' m · ' + distance(p) + ' · ' + degrees(p.b)
            : t('Sin cimas en el centro', 'Ez dago tontorrik erdian');
          $('occ').hidden = !(p && hidden(p));
          $('pick').setAttribute(
            'aria-label',
            elegir +
              '. ' +
              $('name').textContent +
              '. ' +
              $('facts').textContent +
              (p && hidden(p) ? '. ' + $('occ').textContent : '')
          );
          const vis = p ? p.activas : [];
          $('routes').hidden = !vis.length;
          if (!vis.length) return;
          $('count').textContent = eu
            ? p.n + ' · ' + vis.length + ' ibilbide'
            : vis.length + (vis.length === 1 ? ' ruta por ' : ' rutas por ') + p.n;
          if (!$('routes').open) return;
          const ul = $('links');
          ul.replaceChildren();
          vis.forEach((card) => {
            var li = document.createElement('li'),
              a = document.createElement('a');
            a.href = card.getAttribute('href');
            a.className = 'monte-ruta';
            a.dataset.difficulty = card.dataset.difficulty;
            a.dataset.act = card.dataset.activity.split(',')[0] === 'bici' ? 'bici' : 'pie';
            var nm = document.createElement('span');
            nm.className = 'monte-ruta-nombre';
            nm.textContent = card.querySelector('.route-card-name').textContent.trim();
            var dt = document.createElement('span');
            dt.className = 'monte-ruta-datos';
            dt.textContent = card.querySelector('.route-card-stats').textContent.trim();
            var pas = document.createElement('span');
            pas.className = 'fila-esfuerzo';
            pas.textContent = nombresEsfuerzo[card.dataset.difficulty] || '';
            a.appendChild(nm);
            a.appendChild(dt);
            a.appendChild(pas);
            li.appendChild(a);
            ul.appendChild(li);
          });
        }
        $('routes').addEventListener('toggle', panel);
        refresca = () => {
          for (const p of peaks) {
            p.activas = p.rutas
              .filter((c) => !c.classList.contains('is-hidden'))
              .sort((a, b) => a.dataset.distanceKm - b.dataset.distanceKm);
            p.off = !p.sea && !p.activas.length;
          }
          bloque.hidden = !listado || !peaks.some((p) => !p.sea && !p.off);
          if (bloque.hidden && !wide) return;
          if (selected?.off) {
            selected = heading()[0];
            if (selected) {
              stop();
              center = selected.b;
            }
          }
          panel();
          update();
        };
        // Posicion del sol (formulas de la NOAA; un minuto de error sobra para
        // esto): azimut y altura en grados, y salida y puesta en minutos UTC.
        function sol(fecha, lat, lon) {
          var rad = Math.PI / 180;
          var dia = Math.floor((fecha - Date.UTC(fecha.getUTCFullYear(), 0, 1)) / 864e5) + 1;
          var horaUTC = fecha.getUTCHours() + fecha.getUTCMinutes() / 60;
          var g = ((2 * Math.PI) / 365) * (dia - 1 + (horaUTC - 12) / 24);
          var eq =
            229.18 *
            (0.000075 +
              0.001868 * Math.cos(g) -
              0.032077 * Math.sin(g) -
              0.014615 * Math.cos(2 * g) -
              0.040849 * Math.sin(2 * g));
          var dec =
            0.006918 -
            0.399912 * Math.cos(g) +
            0.070257 * Math.sin(g) -
            0.006758 * Math.cos(2 * g) +
            0.000907 * Math.sin(2 * g) -
            0.002697 * Math.cos(3 * g) +
            0.00148 * Math.sin(3 * g);
          var ha = ((horaUTC * 60 + eq + 4 * lon) / 4 - 180) * rad;
          var cosz = Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(ha);
          var zen = Math.acos(Math.max(-1, Math.min(1, cosz)));
          var a =
            Math.acos(
              Math.max(
                -1,
                Math.min(
                  1,
                  (Math.sin(lat * rad) * Math.cos(zen) - Math.sin(dec)) /
                    (Math.cos(lat * rad) * Math.sin(zen))
                )
              )
            ) / rad;
          var az = ha > 0 ? (a + 180) % 360 : (540 - a) % 360;
          var arco =
            Math.acos(
              Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) -
                Math.tan(lat * rad) * Math.tan(dec)
            ) / rad;
          var medio = 720 - 4 * lon - eq;
          return {
            az: az,
            alt: 90 - zen / rad,
            sale: medio - 4 * arco,
            pone: medio + 4 * arco,
            azPuesta: 360 - Math.acos(Math.sin(dec) / Math.cos(lat * rad)) / rad
          };
        }
        /* El cielo del horizonte con el tiempo de ahora (20 dic 2026). Lo pide a
     Open-Meteo, el mismo servicio del pronostico de las fichas, y lo guarda
     media hora. La hora pone la luz (data-fase) y el tiempo las nubes, la
     lluvia, la niebla o la nieve (data-tiempo). Sin respuesta, se queda el
     cielo de la hora. ?tiempo=lluvia fuerza una plantilla para verla. */
        var TIEMPOS = ['despejado', 'nubes', 'cubierto', 'niebla', 'llovizna', 'lluvia', 'nieve', 'tormenta'];
        var NOMBRE_TIEMPO = {
          despejado: ['despejado', 'oskarbi'],
          nubes: ['algunas nubes', 'hodei batzuk'],
          cubierto: ['cubierto', 'estalita'],
          niebla: ['niebla', 'lainoa'],
          llovizna: ['llovizna', 'zirimiria'],
          lluvia: ['lluvia', 'euria'],
          nieve: ['nieve', 'elurra'],
          tormenta: ['tormenta', 'ekaitza']
        };
        function tiempoDeCodigo(c) {
          return c <= 1
            ? 'despejado'
            : c === 2
              ? 'nubes'
              : c === 3
                ? 'cubierto'
                : c <= 48
                  ? 'niebla'
                  : c <= 57
                    ? 'llovizna'
                    : c <= 67
                      ? 'lluvia'
                      : c <= 77
                        ? 'nieve'
                        : c <= 82
                          ? 'lluvia'
                          : c <= 86
                            ? 'nieve'
                            : 'tormenta';
        }
        /* El cielo animado, en dos lienzos: detras de los montes, el degradado y
     las nubes; delante, la lluvia, la nieve y la niebla. Sale del prototipo
     «Cielo en movimiento» del autor (20 dic 2026), estilo «Natural»: nubes
     con textura de ruido (procedurales, no una foto), gotas sueltas con
     profundidad, y la animacion parada si el bloque no se ve, si la pestaña
     esta oculta o si el movil pide reducir el movimiento. */
        var CIELO_COLORES = {
          claro: { day: ['#2165ad', '#b8d7e9'], dusk: ['#3c4272', '#ecaa72'], night: ['#08152b', '#283d63'] },
          gris: { day: ['#64778b', '#b9c9d6'], dusk: ['#414656', '#b5a093'], night: ['#0b1528', '#334157'] },
          tormenta: {
            day: ['#2a313c', '#6b7480'],
            dusk: ['#2a2833', '#6e5f5c'],
            night: ['#05080f', '#1c2330']
          }
        };
        function azar(semilla) {
          return function () {
            semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0;
            return semilla / 4294967296;
          };
        }
        function texturaNube(semilla) {
          var c = document.createElement('canvas');
          c.width = 640;
          c.height = 200;
          var x = c.getContext('2d'),
            im = x.createImageData(c.width, c.height),
            r = azar(semilla);
          var capas = [4, 8, 16, 32, 64].map(function (k) {
            var hh = Math.max(3, k / 2),
              v = new Float32Array(k * (hh + 1));
            for (var i = 0; i < v.length; i++) v[i] = r();
            return { k: k, h: hh, v: v };
          });
          for (var j = 0; j < c.height; j++)
            for (var i = 0; i < c.width; i++) {
              var f = 0,
                amp = 0.53;
              for (var n = 0; n < capas.length; n++) {
                var l = capas[n],
                  u = (i / c.width) * l.k,
                  v = (j / c.height) * l.h,
                  a = Math.floor(u),
                  b = Math.floor(v),
                  tx = u - a,
                  ty = v - b;
                tx = tx * tx * (3 - 2 * tx);
                ty = ty * ty * (3 - 2 * ty);
                var p = l.v[b * l.k + a],
                  q = l.v[b * l.k + ((a + 1) % l.k)],
                  s2 = l.v[(b + 1) * l.k + a],
                  t2 = l.v[(b + 1) * l.k + ((a + 1) % l.k)];
                f += amp * ((p + (q - p) * tx) * (1 - ty) + (s2 + (t2 - s2) * tx) * ty);
                amp *= 0.52;
              }
              var z = (j * c.width + i) * 4,
                k2 = Math.max(0, Math.min(1, (f - 0.34) * 2.65));
              var tono = 105 + Math.max(0, Math.min(1, (f - 0.25) * 2)) * 125;
              im.data[z] = tono;
              im.data[z + 1] = tono + 5;
              im.data[z + 2] = Math.min(255, tono + 13);
              im.data[z + 3] = 255 * k2 * Math.min(1, j / 24, (c.height - 1 - j) / 35);
            }
          x.putImageData(im, 0, 0);
          return c;
        }
        var nubesHechas = null;
        function cieloAnimado(bloque, tipo) {
          var cielo = scene;
          if (!cielo || !document.createElement('canvas').getContext) return;
          var fase = bloque.dataset.fase || 'dia';
          var luz = fase === 'noche' ? 'night' : fase === 'ocaso' ? 'dusk' : 'day';
          var fondo = cielo.querySelector('canvas.cielo-fondo'),
            frente = cielo.querySelector('canvas.cielo-frente');
          if (!fondo) {
            fondo = document.createElement('canvas');
            frente = document.createElement('canvas');
            fondo.className = 'cielo-fondo';
            frente.className = 'cielo-frente';
            fondo.setAttribute('aria-hidden', 'true');
            frente.setAttribute('aria-hidden', 'true');
            cielo.insertBefore(fondo, cielo.firstChild);
            cielo.appendChild(frente);
          }
          var despejado = tipo === 'despejado',
            nubes = tipo === 'nubes',
            niebla = tipo === 'niebla',
            nieve = tipo === 'nieve',
            tormenta = tipo === 'tormenta',
            lluvia = tipo === 'lluvia' || tormenta,
            llovizna = tipo === 'llovizna';
          var paleta = (
            despejado || nubes ? CIELO_COLORES.claro : tormenta ? CIELO_COLORES.tormenta : CIELO_COLORES.gris
          )[luz];

          if (!despejado && !nubesHechas) nubesHechas = [texturaNube(173), texturaNube(829)];
          var cx = fondo.getContext('2d'),
            px = frente.getContext('2d'),
            w = 0,
            h = 0,
            t = 0,
            gotas = [];
          var quieto = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
          function preparaGotas() {
            var r = azar(1234),
              n = lluvia ? (tormenta ? 150 : 120) : llovizna ? 65 : nieve ? 45 : 0;
            gotas = [];
            for (var i = 0; i < n; i++)
              gotas.push({ x: r() * w, y: r() * h, z: 0.3 + r() * 0.7, vaiven: r() * 6.28 });
          }
          function medida() {
            var b = cielo.getBoundingClientRect(),
              ratio = Math.min(window.devicePixelRatio || 1, 2);
            w = Math.round(b.width);
            h = Math.round(b.height);
            [fondo, frente].forEach(function (c) {
              c.width = Math.round(w * ratio);
              c.height = Math.round(h * ratio);
              c.getContext('2d').setTransform(ratio, 0, 0, ratio, 0, 0);
            });
            preparaGotas();
            pinta();
          }
          function nube(img, vel, y, alto, opac, escala) {
            var ancho = w * escala,
              mueve = (((t * vel) % ancho) + ancho) % ancho;
            cx.globalAlpha = opac;
            for (var x = -mueve - ancho; x < w; x += ancho) cx.drawImage(img, x, y, ancho + 1, alto);
            cx.globalAlpha = 1;
          }
          function pinta() {
            if (!w || !h) return;
            var g = cx.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, paleta[0]);
            g.addColorStop(1, paleta[1]);
            cx.fillStyle = g;
            cx.fillRect(0, 0, w, h);
            if (despejado && luz === 'night') {
              var r = azar(19);
              for (var i = 0; i < 55; i++) {
                cx.fillStyle = 'rgba(237,242,255,' + (0.18 + r() * 0.57) + ')';
                cx.beginPath();
                cx.arc(r() * w, r() * h * 0.62, 0.3 + r() * 0.8, 0, Math.PI * 2);
                cx.fill();
              }
            }
            if (!despejado) {
              var noche = luz === 'night',
                f = nubes ? 0.5 : 1;
              nube(nubesHechas[0], 3, -h * 0.23, h * 0.92, (noche ? 0.26 : 0.85) * f, 1.75);
              nube(nubesHechas[1], 8, -h * 0.04, h * 0.65, (noche ? 0.22 : 0.58) * f, 1.25);
            }
            /* El cielo llega al horizonte con el color de los montes lejanos (la
         bruma), para que no se corte contra la foto del terreno; al atardecer,
         un toque calido muy leve. Solo se pinta el cielo. */
            var bruma = luz === 'night' ? [44, 62, 88] : luz === 'dusk' ? [200, 196, 200] : [190, 210, 218];
            var peso = luz === 'night' ? 0.7 : tormenta ? 0.6 : 0.92;
            var hz = cx.createLinearGradient(0, h * 0.1, 0, h * 0.46);
            [
              [0, 0],
              [0.35, 0.18],
              [0.65, 0.52],
              [0.85, 0.82],
              [1, 1]
            ].forEach(function (p) {
              hz.addColorStop(p[0], 'rgba(' + bruma + ',' + p[1] * peso + ')');
            });
            cx.fillStyle = hz;
            cx.fillRect(0, h * 0.1, w, h * 0.9);
            if (luz === 'dusk') {
              var ca = cx.createLinearGradient(0, h * 0.14, 0, h * 0.46);
              ca.addColorStop(0, 'rgba(236,170,130,0)');
              ca.addColorStop(0.7, 'rgba(236,178,134,.22)');
              ca.addColorStop(1, 'rgba(236,190,150,.08)');
              cx.fillStyle = ca;
              cx.fillRect(0, h * 0.14, w, h * 0.32);
            }
            if (lluvia || llovizna) {
              var q = cx.createLinearGradient(0, 0, 0, h);
              q.addColorStop(0, luz === 'night' ? '#0007' : '#16263835');
              q.addColorStop(1, '#0000');
              cx.fillStyle = q;
              cx.fillRect(0, 0, w, h);
            }
            px.clearRect(0, 0, w, h);
            if (niebla) {
              var nb = px.createLinearGradient(0, h * 0.3, 0, h);
              nb.addColorStop(0, '#aab9c500');
              nb.addColorStop(0.62, '#bdc9d19a');
              nb.addColorStop(1, '#d4dfe2a8');
              px.fillStyle = nb;
              px.fillRect(0, 0, w, h);
            }
            for (var k = 0; k < gotas.length; k++) {
              var a = gotas[k],
                vel = nieve ? 13 + a.z * 22 : lluvia ? 95 + a.z * 300 : 60 + a.z * 160;
              var y = ((a.y + t * vel) % (h + 34)) - 17;
              var x =
                ((((a.x +
                  t * (nieve ? 12 : lluvia ? -48 * a.z : -22 * a.z) +
                  Math.sin(t * 1.4 + a.vaiven) * (nieve ? 9 : 1)) %
                  (w + 30)) +
                  w +
                  30) %
                  (w + 30)) -
                15;
              if (nieve) {
                px.fillStyle = 'rgba(240,247,255,' + (0.25 + a.z * 0.43) + ')';
                px.beginPath();
                px.arc(x, y, 0.6 + a.z * 2, 0, Math.PI * 2);
                px.fill();
              } else {
                var largo = (lluvia ? 9 : 4) + a.z * (lluvia ? 18 : 8),
                  ang = lluvia ? 0.17 : 0.12;
                px.strokeStyle = 'rgba(208,225,242,' + (0.1 + a.z * 0.25) + ')';
                px.lineWidth = 0.4 + a.z * 0.65;
                px.beginPath();
                px.moveTo(x, y);
                px.lineTo(x - largo * ang, y + largo);
                px.stroke();
              }
            }
            if (tormenta) {
              var fase7 = t % 7;
              var destello = fase7 > 6.4 && fase7 < 6.5 ? 0.5 : fase7 > 6.6 && fase7 < 6.68 ? 0.3 : 0;
              if (destello) {
                px.fillStyle = 'rgba(255,255,240,' + destello + ')';
                px.fillRect(0, 0, w, h);
              }
            }
          }
          var visible = true,
            raf = 0,
            ultimo = 0;
          function anima(ts) {
            raf = 0;
            if (quieto || !visible || document.hidden || cielo.dataset.fijo) return;
            if (!ultimo) ultimo = ts;
            if (ts - ultimo >= 32) {
              t += Math.min(0.075, (ts - ultimo) / 1000);
              ultimo = ts;
              pinta();
            }
            raf = requestAnimationFrame(anima);
          }
          function arranca() {
            if (!raf && !quieto && visible && !document.hidden && !cielo.dataset.fijo) {
              ultimo = 0;
              raf = requestAnimationFrame(anima);
            }
          }
          function para() {
            if (raf) cancelAnimationFrame(raf);
            raf = 0;
            ultimo = 0;
          }
          cielo.__limpiaCielo?.();
          cielo.__paraCielo = para;
          cielo.__arrancaCielo = arranca;
          function cambiaVisibilidad() {
            if (document.hidden) para();
            else arranca();
          }
          document.addEventListener('visibilitychange', cambiaVisibilidad);
          var inter, seMueve;
          cielo.__limpiaCielo = function () {
            para();
            inter?.disconnect();
            seMueve?.disconnect();
            document.removeEventListener('visibilitychange', cambiaVisibilidad);
            window.removeEventListener('resize', medida);
          };
          if ('IntersectionObserver' in window) {
            inter = new IntersectionObserver(function (es) {
              visible = es[0].isIntersecting;
              if (visible) arranca();
              else para();
            });
            inter.observe(cielo);
          }
          if ('ResizeObserver' in window) {
            seMueve = new ResizeObserver(medida);
            seMueve.observe(cielo);
          } else window.addEventListener('resize', medida);
          medida();
          arranca();
        }
        function cieloConTiempo(bloque, lat, lon) {
          function pon(tipo, temp) {
            const cambio = bloque.dataset.tiempo !== tipo || bloque.dataset.luz !== bloque.dataset.fase;
            bloque.dataset.tiempo = tipo;
            bloque.dataset.luz = bloque.dataset.fase;
            if (cambio)
              try {
                cieloAnimado(bloque, tipo);
              } catch (e) {
                /* sin canvas: el cielo de la hora */
              }
            weatherLayers();
            var linea = bloque.querySelector('.monte-ahora');
            if (!linea) {
              linea = document.createElement('span');
              linea.className = 'monte-ahora';
              bloque.querySelector('.monte-cabecera').appendChild(linea);
            }
            linea.textContent =
              (eu ? 'Orain Trabakuan: ' : 'Ahora en Trabakua: ') +
              (typeof temp === 'number' ? Math.round(temp) + ' °C, ' : '') +
              NOMBRE_TIEMPO[tipo][eu ? 1 : 0];
          }
          var forzado = null;
          try {
            forzado = new URLSearchParams(location.search).get('tiempo');
          } catch (e) {}
          if (TIEMPOS.indexOf(forzado) >= 0) {
            pon(forzado, null);
            return;
          }
          var clave = 'cielo-ahora';
          try {
            var g = JSON.parse(sessionStorage.getItem(clave) || 'null');
            if (g && Date.now() - g.t < 30 * 60e3 && TIEMPOS.indexOf(g.tipo) >= 0) {
              pon(g.tipo, g.temp);
              return;
            }
          } catch (e) {}
          if (navigator.onLine === false || typeof fetch !== 'function') return;
          var url =
            'https://api.open-meteo.com/v1/forecast?latitude=' +
            Number(lat).toFixed(2) +
            '&longitude=' +
            Number(lon).toFixed(2) +
            '&current=weather_code,temperature_2m&timezone=Europe%2FMadrid';
          fetch(url, { mode: 'cors' })
            .then(function (r) {
              return r.ok ? r.json() : Promise.reject(r.status);
            })
            .then(function (d) {
              var c = d && d.current;
              if (!c || typeof c.weather_code !== 'number') return;
              var tipo = tiempoDeCodigo(c.weather_code);
              try {
                sessionStorage.setItem(
                  clave,
                  JSON.stringify({ t: Date.now(), tipo: tipo, temp: c.temperature_2m })
                );
              } catch (e) {}
              pon(tipo, c.temperature_2m);
            })
            .catch(function () {
              /* sin cobertura o servicio caido: el cielo de la hora */
            });
        }
        function horaLocal(minUTC, fecha) {
          var d = new Date(
            Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()) + minUTC * 6e4
          );
          return d.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
            timeZone: 'Europe/Madrid'
          });
        }
        /* La luz (dia, ocaso, noche), el sol y el tiempo. Se vuelven a
         calcular al volver a la pagina y cada 10 minutos: si no, una pagina
         abierta al atardecer seguia en atardecer de noche. */
        function textoSol() {
          if (!s) return;
          var ahora = new Date(),
            minAhora = ahora.getUTCHours() * 60 + ahora.getUTCMinutes(),
            cercana = null;
          peaks.forEach((m) => {
            const db = Math.abs(delta(m.b, s.azPuesta));
            if (!m.sea && !hidden(m) && db < 8 && (!cercana || db < cercana.db)) cercana = { n: m.n, db };
          });
          var texto;
          if (minAhora > s.pone + 40 || minAhora < s.sale - 30)
            texto =
              (eu ? 'Egunsentia: ' : 'Amanece a las ') +
              horaLocal(s.sale + (minAhora > s.pone ? 1440 : 0), ahora);
          else
            texto =
              (eu
                ? 'Eguzkia ' + horaLocal(s.pone, ahora) + 'etan sartzen da'
                : 'El sol se pone a las ' + horaLocal(s.pone, ahora)) +
              (cercana ? (eu ? ', ' + cercana.n + ' atzean' : ' tras ' + cercana.n) : '');
          bloque.querySelector('.monte-sol').textContent = texto;
        }
        function luz() {
          var ahora = new Date();
          s = sol(ahora, datos.lat, datos.lon);
          var minAhora = ahora.getUTCHours() * 60 + ahora.getUTCMinutes();
          var fase =
            minAhora < s.sale - 30 || minAhora > s.pone + 40
              ? 'noche'
              : minAhora > s.pone - 75 || minAhora < s.sale + 45
                ? 'ocaso'
                : 'dia';
          scene.dataset.fase = bloque.dataset.fase = fase;
          textoSol();
          weatherLayers();
          cieloConTiempo(bloque, datos.lat, datos.lon);
        }
        function weatherLayers() {
          const natural = mode === 'natural',
            tipo = bloque.dataset.tiempo;
          // De día se conservan las nubes de la foto cuando hay claros.
          // Al anochecer o si está cubierto se ve el cielo animado tras las crestas.
          const fixed =
            !natural ||
            (bloque.dataset.fase === 'dia' && (!tipo || tipo === 'despejado' || tipo === 'nubes'));
          if (fixed) {
            scene.dataset.fijo = mode;
            scene.__paraCielo?.();
          } else {
            delete scene.dataset.fijo;
            scene.__arrancaCielo?.();
          }
          update();
        }
        function contour(top, span, sky = false) {
          const heights = modelo.perfil[height];
          const start = (center - span / 2) * 26;
          view.beginPath();
          view.moveTo(0, sky ? 0 : h);
          for (let i = Math.floor(start); i <= Math.ceil(start + span * 26) + 1; i++) {
            const angle = heights[(i + heights.length) % heights.length] / 52;
            view.lineTo(((i + 0.5 - start) * px) / 26, (top - angle) * px);
          }
          view.lineTo(w, sky ? 0 : h);
          view.closePath();
        }
        function sunlight(top) {
          if (
            !s ||
            s.alt < -2 ||
            mode !== 'natural' ||
            !['despejado', 'nubes'].includes(bloque.dataset.tiempo)
          )
            return;
          const x = w / 2 + delta(s.az, center) * px,
            y = (top - s.alt) * px;
          if (x < -55 || x > w + 55 || y < -55 || y > h + 55) return;
          const halo = view.createRadialGradient(x, y, 2, x, y, 55);
          halo.addColorStop(0, 'rgba(255,240,200,.9)');
          halo.addColorStop(0.25, 'rgba(253,230,138,.35)');
          halo.addColorStop(1, 'rgba(253,230,138,0)');
          view.fillStyle = halo;
          view.fillRect(x - 55, y - 55, 110, 110);
          view.fillStyle = '#fff7d6';
          view.beginPath();
          view.arc(x, y, 8, 0, Math.PI * 2);
          view.fill();
        }
        // Los cuatro cuadrantes o la panorámica de avance cubren 360° en
        // horizontal y de +32° a -40° en vertical, con la misma escala.
        function landscape(top, span, vert) {
          view.clearRect(0, 0, w, h);
          view.save();
          if (!images) {
            contour(top, span);
            const fondo = view.createLinearGradient(0, h * 0.36, 0, h);
            fondo.addColorStop(0, '#738e84');
            fondo.addColorStop(1, '#153734');
            view.fillStyle = fondo;
            view.fill();
            view.restore();
            return;
          }
          if (!scene.dataset.fijo) {
            sunlight(top);
            contour(top, span);
            view.clip();
          }
          const size = 360 / images.length,
            ppd = images[0].naturalWidth / size;
          const srcY = (32 - top) * ppd,
            srcH = vert * ppd;
          const left = center - span / 2;
          for (let i = Math.floor(left / size); i * size < left + span; i++) {
            const start = Math.max(left, i * size),
              end = Math.min(left + span, (i + 1) * size);
            const img = images[(i + images.length) % images.length];
            const x1 = Math.round((start - left) * px * ratio) / ratio,
              x2 = Math.round((end - left) * px * ratio) / ratio;
            if (x2 > x1)
              view.drawImage(
                img,
                (start - i * size) * ppd,
                srcY,
                (end - start) * ppd,
                srcH,
                x1,
                0,
                x2 - x1,
                h
              );
          }
          if (scene.dataset.fijo && mode === 'natural') {
            contour(top, span, true);
            view.clip();
            sunlight(top);
          }
          view.restore();
        }
        function closest() {
          let found = null,
            dist = Math.min(14, (w * 0.41) / unit());
          for (const p of peaks) {
            if (p.off) continue;
            const off = Math.abs(delta(p.b, center)) + (p.sea ? 0.9 : 0);
            if (off < dist) {
              dist = off;
              found = p;
            }
          }
          if (found !== selected) {
            selected = found;
            panel();
          }
        }
        function stop() {
          if (anim) cancelAnimationFrame(anim);
          anim = 0;
        }
        function slide(a) {
          center = wrap(a);
          closest();
          update();
        }
        function focusPeak(p, openSea = false) {
          stop();
          selected = p;
          if (!show) labels(true);
          if (p.sea) zoom = wide && h > w ? 1.4 : 2.45;
          else if (openSea) zoom = 1;
          panel();
          const from = center,
            dist = delta(p.b, center),
            start = performance.now();
          const duration = matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 0
            : Math.min(500, 180 + Math.abs(dist) * 4);
          function turn(now) {
            const f = duration ? limit((now - start) / duration, 0, 1) : 1;
            center = wrap(from + dist * (1 - Math.pow(1 - f, 3)));
            update();
            anim = f < 1 ? requestAnimationFrame(turn) : 0;
          }
          anim = requestAnimationFrame(turn);
        }
        function step(n) {
          const route = heading();
          if (!route.length) return;
          // El índice conserva incluso dos cimas que comparten rumbo.
          const i = route.indexOf(selected);
          if (i !== -1) return focusPeak(route[(i + n + route.length) % route.length]);
          const start = selected ? selected.b : center;
          const ahead = (p) => wrap((p.b - start) * n);
          focusPeak(route.reduce((a, b) => (ahead(a) <= ahead(b) ? a : b)), selected?.sea);
        }
        function labels(value) {
          show = value;
          tags.hidden = !show;
          $('eye').setAttribute('aria-pressed', String(value));
          $('eye').setAttribute('aria-label', value ? ocultar : t('Mostrar nombres', 'Erakutsi izenak'));
          $('eye').innerHTML = icon(value ? 'eye' : 'noeye');
          update();
        }
        for (const p of peaks) {
          const tag = document.createElement('button');
          tag.className = 'peak' + (p.sea ? ' sea' : '');
          tag.textContent = p.n;
          if (p.sea) tag.setAttribute('aria-label', t('Mar Cantábrico', 'Kantauri itsasoa'));
          const line = document.createElement('span');
          line.className = 'stem';
          tag.append(line);
          tags.append(tag);
          p.line = line;
          p.tag = tag;
          // Punto para las cimas sin nombre puesto; hueco si no se ve.
          if (!p.sea) {
            p.dot = document.createElement('button');
            p.dot.className = 'peak-dot';
            p.dot.hidden = true;
            p.dot.onclick = (e) => {
              if (!e.detail || !dragged || performance.now() - ended > 350) focusPeak(p);
            };
            tags.append(p.dot);
            marker(p);
          }
          p.score = preferred.includes(p.n) ? 100 - preferred.indexOf(p.n) : p.e / 1000;
          tag.onclick = (e) => {
            if (!e.detail || !dragged || performance.now() - ended > 350) focusPeak(p);
          };
        }
        function unit() {
          return Math.max(w / (w < 520 ? 62 : w < 820 ? 75 : 83), h / 55) * zoom;
        }
        function canvas(id) {
          const c = $(id);
          c.width = Math.round(w * ratio);
          c.height = Math.round(h * ratio);
          const ctx = c.getContext('2d');
          ctx.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
          return ctx;
        }
        function measure() {
          w = scene.clientWidth;
          h = scene.clientHeight;
          if (!w || !h) return;
          ratio = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(10000000 / (w * h)));
          view = canvas('view');
          tape = canvas('tape');
          view.imageSmoothingQuality = 'medium';
          tags.hidden = false;
          for (const p of peaks) {
            p.tag.hidden = false;
            p.tag.classList.add('selected');
          }
          for (const p of peaks) {
            p.width = p.tag.offsetWidth;
            p.height = p.tag.offsetHeight;
          }
          draw();
        }
        function compass() {
          const c = tape,
            small = w < 600,
            interval = px < 9 ? 10 : px < 20 ? 5 : 2;
          c.clearRect(0, 0, w, h);
          c.lineWidth = 1;
          c.textAlign = 'center';
          c.textBaseline = 'top';
          const until = Math.ceil(w / 2 / px) + 2,
            b = small ? 77 : 90,
            t = small ? 27 : 30;
          for (let a = Math.floor(center - until); a < center + until; a++) {
            const n = wrap(a),
              x = w / 2 + (a - center) * px,
              main = n % interval === 0;
            if (Math.abs(x - w / 2) < b / 2 + 6) continue;
            c.strokeStyle = main ? '#ffffffed' : '#ffffff98';
            c.beginPath();
            c.moveTo(x, 7);
            c.lineTo(x, 7 + (main ? 10 : n % 5 === 0 ? 7 : 4));
            c.stroke();
            if (main && x > 11 && x < w - 11 && Math.abs(x - w / 2) > b / 2 + 14) {
              c.fillStyle = '#fff';
              c.font = '500 ' + (small ? 10 : 12) + "px 'IBM Plex Mono',monospace";
              c.shadowColor = '#081728';
              c.shadowBlur = 3;
              c.fillText(n % 90 === 0 ? dir(n) : n + '°', x, 19);
              c.shadowBlur = 0;
            }
          }
          c.fillStyle = '#071929e6';
          c.beginPath();
          if (c.roundRect) c.roundRect((w - b) / 2, 6, b, t, 10);
          else c.rect((w - b) / 2, 6, b, t);
          c.fill();
          c.fillStyle = '#ffe198';
          c.font = '500 ' + (small ? 14 : 16) + "px 'IBM Plex Mono',monospace";
          c.textBaseline = 'middle';
          c.fillText(degrees(center), w / 2, 6 + t / 2);
          c.beginPath();
          c.moveTo(w / 2 - 4, t + 8);
          c.lineTo(w / 2 + 4, t + 8);
          c.lineTo(w / 2, t + 13);
          c.fill();
        }
        function marker(p) {
          if (p.sea) return;
          const label = p.n + ', ' + distance(p) + (hidden(p) ? '. ' + $('occ').textContent : '');
          for (const button of [p.tag, p.dot]) {
            button.classList.toggle('occluded', hidden(p));
            button.setAttribute('aria-label', label);
          }
        }
        function place(top) {
          tags.hidden = !show;
          if (!show) return;
          const chosen = new Set(),
            boxes = [],
            max = w < 490 ? 3 : w < 820 ? 4 : 6;
          const sorted = peaks
            .filter((p) => (!hidden(p) || p === selected) && !p.off)
            .sort((a, b) => (b === selected ? 1000 : b.score) - (a === selected ? 1000 : a.score));
          for (const p of sorted) {
            if (chosen.size === max) break;
            const x = w / 2 + delta(p.b, center) * px,
              y = (top - p[height][0]) * px,
              ww = p.width,
              hh = p.height;
            if (x < 8 || x > w - 8 || y < 54 + hh || y > h - 53) continue;
            const mid = limit(x, ww / 2 + 5, w - ww / 2 - 5),
              left = mid - ww / 2,
              right = mid + ww / 2;
            const edge = h > 315 ? 53 : 48;
            let ty = Math.max(edge, y - hh - limit(h * (p === selected ? 0.175 : 0.095), 22, 90));
            if (boxes.some((b) => Math.abs(x - b.x) < Math.max(28, Math.min(ww, b.ww) * 0.63))) continue;
            for (const b of boxes) {
              if (left < b.right + 5 && right > b.left - 5) {
                if ((x > b.left - 3 && x < b.right + 3) || (b.x > left - 3 && b.x < right + 3)) {
                  ty = -1;
                  break;
                }
                if (ty < b.bottom + 6 && ty + hh > b.top - 6) ty = b.top - 6 - hh;
              }
            }
            if (
              ty < edge ||
              y - ty - hh < 8 ||
              boxes.some(
                (b) => left < b.right + 5 && right > b.left - 5 && ty < b.bottom + 6 && ty + hh > b.top - 6
              )
            )
              continue;
            p.tag.hidden = false;
            p.tag.classList.toggle('selected', p === selected);
            p.tag.setAttribute('aria-pressed', String(p === selected));
            p.tag.style.left = mid + 'px';
            p.tag.style.top = ty + 'px';
            p.tag.style.setProperty('--off', x - left + 'px');
            p.line.style.height = y - ty - hh + 'px';
            boxes.push({ x, ww, left, right, top: ty, bottom: ty + hh });
            chosen.add(p);
          }
          for (const p of peaks) if (!chosen.has(p)) p.tag.hidden = true;
          for (const p of peaks) {
            if (!p.dot) continue;
            const x = w / 2 + delta(p.b, center) * px,
              y = (top - p[height][0]) * px;
            p.dot.hidden = chosen.has(p) || p.off || x < 8 || x > w - 8 || y < 54 || y > h - 53;
            if (p.dot.hidden) continue;
            p.dot.style.left = x + 'px';
            p.dot.style.top = y + 'px';
          }
        }
        function draw() {
          frame = 0;
          if (!w || !h || !view) return;
          px = unit();
          const span = w / px,
            vert = h / px,
            sky = ridge[height];
          let highest = -5;
          for (let i = Math.floor(center - span * 0.75); i <= Math.ceil(center + span * 0.75); i++) {
            const margin = Math.max(0, Math.abs(i + 0.5 - center) - span * 0.38);
            highest = Math.max(highest, sky[wrap(i)] - margin * 0.48);
          }
          let top = limit(highest + vert * (h < 260 ? 0.445 : 0.423), vert - 39.97, 31.97);
          if (selected && Math.abs(delta(center, selected.b)) < span * 0.32) {
            top = Math.min(top, selected[height][0] + (h - 66) / px);
            top = limit(top, vert - 39.97, 31.97);
          }
          landscape(top, span, vert);
          compass();
          place(top);
          $('minus').disabled = zoom <= 0.81;
          $('plus').disabled = zoom >= 3.199;
          $('reset').textContent = zoomText();
        }
        function update() {
          if (!frame) frame = requestAnimationFrame(draw);
        }
        function zoomText() {
          return String(Math.round(zoom * 10) / 10).replace('.', ',') + '×';
        }
        function flash(text, ms = 780) {
          clearTimeout(zoomTimer);
          $('zoomToast').textContent = text;
          $('zoomToast').classList.add('on');
          zoomTimer = setTimeout(() => $('zoomToast').classList.remove('on'), ms);
        }
        function changeZoom(z, x = w / 2, anchor = center + (x - w / 2) / unit()) {
          stop();
          zoom = limit(z, 0.8, 3.2);
          const a = wrap(anchor - (x - w / 2) / unit());
          if (
            Math.abs(delta(a, center)) > 0.015 ||
            !selected ||
            Math.abs(delta(a, selected.b)) * unit() > w * 0.39
          )
            slide(a);
          else update();
          if (!wide && w < 660) flash(zoomText());
        }

        // El panel se mueve al diálogo para que sobreviva al cambio de anchura
        // al girar el móvil. Se conserva el mismo lienzo y el mismo rumbo.
        const pantalla = $('full');
        function full(on) {
          if (on) {
            if (typeof pantalla.showModal !== 'function') return;
            pantalla.append($('panel'));
            pantalla.showModal();
          } else {
            if (pantalla.open) pantalla.close();
            bloque.querySelector('.monte-cabecera').after($('panel'));
          }
          wide = on;
          $('expand').innerHTML = icon(on ? 'exit' : 'expand');
          $('expand').setAttribute(
            'aria-label',
            on ? t('Cerrar pantalla completa', 'Irten pantaila osotik') : abrir
          );
          measure();
          if (w && selected && Math.abs(delta(center, selected.b)) * unit() > w * 0.4) closest();
          if (!on && !bloque.hidden) $('expand').focus({ preventScroll: true });
        }
        pantalla.addEventListener('close', () => {
          if (wide) full(false);
        });
        $('minus').onclick = () => changeZoom(zoom / 1.35);
        $('plus').onclick = () => changeZoom(zoom * 1.35);
        $('reset').onclick = () => changeZoom(1);
        $('prev').onclick = () => step(-1);
        $('next').onclick = () => step(1);
        $('expand').onclick = () => full(!wide);
        $('eye').onclick = () => labels(!show);
        $('info').onclick = () => $('method').showModal();
        $('settings').onclick = () => $('options').showModal();
        dialogs.querySelectorAll('.close').forEach((b) => (b.onclick = () => b.closest('dialog').close()));
        dialogs.querySelectorAll('.tr-dialog').forEach((d) =>
          d.addEventListener('click', (e) => {
            if (e.target !== d) return;
            const r = d.getBoundingClientRect();
            if (e.clientX < r.x || e.clientY < r.y || e.clientX > r.right || e.clientY > r.bottom) d.close();
          })
        );
        dialogs.querySelectorAll('[data-high],[data-mode]').forEach(
          (b) =>
            (b.onclick = () => {
              $('options').close();
              load(b.dataset.mode || mode, b.dataset.high || height);
            })
        );
        function pick(p) {
          $('chooser').close();
          focusPeak(p, !!selected?.sea);
        }
        dialogs
          .querySelectorAll('[data-target]')
          .forEach((b) => (b.onclick = () => pick(peaks.find((p) => p.n === b.dataset.target))));
        function normalize(s) {
          return s
            .trim()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
        }
        function results() {
          const fragment = document.createDocumentFragment(),
            s = normalize($('search').value);
          const list = heading()
            .filter((p) => peakNames(p).some((n) => normalize(n).includes(s)))
            .sort((a, b) => a.n.localeCompare(b.n, 'es'));
          for (const p of list) {
            const b = document.createElement('button'),
              title = document.createElement('span'),
              sub = document.createElement('small');
            b.setAttribute('aria-current', String(p === selected));
            title.textContent = p.n;
            if (!normalize(p.n).includes(s)) {
              title.textContent += ' · ' + p.alias.find((n) => normalize(n).includes(s));
            }
            sub.textContent = p.e + ' m · ' + distance(p) + (hidden(p) ? t(' · Oculto', ' · Ezkutuan') : '');
            title.append(sub);
            b.append(title);
            b.insertAdjacentHTML('beforeend', icon(hidden(p) ? 'noeye' : 'right'));
            b.onclick = () => pick(p);
            fragment.append(b);
          }
          if (!list.length) {
            const msg = document.createElement('p');
            msg.textContent = t('No hay coincidencias.', 'Ez dago emaitzarik.');
            fragment.append(msg);
          }
          $('results').replaceChildren(fragment);
          $('results').scrollTop = 0;
        }
        $('pick').onclick = () => {
          dialogs
            .querySelectorAll('[data-target]')
            .forEach((b) => (b.hidden = !peaks.some((p) => p.n === b.dataset.target && !p.off)));
          $('search').value = '';
          results();
          $('chooser').showModal();
        };
        $('search').oninput = results;
        $('search').onkeydown = (e) => {
          if (e.key === 'Enter') $('results').querySelector('button')?.click();
        };
        window.addEventListener('keydown', (e) => {
          if (dialogs.querySelector('.tr-dialog[open]')) return;

          if (!scene.contains(e.target)) return;
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            stop();
            slide(center + ((e.key === 'ArrowRight' ? 1 : -1) * 5) / zoom);
          } else if (e.key === '+' || e.key === '=') changeZoom(zoom * 1.35);
          else if (e.key === '-') changeZoom(zoom / 1.35);
          else if (e.key === 'Home') {
            zoom = 1;
            focusPeak(initial.off ? heading()[0] || selected : initial);
          } else return;
          e.preventDefault();
        });
        const pts = new Map();
        let sx,
          sy,
          sc,
          sz,
          scale,
          dist0,
          anchor,
          prevX,
          prevT,
          velocity = 0,
          lastTap = null,
          started,
          multi = false;
        function pair() {
          const [a, b] = pts.values();
          return {
            dist: Math.max(2, Math.hypot(a.x - b.x, a.y - b.y)),
            x: (a.x + b.x) / 2 - scene.getBoundingClientRect().left
          };
        }
        function startOne(p) {
          sx = prevX = p.x;
          sy = p.y;
          sc = center;
          scale = unit();
          prevT = performance.now();
          velocity = 0;
        }
        scene.addEventListener('pointerdown', (e) => {
          if (e.button !== 0 || e.target.closest('.peek') || pts.size >= 2) return;
          stop();
          const p = { x: e.clientX, y: e.clientY };
          pts.set(e.pointerId, p);
          if (pts.size === 1) {
            dragged = multi = false;
            startOne(p);
            started = performance.now();
          } else {
            dragged = multi = true;
            lastTap = null;
            sz = zoom;
            const pair0 = pair();
            dist0 = pair0.dist;
            anchor = center + (pair0.x - w / 2) / unit();
          }
          if (!e.target.closest('.peak, .peak-dot')) scene.setPointerCapture(e.pointerId);
        });
        window.addEventListener('pointermove', (e) => {
          if (!pts.has(e.pointerId)) return;
          pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pts.size === 2) {
            const g = pair();
            changeZoom((sz * g.dist) / dist0, g.x, anchor);
            return;
          }
          const dx = e.clientX - sx,
            now = performance.now();
          if (Math.abs(dx) > 4 || dragged) {
            if (!dragged && !scene.hasPointerCapture(e.pointerId)) scene.setPointerCapture(e.pointerId);
            dragged = true;
            const dt = now - prevT;
            if (dt > 4) {
              velocity = 0.55 * velocity + (0.45 * (prevX - e.clientX)) / dt;
              prevX = e.clientX;
              prevT = now;
            }
            slide(sc - dx / scale);
          }
        });
        function finish(e) {
          if (!pts.delete(e.pointerId)) return;
          ended = performance.now();
          if (pts.size === 1) {
            startOne(pts.values().next().value);
            return;
          }
          if (e.type === 'pointercancel') return;
          if (dragged) {
            lastTap = null;
            if (
              !multi &&
              ended - prevT < 70 &&
              Math.abs(velocity) > 0.16 &&
              !matchMedia('(prefers-reduced-motion: reduce)').matches
            ) {
              const from = center,
                amount = limit((velocity * 106) / scale, (-w * 0.31) / scale, (w * 0.31) / scale),
                start = ended;
              function glide(t) {
                const f = limit((t - start) / 340, 0, 1);
                slide(from + amount * (1 - (1 - f) ** 3));
                anim = f < 1 ? requestAnimationFrame(glide) : 0;
              }
              anim = requestAnimationFrame(glide);
            }
            return;
          }
          if (ended - started > 310 || Math.abs(e.clientY - sy) > 10) return;
          const hit = e.target.closest('.peak, .peak-dot');
          if (lastTap && ended - lastTap.t < 320 && Math.hypot(sx - lastTap.x, sy - lastTap.y) < 30) {
            const target = lastTap.peak,
              z = lastTap.z > 1.3 ? 1 : 2.25;
            if (target) {
              focusPeak(target);
              zoom = z;
              update();
              if (!wide && w < 660) flash(zoomText());
            } else changeZoom(z, sx - scene.getBoundingClientRect().left);
            dragged = true;
            lastTap = null;
          } else
            lastTap = {
              x: sx,
              y: sy,
              t: ended,
              z: zoom,
              peak: hit ? peaks.find((p) => p.tag === hit || p.dot === hit) : null
            };
        }
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
        scene.addEventListener(
          'wheel',
          (e) => {
            if (!wide && !e.ctrlKey) return;
            e.preventDefault();
            changeZoom(zoom * Math.exp(-e.deltaY * 0.003), e.clientX - scene.getBoundingClientRect().left);
          },
          { passive: false }
        );

        menu();
        actualiza(listado);
        luz();
        measure();
        if (window.ResizeObserver) new ResizeObserver(measure).observe(scene);
        else window.addEventListener('resize', measure);
        document.fonts?.ready.then(measure);
        if (window.IntersectionObserver) {
          const observer = new IntersectionObserver(
            (entries) => {
              if (!entries.some((entry) => entry.isIntersecting)) return;
              observer.disconnect();
              begin();
            },
            { rootMargin: '200px' }
          );
          observer.observe(scene);
        } else begin();
        var ultimaLuz = Date.now();
        function revisaLuz() {
          if (document.hidden || !bloque.isConnected || Date.now() - ultimaLuz < 60e3) return;
          ultimaLuz = Date.now();
          luz();
        }
        document.addEventListener('visibilitychange', revisaLuz);
        window.addEventListener('pageshow', revisaLuz);

        setInterval(revisaLuz, 10 * 60e3);
      })
      .catch((error) => {
        bloque.hidden = true;
        console.warn('Trabakua 360°', error);
      });
    return { actualiza };
  };
})();
