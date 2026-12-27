#!/usr/bin/env python3
"""Rebuilds the site's HTML pages from the source templates in this folder.

Architecture:
  - Each page (mallabia = home, trabakua/iturrizuri/zenarruza = routes) is
    written as a <name>_head.html + <name>_tail.html pair, so they're small
    enough to edit directly even though the final assembled page has huge
    embedded base64 images.
  - Stylesheets live in css/ and are copied to the repo root as real files
    linked from each page's <head>, so the browser downloads and caches
    them once instead of duplicating them inline on every page:
      fonts/inline_fonts.css -> fonts.css   (self-hosted @font-face rules)
      css/home.css           -> home.css    (the home page)
      css/route.css          -> route.css   (every route page; they share
                                             one stylesheet, so a design
                                             change lands in one place)
  - Each pair is concatenated into a full standalone HTML document and
    written to its own file at the repo root (OUT_NAME below) -- these are
    real, independently loadable pages, not iframes. Home is index.html so
    GitHub Pages serves it at the site root; every other page keeps
    navigating between real files (<a href="trabakua.html">), so URLs are
    shareable/bookmarkable per route and each page only downloads its own
    photos.
  - Theme (light/dark) persists via localStorage directly -- every page
    shares the same real origin, so no cross-page relay is needed. A tiny
    inline script at the top of <head> applies the saved theme before first
    paint (avoids a flash of the wrong theme); the theme-toggle button's
    script (bottom of body) just flips it and writes back to localStorage.
  - The site is bilingual (Spanish + Basque). Only the Spanish _head/_tail
    files are written by hand; the Basque ones (*_head.eu.html /
    *_tail.eu.html) are GENERATED from them by src/i18n/make_eu.py using
    the string tables in src/i18n/eu.py. So the workflow after changing any
    Spanish text is always:

        python3 src/i18n/make_eu.py    # update Basque, fails if it's stale
        python3 src/build.py           # write both languages

    make_eu.py refuses to run when a Spanish string it knows has changed,
    which is what stops the two languages from drifting apart. To reword
    something in Basque, edit src/i18n/eu.py -- never the .eu.html files,
    they are overwritten.

  - To add a new route page: create <name>_head.html + <name>_tail.html,
    add "<name>" to PAGES below (home stays first), link to it with a plain
    <a href="<name>.html">, and add its strings to src/i18n/eu.py.

IMPORTANT: any file with embedded base64 (fonts/inline_fonts.css,
*_tail.html once photos are added) is huge -- do not open these with
a plain text editor or a tool that reads/prints whole files. Use
Python with a line-length filter (e.g. `if len(line) < 300`) to find
line numbers, and edit via string replacement in a script, not by
hand.

Usage:
    python3 src/build.py
Writes index.html, trabakua.html, iturrizuri.html, zenarruza.html and
fonts.css to the repo root, which GitHub Pages serves.
"""
import bisect
import glob
import hashlib
import math
import xml.etree.ElementTree as ET
import json
import html
import html.entities
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

sys.path.insert(0, os.path.join(HERE, "i18n"))
import eu  # noqa: E402  -- el texto en euskera vive ahi, no aqui

# Catches a real bug class: writing "case&riacute;os" instead of
# "caser&iacute;os" (a letter from the word swallowed into the entity name)
# produces a name with no such HTML5 entity, so the browser prints the
# escape sequence literally instead of the accented letter. Python's own
# entity table is the authoritative list of what actually decodes.
_ENTITY_RE = re.compile(r"&(#?\w+);")


def check_entities(html_text, label):
    bad = sorted({
        m.group(0) for m in _ENTITY_RE.finditer(html_text)
        if not m.group(1).startswith("#") and (m.group(1) + ";") not in html.entities.html5
    })
    if bad:
        raise SystemExit(
            f"\n{label}: malformed/unknown HTML entities: {bad}\n"
            "A nearby letter was probably swallowed into the entity name "
            "(e.g. \"case&riacute;os\" instead of \"caser&iacute;os\") -- "
            "fix the source file, not this generated one."
        )


def read(*parts):
    with open(os.path.join(HERE, *parts), encoding="utf-8") as f:
        return f.read()


def assemble_page(name, suffix=""):
    return read(f"{name}_head{suffix}.html") + read(f"{name}_tail{suffix}.html")


# Navegación GPS: enlace único generado en cada ficha con GPX real.
# Mantenerlo en el generador, nunca modificar las páginas publicadas a mano.
def add_navigation_link(page_html, page, lang):
    if not os.path.isfile(os.path.join(HERE, f"{page}.gpx")):
        return page_html
    label = "Navegar con la app" if lang == "es" else "Aplikazioarekin nabigatu"
    destination = (
        "https://eltzubi.github.io/trabakutik-gps-pruebas/nuevo.html"
        f"?ruta={page}"
    )
    # En Android el intent debe salir directamente del toque en la ficha.
    # Si el navegador no puede abrir la app, usa la página de instalación.
    from urllib.parse import quote
    install = "https://eltzubi.github.io/trabakutik-gps-pruebas/instalar.html"
    intent = (
        f"intent://navegar?ruta={quote(page, safe='')}"
        "#Intent;scheme=trabakutikgps;package=com.trabakutik.gps;"
        f"S.browser_fallback_url={quote(install, safe='')};end"
    )
    open_app = (
        "if (/Android/i.test(navigator.userAgent) && !window.TrabakutikAndroid) {"
        f"event.preventDefault(); window.location.href='{intent}';"
        "}"
    )
    link = (
        '<div class="gps-nav-entry" style="padding:12px 15px 0;'
        'max-width:920px;margin:0 auto">'
        f'<a href="{destination}" class="gps-nav-launch" '
        f'onclick="{html.escape(open_app, quote=True)}" '
        'style="display:inline-flex;align-items:center;gap:8px;'
        'border:1px solid #64dcf4;border-radius:999px;'
        'padding:11px 17px;background:#102d3b;color:#d7fbff;'
        'font:600 13px system-ui,sans-serif;text-decoration:none">'
        f'&#10148; {label}</a></div>'
    )
    return page_html.replace("<main>", "<main>" + link, 1)


# First entry is home; it's the one written to index.html.
PAGES = ["dhbide", "mendibilatzetik", "arantzazuaizkorri", "urkiolaanboto", "trabakuaastarlokoatxa", "mallabia", "astabarandiku", "barinagazuzen", "garaimatiena", "gereaiturzuriebike", "gereaiturzuri", "elgetabira", "ugunaotzarreta", "vueltaoiz", "garaiurdaixa", "lekeitio", "trabakua", "iturrizuri", "zenarruza", "argineta", "gerea", "zengotitagane", "oiz", "arietzu", "urko", "sancristobal", "iturreta", "egoarbitza", "urregarai", "kalamua", "mundiokokoba", "iruzubieta", "mendibil", "arteta", "artetaberanoarandono", "goita", "hirutxikiak", "zaldibar", "maguna", "7pago", "7pago16", "barinaga", "muniozguren", "exigente", "potrera", "aixola", "intxorta", "artetaasuntza", "trabakuamallabia", "betzun", "sarrimendi", "longa", "zengotitaosmagain", "axmakuriturrizuri", "amaraune", "astarlokoatxa", "garaimaguna", "sanpedrobidarte", "sancristobaloiz", "axmakurandikoa", "markinabolibar", "baldaburuakarregi", "asuntzabira", "gereaoculta", "sancristobalgaraiandikoa", "zengotitaiturzuri", "santamanazarandikoa", "markinakobau", "mallukitoko", "santaeufemia", "markinaurjauziak", "ahuntzen", "longaurjauziak", "astorkigane", "karabieta", "galdaraminio", "garaigaztelu", "ixuakalamua", "trabakuadeba", "trabakuaondarroa", "askakosantakataline", "garaikanala", "aixolaintxorta", "zengotitamaguna", "zengotitagarai", "lejarreta", "zaldutrail", "preguntas", "agua", "aviso-legal"]
# lang code -> (source-file suffix, output-file suffix)
LANGS = {"es": ("", ""), "eu": (".eu", ".eu")}

SITE_URL = "https://trabakutik.com/"

# La portada es la excepcion: lo que sirve trabakutik.com/ es el castellano,
# asi que el castellano se lleva el index.html a secas y el euskera se va a
# index.eu.html. La raiz es la URL que se teclea, la que se comparte y la que
# recibe los enlaces de fuera, y lo que se busca es casi todo en castellano;
# el 22-sep-2026 se probo al reves y el 22-oct se volvio. No hay redireccion
# por JavaScript en medio: cada idioma se sirve de verdad en su direccion, y
# las que quedan atras llevan su pagina puente (write_legacy_es_home).
HOME = "mallabia"
HOME_OUT = {"es": "index.html", "eu": "index.eu.html"}


def out_name(page, lang):
    if page == HOME:
        return HOME_OUT[lang]
    return f"{page}{LANGS[lang][1]}.html"


def retarget_home_links(page_html, lang):
    """Ajusta la portada de la salida en euskera.

    Las fuentes se escriben en castellano enlazando la portada como
    index.html y el euskera como index.eu.html, que es exactamente lo que
    toca ahora en la salida ES: ahi no hay nada que reapuntar. En la salida
    EU los enlaces los cambia ya EU_OF en make_eu.py; lo unico que queda es
    la portada declarandose a si misma, porque en el fuente lo hace con la
    raiz a secas y la raiz es la castellana.
    """
    if lang == "es":
        return page_html
    # La raiz sin nombre de fichero solo la usa la portada, asi que esto no
    # toca ni el canonical ni el JSON-LD de ninguna otra pagina.
    for antes, despues in (
        ('<link rel="canonical" href="https://trabakutik.com/">',
         '<link rel="canonical" href="https://trabakutik.com/index.eu.html">'),
        ('<meta property="og:url" content="https://trabakutik.com/">',
         '<meta property="og:url" content="https://trabakutik.com/index.eu.html">'),
        ('"url": "https://trabakutik.com/",',
         '"url": "https://trabakutik.com/index.eu.html",'),
    ):
        page_html = page_html.replace(antes, despues)
    return page_html


# source asset -> file written at the repo root
ASSETS = {
    ("fonts", "inline_fonts.css"): "fonts.css",
    ("css", "base.css"): "base.css",
    ("css", "home.css"): "home.css",
    ("css", "mirador.css"): "mirador.css",
    ("css", "route.css"): "route.css",
    ("js", "app.js"): "js/app.js",
    ("js", "info-panel.js"): "js/info-panel.js",
    ("js", "map.js"): "js/map.js",
    ("js", "mirador.js"): "js/mirador.js",
    ("js", "filters.js"): "js/filters.js",
    ("js", "webmcp.js"): "js/webmcp.js",
    ("js", "weather.js"): "js/weather.js",
    ("js", "agua.js"): "js/agua.js",
    ("js", "trazado-motor.js"): "js/trazado-motor.js",
    ("js", "trazado.js"): "js/trazado.js",
}

# Los .woff2 reales que referencia fonts.css (url('fonts/xxx.woff2')) --
# binarios, no pasan por read()/ASSETS (texto UTF-8). El contenido no
# cambia salvo que se cambie de tipografia, así que no llevan cache-busting
# por hash como el resto de assets.
FONT_FILES = [
    "fraunces-italic.woff2",
    "fraunces-normal.woff2",
    "sourceserif.woff2",
    "sourceserif-italic.woff2",
    "ibmplexmono-500.woff2",
    "ibmplexmono-600.woff2",
    "karla.woff2",
]


# Leaflet, servido desde el propio sitio en vez de desde un CDN. Se copia tal
# cual viene de la distribucion oficial 1.9.4: los bytes coinciden con el SRI
# que el HTML declaraba mientras venia de jsdelivr, asi que es exactamente el
# mismo codigo que ya se estaba sirviendo, solo que sin que un tercero vea la
# IP de cada visitante ni pueda dejar el mapa sin dibujar si se cae.
LEAFLET_DIR = ("vendor", "leaflet")


def copy_leaflet():
    origen = os.path.join(HERE, *LEAFLET_DIR)
    copiados = 0
    for raiz, _dirs, ficheros in os.walk(origen):
        rel = os.path.relpath(raiz, origen)
        destino = os.path.join(ROOT, *LEAFLET_DIR) if rel == "." else \
            os.path.join(ROOT, *LEAFLET_DIR, rel)
        os.makedirs(destino, exist_ok=True)
        for nombre in ficheros:
            datos = open(os.path.join(raiz, nombre), "rb").read()
            salida = os.path.join(destino, nombre)
            # Se reescribe solo si cambia: si no, cada build ensuciaria el arbol
            if not os.path.exists(salida) or open(salida, "rb").read() != datos:
                with open(salida, "wb") as f:
                    f.write(datos)
            copiados += 1
    print(f"vendor/leaflet: {copiados} ficheros")


def copy_font_files():
    out_dir = os.path.join(ROOT, "fonts")
    os.makedirs(out_dir, exist_ok=True)
    for name in FONT_FILES:
        with open(os.path.join(HERE, "fonts", name), "rb") as f:
            data = f.read()
        with open(os.path.join(out_dir, name), "wb") as f:
            f.write(data)
        print(f"wrote fonts/{name} ({len(data)} bytes)")


def add_cache_busting(page_html, versions):
    # fonts.css/home.css/route.css/js/*.js are real cached files (see the
    # module docstring), referenced by a bare filename that never changes.
    # Without this, a returning visitor can get fresh HTML paired with a
    # stylesheet or script their browser cached before the last deploy --
    # class names and markup drift apart and the page renders broken. A
    # content hash in the query string invalidates the cache exactly when
    # the file actually changes, and only then.
    def repl(m):
        attr, name = m.group(1), m.group(2)
        return f'{attr}="{name}?v={versions[name]}"'

    pattern = "|".join(re.escape(name) for name in versions)
    return re.sub(rf'(href|src)="({pattern})"', repl, page_html)


_data_versions = {}


