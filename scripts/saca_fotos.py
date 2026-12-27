#!/usr/bin/env python3
"""Lleva las fotos grandes de las fichas al repositorio trabakutik-fotos.

GitHub Pages no publica un sitio de mas de 1 GB y las fotos de 1600 px eran casi
la mitad de la web. Viven en eltzubi/trabakutik-fotos, que se publica aparte. En
src/ se sigue escribiendo img/<foto>.webp, como siempre: build.py cambia la
direccion de las que esten apuntadas en scripts/fotos-fuera.json.

Al meter fotos nuevas, despues de optimize_images.py y make_wide_variants.py:

    python3 scripts/saca_fotos.py            # las copia y las apunta
    (commit y push en trabakutik-fotos)
    python3 scripts/saca_fotos.py --quita    # las borra de img/, si ya estan subidas

Se quedan en img/ las que no tienen copia de 800 px (el navegador GPS pide la
grande) y las que se usan en algo mas que la galeria (og:image, JSON-LD...).
El otro repositorio se busca al lado de este, o donde diga TRABAKUTIK_FOTOS.
"""
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LISTA = os.path.join(ROOT, "scripts", "fotos-fuera.json")
FOTOS = os.environ.get("TRABAKUTIK_FOTOS") or os.path.join(os.path.dirname(ROOT), "trabakutik-fotos")
GALERIA = re.compile(r'(?:data-lightbox-src|srcset)="[^"]*"')
FOTO = re.compile(r'img/([\w-]+\.webp)')


def sha(ruta):
    with open(ruta, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def candidatas():
    galeria, otros = set(), set()
    for ruta in glob.glob(os.path.join(ROOT, "src", "*.html")):
        with open(ruta, encoding="utf-8") as f:
            texto = f.read()
        for trozo in GALERIA.findall(texto):
            galeria.update(FOTO.findall(trozo))
        otros.update(FOTO.findall(GALERIA.sub("", texto)))
    for nombre in sorted(galeria - otros):
        base = os.path.join(ROOT, "img", nombre[:-len(".webp")])
        if (not nombre.endswith(("-800.webp", "-450.webp", "-card.webp")) and not nombre.startswith("mapa-")
                and os.path.exists(base + ".webp") and os.path.exists(base + "-800.webp")):
            yield nombre


def git(*orden):
    return subprocess.run(["git", "-C", FOTOS, *orden], capture_output=True, text=True, check=True).stdout.strip()


def main():
    if not os.path.isdir(os.path.join(FOTOS, ".git")):
        sys.exit(f"No encuentro trabakutik-fotos en {FOTOS}. Clonalo ahi o usa TRABAKUTIK_FOTOS=<ruta>.")
    apuntadas = {}
    if os.path.exists(LISTA):
        with open(LISTA, encoding="utf-8") as f:
            apuntadas = json.load(f)
    fotos = list(candidatas())

    if "--quita" in sys.argv:
        git("fetch", "-q", "origin", "main")
        if git("status", "--porcelain") or git("rev-parse", "HEAD") != git("rev-parse", "origin/main"):
            sys.exit("trabakutik-fotos tiene cambios sin subir: primero commit y push alli.")
        for nombre in fotos:
            aqui, alli = os.path.join(ROOT, "img", nombre), os.path.join(FOTOS, "img", nombre)
            if nombre not in apuntadas or not os.path.exists(alli) or sha(aqui) != sha(alli):
                sys.exit(f"{nombre} no es igual en trabakutik-fotos: vuelve a lanzarlo sin --quita.")
        for nombre in fotos:
            os.remove(os.path.join(ROOT, "img", nombre))
        print(f"{len(fotos)} fotos quitadas de img/")
        return

    os.makedirs(os.path.join(FOTOS, "img"), exist_ok=True)
    for nombre in fotos:
        aqui = os.path.join(ROOT, "img", nombre)
        shutil.copyfile(aqui, os.path.join(FOTOS, "img", nombre))
        apuntadas[nombre] = sha(aqui)
    with open(LISTA, "w", encoding="utf-8") as f:
        json.dump(apuntadas, f, indent=0, sort_keys=True)
        f.write("\n")
    print(f"{len(fotos)} fotos copiadas a {FOTOS}; {len(apuntadas)} apuntadas en total")


if __name__ == "__main__":
    main()
