# Tracks, textos del autor y reglas de contenido ya decididas

> Movido tal cual desde `CLAUDE.md` el 10 de diciembre de 2026 para que no se
> cargue en cada sesión. Es historia y detalle técnico: léelo antes de tocar este tema.
> Lo que aquí se da por decidido sigue decidido.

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
