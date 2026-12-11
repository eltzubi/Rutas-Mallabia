# Mapa: capas, rebordes, grosor, ficha, pastillas de km, tira de rutas, perfil

> Movido tal cual desde `CLAUDE.md` el 10 de diciembre de 2026 para que no se
> cargue en cada sesión. Es historia y detalle técnico: léelo antes de tocar este tema.
> Lo que aquí se da por decidido sigue decidido.

**Cambiar de capa no deja el mapa en blanco.** `ponerCapa()` añade la nueva capa y **no quita la
vieja hasta que la nueva dispara `load`** (con un plazo de 3 s por si las teselas no llegan nunca).
Leaflet pinta la nueva encima, así que la va tapando según llega. Hacía falta por el mapa ciclista:
CyclOSM lo sirve un servidor de voluntarios y tarda el triple que los demás — medido desde aquí,
0,82 s por tesela de mediana frente a 0,34 del IGN, 0,29 de Esri y 0,17 de OSM, y además sus teselas
pesan 39 kB frente a 13-23 kB. Antes se quitaba la capa vieja primero y el mapa se quedaba casi un
segundo en blanco: parecía roto. El botón recién pulsado parpadea (`.is-loading`) mientras tanto.

**El sentido de la marcha, en flechas.** El mapa de cada ficha dibuja de 6 a 14 flechas sobre el
track (`.track-arrow` en `src/js/map.js`), repartidas **por distancia recorrida, no cada N puntos**:
el GPX está más poblado en las curvas (Douglas-Peucker) y contando puntos se amontonarían justo donde
estorban. El rumbo se calcula corrigiendo la longitud por el coseno de la latitud — sin eso apuntan
torcido — y sale del propio orden de los puntos del track, que es el de la marcha. El mapa de la
portada no las lleva: 57 tracks a la vez.

**Las capas: cuatro, iguales en la portada y en una ficha, y las dos abren en Bici.**
IGN, **Bici** (CyclOSM), **Topo** (OpenTopoMap) y Satélite. **`agua.html` abre en Topo**, que lo
pidió el autor —«mapa agua que abra en topo»— y ahí encaja: es la capa que más nombres y más
curvas de nivel saca al zoom al que uno busca, y esa página no pinta ningún trazado naranja con el
que sus carreteras puedan enredarse. Antes abría en IGN.

**El 28 de octubre salió «Euskadi» y entró OpenTopoMap, y conviene leer por qué antes de deshacerlo.**
El autor: «el mapa Euskadi no me dice nada; quiero nombres abundantes y más curvas de nivel, para que
al mover el mapa se sepa dónde andas buscando». Medido sobre **la misma tesela** de Mallabia a **zoom
13**, que es el zoom al que uno busca:

| capa | nombres | curvas |
|---|---|---|
| Euskadi (geoEuskadi topo) | **3**: Markina, Mallabia, Mendibil | sí, finas |
| Bici (CyclOSM) | **0**, sólo «BI-633» | sí |
| **OpenTopoMap** | **8, y con su altura**: Mendigaña 467, Mendibil 613, Olamendi 600, Arteta 514, Ariznabar 592, Galarraga 415, Trabakua 404, más la BI-633 | sí, **rotuladas** |

Lo de Euskadi no era falso —rotula los caseríos uno a uno y en euskera— pero **sólo de z15 para
arriba**: a la distancia a la que uno busca, callaba. Se probó además ponerle encima el híbrido de
geoEuskadi y a z13 saca **los mismos tres**, así que no arreglaba nada. El autor las vio juntas y dijo
«quita Euskadi».

**El pero sigue en pie: las carreteras de OpenTopoMap son naranjas**, el mismo color que los trazados
de bici, y es justo por lo que estaba descartada desde octubre. Pesa menos que entonces porque desde
octubre los trazados llevan reborde oscuro, pero en la portada, al zoom de apertura y con las 67 a la
vez, **se nota**. Si vuelve a salir el tema, es esto y no otra cosa.

**El híbrido de geoEuskadi NO se fue**: sigue encendiéndose con el satélite en las fichas y en
`agua.html`, así que geoEuskadi continúa en el aviso legal. Y **OpenTopoMap se añadió a esa lista**,
que es un tercero nuevo: la sirve un proyecto de voluntarios, como CyclOSM, llega a **z17** y su
licencia pide citar a OpenTopoMap y a OpenStreetMap. Esto se movió mucho entre el 23 y el 26 de octubre de 2026 y
conviene leer el recorrido entero antes de volver a tocarlo, porque cada paso lo pidió el autor:

1. Hasta el 23 de octubre las fichas abrían en Bici. El autor avisó de que «al mapa bici le cuesta
   abrir mucho» y se metió un callejero de OSM, que pasó a ser el que abría en las dos.
2. El 26 pidió «un mapa muy detallado con rutas y calles, que se vean bien los nombres de lugares».
   Se midieron siete candidatos sobre 18 teselas reales de Mallabia a zoom 13-14 y entró el estilo
   **Humanitarian (HOT)** como quinta capa; el autor quitó «Calles» en cuanto los comparó.
3. Horas después: **«no me gusta este mapa, Bici tiene más información»**. Y tiene razón — ver abajo.
   Fuera HOT, y **Bici vuelve a ser la que abre**, también en las fichas.

