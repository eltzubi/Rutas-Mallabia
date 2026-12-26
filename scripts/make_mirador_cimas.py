#!/usr/bin/env python3
"""Añade a data/mirador.json las cimas de la vista anterior que le falten
(26 dic 2026: el mirador nuevo dejó fuera 33). No toca las que ya están.
Mismos cálculos que make_vistas.py: ojo a 200 m («alto») y a 80 m («cerca»)."""
import json
import math
import os

import make_vistas as v

RUTA = os.path.join(v.ROOT, "data", "mirador.json")


def main():
    todas, puntos = v.posiciones()
    por_nombre = {o["n"]: o for o in todas}
    with open(os.path.join(v.ROOT, "data", "montes.json"), encoding="utf-8") as f:
        montes = json.load(f)
    with open(os.path.join(v.ROOT, "data", "vista-trabakua.json"), encoding="utf-8") as f:
        antes = [c["n"] for c in json.load(f)["c"]]
    with open(RUTA, encoding="utf-8") as f:
        modelo = json.load(f)
    lat, lon = montes["lat"], montes["lon"]
    suelo = v.altura(lat, lon)
    nuevas = [n for n in antes if n not in modelo["cimas"] and n in por_nombre]
    for n in nuevas:
        q = puntos[n]
        dy = (q["lat"] - lat) * 110570
        dx = (q["lon"] - lon) * 111320 * math.cos(math.radians(lat))
        d = math.hypot(dx, dy)
        marca = {"b": round(math.degrees(math.atan2(dx, dy)) % 360, 3), "d": round(d / 1000, 1)}
        for clave, sobre in (("alto", 200), ("cerca", 80)):
            h0 = suelo + sobre
            ang = v.angulo(por_nombre[n]["e"], h0, d)
            tapada, t = False, v.DESDE_M
            while t < d - 150 and not tapada:
                f = t / d
                la = lat + dy * f / 110570
                lo = lon + dx * f / (111320 * math.cos(math.radians(lat)))
                tapada = v.angulo(v.altura(la, lo), h0, t) > ang + 0.05
                t += max(20.0, d / 300)
            marca[clave] = [round(ang, 3), tapada]
        modelo["cimas"][n] = marca
    with open(RUTA, "w", encoding="utf-8") as f:
        json.dump(modelo, f, ensure_ascii=False, separators=(",", ":"))
    print(len(nuevas), "cimas añadidas;", len(modelo["cimas"]), "en total")


if __name__ == "__main__":
    main()
