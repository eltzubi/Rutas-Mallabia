#!/usr/bin/env python3
"""Generates the Basque *_tail.eu.html / *_head.eu.html from the Spanish ones.

Run it after editing any Spanish text:

    python3 src/i18n/make_eu.py

It applies src/i18n/eu.py's translation tables and REFUSES to write anything
if a translation key no longer appears in the Spanish source -- that is the
signal that a Spanish string changed and its Basque counterpart is now stale.
Fix eu.py, re-run, then run build.py.

The Basque pages are generated, not hand-edited: to change Basque wording,
edit src/i18n/eu.py and re-run this script.
"""
import html
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import eu  # noqa: E402

PAGES = ["dhbide", "mendibilatzetik", "arantzazuaizkorri", "urkiolaanboto", "trabakuaastarlokoatxa", "mallabia", "astabarandiku", "barinagazuzen", "garaimatiena", "gereaiturzuriebike", "gereaiturzuri", "elgetabira", "ugunaotzarreta", "vueltaoiz", "garaiurdaixa", "lekeitio", "trabakua", "iturrizuri", "zenarruza", "argineta", "gerea", "zengotitagane", "oiz", "arietzu", "urko", "sancristobal", "iturreta", "egoarbitza", "urregarai", "kalamua", "mundiokokoba", "iruzubieta", "mendibil", "arteta", "artetaberanoarandono", "goita", "hirutxikiak", "zaldibar", "maguna", "7pago", "7pago16", "barinaga", "muniozguren", "exigente", "potrera", "aixola", "intxorta", "artetaasuntza", "trabakuamallabia", "betzun", "sarrimendi", "longa", "zengotitaosmagain", "axmakuriturrizuri", "amaraune", "astarlokoatxa", "garaimaguna", "sanpedrobidarte", "sancristobaloiz", "axmakurandikoa", "markinabolibar", "baldaburuakarregi", "asuntzabira", "gereaoculta", "sancristobalgaraiandikoa", "zengotitaiturzuri", "santamanazarandikoa", "markinakobau", "mallukitoko", "santaeufemia", "markinaurjauziak", "ahuntzen", "longaurjauziak", "astorkigane", "karabieta", "galdaraminio", "garaigaztelu", "ixuakalamua", "trabakuadeba", "trabakuaondarroa", "askakosantakataline", "garaikanala", "aixolaintxorta", "zengotitamaguna", "zengotitagarai", "lejarreta", "zaldutrail", "preguntas", "agua", "aviso-legal"]
# "aviso-legal" no es una ruta (sin facts/perfil/galeria), pero comparte el
# mismo cascaron de pagina (masthead, back-link, footer, back-home) que las
# rutas -- se mete aqui para heredar esas mismas cadenas compartidas (ROUTE)
# y el swap de href a .eu.html, no porque sea una ruta real.
ROUTE_PAGES = {"dhbide", "mendibilatzetik", "arantzazuaizkorri", "urkiolaanboto", "trabakuaastarlokoatxa", "astabarandiku", "barinagazuzen", "garaimatiena", "gereaiturzuriebike", "gereaiturzuri", "elgetabira", "ugunaotzarreta", "vueltaoiz", "garaiurdaixa", "lekeitio", "trabakua", "iturrizuri", "zenarruza", "argineta", "gerea", "zengotitagane", "oiz", "arietzu", "urko", "sancristobal", "iturreta", "egoarbitza", "urregarai", "kalamua", "mundiokokoba", "iruzubieta", "mendibil", "arteta", "artetaberanoarandono", "goita", "hirutxikiak", "zaldibar", "maguna", "7pago", "7pago16", "barinaga", "muniozguren", "exigente", "potrera", "aixola", "intxorta", "artetaasuntza", "trabakuamallabia", "betzun", "sarrimendi", "longa", "zengotitaosmagain", "axmakuriturrizuri", "amaraune", "astarlokoatxa", "garaimaguna", "sanpedrobidarte", "sancristobaloiz", "axmakurandikoa", "markinabolibar", "baldaburuakarregi", "asuntzabira", "gereaoculta", "sancristobalgaraiandikoa", "zengotitaiturzuri", "santamanazarandikoa", "markinakobau", "mallukitoko", "santaeufemia", "markinaurjauziak", "ahuntzen", "longaurjauziak", "astorkigane", "karabieta", "galdaraminio", "garaigaztelu", "ixuakalamua", "trabakuadeba", "trabakuaondarroa", "askakosantakataline", "garaikanala", "aixolaintxorta", "zengotitamaguna", "zengotitagarai", "lejarreta", "zaldutrail", "preguntas", "agua", "aviso-legal"}

