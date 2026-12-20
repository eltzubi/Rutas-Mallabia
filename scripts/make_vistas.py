#!/usr/bin/env python3
"""La vista desde la cima de cada monte de «Elige un monte» (portada).

Para cada cima que nombran tus fichas (las que llevan «v» en data/montes.json)
calcula lo que se ve desde arriba, en las 360 direcciones: el relieve de verdad,
sacado de un modelo de elevacion, no un dibujo.

- El relieve: las «Terrain Tiles» publicas de AWS (formato terrarium, zoom 12,
  unos 30 m por pixel). Solo se descargan aqui, al hacer las vistas; el
  visitante de la web no se conecta a nada. Se guardan en .cache-dem/ (no se
  sube) y no se vuelven a bajar.
- Para cada rumbo (cada 0,25 grados) se recorre el terreno hasta 35 km y se
  guarda, en 24 franjas de distancia, el angulo mas alto que se ve (con la
  curvatura de la Tierra y la refraccion). La portada dibuja las franjas de la
  mas lejana a la mas cercana, con bruma: asi salen las capas de montes.
- Ademas, las demas cimas de data/montes.json que se ven desde ahi (rayo a
  rayo: si el terreno de delante la tapa, no sale) con su rumbo, distancia y
  angulo, para ponerles nombre.

Escribe data/vistas/<monte>.json. Hay que volver a correrlo solo si cambian
las cimas (data/montes.json); despues, src/build.py, que apunta la huella de
cada vista en montes.json.

    python3 scripts/make_vistas.py            # todas
    python3 scripts/make_vistas.py Oiz Urko   # solo esas
"""
import json
import math
import os
import sys
import urllib.request
from array import array

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "src"))
import build  # noqa: E402  (MONTE_NOMBRE y vista_de: los mismos nombres que la portada)

Z = 12
N = 2 ** Z
CACHE = os.path.join(ROOT, ".cache-dem")
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
ALCANCE_M = 35000
FRANJAS = 24
DESDE_M = 250
PASO_GRADOS = 0.25
UNIDAD = 0.02          # los angulos se guardan en pasos de 0,02 grados
SUELO = -20.0          # por debajo de esto no se dibuja
ALFABETO = "".join(chr(c) for c in range(48, 58)) + "".join(chr(c) for c in range(65, 91)) + \
    "".join(chr(c) for c in range(97, 123)) + "-"          # 63 signos: saltos de -31 a +31
R_TIERRA = 6371000.0
REFRACCION = 0.87      # (1 - k), k = 0,13

_teselas = {}


def tesela(tx, ty):
    clave = (tx, ty)
    if clave in _teselas:
        return _teselas[clave]
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, f"{Z}_{tx}_{ty}.png")
    if not os.path.exists(f):
        req = urllib.request.Request(URL.format(z=Z, x=tx, y=ty), headers={"User-Agent": "make_vistas"})
        with urllib.request.urlopen(req, timeout=60) as r:
            datos = r.read()
        with open(f + ".tmp", "wb") as h:
            h.write(datos)
        os.replace(f + ".tmp", f)
    im = Image.open(f).convert("RGB")
    crudo = im.tobytes()
    alturas = array("f", (crudo[i] * 256 + crudo[i + 1] + crudo[i + 2] / 256 - 32768
                          for i in range(0, len(crudo), 3)))
    _teselas[clave] = alturas
    return alturas


def pixel(lat, lon):
    x = (lon + 180) / 360 * N * 256
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * N * 256
    return x, y


def altura_px(px, py):
    tx, ty = px >> 8, py >> 8
    return tesela(tx, ty)[(py & 255) * 256 + (px & 255)]


def altura(lat, lon):
    x, y = pixel(lat, lon)
    fx, fy = x - 0.5, y - 0.5
    x0, y0 = math.floor(fx), math.floor(fy)
    u, v = fx - x0, fy - y0
    return ((1 - u) * (1 - v) * altura_px(x0, y0) + u * (1 - v) * altura_px(x0 + 1, y0) +
            (1 - u) * v * altura_px(x0, y0 + 1) + u * v * altura_px(x0 + 1, y0 + 1))


def angulo(h, h0, d):
    return math.degrees(math.atan2(h - h0 - d * d / (2 * R_TIERRA) * REFRACCION, d))


def distancias():
    d, lista = 60.0, []
    while d < ALCANCE_M:
        lista.append(d)
        d += max(15.0, d * 0.008)
    return lista


def bordes():
    return [DESDE_M * (ALCANCE_M / DESDE_M) ** (i / FRANJAS) for i in range(FRANJAS + 1)]


def codifica(valores):
    """Una franja en texto: cada angulo como salto sobre el anterior, un signo por
    salto pequeno; los grandes van entre «!» y «.» en decimal."""
    sale, antes = [], 0
    for v in valores:
        salto = v - antes
        if -31 <= salto <= 31:
            sale.append(ALFABETO[salto + 31])
        else:
            sale.append("!" + str(salto) + ".")
        antes = v
    return "".join(sale)


