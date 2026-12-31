# Genera íconos y pantallas de arranque de iPhone y actualiza las etiquetas en index.html.
# Uso: python3 tools/build-icons.py   (requiere playwright y pillow)
import base64, functools, http.server, io, os, re, threading
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PHONES = [(440, 956, 3), (420, 912, 3), (402, 874, 3), (430, 932, 3), (393, 852, 3), (428, 926, 3), (390, 844, 3), (375, 812, 3), (414, 896, 3), (414, 896, 2), (375, 667, 2)]

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()

def save(url, path, colors=0):
    im = Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))).convert('RGB')
    if colors: im = im.quantize(colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    im.save(os.path.join(ROOT, path), optimize=True)
    print(path, im.size, os.path.getsize(os.path.join(ROOT, path)) // 1024, 'KB')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None)
    g = b.new_page(); g.goto(f'http://127.0.0.1:{srv.server_port}/tools/icon.html'); g.wait_for_function('window.listo')
    save(g.evaluate('icon(180)'), 'icons/apple-touch-icon.png')
    for s in (192, 512): save(g.evaluate(f'icon({s})'), f'icons/icon-{s}.png')
    for s in (192, 512): save(g.evaluate(f'icon({s}, .8)'), f'icons/icon-maskable-{s}.png')
    save(g.evaluate('icon(64, 1.12)'), 'icons/favicon-64.png')
    tags = []
    for w, h, r in PHONES:
        f = f'icons/splash-{w * r}x{h * r}.png'; save(g.evaluate(f'splash({w * r}, {h * r})'), f, 96)
        tags.append(f'<link rel="apple-touch-startup-image" media="(device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {r}) and (orientation: portrait)" href="{f}">')
    b.close()

idx = os.path.join(ROOT, 'index.html'); s = open(idx, encoding='utf-8').read()
s = re.sub(r'<!-- splash -->\n(?:<link rel="apple-touch-startup-image".*\n)*', '<!-- splash -->\n' + '\n'.join(tags) + '\n', s)
open(idx, 'w', encoding='utf-8').write(s)