4. El 27 de octubre el autor pidió **una capa más**: «busca hasta encontrar algo que se te haya
   pasado por alto, algo decente». Y había un hueco de verdad: **todo lo probado hasta entonces era
   global** (OSM y sus derivados, Esri, el IGN estatal). Faltaba la cartografía **propia de
   Euskadi**. Entró el **mapa topográfico del Gobierno Vasco (geoEuskadi)**.

**Por qué el de Euskadi merece estar, mirado sobre el mismo trozo de Garai y Zengotitagane:** es la
única carta de la lista que hace quien conoce el terreno. Rotula **los caseríos y los parajes uno a
uno y en euskera** —Askako, Zazpiatxeta, Aretxerriaga, Urdaia, Sarrimendi, Gaztelumendi, Axmakurra,
Iturrizuri, Zengotitagana, Kurutzetorri, Olatzamendi, Osmagain, Besoita, Galarraga—, que son
literalmente los nombres de las rutas de esta web, y ninguno de los otros tres los saca. Las curvas
de nivel son mucho más finas que las del IGN y van con sombreado del relieve.

Datos del servicio, comprobados desde aquí y no leídos en su web:

- WMTS con **`GoogleMapsCompatible`**, así que entra en Leaflet tal cual, sin reproyectar — y eso no
  era de esperar, porque sus metadatos anuncian EPSG:25830. Probablemente sea la razón por la que
  casi nadie lo usa fuera de su propio visor.
  `https://www.geo.euskadi.eus/geoeuskadi/rest/services/U11/WMTS_TOPO/MapServer/WMTS/tile/1.0.0/U11_WMTS_TOPO/default/GoogleMapsCompatible/{z}/{y}/{x}.png`
- Llega a **z18**. Teselas de 80-145 kB y 0,5-1 s: de las más pesadas, pero la tardanza ya no es un
  criterio (ver abajo).
- **Licencia CC BY**: «se permite cualquier uso si se menciona la autoría del siguiente modo: Eusko
  Jaurlaritza / Gobierno Vasco». Es la más clara de todas las candidatas, mejor que la del IGN y que
  la de CyclOSM.
- **Cubre las 66 rutas enteras**, Gipuzkoa incluida: comprobadas tesela a tesela las cuatro esquinas
  del conjunto (43,1234-43,3274 N, 2,6524-2,3561 O), todas con contenido.

**Nombres sobre el satélite.** Lo pidió el autor: «el mapa sat, ¿pueden aparecer nombres?». Con el
satélite se enciende además una capa transparente de rótulos, el **híbrido de geoEuskadi**, y se
apaga al cambiar de capa. Va en `rotulos`, dentro del `layerDef` del satélite, y **se quita dentro
de `listo()`, con su capa y no antes**: si se quitara en cuanto se pulsa otro botón, desaparecería
mientras la capa nueva todavía está cargando. Se compararon dos sobre la ruta de Zengotitagane en
1280x900:

- **Esri «World Boundaries and Places»** pone sólo los nombres y no toca la imagen — pero es
  escuetísimo: en ese encuadre saca **un solo rótulo** («Garai»).
- **El híbrido de geoEuskadi** saca **treinta y tantos** —Askako, Sarrimendi, Urdaia, Axmakurra,
  Iturrizu, Zengotitagana, Kurutzetorri, Olatzamendi, Gaztelumendi, Osmagain, Sallobente, Besoita,
  Andikoa, Momoitio, Galarraga…— más los arroyos y los números de carretera.

**Y al final se usan los dos, uno en cada mapa.** Sobre una ficha, con un solo track, el híbrido es
el bueno: las carreteras las saca en amarillo, el track va más grueso y con flechas, y se
distinguen. **Sobre la portada no**: con las 66 rutas a la vez, las carreteras amarillas se enredan
con los trazados naranjas y verdes — «se lía buena», dijo el autor con la pantalla delante. Así que
la portada lleva el de Esri (nombres y nada más) y la ficha y `agua.html` el de Euskadi. `agua.html`
no dibuja ningún track, solo los puntos de agua, así que ahí no hay nada con lo que enredarse.

Lo que se pierde en la portada: los rótulos de Esri **no están en euskera** (dice «Guipúzcoa», no
«Gipuzkoa»). Es el mismo caso que el IGN y CyclOSM, que tampoco lo están.

El híbrido pesa unos 10 kB por tesela y no añade ningún dominio nuevo. Cubre las cuatro esquinas del
conjunto; la del noreste devuelve una tesela vacía de 192 bytes porque es **mar abierto al norte de
Mutriku**, y es correcto que lo haga.

**La línea de créditos ya no es un banderín blanco.** Con el satélite citando a Esri y a geoEuskadi
se iba a **dos líneas** y cruzaba el mapa de lado a lado (390x34 px, medido en un móvil), con el
fondo blanco al 80 % que trae Leaflet de serie — en una web oscura, un cartel. No se pueden
esconder, son la atribución de quien sirve las teselas, así que se les puso el color de la web, 10,5
px y una esquina redondeada, y los textos se acortaron a lo que cada licencia pide de verdad. Los
rótulos de Esri van **sin `attribution` propia**: la foto de debajo ya cita a Esri y repetido salía
«© Esri, Maxar, © Esri». Ahora son 125x15 px y una línea.

