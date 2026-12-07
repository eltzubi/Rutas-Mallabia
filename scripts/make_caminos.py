#!/usr/bin/env python3
"""Hace data/caminos-zona.json: la RED DE CAMINOS de la zona, para el lapiz.

    python3 scripts/make_caminos.py <respuestas-de-overpass.json ...>

Sin argumentos solo dice la consulta que hay que bajar y se para.

POR QUE EXISTE. El lapiz de la web calcula el camino entre dos toques sobre
una red hecha con los tracks de las rutas publicadas. Eso tiene un techo
medido: las rutas abarcan un recuadro de 24 x 22,7 km y solo el 26% de el
esta a menos de 120 m de un camino grabado, asi que 74 de cada 100 toques no
enganchan nada. No es un fallo del codigo; es que la red solo tiene lo que
esta grabado. Con los caminos de OpenStreetMap, el lapiz va por cualquier
pista y cualquier sendero.

QUE SE BAJA. Los `highway` de la caja, menos autopistas y cosas que no son
para andar (proposed, construction, raceway, plataformas de bus). Con sus
ETIQUETAS: sin ellas no se distingue un sendero de una nacional, y una ruta a
pie no puede ir por cualquier sitio.

QUE SE GUARDA, Y POR QUE NO TODOS LOS PUNTOS. Un grafo CONTRAIDO: los nodos
son solo los cruces y los extremos, y entre dos de ellos va un tramo con su
longitud, su clase y la forma del camino. Guardar punto a punto serian unos
350.000 nodos, y en un movil eso no cabe como objetos de JavaScript -cada
nodo y cada vecino es un array-. Contraido son unas decenas de miles de
tramos: el calculo del camino va sobre los cruces y la forma solo se usa para
dibujar.

FORMATO. Todo en centesimas de milesima de grado (1,1 m) y en diferencias:

  nodos   lat,lon de cada cruce, en diferencias sobre el anterior
  tramos  una lista plana de enteros; por cada tramo:
            a, b, clase, largo_m, k, y luego 2k diferencias con la forma
          (a y b son indices de `nodos`; la forma va de a hacia b y no
           incluye ni a ni b)
  clases  0 sendero  1 pista  2 calle o servicio  3 carretera  4 bidegorri
          5 nacional o similar  6 privado o restringido

Las clases las usa el buscador de caminos para no mandar a nadie por una
nacional cuando hay un sendero al lado.
"""
import glob
import io
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

BBOX = [43.10, -2.72, 43.42, -2.34]
ESCALA = 100000          # 1,1 m
SIMPLIFICA_M = 8.0    # Douglas-Peucker sobre la forma de cada tramo
EXCLUIR = ('motorway', 'motorway_link', 'proposed', 'construction',
           'raceway', 'bus_guideway', 'platform')

CONSULTA = ('[out:json][timeout:600];way["highway"]'
            '["highway"!~"^(%s)$"](%.2f,%.2f,%.2f,%.2f);out body;>;out skel;'
            % ('|'.join(EXCLUIR), BBOX[0], BBOX[1], BBOX[2], BBOX[3]))

CLASES = {
    'footway': 0, 'path': 0, 'steps': 0, 'bridleway': 0, 'pedestrian': 0,
    'track': 1,
    'service': 2, 'residential': 2, 'unclassified': 2, 'living_street': 2,
    'road': 2, 'busway': 2,
    'tertiary': 3, 'tertiary_link': 3, 'secondary': 3, 'secondary_link': 3,
    'primary': 3, 'primary_link': 3,
    'cycleway': 4,
    'trunk': 5, 'trunk_link': 5,
}
CLASE_POR_DEFECTO = 2
CLASE_PRIVADO = 6
# Los trozos de las rutas publicadas que OpenStreetMap no tiene. Medido: el
# 93,4% de los puntos de las 72 rutas esta a menos de CUBIERTO_M de un camino
# de OSM, pero el 6,6% que falta es real -gerea el 49%, 7pago el 64%- y son
# sitios por los que el autor anda. Si la red fuera solo OSM, el lapiz
# perderia justo eso, que hoy si puede dibujar. Asi que esos trozos se suman.
CLASE_GRABADO = 7
CUBIERTO_M = 25      # a esta distancia un punto de ruta ya tiene camino OSM
# Y UN TROZO SOLO SE AÑADE SI SE VA DE VERDAD. Un GPS bajo los arboles se
# desvia 15-30 m, asi que un trozo que nunca pasa de 40 m de un camino de OSM
# no es un camino que falte: es EL MISMO camino con el error del GPS. Medido
# sobre las 72 rutas: 96 de los 239 trozos que se añadian -10,2 km- no se
# separaban nunca mas de 40 m, y lo que hacian era doblar el camino que ya
# estaba, en paralelo, unos metros al lado. El lapiz podia coger esa copia, y
# entonces la linea sale junto al camino en vez de por el camino. Lo vio el
# autor en una captura, en Gaztelumendi: «esta marcando el camino pero se
# sale, continua por fuera».
DE_VERDAD_M = 40
PEGA_M = 30          # a esta, el extremo de un trozo se engancha a la red
# EMPALMES (ver `empalma`). Un trozo grabado, o una ruta que pasa de un camino
# a otro, tiene que tener NUDO con la red: si no, el lapiz da una vuelta de
# 200-370 m o declara «sin camino» (medido: 65 de los 119 trozos grabados eran
# islas de 2 cruces, y entre rutas que pasan a 12 m habia rodeos de 223 m).
CRUCE_M = 15         # dos rutas distintas a menos de esto, por caminos sin nudo
# Para unir dos caminos de OSM (pasos de ruta y cruces) no se añade ningun
# tramo: los dos puntos se funden en un NUDO, y cada camino se mueve la mitad
# de lo que los separa. Por eso aqui el tope es PASO_M y no ENLACE_M: a 25 m
# serian 12 m de camino movido, y un trozo grabado que estaba a 35 m de OSM
# paso a estar a 26 y a parecer una copia (lo cazo check_caminos.py).
PASO_M = 15
ENLACE_M = 25        # un extremo o un paso de ruta a menos de esto se empalma
NODO_CERCA_M = 6     # si el punto de empalme cae a menos de esto de un nudo, se usa ese
VERTICE_CERCA_M = 3  # ... o de un vertice de la forma del tramo
# Un trozo grabado partido no puede dejar un pedazo que sea una copia de OSM
# (check_caminos.py lo mira pedazo a pedazo con 30 m); aqui se pide algo mas
# para absorber lo que se pierde al redondear el fichero.
NO_COPIA_M = 34
CELDA_BUSCA = 0.0009  # unos 100 m