def cumbre(lat, lon):
    """El punto mas alto a menos de 150 m del de OpenStreetMap: el ojo va arriba."""
    mejor = (altura(lat, lon), lat, lon)
    kx = 111320 * math.cos(math.radians(lat))
    for dy in range(-150, 151, 10):
        for dx in range(-150, 151, 10):
            if dx * dx + dy * dy > 150 * 150:
                continue
            la, lo = lat + dy / 111320, lon + dx / kx
            h = altura(la, lo)
            if h > mejor[0]:
                mejor = (h, la, lo)
    return mejor


def posiciones():
    """Las cimas de montes.json con su punto exacto de OpenStreetMap."""
    with open(os.path.join(ROOT, "data", "montes.json"), encoding="utf-8") as f:
        montes = json.load(f)
    with open(os.path.join(ROOT, "scripts", "osm", "pois.json"), encoding="utf-8") as f:
        elementos = json.load(f)["elements"]
    lat0, lon0 = montes["lat"], montes["lon"]
    kx0 = 111320 * math.cos(math.radians(lat0))
    puntos = {}
    for c in montes["c"]:
        b = math.radians(c["b"])
        aprox = (lat0 + c["d"] * 1000 * math.cos(b) / 110570, lon0 + c["d"] * 1000 * math.sin(b) / kx0)
        mejor = None
        for e in elementos:
            t = e.get("tags", {})
            if t.get("natural") != "peak" or "lat" not in e:
                continue
            if build.MONTE_NOMBRE.get(t.get("name"), t.get("name")) != c["n"]:
                continue
            dist = math.hypot((e["lat"] - aprox[0]) * 110570, (e["lon"] - aprox[1]) * kx0)
            if mejor is None or dist < mejor[0]:
                mejor = (dist, e["lat"], e["lon"])
        puntos[c["n"]] = dict(c, lat=mejor[1] if mejor else aprox[0], lon=mejor[2] if mejor else aprox[1])
    return montes["c"], puntos


def vista(nombre, todas, puntos):
    p = puntos[nombre]
    h0, lat, lon = cumbre(p["lat"], p["lon"])
    # El modelo de relieve rebaja las cimas (unos 20 m en Oiz, Urko o Kalamua: cada
    # pixel es una media de 30 m). El ojo va a la altura de verdad, la de la ficha,
    # que es tambien con la que se calcula el angulo de las demas cimas.
    h0 = max(h0, p["e"]) + 2.0
    kx = 111320 * math.cos(math.radians(lat))
    ds = distancias()
    lim = bordes()
    franja_de = []
    k = 0
    for d in ds:
        while k < FRANJAS and d >= lim[k + 1]:
            k += 1
        franja_de.append(k if d >= lim[0] else -1)
    columnas = int(round(360 / PASO_GRADOS))
    perfil = [[SUELO] * columnas for _ in range(FRANJAS)]
    for i in range(columnas):
        a = math.radians(i * PASO_GRADOS)
        s, c = math.sin(a), math.cos(a)
        for d, k in zip(ds, franja_de):
            if k < 0 or k >= FRANJAS:
                continue
            ang = angulo(altura(lat + d * c / 110570, lon + d * s / kx), h0, d)
            if ang > perfil[k][i]:
                perfil[k][i] = ang
    # Las otras cimas que se ven desde aqui: rayo hasta ellas; si algo de
    # delante sube por encima, esta tapada.
    marcas = []
    for o in todas:
        if o["n"] == nombre:
            continue
        q = puntos[o["n"]]
        dy, dx = (q["lat"] - lat) * 110570, (q["lon"] - lon) * kx
        d = math.hypot(dx, dy)
        if d < 300 or d > ALCANCE_M:
            continue
        rumbo = math.degrees(math.atan2(dx, dy)) % 360
        ang = angulo(o["e"], h0, d)
        tapada = False
        paso = max(20.0, d / 300)
        t = DESDE_M
        while t < d - 150:
            f = t / d
            if angulo(altura(lat + dy * f / 110570, lon + dx * f / kx), h0, t) > ang + 0.05:
                tapada = True
                break
            t += paso
        if not tapada:
            marcas.append({"n": o["n"], "b": round(rumbo, 2), "d": round(d / 1000, 1), "a": round(ang, 2)})
    marcas.sort(key=lambda m: m["b"])
    return {
        "n": nombre,
        "h": round(h0 - 2),
        "paso": PASO_GRADOS,
        "unidad": UNIDAD,
        "km": [round(x / 1000, 2) for x in lim],
        "f": [codifica([int(round(max(v, SUELO) / UNIDAD)) for v in fila]) for fila in perfil],
        "c": marcas,
    }


def main():
    todas, puntos = posiciones()
    pedidas = sys.argv[1:] or [c["n"] for c in todas if c.get("v")]
    carpeta = os.path.join(ROOT, "data", "vistas")
    os.makedirs(carpeta, exist_ok=True)
    for nombre in pedidas:
        if nombre not in puntos:
            sys.exit(f"no hay ninguna cima «{nombre}» en data/montes.json")
        datos = vista(nombre, todas, puntos)
        ruta = os.path.join(carpeta, build.vista_de(nombre) + ".json")
        cuerpo = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
        with open(ruta, "w", encoding="utf-8") as f:
            f.write(cuerpo)
        print(f"{nombre}: {len(cuerpo) // 1024} kB, {len(datos['c'])} cimas a la vista, ojo a {datos['h']} m")


if __name__ == "__main__":
    main()