**Cuatro botones ya no caben en una fila estrecha, y la pastilla pasa a dos filas.** A 320 px la
pastilla mide 142 y el texto 182; en una ficha, con «Pendiente», tampoco entra a 360 ni a 390. Antes
salían con puntos suspensivos, que es peor que partir: `.map-layers` lleva ahora `flex-wrap:wrap` y
sólo crece cuando hace falta. Medido en las dos lenguas, en la portada y en una ficha, a
320/360/390/768: **no se corta ningún rótulo en ninguna**.

**La razón por la que la lentitud ya no cuenta** es que el autor la retiró con todas las letras: «no
me preocupa lo que tarde en abrir en el monte, poca gente o ninguno; la ruta la organizo en casa».
CyclOSM sigue siendo de las más pesadas (medido aquí, 125 ms y 41,3 kB por tesela frente a 122 ms y
19,8 kB de HOT), pero eso ya no es un criterio. `ponerCapa()` tapa la capa vieja con la nueva, así
que cambiar de capa no deja el mapa en blanco.

**Por qué Bici gana, comparado sobre el mismo trozo de Zaldibar a zoom 14:** curvas de nivel con su
altura, todas las cimas rotuladas con la suya, los arroyos con nombre (Zolduerreka), y cada pista y
sendero dibujado con un trazo distinto según lo que sea. Ningún otro junta las cuatro cosas.

**Los descartados, todos medidos y mirados, para no volver a probarlos:**

| | por qué no |
|---|---|
| **HOT / Humanitarian** | rotula menos cimas que el OSM normal; el autor lo rechazó a la vista |
| **Calles / OSM estándar** | menos información que Bici; lo quitó el autor |
| **OSM Francia** | muchos topónimos pero **sin curvas de nivel** |
| **OSM Alemania** | es el OSM de siempre con otro color; lento e irregular desde aquí |
| ~~**OpenTopoMap**~~ | **entró el 28 de octubre en lugar de «Euskadi»** — ver arriba. Lo de las carreteras naranjas sigue siendo verdad |
| **MTB Map** (mtbmap.cz) | el que más topónimos saca de todos, pero pinta las carreteras en rojo y amarillo chillón y lo sirve un servidor de aficionados **sin condiciones de uso publicadas** |
| **CyclOSM-lite**, **4UMaps** | **muertos**: error en las doce teselas |
| **Esri World Topo / Street**, **IGN Mapa Base** | limpios pero sin senderos: el monte sale vacío |
| **CARTO Voyager** | ya no es libre: devuelve una tesela con «API KEY REQUIRED» estampado |
| **Hike & Bike Map** | **muerto**: ni `tiles.wmflabs.org` ni `a.tiles.hikebikemap.org` responden |
| **Strava / Garmin (mapa de calor)** | **no se puede**: desde 2018 sus teselas exigen sesión iniciada y sus condiciones no permiten usarlas fuera de su web. No es cuestión de buscar la vuelta |

`scripts/check_site.py` exige que `map.js` declare **seis** `L.tileLayer` —cuatro de fondo más los
dos juegos de rótulos del satélite— y que `js/agua.js` lleve las mismas seis URL (su copia existe porque `map.js`
son 1.100 líneas atadas a los tracks). `test_ui.cjs` comprueba la lista de botones y que la que abre
es la segunda, en la portada y en una ficha. **Al añadir o quitar una capa hay que tocar cuatro
sitios**: `map.js`, `agua.js`, el número de `check_site.py` y las tres listas de `test_ui.cjs`.

**Lo del ancho de los rótulos, que acabó arreglándose de otra manera:** en octubre, con cuatro
botones, eran 144 px de texto en una pastilla de 142 y «Bici» y «Calles» salían con puntos
suspensivos, y se resolvió quitando una capa. Al volver a cuatro en octubre se resolvió bien, con
`flex-wrap`.

**«Rutas»: el interruptor para ver el mapa a pelo.** Lo pidió el autor — sobre el satélite, y donde
se juntan varias rutas, los trazados tapan justo lo que quiere mirar. Va **en la misma pastilla que
las capas**, detrás de la raya, como el de la pendiente (`ponExtra`), y lo llevan la portada y las
fichas. No borra nada: la clase `sin-rutas` en `[data-map-src]` esconde los trazados, sus rebordes y
los marcadores (salida, puntos numerados, kilómetros), y **deja el trazado que se esté dibujando**,
que lleva `.draw-line`.

Dos cosas de sitio, medidas: por debajo de **420 px** el rótulo no cabe y el botón se queda en un
ojo; por debajo de **360 px** no caben ni cinco botones en la pastilla (a 320 la caja del mapa mide
238 px y la pastilla 142), así que ahí el ojo **se sale de la pastilla** y baja a la columna de la
derecha, bajo el botón de ampliar, con el lápiz corrido a 94 px y las opciones de dibujo a 136.
Ojo con `scripts/test_ui.cjs`: las comprobaciones de la barra cuentan **capas**, así que filtran
`.map-rutas-btn`, y la portada ya sí tiene `.map-layers-sep` aunque no tenga «Pendiente».

**El reborde oscuro de los tracks de la portada.** El autor avisó: «el color en el mapa index es
pobre». Los tracks iban al 85 % de opacidad y 4 px **sin reborde** — el reborde blanco solo lo
llevaban las fichas, y en la portada se había descartado por no dibujar 57 líneas más. Sin él, el
verde lima de «a pie» se funde con el verde del campo del callejero y el naranja se confunde con las
carreteras naranjas del IGN. Se compararon cuatro arreglos sobre el mismo trozo de mapa y las dos
capas: subir la opacidad y el grosor (mejora poco), **el reborde oscuro**, y colores más vivos
(`#FF6A00` / `#43D419`, que funciona pero obliga a elegir entre dos verdes distintos en la misma
página o a cambiar la paleta entera). Se eligió el reborde: arregla las dos capas **sin tocar ni un
color de la web**.

