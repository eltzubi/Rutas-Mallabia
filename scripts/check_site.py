#!/usr/bin/env python3
"""Read-only regression checks. Run after make_eu.py and build.py; stdlib only."""
import hashlib
import json
import math
import os
import re
from html.parser import HTMLParser
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parents[1]
VOID = set('area base br col embed hr img input link meta param source track wbr'.split())

# Margenes de las comprobaciones contra el GPX. La distancia sale del track con
# una precision de metros, asi que basta un 1% (hoy el peor caso es 0,7%). Las
# altitudes minima y maxima son un solo punto del track, no una suma, asi que no
# acumulan el ruido del GPS: 8 m cubre las diferencias de redondeo entre fuentes
# (hoy el peor caso son 6 m).
#
# El DESNIVEL ACUMULADO no se comprueba a proposito: sumar los repechos del GPX
# en crudo se va hasta un 43% de la cifra de la ficha, y ni suavizando baja del
# 9% de media. Las fichas lo toman de la fuente de la ruta (Wikiloc, la
# organizacion de la carrera), y la propia ficha lo advierte. Una comprobacion
# asi solo daria falsas alarmas.
TOLERANCIA_KM_PCT = 1.0
TOLERANCIA_ALTITUD_M = 8.0

_FACT = r'<span class="v">{}</span><span class="k">{}</span>'
_CIFRA = r'([\d.,]+)'


def numero(texto):
    """'1.020,5' -> 1020.5 (miles con punto, decimales con coma)."""
    return float(texto.replace('.', '').replace(',', '.'))


def haversine(lat1, lon1, lat2, lon2):
    radio = 6371000.0
    f1, f2 = math.radians(lat1), math.radians(lat2)
    a = (math.sin(math.radians(lat2 - lat1) / 2) ** 2
         + math.cos(f1) * math.cos(f2) * math.sin(math.radians(lon2 - lon1) / 2) ** 2)
    return 2 * radio * math.asin(math.sqrt(a))


def datos_gpx(ruta):
    """(km totales, altitud minima, altitud maxima) del track real."""
    puntos = [(float(p.attrib['lat']), float(p.attrib['lon']), float(p.find('{*}ele').text))
              for p in ET.parse(ruta).findall('.//{*}trkpt')]
    metros = sum(haversine(a[0], a[1], b[0], b[1]) for a, b in zip(puntos, puntos[1:]))
    alturas = [e for _, _, e in puntos]
    return metros / 1000, min(alturas), max(alturas)


def body_copy(texto):
    """El cuerpo de la ficha, sin el mapa ni lo que viene detras."""
    inicio = texto.find('<div class="body-copy">')
    if inicio < 0:
        return ''
    resto = texto[inicio:]
    fin = resto.find('<section class="map-section"')
    return resto[:fin] if fin > 0 else resto


class Document(HTMLParser):
    def __init__(self, text):
        super().__init__(convert_charrefs=True)
        self.root = {'tag': 'document', 'attrs': {}, 'children': []}
        self.stack = [self.root]
        self.nodes = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        node = {'tag': tag, 'attrs': dict(attrs), 'children': []}
        self.stack[-1]['children'].append(node)
        self.nodes.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i]['tag'] == tag:
                del self.stack[i:]
                break

    def handle_data(self, text):
        self.stack[-1]['children'].append(text)


def text(node):
    return node if isinstance(node, str) else ''.join(text(c) for c in node['children'])


# Las paginas que no son fichas de ruta: no tienen GPX, ni perfil, ni
# formulario de incidencias, ni tarjeta en la portada.
NO_RUTA = ('mallabia', 'preguntas', 'agua', 'aviso-legal')

# GitHub Pages no publica un sitio de mas de 1 GB. Con 900 MB avisa con tiempo
# (27 dic 2026: 0,43 GB, con las fotos grandes ya en trabakutik-fotos). Las copias
# -800.jpg se quedan: lo decidio el autor ese dia (las usa ademas Google Imagenes).
LIMITE_PAGES_MB = 1024
ALARMA_PAGES_MB = 900


def tamano_publicado(root=ROOT):
    """Bytes de lo que publica GitHub Pages: los ficheros de git menos lo que
    Jekyll deja fuera (lo que empieza por . o _, y el exclude de _config.yml)."""
    import fnmatch
    import subprocess
    excluir = []
    config = root / '_config.yml'
    if config.is_file():
        dentro = False
        for linea in config.read_text().splitlines():
            if re.match(r'exclude\s*:', linea):
                dentro = True
            elif dentro and re.match(r'\s+-\s+', linea):
                excluir.append(linea.split('-', 1)[1].strip().strip('"\'').rstrip('/'))
            elif dentro and linea.strip() and not linea.lstrip().startswith('#'):
                dentro = False
    try:
        salida = subprocess.run(['git', '-C', str(root), 'ls-files', '-z'],
                                capture_output=True, check=True).stdout
        rutas = [r for r in salida.decode('utf-8', 'replace').split('\0') if r]
    except (OSError, subprocess.CalledProcessError):
        return None
    total = 0
    for ruta in rutas:
        partes = ruta.split('/')
        if any(p.startswith(('.', '_')) for p in partes):
            continue
        if any(fnmatch.fnmatch(ruta, e) or ruta.startswith(e + '/') for e in excluir):
            continue
        fichero = root / ruta
        if fichero.is_file():
            total += fichero.stat().st_size
    return total


