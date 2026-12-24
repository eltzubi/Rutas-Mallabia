# Portada: tarjetas, atajos, panel de información, filtros, compartir

> Movido tal cual desde `CLAUDE.md` el 10 de diciembre de 2026 para que no se
> cargue en cada sesión. Es historia y detalle técnico: léelo antes de tocar este tema.
> Lo que aquí se da por decidido sigue decidido.

# CLAUDE.md

## Panel de información de la portada (29 octubre 2026)

El autor ha elegido agrupar GPS, Aparcar, Comer, Dormir, Agua y Preguntas en
un solo acceso en la cabecera, con panel inferior en móvil y diálogo centrado
en escritorio. Esta decisión sustituye la fila de cinco atajos que describen
las notas históricas de abajo. El contenido original sigue en el HTML para
lectura sin JavaScript; `src/js/info-panel.js` mueve sus nodos al diálogo y
oculta los envoltorios originales al terminar de prepararlo. No clonar ni
mantener una segunda copia de teléfonos, enlaces, mapas o textos.

El botón usa `tripInfoBadge`: el controlador anterior de `noticeBadge` queda
como compatibilidad para páginas antiguas. El panel usa `<dialog>` nativo,
pestañas con teclado y devolución de foco sin cambiar el scroll. El chequeo
`driver.py aviso` comprueba ahora este panel, no el antiguo salto hasta el aviso.

**Última entrada, dificultad técnica y barra fija del móvil.** Tres datos nuevos en la ficha,
los tres escritos por `src/build.py`:

- `add_ultima_entrada` marca en la portada **la última ruta que entró**: va la primera de la rejilla
  (el orden lo lleva a mano `src/mallabia_tail.html`) y lleva `class="route-card is-new"` más una
  pastilla `.route-card-new` sobre la foto, «Nueva · 5 oct 2026». La fecha sale de `ULTIMA_ENTRADA`,
  que **se cambia a mano al publicar una ruta nueva**, y es la única de todo el sitio. La pastilla va
  en blanco/negro a propósito: el verde es «a pie» y el naranja «en bici», y en uno de esos colores se
  leería como la actividad de la ruta. Se probaron antes dos cosas que el autor quitó: una fecha de
  revisión **en cada ficha** (no quiere 57 fechas) y esto mismo como **una línea de texto bajo los
  totales** (lo prefiere en la tarjeta). El `is-new` obliga a que cualquier selector de
  `class="route-card"` admita la clase extra — ya se arreglaron `check_site.py` y
  `verify_route_consistency.py`; `build.py` lee el origen, donde no existe.
- `add_tecnica` pone **«Terreno»** junto a **«Esfuerzo»**, leyendo `TECNICA`, **que está vacío a
  propósito**: el esfuerzo sale de la distancia y el desnivel, que son datos, pero el terreno depende
  de lo pedregoso, estrecho, expuesto o embarrado que esté un sendero y eso solo lo sabe quien lo ha
  pisado. Lo pone el autor ruta por ruta; sin valor, el dato no aparece. **No derivarlo de
  `Superficie`**: una reconstrucción del sitio que el autor trajo lo hacía así y le salían 45 de 57
  rutas con la misma etiqueta — un dato que no distingue nada y que además afirma algo que no
  sabemos. El antiguo «Dificultad» se llama ahora **«Esfuerzo»** en las 57 fichas, en el filtro de la
  portada, en la nota y en el JSON-LD; los valores (Fácil/Media/Difícil) no cambian, que son los que
  usa el filtro.
- `add_quick_bar` deja **Mapa y GPX fijos abajo en el móvil** (`.quick-bar`, solo por debajo de
  768 px). El `body` gana 62 px de `padding-bottom` y el botón de volver arriba sube a 74 px para no
  quedar debajo.