Va en **su propio panel** (`map.createPane('rebordes')`, `z-index` 395, bajo el de los trazados en
400): intercalado en el mismo panel, el reborde de una ruta taparía el track de otra. Y **se apaga
con su trazado** en los tres sitios donde se apagan las líneas (filtro, abrir ficha, cerrar ficha);
si no, al elegir una ruta quedarían 64 líneas oscuras marcando justo las que están apagadas. Los
tracks suben a 4,5 px. La opacidad subió a 1 con el reborde y el autor la vio dura con los 66
trazados a la vez sobre el mapa ciclista («hazlos un poco más suaves, solo un poquito»): **en la
portada van al 0,85** y en una ficha, con un solo track y reborde blanco, se quedan en 1. Quien da
la definición es el reborde, así que bajar la opacidad no devuelve el problema de antes. Medido: el mapa queda listo en **0,22 s** en escritorio y
**0,75 s en un móvil con la CPU frenada 4x**, con 65 trazados y 65 rebordes.

**El grosor de la portada va con el zoom** (`ajustaGrosor` / `pesosDeZoom` en `src/js/map.js`). El
autor: «las líneas de las rutas en index que sean más estrechas, ocupan mucho en el mapa». Y es
verdad de lejos —las 66 a la vez se juntan en una mancha— pero no de cerca, donde una línea fina
cuesta de ver sobre el satélite y de acertarle con el dedo. Por eso no hay un número fijo: **2,5/4
hasta el zoom 12**, **3,5/6 del 14 en adelante** y 3/5 en el escalón de en medio. (Arrancó en
3/5–4,5/8 y el autor las quiso aún más finas: «así se verá mejor la información de fondo».) La portada
abre en zoom 10, así que lo que se ve al entrar es la fina.

**Y por debajo del 11 el reborde se va del todo** (grosor 0, que en SVG no dibuja nada): ahí las 66
están tan enredadas que no separa nada, sólo engorda la mancha. Lo pidió el autor sabiendo lo que
cuesta. Dos avisos medidos: se apaga **con el grosor y no con la opacidad**, porque la opacidad del
reborde la llevan el filtro y la ficha abierta y se pisarían; y la salida temprana de
`ajustaGrosor` **compara los dos pesos**, que entre el zoom 10 y el 12 el trazado mide igual (3) y
lo único que cambia es el reborde. Sobre satélite y sobre el callejero queda limpio; **sobre el IGN
se paga**, que es donde el naranja de los tracks y el de sus carreteras vuelven a competir — es
justo el problema que el reborde arregló en octubre, y a zoom 10 reaparece. Se reengancha en `zoomend` y sale pronto
si el peso no cambia, así que no recorre los 66 por cada rueda del ratón.

Los pesos son ahora `pesoTrack`/`pesoReborde` y **no quedan literales**: el filtro, abrir ficha,
cerrar ficha y el resalte del ratón los leen de ahí, que si no se pisan entre ellos. `ajustaGrosor`
toca **sólo el grosor**, nunca la opacidad: ésa la llevan el filtro y la ficha abierta, y pisarla
encendería rutas apagadas a propósito. Ojo al medir desde Playwright: los rebordes **no están en
`.leaflet-overlay-pane`** sino en `.leaflet-rebordes-pane`, y buscarlos en el primero devuelve cero.

**La ficha del mapa tapaba demasiado: panel sin foto y caja alta.** El autor, con la captura de su
movil delante: «algún otro método que abra todo sin tapar tanto los mapas». Se midieron cuatro
maneras sobre la misma ruta, en 393 px, contando el mapa que queda libre:

| | mapa libre |
|---|---|
| **la caja crece a 72svh** | **68 %** |
| **ficha sin foto** | 60 % |
| ficha en un lateral | 43 % |
| como estaba | 37 % |

**El lateral se descartó en octubre y en noviembre se hizo, porque cambió la premisa.** Entonces se
midió sobre la caja tal cual —**cuadrada**, no apaisada— y salía peor: un lateral de 177 px sobre
311 deja una tira de 134 px en el móvil, y en el ordenador 54 % de mapa libre frente al 74 % de
entonces, porque allí la caja también es cuadrada (718x718). Lo que faltaba era la otra mitad de la
idea, que el autor dio después con la pantalla de AllTrails delante: **«el mapa ocupa la pantalla
entera»**. Con eso el lateral deja de quitar sitio, porque la caja gana ancho en vez de perderlo.
Medido en 1280x900: la caja pasa de 718x718 a **1280x824** y el mapa visible de 442.000 a
**792.000 px²**, casi el doble que con la ficha abajo. La lección es la de siempre: la medida valía
para la caja de entonces, no para siempre.

**El mapa a pantalla completa, y la ficha a un lado en el ordenador.** Al abrir una ruta, `map.js`
saca la caja de su columna centrada con un margen negativo y le da todo lo que queda bajo la
cabecera pegajosa (y, en el movil, sobre la barra fija de abajo) — **es la misma mecanica de
`encaja()` en `trazado.js`**, ya probada ahi, y el ancho sale de `clientWidth` y no de `100vw` por
la barra de desplazamiento. Lo pidio el autor dos veces y con las mismas palabras: «el mapa ocupa
la pantalla entera», «pantalla completa».

