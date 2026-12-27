# Build, fotos, comprobaciones, sitemap, hreflang, offline y tema

> Movido tal cual desde `CLAUDE.md` el 10 de diciembre de 2026 para que no se
> cargue en cada sesión. Es historia y detalle técnico: léelo antes de tocar este tema.
> Lo que aquí se da por decidido sigue decidido.

**`build.py` tarda 1,5-1,7 s, no 85.** El 99% del build se iba en una sola cuenta: las «Rutas por esta
zona» comparaban punto a punto los tracks de las 60 rutas, 165.054.409 distancias en Python puro por
construcción. Esa cuenta sólo depende de `data/trailhead.json`, así que ahora se guarda calculada en
**`.cache-build/`** (fuera de git y fuera de la web) con la huella sha256 del fichero del que sale: si
cambias un track, la huella no coincide y se recalcula entera; si no, se lee del disco. Lo mismo con
las celdas de cada GPX (`celdas.json`, huella del propio `.gpx`), que costaban 2 s de analizar los
60 GPX (51 MB de XML), y las fechas del sitemap, que eran 64 llamadas a `git log` y ahora son una sola pasada.
**La carpeta `.cache-build/` se puede borrar entera sin perder nada**: la siguiente construcción la
rehace (6 s en frío). Si tocas los umbrales de `vecinas_cercanas` o el muestreo de `_cobertura`,
no hace falta acordarse de nada: la clave se forma con los propios
valores (`_UMBRAL_CERCA`, `_UMBRAL_LEJOS`, `_MUESTRA_A`, `_MUESTRA_B`, `_CELDA`, `_CELDA_PASO`) y
cambiar cualquiera caduca la caché sola. `_SOLAPES_VERSION` y `_CELDAS_VERSION` están para forzarlo
a mano si alguna vez cambia el *algoritmo* sin cambiar ninguna constante.

La poda de `_cobertura` (saltarse los puntos cuya latitud ya los deja fuera del umbral) es **exacta,
no una aproximación**: la distancia nunca es menor que su componente norte-sur. Se comprobó par por
par — los 1.767 pares dan exactamente los mismos dos números que antes, y una
comparación exhaustiva de las 3.540 parejas ordenadas × los dos umbrales tampoco encuentra ni una
diferencia — y la huella sha256 de los
151 ficheros publicados es idéntica.

Other scripts:

```
python3 scripts/optimize_images.py    # resize the master JPEGs to MAX_SIDE=1600px, recompress, write .webp
python3 scripts/make_wide_variants.py # img/<name>-800.{webp,jpg}: what the gallery actually serves
python3 scripts/make_card_thumbs.py   # img/<name>-card.{jpg,webp}: the home page's card photos
```

**Where the photos live.** The 1600 px master JPEGs are in **`img/orig/`, which is not published**
(`_config.yml` excludes it) — nobody was downloading them: the galleries serve WebP through
`<source type="image/webp">`, the `<img src>` is only a fallback and now points at the 800 px JPEG,
and the lightbox's `data-lightbox-src` is the full-size `.webp` (`src/js/app.js` falls back to
`-800.jpg` on error). That took the published site from 529 to 393 MB of GitHub Pages' 1 GB limit.
**The 57 masters still sitting in `img/` are the ones each route declares as `og:image`** — the
social preview has to be a real, downloadable URL at a decent size, so those stay. So a master is in
one of two places and the scripts look in both (`optimize_images.py`, `make_wide_variants.py`,
`make_card_thumbs.py`); anything they generate always lands in `img/`, never in `img/orig/`.
`check_site.py` now verifies that every `src`/`srcset`/`data-lightbox-src` in both languages exists
**and is not inside an excluded path** — a reference to a master would work locally and 404 on the
real site, which is exactly the mistake this guards against.

**Las fotos grandes, en `trabakutik-fotos` (27 dic 2026).** La web iba por 761 MB de 1.024 y las `.webp` de
1600 px eran 333. El autor creó `eltzubi/trabakutik-fotos`, con su propio GitHub Pages, y allí viven 1.048; la
web se quedó en 428 MB. En `src/` no cambia nada: `build.py` (`pon_fotos_fuera`) pone la dirección de las
apuntadas en `scripts/fotos-fuera.json`, solo en `data-lightbox-src` y `srcset`. Se quedan en `img/` las que no
tienen `-800.webp` (las pide el navegador GPS) y las que salen en `og:image` o JSON-LD. `sw.js` las guarda igual
que las demás y, si no hay copia ni red, enseña la de 800. **Las `-800.jpg` no se borran**: el autor lo
descartó ese día, por lo poco que libera; las usan el `<img src>` y los navegadores sin WebP.

