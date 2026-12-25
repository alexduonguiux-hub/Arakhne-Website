"""Draws the ZA mark from the upright font. usage: python3 scripts/favicon.py ZenArakhne.woff2"""
import sys
from io import BytesIO
from pathlib import Path
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.varLib.instancer import instantiateVariableFont
f = instantiateVariableFont(TTFont(sys.argv[1]), {'wght': 600})
f.flavor = None; raw = BytesIO(); f.save(raw)
font = hb.Font(hb.Face(raw.getvalue()))
buf = hb.Buffer(); buf.add_str('ZA'); buf.guess_segment_properties(); hb.shape(font, buf, {'rclt': 0})
glyphs, order = f.getGlyphSet(), f.getGlyphOrder()
def draw(pen):
    x = 0
    for g, p in zip(buf.glyph_infos, buf.glyph_positions):
        glyphs[order[g.codepoint]].draw(TransformPen(pen, (1, 0, 0, -1, x + p.x_offset, 0))); x += p.x_advance
b = BoundsPen(glyphs); draw(b)
x0, y0, x1, y1 = b.bounds; s = 48 / max(x1 - x0, y1 - y0)
pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.0f}'); draw(pen)
tx, ty = 32 - s * (x0 + x1) / 2, 32 - s * (y0 + y1) / 2
Path(__file__).resolve().parent.parent.joinpath('public/favicon.svg').write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#121212"/>'
    f'<path transform="translate({tx:.2f} {ty:.2f}) scale({s:.5f})" fill="#edebe6" d="{pen.getCommands()}"/></svg>')