**Lo que cambia con el ancho es solo donde va la ficha**: de 768 px en adelante a la izquierda, de
arriba abajo, 320 px (280 entre 768 y 1023); por debajo, flotando sobre el mapa con 10 px de margen
y esquinas redondeadas, y escueta, como el autor eligio en octubre.

**En el movil la caja va `position:fixed; inset:0`** y se esconden la cabecera y la barra de abajo
(`body.mapa-pleno`, `.route-map-box.ficha-pleno`), no el alto en linea que escribe `map.js` para el
ordenador: asi no hay que calcular ningun desplazamiento para pegarla al borde de arriba —con la
cabecera escondida la pagina se recoloca sola— y la caja sigue a la ventana visible cuando el
navegador del movil esconde o saca su barra de direcciones. Se sale con la equis o tocando el mapa.

Medido en 390x844, el porcentaje de **pantalla** que es mapa visible:

| | |
|---|---|
| **asi, con la ficha flotando** | **86 %** |
| la ficha pegada abajo, sin margen | 85 % |
| solo sin cabecera, con la barra | 78 % |
| como estaba (caja de 390x711 bajo la cabecera) | 69 % |
| la ficha en un lateral, como AllTrails | **52 %** |

**El lateral se volvio a medir en el movil, ya con pantalla completa y a peticion del autor, y
vuelve a salir el peor**: 172 px de panel sobre 390 se comen casi la mitad. En el ordenador si gana.
En 1280 el porcentaje apenas se mueve (74 → 75 %), pero ahi lo que cuenta es el absoluto: de
442.000 a **792.000 px² de mapa**, casi el doble.

Tres cosas que hay que mover con ella y que costaron una vuelta:

- **Los botones de zoom y la escala** van en `.leaflet-left` y caen debajo del panel: se corren a
  `left:var(--ficha-ancho)`. Los creditos vuelven a `bottom:0`, que ahi ya no los tapa nadie.
- **La pastilla de las capas** va centrada entre `left:52px` y `right:52px` del mapa entero, asi que
  con el panel delante «IGN» se quedaba medio tapado. Se corre lo mismo.
- **El encuadre se hace dos fotogramas despues.** Al crecer la caja salta el `ResizeObserver` de
  `fit()`, que llama a `invalidateSize()`, y eso **corta el vuelo en seco**: la ruta se quedaba sin
  acercar, con el mapa en la vista de conjunto. El observador corre tras el calculo de estilos y
  antes de pintar, asi que al segundo `requestAnimationFrame` ya ha pasado. El hueco que se le pasa
  a `flyToBounds` es de **ancho** (`paddingTopLeft`), no de alto.

Y en el lateral **vuelven la foto y el perfil**, que se habian quitado por falta de sitio: en una
columna alta sobran, y ahi no repiten porque no se ve la tarjeta de la que salen. Con ellos va la
linea de resumen de la tarjeta, clonada tal cual — el autor lo autorizo con todas las letras: «si
hace falta clona cosas de la pagina». Todo se clona del DOM que ya esta en la pagina, asi que viene
en el idioma correcto y el navegador no descarga nada nuevo. Son **dos versiones de la ficha**
(`breve` y `amplia`) y manda el ancho; si la ventana cruza los 768 px con la ficha abierta, se
cambia de una a otra sin cerrarla.

La ficha del movil sigue siendo la escueta que el autor eligio en octubre, con las dos ganadoras
de entonces (que por si solas daban **78 % libre en un movil de 393 px**):

- **Sin foto ni perfil en la ficha** (`src/js/map.js`): solo nombre, datos y enlace. La foto se
  clonaba de la tarjeta de la portada —donde el visitante ya la ha visto— y cuando no había foto
  entraba el perfil de alturas en su lugar; entre las dos cosas, 195 px de ficha. Ahora son 134. En
  escritorio tambien baja, de 184 a 102 px, y ahí el mapa libre sube del 74 al 86 %.
- **La caja crece mientras hay una ficha abierta** (`.route-map-box.ficha-abierta`, **solo por
  debajo de 768 px**): de 311x311 a 311x611. Por encima de 768 no se toca, que allí la caja ya mide
  718x718 y ponerle 72svh la **encogería**. Va por clase y no por estilo en linea a propósito: el
  modo de dibujar escribe el alto en linea y tiene que seguir mandando — comprobado, abrir el lápiz
  con una ficha abierta la cierra y se queda con su propio alto, y al salir todo vuelve a 311x311.
  Hay que llamar a `invalidateSize()` **antes** de encuadrar, o Leaflet encuadra sobre el alto viejo
  y la ruta sale pequeña en la mitad de arriba.

**La linea de creditos de Leaflet iba por encima de la ficha del mapa.** Lo vio el autor en su
movil: al abrir una ruta en la portada, «© CyclOSM, © OpenStreetMap contributors» caia justo sobre el
enlace naranja «Ver ruta completa» y lo dejaba ilegible. La causa es de libro: los controles de
Leaflet van en **`z-index` 1000** y `.route-info-panel` estaba en **500**. Ahora el panel va en
**1100** y, como los creditos **no se pueden esconder** —son la atribucion de OpenStreetMap y de
quien sirve las teselas—, se corren hacia arriba lo que mide el panel
(`[data-map-src].con-ficha .leaflet-bottom{ bottom:var(--ficha-alto) }`).

