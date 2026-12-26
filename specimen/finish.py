"""Finishes the PDF that Chromium has printed: title, author, how it opens. build.mjs runs it (needs pikepdf)."""
import sys

import pikepdf

path = sys.argv[1]
with pikepdf.open(path, allow_overwriting_input=True) as pdf:
    with pdf.open_metadata(set_pikepdf_as_editor=False) as meta:
        meta['dc:title'] = 'Zen Arakhne — Specimen'
        meta['dc:creator'] = ['Đìzai Studio']
        meta['dc:description'] = 'Type specimen of Zen Arakhne, Version 1.000'
        meta['dc:rights'] = '© 2026 Đìzai Studio'
    pdf.docinfo['/Title'] = 'Zen Arakhne — Specimen'
    pdf.docinfo['/Author'] = 'Đìzai Studio'
    pdf.Root.PageLayout = pikepdf.Name.SinglePage
    pdf.Root.ViewerPreferences = pikepdf.Dictionary(DisplayDocTitle=True, FitWindow=True)
    pdf.save(path, compress_streams=True, recompress_flate=True, object_stream_mode=pikepdf.ObjectStreamMode.generate)