def main():
    if len(sys.argv) == 3 and sys.argv[1] == '--fixture':
        print(json.dumps(Document((ROOT / sys.argv[2]).read_text()).root))
        return
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(ROOT / 'src'))
    import build
    checks = 0
    avisos = []

    def require(condition, message):
        nonlocal checks
        checks += 1
        if not condition:
            raise AssertionError(message)

    for lang, (_, suffix) in build.LANGS.items():
        for page in build.PAGES:
            filename = build.out_name(page, lang)
            document = Document((ROOT / filename).read_text())
            nodes = document.nodes
            if page not in ('aviso-legal', 'preguntas'):   # las dos paginas sin mapa
                require(any('leaflet.css' in n['attrs'].get('href', '') for n in nodes),
                        f'{filename}: missing Leaflet stylesheet')
            theme = next(n for n in nodes if n['attrs'].get('id') == 'themeToggle')
            require(all(theme['attrs'].get(k) for k in ('data-label-light', 'data-label-dark')),
                    f'{filename}: missing theme translations')
            require(theme['attrs']['data-label-dark'] ==
                    ('Aldatu gai ilunera' if lang == 'eu' else 'Cambiar a tema oscuro'), filename)
            if page not in NO_RUTA:
                form = next(n for n in nodes if n['attrs'].get('id') == 'reportForm')
                require(all(form['attrs'].get('data-' + k) for k in ['sending', 'success', 'error', 'subject-prefix']),
                        f'{filename}: missing report translations')
                section = next(n for n in nodes if 'map-section' in n['attrs'].get('class', '').split())
                def walk(n):
                    if isinstance(n, dict):
                        yield n
                        for c in n['children']:
                            yield from walk(c)
                # El renglon del agua («Agua»/«Ura», gota azul) vive en la misma
                # lista pero no es un punto numerado: lo pone add_agua_a_la_leyenda
                # en src/build.py y no le corresponde ningun waypoint.
                def _es_punto(n):
                    if 'elev-legend-item' not in n['attrs'].get('class', '').split():
                        return False
                    return not any('gota' in c['attrs'].get('class', '').split()
                                   for c in n['children'] if isinstance(c, dict))
                names = [n for n in walk(section) if _es_punto(n)]
                data = json.loads((ROOT / 'data' / f'{page}.json').read_text())
                require(len(names) == len(data.get('waypoints', [])), f'{filename}: waypoint/legend mismatch')
            elif page == 'mallabia':
                cards = [n for n in nodes
                         if n['attrs'].get('class', '').split(' ')[0] == 'route-card']
                # PAGES lleva la portada y las paginas que no son rutas (aviso-legal),
                # y ninguna de las dos tiene tarjeta.
                rutas = [p for p in build.PAGES if p not in NO_RUTA]
                require(len(cards) == len(rutas), f'{filename}: missing card')
                def descendants(node):
                    for child in node['children']:
                        if isinstance(child, dict):
                            yield child
                            yield from descendants(child)
                for card in cards:
                    chart = next((n for n in descendants(card)
                                  if 'route-card-chart' in n['attrs'].get('class', '').split()), None)
                    require(chart is not None,
                            f"{filename}: falta el perfil en la tarjeta {card['attrs'].get('href')}")
                    require(any(n['tag'] == 'path' and len(n['attrs'].get('d', '')) > 200
                                for n in descendants(chart)),
                            f"{filename}: perfil vacio en {card['attrs'].get('href')}")

                for slug in ('muniozguren', 'iruzubieta'):
                    card = next(n for n in cards if n['attrs'].get('href') == slug + suffix + '.html')
                    require(set(card['attrs']['data-activity'].split(',')) == {'bici', 'senderismo'}, slug)
                total = next(n for n in nodes if 'data-route-totals' in n['attrs'])
                km = round(sum(float(n['attrs']['data-distance-km']) for n in cards))
                gain = sum(int(n['attrs']['data-desnivel-m']) for n in cards)
                expected = f'{len(cards)} {"ibilbide" if lang == "eu" else "rutas"} · {km:,} km · {gain:,} m+'.replace(',', '.')
                require(text(total) == expected, f'{filename}: stale totals')

    # --- las cifras de la ficha contra el track real -----------------------
    # Aqui es donde se habria visto sola la tanda de rutas que daban mas
    # kilometros que su GPX, en vez de descubrirla leyendo fichas a mano.
    for page in build.PAGES:
        if page in NO_RUTA:
            continue
        gpx = ROOT / 'src' / f'{page}.gpx'
        require(gpx.exists(), f'{page}: falta su GPX')
        # El marcador de salida debe llevar {"at":[lat, lon],"color":"..."}.
        # Si se guarda como una lista [lat, lon], Leaflet intenta acceder a
        # marker.at (undefined), deja el mapa en blanco e impide bajar el perfil.
        map_data = json.loads((ROOT / 'data' / f'{page}.json').read_text())
        marker = map_data.get('marker')
        if marker is not None:
            require(isinstance(marker, dict) and isinstance(marker.get('at'), list)
                    and len(marker['at']) == 2
                    and all(isinstance(v, (int, float)) and math.isfinite(v)
                            for v in marker['at']),
                    f'{page}: marcador de salida invalido en data/{page}.json')
        km_real, alt_min, alt_max = datos_gpx(gpx)
        html = (ROOT / f'{page}.html').read_text()

        ficha = re.search(_FACT.format(_CIFRA + r'\s*km', 'Distancia'), html)
        require(ficha is not None, f'{page}.html: no encuentro la distancia')
        km_ficha = numero(ficha.group(1))
        desvio = abs(km_ficha - km_real) / km_real * 100
        require(desvio <= TOLERANCIA_KM_PCT,
                f'{page}.html: distancia {km_ficha} km, el GPX da {km_real:.2f} km ({desvio:.1f}%)')

        for etiqueta, real in (('Altitud m&iacute;n.', alt_min), ('Altitud m&aacute;x.', alt_max)):
            m = re.search(_FACT.format(_CIFRA + r'\s*m', re.escape(etiqueta)), html)
            if m is None:
                continue          # no todas las fichas llevan las dos altitudes
            require(abs(numero(m.group(1)) - real) <= TOLERANCIA_ALTITUD_M,
                    f'{page}.html: {etiqueta} {m.group(1)} m, el GPX da {real:.0f} m')

    # --- castellano y euskera, el mismo cuerpo -----------------------------
    # La ficha en euskera se genera de la castellana, asi que el markup tiene
    # que salir igual. Un <a> o un <picture> de menos significa que una clave de
    # eu.py se ha comido una referencia a otra ruta o una imagen responsive
    # (a ahuntzen le faltaban las seis). Las NEGRITAS no se comparan: el autor
    # marca a veces un nombre distinto en cada idioma, y es decision suya.
    for page in build.PAGES:
        if page in NO_RUTA:
            continue
        es = (ROOT / f'{page}.html').read_text()
        eu_html = (ROOT / f'{page}.eu.html').read_text()
        for etiqueta in ('a', 'picture'):
            patron = rf'<{etiqueta}\b'
            require(len(re.findall(patron, body_copy(es))) ==
                    len(re.findall(patron, body_copy(eu_html))),
                    f'{page}: el cuerpo en euskera no lleva los mismos <{etiqueta}>')
        require(len(re.findall(r'<picture\b', es)) == len(re.findall(r'<picture\b', eu_html)),
                f'{page}: numero de <picture> distinto entre idiomas')
        require('<picture' in es, f'{page}.html: ninguna imagen responsive')

    # --- cada <picture> con su respaldo en JPEG ---------------------------
    # El <img> de dentro de un <picture> es lo UNICO que ve un navegador que
    # no entienda WebP: si tambien apunta a un .webp, esa foto no se ve. Paso
    # con las 25 de lekeitio y con siete de sancristobalgaraiandikoa, que
    # entraron sin su JPEG original y por eso make_wide_variants.py no les
    # llego a escribir el -800.jpg (ahora admite tambien originales .webp).
    for page in build.PAGES:
        for lang in ('es', 'eu'):
            fichero = build.out_name(page, lang)
            yo = (ROOT / fichero).read_text()
            for bloque in re.findall(r'<picture\b.*?</picture>', yo, re.S):
                m = re.search(r'<img[^>]+src="([^"]+)"', bloque)
                if not m:
                    continue
                require(m.group(1).split('?')[0].lower().endswith(('.jpg', '.jpeg')),
                        f'{fichero}: el respaldo de un <picture> es {m.group(1)}, '
                        f'y un navegador sin WebP no veria esa foto')

    # --- nada de terceros en el HTML --------------------------------------
    # Las tipografias y Leaflet se sirven desde aqui. Lo unico que sale fuera
    # son los tiles del mapa, y los pide el JS, no el HTML. Si algun dia se
    # cuela un <script>/<link> a un CDN, se ve aqui: seria un tercero mirando
    # la IP de cada visitante y un punto mas por el que el sitio puede caerse.
    for lang in build.LANGS:
        for page in build.PAGES:
            nombre = build.out_name(page, lang)
            pagina = (ROOT / nombre).read_text()
            # Solo las etiquetas que traen codigo o conexiones. Un canonical o un
            # hreflang apuntan al propio dominio en absoluto, y eso esta bien.
            for etiqueta in re.findall(r'<script\b[^>]*\bsrc="[^"]*"[^>]*>', pagina) + \
                    re.findall(r'<link\b[^>]*rel="(?:stylesheet|preconnect|preload|prefetch|dns-prefetch)"[^>]*>', pagina):
                url = re.search(r'(?:src|href)="(?:https?:)?//([^/"]+)', etiqueta)
                require(url is None, f'{nombre}: carga {url.group(1) if url else ""} desde fuera')

    # --- service worker y manifest ----------------------------------------
    # Un service worker es pegajoso: si se publica uno que apunta a ficheros que
    # no existen, install() falla y se queda sin instalar en todos los
    # navegadores. Por eso se comprueba que todo lo que precachea esta de verdad
    # en el sitio, y con el ?v= que llevan las paginas de hoy.
    sw = (ROOT / 'sw.js').read_text()
    concha = json.loads(re.search(r'const CONCHA = (\[[\s\S]*?\n\]);', sw).group(1))
    require(bool(concha), 'sw.js: la lista de precacheo esta vacia')
    # Las referencias con ?v= de todo el sitio: route.css solo aparece en las
    # fichas y home.css solo en la portada, asi que hay que mirarlas todas.
    referencias = set()
    for lang in build.LANGS:
        for page in build.PAGES:
            referencias.update(re.findall(
                r'(?:href|src)="([^"]+\?v=[0-9a-f]+)"',
                (ROOT / build.out_name(page, lang)).read_text()))
    for recurso in concha:
        fichero, _, version = recurso.partition('?v=')
        require((ROOT / fichero).exists(), f'sw.js precachea {fichero}, que no existe')
        if version:
            require(recurso in referencias,
                    f'sw.js precachea {recurso}, pero ninguna pagina pide esa version')
    require('offline.html' in concha, 'sw.js: la pagina de sin-conexion no se precachea')
    for nombre in ('manifest.webmanifest', 'manifest.es.webmanifest'):
        datos = json.loads((ROOT / nombre).read_text())
        for icono in datos['icons']:
            require((ROOT / icono['src']).exists(), f'{nombre}: falta {icono["src"]}')
        require(datos['start_url'] in ('/', '/index.eu.html'), f'{nombre}: start_url raro')
    for lang, (_, suffix) in build.LANGS.items():
        esperado = 'manifest.webmanifest' if lang == 'eu' else 'manifest.es.webmanifest'
        pagina = (ROOT / build.out_name('arteta', lang)).read_text()
        require(f'<link rel="manifest" href="{esperado}">' in pagina,
                f'arteta [{lang}]: manifest que no corresponde a su idioma')
        require('<meta name="theme-color"' in pagina, f'arteta [{lang}]: sin theme-color')

    # Los botones de la fila de descargas llevan icono. Seis fichas se
    # publicaron sin el (ahuntzen sin ninguno de los tres, y otras cinco sin el
    # del aviso) y nadie lo vio hasta que la etiqueta se quedo corta y el hueco
    # canto. Es justo el tipo de diferencia que no se nota mirando una pagina:
    # hay que mirarlas las 57 a la vez.
    for lang in build.LANGS:
        for page in build.PAGES:
            html_pagina = (ROOT / build.out_name(page, lang)).read_text()
            for fila in re.findall(r'<div class="wikiloc-row">(.*?)</div>', html_pagina, re.S):
                for boton in re.findall(
                        r'<(?:a|button)\b[^>]*class="wikiloc-link[^"]*"[^>]*>(.*?)</(?:a|button)>',
                        fila, re.S):
                    require('<svg' in boton,
                            f'{build.out_name(page, lang)}: botón sin icono en la fila de '
                            f'descargas ({" ".join(boton.split())[:40]})')

    # Cada foto que pide una pagina tiene que existir Y estar publicada. Desde
    # que los originales de 1600 px viven en img/orig/, fuera del sitio (ver
    # _config.yml), una referencia olvidada a img/<foto>.jpg no daria error en
    # local -- el fichero esta ahi -- y seria un hueco en la web de verdad.
    sin_publicar = [linea.strip()[2:] for linea in
                    (ROOT / '_config.yml').read_text().splitlines()
                    if linea.strip().startswith('- ')]
    for lang in build.LANGS:
        for page in build.PAGES:
            html = (ROOT / build.out_name(page, lang)).read_text()
            fotos = set(re.findall(r'(?:src|data-lightbox-src)="((?:' + re.escape(build.FOTOS_URL)
                                   + r')?img/[^"]+)"', html))
            for trozo in re.findall(r'srcset="([^"]+)"', html):
                fotos.update(t.strip().split()[0] for t in trozo.split(',') if t.strip())
            fotos = {f.split('?')[0] for f in fotos}   # algunas llevan ?v=
            for foto in sorted(fotos):
                if foto.startswith(build.FOTOS_URL):
                    require(foto[len(build.FOTOS_URL + 'img/'):] in build.FOTOS_FUERA,
                            f'{build.out_name(page, lang)}: {foto} no esta en scripts/fotos-fuera.json')
                    continue
                require((ROOT / foto).exists(),
                        f'{build.out_name(page, lang)}: falta {foto}')
                require(not any(foto.startswith(x + '/') for x in sin_publicar),
                        f'{build.out_name(page, lang)}: {foto} no se publica')

    # Las grandes viven en trabakutik-fotos: que esten alli, y que sean las mismas.
    apuntadas = json.loads((ROOT / 'scripts/fotos-fuera.json').read_text())
    dobles = [n for n in apuntadas if (ROOT / 'img' / n).exists()]
    if dobles:
        avisos.append(f'{len(dobles)} fotos estan en img/ y en trabakutik-fotos '
                      f'({dobles[0]}...): scripts/saca_fotos.py --quita')
    otro = Path(os.environ.get('TRABAKUTIK_FOTOS') or ROOT.parent / 'trabakutik-fotos')
    if (otro / 'img').is_dir():
        for nombre, huella in apuntadas.items():
            foto = otro / 'img' / nombre
            require(foto.is_file() and hashlib.sha256(foto.read_bytes()).hexdigest() == huella,
                    f'trabakutik-fotos: {nombre} falta o no es la apuntada (scripts/saca_fotos.py)')
    else:
        avisos.append('NO se han comprobado las fotos grandes: no encuentro el repositorio '
                      'trabakutik-fotos al lado de este (o TRABAKUTIK_FOTOS=<ruta>).')

    # --- agua.html: la lista contra sus datos -----------------------------
    # La lista la escribe el build desde data/fuentes.json, y el mapa la lee de
    # la propia lista. Si la pagina se quedara sin ella (una marca renombrada,
    # por ejemplo) el mapa saldria vacio sin que fallara nada.
    fuentes = json.loads((ROOT / 'data/fuentes.json').read_text())['fuentes']
    require(bool(fuentes), 'data/fuentes.json esta vacio')
    for lang, (_, suffix) in build.LANGS.items():
        pagina = (ROOT / build.out_name('agua', lang)).read_text()
        require(pagina.count('class="agua-item"') == len(fuentes),
                f'agua [{lang}]: la lista no tiene las {len(fuentes)} fuentes')
        for fuente in fuentes:
            require(f'data-lat="{fuente["lat"]}"' in pagina,
                    f'agua [{lang}]: falta la coordenada de {fuente["id"]}')
            for ruta in fuente[lang]['rutas']:
                destino = ruta['href'][:-len('.html')] + suffix + '.html'
                require((ROOT / destino).exists(),
                        f'agua [{lang}]: {fuente["id"]} enlaza {destino}, que no existe')
                require(f'>{ruta["nombre"]}</a>' in pagina,
                        f'agua [{lang}]: {fuente["id"]} sin el nombre de {destino}')

    # --- nada publicado pasa por el domicilio del autor --------------------
    # Un GPX grabado saliendo de casa dice donde vive quien lo grabo. En
    # agosto de 2026 se limpiaron de golpe las rutas que habia entonces, pero
    # aquello fue una limpieza puntual y no una regla: las que entraron
    # despues volvieron a traer el arranque real y nadie lo vio en meses.
    # Esto lo convierte en una comprobacion, y mira LOS CUATRO SITIOS por los
    # que ese dato sale publicado, no solo el GPX.
    #
    # El punto vive en scripts/.punto-privado.json, excluido de git porque
    # este repositorio es publico. Sin el, esta comprobacion se salta sola.
    punto = ROOT / 'scripts' / '.punto-privado.json'
    if punto.exists():
        cfg = json.loads(punto.read_text())
        casa = (cfg['lat'], cfg['lon'])
        tope = float(cfg['margen_paso_m'])       # pasar por delante
        extremo = float(cfg['margen_extremo_m'])  # empezar o acabar ahi

        def metros(a, b):
            r = 6371000.0
            p1, p2 = math.radians(a[0]), math.radians(b[0])
            dp = math.radians(b[0] - a[0]); dl = math.radians(b[1] - a[1])
            return 2 * r * math.asin(math.sqrt(
                math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))

        def mas_cerca(puntos):
            return min((metros(casa, q) for q in puntos), default=1e9)

        for gpx in sorted((ROOT / 'src').glob('*.gpx')):
            ps = [(float(p.attrib['lat']), float(p.attrib['lon']))
                  for p in ET.parse(gpx).findall('.//{*}trkpt')]
            d = mas_cerca(ps)
            require(d >= tope, f'{gpx.name}: pasa a {d:.0f} m del domicilio (minimo {tope:.0f} m)')
            for cual, q in (('empieza', ps[0]), ('acaba', ps[-1])):
                d = mas_cerca([q])
                require(d >= extremo, f'{gpx.name}: {cual} a {d:.0f} m del '
                                      f'domicilio (minimo {extremo:.0f} m)')
            kml = gpx.with_suffix('.kml')
            co = ET.parse(kml).find('.//{*}coordinates').text.split()
            d = mas_cerca([(float(c.split(',')[1]), float(c.split(',')[0])) for c in co])
            require(d >= tope, f'{kml.name}: pasa a {d:.0f} m del domicilio')

        for datos in sorted((ROOT / 'data').glob('*.json')):
            if datos.name == 'fuentes.json':
                continue
            crudo = json.loads(datos.read_text())
            for pista in crudo.get('tracks', []):
                d = mas_cerca([(q[0], q[1]) for q in pista.get('points', [])])
                require(d >= tope, f'data/{datos.name}: pasa a {d:.0f} m del domicilio')
            # El pin de salida y los puntos numerados tambien se dibujan en el
            # mapa, y el pin es el que mas canta: senala el sitio exacto. Siete
            # rutas lo tenian clavado en la casa aunque su track ya no pasara.
            pin = (crudo.get('marker') or {}).get('at')
            if pin:
                d = mas_cerca([(pin[0], pin[1])])
                require(d >= extremo,
                        f'data/{datos.name}: el pin de salida esta a {d:.0f} m '
                        f'del domicilio (minimo {extremo:.0f} m)')
            for wp in crudo.get('waypoints', []):
                d = mas_cerca([(wp[0], wp[1])])
                require(d >= tope, f'data/{datos.name}: un punto numerado esta a {d:.0f} m')

        # Lo que se ve en el mapa no son los puntos, son las RECTAS entre
        # punto y punto. Mirar solo los puntos daba verde mientras el dibujo
        # cortaba la curva y entraba por el camino particular. Asi que cerca
        # del domicilio se comprueban los TRAMOS: que ninguno se separe de la
        # BI-633 (la de galdaramino, que el autor dio por buena) y que no haya
        # rectas largas, que son las que se inventan trazado.
        aviso = float(cfg['aviso_m'])
        fuera_max = float(cfg['fuera_max_m'])
        recta_max = float(cfg['recta_max_m'])
        kcos = math.cos(math.radians(casa[0]))

        def plano(q):
            return ((q[1] - casa[1]) * 111320 * kcos, (q[0] - casa[0]) * 110540)

        def a_la_recta(q, a, b):
            qx, qy = plano(q); ax, ay = plano(a); bx, by = plano(b)
            dx, dy = bx - ax, by - ay
            L = dx * dx + dy * dy
            s = 0.0 if L == 0 else max(0.0, min(1.0, ((qx - ax) * dx + (qy - ay) * dy) / L))
            return math.hypot(qx - ax - s * dx, qy - ay - s * dy)

        general = [(float(p.attrib['lat']), float(p.attrib['lon']))
                   for p in ET.parse(ROOT / 'src/galdaraminio.gpx').findall('.//{*}trkpt')]
        general = [q for q in general if metros(q, casa) < 900]

        def de_la_general(q):
            return min(a_la_recta(q, general[i], general[i + 1])
                       for i in range(len(general) - 1))

        def tramos(nombre, ps, tope_recta):
            for i in range(1, len(ps)):
                a, b = ps[i - 1], ps[i]
                medio = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                if min(metros(a, casa), metros(b, casa), metros(medio, casa)) > aviso:
                    continue
                largo = metros(a, b)
                if tope_recta is not None:
                    require(largo <= tope_recta,
                            f'{nombre}: una recta de {largo:.0f} m junto al '
                            f'domicilio; el dibujo se inventa por donde pasa')
                n = max(2, int(largo // 3))
                for k in range(n + 1):
                    q = (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)
                    if metros(q, casa) > aviso:
                        continue
                    d = de_la_general(q)
                    require(d <= fuera_max,
                            f'{nombre}: junto al domicilio se separa {d:.0f} m '
                            f'de la BI-633; ahi esta el camino particular')

        for gpx in sorted((ROOT / 'src').glob('*.gpx')):
            ps = [(float(p.attrib['lat']), float(p.attrib['lon']))
                  for p in ET.parse(gpx).findall('.//{*}trkpt')]
            tramos(gpx.name, ps, recta_max)

        # Y lo mismo sobre data/*.json, que es lo que el mapa dibuja de verdad.
        # El GPX puede estar impecable y el dibujo no: make_map_data.py
        # simplifica con Douglas-Peucker y ahi se pierden puntos. Se le deja
        # No se le mide el largo de las rectas: la simplificacion une puntos a
        # proposito y en una recta de verdad eso esta bien. Lo que importa es
        # que lo dibujado no se separe de la general, y eso si se mide -- fue
        # lo que delato el hueco de 316 m de la grabacion de axmakurandikoa,
        # que el mapa cruzaba con una recta a 18 m de la carretera.
        for datos in sorted((ROOT / 'data').glob('*.json')):
            if datos.name == 'fuentes.json':
                continue
            crudo = json.loads(datos.read_text())
            for n, pista in enumerate(crudo.get('tracks', [])):
                tramos(f'data/{datos.name}', [(q[0], q[1]) for q in pista.get('points', [])],
                       None)

        with zipfile.ZipFile(ROOT / 'src/todas-las-rutas.zip') as z:
            for nombre in z.namelist():
                ps = [(float(p.attrib['lat']), float(p.attrib['lon']))
                      for p in ET.fromstring(z.read(nombre)).findall('.//{*}trkpt')]
                d = mas_cerca(ps)
                require(d >= tope, f'ZIP/{nombre}: pasa a {d:.0f} m del domicilio')
    else:
        # Y si no esta, QUE SE SEPA. Antes se saltaba en silencio: las 14.023
        # comprobaciones salian correctas sin haber mirado el domicilio ni una
        # vez, que es la unica instruccion permanente del autor sobre los
        # tracks. Un aviso no puede tumbar el build -- sin el fichero no hay
        # nada que comprobar y en GitHub Actions tampoco va a estar -- pero
        # callarse hacia creer que estaba comprobado.
        avisos.append(
            'NO se ha comprobado que ningun track pase por el domicilio: '
            'falta scripts/.punto-privado.json (excluido de git a proposito). '
            'Esta comprobacion solo corre en la maquina que lo tenga.')

    # --- la foto de vista previa existe y se publica -----------------------
    # El og:image es la foto que sale al compartir la pagina en WhatsApp o en
    # Twitter, y tiene que ser una URL de verdad: la declaran con el original
    # de 1600 px, que vive unas veces en img/ y otras en img/orig/, y img/orig
    # no se publica. ahuntzen y galdaraminio apuntaban ahi y compartian sin
    # foto. Las comprobaciones de src/srcset no lo miraban: no es ni una cosa
    # ni la otra, es un content= de una etiqueta <meta>.
    for pagina in sorted(ROOT.glob('*.html')):
        texto = pagina.read_text(encoding='utf-8')
        for prop, url in re.findall(
                r'(?:property|name)="((?:og|twitter):image)" content="([^"]+)"', texto):
            camino = url.split('?')[0]
            camino = camino.replace('https://trabakutik.com/', '')
            require(not camino.startswith('http'),
                    f'{pagina.name}: {prop} apunta fuera del sitio: {url[:60]}')
            destino = ROOT / camino
            require(destino.exists(),
                    f'{pagina.name}: {prop} apunta a {camino}, que no existe')
            require(not camino.startswith('img/orig/'),
                    f'{pagina.name}: {prop} apunta a {camino}, que no se publica '
                    f'(img/orig esta excluido en _config.yml)')

    # --- las capas del mapa, iguales en los dos ficheros -------------------
    # js/agua.js lleva su propia copia de las tres capas de teselas porque
    # js/map.js son 1.100 lineas atadas a los tracks y partirlo para compartir
    # treinta era arriesgar las 118 fichas por una pagina. La copia solo vale
    # si no se queda atras: si manana se cambia una URL en uno de los dos, esto
    # lo dice.
    mapa_js = (ROOT / 'src/js/map.js').read_text()
    agua_js = (ROOT / 'src/js/agua.js').read_text()
    plantillas = re.findall(r"L\.tileLayer\('([^']+)'", mapa_js)
    require(len(plantillas) == 6, f'map.js: esperaba 6 capas (4 de fondo + los dos juegos de rotulos del satelite), encuentro {len(plantillas)}')
    for plantilla in plantillas:
        require(plantilla in agua_js,
                f'js/agua.js no tiene la capa de map.js: {plantilla[:60]}')

    catalogo = json.loads((ROOT / 'data/rutas.json').read_text())
    # Una cima tapada sigue siendo seleccionable, a las dos alturas.
    montes = json.loads((ROOT / 'data/montes.json').read_text())['c']
    mirador = json.loads((ROOT / 'data/mirador.json').read_text())['cimas']
    for monte in montes:
        nombre = monte['n']
        marca = mirador.get(nombre, {})
        require(all(k in marca for k in ('b', 'd', 'alto', 'cerca')),
                f'Falta {nombre} en el mirador. Ejecuta scripts/make_mirador_cimas.py y reconstruye la web.')
        require(monte['r'] and all(s in catalogo['es'] and s in catalogo['eu'] for s in monte['r']),
                f'Rutas sin ficha en el mirador de {nombre}')
    for gpx in (ROOT / 'src').glob('*.gpx'):
        titulo = catalogo['es'][gpx.stem]['n']
        xml_gpx = ET.parse(gpx)
        require(xml_gpx.findtext('./{*}metadata/{*}name') == titulo,
                f'{gpx.name}: nombre de metadatos distinto de {titulo!r}')
        tracks = xml_gpx.findall('./{*}trk')
        require(bool(tracks) and all(t.findtext('./{*}name') == titulo for t in tracks),
                f'{gpx.name}: nombre interno del track distinto de {titulo!r}')
        points = [(float(p.attrib['lon']), float(p.attrib['lat']), float(p.find('{*}ele').text))
                  for p in xml_gpx.findall('.//{*}trkpt')]
        kml = gpx.with_suffix('.kml')
        xml_kml = ET.parse(kml)
        for elemento in ('./{*}Document', './{*}Document/{*}Placemark'):
            require(xml_kml.findtext(f'{elemento}/{{*}}name') == titulo,
                    f'{kml.name}: nombre interno distinto de {titulo!r}')
        coords = xml_kml.find('.//{*}coordinates').text.split()
        require(points == [tuple(map(float, p.split(','))) for p in coords], f'{kml.name}: stale coordinates/elevations')
    with zipfile.ZipFile(ROOT / 'src/todas-las-rutas.zip') as archive:
        require(archive.testzip() is None, 'ZIP CRC failed')
        hashes = {hashlib.sha256(archive.read(n)).hexdigest() for n in archive.namelist()}
        for gpx in (ROOT / 'src').glob('*.gpx'):
            require(hashlib.sha256(gpx.read_bytes()).hexdigest() in hashes, f'ZIP omits {gpx.name}')
    for src, target in build.ASSETS.items():
        require((ROOT / 'src').joinpath(*src).read_bytes() == (ROOT / target).read_bytes(), f'Stale asset: {target}')
    # --- el navegador GPS lleva su propia copia de trailhead.json --------
    # nuevo.html, en el repositorio trabakutik-gps-pruebas, resuelve el
    # ?ruta=<slug> del boton «Navegar esta ruta» contra SU copia de
    # data/trailhead.json, no contra la de la web. Al publicar zengotitagarai
    # esa copia se quedo en 68 rutas, el slug no estaba y el boton se quedaba
    # cargando para siempre. No lo avisaba nada: ni el build ni estas
    # comprobaciones, porque el fallo vive en otro repositorio.
    #
    # Si la copia esta a mano, se compara; si no, se dice que no se ha mirado,
    # igual que con el domicilio. En GitHub Actions no va a estar, y un aviso
    # no puede tumbar el build por algo que no se puede comprobar alli.
    gps = os.environ.get('TRABAKUTIK_GPS')
    candidatos = [Path(gps)] if gps else []
    candidatos += [ROOT.parent / 'trabakutik-gps-pruebas',
                   ROOT.parent / 'trabakutik-gps']
    copia = next((c / 'data' / 'trailhead.json' for c in candidatos
                  if (c / 'data' / 'trailhead.json').is_file()), None)
    if copia is not None:
        aqui = json.loads((ROOT / 'data' / 'trailhead.json').read_text())
        alli = json.loads(copia.read_text())
        mias = {t['href'] for t in aqui['tracks'] if t.get('href')}
        suyas = {t['href'] for t in alli['tracks'] if t.get('href')}
        for falta in sorted(mias - suyas):
            require(False,
                    f'{copia}: le falta {falta}. El boton «Navegar esta ruta» '
                    f'de esa ficha no va a cargar')
        require(not mias - suyas,
                f'{copia}: tiene {len(suyas)} rutas y la web {len(mias)}')
        for sobra in sorted(suyas - mias):
            avisos.append(f'{copia} tiene una ruta que la web no publica: {sobra}')
        if copia.read_bytes() != (ROOT / 'data' / 'trailhead.json').read_bytes():
            avisos.append(
                f'{copia} no es copia exacta de data/trailhead.json aunque '
                'lleve las mismas rutas: los puntos pueden estar viejos.')
        # Lo mismo con rutas.json, que es de donde el navegador saca los
        # titulos de la lista. Sin el enseñaba el nombre del archivo
        # («zengotitagarai») y no se sabia de que ruta se trataba.
        nombres = copia.parent / 'rutas.json'
        if nombres.is_file():
            suyos = json.loads(nombres.read_text()).get('es', {})
            for slug in sorted(t['href'][:-5] for t in aqui['tracks'] if t.get('href')):
                require(slug in suyos,
                        f'{nombres}: no tiene el titulo de {slug}. La lista del '
                        f'navegador enseñara el nombre del archivo')
        else:
            avisos.append(
                f'{copia.parent}/rutas.json no existe: la lista del navegador '
                'enseñara nombres de archivo en vez de titulos.')
    else:
        avisos.append(
            'NO se ha comprobado la copia de trailhead.json del navegador GPS: '
            'no encuentro el repositorio trabakutik-gps-pruebas al lado de este. '
            'Si esa copia se queda atras, el boton «Navegar esta ruta» de las '
            'fichas nuevas no carga. Se puede indicar con TRABAKUTIK_GPS=<ruta>.')

    publicado = tamano_publicado()
    if publicado is None:
        avisos.append('NO se ha medido lo que ocupa la web publicada: falta git.')
    else:
        mb = publicado / 1048576
        print(f'Web publicada: {mb:.0f} MB de {LIMITE_PAGES_MB} (alarma a {ALARMA_PAGES_MB}).')
        if mb > ALARMA_PAGES_MB:
            avisos.append(
                f'La web publicada ocupa {mb:.0f} MB y GitHub Pages no pasa de '
                f'{LIMITE_PAGES_MB}. Antes de subir mas fotos, hay que hacer sitio: '
                'scripts/saca_fotos.py lleva las grandes a trabakutik-fotos.')

    for aviso in avisos:
        print(f'AVISO: {aviso}')
    cola = f'  ({len(avisos)} aviso{"s" if len(avisos) != 1 else ""})' if avisos else ''
    print(f'OK: {checks} comprobaciones de páginas, idiomas, marcadores, '
          f'descargas y assets.{cola}')


if __name__ == '__main__':
    main()