La altura la escribe `map.js` en `--ficha-alto`, y **no basta con medirla al abrir**: la foto de la
ficha todavia no ha colocado y el panel crece despues, con lo que los creditos se quedaban unos
pixeles bajos y seguian metidos debajo. La vigila un `ResizeObserver` sobre el panel, que mide con
`getBoundingClientRect` y **no con `contentRect`** —el panel lleva 16 px de relleno arriba y abajo y
`contentRect` los deja fuera—. Comprobado a 320, 390, 768 y 1280 en los dos idiomas.

**Ojo al verificar: `driver.py verifica` falla a veces por un 429 de Open-Meteo.** La comprobacion
de «Lo mio» no admite errores de consola, y si el servicio del tiempo devuelve «429 Too Many
Requests» —porque se han hecho muchas peticiones desde esta IP— la da por fallida sin que haya
ninguna regresion. Se distingue mirando la lista de errores que imprime: si lo unico que sale es ese
429, no es el codigo. A los visitantes no les afecta, que el limite es por IP.

**La lectura del perfil de alturas se equivocaba hasta en 153 metros.** El perfil de cada ficha ya
era interactivo desde antes (`map.js`: raya, bola, «12,3 km · 450 m» y un punto que se mueve por el
track del mapa). Lo que estaba mal era devolver la `y` del dibujo a metros: usaba un **margen fijo
de 8 px**, es decir daba por hecho que la `y` iba de 8 a 292 en todas las fichas.

**No es así, y esto es lo que hay que recordar: las fichas publicadas usan seis convenciones
distintas.** `scripts/rehaz_perfil.py` documenta 161 muestras con
`y = 285 - (ele-min)/(max-min)*270`, pero lo que hay en la web son **160, 161, 163, 200 y 201**
muestras, y la `y` va de `(0, 300)` en astarlokoatxa a `(47, 225)` en oiz. Medido sobre la web
publicada, el error de la lectura llegaba a **153 m**: en zenarruza el punto más bajo decía 385 m
donde su propio pie dice 232, y en oiz 547 donde dice 399.

La escala se saca ahora **del propio trazado**: la `y` más alta es la altura mínima y la más baja la
máxima, y esos dos números están escritos en `.elev-tags`. Se autocalibra, da igual con qué
convención se dibujara la ficha y seguirá valiendo si mañana se dibuja de otra manera. Comprobado en
18 fichas de todas las convenciones: el peor error pasa de 153 m a **6 m**, y lo que queda es la
resolución del ratón sobre un pico estrecho, no la cuenta.

**Y se dejan de contar los puntos en cuanto la x retrocede.** `axmakuriturrizuri` y
`zengotitaosmagain` tenían la **línea** del perfil con el cierre del relleno pegado al final
(`… L1000,300 L0,300`): era copia literal del trazado de relleno, cierre incluido, así que traían
dos puntos de más pegados al suelo y **una raya naranja sobrante cruzando el fondo del recuadro**.
Ya se ha quitado ese trozo del `d` del trazado con `fill="none"` (el relleno sigue igual, y no se ha
tocado ningún número), pero la defensa se queda puesta: un perfil va siempre hacia la derecha, así
que en cuanto la x retrocede se corta. Eso protege además la búsqueda binaria de `yAtX`, que da por
hecho que la x es monótona.

Ojo: esas dos se generaron con otra receta — el relleno lleva `fill="url(#lg)"` y el trazado de la
línea va **primero**, al revés que en las demás. Si aparece una tercera así, es el mismo molde.

**No hace falta escribir otro módulo para esto.** Se intentó (`src/js/perfil.js`, 26 de octubre de
2026) sin haber mirado antes `map.js`, y salió un duplicado entero de algo que ya existía. Se
retiró. Antes de dar por nueva una función del mapa o del perfil, buscar en `map.js`: son 1.400
líneas y lleva dentro mucho más de lo que parece.

**Al elegir una ruta, los kilometros de las demas desaparecen.** Con la ficha abierta seguian
ahi las 64 etiquetas restantes, justo encima de lo que el visitante ha ido a mirar. `labelSoloHref`
en `src/js/map.js` guarda el `href` de la elegida y `updateLabelVisibility()` deja ver solo esa;
al cerrar la ficha vuelven todas. Lo pidio el autor: «quedarse solo en la ruta limpia». Ojo: si al
encuadrar la ruta el mapa baja del zoom 12 no se ve ninguna, y es correcto — por debajo de ese zoom
no hay etiquetas.

**Las pastillas de kilómetros se agrupan cuando se pisan.** Idea del autor, con la pantalla de
AllTrails delante: que el mapa de la portada sea un mapa de kilómetros por los que elegir, y que al
tocar uno se abra esa ruta. «Los kilómetros los dejas donde están, por donde pasan» — en el punto
medio del recorrido, no en la salida.

**Por qué hacía falta agrupar, medido:** al zoom de apertura (10) los puntos medios de las 66 rutas
caben **todos en un recuadro de 145x177 px**, y una pastilla de «32,46 km» mide 76x24. Son **717
parejas pisándose**. No es un problema de código: las rutas viven en un valle de seis kilómetros y a
esa escala caben en un sello. Por eso las etiquetas no salían por debajo del zoom 12.

