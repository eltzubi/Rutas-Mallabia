# El lápiz: dibujar un trazado sobre los caminos

> Movido tal cual desde `CLAUDE.md` el 10 de diciembre de 2026 para que no se
> cargue en cada sesión. Es historia y detalle técnico: léelo antes de tocar este tema.
> Lo que aquí se da por decidido sigue decidido.

**Dibujar un trazado propio, sobre los caminos de la web** (`src/js/trazado.js`, solo portada).
Idea del autor: casi nadie se hace de una tirada una ruta de 37 km, y lo que pide la gente es unir
dos, acortar una o montarse la suya. Dibujar a mano alzada se descartó — un garabato no va por los
caminos y su kilometraje sería mentira —, así que **se dibuja tocando puntos y el camino entre dos
toques se calcula sobre los caminos reales**.

**Desde el 12 de noviembre de 2026 la red es la de OpenStreetMap, no la de los tracks.** Hasta
entonces se construía en el navegador con `data/trailhead.json`, pegando los puntos a una rejilla de
15 m, y tenía un techo medido: las rutas abarcan 24 x 22,7 km y sólo el 26 % de ese recuadro está a
menos de 120 m de un camino grabado, así que **74 de cada 100 toques no enganchaban nada**. No era el
código: es que la red sólo tenía lo grabado.

Ahora el lápiz baja **`data/caminos-zona.json`** (lo escribe `scripts/make_caminos.py`): **41.632
cruces, 52.567 tramos y 6.656 km de caminos**, 1,6 MB en el repositorio y **638 kB por el cable**, de
la caja 43,10-43,42 por -2,72 a -2,34. El 98,9 % de la red es una sola pieza.

**Y no es sólo OpenStreetMap.** Medido: el 93,4 % de los puntos de las 72 rutas publicadas está a
menos de 25 m de un camino de OSM, pero el 6,6 % que falta es real y son sitios por los que se anda
—gerea el 49 %, lejarreta el 55 %, 7pago el 64 %—. Así que al fichero se le suman **los 239 trozos de
los tracks que OSM no tiene, 83 km**, y la cobertura sube al **99,8 %**: el lápiz no pierde nada de
lo que ya sabía dibujar. `scripts/check_caminos.py` da esos dos números.

**Por qué un grafo contraído.** Con 6.656 km, rellenar cada 5 m como hacía la red vieja son 1,3
millones de nodos, y cada nodo y cada vecino era un array de JavaScript: en un móvil no cabe. En el
fichero los nodos son **sólo los cruces** y la forma del camino va colgada de cada tramo; el cálculo
corre sobre los cruces y la forma sólo se usa para dibujar. En el navegador las coordenadas y la
adyacencia van en **arrays tipados** y la adyacencia en formato CSR —un array plano, no 41.632 arrays
sueltos—. Medido en Chromium: la red queda lista en **0,3-0,5 s** desde que se pulsa el lápiz y el
montón de la página se queda en **41 MB**.

**El toque no se pega al cruce más cercano, sino al punto más cercano del camino.** Entre cruce y
cruce hay 127 m de media, así que pegar al cruce movería el punto hasta 60 m de donde has tocado. Se
proyecta el toque sobre el tramo y el cálculo arranca de ahí, con los dos extremos del tramo como
primeros pasos. El camino se busca con Dijkstra sobre montículo binario, y cada metro pesa según la
clase de vía (`COSTE_CLASE`): un sendero y una pista valen igual, una carretera pesa 1,35 y una
nacional o un camino privado mucho más, para que no te mande por la nacional habiendo camino al lado.

**Las alturas siguen saliendo de los tracks**, que OSM no trae cotas: se guardan en celdas de 50 m
(`rejillaAlturas`) y un camino que pase por donde pasa una ruta hereda su altura. Fuera de las rutas
no hay perfil, y es correcto que no lo haya: no hay de dónde sacarlo.

Y por eso cuando un tramo sale más de 2,5 veces la recta y se pasa de 300 m, el panel lo dice con los
kilómetros que son.

Las alturas van aparte, en **`data/alturas.json`** (56 kB), que escribe `scripts/make_alturas.py`
cogiendo para cada punto de la portada la altura del punto más cercano del `data/<ruta>.json` de esa
misma ruta (esos sí las llevan). **Hay que volver a pasarlo después de `make_map_data.py`.** El
fichero se baja solo al abrir el modo de dibujo: el mapa de la portada no necesita alturas y no hay
por qué cobrárselas a todo el que lo abre.

Tres cosas que costaron una vuelta y conviene no volver a tropezar:

- La clase `is-drawing` va en **`[data-map-src]`**, que es el `.leaflet-container`, no en el
  `.route-map-box` de fuera. Con ella, los 65 tracks y sus marcadores pierden el `pointer-events`:
  sin eso, tocar encima de una ruta abría su ficha y el toque nunca llegaba al mapa. Y se bajan al
  30 % de opacidad para que el trazo azul se vea; el propio trazo lleva `.draw-line` y se libra.