def home_cards(src_suffix):
    """Los datos de cada ruta, leidos de las tarjetas de la portada.

    Se leen de ahi y no de un listado aparte para que no haya dos verdades: la
    tarjeta ya tiene el nombre, la actividad, la distancia y el desnivel, en el
    idioma que toca, y es lo unico que hay que tocar al anadir una ruta.
    """
    html_text = read(f"mallabia_tail{src_suffix}.html")
    cards = {}
    pattern = re.compile(
        r'<a class="route-card" href="([^"]+)" data-activity="([^"]*)"'
        r' data-distance-km="([^"]*)" data-desnivel-m="([^"]*)"([^>]*)>'
        r'[\s\S]*?<h3 class="route-card-name">(.*?)</h3>'
        r'[\s\S]*?<p class="route-card-stats">(.*?)</p>')
    for href, activity, km, desnivel, rest_attrs, name, stats in pattern.findall(html_text):
        slug = href.replace(".eu.html", "").replace(".html", "")
        tiempo_match = re.search(r'data-tiempo-corriendo-min="(\d+)"', rest_attrs)
        paseo_match = re.search(r'data-tiempo-paseando-min="(\d+)"', rest_attrs)
        cards[slug] = {
            "href": href,
            "activities": set(activity.split(",")),
            "km": float(km or 0),
            "desnivel": int(desnivel or 0),
            "tiempo_real": int(tiempo_match.group(1)) if tiempo_match else None,
            "tiempo_paseo": int(paseo_match.group(1)) if paseo_match else None,
            "name": name.strip(),
            "stats": stats.strip(),
        }
    return cards


# Rejilla de unos 70 m. Dos rutas "se tocan" donde caen en la misma celda, que
# es una forma barata de medir cuanto camino comparten sin comparar punto a
# punto los 3.000-9.000 trkpt de cada una contra los de las otras 54.
_CELDA = 0.00063
# Uno de cada tres trkpt: con eso basta para saber por donde pasa.
_CELDA_PASO = 3
_celdas_cache = {}


_celdas_disco = {}
_CELDAS_SUCIO = False
# Subir esto obliga a reanalizar los GPX aunque no hayan cambiado.
_CELDAS_VERSION = "1"


def _clave_celdas():
    """Como se trocea el mapa y cada cuantos puntos se mira: si cambia
    cualquiera de los dos, lo guardado ya no vale."""
    return f"{_CELDA!r}|{_CELDA_PASO}|v{_CELDAS_VERSION}"


def carga_celdas():
    """Las celdas ya calculadas de cada GPX, guardadas con su huella.

    Analizar los 60 GPX (51 MB de XML) costaba 2 s de cada build y el
    resultado solo cambia cuando cambia el propio GPX. La huella es el
    sha256 del fichero, asi que un track editado se vuelve a analizar y los
    demas no: calcular las huellas cuesta 0,3 s frente a los 2 s de
    analizarlos. La rejilla y el muestreo van en la clave general, para que
    tocarlos tampoco pueda servir un resultado viejo.
    """
    global _celdas_disco
    guardado = _lee_json(_CELDAS_FICHERO)
    if guardado and guardado.get("clave") == _clave_celdas():
        gpx = guardado.get("gpx")
        if isinstance(gpx, dict):
            _celdas_disco = gpx


def guarda_celdas():
    if not _CELDAS_SUCIO:
        return
    _escribe_json(_CELDAS_FICHERO,
                  {"clave": _clave_celdas(), "gpx": _celdas_disco})


def celdas_de(slug):
    """Las celdas por las que pasa el track de una ruta."""
    global _CELDAS_SUCIO
    if slug not in _celdas_cache:
        ruta = os.path.join(HERE, f"{slug}.gpx")
        if not os.path.exists(ruta):
            _celdas_cache[slug] = frozenset()
        else:
            with open(ruta, "rb") as f:
                huella = hashlib.sha256(f.read()).hexdigest()
            guardado = _celdas_disco.get(slug)
            if (isinstance(guardado, dict) and guardado.get("h") == huella
                    and isinstance(guardado.get("c"), list)):
                _celdas_cache[slug] = frozenset(
                    (c[0], c[1]) for c in guardado["c"])
            else:
                puntos = ET.parse(ruta).findall(".//{*}trkpt")[::_CELDA_PASO]
                celdas = frozenset(
                    (round(float(p.attrib["lat"]) / _CELDA),
                     round(float(p.attrib["lon"]) / (_CELDA * 1.37)))
                    for p in puntos)
                _celdas_cache[slug] = celdas
                _celdas_disco[slug] = {"h": huella,
                                       "c": [list(c) for c in sorted(celdas)]}
                _CELDAS_SUCIO = True
    return _celdas_cache[slug]


# Vecinas puestas a mano, para los casos en que el track no lo dice todo.
# gerea y la ruta nueva van las dos a la Cascada de Gerea, pero llegan por
# laderas distintas y solo comparten el 24% del camino, asi que por cercania
# no se encontraban. Van primero; el resto de huecos los sigue rellenando el
# calculo de siempre.
VECINAS_FIJAS = {
    "gerea": ("longaurjauziak",),
    "longaurjauziak": ("gerea",),
}


_trailhead_cache = None


def _trailhead():
    """Los tracks de data/trailhead.json, tal cual los leia el navegador."""
    global _trailhead_cache
    if _trailhead_cache is None:
        with open(os.path.join(ROOT, "data", "trailhead.json")) as f:
            _trailhead_cache = json.load(f).get("tracks", [])
    return _trailhead_cache


def _metros(a, b):
    lat = math.radians((a[0] + b[0]) / 2)
    dy = (a[0] - b[0]) * 111320
    dx = (a[1] - b[1]) * 111320 * math.cos(lat)
    return math.hypot(dx, dy)


# Los dos umbrales y los dos muestreos de la cuenta de solapes. Estan aqui
# arriba, y no escritos a mano dentro de cada funcion, porque la clave de la
# cache se forma con ellos: cambiar cualquiera de los cuatro invalida sola lo
# guardado, sin tener que acordarse de nada.
_UMBRAL_CERCA = 70
_UMBRAL_LEJOS = 250
_MUESTRA_A = 120
_MUESTRA_B = 160


