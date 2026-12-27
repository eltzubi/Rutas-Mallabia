/* Service worker de trabakutik.com.

   Esta web se abre en el monte, que es justo donde no hay cobertura. Con esto,
   una ficha que ya se haya visitado se abre sin datos: su texto, su perfil de
   altitud, sus fotos y su GPX.

   Lo que NO se guarda son los tiles del mapa. Vienen de OpenStreetMap,
   CyclOSM y el IGN: los dos primeros son servidores de voluntarios y su
   politica de uso prohibe expresamente cachearlos en bloque. Sin cobertura se vera el
   track sobre un fondo vacio, no el mapa.

   Para desactivarlo del todo si algun dia diera problemas: publicar un sw.js
   cuyo contenido sea solo  self.registration.unregister()  -- los navegadores
   que ya lo tengan instalado lo recogeran y se desengancharan solos.

   build.py sustituye VERSION y CONCHA al escribirlo. */
const VERSION = "acf81818";
const CONCHA = [
  "base.css?v=95f38cb0",
  "fonts.css?v=1204aafe",
  "home.css?v=1ef3d301",
  "js/agua.js?v=bfe23fdb",
  "js/app.js?v=99f40b25",
  "js/filters.js?v=2502ed49",
  "js/info-panel.js?v=17f5ef7e",
  "js/map.js?v=71a5d5d2",
  "js/mirador.js?v=5727ea2d",
  "js/trazado-motor.js?v=5223f4e9",
  "js/trazado.js?v=4fb28ca2",
  "js/weather.js?v=249afb08",
  "js/webmcp.js?v=ed4e6132",
  "mirador.css?v=3530010c",
  "route.css?v=7a6189fa",
  "fonts/fraunces-italic.woff2",
  "fonts/fraunces-normal.woff2",
  "fonts/ibmplexmono-500.woff2",
  "fonts/ibmplexmono-600.woff2",
  "fonts/karla.woff2",
  "fonts/sourceserif-italic.woff2",
  "fonts/sourceserif.woff2",
  "offline.html",
  "favicon.svg",
  "icon-192.png",
  "vendor/leaflet/leaflet.css",
  "vendor/leaflet/leaflet.js"
];

const CACHE_CONCHA = 'concha-' + VERSION;
const CACHE_PAGINAS = 'paginas-v1';
const CACHE_MEDIOS = 'medios-v1';
// Los recorridos (data/*.json) y los GPX, aparte de la concha. Estaban dentro
// de ella y cada publicacion con un css o js cambiado los borraba del movil:
// quien habia guardado sus rutas llegaba al monte sin ellas (26 dic 2026).
// app.js escribe en esta y en la de paginas con estos mismos nombres.
const CACHE_DATOS = 'datos-v1';
const DATO = /^\/(data\/.*\.json|src\/.*\.(gpx|kml|zip))$/;
const MAX_MEDIOS = 150;          // ~150 imagenes cacheadas; las mas viejas se van
const FUERA = 'offline.html';
// Las fotos grandes de las fichas: son nuestras, pero en otro repositorio.
const FOTOS = 'https://eltzubi.github.io/trabakutik-fotos/img/';

const MEDIO = /\.(webp|jpg|jpeg|png|svg|woff2)$/i;
// Solo las FOTOS se vuelven a pedir por detras. Las .woff2 entran en MEDIO
// para guardarse en el mismo sitio, pero van en la lista de precarga y su
// cache se tira entera al cambiar cualquier css o js: revalidarlas en cada
// visita seria una peticion por tipografia para nada.
const IMAGEN = /\.(webp|jpg|jpeg|png|svg)$/i;

self.addEventListener('install', function (evento) {
  evento.waitUntil(
    caches.open(CACHE_CONCHA)
      .then(function (c) { return c.addAll(CONCHA); })
      .then(function () { return self.skipWaiting(); })
  );
});

// Lo que las versiones anteriores dejaron en su concha: se pasa antes de
// tirarla. De una en una, para que de un mismo fichero con dos ?v= quede la
// ultima. Si algo falla se sigue con lo demas.
function pasaDatos(vieja) {
  return Promise.all([caches.open(vieja), caches.open(CACHE_DATOS)]).then(function (cs) {
    return cs[0].keys().then(function (peticiones) {
      return peticiones.reduce(function (antes, q) {
        const camino = new URL(q.url).pathname;
        if (!DATO.test(camino)) return antes;
        return antes.then(function () {
          return cs[0].match(q).then(function (r) { return r && guardaDato(cs[1], q, r); });
        }).catch(function () { return null; });
      }, Promise.resolve());
    });
  }).catch(function () { return null; });
}

// De cada fichero, una sola copia: la de otro ?v= es un trazado ya corregido.
function guardaDato(cache, peticion, respuesta) {
  const url = new URL(peticion.url);
  return cache.put(peticion, respuesta).then(function () { return cache.keys(); })
    .then(function (claves) {
      return Promise.all(claves.map(function (k) {
        const otra = new URL(k.url);
        return otra.pathname === url.pathname && otra.search !== url.search ? cache.delete(k) : null;
      }));
    });
}

