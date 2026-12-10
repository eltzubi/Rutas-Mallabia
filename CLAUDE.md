# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **Recortado el 10 de diciembre de 2026, a petición del autor**, para que cada sesión gaste menos:
> pasó de 118 KB a unos 30. **No se borró nada**: la historia y el detalle técnico de cada tema
> están, tal cual, en `docs/notas/`. **Antes de tocar un tema, lee su nota**; lo que allí se dio por
> decidido sigue decidido, y no se vuelve a proponer.

## Antes de tocar un tema, lee su nota

| Si vas a tocar… | Lee |
|---|---|
| el mapa (capas, trazados, rebordes, grosor, ficha al abrir una ruta, pastillas de km, tira de rutas, perfil de alturas) | `docs/notas/mapa.md` |
| la portada (orden de tarjetas, «Nueva», tallas de foto, panel de información, atajos, filtros, compartir, nº de rutas) | `docs/notas/portada.md` |
| el lápiz / dibujar un trazado, la red de caminos | `docs/notas/lapiz.md` |
| el tiempo, Euskalmet, el aviso legal, el iframe de Google, cualquier servicio de fuera | `docs/notas/tiempo-y-terceros.md` |
| build y su caché, fotos y sus scripts, `check_site.py`, sitemap, hreflang, service worker, tema claro/oscuro | `docs/notas/build-fotos-offline.md` |
| `preguntas.html` y la guía con capturas | `docs/notas/preguntas.md` |

`docs/` no se publica (`_config.yml` y `robots.txt`).

## Decididas: no volver a proponerlas (el porqué, en su nota)

- Capas del mapa: IGN, **Bici** (abre en portada y fichas), **Topo** (OpenTopoMap; abre en `agua.html`), Satélite. «Euskadi» salió el 28-oct-2026; la lista de descartados está en `mapa.md`. Al tocar capas hay cuatro sitios: `map.js`, `agua.js`, `check_site.py`, `test_ui.cjs`.
- Waymarked Trails: quitado a petición del autor. No volver a ponerlo.
- Los trazados NO se quitan del mapa de la portada.
- «Terreno» (`TECNICA`) lo pone el autor ruta a ruta; no derivarlo de «Superficie».
- Sin JSON-LD `FAQPage` en preguntas. Sin Leaflet.markercluster. Ninguna librería ni tercero nuevo sin que lo diga el autor.
- Las teselas del mapa no se guardan en caché.
- Lo de «Content rules» de abajo (kilómetros de los waypoints, intxorta, longa, garaimaguna, Arrierreka…).

## Al publicar una ruta nueva (resumen; el detalle, en las notas y más abajo)

- `PAGES` en `src/build.py` y `ROUTE_PAGES`/`PAGES` en `src/i18n/make_eu.py`.
- `scripts/make_map_data.py` → luego `scripts/make_alturas.py`.
- `scripts/make_card_thumbs.py`, `scripts/make_card_maps.py`, `scripts/make_places.py`.
- Tarjeta arriba de la rejilla (las seis primeras alternan bici/a pie) y `ULTIMA_ENTRADA` en `build.py`.
- Copiar `data/trailhead.json` y `data/rutas.json` al repositorio **trabakutik-gps-pruebas** y subirlos.
- Si la ruta es una carrera, añadirla a la lista de carreras de `preguntas.html` (y su clave en `eu.py`).
- `make_eu.py` → `build.py` → `driver.py verifica`, y `driver.py todo` para una página nueva.

**Idioma: responde siempre en castellano**, incluidos los avisos intermedios, los mensajes de commit y
las pull requests. El euskera solo para los textos de la web en euskera.

**Cuando el autor pide un cambio, en cuanto esta resuelto y comprobado se sube sin volver a preguntar.** Lo pidio el 15 de noviembre de 2026: «si te pido cambios, subes; no tienes que estar pidiendo otra vez "sube", siempre que hayas solucionado algo y no te hayas inventado nada, sin avisarme». Vale para lo que el pide, no para cambios que se te ocurran a ti: esos se proponen y se espera.