- **Todo vive dentro del mapa, y el mapa se lleva casi la pantalla entera.** Al entrar en modo
  dibujo, `encaja()` le da a la caja el alto que queda tras la cabecera pegajosa y, en el móvil, la
  barra fija de abajo («Lista / Todas / A pie…», que el autor quiere seguir viendo), y la saca de su
  columna centrada con un margen negativo para que ocupe todo el ancho. **El ancho se toma de
  `clientWidth`, no de `100vw`**: `100vw` incluye la barra de desplazamiento y dejaría la página
  moviéndose de lado. Medido: 388x709 en un móvil de 390x844 y 1278x822 en 1280x900, sin desbordar.
  Al salir se restaura todo.
- **Un perfil pequeño en la pastilla**, en el sentido de la marcha, con una rayita en cada punto
  tocado y **el último tramo sombreado**, más su propio «+69 / −52 m» debajo del total. Lo pidió el
  autor: lo que quiere saber al enganchar un tramo es si lo coge de subida o de bajada, porque en
  bici y andando no da igual. El desnivel se suma con el mismo umbral de 5 m que el total, para no
  contar el ruido del GPS, y por eso va con un «aprox.» al lado.
- Las opciones (deshacer, borrar, guardar, GPX, guardados) van **en columna dentro del mapa, justo
  debajo del lápiz**, en la esquina de arriba a la derecha, y los totales en una pastilla pequeña
  abajo a la izquierda. Se probaron antes dos sitios que el autor descartó: un panel flotante encima
  del mapa (tapaba justo donde hay que tocar) y el mismo panel debajo del mapa, en el flujo de la
  página (con el mapa grande se iba fuera de la pantalla y había que bajar a por «Deshacer» después
  de cada toque). Mientras dura se esconden el botón flotante de «Lista» y el de «volver arriba»,
  que caen encima de la columna y de la pastilla.
- `map.js` no sabe nada de todo esto: al terminar de montar el mapa dispara un evento
  **`mapa:listo`** con el mapa, Leaflet, los datos, la caja y `cerrarPanel`. Si `trazado.js` no está
  cargado, no pasa nada.

**«Cerrar el círculo», «Ida y vuelta» y arrastrar un punto ya puesto (31 oct 2026).** Lo pidió el
autor: «el trazado, la ruta la pega entera, más fácil, más limpia; mira en otros navegadores y saca
ideas». Los tres botones que tenía el lápiz para dar forma a un trazado eran Deshacer y Borrar, y
con eso **para corregir el segundo toque de ocho había que deshacer los seis de después**.

Las dos medidas que mandaron en la decisión:

- **52 de las 68 rutas (el 76 %) empiezan y acaban a menos de 100 m**: el circuito es lo normal
  aquí, y cerrarlo había que hacerlo a toques. Por eso «Cerrar el círculo» es lo primero. Lo
  tienen igual Garmin Connect («Loop to Start»), HiiKER, Komoot y Bikemap.
- Las 68 rutas abarcan un recuadro de **24 x 22,7 km** y sólo el **26 %** de él estaba a menos de
  120 m (`MAX_ENGANCHE_M`) de un camino grabado: **74 de cada 100 toques no enganchaban nada**. Eso
  no lo arreglaba ningún botón, era el techo de la red. **Resuelto el 12 de noviembre de 2026**
  alimentando la red con los caminos de OpenStreetMap de la zona (ver arriba).

Cómo están hechos, y lo que hay que respetar si se tocan:

- **El invariante de siempre**: `tramos[k]` va de `anclas[k-1]` a `anclas[k]`, y `tramos[0]` es
  `[anclas[0]]`. `recorrido()` se apoya en él (del tramo 0 coge todo y de los demás se salta el
  primer punto). Las tres funciones nuevas lo mantienen.
- **Cerrar el círculo** añade `anclas[0]` otra vez al final, con su tramo calculado. El nodo
  repetido es a propósito: así el invariante se cumple sin casos especiales. `pinta()` **no dibuja
  la bola del último punto cuando coincide con la del primero**, que si no quedan dos superpuestas
  y no se sabe cuál arrastras.
- **Ida y vuelta no calcula nada**: copia los tramos en orden inverso y cada uno del revés.
  Comprobado en el navegador: 1,22 km pasan a 2,45, el doble exacto.
- **Arrastrar un punto recalcula sólo sus dos tramos vecinos**, y si alguno no sale no se toca
  nada. Con el trazado cerrado, el primer punto y el último son el mismo nodo y se mueven los dos,
  o el círculo se abre.
- **Los dos botones nuevos salen sólo con dos puntos o más**: la columna vive dentro del mapa y
  son siete botones; sin eso ocuparían sitio para no hacer nada. Medido con el lápiz abierto en
  390x844, la columna va del píxel 95 al 370 y sobra sitio, porque dibujar agranda el mapa.
- La bola mide 12 px y con el dedo no se agarra: el área sensible se estira a 28 px con un
  `::after` transparente en `.draw-dot`, sin tocar cómo se ve.

Probado en un navegador de verdad sobre la red real: tres anclas 1,22 km → ida y vuelta 2,45 → dos
deshacer 1,22 → cerrar el círculo 1,42 → arrastrar la segunda bola 1,79, sin un solo error de
consola y con el círculo intacto después de arrastrar.

Lo que dibuja un visitante **no es una ruta de la web**: va en otro color (`--trazo`, que no es
ninguna de las dos actividades a propósito), se llama «tu trazado», se guarda solo en su navegador
(`localStorage`, hasta 12) y nunca aparece entre las 65. Se puede deshacer tramo a tramo, borrar,
guardar, reabrir y bajar como GPX.