self.addEventListener('activate', function (evento) {
  evento.waitUntil(
    caches.keys().then(function (nombres) {
      return Promise.all(nombres.map(function (n) {
        // La concha lleva la version dentro del nombre: al cambiar cualquier
        // css o js, la anterior entera se tira. Las paginas y los medios
        // sobreviven, que es lo que hace util seguir teniendolos sin cobertura.
        if (n === CACHE_PAGINAS || n === CACHE_MEDIOS || n === CACHE_DATOS || n === CACHE_CONCHA) return null;
        const antes = n.indexOf('concha-') === 0 ? pasaDatos(n) : Promise.resolve();
        return antes.then(function () { return caches.delete(n); });
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function recortar(cache, maximo) {
  return cache.keys().then(function (claves) {
    if (claves.length <= maximo) return null;
    return Promise.all(claves.slice(0, claves.length - maximo)
      .map(function (k) { return cache.delete(k); }));
  });
}

function guardar(nombreCache, peticion, respuesta, maximo) {
  // Solo respuestas completas y propias: una opaca (type 'opaque') ocuparia
  // sitio sin que se pueda saber siquiera si trae un error.
  if (!respuesta || !respuesta.ok || respuesta.type === 'opaque') return respuesta;
  const copia = respuesta.clone();
  caches.open(nombreCache).then(function (c) {
    return c.put(peticion, copia).then(function () {
      return maximo ? recortar(c, maximo) : null;
    });
  });
  return respuesta;
}

function refresca(peticion, comoPedirla) {
  // Vuelve a pedir una foto por detras y deja la copia al dia si ha cambiado.
  // Va con el fetch normal, no con aLaRed(): asi la peticion pasa por la cache
  // del propio navegador, que con el max-age=600 de GitHub Pages hace que lo
  // normal sea no tocar la red siquiera, y cuando la toca sea un 304 de nada.
  // Si no hay cobertura falla en silencio: la copia guardada ya se ha servido.
  return fetch(comoPedirla || peticion)
    .then(function (r) { return guardar(CACHE_MEDIOS, peticion, r, MAX_MEDIOS); })
    .catch(function () { return null; });
}

function fotoGrande(evento) {
  // Como las demas fotos: la guardada al instante y otra vez por detras. Se
  // piden con cors para poder guardarlas (una opaca no se guarda). Si no hay
  // copia ni red, la de 800 px de este sitio antes que un hueco.
  const peticion = evento.request;
  const red = refresca(peticion, new Request(peticion.url, { mode: 'cors', credentials: 'omit' }));
  evento.waitUntil(red);
  evento.respondWith(
    caches.match(peticion).then(function (guardado) {
      return guardado || red.then(function (r) {
        if (r && r.ok) return r;
        const chica = new URL('img/' + new URL(peticion.url).pathname.split('/').pop()
          .replace(/\.webp$/i, '-800.webp'), self.registration.scope).href;
        return caches.match(chica).then(function (c) { return c || fetch(chica); });
      });
    })
  );
}

function aLaRed(peticion) {
  // «Primero la red» no basta: GitHub Pages manda cache-control: max-age=600
  // en el HTML, asi que el fetch del service worker se lo puede servir la
  // cache del propio navegador sin preguntar al servidor, y durante diez
  // minutos se sigue viendo la pagina vieja -- que ademas pide el css viejo
  // por el ?v= y deja la web entera con el aspecto anterior. Con no-cache se
  // revalida: si no ha cambiado, el servidor contesta 304 y no se baja nada.
  //
  // Se construye una peticion nueva desde la URL en vez de pasarle opciones a
  // la que llega: una peticion de navegacion no se puede clonar con cambios.
  return fetch(new Request(peticion.url, {
    cache: 'no-cache', credentials: 'same-origin', redirect: 'follow'
  }));
}

self.addEventListener('fetch', function (evento) {
  const peticion = evento.request;
  if (peticion.method !== 'GET') return;
  const url = new URL(peticion.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (peticion.url.indexOf(FOTOS) === 0) { fotoGrande(evento); return; }
  // Solo lo que sirve este mismo sitio. Lo unico de fuera son los tiles del
  // mapa, y esos van a la red sin pasar por aqui: son de OpenStreetMap,
  // CyclOSM y el IGN; los dos primeros, servidores de voluntarios cuya
  // politica de uso prohibe cachearlos en bloque. Leaflet ya no viene de un CDN, se sirve
  // desde vendor/leaflet, asi que entra por la via normal.
  if (url.origin !== self.location.origin) return;

  // Paginas: primero la red, para que quien tenga cobertura vea siempre la
  // ultima version; la copia guardada es solo el plan B.
  //
  // Y no solo al navegar: app.js se descarga la portada con fetch() para sacar
  // de ahi los nombres de las rutas vecinas. Si eso se sirviera de la cache,
  // quien ya hubiera visitado la web construiria esa lista con una portada
  // vieja, sin las rutas nuevas. Cualquier HTML va a la red primero.
  const esPagina = peticion.mode === 'navigate'
    || url.pathname === '/' || url.pathname.endsWith('/')
    || /\.html$/.test(url.pathname);
  if (esPagina) {
    evento.respondWith(
      aLaRed(peticion)
        .then(function (r) { return guardar(CACHE_PAGINAS, peticion, r); })
        .catch(function () {
          return caches.match(peticion).then(function (r) {
            if (r) return r;
            // Solo a quien navega. A un fetch() se le dice que ha fallado: con
            // esta pagina y su 200, «Guardar para el monte» daba por guardada
            // sin cobertura una ruta que no tenia.
            if (peticion.mode !== 'navigate') return Response.error();
            return caches.match(FUERA).then(function (f) { return f || Response.error(); });
          });
        })
    );
    return;
  }

  // Los datos de una ruta: primero la red. El track, el perfil y el GPX pueden
  // corregirse sin que cambie ni un css ni un js, y entonces la concha
  // conserva su nombre y no se tira: quien ya hubiera abierto la ficha seguia
  // viendo el track viejo para siempre. Paso justo con el trazado que se
  // aparto del domicilio del autor -- se corrigio tres veces en el servidor y
  // en el movil se seguia dibujando el de antes. Sin cobertura se sirve la
  // copia, que es lo que hace util tener esto.
  if (DATO.test(url.pathname)) {
    evento.respondWith(
      aLaRed(peticion)
        .then(function (r) {
          if (r.ok) {
            const copia = r.clone();
            evento.waitUntil(caches.open(CACHE_DATOS)
              .then(function (c) { return guardaDato(c, peticion, copia); })
              .catch(function () { return null; }));
          }
          return r;
        })
        .catch(function () {
          // Con otro ?v= tambien vale: sin red, el trazado de antes es mejor
          // que ninguno.
          return caches.match(peticion).then(function (r) {
            return r || caches.match(peticion, { ignoreSearch: true });
          }).then(function (r) { return r || Response.error(); });
        })
    );
    return;
  }

  // Las FOTOS: se sirve la copia guardada -- al instante y sin cobertura, que
  // es para lo que esta -- y ademas se vuelve a pedir por detras. Hace falta
  // porque una foto cambiada se publica CON EL MISMO NOMBRE: los css y js
  // llevan ?v=<hash> y al cambiar cambia su URL, pero img/loquesea.webp no.
  // Con «primero lo guardado» a secas, quien ya tuviera la foto se quedaba con
  // la vieja para siempre. Paso con la del amanecer de garaiurdaixa: el
  // servidor ya daba la nueva y en el movil seguia saliendo la anterior.
  // Refrescando por detras, la siguiente visita ya la ve bien.
  const esMedio = MEDIO.test(url.pathname);
  if (IMAGEN.test(url.pathname)) {
    // La peticion de fondo se lanza aqui, antes de nada, para poder pasarsela
    // a waitUntil mientras el evento sigue vivo: hacerlo dentro de un .then
    // posterior es tarde y algunos navegadores lo rechazan.
    const red = refresca(peticion);
    evento.waitUntil(red);
    evento.respondWith(
      caches.match(peticion).then(function (guardado) {
        return guardado || red.then(function (r) { return r || fetch(peticion); });
      })
    );
    return;
  }

  // Lo demas: primero lo guardado. Los css y js llevan ?v=<hash> en la URL, de
  // modo que al cambiar el fichero cambia la URL y no hay copia vieja posible.
  //
  // Pero justo despues de publicar, el HTML nuevo pide un js?v= que aun no esta
  // guardado, y con poca cobertura la red tarda o falla: la pagina se quedaba
  // sin JavaScript (sin INFO, sin filtros, con «Léelo antes de salir» abierto).
  // Lo vio el autor en el movil el 20 de diciembre de 2026, con una raya de
  // cobertura. Ahora, si hay una version anterior del mismo css/js guardada y
  // la red no contesta en 4 s (o falla), se sirve esa; la nueva se sigue
  // bajando por detras y queda guardada para la proxima.
  evento.respondWith(
    caches.match(peticion).then(function (guardado) {
      if (guardado) return guardado;
      const red = fetch(peticion).then(function (r) {
        return guardar(esMedio ? CACHE_MEDIOS : CACHE_CONCHA, peticion, r,
                       esMedio ? MAX_MEDIOS : 0);
      });
      if (!/\.(css|js)$/.test(url.pathname)) return red;
      evento.waitUntil(red.catch(function () { return null; }));
      return caches.match(peticion, { ignoreSearch: true }).then(function (anterior) {
        if (!anterior) return red;
        return conPlazo(red, 4000).catch(function () { return anterior; });
      });
    })
  );
});

function conPlazo(promesa, ms) {
  return new Promise(function (bien, mal) {
    const reloj = setTimeout(function () { mal(new Error('plazo')); }, ms);
    promesa.then(function (r) { clearTimeout(reloj); bien(r); },
                 function (e) { clearTimeout(reloj); mal(e); });
  });
}