def metros(a, b):
    dy = (b[0] - a[0]) * 111195.0
    dx = (b[1] - a[1]) * 111195.0 * math.cos((a[0] + b[0]) / 2 * math.pi / 180)
    return math.hypot(dx, dy)


def simplifica(pts, tol):
    """Douglas-Peucker, en metros."""
    if len(pts) < 3:
        return pts[:]
    guarda = [False] * len(pts)
    guarda[0] = guarda[-1] = True
    pila = [(0, len(pts) - 1)]
    while pila:
        i, j = pila.pop()
        if j <= i + 1:
            continue
        a, b = pts[i], pts[j]
        kx = math.cos(a[0] * math.pi / 180)
        ax, ay = a[1] * kx, a[0]
        bx, by = b[1] * kx, b[0]
        dx, dy = bx - ax, by - ay
        norma = dx * dx + dy * dy
        peor, donde = -1.0, -1
        for k in range(i + 1, j):
            px, py = pts[k][1] * kx, pts[k][0]
            if norma:
                t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / norma))
            else:
                t = 0.0
            d = math.hypot(px - (ax + t * dx), py - (ay + t * dy)) * 111195.0
            if d > peor:
                peor, donde = d, k
        if peor > tol and donde > 0:
            guarda[donde] = True
            pila.append((i, donde))
            pila.append((donde, j))
    return [p for p, g in zip(pts, guarda) if g]


def lee(ficheros):
    nodos = {}
    vias = {}
    for f in ficheros:
        d = json.load(io.open(f, encoding='utf-8'))
        for e in d['elements']:
            if e['type'] == 'node':
                nodos[e['id']] = (e['lat'], e['lon'])
            elif e['type'] == 'way':
                vias[e['id']] = (e.get('nodes', []), e.get('tags', {}) or {})
        print('%s: %d caminos, %d nodos acumulados'
              % (os.path.basename(f), len(d['elements']), len(nodos)))
    return nodos, vias


def clase_de(tags):
    if tags.get('access') in ('private', 'no') or tags.get('foot') == 'no':
        return CLASE_PRIVADO
    return CLASES.get(tags.get('highway'), CLASE_POR_DEFECTO)


def construye(nodos, vias):
    """Grafo contraido: nodos = cruces y extremos; tramos = lo de en medio."""
    # Cuantas veces aparece cada nodo: si esta en dos caminos, o es extremo,
    # es un nodo del grafo. Lo de en medio es solo forma.
    veces = {}
    for ns, _ in vias.values():
        for i, n in enumerate(ns):
            veces[n] = veces.get(n, 0) + (2 if 0 < i < len(ns) - 1 else 1)
    corta = set()
    for ns, _ in vias.values():
        if not ns:
            continue
        corta.add(ns[0])
        corta.add(ns[-1])
        for n in ns[1:-1]:
            if veces.get(n, 0) > 2:
                corta.add(n)

    indice = {}
    puntos = []

    def idx(n):
        i = indice.get(n)
        if i is None:
            i = len(puntos)
            indice[n] = i
            puntos.append(nodos[n])
        return i

    tramos = []
    for ns, tags in vias.values():
        ns = [n for n in ns if n in nodos]
        if len(ns) < 2:
            continue
        cl = clase_de(tags)
        trozo = [ns[0]]
        for n in ns[1:]:
            trozo.append(n)
            if n in corta:
                if len(trozo) >= 2 and trozo[0] != trozo[-1]:
                    forma = [nodos[x] for x in trozo]
                    largo = sum(metros(forma[k - 1], forma[k])
                                for k in range(1, len(forma)))
                    medio = simplifica(forma, SIMPLIFICA_M)[1:-1]
                    tramos.append((idx(trozo[0]), idx(trozo[-1]), cl,
                                   int(round(largo)), medio))
                trozo = [n]
    return puntos, tramos