# Esta ficha se redactó ya en los dos idiomas durante su incorporación.
# Hasta migrar sus textos al diccionario granular de eu.py, mantenemos su
# tail EU como fuente explícita para que el generador no lo sobrescriba.
# Vacio: las tres fichas que se mantenian a mano ya tienen sus textos en
# eu.py, asi que todas las paginas en euskera se generan igual.
MANUAL_EU_PAGES = {"lekeitio"}

# es filename -> eu filename, for the cross-language links.
# La portada en castellano es la raiz del sitio, o sea index.html; la de
# euskera se va a index.eu.html como cualquier otra pagina. El conmutador de
# idioma se escribe despues (ver mas abajo) y apunta a index.html, que ya es
# la castellana, asi que build.py no tiene que tocar nada de esto.
EU_OF = {"index.html": "index.eu.html"}
for _p in ROUTE_PAGES:
    EU_OF[f"{_p}.html"] = f"{_p}.eu.html"


# Spanish words that must never survive into a Basque page. Deliberately
# words with no Basque homograph, so a hit is always a real miss.
SPANISH_TELLS = [
    "Distancia", "Desnivel", "Superficie", "Actividad", "Salida", "Circuito",
    "Sendero", "sendero", "Senderismo", "senderismo", "Bici", "Mixta", "Ampliar", "Cerrar",
    "Volver", "Descargar", "ruta", "Ruta", "rutas", "camino", "hacia", "desde",
    "sobre el terreno",
    # "Mapa" no: en euskera se escribe igual, y el boton «Mapa» de la portada
    # lo hacia saltar en la pagina en euskera. «Mapa de la ruta» ya lo caza "ruta".
    "Puerto", "aparcamiento", "aparcar", "cascada", "Cascada", "Fuente",
    "Monasterio", "Ermita", "Dolmen", "Refugio", "Borda abandonada",
    "Altitud", "perfil real", "tema oscuro", "tema claro",
    # Dificultades y filtros: se colaron en las fichas de la portada.
    "Difícil", "Fácil", "Media", "Todos", "Todas",
    # Textos de fotos y de navegación.
    "Foto", "Fotos", "Vista", "Vistas", "Señal", "Corredores", "Navegar",
    "recorrido", "subiendo", "aerogeneradores", "montes", "valle", "entre",
    "sobre", "paseo", "Paseo", "corto", "corta", "accesible", "cualquiera",
    "carretera", "izquierda", "derecha", "privacidad",
    # La tarjeta de trabakuamallabia se publico en castellano en la portada
    # en euskera y paso este control: "Trabakua, Zengotita, Aitzu, Mallabia y
    # Osmagain" no tiene mas palabra castellana que la "y".
    "y",
]


def tables_for(page):
    """(shared, specific) -- shared keys may legitimately be absent from a
    given page; every key in the page's own table must be present."""
    shared = dict(eu.COMMON)
    if page in ROUTE_PAGES:
        shared.update(eu.ROUTE)
    return shared, dict(eu.PAGE_STRINGS[page])


def translate(text, shared, specific, page):
    missing = [k for k in specific if k not in text]
    if missing:
        raise SystemExit(
            f"\n{page}: {len(missing)} translation key(s) no longer found in the Spanish source.\n"
            "The Spanish text changed -- update src/i18n/eu.py to match, then re-run.\n\n"
            + "\n".join(f"  - {k[:110]!r}" for k in missing)
        )
    table = dict(shared)
    table.update(specific)
    # Longest first, so a short key can't eat part of a longer one.
    for k in sorted(table, key=len, reverse=True):
        text = text.replace(k, table[k])
    return text


