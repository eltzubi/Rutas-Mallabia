# preguntas.html y la guía «monta tu ruta»

> Movido tal cual desde `CLAUDE.md` el 10 de diciembre de 2026 para que no se
> cargue en cada sesión. Es historia y detalle técnico: léelo antes de tocar este tema.
> Lo que aquí se da por decidido sigue decidido.

**Preguntas frecuentes (`preguntas.html`).** Tercera pagina que no es una ruta, junto a `agua` y
`aviso-legal`, y como ellas va en `PAGES` (build y make_eu), en `ROUTE_PAGES` de make_eu y en
`NO_RUTA` de `check_site.py` — esa tupla es la que dice que no lleva tarjeta en la portada, y
`preguntas` es ademas la segunda pagina sin mapa. Nueve preguntas y la guía, en `<details name="faq">` nativo:
sin una linea de JavaScript, con teclado, y el propio navegador cierra la anterior al abrir otra
(«que se cierren facil», lo pidio el autor). Si un navegador viejo no entiende `name`, lo unico que
pasa es que se pueden quedar varias abiertas. El color sale de la actividad, como en todo el sitio:
naranja las de bici (`data-tema="bici"`), verde las de andar (`data-tema="pie"`) y el color de
enlace las generales, que no es ninguna de las dos y por eso no se lee como una actividad.
**Sin JSON-LD de `FAQPage` a proposito**: desde agosto de 2023 Google solo muestra ese resultado
enriquecido a webs oficiales de sanidad y administracion, asi que seria un segundo sitio donde
mantener las mismas diez respuestas, en dos idiomas, a cambio de nada.

**La guía paso a paso de «monta tu ruta»** es **un `<details>` más de la lista**, el último, con
el mismo `name="faq"` que los demás: el autor no la quiere abierta de por vida ocupando media
página. Va pegada a «¿Puedo montarme mi propia ruta?», que es su pregunta. Son siete pasos con su
captura, del lápiz al GPX, incluido el ojo de «Rutas» para ver qué hay debajo (si por ahí pasa un
camino que no es ninguna de las 65, o si el tramo enganchado cruza campo a través).

**La lista de carreras de la pregunta «¿Por qué algunas rutas coinciden con carreras de
montaña?» hay que tocarla al meter una ruta que sea una carrera.** Lo pilló el autor: «¿por qué
algunas rutas coinciden con carreras de montaña? Falta zaldutrail». Van ahí el Asto Trail de
Garai, la 7 Pago de Mallabia, la Amaraune de Berriz, la Ahuntzen de Elgeta, las Hiru Txikiak de
Ermua y el **Zaldutrail de Zaldibar**. No hay script que lo rellene: es prosa, en el castellano y
en su clave de `eu.py`.

**Las preguntas van agrupadas por tema**, no por orden de llegada: las tres de bici, luego las tres
de elegir ruta (Esfuerzo, niños, carreras), luego las dos de campo (agua, tracks) y al final las dos
de montarse la ruta. Lo pidió el autor: «las que más se parecen, juntas».

**Al abrir una pregunta, la página la pone a la vista** (el bloque del final de `src/js/app.js`).
Hace falta porque `<details name="faq">` cierra la anterior en el mismo paso y la página se encoge
de golpe: lo que acabas de tocar se va hacia arriba, a veces debajo de la cabecera pegajosa. Si la
pregunta cabe entera en la pantalla se centra; si no cabe —la guía mide 3.303 px en un móvil— se
lleva el título justo debajo de la cabecera, que es lo útil. Se esperan **dos fotogramas** antes de
medir: en el primero el navegador todavía no ha recalculado el alto de la que se cierra.

**Cada lengua tiene sus capturas.** Las de euskera son `img/guia/<paso>.eu.webp` y están hechas
sobre `index.eu.html`, porque en el mapa cambian los rótulos (**Bizi**, **Kaleak**, **Satelitea**) y
en la herramienta también. El cambio de ruta se hace con ocho claves de `img/guia/x.webp` a
`img/guia/x.eu.webp` en el diccionario `PREGUNTAS`, y **los dos juegos miden exactamente lo mismo**,
para que el `width`/`height` del marcado valga para ambos. Para rehacerlas: viewport de 390x844 y
dpr 2 (la franja del perfil, a 800 de ancho, que es la proporción de 760x79), los puntos del trazado
se meten con `window.__m.fire('click', {latlng})` y **no con el ratón** — traducir a coordenadas de
pantalla falla en cuanto la página se desplaza un poco—, y el recorte se centra en el propio
`.draw-line`. La lista de guardados se abre sola al pulsar «Gorde»: si además pulsas el botón de la
lista, la cierras.

El texto de la guía en euskera **lo escribió el autor entero**, y en el paso 6 lleva **dos viñetas**
donde el castellano tiene una frase seguida. Ojo con eso: `.guia-pasos li::before` pintaba el número
del paso también en las viñetas (salían «7» y «8»), así que el selector es **`.guia-pasos > li`**,
sólo hijos directos. Y donde él escribió «Rutas botoia» va **«Ibilbideak»**: es como se llama el
botón en la página en euskera, y además «Rutas» está en `SPANISH_TELLS` y tumbaría el build.

Las capturas están en **`img/guia/`**, en WebP de 760 px y 545 kB en total, y **no pasan por el
tren de imágenes**: `optimize_images.py` y compañía sólo miran los `.jpg` de `img/` y de `img/orig/`
con `os.listdir`, así que una subcarpeta les es invisible, y eso es justo lo que se quiere — son
pantallazos, no fotos, y reprocesarlos los estropearía. Se regeneran a mano con Playwright cuando la
herramienta cambie de aspecto. Todas van `loading="lazy"` menos la primera, y se muestran **a su
tamaño real como mucho** (`width:auto; max-width:100%`): estiradas a la columna entera se ven
borrosas.