def _cobertura(a, b, umbral):
    """Que parte de A pasa cerca de B. Muestreada, como lo hacia el navegador.

    La cuenta es la misma de siempre, solo que sin mirar los puntos que no
    pueden estar cerca: como la distancia nunca es menor que su componente
    norte-sur, un punto cuya latitud se separa mas de `umbral` metros esta
    fuera, seguro, sin necesidad de calcular nada. Asi que los puntos de B se
    ordenan por latitud una sola vez y de cada punto de A se mira solo la
    franja que cabe. Es una poda exacta, no una aproximacion: el resultado
    sale identico par por par, y basta con eso para pasar de 165 millones de
    distancias a unos pocos millones.
    """
    if not a or not b:
        return 0.0
    paso_a = max(1, len(a) // _MUESTRA_A)
    paso_b = max(1, len(b) // _MUESTRA_B)
    bs = sorted((b[j] for j in range(0, len(b), paso_b)), key=lambda q: q[0])
    lats = [p[0] for p in bs]
    margen = umbral / 111320.0
    cerca = total = 0
    for i in range(0, len(a), paso_a):
        total += 1
        punto = a[i]
        desde = bisect.bisect_left(lats, punto[0] - margen)
        hasta = bisect.bisect_right(lats, punto[0] + margen)
        for k in range(desde, hasta):
            if _metros(punto, bs[k]) <= umbral:
                cerca += 1
                break
    return cerca / total if total else 0.0


_SOLAPES = {}
_SOLAPES_CLAVE = None
_SOLAPES_SUCIO = False
# Fuera de lo que se publica: esta en .gitignore y en _config.yml. Todo lo
# que hay aqui se deriva de los tracks y se rehace solo si estos cambian;
# se puede borrar entera sin perder nada.
_CACHE_DIR = os.path.join(ROOT, ".cache-build")
_SOLAPES_FICHERO = os.path.join(_CACHE_DIR, "solapes.json")
_CELDAS_FICHERO = os.path.join(_CACHE_DIR, "celdas.json")
# Subir esto obliga a recalcular aunque trailhead.json no haya cambiado.
_SOLAPES_VERSION = "1"


def _clave_solapes():
    """La cuenta solo depende de los tracks y de los umbrales: esa es la clave."""
    with open(os.path.join(ROOT, "data", "trailhead.json"), "rb") as f:
        huella = hashlib.sha256(f.read()).hexdigest()
    return (f"{huella}|{_UMBRAL_CERCA}|{_UMBRAL_LEJOS}"
            f"|{_MUESTRA_A}|{_MUESTRA_B}|v{_SOLAPES_VERSION}")


def _escribe_json(ruta, datos):
    """Escribe entero o no escribe: temporal y renombrado, que es atomico.

    Sin esto, un build interrumpido a mitad de la escritura -- o dos a la vez
    -- dejan el fichero cortado o mezclado.
    """
    try:
        os.makedirs(_CACHE_DIR, exist_ok=True)
        tmp = f"{ruta}.{os.getpid()}.tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(datos, f)
        os.replace(tmp, ruta)
    except OSError as e:
        print(f"aviso: no se pudo guardar {ruta}: {e}")


def _lee_json(ruta):
    """Lo guardado, o None si no esta o no se entiende. Nunca revienta el build:
    la cache es un atajo, y un atajo roto solo tiene que costar tiempo."""
    try:
        with open(ruta, encoding="utf-8") as f:
            datos = json.load(f)
    except (OSError, ValueError):
        return None
    return datos if isinstance(datos, dict) else None


def carga_solapes():
    """Trae del disco los solapes ya calculados, si son de estos mismos tracks.

    El perfilador dice que el 99% del build se iba en esta sola cuenta:
    165.054.409 distancias en Python puro para decidir las «Rutas por esta
    zona». Y no depende de la pagina que se este montando ni del idioma, solo
    de data/trailhead.json. Mientras ese fichero no cambie -- es decir,
    mientras no se meta o se cambie un track -- el resultado es el mismo, asi
    que se guarda en disco y el build deja de repetirlo. Si el fichero cambia,
    la clave no coincide y se recalcula entero: nunca se sirve un solape de
    unos tracks para otros.
    """
    global _SOLAPES_CLAVE
    _SOLAPES_CLAVE = _clave_solapes()
    guardado = _lee_json(_SOLAPES_FICHERO)
    if not guardado or guardado.get("clave") != _SOLAPES_CLAVE:
        return
    for fila in guardado.get("pares") or ():
        # [ruta_a, ruta_b, solape a 70 m, solape a 250 m]
        if (isinstance(fila, list) and len(fila) == 4
                and isinstance(fila[0], str) and isinstance(fila[1], str)):
            _SOLAPES[(fila[0], fila[1])] = (fila[2], fila[3])


def guarda_solapes():
    """Deja en disco lo calculado. Si no habia nada nuevo, no toca el fichero."""
    if not _SOLAPES_SUCIO:
        return
    _escribe_json(_SOLAPES_FICHERO,
                  {"clave": _SOLAPES_CLAVE or _clave_solapes(),
                   "pares": [[a, b, c, d]
                             for (a, b), (c, d) in sorted(_SOLAPES.items())]})


def _solape(a, b, pa, pb):
    """Cuanto camino comparten dos rutas, calculado una sola vez.

    70 m premia el camino de verdad compartido; 250 m mantiene cerca las rutas
    de la misma ladera aunque suban por pistas paralelas.

    La cuenta solo depende de los dos tracks, pero se pedia una vez por
    pagina y por idioma: 146 paginas x 58 rutas, y encima cada pareja en los
    dos sentidos. Son 1.767 parejas distintas y se estaban calculando mas de
    ocho mil veces. Guardarlas no cambia ni un byte de lo que se escribe,
    solo deja de repetir la misma division.
    """
    global _SOLAPES_SUCIO
    clave = (a, b) if a < b else (b, a)
    v = _SOLAPES.get(clave)
    if v is None:
        _SOLAPES_SUCIO = True
        v = _SOLAPES[clave] = (
            max(_cobertura(pa, pb, _UMBRAL_CERCA),
                _cobertura(pb, pa, _UMBRAL_CERCA)),
            max(_cobertura(pa, pb, _UMBRAL_LEJOS),
                _cobertura(pb, pa, _UMBRAL_LEJOS)))
    return v


def vecinas_cercanas(slug, cards, usados):
    """Las tres rutas que de verdad pasan por donde esta.

    Esto lo hacia el navegador: cada ficha se bajaba data/trailhead.json (399
    kB) y la portada entera (355 kB) -- 754 kB por visita -- para recalcular
    aqui mismo una lista que el servidor puede dejar escrita. Ademas, asi la
    ven Google y quien tenga el JavaScript parado, y sigue estando sin
    cobertura. La cuenta es la misma, punto por punto, que hacia js/app.js.
    """
    tracks = _trailhead()
    mio = next((t for t in tracks if route_slug(t.get("href")) == slug), None)
    if not mio:
        return []
    mis_puntos = mio.get("points") or []
    marcadas = []
    for t in tracks:
        s = route_slug(t.get("href"))
        if not s or s == slug or s in usados or s not in cards:
            continue
        puntos = t.get("points") or []
        if not puntos:
            continue
        comun, cerca = _solape(slug, s, mis_puntos, puntos)
        if comun >= 0.08 or cerca >= 0.22:
            marcadas.append({"slug": s, "comun": comun, "cerca": cerca,
                             "punt": comun * 4 + cerca})
    marcadas.sort(key=lambda x: (-x["punt"], -x["comun"], -x["cerca"]))
    # Las vecinas puestas a mano van primero aunque el track no las acerque:
    # dos rutas pueden ir al mismo sitio por laderas distintas.
    for s in reversed(VECINAS_FIJAS.get(slug, ())):
        if s not in cards or s == slug or s in usados:
            continue
        hallada = next((x for x in marcadas if x["slug"] == s), None)
        if hallada:
            marcadas.remove(hallada)
        else:
            hallada = {"slug": s}
        marcadas.insert(0, hallada)
    return [cards[x["slug"]] for x in marcadas[:3]]


def route_slug(href):
    return (href or "").split("/")[-1].split("?")[0] \
        .replace(".eu.html", "").replace(".html", "")


def similar_routes(slug, cards, count=2):
    """Las rutas de al lado: misma actividad, y las que mas camino comparten.

    Antes se ordenaban por parecido de kilometraje, y eso ponia al pie de una
    ruta de Mallabia otra de Markina solo porque median lo mismo. Lo que sirve
    a quien acaba de leer una ficha es saber que mas hay por esa zona, asi que
    ahora manda cuanto track comparten de verdad. Sin inventar nada: sale de
    los propios GPX.
    """
    me = cards.get(slug)
    if not me:
        return []
    mias = celdas_de(slug)
    otras = [c for s, c in cards.items() if s != slug]
    misma_actividad = [c for c in otras if c["activities"] & me["activities"]]
    candidatas = misma_actividad or otras

    def comparten(c):
        suyas = celdas_de(c["href"].replace(".eu.html", "").replace(".html", ""))
        return len(mias & suyas) / len(mias) if mias else 0.0

    # a igualdad de cercania (o si no comparten nada), la de kilometraje parecido
    candidatas.sort(key=lambda c: (-comparten(c), abs(c["km"] - me["km"])))
    fijas = [c for f in VECINAS_FIJAS.get(slug, ())
             for c in candidatas if c["href"].startswith(f + ".")]
    return (fijas + [c for c in candidatas if c not in fijas])[:count]


def add_similar_routes(page_html, page, cards, lang):
    """Cierra la ficha con dos rutas parecidas sin repetir enlaces ya usados en el texto."""
    if page == "ugunaotzarreta":
        return page_html

    body_match = re.search(r'<div class="body-copy">([\s\S]*?)</div>', page_html)
    used_hrefs = set()
    if body_match:
        used_hrefs = set(re.findall(r'href="([^"]+)"', body_match.group(1)))
    usados = {route_slug(h) for h in used_hrefs}
    vecinas = vecinas_cercanas(page, cards, usados)
    if not vecinas:
        vecinas = [c for c in similar_routes(page, cards, count=len(cards))
                   if c["href"] not in used_hrefs][:2]
    if not vecinas:
        return page_html
    titulo = "Rutas por esta zona"
    if lang == "eu":
        titulo = eu.COMMON[titulo]
    tarjetas = "\n".join(
        f'      <a class="next-route" href="{c["href"]}">\n'
        f'        <span class="next-route-name">{c["name"]}</span>\n'
        f'        <span class="next-route-stats">{c["stats"]}</span>\n'
        f'      </a>' for c in vecinas)
    bloque = (f'  <section class="next-routes">\n'
              f'    <p class="eyebrow">{titulo}</p>\n'
              f'    <div class="next-route-list">\n{tarjetas}\n    </div>\n'
              f'  </section>')
    # Si la ficha ya trae un bloque escrito a mano, se sustituye: ahuntzen
    # llevaba uno con los nombres y los kilometros copiados a pelo, que el JS
    # tapaba en el navegador y que nadie actualizaba al cambiar una ruta.
    viejo = re.search(r'[ \t]*<section class="next-routes"[\s\S]*?</section>\n?', page_html)
    if viejo:
        return page_html[:viejo.start()] + bloque + '\n' + page_html[viejo.end():]
    # Si no, va justo antes del enlace de volver, lleve la sangria que lleve.
    anchor = re.search(r'[ \t]*<div class="back-home">', page_html)
    if not anchor:
        return page_html
    return page_html[:anchor.start()] + bloque + '\n\n' + page_html[anchor.start():]


def add_jump_to_map(page_html, lang):
    """Un atajo al mapa, en la misma fila que las descargas.

    El mapa esta al final, detras del texto de la ruta, y quien abre la ficha
    desde el movil muchas veces lo que quiere es verlo ya. El enlace va junto
    al GPX y al KML, que es donde el autor lo quiere: lo que uno viene a
    buscar, todo en el mismo sitio.
    """
    # Sin sangria en ahuntzen, con dos espacios en las demas.
    if '<section class="map-section">' not in page_html or 'class="jump-to-map"' in page_html:
        return page_html
    page_html = page_html.replace('<section class="map-section">',
                                  '<section class="map-section" id="mapa">', 1)
    texto = eu.COMMON["Ver el mapa"] if lang == "eu" else "Ver el mapa"
    enlace = ('<a class="wikiloc-link ghost jump-to-map" href="#mapa">'
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
              ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
              '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/>'
              '<polyline points="2 12 12 17 22 12"/></svg>'
              + texto + '</a>')
    # Detras del KML, que es el ultimo de los dos enlaces de descarga. Asi
    # queda GPX / KML / Mapa seguidos, y el aviso de incidencia al final.
    marca = re.search(r'<a href="src/[\w.-]+\.kml"[\s\S]*?</a>\n?', page_html)
    if not marca:
        return page_html
    sangria = re.search(r'\n([ \t]*)<a href="src/[\w.-]+\.kml"', page_html)
    pico = sangria.group(1) if sangria else ''
    corte = marca.end()
    texto_nuevo = (enlace if page_html[corte - 1] != '\n'
                   else pico + enlace + '\n')
    return page_html[:corte] + texto_nuevo + page_html[corte:]


# La dificultad tecnica de cada ruta: lo que cuesta el terreno, no el esfuerzo.
# La fisica sale de la distancia y el desnivel, que son datos; esta no sale de
# ningun numero -- depende de lo pedregoso, lo estrecho, lo expuesto y lo
# embarrado que este un sendero, y eso solo lo sabe quien lo ha pisado. Asi que
# la pone el autor a mano, ruta por ruta, y la ficha solo la ensena cuando esta
# aqui. Valores: "F&aacute;cil", "Media" o "Dif&iacute;cil".
TECNICA = {
}


def add_tecnica(page_html, page, lang):
    """La dificultad del terreno, junto a la del esfuerzo (ver TECNICA)."""
    valor = TECNICA.get(page)
    if not valor or 'class="facts"' not in page_html:
        return page_html
    if lang == "eu":
        valor = {"F&aacute;cil": "Erraza", "Media": "Ertaina",
                 "Dif&iacute;cil": "Zaila"}.get(valor, valor)
    etiqueta = "Lurra" if lang == "eu" else "Terreno"
    dato = (f'<div class="fact"><span class="v">{valor}</span>'
            f'<span class="k">{etiqueta}</span></div>')
    # Justo detras de la fisica, que es su pareja.
    marca = re.search(r'<div class="fact"><span class="v">[^<]*</span>'
                      r'<span class="k">(?:Esfuerzo|Esfortzua)</span></div>',
                      page_html)
    if not marca:
        return page_html
    return page_html[:marca.end()] + '\n    ' + dato + page_html[marca.end():]


# La ultima ruta que entro en la web, y el dia que entro. Una sola fecha en
# todo el sitio, en la portada: lo que dice es que esto sigue vivo, que es para
# lo que sirve una fecha aqui. Se probo ponerla en cada ficha, sacada de la
# hora del track, y el autor la quito: no quiere 57 fechas, quiere saber cual
# es la ultima entrada. SE CAMBIA A MANO AL PUBLICAR UNA RUTA NUEVA.
ULTIMA_ENTRADA = ("dhbide", "2026-12-26")
# El numero de rutas, escrito por el build y no a mano. Lo pidio el autor
# despues de encontrarselo viejo: la pagina de preguntas decia «las 65 rutas»
# cuando ya eran 66, y el comentario de la 404 seguia en 61. Cada vez que
# entra una ruta habia que acordarse de siete sitios. Ahora las fuentes
# escriben {{RUTAS}} y aqui se cambia por las que haya de verdad.
#
# La cuenta sale de data/trailhead.json, que es la lista de tracks que dibuja
# el mapa de la portada: es justo de lo que hablan esos textos («caminos
# grabados en alguna de las N rutas», «esconde los N trazados»). Y es el mismo
# fichero del que sale el zip, asi que las dos cifras no se pueden separar.
MARCA_RUTAS = "{{RUTAS}}"


def cuantas_rutas():
    return len(_trailhead())


def pon_cuantas_rutas(page_html):
    return page_html.replace(MARCA_RUTAS, str(cuantas_rutas()))


def add_ultima_entrada(page_html, cards, lang):
    """Senala en la portada la ultima ruta que entro, con su fecha.

    Va la primera de la rejilla (el orden lo lleva a mano
    src/mallabia_tail.html) y se distingue de las otras 56: pastilla violeta
    sobre la foto y borde del mismo color. El violeta no lo usa ninguna otra
    cosa de la rejilla -- el verde y el azul son las dos actividades -- asi
    que no se confunde con un dato de la ruta.

    Antes esto era una linea de texto debajo de los totales; el autor la
    prefiere asi, en la propia tarjeta. Una sola fecha en todo el sitio.
    """
    slug, fecha = ULTIMA_ENTRADA
    ficha = cards.get(slug)
    if not ficha or 'class="route-card"' not in page_html:
        return page_html
    año, mes, dia = fecha.split('-')
    i = int(mes) - 1
    if lang == "eu":
        texto = f'Berria &middot; {año}ko {MESES_EU[i]}k {int(dia)}'
    else:
        texto = f'Nueva &middot; {int(dia)} {MESES_ES_CORTO[i]} {año}'
    marca = re.search(r'<a class="route-card" href="' + re.escape(ficha["href"]) +
                      r'"([\s\S]*?)<div class="route-card-photo">', page_html)
    if not marca:
        return page_html
    page_html = (page_html[:marca.start()]
                 + marca.group(0).replace('class="route-card"', 'class="route-card is-new"', 1)
                   .replace('<div class="route-card-photo">',
                            '<div class="route-card-photo">\n          '
                            f'<span class="route-card-new">{texto}</span>', 1)
                 + page_html[marca.end():])
    return page_html


MESES_ES_CORTO = ("ene", "feb", "mar", "abr", "may", "jun", "jul",
                  "ago", "sep", "oct", "nov", "dic")
MESES_ES = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio",
            "agosto", "septiembre", "octubre", "noviembre", "diciembre")
MESES_EU = ("urtarrila", "otsaila", "martxoa", "apirila", "maiatza", "ekaina",
            "uztaila", "abuztua", "iraila", "urria", "azaroa", "abendua")


def oculta_iconos(page_html):
    """Marca como decorativos los iconos SVG que no dicen nada por si mismos.

    Son 1.004 en las 127 paginas: la flecha de un enlace, la lupa, el sol y la
    luna del tema, el icono de descarga... Todos viven dentro de un boton o un
    enlace que YA tiene su nombre (texto visible o aria-label), asi que para un
    lector de pantalla solo son ruido. Con aria-hidden desaparecen de la
    lectura, y con focusable="false" dejan de ser una parada del tabulador en
    Internet Explorer y en algunos lectores.

    No toca los que ya llevan role, aria-label o aria-hidden: ahi entran el
    perfil de altura y los mapas, que si tienen contenido que leer. Se hace
    aqui y no en los 60 ficheros fuente para no repetirlo 1.004 veces.
    """
    def marca(m):
        attrs = m.group(1)
        if re.search(r'aria-hidden|aria-label|\brole=', attrs):
            return m.group(0)
        return '<svg aria-hidden="true" focusable="false"' + attrs + '>'

    return re.sub(r'<svg\b([^>]*)>', marca, page_html)


def escribe_rutas(cards):
    """data/rutas.json: el nombre de cada ruta en los dos idiomas.

    Lo necesita el panel «Lo mio»: las favoritas y las vistas hace poco se
    guardan como slugs en el navegador, y para ensenarlas con su nombre hace
    falta saberlo tambien desde una ficha, donde las tarjetas de la portada
    no estan. Son 4 kB que solo se piden al abrir el panel, en vez de meter
    la tabla entera en las 128 paginas.
    """
    datos = {}
    for lang, tarjetas in cards.items():
        # Sin entidades: el panel los escribe con textContent, que no las
        # interpreta, y saldria un «&middot;» a la vista.
        datos[lang] = {slug: {"h": c["href"],
                              "n": html.unescape(c["name"]),
                              "s": html.unescape(c["stats"])}
                       for slug, c in sorted(tarjetas.items())}
    ruta = os.path.join(ROOT, "data", "rutas.json")
    cuerpo = json.dumps(datos, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    with open(ruta, "w", encoding="utf-8") as f:
        f.write(cuerpo)
    print(f"wrote {ruta} ({len(cuerpo)} bytes)")


# «Elige un monte» (portada del movil, 19 dic 2026; sustituye a la rosa de
# trazados del mismo dia): las cimas por las que pasa alguna ruta, con su
# altura y su rumbo desde el aparcamiento de Trabakua. Salen de la copia de
# OpenStreetMap que ya usa la web (scripts/osm/pois.json) y de los puntos y
# trazados detallados de las fichas. La portada solo pide el catalogo reducido.
MONTE_TOCA_M = 120        # comprueba la posición de una cima ya documentada
MONTE_MISMA_M = 300       # dos cimas mas cerca que esto son la misma (OSM duplica)
# Nombres de OSM que no son los que usa la web en los titulos de sus rutas:
# se pone el de la web. Pendiente de que el autor repase la lista.
MONTE_NOMBRE = {
    "Oizgana": "Oiz",
    "Zengotitagana": "Zengotitagane",
    "Axmakurra": "Axmakur",
    "Eguarbitza": "Egoarbitza",
    "Santamarinazar": "Santamañazar",
    "Santamariñazar": "Santamañazar",
    "Astarloako atxa": "Astarloko Atxa",
    # En OSM, Urkiolagirre; el autor la llama Urkiolamendi (misma cima, 1.010 m).
    "Urkiolagirre": "Urkiolamendi",
    # En OSM con el nombre del punto de la cima; el autor los llama asi.
    "Arazko gaina": "Aratz",
    "Aizkorriko gurutzea": "Aizkorri",
    # Puntos identificados en el perfil y las coordenadas de las fichas.
    "Sarrimendi": "Sarrionamendia",
    "Baldako txuntxurra": "Baldaburu",
    "Etxebistako tontorra": "Kobakogane",
    "Kobauko tontorra": "Ariztieder",
    "Areatxua": "Arietzu",
    "Uburuko punta": "Oburu",
    "Zurkurutzeko gaina": "Zurkutz",
}

# Cimas documentadas por el autor que no tienen nodo en la copia de OSM.
# Ficha, número del punto en el perfil y cota que figura en ese perfil.
MONTE_FICHA = {"Arandomendi": ("urko", 2, 686), "Arno": ("trabakuadeba", 4, 609)}
# Cimas que el autor describe al recorrer el cordal, sin numerarlas en
# el perfil. Una mención a un collado, una ermita o una vista no basta.
CIMAS_EN_TEXTO = {
    "trabakuadeba": {"Arandomendi", "Egiluz"},
    "arantzazuaizkorri": {"Larrangoiti", "Trango", "Zurkutz", "Oburu"},
}
# Hay perfiles que señalan la ladera o la fuente del mismo nombre.
PASOS_SIN_CIMA = {
    "trabakuaondarroa": {"Kalamendi"},  # las laderas, a 273 m
    "garaimatiena": {"Askako"},         # se bordea la cima
    "karabieta": {"Arteta"},            # la fuente
}
NOMBRE_EN_PERFIL = {
    "Santa Eufemia (Urregarai)": "Urregarai",
    "Santa Eufemia": "Urregarai",
}


def nombres_del_perfil(slug):
    with open(os.path.join(ROOT, "src", slug + "_tail.html"), encoding="utf-8") as f:
        titulos = re.findall(r'<g class="elev-marker"><title>([^<]+)</title>', f.read())
    return [html.unescape(titulo).split("·")[0].strip() for titulo in titulos]


def puntos_de_ficha():
    puntos = {}
    for nombre, (slug, numero, _) in MONTE_FICHA.items():
        if nombres_del_perfil(slug)[numero - 1] != nombre:
            raise ValueError(f"Revisa el punto {numero} de {slug} para {nombre}")
        with open(os.path.join(ROOT, "data", slug + ".json"), encoding="utf-8") as f:
            puntos[nombre] = json.load(f)["waypoints"][numero - 1][:2]
    return puntos


def rutas_por_cima():
    """Cruza cada ficha con su propio recorrido, nunca con el de otra ruta."""
    rutas = {}
    for tr in _trailhead():
        slug = route_slug(tr["href"])
        nombres = set(CIMAS_EN_TEXTO.get(slug, ()))
        for nombre in nombres_del_perfil(slug):
            nombres.add(NOMBRE_EN_PERFIL.get(nombre, MONTE_NOMBRE.get(nombre, nombre)))
        nombres.difference_update(PASOS_SIN_CIMA.get(slug, ()))
        # La línea simplificada de la portada se salta, por ejemplo, el
        # paso de Amaraune por Sarrionamendia. Usamos la de la ficha.
        with open(os.path.join(ROOT, "data", slug + ".json"), encoding="utf-8") as f:
            puntos = [q for tramo in json.load(f)["tracks"] for q in tramo["points"]]
        for nombre in nombres:
            rutas.setdefault(nombre, []).append((slug, puntos))
    return rutas


def escribe_montes():
    with open(os.path.join(ROOT, "data", "trailhead.json")) as f:
        lat0, lon0 = json.load(f)["marker"]["at"]
    with open(os.path.join(ROOT, "scripts", "osm", "pois.json")) as f:
        elementos = json.load(f)["elements"]
    por_cima = rutas_por_cima()
    cimas = []

    def anade(nombre, punto, ele, alias):
        rutas = [slug for slug, puntos in por_cima.get(nombre, ())
                 if any(_metros(punto, q) < MONTE_TOCA_M for q in puntos)]
        if rutas:
            cimas.append({"n": nombre, "e": ele, "p": punto, "r": rutas, "alias": sorted(alias)})

    for nombre, punto in puntos_de_ficha().items():
        anade(nombre, punto, MONTE_FICHA[nombre][2], [])
    for e in elementos:
        t = e.get("tags", {})
        if t.get("natural") != "peak" or not t.get("name") or "lat" not in e:
            continue
        try:
            ele = round(float(t.get("ele", "").replace(",", ".").split()[0]))
        except (ValueError, IndexError):
            continue
        punto = (e["lat"], e["lon"])
        nombre = MONTE_NOMBRE.get(t["name"], t["name"])
        if nombre not in por_cima:
            continue
        alias = {a.strip() for k in ("name", "alt_name", "loc_name", "name:eu", "name:es")
                 for a in re.split("[,;]", t.get(k, "")) if a.strip() and a.strip() != nombre}
        if nombre == "Sarrionamendia":
            alias.add("Sarrimendia")
        if nombre == "Urregarai":
            alias.add("Santa Eufemia")
        anade(nombre, punto, ele, alias)
    # Duplicados de OSM: se queda la que tocan mas rutas (y si empatan, la alta).
    cimas.sort(key=lambda c: (-len(c["r"]), -c["e"]))
    unicas = []
    for c in cimas:
        igual = next((u for u in unicas if u["n"] == c["n"]
                      or _metros(c["p"], u["p"]) <= MONTE_MISMA_M), None)
        if igual is None:
            unicas.append(c)
        elif igual["n"] == c["n"]:
            # El mismo nombre en dos puntos (Santamañazar): una sola cima,
            # con las rutas de las dos.
            igual["r"] += [r for r in c["r"] if r not in igual["r"]]
    origen = (lat0, lon0)
    salida = []
    for c in unicas:
        la, lo = c["p"]
        dy = (la - lat0) * 110.57
        dx = (lo - lon0) * 111.32 * math.cos(math.radians(lat0))
        salida.append({"n": c["n"], "e": c["e"],
                       "d": round(_metros(origen, c["p"]) / 1000, 1),
                       "b": round(math.degrees(math.atan2(dx, dy)) % 360, 1),
                       "r": c["r"], "v": 1})
        if c["alias"]:
            salida[-1]["alias"] = c["alias"]
    salida.sort(key=lambda c: c["b"])
    datos = {"lat": lat0, "lon": lon0, "c": salida}
    # La vista de 360 grados (scripts/make_vistas.py), si esta hecha: su
    # fichero con su huella, para que la cache no sirva una vieja.
    vista = os.path.join(ROOT, "data", "vista-trabakua.json")
    if os.path.exists(vista):
        with open(vista, "rb") as h:
            datos["w"] = "vista-trabakua.json?v=" + hashlib.sha1(h.read()).hexdigest()[:8]
    ruta = os.path.join(ROOT, "data", "montes.json")
    cuerpo = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
    with open(ruta, "w", encoding="utf-8") as f:
        f.write(cuerpo)
    print(f"wrote {ruta} ({len(cuerpo)} bytes, {len(salida)} cimas)")


def add_mis_rutas(page_html, lang):
    """El panel «Lo mio», en la barra de todas las paginas.

    Las favoritas existian desde hacia tiempo -- el corazon de cada tarjeta y
    el filtro de la portada -- pero no habia ningun sitio donde verlas
    juntas, y desde una ficha no habia forma de llegar a ellas. Aqui estan
    las favoritas, las ultimas fichas abiertas, el boton de guardarlas para
    el monte y el correo.

    Se inyecta desde el build y no se escribe en las 63 fuentes a mano, como
    la barra rapida: es lo mismo en todas las paginas.
    """
    if 'id="mioDialog"' in page_html or 'class="theme-toggle"' not in page_html:
        return page_html
    eus = lang == "eu"
    t = {
        "abrir":   "Nirea" if eus else "Lo m&iacute;o",
        "titulo":  "Nirea" if eus else "Lo m&iacute;o",
        "cerrar":  "Itxi" if eus else "Cerrar",
        "favs":    "Nire gogokoak" if eus else "Mis favoritas",
        "favs0":   "Ukitu ibilbide baten bihotza hemen gordetzeko."
                   if eus else "Toca el coraz&oacute;n de una ruta para guardarla aqu&iacute;.",
        "guardar": "Gorde mendirako" if eus else "Guardar para el monte",
        "guardaNota": "Gogokoak offline irekitzeko gordetzen ditu."
                      if eus else "Las deja abribles sin cobertura.",
        "vistas":  "Duela gutxi ikusitakoak" if eus else "Vistas hace poco",
        "vistas0": "Hemen agertuko dira irekitzen dituzun azken ibilbideak."
                   if eus else "Aqu&iacute; aparecer&aacute;n las &uacute;ltimas rutas que abras.",
        "borrar":  "Ezabatu" if eus else "Borrar",
        "borrarA": "Duela gutxi ikusitakoen zerrenda ezabatu"
                   if eus else "Borrar la lista de vistas hace poco",
        "borrarFA": "Gogoko guztiak kendu"
                    if eus else "Quitar todas las favoritas",
        "duda":    "Zalantzarik?" if eus else "&iquest;Alguna duda?",
        "email":   "Idatzi emailez" if eus else "Escribe por email",
    }
    # Una persona y no un corazon: en una ficha el corazon es «guardar esta
    # ruta», que esta justo al lado, y dos corazones seguidos no dicen nada.
    icono = ('<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
             ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
             '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/></svg>')
    boton = (f'<button type="button" class="mio-abrir" id="mioAbrir" aria-label="{t["abrir"]}"'
             f' aria-haspopup="dialog" aria-controls="mioDialog" hidden>{icono}'
             f'<span class="mio-cuenta" id="mioCuenta" hidden></span></button>\n      ')
    page_html = page_html.replace('<button type="button" class="theme-toggle"',
                                  boton + '<button type="button" class="theme-toggle"', 1)
    panel = (
        f'<dialog class="mio-dialog" id="mioDialog" aria-labelledby="mioTitulo">\n'
        f'  <div class="mio-cabecera"><h2 id="mioTitulo">{t["titulo"]}</h2>'
        f'<button type="button" class="mio-cerrar" id="mioCerrar" aria-label="{t["cerrar"]}">'
        f'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
        f' stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/>'
        f'</svg></button></div>\n'
        f'  <section class="mio-bloque">'
        f'<div class="mio-bloque-cab"><h3>{t["favs"]}</h3>'
        f'<button type="button" class="mio-borrar" id="mioBorrarFavs"'
        f' aria-label="{t["borrarFA"]}" hidden>{t["borrar"]}</button></div>'
        f'<ul class="mio-lista" id="mioFavs"></ul>'
        f'<p class="mio-vacio" id="mioFavsVacio">{t["favs0"]}</p>'
        f'<button type="button" class="mio-accion" id="mioGuardar" hidden>{t["guardar"]}</button>'
        f'<p class="mio-nota" id="mioGuardarNota">{t["guardaNota"]}</p></section>\n'
        f'  <section class="mio-bloque">'
        f'<div class="mio-bloque-cab"><h3>{t["vistas"]}</h3>'
        f'<button type="button" class="mio-borrar" id="mioBorrar"'
        f' aria-label="{t["borrarA"]}" hidden>{t["borrar"]}</button></div>'
        f'<ul class="mio-lista" id="mioVistas"></ul>'
        f'<p class="mio-vacio" id="mioVistasVacio">{t["vistas0"]}</p></section>\n'
        f'  <section class="mio-bloque"><h3>{t["duda"]}</h3>'
        f'<a class="mio-accion" href="mailto:trabakutik@gmail.com">{t["email"]}</a></section>\n'
        f'</dialog>\n')
    # Antes del primer <script>, no antes de </body>: los scripts van al final
    # y si el panel se metia detras de ellos, app.js corria con el dialogo
    # todavia sin existir y no se enganchaba a nada.
    marca = page_html.find('<script src="js/')
    if marca == -1:
        marca = page_html.rfind('</body>')
    if marca == -1:
        return page_html
    return page_html[:marca] + panel + page_html[marca:]


def add_download_titles(page_html, slug, cards):
    """Usa el título de la tarjeta en el nombre de archivo de cada descarga."""
    if slug not in cards:
        return page_html
    title = html.unescape(cards[slug]["name"])
    filename = html.escape(re.sub(r'[\\/:*?"<>|]', "", title).strip(), quote=True)
    return re.sub(
        rf'(<a href="src/{re.escape(slug)}\.(gpx|kml)" download=")[^"]*',
        lambda m: m[1] + filename + "." + m[2],
        page_html,
    )


def add_quick_bar(page_html, lang):
    """Mapa y GPX siempre a mano en el movil.

    Una ficha mide metro y medio de pantalla: el mapa esta al final y las
    descargas a media altura, asi que a mitad de lectura las dos cosas que
    uno viene a buscar quedan lejos en las dos direcciones. En el movil se
    quedan fijas abajo; en pantalla grande no hace falta (la fila de
    descargas se ve de un vistazo) y la barra no aparece.
    """
    if 'class="quick-bar"' in page_html or '<section class="map-section"' not in page_html:
        return page_html
    gpx = re.search(r'<a href="(src/[\w.-]+\.gpx)" download="([^"]*)"', page_html)
    if not gpx:
        return page_html
    etiqueta = "Sarbide azkarrak" if lang == "eu" else "Accesos r&aacute;pidos"
    mapa = eu.COMMON["Ver el mapa"] if lang == "eu" else "Ver el mapa"
    icono_mapa = ('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
                  ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
                  '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/>'
                  '<polyline points="2 12 12 17 22 12"/></svg>')
    icono_gpx = ('<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
                 ' stroke-width="2" aria-hidden="true">'
                 '<path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16"/></svg>')
    barra = (f'<nav class="quick-bar" aria-label="{etiqueta}">'
             f'<a class="quick-bar-btn" href="#mapa" title="{mapa}">{icono_mapa}Mapa</a>'
             f'<a class="quick-bar-btn is-primary" href="{gpx.group(1)}" '
             f'download="{gpx.group(2)}" title="{"Deskargatu GPX" if lang == "eu" else "Descargar GPX"}">'
             f'{icono_gpx}GPX</a></nav>\n')
    marca = page_html.rfind('</main>')
    if marca == -1:
        return page_html
    return page_html[:marca + len('</main>')] + '\n' + barra + page_html[marca + len('</main>'):]


def add_prev_next(page_html, page, cards, lang):
    """Pasar de una ruta a la de al lado sin volver a la portada.

    El orden es el mismo que se ve en la portada: la mas nueva primero. Es el
    unico orden que el visitante ya conoce, asi que «siguiente» le lleva a la
    tarjeta que tenia justo debajo. La primera no tiene anterior y la ultima no
    tiene siguiente: ahi se pone una sola, en vez de dar la vuelta al listado,
    que haria creer que despues de la ultima ruta hay mas.
    """
    # El tail de ahuntzen viene sin sangrar, asi que buscar la cadena con dos
    # espacios delante no lo encontraba y esa ficha se quedaba sin el paso.
    marca = re.search(r'[ \t]*<div class="back-home">', page_html)
    slugs = list(cards)
    if page not in slugs or not marca:
        return page_html
    anchor = marca.group(0)
    i = slugs.index(page)
    pasos = []
    for etiqueta, vecino, rel, flecha in (
            ("Anterior", slugs[i - 1] if i > 0 else None, "prev", "M15 18l-6-6 6-6"),
            ("Siguiente", slugs[i + 1] if i + 1 < len(slugs) else None, "next", "M9 18l6-6-6-6")):
        if not vecino:
            continue
        c = cards[vecino]
        texto = eu.COMMON[etiqueta] if lang == "eu" else etiqueta
        pasos.append(
            f'    <a class="route-step is-{rel}" href="{c["href"]}" rel="{rel}">\n'
            f'      <svg class="route-step-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none"'
            f' stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"'
            f' aria-hidden="true"><path d="{flecha}"/></svg>\n'
            f'      <span class="route-step-text">\n'
            f'        <span class="route-step-k">{texto}</span>\n'
            f'        <span class="route-step-name">{c["name"]}</span>\n'
            f'        <span class="route-step-stats">{c["stats"]}</span>\n'
            f'      </span>\n'
            f'    </a>')
    if not pasos:
        return page_html
    rotulo = "Ruta anterior y siguiente"
    if lang == "eu":
        rotulo = eu.COMMON[rotulo]
    bloque = ('  <nav class="route-steps" aria-label="' + rotulo + '">\n'
              + "\n".join(pasos) + '\n  </nav>\n\n')
    return page_html.replace(anchor, bloque + anchor, 1)


def add_ui_text(page_html, cards, lang):
    """Attach translated runtime labels to stable elements, not removed controls."""
    def attrs(values):
        return ''.join(f' data-{key}="{html.escape(eu.UI[value] if lang == "eu" else value, quote=True)}"'
                       for key, value in values.items())

    page_html = page_html.replace('id="themeToggle"', 'id="themeToggle"' + attrs({
        "label-light": "Cambiar a tema claro", "label-dark": "Cambiar a tema oscuro",
    }))
    page_html = page_html.replace('<form id="reportForm">', '<form id="reportForm"' + attrs({
        "sending": "Enviando…",
        "success": "Gracias, he recibido el aviso. Lo tendré en cuenta y actualizaré la ficha si hace falta.",
        "error": "No se ha podido enviar. Prueba de nuevo o escribe a trabakutik@gmail.com.",
        "subject-prefix": "Incidencia en ruta:",
    }) + '>')
    total_km = round(sum(c["km"] for c in cards.values()))
    total_gain = sum(c["desnivel"] for c in cards.values())
    route_word = "ibilbide" if lang == "eu" else "rutas"
    summary = (f'{len(cards)} {route_word} &middot; {total_km:,} km &middot; '
               f'{total_gain:,} m+').replace(',', '.')
    page_html = page_html.replace('<p class="hero-compact-stats" data-route-totals></p>',
                                  f'<p class="hero-compact-stats" data-route-totals>{summary}</p>')
    # «Ver todas las rutas» con una busqueda puesta se lee como «todas las de
    # eso que he buscado», y «Ver las 57 rutas» tampoco lo arregla del todo:
    # pueden entenderse como las 57 de Oiz. Diciendo primero que se quitan los
    # filtros y luego cuantas quedan no hay forma de entenderlo mal. El numero
    # lo pone build.py, que es quien las cuenta.
    salida = (f'Iragazkirik gabe: {len(cards)} ibilbide' if lang == "eu"
              else f'Sin filtros: {len(cards)} rutas')
    for viejo in ('Ver todas las rutas', 'Ikusi ibilbide guztiak'):
        page_html = page_html.replace(f'id="clearFilters">{viejo}</button>',
                                      f'id="clearFilters">{salida}</button>')
    return page_html


def map_legend(cards, lang):
    """El resumen bajo el mapa, contado de las tarjetas.

    Antes eran dos parrafos con los nombres de las 30 rutas, escritos a mano:
    320 caracteres que en un movil son ocho o nueve lineas, y que se quedaban
    viejos cada vez que entraba una ruta. Contarlos aqui es mas corto de leer
    y no se puede desfasar.
    """
    bici = sum(1 for c in cards.values() if "bici" in c["activities"])
    pie = sum(1 for c in cards.values() if "senderismo" in c["activities"])
    ambas = sum(1 for c in cards.values()
                if {"bici", "senderismo"} <= c["activities"])
    t = lambda s: eu.COMMON[s] if lang == "eu" else s
    partes = [
        f'<p class="map-summary"><b>{len(cards)} {t("rutas en el mapa")}</b></p>',
        '<p class="map-legend-line">',
        f'<span class="map-legend-item"><span class="dot bici"></span>{bici} {t("en bici")}</span>',
        f'<span class="map-legend-item"><span class="dot senderismo"></span>{pie} {t("a pie")}</span>',
    ]
    if ambas:
        partes.append(f'<span class="map-legend-item">{ambas} {t("en ambas")}</span>')
    partes.append("</p>")
    return "".join(partes)


_BREADCRUMB2_RE = re.compile(r'("position": 2,\s*"name": ")([^"]*)(")')


def shorten_breadcrumb(page_html):
    """El segundo item de la miga de pan lleva el <title> completo (con el
    sufijo "&middot; Ruta de ... -- Rutas Mallabia"), cuando solo deberia
    llevar la etiqueta corta -- el nombre de la ruta, antes del primer
    " &middot; ".
    """
    def shorten(m):
        name = m.group(2)
        short = name.split(" · ", 1)[0]
        return m.group(1) + short + m.group(3)
    return _BREADCRUMB2_RE.sub(shorten, page_html, count=1)


_TOURIST_TRIP_RE = re.compile(r'("@type": "TouristTrip",[\s\S]*?"url": "[^"]*")\n(\}\n</script>)')


def add_tourist_trip_properties(page_html, name):
    """Aniade distancia/desnivel/dificultad al JSON-LD TouristTrip.

    Los lee del propio .fact ya renderizado en esta misma pagina -- son el
    mismo dato que ya se muestra, en el idioma que toca, sin duplicar la
    fuente de verdad en otro sitio.
    """
    if name == "mallabia":
        return page_html  # la portada lleva WebSite, no TouristTrip
    dist = re.search(r'<div class="fact"><span class="v">([^<]*)</span>'
                      r'<span class="k">(?:Distancia|Distantzia)</span>', page_html)
    gain = re.search(r'<div class="fact"><span class="v">([^<]*)</span>'
                      r'<span class="k">(?:Desnivel \+|Desnibela \+)</span>', page_html)
    diff = re.search(r'<div class="fact"><span class="v">([^<]*)</span>'
                      r'<span class="k">(?:Esfuerzo|Esfortzua)</span>', page_html)
    if not (dist and gain and diff):
        return page_html
    props = (
        ',\n  "additionalProperty": [\n'
        f'    {{"@type": "PropertyValue", "name": "distance", "value": "{html.unescape(dist.group(1))}"}},\n'
        f'    {{"@type": "PropertyValue", "name": "elevationGain", "value": "{html.unescape(gain.group(1))}"}},\n'
        f'    {{"@type": "PropertyValue", "name": "difficulty", "value": "{html.unescape(diff.group(1))}"}}\n'
        '  ]\n'
    )
    return _TOURIST_TRIP_RE.sub(lambda m: m.group(1) + props + m.group(2), page_html, count=1)


_CARD_RE = re.compile(
    # «route-card is-new»: la ruta mas nueva lleva una clase de mas y sin
    # esto su tarjeta se quedaba sin la linea de tiempo (ver CLAUDE.md).
    r'(<a class="route-card[^"]*" href="[^"]+" data-activity="([^"]*)"'
    r' data-distance-km="([^"]*)" data-desnivel-m="([^"]*)"[^>]*>)'
    r'([\s\S]*?)(</a>)')
_TAGS_RE = re.compile(r'(<p class="route-card-tags">.*?</p>)')
_TIEMPO_REAL_RE = re.compile(r'data-tiempo-corriendo-min="(\d+)"')
_TIEMPO_PASEO_RE = re.compile(r'data-tiempo-paseando-min="(\d+)"')

# Ritmo a pie: 6 km/h en llano + 10 min por cada 100 m de desnivel positivo
# (regla de Naismith moderada). No es el ritmo del autor -- las rutas de
# senderismo del sitio se han hecho mayormente corriendo (ver CLAUDE.md) --
# sino un ritmo de caminante que cualquier visitante pueda cumplir. En bici
# no se estima: con asistencia el&eacute;ctrica variable el margen real es
# demasiado ancho para dar una cifra honesta.
WALK_KMH = 6.0
WALK_CLIMB_MIN_PER_100M = 10.0
WALK_RANGE_PCT = 0.10


def _fmt_hm(h, m):
    if h == 0:
        return f"{m} min"
    if m == 0:
        return f"{h}h"
    return f"{h}h{m:02d}"


def _fmt_minutes(total_min):
    total_min = int(round(total_min / 5.0)) * 5
    return _fmt_hm(*divmod(total_min, 60))


def _fmt_minutes_exact(total_min):
    # Tiempo real corriendo, dado por el usuario -- sin redondear, a
    # diferencia del estimado a pie: es un dato medido, no un calculo.
    return _fmt_hm(*divmod(int(total_min), 60))


def estimate_walk_time(km, desnivel):
    total_min = km / WALK_KMH * 60 + desnivel / 100.0 * WALK_CLIMB_MIN_PER_100M
    low = total_min * (1 - WALK_RANGE_PCT)
    high = total_min * (1 + WALK_RANGE_PCT)
    low_s, high_s = _fmt_minutes(low), _fmt_minutes(high)
    if low_s == high_s:
        high_s = _fmt_minutes(high + 5)
    return f"{low_s}–{high_s}"


def add_estimated_time(page_html, lang):
    """Tiempo a pie (estimado) y corriendo (real, si se ha dado) en cada
    tarjeta de la portada. El de a pie sale de sus propios
    data-distance-km/data-desnivel-m -- no hay una segunda fuente que se
    pueda desfasar. El de corriendo es un dato real, dado a mano
    (data-tiempo-corriendo-min), no calculado -- por eso se muestra sin
    redondear y como cifra unica, no como rango. No-op en las paginas que no
    tienen tarjetas.
    """
    label_pie = '<span class="k">A pie</span>'
    label_corriendo = '<span class="k">Corriendo</span>'
    label_paseo = '<span class="k">Paseando</span>'
    if lang == "eu":
        label_pie = eu.COMMON[label_pie]
        label_corriendo = eu.COMMON[label_corriendo]
        label_paseo = eu.COMMON[label_paseo]

    def repl(m):
        open_tag, activity, km, desnivel, body, close_tag = m.groups()
        if "senderismo" not in set(activity.split(",")):
            return m.group(0)
        rango = estimate_walk_time(float(km or 0), int(desnivel or 0))
        nuevo = f'{label_pie} <span class="v">{rango}</span>'
        treal = _TIEMPO_REAL_RE.search(open_tag)
        if treal:
            corriendo = _fmt_minutes_exact(int(treal.group(1)))
            nuevo += f' &middot; {label_corriendo} <span class="v">{corriendo}</span>'
        tpaseo = _TIEMPO_PASEO_RE.search(open_tag)
        if tpaseo:
            paseo = _fmt_minutes_exact(int(tpaseo.group(1)))
            nuevo += f' &middot; {label_paseo} <span class="v">{paseo}</span>'
        body = _TAGS_RE.sub(
            lambda t: f'{t.group(1)}\n          <p class="route-card-time">{nuevo}</p>',
            body, count=1)
        return open_tag + body + close_tag

    return _CARD_RE.sub(repl, page_html)


_FACT_ITEM_RE = re.compile(r'<div class="fact">.*?</div>')


def add_route_facts_time(page_html, page, cards, lang):
    """El mismo tiempo a pie/corriendo de la tarjeta de la portada, tambien en
    la ficha de la propia ruta -- justo despues de Desnivel, en la fila de
    .facts. Una sola fuente (la tarjeta de la portada, leida por home_cards())
    para ambos sitios, asi que no hay dos cifras que puedan desfasarse.
    """
    card = cards.get(page)
    if not card or "senderismo" not in card["activities"]:
        return page_html
    label_pie = '<span class="k">A pie</span>'
    label_corriendo = '<span class="k">Corriendo</span>'
    label_paseo = '<span class="k">Paseando</span>'
    if lang == "eu":
        label_pie = eu.COMMON[label_pie]
        label_corriendo = eu.COMMON[label_corriendo]
        label_paseo = eu.COMMON[label_paseo]
    rango = estimate_walk_time(card["km"], card["desnivel"])
    nuevo = f'<div class="fact"><span class="v">{rango}</span>{label_pie}</div>'
    if card["tiempo_real"]:
        corriendo = _fmt_minutes_exact(card["tiempo_real"])
        nuevo += f'\n    <div class="fact"><span class="v">{corriendo}</span>{label_corriendo}</div>'
    if card["tiempo_paseo"]:
        paseo = _fmt_minutes_exact(card["tiempo_paseo"])
        nuevo += f'\n    <div class="fact"><span class="v">{paseo}</span>{label_paseo}</div>'
    matches = list(_FACT_ITEM_RE.finditer(page_html))
    if len(matches) < 2:
        return page_html
    insert_at = matches[1].end()
    return page_html[:insert_at] + '\n    ' + nuevo + page_html[insert_at:]


def add_activity_color(page_html, name, cards, lang):
    """La ficha toma el color de su actividad: verde a pie (el mismo de la
    portada y del mapa) y naranja en bici. Antes toda ficha era naranja,
    tambien las de senderismo. Mismo data-activity que colorea las tarjetas
    de la portada; en rutas mixtas gana la bici, igual que en el mapa. La
    portada y las paginas sin ficha no llevan el atributo y no cambian."""
    if name == HOME or "<main" not in page_html:
        return page_html
    card = cards.get(name)
    if not card:
        return page_html
    if "bici" in card["activities"]:
        activity = "bici"
    elif "senderismo" in card["activities"]:
        activity = "senderismo"
    else:
        return page_html
    return page_html.replace("<main", f'<main data-activity="{activity}"', 1)


def add_data_cache_busting(page_html):
    # Lo mismo para los tracks (data-map-src en las fichas y en el mapa
    # general). Un GPX corregido conserva el nombre del fichero, asi que
    # quien ya lo tuviera en cache podia seguir viendo el trazado viejo dentro
    # de una pagina ya actualizada, sin forma de enterarse.
    def repl(m):
        attr, path = m.group(1), m.group(2)
        if path not in _data_versions:
            with open(os.path.join(ROOT, path), "rb") as f:
                _data_versions[path] = hashlib.sha256(f.read()).hexdigest()[:8]
        return f'{attr}="{path}?v={_data_versions[path]}"'

    return re.sub(r'(data-map-src|data-track|data-montes|data-mirador)="(data/[\w.\-]+\.json)"', repl, page_html)


def sync_trailhead_colors(cards):
    """El color de cada trazado del mapa general, sacado de su tarjeta.

    En el mapa de la portada, teal es "en bici" y violeta es "a pie", y la
    leyenda pinta sus dos puntos con esos mismos colores. Pero el color vivia
    escrito a mano en data/trailhead.json, asi que cambiar la actividad de una
    ruta en su tarjeta dejaba el trazado del color de antes -- una ruta a pie
    dibujada en azul, sin que nada avisara. Se deriva aqui de data-activity,
    que es la misma fuente que cuenta la leyenda, y ya no puede desfasarse.
    """
    path = os.path.join(ROOT, "data", "trailhead.json")
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    cambios = []
    for track in data.get("tracks", []):
        slug = track.get("href", "").replace(".eu.html", "").replace(".html", "")
        card = cards.get(slug)
        if not card:
            continue
        color = "teal" if "bici" in card["activities"] else "violet"
        if track.get("color") != color:
            cambios.append(f"{slug}: {track.get('color')} -> {color}")
            track["color"] = color
    if cambios:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, separators=(",", ":"))
        print("data/trailhead.json: color corregido en " + ", ".join(cambios))
    return len(cambios)


def compact_route_header(page_html):
    """Put the original title and facts before the unchanged profile."""
    if '<div class="hero-chart">' not in page_html:
        return page_html
    label = re.search(r'<div class="hero-label">.*?</div>', page_html, re.S)
    facts = re.search(r'<div class="facts">.*?</div>\s*</div>', page_html, re.S)
    if not label or not facts:
        raise SystemExit('Route header is missing its label or facts')
    label_html, facts_html = label.group(), facts.group()
    page_html = page_html.replace(label_html, '', 1).replace(facts_html, '', 1)
    return page_html.replace('<div class="hero-chart">', '<div class="hero-chart">\n' + label_html + '\n' + facts_html, 1)


# Las fotos grandes de las fichas, en su propio repositorio (27 dic 2026): ver
# scripts/saca_fotos.py. En src/ siguen escritas como img/<foto>.webp.
FOTOS_URL = "https://eltzubi.github.io/trabakutik-fotos/"
with open(os.path.join(ROOT, "scripts", "fotos-fuera.json"), encoding="utf-8") as _f:
    FOTOS_FUERA = frozenset(json.load(_f))


def pon_fotos_fuera(page_html):
    def foto(m):
        return FOTOS_URL + m.group(0) if m.group(1) in FOTOS_FUERA else m.group(0)
    return re.sub(r'(?:data-lightbox-src|srcset)="[^"]*"',
                  lambda a: re.sub(r'img/([\w-]+\.webp)', foto, a.group(0)), page_html)


def write_alternative_home(page_html, lang):
    """Genera la prueba visual a partir de la portada ya construida.

    El catálogo, los dos idiomas y todos los datos tienen una sola fuente.
    No se cambia la portada publicada ni el service worker.
    """
    css = read("css", "portada-nueva.css")
    version = hashlib.sha256(css.encode("utf-8")).hexdigest()[:8]
    page = page_html.replace("</head>", (
        '<meta name="robots" content="noindex, follow">\n'
        f'<link rel="stylesheet" href="portada-nueva.css?v={version}">\n</head>'
    ), 1).replace('<body>', '<body class="portada-nueva">', 1)
    # Solo el selector de idioma se queda dentro de la prueba; las fichas y
    # demás accesos siguen apuntando a sus páginas originales.
    other = "eu" if lang == "es" else "es"
    old = out_name(HOME, other)
    new = "index-nuevo.eu.html" if other == "eu" else "index-nuevo.html"
    page = page.replace(f'<a href="{old}" hreflang="{other}"',
                        f'<a href="{new}" hreflang="{other}"', 1)
    page = page.replace('<header class="masthead">', '<header class="masthead">\n'
        '    <span class="marca-portada"><img src="favicon.svg" alt="" width="32" height="32">Trabakutik</span>', 1)
    # Sacar los totales de la foto, sin cambiar ni una cifra.
    stats = re.search(r'<p class="hero-compact-stats"[^>]*>.*?</p>', page, re.S)
    if not stats:
        raise SystemExit("Portada alternativa sin totales")
    page = page.replace(stats.group(), "", 1)
    page = page.replace('</section>', '</section>\n  ' + stats.group(), 1)
    # Filtros de actividad visibles antes del selector, ligados al mismo
    # estado de filtros.js que la barra de abajo. Sin una segunda lógica.
    tabs = re.search(r'<div class="activity-filter" role="group"[^>]*>.*?</div>', page, re.S)
    if not tabs:
        raise SystemExit("Portada alternativa sin filtros")
    tabs_html = tabs.group().replace('class="activity-filter"', 'class="activity-filter alt-actividades"', 1)
    page = page.replace('<div id="desktopFilters">', tabs_html + '\n    <div id="desktopFilters">', 1)
    page = page.replace('<div class="route-card-grid" id="routeResults"', (
        '<section class="alt-montes" id="altMontes" hidden></section>\n'
        '<div class="alt-listado" id="altListado" hidden></div>\n'
        '<div class="route-card-grid" id="routeResults"'
    ), 1)
    js = read("js", "portada-nueva.js")
    js_version = hashlib.sha256(js.encode("utf-8")).hexdigest()[:8]
    page = page.replace('</body>', f'<script src="portada-nueva.js?v={js_version}"></script>\n</body>', 1)
    with open(os.path.join(ROOT, "portada-nueva.js"), "w", encoding="utf-8") as f:
        f.write(js)
    filename = "index-nuevo.eu.html" if lang == "eu" else "index-nuevo.html"
    with open(os.path.join(ROOT, filename), "w", encoding="utf-8") as f:
        f.write(page)
    with open(os.path.join(ROOT, "portada-nueva.css"), "w", encoding="utf-8") as f:
        f.write(css)


def main():
    carga_solapes()
    carga_celdas()
    copy_font_files()
    copy_leaflet()
    versions = {}
    for parts, out in ASSETS.items():
        body = read(*parts)
        out_path = os.path.join(ROOT, out)
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as f:
            f.write(body)
        versions[out] = hashlib.sha256(body.encode("utf-8")).hexdigest()[:8]
        print(f"wrote {out_path} ({len(body)} bytes)")

    cards = {lang: home_cards(src_suffix) for lang, (src_suffix, _) in LANGS.items()}
    sync_trailhead_colors(cards["es"])
    escribe_montes()

    for lang, (src_suffix, out_suffix) in LANGS.items():
        for name in PAGES:
            page_html = assemble_page(name, src_suffix)
            page_html = add_navigation_link(page_html, name, lang)
            page_html = add_ui_text(page_html, cards[lang], lang)
            check_entities(page_html, f"{name} [{lang}]")
            page_html = add_similar_routes(page_html, name, cards[lang], lang)
            page_html = add_prev_next(page_html, name, cards[lang], lang)
            page_html = add_jump_to_map(page_html, lang)
            page_html = add_download_titles(page_html, name, cards[lang])
            page_html = add_quick_bar(page_html, lang)
            page_html = add_mis_rutas(page_html, lang)
            page_html = add_tecnica(page_html, name, lang)
            page_html = add_ultima_entrada(page_html, cards[lang], lang)
            if name == HOME:
                page_html = add_card_shapes(page_html)
                page_html = add_busca_bilingue(page_html, lang)
            if name != HOME:
                page_html = add_weather(page_html, name, lang)
            page_html = add_fuentes(page_html, lang)
            page_html = add_fuentes_ficha(page_html, name, lang)
            page_html = add_agua_a_la_leyenda(page_html, lang)
            page_html = add_estimated_time(page_html, lang)
            page_html = add_route_facts_time(page_html, name, cards[lang], lang)
            page_html = add_activity_color(page_html, name, cards[lang], lang)
            page_html = compact_route_header(page_html)
            page_html = add_tourist_trip_properties(page_html, name)
            page_html = shorten_breadcrumb(page_html)
            page_html = oculta_iconos(page_html)
            page_html = page_html.replace(
                '<div class="map-legend" data-map-legend></div>',
                f'<div class="map-legend">{map_legend(cards[lang], lang)}</div>')
            page_html = page_html.replace(
                '<link rel="stylesheet" href="fonts.css">',
                add_manifest(lang) + '<link rel="stylesheet" href="fonts.css">')
            page_html = retarget_home_links(page_html, lang)
            page_html = add_cache_busting(page_html, versions)
            page_html = add_data_cache_busting(page_html)
            page_html = pon_cuantas_rutas(page_html)
            page_html = pon_fotos_fuera(page_html)
            if MARCA_RUTAS[:2] in page_html:
                raise SystemExit(f"{name} [{lang}]: ha quedado una marca sin sustituir")
            out_path = os.path.join(ROOT, out_name(name, lang))
            with open(out_path, "w", encoding="utf-8") as f:
                f.write(page_html)
            print(f"wrote {out_path} ({len(page_html)} bytes) [{lang}]")
            if name == HOME:
                write_alternative_home(page_html, lang)

    write_legacy_es_home()
    write_legacy_redirects()
    write_offline_page(versions)
    write_404_page(versions)
    write_service_worker(versions)
    escribe_rutas(cards)
    write_llms_txt(cards)
    write_sitemap()
    guarda_solapes()
    guarda_celdas()


def add_fuentes(page_html, lang):
    """La lista de fuentes de agua.html, escrita desde data/fuentes.json.

    La escribe el build y no esta a mano en la fuente HTML por dos razones.
    Una, que asi hay una sola verdad: el mapa y la lista salen del mismo
    fichero, que a su vez genera scripts/make_fuentes.py resolviendo cada
    fuente contra el waypoint de su ruta. Y dos, que la lista queda en el
    HTML servido -- visible para Google y para quien tenga el JavaScript
    desactivado -- en vez de pintarla el navegador.

    js/agua.js no vuelve a pedir el JSON: lee de esta misma lista las
    coordenadas (data-lat/data-lon) y los textos de cada globo, igual que
    js/map.js lee los nombres de los waypoints de la leyenda ya pintada.
    """
    marca = '<section class="agua-zonas" id="aguaLista"></section>'
    if marca not in page_html:
        return page_html
    fuentes = _fuentes()
    t = (lambda x: eu.UI[x]) if lang == "eu" else (lambda x: x)
    partes = []
    zona_actual = None
    for fu in fuentes:
        d = fu[lang]
        if d["zona"] != zona_actual:
            if zona_actual is not None:
                partes.append("      </ul>\n    </div>")
            zona_actual = d["zona"]
            partes.append('    <div class="agua-zona">\n'
                          '      <h2>%s</h2>\n'
                          '      <ul class="agua-lista">' % html.escape(zona_actual))
        # El JSON guarda el nombre de fichero en castellano. Esta lista la
        # escribe el build, despues de que make_eu.py haya hecho su cambio de
        # href, asi que el .eu.html hay que ponerlo aqui o la pagina en
        # euskera enlazaria las fichas en castellano.
        suf = LANGS[lang][1]
        rutas = " ".join(
            '<a href="%s%s.html">%s</a>' % (r["href"][:-len(".html")], suf, r["nombre"])
            for r in d["rutas"])
        item = ['        <li class="agua-item" id="agua-%s" data-lat="%s" data-lon="%s"%s>'
                % (fu["id"], fu["lat"], fu["lon"], ' data-aprox="1"' if fu["aprox"] else "")]
        alt = ('<span class="agua-alt">%d m</span>' % fu["ele"]) if fu["ele"] is not None else ""
        item.append('          <p class="agua-nombre">%s %s</p>' % (d["nombre"], alt))
        if fu["aprox"]:
            item.append('          <p class="agua-aprox">%s</p>' % t("Posici\u00f3n aproximada"))
        if d["nota"]:
            item.append('          <p class="agua-nota">%s</p>' % d["nota"])
        item.append('          <p class="agua-rutas"><span class="agua-rutas-et">%s</span> %s</p>'
                    % (t("Rutas que pasan"), rutas))
        item.append("        </li>")
        partes.append("\n".join(item))
    partes.append("      </ul>\n    </div>")
    lista = ('<section class="agua-zonas" id="aguaLista">\n'
             + "\n".join(partes) + "\n  </section>")
    page_html = page_html.replace(marca, lista, 1)
    # El parrafo que explica la marca de «posicion aproximada» solo sale si
    # queda alguna: el autor ha ido midiendo las suyas sobre el terreno y hoy
    # no queda ninguna, asi que explicarla seria hablar de algo que no se ve.
    if not any(fu["aprox"] for fu in fuentes):
        page_html = re.sub(
            r'\n *<p class="agua-nota-general" id="aguaNotaAprox">.*?</p>', "",
            page_html, count=1, flags=re.S)
    return page_html


def add_fuentes_ficha(page_html, name, lang):
    """Las fuentes de agua, tambien en el mapa de cada ruta.

    Hasta ahora el agua solo estaba en agua.html, y es justo el dato que se
    mira estando en la ficha de la ruta que vas a hacer. Van como un
    marcador propio -- gota azul, no el circulo numerado de los puntos de
    referencia -- para que se distingan de un vistazo.

    Se pasan en un atributo y no en data/<ruta>.json porque ese fichero lo
    reescribe scripts/make_map_data.py cada vez que se toca un GPX, y lo que
    metieramos ahi se perderia. Aqui salen de data/fuentes.json, que es la
    unica lista, en el idioma de la pagina.

    Solo las que esa ruta declara: pasar cerca no es lo mismo que poder
    llenar el bidon, y esa decision ya esta tomada en scripts/make_fuentes.py.
    """
    marca = f'data-map-src="data/{name}.json"'
    if marca not in page_html:
        return page_html
    ruta = f"{name}.html"
    mias = [fu for fu in _fuentes()
            if any(r["href"] == ruta for r in fu[lang]["rutas"])]
    if not mias:
        return page_html
    datos = [{"at": [fu["lat"], fu["lon"]], "nombre": fu[lang]["nombre"]} for fu in mias]
    attr = html.escape(json.dumps(datos, ensure_ascii=False), quote=True)
    return page_html.replace(marca, marca + f'\n           data-fuentes="{attr}"', 1)


def add_agua_a_la_leyenda(page_html, lang):
    """«Agua», con su gota azul, al final de la lista de puntos numerados.

    En el mapa el agua es una gota azul y los puntos de referencia circulos
    con un numero; la lista de debajo solo explicaba los numeros, asi que el
    punto azul habia que adivinarlo o tocarlo. Ahora se nombra, con el mismo
    dibujo y el mismo azul que el marcador.

    Va en las dos listas de la pagina -- la de la cabecera y la del mapa --
    y solo en las fichas que declaran alguna fuente, que son las que pintan
    gotas. Se llama despues de add_fuentes_ficha, que es quien deja el
    data-fuentes del que esto se fia.
    """
    if 'data-fuentes="' not in page_html:
        return page_html
    gota = ('<svg viewBox="0 0 24 24" aria-hidden="true">'
            '<path d="M12 2.5c3.8 4.6 6 7.9 6 10.6a6 6 0 0 1-12 0c0-2.7 2.2-6 6-10.6z"/></svg>')
    texto = "Ura" if lang == "eu" else "Agua"
    renglon = f' <span class="elev-legend-item"><span class="gota">{gota}</span>{texto}</span>'
    return re.sub(r'(<div class="elev-legend">.*?)</div>',
                  lambda m: m.group(1) + renglon + '</div>', page_html, flags=re.S)


_fuentes_cache = None


def _fuentes():
    global _fuentes_cache
    if _fuentes_cache is None:
        with open(os.path.join(ROOT, "data", "fuentes.json"), encoding="utf-8") as f:
            _fuentes_cache = json.load(f)["fuentes"]
    return _fuentes_cache


def add_manifest(lang):
    """El manifest y el color de barra, en cada pagina.

    Hay uno por idioma y solo por el start_url: quien instale la web desde la
    version en euskera tiene que abrirla en euskera, no en la portada en
    castellano que cuelga de la raiz.
    """
    nombre = "manifest.webmanifest" if lang == "eu" else "manifest.es.webmanifest"
    return (f'<link rel="manifest" href="{nombre}">\n'
            '<meta name="theme-color" content="#0D0D0F">\n')


def write_offline_page(versions):
    """La pagina que sale al pedir, sin cobertura, algo que no se ha visitado."""
    body = read("offline.html")
    body = add_cache_busting(body, versions)
    with open(os.path.join(ROOT, "offline.html"), "w", encoding="utf-8") as f:
        f.write(body)
    print("wrote offline.html")


# llms.txt: el indice que leen los modelos de lenguaje (llmstxt.org). ANTES
# ESTABA A MANO Y SE QUEDO VIEJO: enumeraba 33 rutas de 80, decia «las 32
# rutas», daba 36,8 km donde son 38,07 y enlazaba osma.html, que dejo de
# existir cuando esa ruta paso a llamarse argineta.html. Es el mismo fallo que
# el numero de rutas escrito a mano en ocho sitios, y la misma cura: sale de
# las tarjetas de la portada, que es lo unico que se toca al publicar una
# ruta, asi que no puede volver a quedarse atras.
LLMS_CABECERA = """# Trabakutik · Rutas Mallabia

> Rutas de senderismo y BTT por los barrios, montes y pueblos de Mallabia (Bizkaia) y el Duranguesado. Documentadas sobre el terreno por su autor, con tracks GPX reales, fotos propias y datos verificados — no generadas ni copiadas de un folleto. Sitio bilingüe (castellano / euskera).

Casi todas las rutas salen (o pasan) por Trabakua, el puerto/collado que hace de punto de encuentro de la red de senderos, a 5,7 km del pueblo de Mallabia. Cada ficha de ruta incluye: distancia y desnivel reales medidos sobre el track (no estimados), perfil de elevación, waypoints numerados con nombre y ubicación, fotos propias del recorrido, un track GPX descargable y un mapa interactivo. La portada permite filtrar las {n} rutas por actividad (a pie / en bici), distancia y dificultad.

Idiomas: cada página existe en castellano (`nombre.html`) y en euskera (`nombre.eu.html`), generada automáticamente a partir de la versión en castellano — el contenido es equivalente en ambos idiomas.

## Rutas

"""

LLMS_PIE = """
## Otras páginas

- [Portada · buscador de rutas](https://trabakutik.com/index.html): filtro por actividad, distancia y dificultad; mapa conjunto de todas las salidas.
- [Agua en ruta](https://trabakutik.com/agua.html): fuentes y puntos de agua sobre el mapa.
- [Preguntas frecuentes](https://trabakutik.com/preguntas.html): cómo elegir ruta, agua, tracks y cómo montarse una propia.
- [Todos los tracks GPX (ZIP)](https://trabakutik.com/src/todas-las-rutas.zip): descarga de un track GPX real por ruta.

## Optional

- [Versión en euskera de la portada](https://trabakutik.com/index.eu.html): el resto de páginas en euskera siguen el mismo patrón, añadiendo `.eu` antes de `.html` (p. ej. `urko.eu.html`).
- [Mapa del sitio](https://trabakutik.com/sitemap.xml)
"""


def _etiquetas_de_tarjeta():
    """Actividad y dificultad tal como las ENSENA cada tarjeta.

    Se leen de <p class="route-card-tags"> y no de data-activity porque ahi
    estan las palabras del autor -«Trail running», «BTT», «E-bike»- y
    data-activity solo distingue senderismo de bici. El ultimo <span> es la
    dificultad; los de delante, la actividad.
    """
    texto = read("mallabia_tail.html")
    fuera = {}
    for href, bloque in re.findall(
            r'<a class="route-card[^"]*" href="([^"]+)"[\s\S]*?'
            r'<p class="route-card-tags">([\s\S]*?)</p>', texto):
        trozos = [html.unescape(t).strip()
                  for t in re.findall(r'<span class="v">(.*?)</span>', bloque)]
        if not trozos:
            continue
        fuera[href] = (" \u00b7 ".join(trozos[:-1]) or trozos[-1], trozos[-1])
    return fuera


def _numero_es(valor, decimales=2):
    """1143 -> «1.143»; 19.4 -> «19,40». Como se escriben aqui los numeros."""
    texto = f"{valor:,.{decimales}f}" if decimales else f"{valor:,.0f}"
    return texto.replace(",", "\x00").replace(".", ",").replace("\x00", ".")


def write_llms_txt(cards):
    """llms.txt, generado de las tarjetas de la portada."""
    tarjetas = cards["es"]
    etiquetas = _etiquetas_de_tarjeta()
    lineas = []
    for datos in tarjetas.values():
        href = datos["href"]
        actividad, dificultad = etiquetas.get(href, ("", ""))
        if not actividad:
            # Red por si alguna tarjeta se queda sin etiquetas: el dato basto
            # de data-activity antes que dejar la ruta fuera del indice.
            act = datos["activities"]
            actividad = " \u00b7 ".join(
                n for c, n in (("senderismo", "Senderismo"), ("bici", "E-bike")) if c in act)
            dificultad = "?"
        lineas.append(
            f'- [{html.unescape(datos["name"])}](https://trabakutik.com/{href}): '
            f'{_numero_es(datos["km"])} km, desnivel +{_numero_es(datos["desnivel"], 0)} m, '
            f'dificultad {dificultad.lower()}, {actividad}')
    texto = (LLMS_CABECERA.format(n=len(tarjetas)) + "\n".join(lineas) + "\n" + LLMS_PIE)
    destino = os.path.join(ROOT, "llms.txt")
    with open(destino, "w", encoding="utf-8") as f:
        f.write(texto)
    print(f"wrote {destino} ({len(texto)} bytes, {len(lineas)} rutas)")


def write_404_page(versions):
    """La pagina que sirve GitHub Pages ante cualquier direccion que no existe.

    Una sola para los dos idiomas, como offline.html: Pages solo admite un
    404.html y no sabe de idiomas. Lleva el buscador de todas las rutas sobre
    data/rutas.json, que es lo unico util que se le puede ofrecer a quien
    llega por un enlace roto. Pages la devuelve con estado 404 de verdad, asi
    que no hay riesgo de que Google la tome por una pagina buena.
    """
    body = read("404.html")
    body = add_cache_busting(body, versions)
    # La 404 se escribe fuera del bucle de paginas, asi que la marca hay que
    # cambiarla aqui tambien: sin esto el comentario se quedaba viejo (decia
    # 61 cuando ya eran 66) y nadie lo miraba.
    body = pon_cuantas_rutas(body)
    if MARCA_RUTAS[:2] in body:
        raise SystemExit("404.html: ha quedado una marca sin sustituir")
    with open(os.path.join(ROOT, "404.html"), "w", encoding="utf-8") as f:
        f.write(body)
    print("wrote 404.html")


# Lo que el service worker guarda nada mas instalarse: la tipografia, los
# estilos, el javascript y la pagina de sin-conexion. Son unos 210 kB y es lo
# que hace que una ficha ya visitada se vea entera y no en crudo. Las fichas y
# las fotos NO van aqui: se guardan segun se visitan, que es lo que evita
# bajarse los 400 MB de imagenes del sitio.
SHELL_EXTRA = ("offline.html", "favicon.svg", "icon-192.png",
               "vendor/leaflet/leaflet.css", "vendor/leaflet/leaflet.js")


def write_service_worker(versions):
    concha = [f"{name}?v={version}" for name, version in sorted(versions.items())]
    concha += [f"fonts/{name}" for name in sorted(FONT_FILES)]
    concha += list(SHELL_EXTRA)
    # La version de la concha es el hash de su propia lista: cambia exactamente
    # cuando cambia alguno de esos ficheros, ni antes ni despues.
    version = hashlib.sha256("\n".join(concha).encode("utf-8")).hexdigest()[:8]
    body = read("js", "sw.js")
    body = body.replace("'__VERSION__'", json.dumps(version))
    body = body.replace("__CONCHA__", json.dumps(concha, indent=2))
    with open(os.path.join(ROOT, "sw.js"), "w", encoding="utf-8") as f:
        f.write(body)
    for nombre in ("manifest.webmanifest", "manifest.es.webmanifest"):
        with open(os.path.join(ROOT, nombre), "w", encoding="utf-8") as f:
            f.write(read(nombre))
    print(f"wrote sw.js (concha {version}, {len(concha)} ficheros) + manifests")


def write_legacy_es_home():
    """index.es.html: la portada en castellano mientras el euskera tuvo la raiz.

    Estuvo publicada del 22-sep al 22-oct-2026 y Google la indexo, asi que no
    puede quedarse en un 404 al volver el castellano a la raiz. El canonical
    le dice a Google cual es ahora la buena y el refresh lleva a la persona
    alli sin que tenga que hacer nada.
    """
    html = (
        '<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f'<link rel="canonical" href="{SITE_URL}">\n'
        # El canonical va absoluto porque es la URL definitiva que se le declara
        # a Google; el salto va relativo para que funcione tambien sirviendo el
        # sitio desde otro sitio (una vista previa local, github.io).
        '<meta http-equiv="refresh" content="0; url=./">\n'
        "<title>Trabakutik</title>\n</head>\n<body>\n"
        '<p><a href="./">Trabakutik &mdash; Rutas de Mallabia</a></p>\n'
        "</body>\n</html>\n"
    )
    out_path = os.path.join(ROOT, "index.es.html")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"wrote {out_path} ({len(html)} bytes) [redireccion heredada]")