**Las tarjetas de la portada, en tres tallas.** `make_card_thumbs.py` escribe, además del
`-card.webp` de 1100 px, un `-card-800.webp` y un `-card-450.webp`, y el `<picture>` de
`src/mallabia_tail.html` los declara con `sizes="(min-width:1024px) 340px, (min-width:768px) 46vw,
92vw"`. Medido en el navegador: la tarjeta ocupa 286-506 px por debajo de 768, 351-430 hasta 1023 y
340 clavados de ahí en adelante, así que un escritorio normal se lleva la de 450, un móvil corriente
la de 800 y uno muy fino (dpr3) la de 1100 — antes todos se bajaban la de 1100. Portada en un
escritorio normal: 2.350 → 1.102 kB. Cuesta 5,4 MB en el repositorio. Las tallas pequeñas salen de la
imagen ya nivelada de tono, no del original, para que las tres sean la misma foto.

**La portada no pide sus tracks hasta que se abre el mapa.** `data/trailhead.json` son 399 kB —
más que todas las fotos visibles de la portada juntas— y la portada arranca en vista de lista, con el
mapa dentro de un bloque oculto que mide 0x0. `src/js/map.js` espera a que la caja mida algo (el mismo
`ResizeObserver` que ya avisa de cuándo aparece) antes de pedir nada; en una ficha de ruta el mapa está
en la página desde el principio, así que ahí carga de inmediato, y sin `ResizeObserver` también, antes
que dejar a nadie sin mapa. Portada en móvil: 1.895 → 1.496 kB. Los dos caminos están cubiertos en
`scripts/test_ui.cjs` (los dos últimos tests).

andando, naranja en bici**, y «Todas» en el color del texto, que no es ninguna de las dos
actividades. Abajo quedan **Lista y Filtrar**, dos cajones anchos en vez de cinco estrechos.

Cuatro cosas que costaron una vuelta:

- **`.finder-toolbar` lleva `z-index:70`, o sea que es su propio contexto de apilamiento**, y el
  `z-index` de la fila sólo cuenta dentro de él. Con la barra en 70 y la caja del mapa en 150, la
  fila **se veía dibujada y no se podía pulsar**: todos los toques se los quedaba el mapa. Lo que
  sube a 160 es la barra entera, no la fila.
- En la barra `.activity-filter` es `display:contents` —se disuelve para que sus tres chips sean
  celdas de la rejilla—, así que aquí vuelve a ser una caja de verdad y la rejilla baja a **dos
  columnas**.
- **La barra no se aparta en esta vista** (`transform:none`). Además de que no hay nada que
  desplazar, un `transform` en ella la convertiría en el marco de referencia de la fila fija y ésta
  dejaría de ir pegada a la ventana.
- **Los mandos del mapa bajan los 28 px**: los de Leaflet por `.leaflet-top`, la pastilla de las
  capas por su `top`, y la columna de la derecha (ampliar, lápiz, opciones y, por debajo de 360 px,
  el ojo de «Rutas») con un `translateY` — cada uno tiene su propio `top` y por debajo de 360 todos
  cambian, así que trasladarlos vale para los dos repartos sin repetir ni un número.

Y **dibujando la caja se queda también con la franja de la tira** (390x787 en vez de 390x587), que
ahí la tira no está. Lo marca `body.dibujando`, que pone `trazado.js`.

**Ojo al mirar capturas de la portada en el móvil: hay un iframe de Google Maps detrás** (el de
«Dónde aparcar», en el acordeón). Chromium lo compone en su propia capa y **en las capturas de
Playwright el texto de alrededor aparece pintado por encima de la barra fija**, como si se
transparentara. No es un fallo de CSS: `elementFromPoint` dice que arriba está la barra, y quitando
el iframe del DOM la captura sale limpia. Se perdió un rato dándole vueltas a un `background`
translúcido que no tenía nada que ver.

**Los atajos a la información del final.** Lo levantó el autor: «no creo que nadie baje hasta
abajo, así que es posible que nunca lleguen a leer dónde comer o dónde dormir». Y tenía razón,
medido: **la portada mide 43 pantallas en un móvil** (36.506 px con 67 tarjetas) y el bloque de
«Dónde aparcar» empieza en la **42**; en el ordenador, 15 pantallas y empieza en la 15. En vista de
mapa sí queda cerca, porque el mapa ocupa una pantalla y la información viene detrás, y por eso él
notaba la diferencia.