| zoom | sitio que ocupan las 66 | parejas que se pisan sin agrupar |
|---|---|---|
| 10 (al abrir) | 145x177 px | **717** |
| 11 | 291x354 px | 245 |
| 12 | 581x707 px | 69 |
| 13 | 1163x1414 px | 23 |

Con el agrupado, **cero solapamientos a cualquier zoom**: al abrir salen «38 rutas», «17 rutas»,
«10 rutas» y un kilómetro suelto; al zoom 13, 15 grupos pequeños y 27 kilómetros sueltos. Suman
siempre 66.

Cómo está hecho, y las cuatro cosas que costaron:

- **Agrupado codicioso por cercanía en píxeles** (`RADIO_GRUPO` 46) **más una segunda pasada que
  funde los grupos cuyas pastillas aún se tocarían** (84x28 px). Sin esa segunda pasada quedaban 8
  parejas solapadas al abrir: el radio junta *puntos*, pero lo que no puede pisarse es la *pastilla*.
- **Se agrupa sólo lo que está en pantalla** (`map.getBounds().pad(0.15)`), y se recalcula también
  en `moveend`. Lo pidió el autor: al moverse al norte salen las de allí. Si no, un grupo seguiría
  diciendo «38 rutas» con cuatro en pantalla. Comprobado: en Markina salen 3 rutas, en Elorrio 7.
- **`var grupoCapa` va declarada arriba, con el resto del estado de las etiquetas, no junto a su
  función.** Estaba abajo con `= null`, y `updateLabelVisibility()` se llama durante el montaje,
  **antes** de llegar a esa línea: la primera pasada creaba la capa y esa línea borraba después la
  referencia, dejando los marcadores huérfanos para siempre. Se notó porque los grupos sumaban
  **100 rutas** habiendo 66.
- **`scripts/test_ui.cjs` usa un Leaflet de mentira** y no tenía `getBounds`, `containerPointToLatLng`,
  `L.layerGroup`, `L.point` ni `L.latLngBounds`. Sin ellos el test moría con código 137 (parecía
  falta de memoria y no lo era). Se le añadieron a la imitación, y `map.js` comprueba que existan
  antes de usarlos.

**La pastilla de grupo va en blanco y negro, no en naranja**, por la misma razón que la etiqueta
«Nueva»: en esta web el naranja es «en bici» y el verde «a pie», y un grupo mezcla las dos. Se
distingue de una de kilómetros por el tamaño y el peso. Crece con lo que agrupa (`es-media` a
partir de 6, `es-grande` a partir de 20) — **esa idea sí es de Leaflet.markercluster**, pero la
librería no se ha metido: son 66 puntos, lleva cinco años sin publicar versión y sería una
dependencia nueva, que aquí no entra sin que lo diga el autor.

**Y la salida sigue marcada en rojo, por encima de todo.** La pastilla de «38 rutas» cae justo
sobre Trabakua: el marcador lleva `zIndexOffset: 2000` y la pastilla se sube 16 px sobre su centro,
que señala una zona y no un punto exacto.

**La tira de rutas que tienes delante, debajo del mapa.** Lo pidió el autor: «si no, es difícil
saber si estoy en Mallabia, si estoy en Durango o dónde, cuando tengo el zoom aumentado». Con el
mapa muy cerca sólo se ven dos trazados sin nombre y el fondo no siempre rotula el pueblo.

Debajo del mapa van **las rutas que se están viendo** —las que tienen algún punto de su track
dentro del encuadre—, **con foto, título, distancia y desnivel**, y **cambian solas al mover o al
acercar**.

**La regla costó dos intentos, y el bueno es éste.** Primero fueron «todas las que caen en
pantalla», y el autor lo corrigió: «cuando aparecen los kilómetros de la ruta, si me aparecen 2 de
ellos que aparezcan 2 plantillas». Se pasó a mirar la pastilla de kilómetros… y eso rompía otra
cosa: **«no veo las plantillas de bajada a Unbe y a Ipurua; por mucho que veo la ruta trazada no me
abre ni una»**. Tenía razón: Unbe e Ipurua no son rutas, son sitios por los que pasan galdaramiño y
karabieta, y **la pastilla va en el punto medio del recorrido**, que mirando ese tramo queda fuera
de la pantalla. La regla que vale las cumple las dos: **si se ve el trazado, hay ficha.**

**Y sin tope.** Lo hubo y era el mismo fallo con otra cara. Comprobadas **las 66 rutas una a una**
—centrando el mapa en un punto al 15 % de cada track, lejos de su punto medio, a zoom 15— con tope
12 se quedaban **20** sin ficha teniendo el trazado delante, con 25 todavía **4**, y sin tope
**ninguna**. Cuesta unas decenas de nodos y las fotos ya están cargadas. Van ordenadas por cercanía
al centro, así que las que de verdad miras son las primeras. Las pidió así: «si son 7, aunque aparezcan
las primeras 4, las demás se quedan ocultas abajo» — en columna, con cuatro a la vista y el resto
desplazándose. **Tocar una encuadra la ruta entera y abre su ficha**, igual que tocar su pastilla:
medido, de zoom 15 pasa a 12 para que quepa completa. Eso responde a «¿pueden aparecer las rutas
enteras?» sin añadir nada.

