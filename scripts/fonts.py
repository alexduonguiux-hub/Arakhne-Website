"""Builds the web fonts in public/fonts and the files in src/data from the source fonts.

needs: pip install fonttools brotli uharfbuzz skia-pathops
usage: python3 scripts/fonts.py ZenArakhne.woff2 ZenArakhne-Italic.woff2 ZenDS-VF.woff2 folder-of-static-otfs
"""
import json, sys, unicodedata
from pathlib import Path
from fontTools.ttLib import TTFont, newTable
from fontTools.subset import Subsetter, Options
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parent.parent
upright, italic, label, statics = sys.argv[1:5]
out = root / 'public/fonts'
out.mkdir(parents=True, exist_ok=True)

# The fonts carry no hints. A gasp table tells Windows to smooth them at every size, up and down as well as across.
def smooth(font):
    font['gasp'] = gasp = newTable('gasp')
    gasp.version, gasp.gaspRange = 1, {0xFFFF: 0x000F}
    return font

for source, name in ((upright, 'ZenArakhne-wght'), (italic, 'ZenArakhne-Italic-wght')):
    f = smooth(TTFont(source, recalcTimestamp=False)); f.flavor = 'woff2'; f.save(out / f'{name}.woff2')

# ZenDS only sets small labels, so one weight and Latin-1 with Đ are enough.
f = TTFont(label)
instantiateVariableFont(f, {'wght': 400, 'slnt': 0}, inplace=True)
opt = Options(); opt.flavor = 'woff2'; opt.layout_features = ['kern', 'case', 'ccmp']; opt.name_IDs = ['*']
s = Subsetter(opt)
s.populate(unicodes=[*range(0x20, 0x7F), 0xA0, 0xA9, 0xB7, *range(0xC0, 0x100), 0x110, 0x111, 0x2013, 0x2014, 0x2019, 0x2192])
s.subset(f)
smooth(f).flavor = 'woff2'
f.save(out / 'ZenDS-label.woff2')

# Character groups for the glyph overview, read from the font itself.
f = TTFont(upright)
cmap = f.getBestCmap()
groups = {k: [] for k in ('Uppercase', 'Lowercase', 'Accented uppercase', 'Accented lowercase', 'Extended uppercase', 'Extended lowercase', 'Modifier letters', 'Figures', 'Currency', 'Punctuation & symbols')}
late = {'\ua7cb': ('Lu', 'LATIN CAPITAL LETTER RAMS HORN'), '\u20c0': ('Sc', 'SOM SIGN')} # younger than the Unicode data of some Pythons
kind_of = lambda ch: late[ch][0] if ch in late else unicodedata.category(ch)
name_of = lambda ch: late[ch][1] if ch in late else unicodedata.name(ch, '')
for cp in sorted(cmap, key=lambda cp: 0x245F if cp == 0x24EA else cp): # the circled zero goes before the circled one
    ch = chr(cp); cat = kind_of(ch)
    if cat[0] in 'ZC' or cat in ('Mn', 'Sk'): continue
    if cat in ('Lu', 'Lt', 'Ll', 'Lo'):
        # A letter with a mark comes apart into the two; what does not is a letter of its own.
        kind = 'Uppercase' if cat in ('Lu', 'Lt') else 'Lowercase'
        groups[kind if cp < 0x80 else ('Accented ' if len(unicodedata.normalize('NFD', ch)) > 1 else 'Extended ') + kind.lower()].append(ch)
    elif cat == 'Lm': groups['Modifier letters'].append(ch)
    elif cat[0] == 'N': groups['Figures'].append(ch)
    elif cat == 'Sc': groups['Currency'].append(ch)
    else: groups['Punctuation & symbols'].append(ch)

# Shape every letter pair: some are set as one glyph, a ligature, in others the letters
# take the forms they have next to each other.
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
ligatures = [p for p in pairs if len(shape(p)) == 1]
alternates = [p for p in pairs if p not in ligatures and shape(p) != shape(p, liga=0, calt=0)]
kinds = list(groups.items())
groups_out = [list(g) for g in (*kinds[:2], ('Ligatures', ligatures), ('Contextual pairs', alternates), *kinds[7:9], *kinds[2:7], kinds[9])]