def check_no_spanish(text, page):
    """Catch anything the tables forgot: strip markup, look for Spanish.

    Checks attribute values (alt, title, data-marker-title...) too -- a
    naive tag-strip would delete them along with the tag and miss exactly
    the kind of string that's easy to forget (a marker tooltip found this
    the hard way: "data-marker-title" survived untranslated once).
    """
    no_script = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", text, flags=re.S)
    # Lo que va en <kbd> es el nombre de un boton del navegador GPS, y ese
    # esta SOLO EN CASTELLANO: «Elegir ruta», «Mis rutas», «Empezar». En la
    # pagina en euskera tiene que seguir diciendo lo que pone el boton, o no
    # se encuentra. No es prosa sin traducir, asi que no se mira aqui.
    no_script = re.sub(r"<kbd[^>]*>.*?</kbd>", " ", no_script, flags=re.S)
    # Y lo que va marcado con lang="es" es castellano A PROPOSITO: lo que
    # dice la voz del navegador, que habla en castellano. Citarlo en la
    # pagina en euskera es lo correcto -y asi lo lee bien un lector de
    # pantalla-, no un descuido de traduccion.
    no_script = re.sub(r'<([a-z]+)[^>]*\blang="es"[^>]*>.*?</\1>', " ", no_script, flags=re.S)
    # Solo los atributos que lee una persona (o un lector de pantalla): mirar
    # tambien href/class/data-* de uso interno llenaba esto de falsos avisos
    # ("data-quick-preset=corto" no es texto, es una clave para el JS).
    attr_values = " ".join(re.findall(
        r'\b(?:alt|title|aria-label|placeholder|summary|content|'
        r'data-marker-title|data-all-[a-z]+|data-approx|data-count-[a-z]+)'
        r'="([^"]*)"', no_script))
    body = re.sub(r"<[^>]+>", " ", no_script) + " " + attr_values
    body = re.sub(r"https?://\S+", " ", body)      # URLs are not prose
    # Sin esto, "Dif&iacute;cil" se escapaba del control por escrito en entidades.
    body = html.unescape(body)
    found = sorted({w for w in SPANISH_TELLS if re.search(r"\b" + re.escape(w) + r"\b", body)})
    if found:
        raise SystemExit(
            f"\n{page}: Spanish text survived into the Basque page: {found}\n"
            "Add the missing string to src/i18n/eu.py and re-run."
        )