# Paginas que estuvieron publicadas, se quitaron y Google todavia manda gente
# a ellas. Cada una: el fichero, el idioma y a donde lleva ahora.
#
#   historias: «Rutas como historias», la vista inmersiva a pantalla completa.
#   Vivio del 22-ago al 4-sep-2026. En Search Console sigue recibiendo visitas
#   tres meses despues. Lo que buscaba esa gente son las rutas, y las rutas
#   estan en la portada, asi que ahi van.
#
# El 404.html recoge todo lo demas; esto es solo para lo que tiene un destino
# mejor que «no esta».
HEREDADAS = (
    ("historias.html",    "es", "./",             "Trabakutik &mdash; Rutas de Mallabia"),
    ("historias.eu.html", "eu", "index.eu.html", "Trabakutik &mdash; Mallabiako ibilbideak"),
)


def write_legacy_redirects():
    """Puentes de 356 bytes para las direcciones retiradas que aun tienen uso."""
    for fichero, lang, destino, texto in HEREDADAS:
        canonico = SITE_URL if destino == "./" else f"{SITE_URL}{destino}"
        html = (
            f'<!doctype html>\n<html lang="{lang}">\n<head>\n<meta charset="utf-8">\n'
            '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            f'<link rel="canonical" href="{canonico}">\n'
            # Igual que index.eu.html: el canonical absoluto es lo que se le
            # declara a Google, y el salto relativo para que funcione tambien
            # sirviendo el sitio desde otro sitio.
            f'<meta http-equiv="refresh" content="0; url={destino}">\n'
            "<title>Trabakutik</title>\n</head>\n<body>\n"
            f'<p><a href="{destino}">{texto}</a></p>\n'
            "</body>\n</html>\n"
        )
        out_path = os.path.join(ROOT, fichero)
        with open(out_path, "w", encoding="utf-8") as f:
            f.write(html)
        print(f"wrote {out_path} ({len(html)} bytes) [redireccion heredada]")


