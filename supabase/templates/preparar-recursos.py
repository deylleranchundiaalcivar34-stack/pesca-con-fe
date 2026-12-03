"""Prepara el logo existente y una onda decorativa para el correo.

Requiere Pillow: python -m pip install Pillow
Ejecutar desde la raíz del repositorio.
"""

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw


root = Path(__file__).resolve().parents[2]
destination = root / "public" / "images" / "correos"
destination.mkdir(parents=True, exist_ok=True)

# Cambia el formato y el tamaño, conservando el dibujo del logo oficial.
logo = Image.open(root / "public/images/logos/logo-nuevo-negro.webp")
logo.thumbnail((480, 240), Image.Resampling.LANCZOS)
logo.save(destination / "logo-pesca-con-fe.png", optimize=True)

width, height, scale = 560, 40, 2
frames = []
for frame in range(24):
    phase = 2 * math.pi * frame / 24
    image = Image.new("RGB", (width * scale, height * scale), "#ffffff")
    draw = ImageDraw.Draw(image)
    back = [(x, round((24 + 3 * math.sin(x / (width * scale) * 2 * math.pi + phase)) * scale)) for x in range(width * scale + 1)]
    front = [(x, round((30 + 3 * math.sin(x / (width * scale) * 2 * math.pi - phase * 0.6)) * scale)) for x in range(width * scale + 1)]
    draw.polygon(back + [(width * scale, height * scale), (0, height * scale)], fill="#f0f5fb")
    draw.polygon(front + [(width * scale, height * scale), (0, height * scale)], fill="#e1ecf8")
    x = width * scale // 2
    y = round((19 + 2 * math.sin(phase)) * scale)
    draw.line([(x, 6 * scale), (x, y)], fill="#c59a4c", width=scale)
    draw.ellipse((x - 3 * scale, y - 3 * scale, x + 3 * scale, y + 3 * scale), fill="#c59a4c")
    image = image.resize((width, height), Image.Resampling.LANCZOS)
    frames.append(image.quantize(colors=32))

# Dos vueltas de 1,92 s: termina sola y deja una imagen completa como respaldo.
animation = destination / "onda-pesca.gif"
frames[0].save(animation, save_all=True, append_images=frames[1:], duration=80, loop=1, optimize=True, disposal=2)

with Image.open(animation) as gif:
    duration = sum((gif.seek(i) or gif.info.get("duration", 0)) for i in range(gif.n_frames))
    assert duration * 2 <= 5000
    assert gif.n_frames == 24

print(json.dumps({"logo_bytes": (destination / "logo-pesca-con-fe.png").stat().st_size, "gif_bytes": animation.stat().st_size, "gif_fotogramas": 24, "animacion_total_ms": duration * 2}))