`make_card_thumbs.py` is the one to re-run when a route joins the home page: the card `<picture>` points at
`img/<name>-card.webp` (a 1100 px, 16:10 centre crop — the same crop `object-fit:cover` was doing in the
browser), not at the full 1600 px photo. Without it the new card has no image. Everything below the first two
cards is `loading="lazy"`, so the home page loads ~0.6 MB instead of ~6.6 MB.

`optimize_images.py` only touches what needs it. It keeps a register of what it wrote in
`img/.optimized.json` and skips any photo whose `.jpg` and `.webp` still match that register, so a run
after adding one photo processes that photo and leaves the other 565 alone. This matters for two reasons:
re-encoding an already-processed JPEG produces **different bytes every time** (1,026 new blobs per run —
that's where the hundreds of MB of git history came from) and it also degrades the photo a little more
each pass, because it re-quantizes an already-quantized image. Pass `--force` to reprocess everything
anyway. It also skips `-card` and `-800` files (`EXCLUIR`), which belong to the two scripts below: running
it over a `<name>-card.jpg` used to overwrite that card's `.webp` with a worse, heavier one.

`make_card_thumbs.py` derives its output from the master `<name>.jpg` (in `img/` or `img/orig/`) rather
than from its own previous output, so it is deterministic: re-running it rewrites byte-identical files and git sees no change.

```
node scripts/test_lapiz.cjs            # el lapiz, en un navegador de verdad y con la red entera
python3 scripts/check_caminos.py       # la red de caminos: en cuantos trozos esta y que cubre
python3 scripts/check_site.py          # 9.236 comprobaciones sobre el sitio ya construido
python3 scripts/make_icons.py          # icon-192.png / icon-512.png desde favicon.svg
```

```
python3 scripts/make_places.py         # data-places de cada tarjeta: lugares por los que pasa su track
python3 scripts/make_alturas.py        # data/alturas.json: la altura de cada punto del mapa de la portada
```

```
python3 scripts/make_card_maps.py      # img/mapa-<ruta>.webp: la miniatura de mapa de cada tarjeta
```

`make_card_maps.py` dibuja, con MapLibre y **OpenFreeMap** dentro del Chromium del driver, la miniatura
de mapa que lleva cada tarjeta de la portada en la esquina de la foto: el track sobre un mapa de verdad,
con la salida marcada y los nombres de los pueblos por los que pasa. **Hay que volver a pasarlo al meter
una ruta nueva**; si falta la imagen, `build.py` lo avisa por pantalla y esa tarjeta se queda sin
miniatura (no sale un hueco roto). El mapa sale de OpenFreeMap y no del IGN ni de OpenStreetMap porque
es de los pocos que **deja guardar las teselas** — las de los otros dos lo prohiben sus condiciones de
uso. La atribucion va al pie de la portada. Se quitan del mapa los iconos, los numeros de carretera y
los nombres de calle: cada uno de esos rotulos le quitaba el sitio a un nombre de pueblo. Donde
alrededor no hay nada registrado en OpenStreetMap (longaurjauziak, por ejemplo) no sale ningun nombre,
y es correcto que no salga.

`make_places.py` feeds the home-page search. For every card it writes `data-places` (never shown, only
searched) with the places its real track (`data/<name>.json`) passes: the hand-written ones already there,
the page's own numbered waypoints, and OpenStreetMap villages, neighbourhoods, localities, peaks, passes,
churches/hermitages and waterfalls within a per-type distance (`MAX_M`). OSM comes from a fixed snapshot in
`scripts/osm/` (query and date in its `LEEME.txt`), so it runs offline and is reproducible. Re-run it when a
route joins the home page. The search itself (`src/js/filters.js`) ignores accents, case and hyphens and
requires every typed word.

`check_site.py` is the closest thing to a test suite: read-only, stdlib only, run it after `build.py`.
Besides the page/marker/download/asset checks it already had, it now contrasts every route page against
its own GPX and against its Basque twin:

- **distance** in `.facts` vs the real track (1% tolerance; today's worst case is 0.7%)
- **min/max altitude** vs the track (8 m; worst case 6 m)
- **same `<a>` and `<picture>` count** in the Spanish and Basque body copy — a missing one means a key in
  `eu.py` swallowed a cross-reference or a responsive image (ahuntzen was missing all six)
- every route page has at least one `<picture>`

It deliberately does **not** check cumulative elevation gain: summing the GPX's climbs raw drifts up to 43%
from the figure on the page, and even smoothed it stays around 9% on average. Those figures come from the
route's own source (Wikiloc, the race organiser) and the page says so. Checking it would only cry wolf.

**El sitemap lleva la fecha de cada página.** `fecha_de_la_fuente()` en `src/build.py` pregunta a
git cuándo se tocó por última vez `<pag>_head.html`/`<pag>_tail.html` y la escribe como `<lastmod>`.
**No vale la fecha de construcción**: un retoque del CSS no cambia lo que cuenta una ruta, y poner la
fecha de hoy en las 118 páginas cada vez que se publica algo es mentirle al buscador — que entonces
deja de hacer caso al dato. Sin git (una copia en zip) devuelve `None` y el sitemap sale sin fechas,
como antes. Ojo: una edición global de las cabeceras o de las colas (un renombrado de etiqueta en las
57 fichas, por ejemplo) sí pone a todas la misma fecha, y es correcto que lo haga.

**hreflang, siempre absoluto.** Las etiquetas `<link rel="alternate" hreflang>` de cada
`*_head.html` llevan la URL completa (`https://trabakutik.com/…`), no el nombre del fichero: Google
pide URL absoluta en hreflang y las relativas se las puede saltar. Van **idénticas en las dos
lenguas** (cada página declara el par entero, más `x-default` apuntando al castellano), y por eso
`make_eu.py` las **aparta** antes de cambiar `https://trabakutik.com/<pag>.html` por su versión en
euskera: si entraran en ese cambio, la línea del castellano acabaría apuntando a la página en
euskera y las dos versiones dirían ser la castellana. El `canonical` de cada página sí apunta a sí
misma, y el sitemap ya llevaba los alternates absolutos.

**«Rutas por esta zona», en el build.** The three neighbouring routes at the foot of each page are
chosen by `vecinas_cercanas()` in `src/build.py` from the real tracks in `data/trailhead.json`
(coverage at 70 m and 250 m, score = shared×4 + nearby, hand-picked `VECINAS_FIJAS` first). This used
to run in the browser: every route page downloaded `data/trailhead.json` (399 kB) **and the whole home
page** (355 kB) to recompute a list that never changes between visits — 754 kB, half the weight of a
route page. Moving it to the build cut a mobile route page from 1.564 to 805 kB, and the list is now
visible to Google and without JavaScript. The Python reproduces the old JS point for point; the
migration was checked by capturing what the browser rendered on all 114 pages first and requiring the
generated HTML to match it exactly. `add_similar_routes` **replaces** a hand-written `next-routes`
block if it finds one (ahuntzen had one, with figures copied by hand that nobody was updating).

**Shared assets, not embedded per-page.** `css/home.css`, `css/route.css`,
`fonts/inline_fonts.css` (self-hosted `@font-face`, base64) and `js/{app,map,filters}.js` live once
in `src/` and are copied to the repo root by `build.py`, referenced by every page via a real `<link>`/
`<script src>` (not inlined), so browsers cache them once across pages. `build.py` appends a content
hash (`?v=<sha256[:8]>`) to each reference so a stale browser cache never pairs old CSS/JS with new
HTML.

**Offline (service worker).** The site is opened on the mountain, where there is no signal, so `sw.js`
makes an already-visited route page work without data: its text, elevation profile, photos and GPX.
`build.py` writes it from `src/js/sw.js`, stamping in a version and the precache list (the CSS/JS with
their `?v=` hashes, the five `.woff2`, `offline.html` and the icon — about 210 kB). Pages and photos are
**not** precached; they are stored as they are visited, which is what keeps it from pulling the site's
400 MB of images.

Strategy: **network-first for pages** (whoever has signal always sees the latest; the stored copy is only
the fallback), cache-first for everything else, since the CSS/JS carry a content hash in the URL.

**Las fotos son la excepcion, y costo un fallo descubrirlo.** Una foto cambiada se publica CON EL
MISMO NOMBRE -el `?v=<hash>` solo lo llevan el css y el js-, asi que con «primero lo guardado» a
secas quien ya la tuviera se quedaba con la vieja **para siempre**. Lo noto el autor el 9 de
noviembre de 2026 al cambiar la foto del amanecer de `garaiurdaixa`: el servidor ya daba la nueva
y en su movil seguia saliendo la anterior. Ahora una foto se sirve de la cache -al instante y sin
cobertura, que es para lo que esta- y **ademas se vuelve a pedir por detras** (`refresca()` en
`src/js/sw.js`), de modo que la siguiente visita ya la ve bien. La peticion de fondo va con el
`fetch` normal y no con `aLaRed()`: asi pasa por la cache del navegador y, con el `max-age=600`
que manda GitHub Pages, lo normal es no tocar la red y cuando la toca es un 304. Se lanza
**antes** del `respondWith`, no dentro de un `.then` posterior, porque `waitUntil` solo vale
mientras el evento sigue vivo.

Medido en un navegador de verdad, cambiando una foto en el servidor con el mismo nombre: con el
service worker **anterior** la foto seguia siendo la vieja visita tras visita; con este, la
primera visita la da vieja y **la segunda ya la nueva**. Los textos iban bien en los dos casos,
que esos ya eran «primero la red». The
shell cache is named after its own hash, so it is dropped whole when any asset changes; the page and
photo caches survive, which is the point. `offline.html` (built from `src/offline.html`, bilingual) is
what a never-visited page falls back to.

**Map tiles are deliberately never cached.** They come from CyclOSM and Spain's IGN —
volunteer-run servers whose usage policy forbids bulk caching. Without signal the track is drawn on an
empty background, not on the map.

A **Waymarked Trails overlay** (the waymarked PR/GR/SL trails on top of the chosen base map) was
built and published on 7 October 2026 and **removed the same day at the user's request** — don't
re-add it. The slope toggle lives **inside `.map-layers`**, after a `.map-layers-sep` hairline: it
was in a second pill below the bar and the author wanted everything in one horizontal row. Only the
route pages have it (the home has no elevations in `trailhead.json`), and `ponExtra` adds the
separator the first time something is appended, so the home's bar stays as it was.

If the service worker ever needs killing, publish a `sw.js` whose whole body is
`self.registration.unregister()`; browsers that already have it will pick that up and detach themselves.

Each language links its own `manifest.webmanifest` / `manifest.es.webmanifest`, differing only in
`start_url`, so installing from the Spanish side opens the Spanish home and not the Basque root.

**Theme.** Dark is the default for first-time visitors; light is the explicit opt-in, stored in
`localStorage` and applied by an inline script at the top of `<head>` (before first paint, to avoid a
flash of the wrong theme). The toggle button's script just flips it and writes back. Every page's inline
script must use the same criterion (`localStorage.getItem(key)==='light'`) — a route page that instead
defaulted to light unless `'dark'` was already stored caused a real bug: the very first page a new
visitor saw looked right, but the toggle button's own init code (`src/js/app.js`) wrote `'dark'` into
storage on that first load, so the second page (or the home page, if visited first) came up dark anyway.

**La portada sin JavaScript con poca cobertura (20 dic 2026).** El autor vio en el móvil, con una raya de
cobertura, la portada «vieja»: era la de ese día pero sin JavaScript (sin INFO, sin filtros, con «Léelo
antes de salir» abierto). Cada publicación cambia el `?v=` de los css/js; el HTML nuevo llega (primero la
red) pero el js nuevo aún no está guardado, y la red tarda o falla. Ahora, para css/js sin copia exacta,
si hay **otra versión del mismo fichero guardada** (`ignoreSearch`) y la red no contesta en **4 s** o
falla, se sirve esa; la nueva se sigue bajando por detrás (`waitUntil`) y queda para la próxima. Medido:
con la red a 10 s, el js llega en 4,0 s y la versión nueva queda guardada. Solo vale desde que el móvil
tiene este `sw.js`.

**«Guardar para el monte» y los recorridos (26 dic 2026).** El botón decía «Listas para el monte» habiendo guardado
solo el HTML: sin red, ni trazado ni GPX. Lo decía incluso sin cobertura, porque `sw.js` contestaba a su `fetch()` con
`offline.html` y un 200. Ahora `app.js` escribe la ficha, su `data/<ruta>.json` y su GPX, más la portada y
`data/rutas.json`, y solo dice «listas» con todo escrito. Las fotos no van (son MB por ruta y `medios-v1` tiene tope).
Los recorridos viven en `datos-v1`, aparte de la concha: dentro de ella, cada publicación con un css o js cambiado los
borraba. Al activarse, `sw.js` pasa los que hubiera en la concha vieja, y de cada fichero deja una sola copia (la de
otro `?v=` es un trazado ya corregido). El enlace del GPX no pasa por el service worker y sin red fallaba aunque
estuviera guardado; de eso se ocupa `app.js`. Lo comprueba `driver.py monte`, que está dentro de `verifica`.