_fechas_cache = {}


_ultimo_commit = {}
_fechas_leidas = False
_prefijo_repo = None


def _lee_fechas():
    """Una sola pasada de git para las 63 paginas, en vez de 63 llamadas.

    Preguntar `git log -1` fichero por fichero costaba 1,8 s de cada build
    (64 procesos); una sola pasada tarda 0,55 s. Tres detalles para que de
    exactamente lo mismo que daba antes:

    - **Las fusiones.** `--name-only` no lista los ficheros de un commit de
      fusion, pero `git log -1 -- fichero` si devolvia la fusion cuando esta
      resolvia un conflicto sobre ese fichero. En la pasada esas fusiones
      salen como un commit sin ningun fichero debajo (son las unicas que la
      simplificacion de historia no se come), y a cada una se le pregunta
      aparte con un diff *combinado*, que lista justo los ficheros que
      difieren de **todos** los padres: ni mas ni menos que los que hacian
      aparecer la fusion. Aqui son 11 fusiones de 3.000 commits.
    - **`core.quotepath=false`**: con la configuracion por defecto git
      escribe `src/caf\303\251_head.html` y el nombre no casaba.
    - **El prefijo del repositorio**: git imprime las rutas desde la raiz del
      repositorio, que no tiene por que ser la del sitio.

    Lo que aun asi no aparezca se pregunta uno a uno, como antes. Sin git
    esto no llega a ejecutarse: write_sitemap() ve que no hay repositorio (o
    que es un clon superficial, como el que hace CI) y reutiliza las fechas
    del sitemap ya publicado.
    """
    global _fechas_leidas, _prefijo_repo
    if _fechas_leidas:
        return
    _fechas_leidas = True

    def git(*args):
        return subprocess.run(["git", "-c", "core.quotepath=false"] + list(args),
                              cwd=ROOT, capture_output=True, text=True, timeout=60)
    try:
        pref = git("rev-parse", "--show-prefix")
        if pref.returncode != 0:
            return
        _prefijo_repo = (pref.stdout or "").strip()
        salida = git("log", "--format=%x00%cs%x00%H", "--name-only", "--", "src")
        if salida.returncode != 0:
            return
    except (OSError, subprocess.SubprocessError):
        return

    orden = 0
    pendientes = []          # fusiones mostradas sin ningun fichero debajo
    actual = None            # [orden, fecha, sha, si ya trajo ficheros]
    def anota(fichero, quien):
        # El log va del mas reciente al mas antiguo, asi que gana el orden
        # mas bajo. Las fusiones se resuelven despues y pueden ser mas
        # recientes que lo ya anotado, de ahi la comparacion.
        previo = _ultimo_commit.get(fichero)
        if previo is None or quien[0] < previo[0]:
            _ultimo_commit[fichero] = quien
    for linea in (salida.stdout or "").splitlines():
        if linea.startswith("\0"):
            if actual and not actual[3]:
                pendientes.append(actual)
            orden += 1
            partes = linea.split("\0")
            actual = [orden, (partes[1].strip() or None if len(partes) > 1 else None),
                      partes[2].strip() if len(partes) > 2 else "", False]
        elif linea and actual and actual[1]:
            actual[3] = True
            anota(linea, (actual[0], actual[1]))
    if actual and not actual[3]:
        pendientes.append(actual)

    for orden_f, fecha, sha, _ in pendientes:
        if not fecha or not sha:
            continue
        try:
            det = git("show", "--format=", "--name-only",
                      "--diff-merges=combined", sha, "--", "src")
        except (OSError, subprocess.SubprocessError):
            continue
        if det.returncode != 0:
            continue
        for linea in (det.stdout or "").splitlines():
            if linea:
                anota(linea, (orden_f, fecha))