Debajo de la cabecera va ahora una fila fina de cinco pastillas —**Aparcar, Comer, Dormir, Agua,
Preguntas**— que lleva allí de un toque. Cuesta **30 px** y cabe entera a 390 px en los dos
idiomas (con la letra a 9 px; ver abajo). Resuelve las dos mitades del problema: el viaje y, sobre
todo, **saber que eso existe**.
Las rutas siguen siendo lo primero; se descartó subir el bloque entero encima de la rejilla, que
cuesta unos 300 px y pone «Dónde aparcar» antes que las rutas.

**Y va la primera de `<main>`, pegada a la cabecera y encima de la foto. No es capricho: es el
único sitio donde la barra fija de abajo no se la come.** Nació debajo del aviso de «Léelo antes de
salir» y el autor lo vio en su móvil: «está pegado a la barra de abajo, deja un margen pequeño para
que se vea el círculo entero de alrededor». Medido a 390 px de ancho, ahí las pastillas acaban
**siempre** en el píxel 555, pase lo que pase, porque lo que tienen encima (cabecera, foto,
titular, entradilla y totales) no cambia de alto con la ventana. Lo que cambia es dónde empieza la
barra:

| ventana útil | aire hasta la barra |
|---|---|
| 844 | 232 px |
| 700 | 88 px |
| 620 | **8 px** |
| 580 | **tapadas 32 px** |
| 540 | **tapadas 72 px** |

Un margen no arregla eso: la barra es fija y lo único que sube las pastillas es quitarles alto por
encima. Se probó moverlas delante de `#beforeYouGo` y salió **4 px peor**, porque ese bloque
plegado no ocupa alto. Arriba del todo quedan en el píxel 97 y les sobran **479 px** a 620 y 399 a
540. De paso se ven al entrar, que era justo lo que se buscaba.

**Y llevan el margen lateral de la página, que no lo tenían**: 16 px en el móvil, 24 de 660 para
arriba y `max-width:1100px` de 1024 en adelante, como los demás bloques. Iban sin ninguno, así que
la primera pastilla nacía pegada al filo de la pantalla con el borde redondo cortado —la otra mitad
de lo del «círculo entero»— y en el ordenador la fila arrancaba **90 px a la izquierda** del
titular y de las tarjetas.

**La letra son 9 px, no 10, y la fila entra entera de 360 px para arriba.** Lo pidio el autor:
«minifica un poco la letra para que entren enteras horizontalmente». Medida la fila completa
—pastillas, huecos y margenes laterales— iba en **403 px en castellano y 389 en euskera**, asi que a
390 px el castellano se salía 13 px y había que arrastrarla con el dedo. Con 9 px, `letter-spacing`
.08em, relleno de 10 y hueco de 5 quedan en **352 y 340**. Por debajo de 360 sigue arrastrándose, y
se queda así: para que entrara a 320 habría que bajar a 8,5 px y ahí ya no se lee.

Tres cosas del montaje:

- **Cada atajo abre lo suyo y cierra los demás.** Antes solo abría el destino, así que pulsando
  «Aparcar» y luego «Dormir» el bloque se encuadraba con «Aparcar» desplegado delante y «Dormir»
  caía fuera de la pantalla. Medido antes de tocarlo, en 390x700: Aparcar aterrizaba en y 74,
  Dormir en **780** y Agua en **1.229**. El autor: «cuando le doy a Dormir que abra esa
  información; si le doy Agua, que abra esa. Cada cual la suya». Ahora los tres caen en 74, 175 y
  226. Se cierran desde el propio manejador y **no con `name=` en los `<details>`**, que eso
  cambiaría también lo que pasa al abrirlos a mano, y eso no lo ha pedido.
- **El enlace solo no basta.** Ahí abajo hay `<details>` plegados, así que saltar al ancla deja al
  visitante delante de un título cerrado. El bloque del final de `src/js/app.js` abre el que toca
  antes de ir, y espera **dos fotogramas** antes de medir, como en las preguntas: al abrir el
  `<details>` la página crece y la posición de antes ya no vale.
