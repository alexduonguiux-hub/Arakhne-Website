"""Outlines of the text the spider spins, and of the headlines that carry cobwebs, in src/data/outlines.json.
Run it again when that text changes, in index.html or in src/data/cobwebs.json. fonts.py runs it too.

needs: pip install fonttools brotli uharfbuzz skia-pathops
usage: python3 scripts/outlines.py
"""
import html, json, re
from io import BytesIO
from pathlib import Path
import pathops
import uharfbuzz as hb
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parent.parent
upright, italic = (root / 'public/fonts' / f'ZenArakhne-{n}wght.woff2' for n in ('', 'Italic-'))
page = (root / 'index.html').read_text()
plain = lambda markup: html.unescape(re.sub(r'<[^>]+>', ' ', markup)).upper()

def outline(source, weight, text, features):
    """One list of glyphs per word: [place in the word of its first letter, x, contours]; a contour is a list of lines and quadratics."""
    m = instantiateVariableFont(TTFont(source), {'wght': weight})
    m.flavor = None; raw = BytesIO(); m.save(raw)
    font, glyphs, order = hb.Font(hb.Face(raw.getvalue())), m.getGlyphSet(), m.getGlyphOrder()
    buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(font, buf, {'rclt': 0, **features})
    words, x, first = [], None, 0
    for info, at in zip(buf.glyph_infos, buf.glyph_positions):
        if text[info.cluster].isspace(): x = None; continue
        if x is None: words.append([]); x, first = 0, info.cluster
        path = pathops.Path(); glyphs[order[info.codepoint]].draw(path.getPen(glyphSet=glyphs)); path.simplify(fix_winding=True)
        pen = DecomposingRecordingPen(glyphs); path.draw(pen)
        place = lambda points: [round(v) for px, py in points for v in (px + x + at.x_offset, py + at.y_offset)]
        contours = []
        for op, points in pen.value:
            if op == 'closePath': continue
            if op == 'moveTo': contours.append([place(points)]); continue
            if points[-1] is None:  # only off-curve points: start half-way between two
                (ax, ay), (bx, by) = points[-2], points[0]
                points = (*points[:-1], ((ax + bx) / 2, (ay + by) / 2))
                contours.append([place(points[-1:])])
            # Split at implied on-curve points, so each entry is a line (2 numbers) or one quadratic (4).
            while op == 'qCurveTo' and len(points) > 2:
                (ax, ay), (bx, by) = points[0], points[1]
                contours[-1].append(place([points[0], ((ax + bx) / 2, (ay + by) / 2)])); points = points[1:]
            contours[-1].append(place(points))
        words[-1].append([info.cluster - first, x, contours])
        x += at.x_advance
    return words

shapes = lambda words: [[contours for _, _, contours in word] for word in words]
title = plain(re.search(r'hero__title">(.*?)</h1>', page, re.S).group(1))
menu = [plain(t) for t in re.findall(r'<a href="#\w+">([^<]*)</a>', re.search(r'id="menu".*?</dialog>', page, re.S).group(0))]
prices = [(slanted, plain(name), plain(price)) for slanted, name, price in re.findall(r'<p class="display( italic)?">([^<]*)<span>([^<]*)</span></p><a class="btn"', page)]
# Headlines with cobwebs, besides the title: where to find each in the page, and its text in index.html.
headlines = {
    '.count p:not(.count__end)': r'<p class="display italic">(.*?)</p>', '.count__end': r'count__end">(.*?)</p>',
    '.languages h2': r'id="languages">\s*<h2 class="display">(.*?)</h2>', '.specimens__set .display': r'specimens__set">\s*<p class="display"[^>]*>(.*?)</p>',
    '.thread__title': r'thread__title">(.*?)</h2>',
    '.foot__name': r'foot__name">(.*?)</p>',
}
spots = {s['in']: bool(s.get('italic')) for s in json.loads((root / 'src/data/cobwebs.json').read_text())}
assert set(spots) == {'.hero__title', '.menu nav', *headlines}, spots
data = {
    'unitsPerEm': TTFont(upright)['head'].unitsPerEm,
    'headlines': [],
    'title': {'words': title.split(), 'outlines': shapes(outline(upright, 400, title, {}))},
    'menu': [{'text': t, 'outlines': shapes(outline(upright, 400, t, {}))[0], 'slanted': shapes(outline(italic, 400, t, {}))[0]} for t in menu], # slanted under the pointer
    'prices': [],
}
# The price has a line of its own on a narrow screen: `price` says which glyph it begins with, and where.
for slanted, name, price in prices:
    line, = outline(italic if slanted else upright, 400, name + price, {'case': 1, 'zero': 1, 'liga': 0, 'calt': 0})
    first = next(i for i, (cluster, _, _) in enumerate(line) if cluster == len(name))
    data['prices'].append({'text': name + price, 'price': [first, line[first][1]], 'outlines': [contours for _, _, contours in line]})
for where, pattern in headlines.items():
    text = plain(re.search(pattern, page, re.S).group(1))
    data['headlines'].append({'in': where, 'words': text.split(), 'outlines': outline(italic if spots[where] else upright, 400, text, {'zero': 1} if 'specimens' in where else {})})
(root / 'src/data/outlines.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
print(len(data['title']['words']), 'title words,', [p['text'] for p in data['menu'] + data['prices']], [h['words'] for h in data['headlines']])