def _fecha_suelta(fuentes):
    """El metodo de siempre, para lo que la pasada no haya encontrado."""
    try:
        salida = subprocess.run(
            ["git", "log", "-1", "--format=%cs", "--"]
            + [os.path.join(ROOT, f) for f in fuentes],
            cwd=ROOT, capture_output=True, text=True, timeout=20)
        return (salida.stdout or "").strip() or None
    except (OSError, subprocess.SubprocessError):
        return None


def fecha_de_la_fuente(name):
    """Cuando cambio por ultima vez el contenido de esta pagina, segun git.

    Es la fecha del ultimo commit que toco sus fuentes (<pag>_head.html y
    <pag>_tail.html), no la de la ultima vez que se construyo el sitio: un
    retoque del CSS no cambia lo que cuenta una ruta, y poner la fecha de hoy
    en las 118 paginas cada vez que se publica algo es mentirle al buscador
    (y que deje de hacer caso al dato, que es lo que pasa cuando el lastmod
    no es de fiar).

    Sin git -- una copia descargada en zip, por ejemplo -- devuelve None y el
    sitemap se escribe sin fechas, como hasta ahora.
    """
    if name in _fechas_cache:
        return _fechas_cache[name]
    _lee_fechas()
    fuentes = [f"src/{name}_head.html", f"src/{name}_tail.html"]
    fuentes = [f for f in fuentes if os.path.exists(os.path.join(ROOT, f))]
    vistas = [_ultimo_commit[_prefijo_repo + f] for f in fuentes
              if _prefijo_repo + f in _ultimo_commit]
    if vistas:
        # El primero en el orden del log es el commit mas reciente que toco
        # alguna de las dos fuentes, que es justo lo que daba `git log -1`
        # preguntando por las dos a la vez.
        fecha = min(vistas)[1]
    elif fuentes and _fechas_leidas and _prefijo_repo is not None:
        fecha = _fecha_suelta(fuentes)
    else:
        fecha = None
    _fechas_cache[name] = fecha
    return fecha