- **El salto es instantáneo, no suave.** Son 35.000 px en un móvil; animarlos sería un viaje de
  varios segundos.

Ojo: la portada tiene **dos** `section.info-accordion`. La de arriba es `#beforeYouGo` («Léelo antes
de salir») y la de abajo es `.practical-info`, que es ésta. Buscar por `info-accordion` a secas coge
la de arriba.

**Y una vez allí, saber dónde estás y cómo salir.** Lo levantó el autor en cuanto probó los atajos:
«cuando uno abre dormir o aparcar no sabe en qué parte de la página está, ni cómo salir de ahí».
Medido: caes en el **píxel 35.859 de 36.933**, la fila de atajos queda 35.332 px arriba y el bloque
**no tenía título** — la cabecera es la misma en toda la web, así que no orienta. El botón redondo de
«volver arriba» sí se ve ahí (comprobado, `y=720`, opacidad 1), pero él no lo registró como la salida,
que para el caso es como si no estuviera.

Dos cosas, las dos en el flujo y no flotando: un **título** al bloque («Información práctica») y un
**«↑ Volver arriba» escrito al final**, que hace lo mismo que el botón redondo —se le engancha la
misma función en `app.js`— para que no suba uno de golpe y el otro rodando.

**Y el atajo encuadra el BLOQUE, no el apartado.** Con el apartado, saltando a «Dormir» el título se
quedaba fuera de pantalla y seguías sin saber dónde habías caído. Los cinco plegados ocupan unos
250 px, así que yendo al principio del bloque se ven el título, las cinco filas —puedes saltar de
Dormir a Aparcar sin subir— y el que se acaba de abrir.

**Se descartó una X**, que fue lo primero que él propuso: una X significa «cerrar lo que se ha abierto
encima», aquí no hay nada encima —sólo has bajado— y al pulsarla seguirías en el píxel 36.000.
También se descartó, de momento, repetir la fila de atajos dentro del bloque o dejarla pegada arriba.

**Y un poco de color en esos desplegables.** El autor los vio en su móvil: todo gris, cinco filas
iguales. Llevan ahora el mismo tratamiento que los de `preguntas.html` —un `--acento` con su versión
suave— y el acento es **`var(--link)`**, que es el que esa página usa para lo que **no es una
actividad**: el verde y el naranja están cogidos y aquí dirían algo que no es. Se enciende lo justo:
el icono siempre teñido, y al abrir el círculo pasa a relleno, el título y el signo toman el acento y
el cuerpo coge un lavado muy suave. Cerrado sigue siendo una lista tranquila.

**La provincia volvió a la barra del móvil el 28 de octubre, y sin el punto.** Estuvo escondida por
debajo de 480 px un día: el autor la vio apretada —«Bizkaia acaba justo donde empiezan los
iconos»— y se midió **0 px de hueco a 360, a 390 y a 412**. Al verla desaparecer dijo lo otro:
«**Bizkaia es importante que aparezca, pero sin punto**». Y cabe, con dos cosas y ninguna es
esconderla:

- **Fuera el « · »**, que son 14 px. El espacio entre «Mallabia» y «Bizkaia» lo pone ahora el CSS
  (`.place-prov::before`, dos espacios duros), no el HTML.
- **El apretado que ya existía por debajo de 360 px sube hasta 479**: letra de 10 px, espaciado
  .06em, relleno de 11 y los iconos a 8. Estaba escrito para que «MALLABIA · BIZKAIA» no se
  partiera en dos líneas a 320, y sirve igual aquí.

Medido el hueco entre el rótulo y el primer botón, con las dos: **16 px a 360, 31 a 375, 46 a 390,
68 a 412, 86 a 430**. Por debajo de 360 la barra entera se saldría (a 320 se pasa 21 px), así que
ahí —y sólo ahí— la provincia sigue escondida. Las fichas de ruta no se tocan: tienen su propio
rótulo en `route.css`, con menos botones al lado, y **conservan el punto**.