def main():
    for page in PAGES:
        # ---- tail ----
        es_path = os.path.join(SRC, f"{page}_tail.html")
        with open(es_path, encoding="utf-8") as f:
            es = f.read()

        eu_path = os.path.join(SRC, f"{page}_tail.eu.html")
        if page in MANUAL_EU_PAGES:
            if not os.path.exists(eu_path):
                raise SystemExit(f"\n{page}: missing hand-maintained Basque tail: {eu_path}")
            with open(eu_path, encoding="utf-8") as f:
                out = f.read()
            check_no_spanish(out, page)
            print(f"kept {os.path.relpath(eu_path, SRC)} (hand-maintained)")
        else:
            shared, specific = tables_for(page)
            out = translate(es, shared, specific, page)

            # Order matters: retarget ordinary navigation first, THEN flip the
            # language switch. Doing it the other way round turns the switch's
            # freshly-written href="index.html" straight back into the Basque one.
            for es_file, eu_file in EU_OF.items():
                out = out.replace(f'href="{es_file}"', f'href="{eu_file}"')

            # El selector muestra los dos idiomas: el de la pagina en claro y el
            # otro como enlace. Al pasar a euskera se intercambian los papeles.
            out = re.sub(
                r'<span class="lang-switch">'
                r'<a href="([\w.-]+)\.eu\.html" hreflang="eu" lang="eu" title="Euskaraz">'
                r'<span class="lang-larga">Euskara</span><span class="lang-corta">EU</span></a>'
                r'<span class="lang-sep" aria-hidden="true">/</span>'
                r'<span class="lang-on" lang="es">'
                r'<span class="lang-larga">Castellano</span><span class="lang-corta">ES</span></span>'
                r'</span>',
                r'<span class="lang-switch">'
                r'<span class="lang-on" lang="eu">'
                r'<span class="lang-larga">Euskara</span><span class="lang-corta">EU</span></span>'
                r'<span class="lang-sep" aria-hidden="true">/</span>'
                r'<a href="\1.html" hreflang="es" lang="es" title="En castellano">'
                r'<span class="lang-larga">Castellano</span><span class="lang-corta">ES</span></a>'
                r'</span>',
                out,
            )

            check_no_spanish(out, page)

            with open(eu_path, "w", encoding="utf-8") as f:
                f.write(out)
            print(f"wrote {os.path.relpath(eu_path, SRC)}")

        # ---- head ----
        with open(os.path.join(SRC, f"{page}_head.html"), encoding="utf-8") as f:
            head = f.read()
        if page not in eu.DESCRIPTIONS:
            raise SystemExit(f"\n{page}: missing eu.DESCRIPTIONS entry for the meta description.")
        es_title_match = re.search(r"<title>(.*?)</title>", head)
        es_title = es_title_match.group(1)
        es_desc_match = re.search(r'<meta name="description" content="(.*?)">', head)
        es_desc = es_desc_match.group(1)
        eu_title = eu.TITLES[page]
        eu_desc = eu.DESCRIPTIONS[page]

        head = head.replace('<html lang="es">', '<html lang="eu">')
        head = head.replace(f"<title>{es_title}</title>", f"<title>{eu_title}</title>")
        head = head.replace(
            f'<meta name="description" content="{es_desc}">',
            f'<meta name="description" content="{eu_desc}">',
        )
        head = head.replace(f'<meta property="og:title" content="{es_title}">',
                             f'<meta property="og:title" content="{eu_title}">')
        # Alguna pagina (la portada) lleva un og:title propio, distinto del
        # <title>: sin esto se quedaba en castellano al compartir el enlace.
        head = re.sub(r'<meta property="og:title" content="[^"]*">',
                      f'<meta property="og:title" content="{eu_title}">', head)
        head = head.replace(f'<meta property="og:description" content="{es_desc}">',
                             f'<meta property="og:description" content="{eu_desc}">')
        head = head.replace('<meta property="og:locale" content="es_ES">',
                             '<meta property="og:locale" content="eu_ES">')
        # Las etiquetas hreflang se quedan intactas: dicen cual es la version en
        # cada idioma y son las MISMAS en las dos paginas. Si entraran en el
        # cambio de abajo, la linea del castellano acabaria apuntando a la
        # pagina en euskera y Google se encontraria las dos versiones diciendo
        # ser la castellana. Se apartan, se hace el cambio y se devuelven.
        alternos = re.findall(r'<link rel="alternate"[^>]*>', head)
        head = re.sub(r'<link rel="alternate"[^>]*>', '\x00ALT\x00', head)
        for es_file, eu_file in EU_OF.items():
            head = head.replace(f'"https://trabakutik.com/{es_file}"',
                                 f'"https://trabakutik.com/{eu_file}"')
        for alterno in alternos:
            head = head.replace('\x00ALT\x00', alterno, 1)
        # La portada en euskera es justo la raiz, asi que su canonical/og:url/
        # JSON-LD se quedan tal cual estan en la fuente ("https://trabakutik.com/").
        # El que se mueve es el castellano, y de eso se encarga build.py al
        # escribir la salida ES (retarget_home_links).

        # JSON-LD strings are unescaped (real UTF-8, not &ntilde; entities) --
        # swap the plain-text forms too, so the structured data matches the
        # visible page instead of staying in Spanish.
        head = head.replace(f'"name": "{html.unescape(es_title)}"',
                             f'"name": "{html.unescape(eu_title)}"')
        head = head.replace(f'"description": "{html.unescape(es_desc)}"',
                             f'"description": "{html.unescape(eu_desc)}"')

        # Same JSON-LD gap for the "difficulty" additionalProperty: it's a
        # plain-text value the loop above never touches, so it stayed in
        # Spanish on every route page's Basque version.
        for es_diff, eu_diff in (("Fácil", "Erraza"), ("Media", "Ertaina"), ("Difícil", "Zaila")):
            head = head.replace(f'"name": "difficulty", "value": "{es_diff}"',
                                 f'"name": "difficulty", "value": "{eu_diff}"')

        with open(os.path.join(SRC, f"{page}_head.eu.html"), "w", encoding="utf-8") as f:
            f.write(head)
        print(f"wrote {page}_head.eu.html")


if __name__ == "__main__":
    main()