def mapa_de_la_tarjeta(href):
    """La miniatura de mapa de una ruta, para su tarjeta de la portada.

    Un recorrido dibujado a secas, sin nada detras, es un garabato: no dice
    por donde cae, ni que pueblos toca, ni si sube al monte o va por el
    fondo del valle. Sobre un mapa si lo dice, y eso es lo que se ve de un
    vistazo antes de abrir la ficha.

    La imagen esta dibujada aqui, no en el navegador de quien entra: la pinta
    scripts/make_card_maps.py con MapLibre y OpenFreeMap (datos de
    OpenStreetMap) y la deja en img/mapa-<ruta>.webp, unos 14 kB. Por eso no
    se puede usar cualquier mapa: las teselas del IGN y de OpenStreetMap no
    se pueden guardar en bloque, lo prohiben sus condiciones de uso;
    OpenFreeMap si lo permite -- gratis, sin clave y con uso comercial -- y
    la atribucion va en el pie de la portada.

    Si falta el fichero la tarjeta se queda sin miniatura, que es mejor que
    un hueco roto. Al meter una ruta nueva hay que volver a pasar el script.
    """
    slug = href.replace(".eu.html", "").replace(".html", "")
    rel = f"img/mapa-{slug}.webp"
    if not os.path.exists(os.path.join(ROOT, rel)):
        print(f"  ojo: falta {rel} (python3 scripts/make_card_maps.py)")
        return None
    # Con ?v=, como los tracks: el service worker sirve las imagenes desde lo
    # guardado, y una miniatura redibujada con el mismo nombre no le llegaba
    # nunca a quien ya habia visto la portada (paso al ponerse la bici naranja).
    if rel not in _data_versions:
        with open(os.path.join(ROOT, rel), "rb") as f:
            _data_versions[rel] = hashlib.sha256(f.read()).hexdigest()[:8]
    rel = f"{rel}?v={_data_versions[rel]}"
    # loading va ANTES que src a proposito: filters.js clona las tarjetas para
    # las filas del movil y, al clonar, el navegador lee los atributos en
    # orden; con src delante se bajaba los 84 mapas (3,3 MB) sin enseñarlos.
    return (f'<img class="route-card-shape" loading="lazy" src="{rel}" alt="" aria-hidden="true" '
            f'width="320" height="200" decoding="async">')


