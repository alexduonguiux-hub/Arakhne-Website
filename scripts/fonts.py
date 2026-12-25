"""Builds the web fonts in public/fonts and the files in src/data from the source fonts.

needs: pip install fonttools brotli uharfbuzz skia-pathops
usage: python3 scripts/fonts.py ZenArakhne.woff2 ZenArakhne-Italic.woff2 ZenDS-VF.woff2 folder-of-static-otfs
"""
import json, shutil, sys, unicodedata
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parent.parent
upright, italic, label, statics = sys.argv[1:5]
out = root / 'public/fonts'
out.mkdir(parents=True, exist_ok=True)
shutil.copyfile(upright, out / 'ZenArakhne-wght.woff2')
shutil.copyfile(italic, out / 'ZenArakhne-Italic-wght.woff2')

# ZenDS only sets small labels, so one weight and Latin-1 with Đ are enough.
f = TTFont(label)
instantiateVariableFont(f, {'wght': 400, 'slnt': 0}, inplace=True)
opt = Options(); opt.flavor = 'woff2'; opt.layout_features = ['kern', 'case', 'ccmp']; opt.name_IDs = ['*']
s = Subsetter(opt)
s.populate(unicodes=[*range(0x20, 0x7F), 0xA0, 0xA9, 0xB7, *range(0xC0, 0x100), 0x110, 0x111, 0x2013, 0x2014, 0x2019, 0x2192])
s.subset(f)
f.flavor = 'woff2'
f.save(out / 'ZenDS-label.woff2')

# Character groups for the glyph overview, read from the font itself.
f = TTFont(upright)
cmap = f.getBestCmap()
groups = {k: [] for k in ('Uppercase', 'Lowercase', 'Figures', 'Punctuation & symbols')}
accented = {'Uppercase': [], 'Lowercase': []}
for cp in sorted(cmap):
    ch = chr(cp); cat = unicodedata.category(ch)
    if cat[0] in 'ZC' or cat in ('Mn', 'Sk', 'Lm'): continue
    if cat in ('Lu', 'Ll', 'Lo'):
        kind = 'Uppercase' if cat == 'Lu' else 'Lowercase'
        (groups[kind] if cp < 0x80 else accented[kind]).append(ch)
    elif cat[0] == 'N': groups['Figures'].append(ch)
    else: groups['Punctuation & symbols'].append(ch)

# Ligatures and contextual alternates are glyph swaps in this font, so shape every
# letter pair and keep the ones a feature changes.
from io import BytesIO
from string import ascii_lowercase, ascii_uppercase
import uharfbuzz as hb
raw = BytesIO(); f.flavor = None; f.save(raw)
font = hb.Font(hb.Face(raw.getvalue()))
def shape(text, **features):
    buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties()
    hb.shape(font, buf, {'rclt': 0, **features})
    return [g.codepoint for g in buf.glyph_infos]
pairs = [a + b for case in (ascii_uppercase, ascii_lowercase) for a in case for b in case]
ligatures = [p for p in pairs if shape(p, liga=1, calt=0) != shape(p, liga=0, calt=0)]
alternates = [p for p in pairs if p not in ligatures and shape(p) != shape(p, liga=0, calt=0)]
groups_out = [
    ['Uppercase', groups['Uppercase']], ['Lowercase', groups['Lowercase']], ['Ligatures', ligatures],
    ['Contextual alternates', alternates],
    ['Figures', groups['Figures']], ['Accented uppercase', accented['Uppercase']],
    ['Accented lowercase', accented['Lowercase']], ['Punctuation & symbols', groups['Punctuation & symbols']],
]
glyf = f['glyf']
top = lambda ch: glyf[cmap[ord(ch)]].yMax
metrics = {
    'unitsPerEm': f['head'].unitsPerEm, 'lineTop': f['hhea'].ascent,
    'Ascender': top('l'), 'Cap height': f['OS/2'].sCapHeight, 'X-height': f['OS/2'].sxHeight, 'Baseline': 0,
    'Descender': glyf[cmap[ord('p')]].yMin,
}
names = {ch: unicodedata.name(ch, '') for _, chars in groups_out for ch in chars if len(ch) == 1}
(root / 'src/data').mkdir(parents=True, exist_ok=True)
(root / 'src/data/glyphs.json').write_text(json.dumps({'metrics': metrics, 'names': names, 'groups': groups_out}, ensure_ascii=False))
print([(k, len(v)) for k, v in groups_out], metrics)

# Outlines of the hero title (word by word), the menu and the price lines, for the silk
# the spider spins them from, and of the letters that carry a cobweb. The text is read
# from index.html and src/data/cobwebs.json.
import re, html
import pathops
from fontTools.pens.recordingPen import DecomposingRecordingPen
page = (root / 'index.html').read_text()
plain = lambda markup: html.unescape(re.sub(r'<[^>]+>', ' ', markup)).upper()