**El filtro de actividad recentra el mapa de la portada.** Pasar de «A pie» a «E-bike» dejaba el
encuadre donde estuviera — y si el visitante había arrastrado el mapa, podía quedarse mirando una
zona sin ninguna de las rutas que el filtro deja. `encuadraVisibles()` en `src/js/map.js` reencuadra
sobre las rutas visibles **aunque el visitante ya hubiera movido el mapa**, y marca `userMoved` para
que el siguiente cambio de tamaño del contenedor no devuelva el encuadre general y lo deshaga. Solo
se dispara **cuando el conjunto visible cambia de verdad** (la firma de los `href` visibles), para no
dar un salto por cada tecla del buscador que no quita ninguna ruta; la primera vez solo se anota la
firma, porque de ese encuadre inicial ya se ocupa `fit()`. Solo en la portada.

**Compartir, también en la portada.** Lo pidió el autor: hasta ahora el botón sólo salía en las
fichas y no había forma de pasarle la web entera a nadie desde la principal. Va en la misma barra de
arriba y en el mismo sitio que en una ficha, delante del idioma. **Guardar no**, que ahí el corazón
va en cada tarjeta y uno para «toda la web» no diría nada. El texto que comparte no sale del `h1`
—que ya es «Trabakutik» y saldría repetido— sino de una línea propia con **las rutas contadas en el
momento**, para que el número no se quede viejo: «Trabakutik · 66 rutas a pie y en e-bike por
Mallabia y alrededores».

Costó un arreglo de sitio: a **320 px** la barra ya iba al límite («ahí no sobran más que un par de
píxeles», dice el comentario de `home.css`) y el botón la sacaba **30 px** de la pantalla. Por debajo
de 360 px la portada deja el rótulo en **«Mallabia»** a secas (`.place-prov`, sólo en la portada):
son 69 px que sobran de la provincia, de sobra para el botón y para la holgura que faltaba desde
antes.

**El número de rutas lo escribe el build, no la mano.** Las fuentes ponen `{{RUTAS}}` y
`pon_cuantas_rutas()` lo cambia por `len(_trailhead())`, que es la lista de tracks del mapa de la
portada — justo de lo que hablan esos textos («caminos grabados en alguna de las N rutas», «esconde
los N trazados») y el mismo fichero del que sale el zip, así que las dos cifras no se pueden
separar. Lo pidió el autor después de encontrárselo viejo: la página de preguntas decía «las 65
rutas» con 66 publicadas, el euskera «65ak zip bakar batean» y el comentario de la 404 seguía en 61.
Eran **ocho sitios** que había que recordar en cada ruta nueva.

Va al final de la cadena de cada página, y **la 404 se escribe fuera de ese bucle**, así que
`write_404_page` lo llama aparte. Las dos comprueban que no quede ninguna marca sin sustituir y
**paran el build** si queda. Probado de verdad: con un track de más en `trailhead.json` las páginas
pasan a decir 67, y al quitarlo vuelven a 66.

## Filas deslizables en el móvil (19 diciembre 2026)

Lo pidió el autor con una captura de Explorar de la app Pro: «opción BTT y andando en horizontal, con facilidad
media y demás». Se le enseñaron tres maquetas sobre la portada real (A: filas por actividad con tarjeta grande;
B: «A pie | E-bike» arriba y una fila por esfuerzo; C: filas por actividad con tarjeta corta y «Ver todas →») y
dejó elegir: se hizo la **C**. La fila se llama **«E-bike»**, como el resto de la web (BTT solo hay una ruta).

- **Solo por debajo de 660 px y con la portada sin filtrar** (actividad «Todas», sin buscar, sin distancia ni
  desnivel). Con cualquiera de esos, vuelve la rejilla de siempre. El esfuerzo sí deja las filas: los botones
  Todas/Fácil/Media/Difícil de encima usan el mismo `state.difficulty` que el diálogo de filtros.