**Y al autor se le habla de tu, no de usted.** Lo pidio el 9 de noviembre de 2026 con esas
palabras: «no me hables de usted». Vale para todo lo que el lee, no para los textos de la web,
que tienen su propio tono.

## What this is

A static site of hiking/biking routes around Mallabia (Bizkaia), documented on the ground with real
data (GPX tracks, own photos). Bilingual (Spanish + Basque). Published via GitHub Pages (custom domain, see `CNAME`) at
https://trabakutik.com/ from the repo root — every root-level `.html`/`.css`/`.js`
file is a **build artifact**. Never hand-edit them; edit the sources in `src/` and rebuild.

GitHub Pages would otherwise publish the repo verbatim, so `_config.yml` keeps the sources out of the site
(`src/*.html`, `src/css|js|fonts|i18n`, `scripts/`, `CLAUDE.md`, `README.md`) and `robots.txt` says the same to
crawlers. What stays published from `src/` are the **downloads** — `src/*.gpx`, `src/*.kml` and
`src/todas-las-rutas.zip` are linked from every route page — so don't add anything to those exclusion lists
without checking nothing links to it.

## Build commands

After editing any Spanish source text, always run both, in this order:

```
python3 src/i18n/make_eu.py    # regenerate Basque pages from src/i18n/eu.py; FAILS if Spanish text drifted
python3 src/build.py           # assemble both languages into root .html/.css/.js + sitemap.xml
```

`make_eu.py` deliberately refuses to run (`SystemExit`) if a translation-table key in `src/i18n/eu.py`
no longer matches the Spanish source verbatim — that's the signal a Spanish edit needs its Basque
counterpart updated too. Fix `eu.py`, re-run. It also scans the generated Basque output for a fixed
list of Spanish "tell" words (`SPANISH_TELLS`) to catch anything the tables missed, including inside
attribute values like `alt`/`title`/`data-marker-title`.

`build.py` also validates HTML entities (catches things like `case&riacute;os` — a letter swallowed
into an entity name) and fails loudly if it finds one.

**Y comprueba la copia de `trailhead.json` que lleva el navegador GPS.** El boton «Navegar
esta ruta» de cada ficha apunta a `nuevo.html?ruta=<slug>` del repositorio
**trabakutik-gps-pruebas**, y esa pagina resuelve el slug contra **su propia copia** de
`data/trailhead.json`, no contra la de la web. Al publicar `zengotitagarai` esa copia se quedo en
68 rutas: el slug no estaba y el boton se quedaba cargando para siempre, sin que lo avisara nada
—ni el build ni estas comprobaciones, porque el fallo vive en otro repositorio—. Ahora
`check_site.py` busca el repositorio al lado de este (o donde diga `TRABAKUTIK_GPS=<ruta>`) y
**falla** nombrando la ruta que falta. Si no lo encuentra lo dice con un `AVISO`, como con el
domicilio: en GitHub Actions no va a estar y un aviso no puede tumbar el build por algo que alli
no se puede mirar. **Al publicar una ruta hay que copiar `data/trailhead.json` **y `data/rutas.json`** a ese
repositorio y subirlos tambien**: el primero para que el boton encuentre la ruta, el segundo
porque de ahi saca el navegador los **titulos** de su lista. Sin el enseñaba el nombre del
archivo —«zengotitagarai», «askakosantakataline»— y no se sabia de que ruta se trataba.
`check_site.py` comprueba los dos.

It also does not check the waypoint kilometres in the elevation-profile markers — see the note in
"Content rules" about them still being on the old distance basis.

There is no linter or package manifest — this is plain Python (stdlib only) + hand-written
HTML/CSS/JS with no build tooling beyond the scripts above.

## Architecture