def outline(source, weight, text, features):
    """One list of glyphs per word; a glyph is a list of contours, a contour a list of lines and quadratics."""
    m = instantiateVariableFont(TTFont(source), {'wght': weight})
    m.flavor = None; raw = BytesIO(); m.save(raw)
    font, glyphs, order = hb.Font(hb.Face(raw.getvalue())), m.getGlyphSet(), m.getGlyphOrder()
    buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(font, buf, {'rclt': 0, **features})
    words, x = [], None
    for info, at in zip(buf.glyph_infos, buf.glyph_positions):
        if text[info.cluster].isspace(): x = None; continue
        if x is None: words.append([]); x = 0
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
        words[-1].append(contours)
        x += at.x_advance
    return words

title = plain(re.search(r'hero__title">(.*?)</h1>', page, re.S).group(1))
menu = [plain(t) for t in re.findall(r'<a href="#\w+">([^<]*)</a>', re.search(r'id="menu".*?</dialog>', page, re.S).group(0))]
prices = re.findall(r'<p class="display( italic)?">([^<]*)</p><a class="btn"', page)
spots = json.loads((root / 'src/data/cobwebs.json').read_text())
data = {
    'unitsPerEm': metrics['unitsPerEm'],
    'cobwebs': [outline(italic if s.get('italic') else upright, 400, s['text'], {'zero': 1})[0] for s in spots],
    'title': {'words': title.split(), 'outlines': outline(upright, 400, title, {})},
    'menu': [{'text': t, 'outlines': outline(upright, 400, t, {})[0]} for t in menu],
    'prices': [{'text': plain(t), 'outlines': outline(italic if slanted else upright, 400, plain(t), {'case': 1, 'zero': 1, 'liga': 0, 'calt': 0})[0]} for slanted, t in prices],
}
(root / 'src/data/outlines.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
print(len(data['title']['words']), 'title words,', [p['text'] for p in data['menu'] + data['prices']])

# Contours of everything on the glyph sheet, in the cubic curves they were drawn with, for
# the outline shown on hover. One file per style, loaded when needed. An entry is
# [ops, [regular, medium, bold]]; SemiBold lies half-way between the last two. The few glyphs
# whose points differ from weight to weight have four [ops, points] instead.
from fontTools.pens.qu2cuPen import Qu2CuPen
def contours(source):
    """A function that gives the pen moves (M, L, C) and points of a text set in this font."""
    face = TTFont(BytesIO(source)); font, glyphs, order = hb.Font(hb.Face(source)), face.getGlyphSet(), face.getGlyphOrder()
    def draw(text):
        buf = hb.Buffer(); buf.add_str(text); buf.guess_segment_properties(); hb.shape(font, buf, {'rclt': 0})
        ops, points, x = '', [], 0
        for info, at in zip(buf.glyph_infos, buf.glyph_positions):
            pen = DecomposingRecordingPen(glyphs); glyph = glyphs[order[info.codepoint]]
            # Quadratics are gathered back into the cubics they were cut from.
            glyph.draw(pen if 'CFF ' in face else Qu2CuPen(pen, 1, all_cubic=True))
            for op, args in pen.value:
                if op == 'closePath': continue
                ops += {'moveTo': 'M', 'lineTo': 'L', 'curveTo': 'C'}[op]
                points += [(px + x + at.x_offset, py + at.y_offset) for px, py in args]
            x += at.x_advance
        return ops, [round(v) for p in points for v in p]
    return draw
(root / 'public/glyphs').mkdir(parents=True, exist_ok=True)
for style, source, names in (('normal', upright, ('Regular', 'Medium', 'Bold')), ('italic', italic, ('Italic', 'MediumItalic', 'BoldItalic'))):
    masters = [contours((Path(statics) / f'ZenArakhne-{n}.otf').read_bytes()) for n in names]
    m = instantiateVariableFont(TTFont(source), {'wght': 600}); m.flavor = None; raw = BytesIO(); m.save(raw)
    semibold, entries, apart = contours(raw.getvalue()), [], 0
    for text in (t for _, chars in groups_out for t in chars):
        drawn = [draw(text) for draw in masters]
        if len({ops for ops, _ in drawn}) == 1:
            first = drawn[0][1]
            entries.append([drawn[0][0], [first, *([b - a for a, b in zip(first, points)] for _, points in drawn[1:])]])
        else:
            drawn.insert(2, semibold(text)); entries.append(drawn); apart += 1
    path = root / f'public/glyphs/{style}.json'
    path.write_text(json.dumps(entries, separators=(',', ':')))
    print(path.name, len(entries), 'entries,', apart, 'with their own points per weight,', path.stat().st_size // 1024, 'KB')