# The figures of the page: every glyph, the ligatures, and the forms that letters take on beside
# others, which are all that the lookups of the contextual feature can put in.
def swapped(indices, seen):
    """The glyphs these lookups can put in for a single other one, by themselves or through the ones they call."""
    out = set()
    for i in set(indices) - seen:
        seen.add(i)
        for table in f['GSUB'].table.LookupList.Lookup[i].SubTable:
            table = getattr(table, 'ExtSubTable', table)
            if table.LookupType == 1: out |= set(table.mapping.values())
            elif table.LookupType in (5, 6): out |= swapped(called(table), seen)
    return out
def called(node):
    if isinstance(node, list): return [i for item in node for i in called(item)]
    if not hasattr(node, '__dict__'): return []
    return ([node.LookupListIndex] if hasattr(node, 'LookupListIndex') else []) + [i for value in vars(node).values() for i in called(value)]
calt = [i for r in f['GSUB'].table.FeatureList.FeatureRecord if r.FeatureTag == 'calt' for i in r.Feature.LookupListIndex]
arrows = {cmap[cp] for cp in range(0x2190, 0x219A) if cp in cmap} # they only move up beside a capital: no form of a letter
forms = {g for g in swapped(calt, set()) if g.split('.')[0] not in arrows}
print(f"{len(f.getGlyphOrder()):,} glyphs, {len(ligatures)} ligatures, {len(forms)} contextual alternatives, {len(cmap)} characters")
glyf = f['glyf']
top = lambda ch: glyf[cmap[ord(ch)]].yMax
metrics = {
    'unitsPerEm': f['head'].unitsPerEm, 'lineTop': f['hhea'].ascent,
    'Ascender': top('l'), 'Cap height': f['OS/2'].sCapHeight, 'X-height': f['OS/2'].sxHeight, 'Baseline': 0,
    'Descender': glyf[cmap[ord('p')]].yMin,
}
names = {ch: name_of(ch) for _, chars in groups_out for ch in chars if len(ch) == 1}
(root / 'src/data').mkdir(parents=True, exist_ok=True)
(root / 'src/data/glyphs.json').write_text(json.dumps({'metrics': metrics, 'names': names, 'groups': groups_out}, ensure_ascii=False))
print([(k, len(v)) for k, v in groups_out], metrics)

# Outlines of the title, the menu, the prices and the headlines with cobwebs.
import runpy
runpy.run_path(str(root / 'scripts/outlines.py'))

# Contours of everything on the glyph sheet, in the cubic curves they were drawn with, for
# the outline shown on hover. One file per style, loaded when needed. An entry is
# [ops, [regular, medium, bold, semibold]]: medium and bold as the way from regular, SemiBold as
# what it is off half-way between those two, if it is at all. The few glyphs whose points differ
# from weight to weight have four [ops, points] instead.
from fontTools.pens.qu2cuPen import Qu2CuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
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
for style, names in (('normal', ('Regular', 'Medium', 'SemiBold', 'Bold')), ('italic', ('Italic', 'MediumItalic', 'SemiBoldItalic', 'BoldItalic'))):
    masters = [contours((Path(statics) / f'ZenArakhne-{n}.otf').read_bytes()) for n in names]
    entries, apart = [], 0
    for text in (t for _, chars in groups_out for t in chars):
        drawn = [draw(text) for draw in masters]
        if len({ops for ops, _ in drawn}) == 1:
            first, medium, semibold, bold = (points for _, points in drawn)
            way = [[b - a for a, b in zip(first, points)] for points in (medium, bold)]
            off = [s - a - (m + b) // 2 for a, m, b, s in zip(first, *way, semibold)]
            entries.append([drawn[0][0], [first, *way, *([off] if any(off) else [])]])
        else:
            entries.append(drawn); apart += 1
    path = root / f'public/glyphs/{style}.json'
    path.write_text(json.dumps(entries, separators=(',', ':')))
    print(path.name, len(entries), 'entries,', apart, 'with their own points per weight,', path.stat().st_size // 1024, 'KB')