- **«Ver todas →»** elige esa actividad (la rejilla, filtrada); **«Todas»** de la barra devuelve las filas.
- Las tarjetas de las filas son **copias** de las de la rejilla (`filters.js`, `montaFilas`): una ruta de las dos
  actividades sale en las dos filas. El corazón se lo pone `app.js` también a las copias y va a la par con el de la
  rejilla. Piden la foto con `sizes="80vw"`.
- En el ordenador no cambia nada, y las seis primeras de la rejilla siguen alternando bici y a pie.
- Con las filas, la portada del móvil mide ~1.600 px (antes ~37.000). Por eso `driver.py filtros` prueba la barra
  que se aparta en la rejilla de E-bike.

**La tarjeta de la fila, rehecha el mismo día.** La corta (2,25 por pantalla, foto de 98 px) le pareció al autor
«demasiado pequeña y poco efectiva». Se le enseñaron tres más (A: foto grande con el texto encima; B: una ruta
destacada arriba, que se descartó porque repetía la primera de su fila; C: como la A más el perfil de altura y el
tiempo) y eligió **la del gráfico (C)**:
- 80 % del ancho, foto 16:13 con **250 px de alto mínimo** (con menos, a 320 px el nombre se metía bajo «Nueva»).
- Encima de la foto, en blanco sobre un velo oscuro y en los dos temas: nombre (2 líneas), km y desnivel, una
  **pastilla de esfuerzo** (verde/ámbar/rojo; el texto sale del desplegable de esfuerzo, así que en euskera dice
  Erraza/Ertaina/Zaila), el tiempo a pie y el **perfil de altura** abajo.
- Sin el mapita de la esquina: tapaba el texto. En la rejilla sigue.
- «Nueva» no llega al corazón: en euskera la fecha es larga y a 320 px pasa a dos líneas.

## «Elige un monte» en el móvil (19 diciembre 2026)

Sustituye a «Alrededor de Trabakua» (la rosa de trazados, 81 rutas, que estuvo unas horas). El autor pidió «más
propuestas, ideas poco novedosas» y luego «elige un monte, saca ideas de ahí». Va en el mismo sitio: dentro del
bloque de filas, debajo de Todas/Fácil/Media/Difícil y encima de «A pie».

- **El horizonte que se ve desde Trabakua, 360°, deslizable con el dedo**. Cada monte que toca alguna ruta es un
  punto a su altura y en su rumbo real; la silueta que los une **es dibujada** (curvas suaves), no el terreno real.
- **El cielo cambia con la hora** (día, ocaso, noche) y **el sol sale en su sitio** (azimut y altura calculados en
  el navegador, fórmulas de NOAA, hora de Madrid). Debajo del título: «El sol se pone a las HH:MM tras X», donde X es
  el monte más cercano al punto de la puesta; de noche, la hora del amanecer.
- **Tocar** elige el monte más cercano al dedo; debajo sale su ficha: altura, distancia y dirección desde Trabakua,
  cuántas rutas suben y las 4 primeras (con «Ver las N ↓»). Al entrar sale elegido el más alto (Oiz), centrado.
- El esfuerzo de arriba también filtra: los montes sin rutas de ese esfuerzo se apagan; si no queda ninguno, el
  bloque se oculta.
- **Datos: `data/montes.json` (~7 kB), lo escribe `build.py` (`escribe_montes`)** con las cimas de
  `scripts/osm/pois.json` (OSM, `natural=peak` con altura). Una ruta «sube» un monte si su track pasa a menos de
  120 m (`MONTE_TOCA_M`); cimas del mismo nombre o a menos de 300 m se juntan. La portada sigue **sin** bajar
  `trailhead.json`; lleva su `?v=` (`data-montes` en `#routeResults`).
- **Nombres**: `MONTE_NOMBRE` en `build.py` cambia el nombre de OSM por el que usan los títulos de la web (Oizgana →
  Oiz, Zengotitagana → Zengotitagane, Axmakurra → Axmakur, Eguarbitza → Egoarbitza, Santamarinazar/Santamariñazar →
  Santamañazar, Astarloako atxa → Astarloko Atxa). Puesto por Claude, **pendiente de que el autor lo mire**.
