# Dibuja el signo ♯ (Anybody no lo trae) en dos pesos: fonts/sharp-text.woff2 y fonts/sharp-display.woff2
# Uso: python3 tools/build-sharp.py   (requiere fonttools y brotli)
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

def make(path, stem, bar, width, top, bottom, slope):
    pen, x0, x1 = TTGlyphPen(None), 60, 60 + width
    def poly(pts):
        pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
    for cx, dy in ((x0 + width * .33, -slope * .33), (x0 + width * .67, slope * .33)):   # astas
        poly([(cx - stem / 2, bottom + dy), (cx - stem / 2, top + dy), (cx + stem / 2, top + dy), (cx + stem / 2, bottom + dy)])
    h = top - bottom
    for cy in (bottom + h * .335, bottom + h * .665):                                     # travesaños
        poly([(x0, cy - bar / 2 - slope / 2), (x0, cy + bar / 2 - slope / 2), (x1, cy + bar / 2 + slope / 2), (x1, cy - bar / 2 + slope / 2)])
    adv = int(x1 + 50)
    fb = FontBuilder(2000, isTTF=True)
    fb.setupGlyphOrder(['.notdef', 'sharp']); fb.setupCharacterMap({0x266F: 'sharp'})
    empty = TTGlyphPen(None).glyph(); fb.setupGlyf({'.notdef': empty, 'sharp': pen.glyph()})
    fb.setupHorizontalMetrics({'.notdef': (adv, 0), 'sharp': (adv, x0)})
    fb.setupHorizontalHeader(ascent=1590, descent=-480)
    fb.setupNameTable({'familyName': 'Oido Sharp', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=1590, sTypoDescender=-480, usWinAscent=1590, usWinDescent=480); fb.setupPost()
    fb.font.flavor = 'woff2'; fb.save(path)

make('fonts/sharp-text.woff2', 90, 170, 640, 1480, 420, 110)
make('fonts/sharp-display.woff2', 130, 250, 760, 1520, 420, 130)