def rejilla_de(puntos, tramos):
    """Todos los puntos de la red en una rejilla de 100 m, con los tramos
    largos rellenados: un tramo recto sin puntos en medio dejaria fuera a lo
    que pase justo a su lado."""
    rej = {}

    def mete(p):
        rej.setdefault((math.floor(p[0] / CELDA_BUSCA),
                        math.floor(p[1] / CELDA_BUSCA)), []).append(p)

    for p in puntos:
        mete(p)
    for a, b, _cl, _largo, forma in tramos:
        pts = [puntos[a]] + forma + [puntos[b]]
        for k in range(1, len(pts)):
            p, q = pts[k - 1], pts[k]
            mete(q)
            d = metros(p, q)
            for j in range(1, int(d // 20) + 1):
                f = j * 20.0 / d
                mete((p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f))
    return rej


def medio_de(pts):
    """El punto de en medio de un trozo, para los que se guardan como una
    recta entre dos cruces y no tienen forma propia."""
    return pts[len(pts) // 2]


def mete_en(rej, pts):
    """Mete un trozo recien añadido en la rejilla de cobertura, relleno cada
    20 m como los de OSM, para que lo que venga detras lo vea cubierto."""
    for k in range(len(pts)):
        p = pts[k]
        rej.setdefault((math.floor(p[0] / CELDA_BUSCA),
                        math.floor(p[1] / CELDA_BUSCA)), []).append(p)
        if k == 0:
            continue
        q = pts[k - 1]
        d = metros(q, p)
        for j in range(1, int(d // 20) + 1):
            f = j * 20.0 / d
            r = (q[0] + (p[0] - q[0]) * f, q[1] + (p[1] - q[1]) * f)
            rej.setdefault((math.floor(r[0] / CELDA_BUSCA),
                            math.floor(r[1] / CELDA_BUSCA)), []).append(r)


def cerca_de(rej, p):
    k0 = math.floor(p[0] / CELDA_BUSCA)
    k1 = math.floor(p[1] / CELDA_BUSCA)
    mejor = 1e9
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for q in rej.get((k0 + a, k1 + b), ()):
                d = metros(p, q)
                if d < mejor:
                    mejor = d
    return mejor


def suma_lo_grabado(puntos, tramos):
    """Añade los trozos de las rutas publicadas que OSM no tiene."""
    rej = rejilla_de(puntos, tramos)
    # La misma rejilla, pero congelada: solo OpenStreetMap. «rej» va creciendo
    # con lo que se añade -para no meter dos veces el mismo trozo- y por eso
    # no sirve para decidir si un trozo es una copia de un camino de OSM.
    solo_osm = rejilla_de(puntos, tramos)
    # Para enganchar un extremo a un cruce que ya exista, y para que dos
    # rutas que comparten un trozo no cubierto compartan tambien sus nodos.
    cruces = {}
    for i, p in enumerate(puntos):
        cruces.setdefault((math.floor(p[0] / CELDA_BUSCA),
                           math.floor(p[1] / CELDA_BUSCA)), []).append(i)

    def nodo_para(p):
        k0 = math.floor(p[0] / CELDA_BUSCA)
        k1 = math.floor(p[1] / CELDA_BUSCA)
        mejor, suya = -1, PEGA_M
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for i in cruces.get((k0 + a, k1 + b), ()):
                    d = metros(p, puntos[i])
                    if d < suya:
                        suya, mejor = d, i
        if mejor >= 0:
            return mejor
        i = len(puntos)
        puntos.append(p)
        cruces.setdefault((k0, k1), []).append(i)
        return i

    metidos = km = saltados = 0
    rutas = []           # los tracks, para que `empalma` vea por donde se pasa
    for f in sorted(glob.glob(os.path.join(ROOT, 'data', '*.json'))):
        nombre = os.path.basename(f)[:-5]
        if nombre in ('trailhead', 'alturas', 'rutas', 'cruces-zona',
                      'caminos-zona'):
            continue
        try:
            d = json.load(io.open(f, encoding='utf-8'))
        except Exception:
            continue
        tr = (d.get('tracks') or [None])[0]
        pts = [(p[0], p[1]) for p in (tr or {}).get('points', [])]
        if len(pts) < 3:
            continue
        rutas.append(pts)
        fuera = [cerca_de(rej, p) > CUBIERTO_M for p in pts]
        i = 0
        while i < len(pts):
            if not fuera[i]:
                i += 1
                continue
            j = i
            while j + 1 < len(pts) and fuera[j + 1]:
                j += 1
            # Un punto mas a cada lado, para que el trozo toque la red.
            a, b = max(0, i - 1), min(len(pts) - 1, j + 1)
            trozo = pts[a:b + 1]
            largo = sum(metros(trozo[k - 1], trozo[k])
                        for k in range(1, len(trozo)))
            # Un solo punto suelto es ruido del GPS, no un camino que falte.
            puesto = False
            medio = simplifica(trozo, SIMPLIFICA_M)[1:-1] if largo >= 30 else []
            # La prueba va sobre EL INTERIOR del trozo y contra el
            # OpenStreetMap de partida. Los dos extremos no cuentan: estan
            # pegados a la red a proposito -para que el trozo enganche-, asi
            # que siempre estarian cerca de un camino. Es lo mismo que vuelve
            # a mirar check_caminos.py, para que los dos digan igual.
            dentro = medio or [medio_de(trozo)]
            if largo >= 30 and max(cerca_de(solo_osm, q) for q in dentro) >= DE_VERDAD_M:
                na, nb = nodo_para(trozo[0]), nodo_para(trozo[-1])
                if na != nb:
                    tramos.append((na, nb, CLASE_GRABADO,
                                   int(round(largo)), medio))
                    metidos += 1
                    km += largo / 1000.
                    puesto = True
                    # Y SE METE EN LA REJILLA. Sin esto, el mismo trozo que
                    # falta lo añadian TODAS las rutas que pasan por el, una
                    # copia por ruta: dos lineas paralelas a cuatro metros.
                    mete_en(rej, [puntos[na]] + medio + [puntos[nb]])
            if not puesto:
                saltados += 1
            i = j + 1
    print('trozos de tus rutas que OSM no tiene: %d, %.0f km '
          '(%d descartados por no separarse de un camino que ya estaba)'
          % (metidos, km, saltados))
    # Unir dos caminos de OSM mueve unos metros uno de ellos, y eso puede dejar
    # a un trozo grabado pegado a OSM -una «copia» para check_caminos.py-. Se
    # vigila y, si pasa, se rehace vetando los empalmes de OSM con OSM que
    # caen cerca de ese trozo.
    vetos = []
    for _ in range(5):
        pu, tr = empalma(list(puntos), list(tramos), rutas, solo_osm, vetos)
        malos = copias_finales(pu, tr)
        if not malos:
            break
        print('  %d trozos grabados quedarian como copia de OSM: se rehace '
              'sin los empalmes de OSM que caen a su lado' % len(malos))
        vetos.extend(malos)
    return pu, tr

class RedViva:
    """El grafo con lo justo para PARTIR un tramo por un punto y para buscar
    el camino mas cercano a un punto. `tr[i]` es (a, b, clase, largo, forma) o
    None si el tramo se ha partido; los tramos nuevos van al final. Los indices
    de `puntos` no cambian nunca: los nudos nuevos se añaden detras."""

    def __init__(self, puntos, tramos, es_copia=None):
        self.puntos = puntos
        self.es_copia = es_copia or (lambda pts: False)
        self.tr = []
        self.pl = []          # a + forma + b, para no rehacerlo
        self.celdas = []      # en que celdas de la rejilla esta cada tramo
        self.cel = {}         # celda -> tramos que pasan por ella
        self.ady = {}         # nudo -> tramos que salen de el
        self.partidos = 0
        self.fusiones = 0
        for t in tramos:
            self.alta(t)

    def alta(self, t):
        i = len(self.tr)
        a, b = t[0], t[1]
        pts = [self.puntos[a]] + list(t[4]) + [self.puntos[b]]
        self.tr.append(t)
        self.pl.append(pts)
        self.celdas.append(self._pon(i, pts))
        self.ady.setdefault(a, set()).add(i)
        self.ady.setdefault(b, set()).add(i)
        return i

    def _pon(self, i, pts):
        claves = set()
        for k in range(len(pts)):
            q = pts[k]
            claves.add((math.floor(q[0] / CELDA_BUSCA),
                        math.floor(q[1] / CELDA_BUSCA)))
            if k:
                p = pts[k - 1]
                d = metros(p, q)
                for j in range(1, int(d // 20) + 1):
                    f = j * 20.0 / d
                    claves.add((math.floor((p[0] + (q[0] - p[0]) * f) / CELDA_BUSCA),
                                math.floor((p[1] + (q[1] - p[1]) * f) / CELDA_BUSCA)))
        for c in claves:
            self.cel.setdefault(c, set()).add(i)
        return claves

    def baja(self, i):
        a, b = self.tr[i][0], self.tr[i][1]
        self.ady[a].discard(i)
        self.ady[b].discard(i)
        for c in self.celdas[i]:
            self.cel[c].discard(i)
        self.tr[i] = None
        self.pl[i] = None

    def proyecta(self, p, i):
        """El punto del tramo i mas cercano a p: (m, segmento, t, punto)."""
        pts = self.pl[i]
        kx = math.cos(p[0] * math.pi / 180) * 111195.0
        mejor = (1e9, 0, 0.0, pts[0])
        for k in range(len(pts) - 1):
            q, r = pts[k], pts[k + 1]
            ax, ay = (q[1] - p[1]) * kx, (q[0] - p[0]) * 111195.0
            bx, by = (r[1] - q[1]) * kx, (r[0] - q[0]) * 111195.0
            nn = bx * bx + by * by
            t = max(0.0, min(1.0, -(ax * bx + ay * by) / nn)) if nn else 0.0
            d = math.hypot(ax + t * bx, ay + t * by)
            if d < mejor[0]:
                mejor = (d, k, t, (q[0] + (r[0] - q[0]) * t,
                                    q[1] + (r[1] - q[1]) * t))
        return mejor

    def cercano(self, p, maximo, excluye=()):
        """El tramo vivo mas cercano a p a menos de `maximo` m, o None:
        (m, tramo, segmento, t, punto)."""
        k0 = math.floor(p[0] / CELDA_BUSCA)
        k1 = math.floor(p[1] / CELDA_BUSCA)
        vistos = set()
        mejor = None
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for i in self.cel.get((k0 + a, k1 + b), ()):
                    if i in vistos or i in excluye:
                        continue
                    vistos.add(i)
                    d, k, t, q = self.proyecta(p, i)
                    if d <= maximo and (mejor is None or d < mejor[0]):
                        mejor = (d, i, k, t, q)
        return mejor

    def _largo_pl(self, pts):
        return sum(metros(pts[k - 1], pts[k]) for k in range(1, len(pts)))

    def hasta_extremos(self, i, k, q):
        """Metros de q (en el segmento k del tramo i) a cada extremo, con la
        escala del largo guardado del tramo."""
        pts = self.pl[i]
        antes = self._largo_pl(pts[:k + 1]) + metros(pts[k], q)
        total = self._largo_pl(pts)
        esc = self.tr[i][3] / total if total else 1.0
        return antes * esc, max(0.0, total - antes) * esc

    def nudo_en(self, i, k, q):
        """Un nudo en el punto q del tramo i, partiendolo si hace falta. Si ya
        hay un nudo cerca -un extremo- se usa ese, y si hay un vertice de la
        forma cerca se parte por el vertice."""
        a, b, cl, largo, forma = self.tr[i]
        pts = self.pl[i]
        if metros(q, pts[0]) <= NODO_CERCA_M:
            return a
        if metros(q, pts[-1]) <= NODO_CERCA_M:
            return b
        v = min(range(1, len(pts) - 1), key=lambda j: metros(q, pts[j]),
                default=None)
        if v is not None and metros(q, pts[v]) <= VERTICE_CERCA_M:
            q = pts[v]
            p1, p2 = pts[:v + 1], pts[v:]
        else:
            p1, p2 = pts[:k + 1] + [q], [q] + pts[k + 1:]
        if cl == CLASE_GRABADO and (self.es_copia(p1) or self.es_copia(p2)):
            return None          # un pedazo seria una copia de OSM: no se parte
        n = len(self.puntos)
        self.puntos.append(q)
        l1, l2 = self._largo_pl(p1), self._largo_pl(p2)
        g1 = max(1, min(largo - 1, int(round(largo * l1 / (l1 + l2))))) \
            if largo >= 2 and l1 + l2 else max(1, largo // 2)
        self.partidos += 1
        self.baja(i)
        self.alta((a, n, cl, g1, p1[1:-1]))
        self.alta((n, b, cl, max(1, largo - g1), p2[1:-1]))
        return n

    def fusiona(self, viejo, nuevo, donde=None):
        """Junta dos nudos en uno: todo lo que salia de `viejo` sale de
        `nuevo`, que se queda en `donde` (por defecto, donde estaba). Asi no
        hace falta un tramo de enlace: el empalme es el propio nudo. Un tramo
        que uniera los dos desaparece."""
        if viejo == nuevo:
            return
        # Los extremos que se mueven dejan su sitio de antes como vertice de
        # la forma de los trozos grabados: asi el trozo sigue pasando por
        # donde anda el autor y la cobertura de sus rutas no baja. Un trozo
        # que es una recta entre dos nudos solo tiene su punto medio para
        # saber que no es una copia: tambien se queda como vertice.
        antes = {viejo: self.puntos[viejo], nuevo: self.puntos[nuevo]}
        medios = {}
        for n in (viejo, nuevo):
            for i in self.ady.get(n, ()):
                t = self.tr[i]
                if t[2] == CLASE_GRABADO and not t[4]:
                    pa, pb = self.puntos[t[0]], self.puntos[t[1]]
                    medios[i] = ((pa[0] + pb[0]) / 2.0, (pa[1] + pb[1]) / 2.0)
        if donde is not None:
            self.puntos[nuevo] = donde
        for n in (viejo, nuevo):
            for i in list(self.ady.get(n, ())):
                a, b, cl, largo, forma = self.tr[i]
                self.baja(i)
                a0, b0 = a, b
                a = nuevo if a == viejo else a
                b = nuevo if b == viejo else b
                if a == b:
                    continue
                if cl == CLASE_GRABADO:
                    forma = list(forma)
                    if i in medios:
                        forma = [medios[i]]
                    # (un tramo que une viejo y nuevo ya se descarto arriba)
                    for fin, nodo0, nodo in ((0, a0, a), (1, b0, b)):
                        o = antes.get(nodo0)
                        if o is not None and metros(o, self.puntos[nodo]) > 2:
                            if fin == 0:
                                forma = [o] + forma
                            else:
                                forma = forma + [o]
                self.alta((a, b, cl, largo, forma))
        self.fusiones += 1

    def camino_corto(self, i1, k1, q1, i2, k2, q2, limite):
        """Largo del camino mas corto por el grafo entre dos puntos de dos
        tramos, o None si pasa de `limite`. Dijkstra acotado: sale de los dos
        extremos del primero y mira si llega a un extremo del segundo."""
        import heapq
        a1, b1 = self.tr[i1][0], self.tr[i1][1]
        a2, b2 = self.tr[i2][0], self.tr[i2][1]
        da1, db1 = self.hasta_extremos(i1, k1, q1)
        da2, db2 = self.hasta_extremos(i2, k2, q2)
        meta = {a2: da2, b2: db2}
        dist = {}
        cola = []
        for n, d in ((a1, da1), (b1, db1)):
            if d < dist.get(n, 1e18):
                dist[n] = d
                heapq.heappush(cola, (d, n))
        mejor = None
        while cola:
            d, n = heapq.heappop(cola)
            if d > dist.get(n, 1e18):
                continue
            if d >= limite or (mejor is not None and d >= mejor):
                break
            if n in meta and (mejor is None or d + meta[n] < mejor):
                mejor = d + meta[n]
            for i in self.ady.get(n, ()):
                t = self.tr[i]
                m = t[1] if t[0] == n else t[0]
                nd = d + t[3]
                if nd < dist.get(m, 1e18) and nd < limite:
                    dist[m] = nd
                    heapq.heappush(cola, (nd, m))
        return mejor if mejor is not None and mejor <= limite else None


def copias_finales(puntos, tramos):
    """Los centros de los trozos grabados que, con la red ya empalmada, son una
    copia de OSM segun check_caminos.py (con 1 m de margen)."""
    rej = rejilla_de(puntos, [t for t in tramos if t[2] != CLASE_GRABADO])
    malos = []
    for a, b, cl, largo, forma in tramos:
        if cl != CLASE_GRABADO:
            continue
        dentro = forma or [((puntos[a][0] + puntos[b][0]) / 2.0,
                            (puntos[a][1] + puntos[b][1]) / 2.0)]
        if max(cerca_de(rej, q) for q in dentro) < DE_VERDAD_M - 10 + 1:
            malos.append(dentro[len(dentro) // 2])
    return malos


def empalma(puntos, tramos, rutas, solo_osm=None, vetos=()):
    """EMPALMA los trozos grabados con la red y los pasos entre caminos.

    Antes cada extremo de un trozo grabado era un cruce NUEVO y suelto, aunque
    estuviera a 5 m de un camino de OSM: `nodo_para` solo se pega a un cruce
    que exista a menos de PEGA_M, y un camino de OSM tiene cruces cada 100 m.
    Resultado medido: 65 de los 119 trozos eran islas de 2 cruces, y rutas
    enteras como gerea (50% de sus puntos en la red principal) quedaban a
    trozos. Aqui, en dos pasadas:

    1. EXTREMOS. Cada cruce que solo sostiene trozos grabados se mira contra
       TODA la red (OSM y trozos): si hay un camino a menos de ENLACE_M, se
       parte ese camino en el punto mas cercano, creando un nudo, y se une con
       un tramo corto de clase 7.
    2. PASOS DE RUTA. Si una ruta, de un punto al siguiente, pasa de un tramo
       a otro que estan a menos de ENLACE_M pero no hay camino corto entre los
       dos por el grafo -a 12 m uno de otro, y 223 m de vuelta-, es que en OSM
       falta el empalme y el autor lo anda: se parte y se une igual. La prueba
       del camino corto va sobre el grafo vivo, asi que un paso que ya quedo
       resuelto no vuelve a añadir nada.

    Lo que se añade es de clase 7 y de menos de ENLACE_M, y nunca copia un
    camino: une dos caminos que ya estan. No se toca la forma de lo existente
    salvo partirlo en dos."""
    def es_copia(pts):
        # Lo mismo que mira check_caminos.py: el interior del pedazo, o su
        # punto medio si es una recta, contra el OSM de partida.
        if solo_osm is None:
            return False
        dentro = pts[1:-1] or [((pts[0][0] + pts[-1][0]) / 2.0,
                                (pts[0][1] + pts[-1][1]) / 2.0)]
        return max(cerca_de(solo_osm, x) for x in dentro) < NO_COPIA_M

    red = RedViva(puntos, tramos, es_copia)
    red.vetos = vetos
    # Que puntos de ruta estaban cubiertos antes (a CUBIERTO_M, medido como lo
    # mide check_caminos.py: cruces, formas y un punto cada 20 m).
    rej0 = rejilla_de(puntos, tramos)
    cubiertos0 = [p for pts in rutas for p in pts
                  if cerca_de(rej0, p) <= CUBIERTO_M]
    vieja = RedViva(list(puntos), list(tramos))
    de_antes = sum(1 for t in red.tr if t is not None)
    # 1. Extremos de trozos grabados.
    sueltos = sorted(n for n, ts in red.ady.items()
                     if ts and all(red.tr[i][2] == CLASE_GRABADO for i in ts))
    unidos = sin_camino = 0
    for n in sueltos:
        hay = red.cercano(red.puntos[n], ENLACE_M, excluye=set(red.ady[n]))
        if not hay:
            sin_camino += 1
            continue
        _d, i, k, _t, q = hay
        # El extremo del trozo se va al punto del camino: es lo que ya hace
        # `nodo_para` con un cruce a menos de PEGA_M, y el trozo, que es lo
        # que anda el autor, empieza donde empieza el camino.
        m = red.nudo_en(i, k, q)
        if m is None:
            # Un trozo que no se puede partir: se va a su extremo mas cercano
            # si esta a tiro; si no, queda suelto.
            a, b = red.tr[i][0], red.tr[i][1]
            m = min((a, b), key=lambda x: metros(red.puntos[n], red.puntos[x]))
            if metros(red.puntos[n], red.puntos[m]) > ENLACE_M:
                sin_camino += 1
                continue
        red.fusiona(n, m)
        unidos += 1
    # 2. Pasos de ruta de un camino a otro sin nudo.
    pasos = 0
    for pts in rutas:
        ant = None
        for p in pts:
            h = red.cercano(p, ENLACE_M)
            if h is None:
                ant = None
                continue
            if ant is not None and ant[1] != h[1] and ant[1] is not None \
                    and red.tr[ant[1]] is not None and red.tr[h[1]] is not None:
                hecho = _paso(red, ant, h)
                if hecho:
                    pasos += 1
                    # tras partir, los indices de tramo cambian: se vuelve a
                    # mirar el punto actual contra el grafo nuevo.
                    h = red.cercano(p, ENLACE_M) or h
            ant = h
    # 3. Cruces de rutas distintas: dos rutas que pasan a menos de CRUCE_M una
    # de otra por caminos distintos y sin camino corto entre ellos.
    cruces = _cruces_de_rutas(red, rutas)
    refuerzos = _refuerza(red, vieja, cubiertos0)
    salida = [t for t in red.tr if t is not None]
    # Los nudos que se fundieron en otro quedan sin usar: fuera, y los indices
    # de los tramos se rehacen. Si no, cada uno contaria como una isla.
    usados = sorted({n for t in salida for n in (t[0], t[1])})
    nuevo = {viejo: i for i, viejo in enumerate(usados)}
    puntos[:] = [red.puntos[i] for i in usados]
    salida = [(nuevo[a], nuevo[b], cl, largo, forma)
              for a, b, cl, largo, forma in salida]
    print('empalmes: %d extremos de trozos unidos a la red (%d sin camino a '
          '%d m), %d pasos de ruta y %d cruces entre rutas sin nudo resueltos; %d tramos partidos, '
          '+%d tramos en total, %d vertices de refuerzo'
          % (unidos, sin_camino, ENLACE_M, pasos, cruces,
             red.partidos, len(salida) - de_antes, refuerzos))
    return puntos, salida


def _refuerza(red, vieja, cubiertos0):
    """Partir un tramo cambia donde caen los puntos de relleno de cada 20 m con
    que se mide la cobertura, y fundir dos nudos mueve unos metros la punta de
    un camino: un punto de ruta a 24 m de un camino puede pasar a medir 26. Para
    que lo cubierto siga cubierto, a cada punto que se quede fuera se le pone
    un vertice en el camino mas cercano: si el camino sigue a menos de
    CUBIERTO_M, sobre su propia linea (la forma no cambia); si lo movio el
    empalme, en el sitio donde estaba antes (un pico de 1-3 m). Devuelve
    cuantos."""
    vivos = [t for t in red.tr if t is not None]
    rej1 = rejilla_de(red.puntos, vivos)
    puestos = 0
    for p in cubiertos0:
        if cerca_de(rej1, p) <= CUBIERTO_M:
            continue
        h = red.cercano(p, CUBIERTO_M)
        if h:
            q = h[4]
        else:
            antes = vieja.cercano(p, CUBIERTO_M)
            if not antes:
                continue
            q = antes[4]
            h = red.cercano(q, 15)
            if not h:
                continue
        _d, i, k, _t, _q = h
        a, b, cl, largo, forma = red.tr[i]
        forma = list(forma)
        forma.insert(k, q)
        if cl == CLASE_GRABADO and len(forma) == 1:
            # Un trozo que era una recta se prueba con su punto medio: se le
            # deja, o el vertice pegado a OSM lo haria parecer una copia.
            pa, pb = red.puntos[a], red.puntos[b]
            forma.append(((pa[0] + pb[0]) / 2.0, (pa[1] + pb[1]) / 2.0))
            forma.sort(key=lambda x: metros(pa, x))
        red.baja(i)
        red.alta((a, b, cl, largo, forma))
        rej1.setdefault((math.floor(q[0] / CELDA_BUSCA),
                         math.floor(q[1] / CELDA_BUSCA)), []).append(q)
        puestos += 1
    return puestos


def _cruces_de_rutas(red, rutas):
    """Pasada 3 de `empalma`: puntos de rutas DISTINTAS a menos de CRUCE_M, que
    caen en tramos distintos sin camino corto entre ellos -el caso de dos
    rutas que salen del mismo aparcamiento y cuyos senderos nunca se tocan en
    OSM-. Lo mismo que un paso de ruta, pero entre dos rutas."""
    celda = 0.00015                   # unos 16 m
    rejilla = {}
    for r, pts in enumerate(rutas):
        for p in pts:
            rejilla.setdefault((math.floor(p[0] / celda),
                                math.floor(p[1] / celda)), []).append((r, p))
    vistos = set()
    hechos = 0
    for r, pts in enumerate(rutas):
        for p in pts:
            h = red.cercano(p, ENLACE_M)
            if h is None:
                continue
            k0, k1 = math.floor(p[0] / celda), math.floor(p[1] / celda)
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    for r2, p2 in rejilla.get((k0 + a, k1 + b), ()):
                        if r2 <= r or metros(p, p2) > CRUCE_M:
                            continue
                        h2 = red.cercano(p2, ENLACE_M)
                        if h2 is None or h2[1] == h[1]:
                            continue
                        par = (min(h[1], h2[1]), max(h[1], h2[1]))
                        if par in vistos:
                            continue
                        vistos.add(par)
                        if _paso(red, h, h2):
                            hechos += 1
                        h = red.cercano(p, ENLACE_M)
                        if h is None:
                            break
    return hechos


def _paso(red, ant, h):
    """Un paso de la ruta del tramo ant[1] al tramo h[1]: si no hay camino
    corto entre los dos puntos por el grafo, los empalma. True si añadio."""
    _d1, i1, k1, _t1, q1 = ant
    _d2, i2, k2, _t2, q2 = h
    if red.tr[i1] is None or red.tr[i2] is None:
        return False
    # El par de puntos mas cercano entre los dos tramos, cerca de donde pasa
    # la ruta: q1 contra el tramo 2, q2 contra el tramo 1, o los dos a la vez.
    opciones = [(metros(q1, q2), (i1, k1, q1), (i2, k2, q2))]
    d, k, _t, q = red.proyecta(q1, i2)
    opciones.append((d, (i1, k1, q1), (i2, k, q)))
    d, k, _t, q = red.proyecta(q2, i1)
    opciones.append((d, (i1, k, q), (i2, k2, q2)))
    gap, u, v = min(opciones, key=lambda o: o[0])
    if gap > PASO_M:
        return False
    # El camino por la red entre los dos puntos por los que pasa la ruta se
    # compara con lo que separa a esos dos puntos: si no pasa de 1,5 veces
    # eso mas 25 m, el paso ya esta resuelto.
    if red.camino_corto(i1, k1, q1, i2, k2, q2,
                        1.5 * metros(q1, q2) + 25) is not None:
        return False
    if any(metros(q1, c) < 45 or metros(q2, c) < 45 for c in red.vetos):
        return False
    antes = len(red.puntos)
    nv = red.nudo_en(*v)
    if red.tr[u[0]] is None:
        return False
    nu = red.nudo_en(*u)
    if nu is None or nv is None or nu == nv:
        return False
    # Los dos puntos pasan a ser UN nudo. Si los dos son nuevos, en el medio
    # (cada camino se mueve gap/2, como mucho 12 m); si uno ya era un cruce, se
    # queda ahi el cruce y el nuevo va a el.
    p, q = red.puntos[nu], red.puntos[nv]
    if nu >= antes and nv >= antes:
        red.fusiona(nv, nu, ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2))
    elif nv >= antes:
        red.fusiona(nv, nu)
    elif nu >= antes:
        red.fusiona(nu, nv)
    elif metros(p, q) <= PASO_M:
        grado = lambda n: len(red.ady[n])
        viejo, nuevo = (nu, nv) if grado(nu) < grado(nv) else (nv, nu)
        red.fusiona(viejo, nuevo)
    else:
        return False
    return True


# LA BASE PURA. Los empalmes parten tramos de OSM y mueven nudos, asi que
# data/caminos-zona.json ya no es «OSM + trozos»: rehacerlo sobre si mismo
# acumulaba empalmes y llegaba a romper check_caminos.py. La parte de OSM,
# sin ningun trozo grabado ni empalme, se guarda aparte y TODO rehacer parte
# de ella: ejecutarlo 1, 2 o 3 veces da el mismo fichero.
BASE = os.path.join('data', 'caminos-osm.json')


def escribe(puntos, tramos, fecha, destino=None):
    dif = []
    px = py = 0
    for lat, lon in puntos:
        ex, ey = int(round(lat * ESCALA)), int(round(lon * ESCALA))
        dif.append(ex - px)
        dif.append(ey - py)
        px, py = ex, ey
    planos = []
    for a, b, cl, largo, medio in tramos:
        planos.extend((a, b, cl, largo, len(medio)))
        ax = int(round(puntos[a][0] * ESCALA))
        ay = int(round(puntos[a][1] * ESCALA))
        for lat, lon in medio:
            ex, ey = int(round(lat * ESCALA)), int(round(lon * ESCALA))
            planos.append(ex - ax)
            planos.append(ey - ay)
            ax, ay = ex, ey
    destino = destino or os.path.join('data', 'caminos-zona.json')
    salida = os.path.join(ROOT, destino)
    doc = {'bbox': BBOX, 'fecha_osm': fecha, 'escala': ESCALA,
           'nodos': dif, 'tramos': planos}
    with io.open(salida, 'w', encoding='utf-8') as f:
        json.dump(doc, f, separators=(',', ':'))
    print('escrito %s: %d cruces, %d tramos, %.0f km, %.0f KB'
          % (destino, len(puntos), len(tramos),
             sum(t[3] for t in tramos) / 1000.,
             os.path.getsize(salida) / 1024.))


def lee_publicado(ruta=os.path.join('data', 'caminos-zona.json')):
    """Lee `ruta` (por defecto data/caminos-zona.json) y devuelve (puntos, tramos, fecha) SIN los
    trozos grabados (clase 7), para poder rehacer solo esa parte sin volver a
    bajar Overpass -que son 16 franjas y media hora-. Lo de OpenStreetMap se
    queda exactamente como estaba."""
    with io.open(os.path.join(ROOT, ruta), encoding='utf-8') as f:
        doc = json.load(f)
    e = doc['escala']
    dif, nodos = doc['nodos'], []
    x = y = 0
    for i in range(0, len(dif), 2):
        x += dif[i]
        y += dif[i + 1]
        nodos.append((x / e, y / e))
    planos, tramos, i = doc['tramos'], [], 0
    while i < len(planos):
        a, b, cl, largo, n = planos[i:i + 5]
        i += 5
        forma = []
        ax, ay = round(nodos[a][0] * e), round(nodos[a][1] * e)
        for _ in range(n):
            ax += planos[i]
            ay += planos[i + 1]
            i += 2
            forma.append((ax / e, ay / e))
        if cl != CLASE_GRABADO:
            tramos.append((a, b, cl, largo, forma))
    # Compactar: los nodos que solo sujetaban un trozo grabado sobran, y si se
    # quedaran serian islas sueltas en la cuenta de componentes.
    usados = sorted({n for t in tramos for n in (t[0], t[1])})
    nuevo = {viejo: i for i, viejo in enumerate(usados)}
    puntos = [nodos[i] for i in usados]
    tramos = [(nuevo[a], nuevo[b], cl, largo, forma)
              for a, b, cl, largo, forma in tramos]
    return puntos, tramos, doc.get('fecha_osm', '')


def lee_base():
    """La base pura de OSM. Si aun no existe, se saca del data/caminos-zona.json
    publicado -que SOLO vale si es de antes de los empalmes- y se guarda."""
    if not os.path.exists(os.path.join(ROOT, BASE)):
        print('AVISO: no hay %s; se crea desde data/caminos-zona.json, que '
              'tiene que ser un fichero SIN empalmar (el de antes de '
              'este cambio o el que sale de Overpass).' % BASE)
        puntos, tramos, fecha = lee_publicado()
        escribe(puntos, tramos, fecha, BASE)
    return lee_publicado(BASE)


def rehaz():
    puntos, tramos, fecha = lee_base()
    print('de OpenStreetMap, tal cual estaba: %d cruces, %d tramos'
          % (len(puntos), len(tramos)))
    puntos, tramos = suma_lo_grabado(puntos, tramos)
    escribe(puntos, tramos, fecha)


def comprueba_idempotencia():
    """Rehace DOS veces seguidas y exige que check_caminos.py salga con 0 las
    dos y que los dos ficheros sean identicos."""
    import hashlib
    import subprocess
    huellas = []
    for vuelta in (1, 2):
        print('=== pasada %d ===' % vuelta)
        rehaz()
        r = subprocess.run([sys.executable, os.path.join(HERE, 'check_caminos.py')],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                           universal_newlines=True)
        print(r.stdout)
        if r.returncode != 0:
            sys.exit('FALLO: check_caminos.py sale con %d en la pasada %d'
                     % (r.returncode, vuelta))
        with io.open(os.path.join(ROOT, 'data', 'caminos-zona.json'), 'rb') as f:
            huellas.append(hashlib.sha256(f.read()).hexdigest())
    if huellas[0] != huellas[1]:
        sys.exit('FALLO: la segunda pasada da un fichero distinto de la primera')
    print('IDEMPOTENTE: dos pasadas, check 0 las dos y fichero identico (%s)'
          % huellas[0][:12])


def main():
    # Rehacer SOLO los trozos de las rutas, sobre el OpenStreetMap que ya esta
    # publicado. Es lo que hace falta al cambiar la regla de que trozo se
    # añade, y evita volver a bajar la zona entera.
    if '--comprueba-idempotencia' in sys.argv:
        comprueba_idempotencia()
        return
    if '--rehaz-lo-grabado' in sys.argv:
        rehaz()
        return
    if len(sys.argv) < 2:
        print('Falta la respuesta de Overpass. Bajala por franjas de 0,02 de')
        print('latitud -la caja entera devuelve 504- con esta consulta:\n')
        print('  ' + CONSULTA + '\n')
        sys.exit(1)
    nodos, vias = lee([x for x in sys.argv[1:] if not x.startswith('--')])
    puntos, tramos = construye(nodos, vias)
    if not tramos:
        sys.exit('No ha salido ningun tramo: revisa la respuesta de Overpass.')
    print('de OpenStreetMap: %d cruces, %d tramos' % (len(puntos), len(tramos)))
    escribe(puntos, tramos, '', BASE)     # la base pura, antes de empalmar
    puntos, tramos = suma_lo_grabado(puntos, tramos)
    escribe(puntos, tramos, '')


if __name__ == '__main__':
    main()