**Y los trazados NO se quitan del mapa.** Se planteó un mapa de sólo kilómetros y el autor lo
paró: «yo no he dicho que no aparezcan los trazados». No volver a proponerlo.

Cómo está hecho:

- Se rellena desde `updateLabelVisibility()`, que ya corre en `zoomend` y en `moveend`: **el
  conjunto que calcula para agrupar las pastillas es exactamente el que hace falta aquí**, así que
  no se recorre nada dos veces.
- Las primeras son las más cercanas al centro de lo que se mira (`map.distance`), sin tope.
- El encuadre se comprueba contra **los puntos del track** (`rutasEnVista`), no contra la etiqueta.
  Son 66 rutas de unos 220 puntos y sale en cuanto encuentra el primero dentro, así que no se nota.
  Lo que no coge: un track que cruce la pantalla de lado a lado sin ningún punto dentro; a estos
  zooms no pasa, los puntos van cada 10 m.
- La foto es la que ya muestra su tarjeta en la lista, por `src`: el navegador la tiene cargada y
  no descarga nada nuevo.
- Se esconde con una ficha abierta o dibujando: ahí manda lo otro.

**Y va DESPUÉS de la caja del mapa, no dentro.** Metida dentro queda recortada y no se ve, porque
la caja tiene el alto fijo por `aspect-ratio`. Se inserta con `insertBefore` sobre el hermano
siguiente.

**Tres fallos propios al montarla, los tres del mismo tipo y por eso vale la pena recordarlos:**

- **`var tiraCercanas` declarada debajo de su primer uso.** Es **exactamente** el fallo de
  `grupoCapa` de unas horas antes, repetido: `pintaCercanas()` se llama durante el montaje, antes
  de llegar a esa línea, así que la primera pasada creaba la tira y la línea borraba después la
  referencia — y se creaba **una segunda tira**. Salían dos, una viva y otra congelada con 22
  fichas. **Todo lo que se cree desde `updateLabelVisibility()` va declarado arriba, con
  `labelSoloHref`.**
- **La firma de «lo que ya está pintado» no puede ir en `dataset`.** El DOM de mentira de
  `test_ui.cjs` devuelve un objeto **nuevo** en cada lectura de `dataset`, así que lo escrito se
  perdía; y no tiene `childNodes`. Entre las dos cosas el test se colgaba **sin imprimir nada**.
  Va en una variable del cierre.
- **A ese DOM de mentira le faltaba `insertBefore`**, y el test moría con código 137, que parece
  falta de memoria y no lo es. Se le añadieron `insertBefore`, `firstChild` y `nextSibling`, y
  `map.js` comprueba que existan antes de usarlos.

La lección, por tercera vez en el mismo día: **cuando el test de interfaz muere con 137 o se cuelga
sin imprimir, no es memoria — es que `map.js` está usando algo que su Leaflet o su DOM de mentira
no implementan.**

**La vista de mapa de la portada se lleva la pantalla (móvil).** Lo pidió el autor con su captura
delante: «¿cuándo se agranda el mapa? Es posible que ocupe más pantalla, más arriba, más ajustado,
para que abajo haya más sitio para las plantillas. Quisiera aprovechar todo lo más posible. Sobre
todo trazado, kilómetros y plantillas, lo que más se vea. Lo demás no tiene importancia mientras
esté a pantalla completa el mapa».

Entre la cabecera y el mapa había una franja muerta y la primera ficha salía cortada. Con
`body.vista-mapa` (lo pone `filters.js` al cambiar de vista) se esconde la cabecera, la caja se
pone **fija de borde a borde** y la tira se lleva una franja de verdad justo encima de la barra de
abajo. Medido en 390x844: la caja pasa de **310x310 a 390x587** —casi el doble de superficie— y la
tira de quedarse cortada a **200 px**, tres fichas enteras y la cuarta asomando. El reparto es un
solo número, `--tira-alto`.

Tres cosas de las que acordarse:

- **La barra de abajo se queda.** Es por donde se vuelve a la lista y donde están A pie / E-bike /
  Filtrar. En una primera pasada se escondió también el botón flotante y **se quedó sin salida**:
  ése es precisamente «Lista».
- **`:not(.ficha-pleno)`** en la regla de la caja: al abrir una ruta manda la otra regla, que es
  `inset:0`, y sin eso no ganaría por especificidad.
- `filters.js` llama a **`window.__avisaMapaTamano()`**, que `map.js` publica sólo en la portada:
  la caja cambia de tamaño por CSS y Leaflet no se entera solo. **Lo llama también `trazado.js`**
  al entrar y salir del lápiz: la tira se pinta desde `updateLabelVisibility()`, que corre en
  `zoomend` y en `moveend`, y abrir el lápiz no dispara ninguno de los dos — sin el aviso la tira
  se quedaba puesta mientras se dibujaba, y tocar una ficha abría una ruta encima del trazo.

**Y el filtro de actividad, en una fila fina flotando sobre el mapa.** Lo pidió el autor: «muy
disimulada, donde no ocupe; a pie o bicicleta o todas, arriba, en una fila horizontal muy fina, por
color verde o naranja».

Son 28 px translúcidos con desenfoque, como la pastilla de las capas, **encima del mapa y no antes
de él**: así no le quita ni un píxel de alto ni al mapa ni a la tira de fichas — medido, la caja
sigue siendo 390x587 y la tira 200 px. El color es el que pidió y es el de toda la web: **verde
