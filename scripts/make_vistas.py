#!/usr/bin/env python3
"""La vista de 360 grados de «Elige un monte» (portada), desde encima de Trabakua.

El relieve de verdad, sacado de un modelo de elevacion, no un dibujo. El ojo va
200 m por encima del collado de Trabakua (como desde un dron): a ras de suelo
el collado tapa Oiz, Iturrizuri, Kalamua y otras doce cimas de tus fichas; a
200 m se ven 24 de las 28.

- El relieve: las «Terrain Tiles» publicas de AWS (formato terrarium, zoom 12,
  unos 30 m por pixel). Solo se descargan aqui, al hacer la vista; el
  visitante de la web no se conecta a nada. Se guardan en .cache-dem/ (no se
  sube) y no se vuelven a bajar.
- Para cada rumbo (cada 0,25 grados) se recorre el terreno hasta 35 km y se
  guarda, en 24 franjas de distancia, el angulo mas alto que se ve (con la
  curvatura de la Tierra y la refraccion). La portada dibuja las franjas de la
  mas lejana a la mas cercana, con bruma: asi salen las capas de montes.
- Ademas, las cimas de data/montes.json con su rumbo, distancia y angulo; las
  de las fichas, aunque esten tapadas (con «o»).

Escribe data/vista-trabakua.json. Hay que volver a correrlo solo si cambian
las cimas (data/montes.json); despues, src/build.py, que apunta su huella en
montes.json.

    python3 scripts/make_vistas.py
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
import build  # noqa: E402  (MONTE_NOMBRE: los mismos nombres que la portada)

Z = 12
N = 2 ** Z
CACHE = os.path.join(ROOT, ".cache-dem")
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
ALCANCE_M = 35000
SOBRE_TRABAKUA_M = 200    # el ojo, por encima del suelo del collado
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
    """Las cimas de montes.json con su punto de OpenStreetMap o de la ficha."""
    with open(os.path.join(ROOT, "data", "montes.json"), encoding="utf-8") as f:
        montes = json.load(f)
    with open(os.path.join(ROOT, "scripts", "osm", "pois.json"), encoding="utf-8") as f:
        elementos = json.load(f)["elements"]
    lat0, lon0 = montes["lat"], montes["lon"]
    kx0 = 111320 * math.cos(math.radians(lat0))
    puntos = {}
    fichas = build.puntos_de_ficha()
    for c in montes["c"]:
        if c["n"] in fichas:
            lat, lon = fichas[c["n"]]
            puntos[c["n"]] = dict(c, lat=lat, lon=lon)
            continue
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


def vista(lat, lon, h0, todas, puntos):
    """Lo que se ve desde (lat, lon) con el ojo a h0 metros."""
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
    # Las cimas: rayo hasta cada una; si algo de delante sube por encima, esta
    # tapada. Las de las fichas van siempre (tapadas, con «o»: se pueden
    # elegir igual); las demas, solo si se ven.
    marcas = []
    for o in todas:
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
        if tapada and not o.get("v"):
            continue
        marca = {"n": o["n"], "b": round(rumbo, 2), "d": round(d / 1000, 1), "a": round(ang, 2)}
        if tapada:
            marca["o"] = 1
        marcas.append(marca)
    marcas.sort(key=lambda m: m["b"])
    return {
        "h": round(h0),
        "paso": PASO_GRADOS,
        "unidad": UNIDAD,
        "km": [round(x / 1000, 2) for x in lim],
        "f": [codifica([int(round(max(v, SUELO) / UNIDAD)) for v in fila]) for fila in perfil],
        "c": marcas,
    }


def main():
    todas, puntos = posiciones()
    with open(os.path.join(ROOT, "data", "montes.json"), encoding="utf-8") as f:
        montes = json.load(f)
    lat, lon = montes["lat"], montes["lon"]
    h0 = altura(lat, lon) + SOBRE_TRABAKUA_M
    datos = vista(lat, lon, h0, todas, puntos)
    ruta = os.path.join(ROOT, "data", "vista-trabakua.json")
    cuerpo = json.dumps(datos, ensure_ascii=False, separators=(",", ":"))
    with open(ruta, "w", encoding="utf-8") as f:
        f.write(cuerpo)
    vistas = [m for m in datos["c"] if not m.get("o")]
    fichas = [m["n"] for m in datos["c"] if m.get("o")]
    print(f"{ruta}: {len(cuerpo) // 1024} kB, ojo a {datos['h']} m, {len(vistas)} cimas a la vista;"
          f" tapadas de las fichas: {', '.join(fichas) or 'ninguna'}")


if __name__ == "__main__":
    main()
