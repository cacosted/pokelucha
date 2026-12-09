#!/usr/bin/env python3
"""Genera las páginas de las demos de estilo a partir del index.html del juego.

Las demos son el mismo juego con otro estilo visual (2.5D pixel art o peluches),
así que cada mejora del juego llega a las demos al publicarlas de nuevo.

Uso:  python3 dev/hacer-demos.py CARPETA_SALIDA
Crea CARPETA_SALIDA/pixel/index.html y CARPETA_SALIDA/peluche/index.html
(los js/ son los mismos del juego).
"""
import os, sys

# en el móvil en vertical, el botón de comparar va a la izquierda, encima de Correr y Burla
MOBILE = "@media (max-width:760px){.lookBtn,.plushBtn{top:auto;right:auto;left:calc(12px + env(safe-area-inset-left,0px));bottom:calc(232px + env(safe-area-inset-bottom,0px))}}\n"

DEMOS = {
    'pixel': {
        'css': ".lookBtn{position:fixed;top:12px;right:calc(116px + env(safe-area-inset-right,0px));z-index:30;min-height:44px;padding:4px 12px;font-size:14px;background:#ffe9a8}\n.lookBtn[aria-pressed=false]{background:#fff}\n",
        'btn': '<button id="btnLook" class="btn sm lookBtn" title="Cambia entre el estilo 2.5D y el 3D original (tecla P)">Estilo: 2.5D</button>\n',
    },
    'peluche': {
        'css': ".plushBtn{position:fixed;top:12px;right:calc(116px + env(safe-area-inset-right,0px));z-index:30;min-height:44px;padding:4px 12px;font-size:14px;background:#ffe9f2}\n.plushBtn[aria-pressed=false]{background:#fff}\n",
        'btn': '<button id="btnPlush" class="btn sm plushBtn" title="Compara con el estilo original (tecla P)">Peluche: sí</button>\n',
    },
}

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'build')
for name, d in DEMOS.items():
    page = src.replace('data-estilo="3d"', f'data-estilo="{name}"', 1)
    page = page.replace('</style>', d['css'] + MOBILE + '</style>', 1)
    page = page.replace('<div id="hud"', d['btn'] + '<div id="hud"', 1)
    assert f'data-estilo="{name}"' in page and d['btn'] in page
    os.makedirs(os.path.join(out, name), exist_ok=True)
    open(os.path.join(out, name, 'index.html'), 'w', encoding='utf-8').write(page)
    print('ok', name)