**Page assembly.** Each page is a `<name>_head.html` + `<name>_tail.html` pair in `src/`. `build.py`
concatenates the pair and writes it to the repo root. The home page is `mallabia` → `index.html`
(so GitHub Pages serves it at `/`); every other page keeps its own name (`trabakua.html`,
`egoarbitza.html`, etc.) as a real, independently loadable, bookmarkable file — not an SPA route.
`PAGES` at the top of `src/build.py` is the authoritative page list; **adding a new route page means
adding its name there too** (and to `ROUTE_PAGES`/`PAGES` in `src/i18n/make_eu.py`).

**One card per route, newest first — except the top few, which alternate activity.** The home
page lists every route exactly once, in `#routeResults` inside `src/mallabia_tail.html`. Below the
top section, cards are ordered from most recently added to oldest — **a new route goes at the top
of that grid**. No separate "latest routes" block and no route repeated in two places: the order
itself is what says which ones are new.

The exception, by explicit user request: the first six cards (the two visible grid rows on a wide
screen, three columns each — see "Rejilla de tarjetas...") are hand-interleaved bici/senderismo so
the top of the grid doesn't show a run of same-activity cards, instead of strict recency. When a
new route is added, insert it among those six by activity (swap it in for the oldest card of the
same activity currently there, pushing that one down to resume its place in the plain-recency
tail) rather than always slotting it first — recompute the interleave by hand, there's no script
for this. Position 7 onward stays pure recency, untouched.

**Bilingual generation, not duplication.** Only the Spanish `_head.html`/`_tail.html` files are
hand-written. The Basque `*_head.eu.html`/`*_tail.eu.html` are generated by
`src/i18n/make_eu.py` from string tables in `src/i18n/eu.py` (`COMMON` + `ROUTE` shared across pages,
plus a per-page dict such as `EGOARBITZA`, wired up via `PAGE_STRINGS`, `TITLES`, `DESCRIPTIONS`).
**Never edit an `*.eu.html` file directly — it gets overwritten.** To reword Basque text, edit
`eu.py`. Internal links between pages (`href="urko.html"`) are auto-swapped to the Basque
counterpart (`href="urko.eu.html"`) by `EU_OF` in `make_eu.py` — write plain `.html` hrefs in both
the Spanish source and the `eu.py` translation values, never the `.eu.html` form by hand.

**No third parties.** The fonts were already self-hosted; **Leaflet is too**, in `src/vendor/leaflet`
(copied to `vendor/leaflet` by `build.py`). It is the official 1.9.4 distribution, unmodified: its bytes
match the SRI hashes the HTML used to declare while it came from jsdelivr, so it is exactly the same code
that was already being served — only now without a CDN seeing every visitor's IP, and without the map
going blank on 112 pages if that CDN has a bad day. `check_site.py` fails if any `<script src>` or
`<link rel=stylesheet|preconnect|preload>` ever points off-site again. Two things are still fetched
from outside, both by the JS and never by the HTML: the **map tiles**, and the **weather forecast**
(see below). Nothing else may be added without the user saying so.

**Cuando el autor escribe el texto, manda el que escriba primero — y puede ser el euskera.** En
`zaldutrail` dio su versión en castellano, luego la reescribió entera en **euskera** y dijo: «el
euskera prioriza; si quieres dale el mismo tono al castellano». Así que el euskera entró tal cual
—sólo se le pusieron los `<b>` en los mismos nombres y se normalizó un guion que no se parte
(U+2011) en «erritmo-aldaketetan»— y el **castellano se rehízo detrás** para ir en paralelo: los
mismos nueve párrafos, el mismo tono. Es al revés de lo normal en esta web, donde el castellano es
la fuente y `eu.py` la traducción, pero la tabla funciona igual: la clave es el castellano y el
valor su párrafo en euskera.

Lo que no funcionó, por si vuelve a pasar: su euskera agrupaba los párrafos de otra manera (nueve
frente a once del castellano), y no hay correspondencia uno a uno. Se probó una clave única con el
bloque entero —`make_eu` sustituye cadenas literales de más larga a más corta, así que entra la
primera y vale—, pero deja un diccionario ilegible. **Lo que vale es rehacer el castellano con los
mismos cortes que el euskera** y volver a emparejar párrafo a párrafo.