- Textos en euskera puestos por Claude, pendientes de revisión: «Aukeratu mendi bat», «N ibilbidek igotzen dute»,
  «Guztiak ikusi», «Eguzkia HH:MMetan sartzen da, X atzean», «Egunsentia:», las direcciones y I/E/H/M.

### El cielo con el tiempo de ahora (20 diciembre 2026)

El autor pidió «ver el clima que hace en la zona como fondo». `cieloConTiempo()` en `filters.js` pide a
**Open-Meteo** (`current=weather_code,temperature_2m`, coordenadas del aparcamiento redondeadas a 0,01°)
el tiempo de ahora, lo guarda **media hora** en `sessionStorage` (`cielo-ahora`) y pone `data-tiempo` en
`.monte`: despejado, nubes, cubierto, niebla, llovizna, lluvia, nieve o tormenta (códigos WMO). La hora
sigue poniendo la luz (`data-fase`). Las plantillas son CSS puro al final de `home.css` (nubes que se
mueven detrás de los montes, lluvia y nieve delante, relámpago, niebla en los valles); con
«reducir movimiento» se quedan quietas. Debajo del título: «Ahora en Trabakua: 9 °C, lluvia». Sin red o
sin respuesta, el cielo de la hora. `?tiempo=lluvia` fuerza una plantilla para verla. Primero se probó
en `index-nuevo.html` y el autor pidió ponerlo también en la portada de siempre. El aviso legal nombra
ahora esta petición (los dos idiomas). Textos en euskera puestos por Claude, pendientes de revisar.

**Rehecho con lienzos el mismo día**, a partir del prototipo «Cielo en movimiento» que trajo el autor
(«no parece tan real tu plan»). Las plantillas de CSS (óvalos y rayas) se cambiaron por dos `<canvas>`
(`cieloAnimado()` en `filters.js`): detrás de los montes, el degradado de la paleta (claro, gris o
tormenta, según día/atardecer/noche), estrellas si está despejado de noche y dos capas de **nubes con
textura de ruido** generada en el navegador (no fotos); delante, **gotas sueltas con profundidad**
(120 lluvia, 65 llovizna, 150 tormenta con destello cada 7 s), copos (45) o la niebla en los valles. Es
su estilo «Natural». La animación va a ~30 fps y **se para** si el bloque no se ve, si la pestaña está
oculta o con «reducir movimiento». La cabecera toma el color de arriba de la paleta.

## «Elige un monte»: la vista real de 360° desde encima de Trabakua (20 diciembre 2026)

Pedido por el autor después de ver que el paisaje dibujado «parecía los Andes» y era «cutre». Primero
se probó **una vista desde la cima de cada monte** (commit 7cea10b4): no funcionó — al tocar un monte
cambiaba el punto de vista, desde las cimas bajas quedaba medio cuadro de cielo y casi nada llevaba
nombre. El autor propuso «un 360 desde Trabakua», y es lo que hay ahora, con el relieve de verdad.

- **El ojo va 200 m por encima del collado de Trabakua (610 m), como desde un dron.** A ras de suelo
  se ven 16 de las 28 cimas de las fichas (el collado tapa Oiz, Kalamua, Iturrizuri…); a 200 m, 24.
  Las 4 que siguen tapadas (Gaztelumendi, Sarrimendi, Askako, Iturrizuri) se pueden elegir igual:
  salen con el punto hueco y «(no se ve)». `SOBRE_TRABAKUA_M` en `scripts/make_vistas.py`.
- **Datos: `data/vista-trabakua.json` (~36 kB)**, de `scripts/make_vistas.py`: Terrain Tiles de AWS
  (terrarium, zoom 12, ~30 m), bajadas **solo al correr el script** (caché en `.cache-dem/`, fuera del
  repositorio); el visitante no pide nada a AWS. Para cada rumbo (0,25°) guarda, en 24 franjas de
  distancia (250 m a 35 km, geométricas), el ángulo más alto visto, con curvatura y refracción; más
  las cimas de `montes.json` con rumbo, distancia y ángulo (rayo a rayo; las tapadas de las fichas, con
  `"o":1`). `build.py` apunta en `montes.json` el fichero con su huella (`"w"`).
  **Si cambian las cimas: `make_vistas.py` y luego `build.py`.**
