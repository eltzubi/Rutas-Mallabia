# El tiempo (Open-Meteo, Euskalmet) y servicios de terceros

> Movido tal cual desde `CLAUDE.md` el 10 de diciembre de 2026 para que no se
> cargue en cada sesión. Es historia y detalle técnico: léelo antes de tocar este tema.
> Lo que aquí se da por decidido sigue decidido.

**El tiempo de los proximos dias, en cada ficha.** `add_weather()` en `src/build.py` escribe debajo
del mapa un bloque vacio y **oculto** (`<section class="weather" hidden>`) con las coordenadas del
primer punto del track de esa ruta; `src/js/weather.js` pide el pronostico y lo rellena. Si no hay
cobertura, si el servicio no responde o si la respuesta no trae lo esperado, **el bloque se queda
oculto** y la ficha se ve igual que antes: un extra no puede romper la pagina.

Los datos son de **Open-Meteo**, que es gratis, sin clave, sin cuenta y con CORS abierto — por eso se
puede llamar desde el navegador en una web estatica. **AEMET** pide una clave que en un sitio estatico
quedaria a la vista de cualquiera, y **met.no** exige identificarse en una cabecera `User-Agent` que un
navegador no deja poner: ninguno de los dos vale aqui. La respuesta se guarda **una hora** en
`sessionStorage` con las coordenadas redondeadas a 1 km, asi que mirar cuatro fichas que salen de
Trabakua hace una sola peticion. El service worker no lo toca (solo atiende peticiones del propio
origen), asi que nunca se sirve un pronostico viejo de la cache.

Las etiquetas que escribe el JavaScript (Hoy/Mañana, los dias de la semana, los diez estados del cielo)
viven en `eu.UI` como todas las demas y `build.py` se las pasa en un `data-textos` con JSON, en vez de
duplicar las traducciones dentro del `.js` — que es uno solo para los dos idiomas.

**Y debajo de los cuatro dias, el texto oficial de Euskalmet.** Lo pidio el autor: «el tiempo creo
que esta aplicacion no da una, busca otra alternativa». Se probaron las alternativas de verdad, no
leyendo sus webs:

- **Euskalmet si se puede usar, y es el hallazgo bueno.** Hay un fichero abierto **sin clave**,
  `opendata.euskadi.eus/contenidos/prevision_tiempo/met_forecast/opendata/met_forecast.xml`, que
  responde `Access-Control-Allow-Origin: *` y se actualiza a las 06:00. Trae el texto de la
  prevision **en castellano y en euskera**, escrito por quien pronostica este valle.
- **Solo se enseña el de hoy.** Entraban hoy y manana y eran dos parrafos largos debajo de cada
  ficha; el autor dijo «recorta». El de manana sigue llegando en el mismo fichero: volver a
  ponerlo es cambiar `DIAS_LOCAL` de 1 a 2 en `src/js/weather.js`.
- **Pero no sustituye a Open-Meteo**: solo da **hoy y manana**, sin probabilidad de lluvia, y sus
  temperaturas son de seis ciudades (Bilbao, Donostia, Vitoria, Pamplona, Mondragon, Laguardia),
  ninguna de por aqui. Por eso se **suma** debajo en vez de reemplazar la tira de cuatro dias.
- **Dos trampas al leerlo**: el fichero viene en **ISO-8859-1**, asi que hay que decodificarlo a
  mano (`arrayBuffer()` + `TextDecoder('iso-8859-1')`); con `response.text()` los acentos salen
  rotos. Y `pideLocal()` se llama **tambien en la rama de la cache**, que ahi habia un `return`
  temprano y si no el texto no salia al volver a una ficha.

**Lo que NO se hizo, y por que.** Se compararon ocho modelos para el mismo punto y dia y la
probabilidad de lluvia iba de **30 %** (lo que da la mezcla por defecto, que es lo que usa la web) a
**88 %** (ECMWF, MET Norway, UK Met Office). Tentaba cambiar de modelo, pero **el texto oficial de
Euskalmet para ese dia no mencionaba lluvia**, asi que el 30 % se le parecia mas que el 88 %.
Cambiar de modelo a ciegas podia empeorarlo, y no hay manera de saber cual acierta sin seguirlo
varios dias. Tampoco sirve **pasarle la altura real** a Open-Meteo: el modelo ya situa Trabakua a
430 m frente a los 412 reales, 0,1 oC de diferencia. AEMET y met.no siguen descartados por lo de
siempre (clave a la vista, cabecera que un navegador no deja poner).

Esto suma **dos terceros mas** a los que ya veian la IP de cada visitante al pintar el mapa
—geoEuskadi por las teselas y Open Data Euskadi por este texto—; esta dicho en el aviso legal, en
los dos idiomas, y al pie del propio bloque. **El aviso legal se habia quedado atras** cuando entro
la capa de geoEuskadi: nombraba solo al IGN, CyclOSM, Esri y Open-Meteo. Al anadir una capa o un
servicio hay que tocarlo, y su clave en `eu.py`.

**Y hay un iframe de Google Maps en la portada**, dentro del desplegable «Dónde aparcar»: marca el
puerto de Trabakua, las mismas coordenadas que el marcador de aparcamiento del mapa propio. Va con
`loading="lazy"`, así que sólo carga si alguien abre ese desplegable, pero cuando carga **Google
pone sus cookies**, y eso contradecía dos frases del aviso legal: la lista cerrada de servicios
externos (IGN, CyclOSM, geoEuskadi, Esri, Open-Meteo, Euskalmet) y el «esta web no usa cookies de
rastreo ni analítica de ningún tipo». Se le planteó al autor quitarlo —el mapa de la web ya marca
ese punto— y eligió dejarlo y declararlo, así que **el aviso legal lo nombra ahora en los dos
idiomas** y la frase de las cookies dice «no pone ninguna cookie propia», con Google como única
excepción. Si algún día entra otro contenido incrustado, lo mismo: mirar esas dos frases.

**Desde el 20 de diciembre de 2026 la portada también pide a Open-Meteo** el tiempo de ahora, para el
cielo del horizonte «Elige un monte» (detalle en `portada.md`). No es un servicio nuevo, pero el aviso
legal decía que solo lo pedía el bloque de las fichas: se añadió esa frase en los dos idiomas.
