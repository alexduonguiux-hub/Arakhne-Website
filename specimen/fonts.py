"""Static fonts for the PDF, and the outlines of the big lines that silk hangs on: specimen/.build/.
build.mjs runs it. A PDF cannot hold a variable font, so every style is cut from the ones of the site.

needs: pip install fonttools brotli uharfbuzz skia-pathops
"""
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import OverlapMode, instantiateVariableFont

here = Path(__file__).resolve().parent
source, out = here.parent / 'public/fonts', here / '.build'
WEIGHTS = {400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold'}
file = lambda weight, italic: out / f'ZenArakhne-{weight}{"i" if italic else ""}.ttf'


def cut(job):
    weight, italic = job
    font = instantiateVariableFont(TTFont(source / f'ZenArakhne-{"Italic-" if italic else ""}wght.woff2'), {'wght': weight}, overlap=OverlapMode.REMOVE)
    name = WEIGHTS[weight] + (' Italic' if italic else '')
    for number, text in ((1, f'Zen Arakhne {WEIGHTS[weight]}'), (2, 'Italic' if italic else 'Regular'), (4, f'Zen Arakhne {name}'), (6, f'ZenArakhne-{name.replace(" ", "")}'), (16, 'Zen Arakhne'), (17, name)):
        font['name'].setName(text, number, 3, 1, 0x409)
    font['OS/2'].usWeightClass = weight
    font.flavor = None
    font.save(file(weight, italic))


def outline(font, shaper, text):
    """[x, advance, contours] of every glyph of a line; a contour is a list of points [x, y], lines [x, y] and quadratics [cx, cy, x, y]."""
    glyphs, order, x, line = font.getGlyphSet(), font.getGlyphOrder(), 0, []
    buffer = hb.Buffer(); buffer.add_str(text); buffer.guess_segment_properties(); hb.shape(shaper, buffer, {'rclt': 0})
    for info, at in zip(buffer.glyph_infos, buffer.glyph_positions):
        pen, contours = DecomposingRecordingPen(glyphs), []
        glyphs[order[info.codepoint]].draw(pen)
        place = lambda points: [round(v, 1) for px, py in points for v in (px + x + at.x_offset, py + at.y_offset)]
        for op, points in pen.value:
            if op in ('closePath', 'endPath'): continue
            if op == 'moveTo': contours.append([place(points)]); continue
            if points[-1] is None:  # only off-curve points: it begins half-way between two of them
                (ax, ay), (bx, by) = points[-2], points[0]
                points = (*points[:-1], ((ax + bx) / 2, (ay + by) / 2)); contours.append([place(points[-1:])])
            while op == 'qCurveTo' and len(points) > 2:
                (ax, ay), (bx, by) = points[0], points[1]
                contours[-1].append(place([points[0], ((ax + bx) / 2, (ay + by) / 2)])); points = points[1:]
            contours[-1].append(place(points))
        line.append([x, at.x_advance, contours])
        x += at.x_advance
    return line


if __name__ == '__main__':
    out.mkdir(exist_ok=True)
    jobs = [(w, i) for w in WEIGHTS for i in (False, True)]
    newest = max(f.stat().st_mtime for f in source.glob('ZenArakhne-*'))
    if not all(file(*j).exists() and file(*j).stat().st_mtime > newest for j in jobs):
        with ProcessPoolExecutor(4) as pool: list(pool.map(cut, jobs))
    fonts = {}
    lines = json.loads((here / 'lines.json').read_text())
    for name, line in lines.items():
        key = (line.get('weight', 400), line.get('italic', False))
        if key not in fonts: fonts[key] = (TTFont(file(*key)), hb.Font(hb.Face(file(*key).read_bytes())))
        line['glyphs'] = outline(*fonts[key], line['text'])
    (out / 'outlines.json').write_text(json.dumps(lines, ensure_ascii=False, separators=(',', ':')))
    print(len(jobs), 'fonts,', len(lines), 'lines')