def _nombre_y_desc(src_suffix):
    """Nombre y descripcion de cada tarjeta, en bruto, de un idioma."""
    texto = read(f"mallabia_tail{src_suffix}.html")
    fuera = {}
    for href, cuerpo in re.findall(
            r'<a class="route-card[^"]*" href="([^"]+)"[^>]*>([\s\S]*?)</a>', texto):
        slug = href.replace(".eu.html", "").replace(".html", "")
        n = re.search(r'<h3 class="route-card-name">(.*?)</h3>', cuerpo)
        d = re.search(r'<p class="route-card-desc">(.*?)</p>', cuerpo)
        fuera[slug] = html.unescape(
            (n.group(1) if n else "") + " " + (d.group(1) if d else "")).strip()
    return fuera


def add_busca_bilingue(page_html, lang):
    """Cada tarjeta busca tambien por el texto del OTRO idioma.

    Los topones ya funcionaban en las dos lenguas -data-places es identico en
    las 80 tarjetas y el buscador casa por trozo, asi que «gerea» encuentra
    «Gerea»-. Lo que no funcionaba era la palabra DECLINADA: «Gereako»,
    «Trabakuatik» o «Zaldibarko» daban cero en la pagina castellana, porque lo
    tecleado es mas largo que lo guardado. Y las palabras comunes en euskera
    -«zirkuitua», «ibilbide», «oinezko»- solo estaban en las tarjetas de su
    idioma. Medido sobre la web construida: 229 palabras del euskera no
    encontraban su ruta en castellano y 102 del castellano no la encontraban
    en euskera.

    La cura es que el pajar lleve los dos textos. No se ve en pantalla, como
    data-places; solo alimenta la busqueda. Se hace aqui y no en filters.js
    porque el build es el unico sitio donde estan los dos idiomas a la vez.
    """
    otro = "" if lang == "eu" else ".eu"
    textos = _nombre_y_desc(otro)

    def pon(m):
        apertura, href = m.group(0), m.group(1)
        slug = href.replace(".eu.html", "").replace(".html", "")
        texto = textos.get(slug)
        if not texto or "data-busca=" in apertura:
            return apertura
        return apertura[:-1] + f' data-busca="{html.escape(texto, quote=True)}">'

    return re.sub(r'<a class="route-card[^"]*" href="([^"]+)"[^>]*>', pon, page_html)


def add_card_shapes(page_html):
    """Mete la miniatura de mapa en la foto de cada tarjeta de la portada."""
    def pon(m):
        img = mapa_de_la_tarjeta(m.group(1))
        if not img:
            return m.group(0)
        return m.group(0).replace("</picture>", "</picture>" + img, 1)
    return re.sub(r'<a class="route-card[^"]*" href="([^"]+)"[\s\S]*?</picture>',
                  pon, page_html)


DIAS_ES = ("dom", "lun", "mar", "mié", "jue", "vie", "sáb")
CIELOS = (("despejado", "Despejado"), ("poco-nuboso", "Poco nuboso"),
          ("nuboso", "Nuboso"), ("cubierto", "Cubierto"), ("niebla", "Niebla"),
          ("llovizna", "Llovizna"), ("lluvia", "Lluvia"),
          ("chubascos", "Chubascos"), ("nieve", "Nieve"),
          ("tormenta", "Tormenta"))


def salida_de(name):
    """Las coordenadas del primer punto del track de una ruta."""
    track = next((t for t in _trailhead()
                  if route_slug(t.get("href")) == name), None)
    puntos = (track or {}).get("points") or []
    return puntos[0] if puntos else None


def add_weather(page_html, name, lang):
    """El tiempo de los proximos cuatro dias en la salida de la ruta.

    Es lo primero que se mira antes de salir al monte y hasta ahora habia que
    buscarlo fuera. El bloque se escribe vacio y oculto: lo rellena
    js/weather.js con lo que devuelve Open-Meteo, y si no hay cobertura o el
    servicio no responde se queda oculto y la ficha se ve igual que antes.

    Debajo de los cuatro dias va el texto oficial de Euskalmet para hoy y
    manana, en la lengua de la pagina. Lo pidio el autor despues de decir que
    el pronostico «no da una»: Euskalmet es quien pronostica este valle, y su
    fichero abierto no pide clave y deja llamarlo desde el navegador. Solo da
    dos dias y sin probabilidad de lluvia, por eso no sustituye a Open-Meteo
    sino que se suma.

    Open-Meteo es el unico servicio de fuera al que esta web le pide algo
    aparte de las teselas del mapa. Se eligio porque es gratis, sin clave y
    sin cuenta, y porque deja llamarlo desde el navegador: AEMET pide una
    clave que en una web estatica quedaria a la vista de cualquiera, y met.no
    exige identificarse en una cabecera que un navegador no deja poner. Esta
    dicho en el aviso legal y al pie del propio bloque.

    Las coordenadas son las del primer punto del track de cada ruta, no una
    sola para todo el sitio: casi todas salen de Trabakua, pero no todas.
    """
    punto = salida_de(name)
    if not punto:
        return page_html
    t = (lambda x: eu.UI[x]) if lang == "eu" else (lambda x: x)
    textos = {
        "hoy": t("Hoy"),
        "maniana": t("Mañana"),
        "dias": [t(d) for d in DIAS_ES],
        "cielo": {clave: t(es) for clave, es in CIELOS},
        "lluvia": t("prob. de lluvia"),
        "oficial": t("Previsi\u00f3n oficial de Euskalmet"),
    }
    datos = html.escape(json.dumps(textos, ensure_ascii=False), quote=True)
    bloque = (
        '\n  <section class="weather" id="weather" hidden'
        ' data-lat="%.4f" data-lon="%.4f" data-textos="%s">'
        '\n    <p class="eyebrow">%s</p>'
        '\n    <div class="weather-days" id="weatherDays"></div>'
        '\n    <div class="weather-local" id="weatherLocal"></div>'
        '\n    <p class="weather-credit">%s</p>'
        '\n  </section>\n'
    ) % (punto[0], punto[1], datos, t("El tiempo en la salida"),
         t('Pron\u00f3stico de <a href="https://open-meteo.com/"'
           ' target="_blank" rel="noopener noreferrer">Open-Meteo</a>'))
    marca = '  <div class="back-home">'
    if marca not in page_html:
        return page_html
    page_html = page_html.replace(marca, bloque + marca, 1)
    return page_html.replace(
        '<script src="js/app.js"></script>',
        '<script src="js/app.js"></script>\n<script src="js/weather.js"></script>', 1)


_superficial = None


def repo_superficial():
    """True si este clon no trae el historial, o si no hay git.

    Es lo que pasa en GitHub Actions: actions/checkout se baja un solo
    commit. Entonces «git log -- <fichero>» no devuelve nada para ninguna
    fuente que ese commit no tocara, las 120 fechas desaparecian del
    sitemap y el verificador -- que exige que lo construido coincida con lo
    que hay en el repositorio -- fallaba en cada envio.
    """
    global _superficial
    if _superficial is None:
        try:
            r = subprocess.run(["git", "rev-parse", "--is-shallow-repository"],
                               cwd=ROOT, capture_output=True, text=True, timeout=20)
            _superficial = (r.stdout or "").strip() != "false"
        except (OSError, subprocess.SubprocessError):
            _superficial = True
    return _superficial


_fechas_publicadas = None


def fechas_publicadas():
    """Las fechas que ya lleva el sitemap del repositorio, por URL.

    Sin historial no hay forma de recalcularlas, y escribir el sitemap sin
    fechas seria peor que conservarlas: son correctas, las calculo un clon
    completo la ultima vez que se publico.
    """
    global _fechas_publicadas
    if _fechas_publicadas is None:
        _fechas_publicadas = {}
        try:
            with open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8") as f:
                xml = f.read()
        except OSError:
            return _fechas_publicadas
        for bloque in re.findall(r"<url>(.*?)</url>", xml, re.S):
            loc = re.search(r"<loc>(.*?)</loc>", bloque)
            mod = re.search(r"<lastmod>(.*?)</lastmod>", bloque)
            if loc and mod:
                _fechas_publicadas[loc.group(1)] = mod.group(1)
    return _fechas_publicadas


def write_sitemap():
    # One <url> per page, with an xhtml:link alternate for every language --
    # tells Google the es/eu pages are translations of each other rather
    # than duplicate content.
    urls = []
    for name in PAGES:
        alternates = {lang: SITE_URL + out_name(name, lang) for lang in LANGS}
        if name == HOME:
            # La portada en castellano es la raiz, no "index.html" (ver
            # mallabia_head.html): es la URL que se enlaza y se comparte.
            alternates["es"] = SITE_URL
        for loc in alternates.values():
            links = "\n".join(
                f'    <xhtml:link rel="alternate" hreflang="{lang}" href="{href}"/>'
                for lang, href in alternates.items()
            )
            # Con historial, la fecha del ultimo commit que toco la fuente.
            # Sin el, la que ya esta publicada: asi construir en un clon
            # superficial devuelve el mismo fichero, byte a byte.
            fecha = (fechas_publicadas().get(loc) if repo_superficial()
                     else fecha_de_la_fuente(name))
            cuando = f"    <lastmod>{fecha}</lastmod>\n" if fecha else ""
            urls.append(f"  <url>\n    <loc>{loc}</loc>\n{cuando}{links}\n  </url>")

    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n'
        '        xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
        + "\n".join(urls) + "\n"
        "</urlset>\n"
    )
    out_path = os.path.join(ROOT, "sitemap.xml")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(xml)
    print(f"wrote {out_path} ({len(xml)} bytes)")


if __name__ == "__main__":
    main()