- Dibujo (`filters.js`): franjas de la lejana a la cercana, color mezclado hacia la bruma según la
  distancia (día, atardecer, noche, nieve, gris), alto ×2 (`VISTA_ALTO`), 70° de ancho en el móvil. La
  altura del cuadro sigue al rumbo (la cresta más alta a ±35°, suavizada), para que hacia el mar no
  quede medio cuadro de cielo. El sol va a su altura real y se esconde tras las crestas. Nombres solo
  de cimas de las fichas: la elegida (amarilla) y luego las más altas, en cuatro alturas sin pisarse;
  las demás quedan en punto, que también se toca.
- **El valle con el color de la estación (21-dic-2026, pedido por el autor):** cada monte va del color de su luz
  en la cresta al de la estación en sus 65 px de abajo: verde de marzo a septiembre, tonos de otoño (óxido,
  ocre, rojo de haya y algún verde, uno por franja) en octubre y noviembre, y verde apagado tirando a pardo en
  invierno. Se apaga hacia la bruma en las franjas lejanas. De noche va con la mitad de fuerza
  (`VALLE_FUERZA`): más bajo no se ve y más alto parece iluminado. Se le enseñaron cuatro opciones fijas y
  eligió la que cambia con la estación. El mismo día pidió «tonos más fuertes a los verdes y rojos»: colores más
  saturados, el degradado más corto (65 px) y algo más de fuerza de noche (0,62).
- **Deslizar gira la vista** (360°); tocar un nombre o un punto, o las flechas, eligen monte y la vista
  gira hasta él.
- Crédito de los datos (Copernicus EU-DEM) en el aviso legal, en los dos idiomas.
- **Fallo de la segunda vuelta (arreglado el 20-dic-2026, lo vio el autor):** `dif()` usaba
  `(a - b + 540) % 360`, y el `%` de JavaScript da negativos; con el rumbo acumulado por encima de
  ~540° (vuelta y media con el dedo) los nombres y puntos se iban fuera del cuadro y solo quedaba el
  relieve. Ahora `dif()` normaliza antes y el centro se guarda siempre entre 0 y 360. Medido: con el
  dedo, 29 de 40 vistas sin nombres antes; 0 después.
- «Elige un monte» lleva dos franjas de pinos en primer plano (21 dic 2026, el autor lo pidió sobre una muestra ilustrada). Son decorado, no terreno medido; van atadas al rumbo y tienen claros de prado. Código: `bosque()` en `src/js/filters.js`.

## «Elige un monte» · tres vistas con un solo selector (24 diciembre 2026)

- En la esquina inferior derecha de la panorámica hay un selector nativo. Conserva los 236 px de alto,
  el rumbo, la cima elegida, el esfuerzo y la ficha al cambiar de estilo. El área táctil mide 44 px de alto.
- Natural (inicial) deja el cielo transparente para conservar el sol, las nubes y la precipitación.
  Atardecer simula luz de poniente. Topográfico dibuja curvas cada 25 m, resaltadas cada 100 m.
  En estos dos estilos se detiene la animación del cielo. El parte de la cabecera se mantiene.
- Los tres WebP de `img/trabakua-360-*.webp` son panorámicas cilíndricas a 14 píxeles por grado.
  El norte está en ambos bordes, y la vertical va de +32° a −40°. Punto de vista, rumbos y corrección
  de la curvatura como en `make_vistas.py`, sin duplicar la altura. Se proyectan las ortofotos de 2025
  de Eusko Jaurlaritza / Gobierno Vasco. geoEuskadi sobre el modelo de elevación de Terrain Tiles.
  Las imágenes se sirven desde la propia web. Si cambia el punto de vista habrá que regenerarlas.
- La primera imagen se pide al acercarse a la panorámica y las otras al elegirlas. Mientras tanto se
  dibujan las franjas y los pinos de antes. Si falla la descarga se sigue viendo el último paisaje disponible.
