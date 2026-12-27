# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **Recortado el 10 de diciembre de 2026, a petición del autor**, para que cada sesión gaste menos:
> pasó de 118 KB a unos 20. **No se borró nada**: la historia y el detalle técnico de cada tema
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
| un track o un GPX (la casa y la BI-633, regenerar después), textos que escribe el autor, topónimos y decisiones de contenido | `docs/notas/tracks-y-contenido.md` |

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
- Fotos: `optimize_images.py` y `make_wide_variants.py`, luego `scripts/saca_fotos.py` (lleva las grandes al repositorio **trabakutik-fotos**, al lado de este), push allí **antes** que aquí, y `saca_fotos.py --quita`. En `src/` se sigue escribiendo `img/<foto>.webp`.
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

**`check_site.py` comprueba también el navegador GPS**: que `trabakutik-gps-pruebas` (al lado de este repositorio, o donde diga `TRABAKUTIK_GPS=<ruta>`) tenga al día su copia de `data/trailhead.json` y `data/rutas.json`; si no lo encuentra, da un `AVISO`. Detalle: `docs/notas/tracks-y-contenido.md`.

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

**Si el autor escribe el texto primero en euskera, manda el euskera**: entra tal cual y el castellano se rehace detrás con los mismos cortes de párrafo. Los títulos no se traducen: cada lengua lleva el que él escriba. Detalle (zaldutrail): `docs/notas/tracks-y-contenido.md`.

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

**Desde el 3 de noviembre de 2026 los GPX de esta zona salen y llegan a Trabakua, y lo garantiza el autor.** Si él no avisa, no se comprueba nada ni se le pide comprobar. Si avisa de que una ruta sale de casa: `scripts/por_la_general.py`. El script, la comprobación de `check_site.py` y el `AVISO` por falta de `.punto-privado.json` se quedan.

**A GPX must never start or end at the user's house, and must never go in front of it — always
along the BI-633.** Standing instruction, for every route. Two earlier attempts at this got it wrong
and both shipped, so read this before touching any track near Trabakua:

Lo único que vale es `scripts/por_la_general.py`, con galdaramiño como referencia aprobada por el autor. Por qué fallaron los dos intentos anteriores, qué hay que regenerar después de cambiar un track y los candados de `scripts/rehaz_perfil.py`: `docs/notas/tracks-y-contenido.md`.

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

- **Decididas, con su medición en `docs/notas/tracks-y-contenido.md`; no volver a sacarlas:**
  - Los kilómetros de los puntos del perfil de 9 rutas (sancristobal, trabakua, urregarai, zengotitagane, egoarbitza, kalamua, urko, arteta, zenarruza) se quedan como están.
  - Unos metros de diferencia en un track, o unos metros de altura entre fuentes, no son un error.
  - Los tramos rectos de `intxorta` (corte de grabación de 644 m, el original de Wikiloc trae el mismo) y de `longa` (trazada, no grabada) se quedan.
  - `garaimaguna` nombra Maguna a 329 m: es normal en los títulos.
  - «Los canales de Arrierreka» (garaiurdaixa) es correcto. Ojo: Nominatim solo devuelve el tramo de abajo del arroyo.
- **Topónimos en la prosa**: el criterio de `make_places.py` (un `locality` a menos de 70 m del track, un `hamlet` o barrio a 200, una cima a 60). Que no salga en `scripts/osm/` no quiere decir que no exista: esa copia solo trae puntos; preguntar a Nominatim.
- Si falta `scripts/.punto-privado.json`, `check_site.py` da un `AVISO` y no tumba el build.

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