Y **el título no se traduce, se escribe dos veces**: el suyo en euskera era «Zaldibarko mendietan
barrena, gogorra eta ederra», y pasarlo al castellano como «por los montes de Zaldibar, dura y
hermosa» le sonó **hortera**. El castellano volvió al que él había escrito, «una ruta exigente por
los montes de Zaldibar», y el euskera se quedó con el suyo. Las dos lenguas pueden tener títulos
distintos; lo que no puede es inventarse uno en castellano a partir del otro.

**Route data pipeline.** Each route has a `src/<name>.gpx` (the real recorded track) and a
`data/<name>.json` (`tracks[].points` lat/lon pairs + `marker`/`waypoints`, consumed by
`src/js/map.js` via `data-map-src` on the page's map container). Those points are written by
`python3 scripts/make_map_data.py`, which also rewrites `data/trailhead.json` — **re-run it after
adding or replacing any GPX.** It simplifies with Douglas-Peucker (1 m on a route page, 10 m on the
home overview, which is seen far away), not by keeping one point in N. Decimation was what made the
tracks look hand-drawn: the site used to draw 16.556 of the GPXs' 427.501 points, 4%, and every bend
came out as a straight line. Keep it that way — the whole of `data/` is 2 MB on a 587 MB site, and
the heaviest route map is 53 kB. The elevation-profile SVG in the
route hero and the numbered waypoint markers are derived from the GPX by hand (Haversine cumulative
distance, local-maxima detection for peaks) when a page is built — there's no script that regenerates
them automatically; distance/elevation-gain figures in `.facts` are meant to reflect the real GPX, not
invented numbers. `data/trailhead.json` holds every route's track for the home-page overview map.
`src/js/map.js` reads waypoint labels straight from the page's already-rendered `.elev-legend` items
(not duplicated in the JSON), and derives the route's compass heading itself.

**Desde el 3 de noviembre de 2026 los GPX de esta zona salen y llegan a Trabakua, y lo garantiza
el autor en origen.** Sus palabras: «los últimos GPX salen y llegan a Trabakua. A partir de ahora
será así. Siempre que sean de esta zona, a Trabakua; ninguna saldrá de casa, si saliera os avisaré
siempre». Comprobado el día que lo dijo: 54 de los 70 GPX arrancan a menos de 300 m de Trabakua, y
los 16 restantes son de otras zonas (Ahuntzen a 9,5 km, Markina a 7,5), que es lo que él mismo
acota con «de esta zona».

**Qué cambia:** no hace falta pedirle que pase `por_la_general.py --revisa` cada vez que publica una
ruta nueva. Lo estaba haciendo y es ruido: el problema se evita en origen. **Si el autor no dice nada, despreocúpate: no hay que comprobar nada ni pedirle que compruebe nada.** Él avisa si alguna sale de su casa; mientras no avise, se da por bueno. Son sus palabras: «si algunas saliera de mi casa lo avisaré, si no despreocuparos». **Qué NO cambia:** el
script, la comprobación de `check_site.py` y el AVISO cuando falta `.punto-privado.json` se quedan
tal cual. No cuestan nada y son la red por si algún día entra un track de otra procedencia -uno que
le pasen, o uno viejo-. Si él avisa de que una ruta sale de casa, entonces sí: `por_la_general.py`.

**A GPX must never start or end at the user's house, and must never go in front of it — always
along the BI-633.** Standing instruction, for every route. Two earlier attempts at this got it wrong
and both shipped, so read this before touching any track near Trabakua:

- The old rule measured **isolation from the trail network** (is the first point within ~90 m of
  another route's track?). It reads 0-5 m here, because the house fronts a road a dozen routes use,
  so it passed everything. Don't use it.
- The second attempt measured **distance from the house, point by point**. That also passed, for two
  reasons. First, what the map draws is the **straight lines between points**, and cutting a piece out
  and splicing another in left chords of up to 40 m that crossed the bend and went through ground the
  track had no point on. Second, beside the house there are **two ways that reach the same place**: the
  BI-633, and the author's own road, which leaves it, passes in front of the house about 25 m away and
  rejoins it 110 m to the south-west. Both sit a similar distance from the house, so distance alone
  cannot tell them apart.

What holds: **galdaramiño is the reference the author approved**, and it passes 39 m from the house.
`scripts/por_la_general.py` replaces a track's whole neighbourhood of the house with galdaramiño's own
points, stitched at two places where the track is already on the road (under 8 m), with the stitch ends
computed on the line rather than rounded to the nearest vertex. So the passage in front of the house is,
point for point, galdaramiño — there is no invented geometry. It is idempotent: running it twice changes
nothing the second time. `scripts/check_site.py` checks **segments, not points**: near the house no
segment may stray 15 m from the BI-633 nor be longer than 15 m. The margins live in
`scripts/.punto-privado.json`, which is **excluded from git** because this repository is public —
without it both scripts skip themselves and say so.

Mixing two recordings makes the per-point `<time>` false, so the splice drops it, as was already done in
sancristobaloiz, muniozguren and santaeufemia. Everything downstream shifts with the track and has to be
regenerated: `make_kml.py`, `make_map_data.py`, `rehaz_perfil.py` (profile, numbered points, distance),
`bundle_gpx.py`, the distance on the card and in the home page's `data-distance-km`, the kilometres the
body copy quotes for each numbered point, and the Basque behind all of them. The cumulative elevation
gain does **not** change: it comes from the route's own source, not from the GPX.

`scripts/rehaz_perfil.py` has two locks worth knowing about. It keeps the nine routes on the old
kilometre basis untouched (see "Content rules"), and it refuses to redraw a profile that is not drawn
with the 161-evenly-spaced-sample convention — trabakuamallabia's has 201 samples spaced by track point
and separated by spaces, and redrawing it would restyle it rather than correct it. It also picks which
**pass** a numbered point belongs to by the kilometre the author already wrote, not by the nearest point
on the track: trabakuamallabia goes through Zengotita at km 3,67 and again at km 14,71, and the nearest
point is the second one.

**Huge generated files.** Once a route page has embedded photos, `*_tail.html` and
`fonts/inline_fonts.css` contain very long base64 lines. **Do not open these with a plain read/edit
that loads the whole file, and do not print them in full** — filter by line length first (e.g. only
lines under ~300 chars) to find the real markup, and prefer targeted string replacement over
whole-file rewrites.

## Verifying changes

There's no automated test suite — verification is manual:

- After any Spanish text edit: `make_eu.py` (zero errors) → `build.py`, then check the rendered
  Spanish *and* Basque output (`grep`/read the generated root `.html`, not just the source) before
  committing.
- For layout/CSS/map changes: check with Playwright at multiple widths (at least 320, 390, 768,
  1280px) for horizontal overflow, and actually look at screenshots — not just the code — before
  calling it done. A local server (`python3 -m http.server` from the repo root) is enough to preview
  the built site.
- `git status` after `build.py` before committing — it regenerates files across the whole tree, so it's
  easy to accidentally stage an unrelated change. `optimize_images.py` no longer rewrites untouched
  photos, but check anyway after `--force`.
- **Una sola orden para verificar, y se mira su código de salida:**
  `python3 .claude/skills/run-rutas-mallabia/driver.py verifica` (todo, ~3 min) o
  `verifica --rapido` (sin navegador, ~50 s). Termina en una línea: `VERIFICACION CORRECTA (N pasos)`
  o `VERIFICACION FALLIDA: <pasos>`, con código 0 o 1. **No encadenes las comprobaciones a mano con
  `| grep … && echo "TODO CORRECTO"`**: `grep` sale con éxito por haber *encontrado* la línea, diga
  «fail 0» o «fail 1», y por eso el 18 de octubre una misma salida dijo «# fail 1» y debajo «TODO
  CORRECTO». Si lo que escribes acaba en `&& echo` algo, estás a punto de repetir ese fallo.
- **For a brand-new route page, or one you're doing major surgery on: before calling it done, diff
  its `_tail.html` structurally against a known-good page's (e.g. `arteta_tail.html`), and run
  `python3 .claude/skills/run-rutas-mallabia/driver.py todo`, which opens the built site in a real
  browser and checks layout at four widths in both themes, the search and filters, the map, the hero
  colours and the offline mode.** `trabakuamallabia` shipped missing the map/JS, the `<footer>`, the
  `#toTop` button, the elevation-profile markers, with a duplicated icon and untranslated strings —
  none of it caught because each fix only checked the one thing just reported, never the whole page
  against the template every other route already follows. Checking piecemeal, one user-reported bug
  at a time, is what let all of that ship in the first place — don't repeat it.

## Content rules

- **The waypoint kilometres stay as they are — decided, do not "fix" them.** Commit `e4967121`
  corrected the total distance of 17 routes against their GPX (e.g. trabakua 16,5 → 15,65 km) without
  recomputing the per-waypoint kilometres in the elevation-profile markers (`<g class="elev-marker">
  <title>Name · X km · Y m</title>`). 35 of the site's 239 waypoints therefore sit between +0,30 and
  +0,84 km ahead of where that point falls on the current track, every deviation positive; on trabakua
  all six match the old basis exactly (16,5/15,65 = 1,054, and 6,45 × 1,054 = 6,8, the figure on the
  page). Affected: sancristobal, trabakua, urregarai, zengotitagane, egoarbitza, kalamua, urko, arteta,
  zenarruza. **The user has looked at this and decided to leave them.** Recomputing them would also move
  each marker's `cx`, changing the elevation profile of nine pages. Don't raise it again or change it
  unless he asks; `check_site.py` deliberately does not check it.

- **Unos metros de diferencia en un track no son un error: no los trates como tal.** Lo dijo el autor
  con todas las letras — «100 o 300 metros no me llevan a nada» — y tiene razón: a quien usa la web
  para ir al monte, un tramo que en el mapa va por la recta en vez de por la curva no le cambia nada.
  No es un fallo que haya que arreglar ni que avisar. Lo que sí son fallos, y hay que seguir diciendo,
  son los datos que **contradicen** la realidad: una distancia que no cuadra con el GPX, un nombre de
  sitio equivocado, una fuente que no existe. Esto vale igual para las **alturas**: un GPS tiene
  error de hasta 15 m, así que si una cumbre aparece con 795, 791 y 783 m en tres sitios distintos,
  es el mismo monte y no hay nada que contrastar ni que avisar. No descartes una fuente por eso.
- **Los dos tracks que quedan con tramos rectos están decididos: no los vuelvas a plantear.**
  `intxorta` tiene un corte de grabación de 644 m al principio y **ninguna otra ruta recorre ese tramo
  entero**, así que cerrarlo exigiría inventarse el enlace. **El original de Wikiloc trae el mismo
  corte**: el autor lo bajó el 20-oct-2026 y lleva el salto exacto, entre (43.20953,-2.54842) y
  (43.21143,-2.55592), 644,4 m, los mismos metros y las mismas coordenadas. No es que el repositorio
  tenga una copia recortada: es que el aparato dejó de grabar ese día. No hay nada que recuperar. `longa` no tiene cortes: es una ruta
  **trazada en Wikiloc, no grabada** (81 puntos/km, sin `<time>`, cierra el círculo a 0,00 m exactos),
  y su descarga de Wikiloc es byte a byte la que ya está en `src/longa.gpx`, así que no hay original
  mejor que recuperar. Sus 52 tramos rectos son como se trazó. Déjalo estar salvo que él lo saque.
- **`garaimaguna` nombra Maguna en su título y la ruta pasa a 329 m. Está medido y NO es un error:
  no volver a sacarlo.** Se midieron los 96 lugares nombrados en los títulos de todas las rutas
  contra su propio GPX (de cada nombre repetido, el más cercano): la mediana es **16 m**, pero
  `argineta` nombra **Trabakua a 763 m**, `iturreta` y `exigente` nombran **Barinaga a 495 m**, y 16
  de 96 pasan de 150 m. Los títulos de esta web nombran los sitios por los que la ruta **pasa**, no
  sólo los que pisa, y 329 m queda dentro de lo normal. El punto numerado, que es donde el dato
  tiene que ser exacto, ya dice «Cerca de Maguna». Esto se le planteó al autor tres veces como si
  fuera un fallo antes de molestarse en medirlo.

- **«Los canales de Arrierreka» (garaiurdaixa) es correcto: no volver a dudarlo.** El autor
  pregunto por que los dos canales llevan el mismo nombre si no son ramas de uno solo, y el nombre
  resulto bueno: **los dos sacan el agua del Arrierreka**, medido sobre los datos de OpenStreetMap
  en bruto -- la toma del canal de abajo esta a **12 m** del arroyo y el nacedero, que es la
  cabecera del de arriba, a **2 m**; las dos tomas distan 553 m del mismo cauce. Son dos
  conducciones independientes que acaban las dos en la central de Patala, no dos ramas de una,
  y eso ya lo dice la ficha del canal de abajo.

  **La trampa, y por eso se escribe aqui:** preguntar a Nominatim por «Arrierreka» devuelve **solo
  el tramo de abajo** (way 678188830, de 43,1688 a 43,1979 N, Berriz y Abadino), que se acaba por
  debajo de los canales, y con ese dato salen 650 m y 1,3 km y parece que el nombre esta mal. El
  arroyo esta **partido en dos ways** y el de arriba (926638678) llega hasta 43,217 N. Para esto
  no vale Nominatim: hay que bajar el recuadro entero con
  `api.openstreetmap.org/api/0.6/map.json?bbox=...` y mirar la geometria. Overpass llevaba dias
  sin responder cuando se comprobo. Los dos canales si estan en el mapa, como `waterway=ditch`,
  pero **sin nombre**.

- **Si falta `scripts/.punto-privado.json`, `check_site.py` lo dice ahora.** Esa comprobación —la
  única instrucción permanente del autor sobre los tracks— se saltaba **en silencio** cuando el
  fichero no estaba, y las 14.023 comprobaciones salían correctas sin haberla hecho ni una vez.
  Ahora imprime `AVISO:` y lo cuenta al pie. No tumba el build a propósito: sin el fichero no hay
  nada que comprobar, y en GitHub Actions tampoco va a estar.

- **Un nombre de sitio en la prosa tiene que estar donde dice el texto que pasamos, y el criterio ya
  existe: el de `make_places.py`.** Un `locality` entra si el track pasa a menos de **70 m**, un
  `hamlet` o un barrio a 200, una cima a 60. Montando la ficha de `zaldutrail` se colaron en el
  cuerpo seis topónimos de OpenStreetMap que ese mismo criterio ya había rechazado — Arkatxe a
  399 m, Zabaldiak a 335, Aginde a 244, Potzueta a 243, Aginaga a 224 y Berrenguren a 104 — y el
  autor los sacó: «¿merece la pena meter estos nombres?». No. Un caserío suelto a 300 m no lo ve
  quien va por el camino, no ayuda a orientarse y afirma algo que los datos no dan. Los nombres
  eran reales; la afirmación, no. Para los **títulos** la regla es otra y más laxa (ver
  `garaimaguna` más arriba): ahí se nombra por donde la ruta pasa, no sólo lo que pisa.

- **Que un sitio no salga en `scripts/osm/` no quiere decir que no exista: la consulta sólo baja
  PUNTOS.** El autor preguntó si el barrio del km 18,1 de `zaldutrail` podía ser **Gazaga**, y la
  copia de OSM no tenía ningún Gazaga. Lo tenía, pero como **área administrativa**, y
  `places.json`/`pois.json` sólo traen nodos. Se vio preguntándole a Nominatim por la ermita: su
  dirección completa es «Ermita de San Lorenzo de Urizar, Bizkaiko Golkoko Autobidea, **Gatzaga**,
  Zaldibar», y el mapa de Wikiloc rotula ahí mismo «Lugar Bo. Gazaga». Antes de dar un topónimo por
  inexistente, preguntar a Nominatim por la dirección completa de algo que sí esté en ese punto.

- Never invent route facts (distances, elevations, place names, waypoint order, water sources). This
  site documents real, personally-verified routes; when a detail is uncertain, ask rather than guess.
- **Always tell the user about missing data or factual errors you notice, even when they didn't ask
  and even when it's outside the task at hand.** He has asked for this explicitly: a page missing
  something every other page has (numbered waypoints, a card photo, an `og:image`), a figure that
  doesn't match the GPX, a place name that doesn't match the map, a stale generated file. Say it
  plainly, with the evidence, and let him decide — don't quietly fix a *fact* and don't quietly let
  it pass. Verify against a primary source first (the GPX itself, OpenStreetMap by coordinates,
  the built output) so the report is a finding and not a hunch.
- **Never reword text he didn't ask you to touch.** Adding a photo means: process it, add the
  gallery item, write its `alt` in both languages. It does *not* mean improving the neighbouring
  alts, retitling anything, or rewriting a paragraph because you now know more — he has asked for
  this explicitly. Same for a route text: change the sentence he pointed at, nothing else. When a
  nearby text looks wrong or improvable, say so and let him decide (see the rule above); don't
  fold the edit into an unrelated change.
- Cross-reference other routes by name where the text mentions them (e.g. "el mismo pico de la ruta de
  `<a href="arietzu.html">Osmagain y Arietzu</a>`") using a plain `.html` href, letting `make_eu.py`'s
  `EU_OF` swap handle the Basque variant.
- **The cement climb from Osma to Zengotitagane is hard for a normal (non-electric) bike.** Standing
  instruction from the user: whenever a route's track uses this climb, say so in the short "para quién
  es" summary (not necessarily in the user's own narrative body-copy, which stays near-verbatim per the
  rule above) — e.g. "la subida de cemento desde Osma hasta Zengotitagane es dura para una bici normal,
  recomendable con e-bike." First applied on `axmakurandikoa`.

## Basque translation style

The user has repeatedly rewritten machine-drafted Basque body text with their own preferred wording.
When writing or revising Basque route text, favor their established tone and word choices over a
literal/formal translation:

- Natural, friendly, close-to-spoken register — not a stiff calque of the Spanish sentence structure.
  It's fine to reorder a sentence or split/merge clauses if that reads better in Basque, as long as no
  fact changes.
- Preferred vocabulary: **"eolikoak"** as the standalone noun for wind turbines (not "aerosorgailuak"),
  except inside a "parke eolikoaren aerosorgailuak/aerosorgailuek" construction, where "aerosorgailu"
  is the correct head noun and "eoliko" already modifies "parke" — don't double up on "eoliko" there.
  "Haize-errotak" is also an accepted alternative in some contexts, by the user's own choice. Always
  **"zirkuitua"** for "circuito" (never "zirkulua").
- Bold placement on inflected words: bold only the stem and leave the case suffix outside, e.g.
  `<b>Egoarbitza</b>rako`, `<b>San Migel</b>eko`, `<b>Kalamua</b>ko`, matching the pattern already used
  throughout `eu.py` — not `<b>Egoarbitzarako</b>`.
- Use plain ASCII hyphens (`-`) and apostrophes; normalize any non-breaking hyphen (U+2011) or curly
  punctuation that shows up in dictated text before it lands in `eu.py`.
- When the user pastes a full replacement paragraph in Basque, treat it as close to final: reuse it
  near-verbatim, re-inserting only the `<b>`/`<a>` tags at the equivalent spots and fixing the items
  above — don't rewrite their phrasing back toward a more literal translation.
