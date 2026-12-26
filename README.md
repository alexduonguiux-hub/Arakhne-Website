# Zen Arakhne

One-page site for the Zen Arakhne typeface. The spider and her web are a live 3D model (WebGL) that moves through the Figma storyboard as the page scrolls.

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build
```

`dist/` is a static site with relative paths, so any host or sub-folder works.

Every push to the default branch is built and put on GitHub Pages by `.github/workflows/pages.yml`. For that, Settings > Pages > Source has to be "GitHub Actions".

## Where things are

| | |
|---|---|
| `index.html` | All copy, prices and buy links |
| `src/style.css` | Layout and type; `--u` is one pixel of the 1512 × 982 frames |
| `src/stage/story.js` | The storyboard: position, zoom, pose and page colour for each beat and each transition |
| `src/stage/stage.js` | Scroll → picture, her pace, the pendulum, and the pointer (pull a strand, the thread or her) |
| `src/stage/intro.js`, `script.js`, `letters.js` | The opening, and writing in silk: strands shot at the outlines of the title, the prices and the menu |
| `src/stage/title.js`, `weave.js` | The hero title as a part of her web: strands drawn aside to the corners of the letters and tied there, finer rings from outline to outline, outlines pulled out where a thread holds on to them. The text itself lies over it, transparent, to be read and selected. The letters fill in with ink; with `?title=outline` in the address they stay open |
| `src/stage/legs.js` | Her eight legs: where each foot belongs in the design's own poses, and how the joints fold to put a foot somewhere else |
| `src/stage/walk.js` | Her gait: two sets of four legs in turn (4-2-3-1 up each side), feet on the strands and clear of each other |
| `src/stage/hang.js` | Her legs on the thread: hind legs letting out or drawing silk hand over hand, the rest feeling the air, and the start when she is touched |
| `src/stage/whims.js` | What she does of her own accord while nobody scrolls: up and down her thread, round on it, feeling about, cleaning a leg, shifting her stance |
| `src/stage/sound.js`, `src/ui/sound.js` | What she sounds like, and the switch in the nav. Claws, silk, the thread giving way, air, crickets in the dark: each is set off by what is on the screen. On unless it has been turned off (remembered). Browsers keep a page silent until the first click, tap or key; where this one does, `src/ui/gate.js` asks for that click before the opening, so that it is heard too. None of it with reduced motion |
| `public/sounds/` | The recordings, all CC0; `CREDITS.md` there says whose. Cut by `scripts/sounds.py` |
| `src/stage/net.js`, `silk.js`, `thread.js` | Spring physics of the web and of the dragline, and the hair-fine threads the web is seen as |
| `src/stage/strands.js` | Courses of threads, ready to be drawn as ribbons a pixel or so wide |
| `src/stage/menu.js` | The menu: the page goes dark, she stays where she is, always on a thread (a new one if she had cut hers), and shoots the links out of silk |
| `src/stage/poster.js`, `crawl.js`, `cobweb.js`, `wisps.js` | The specimen poster: the spider crawling about on the page, the old cobwebs over it, and the torn veils that blow about as the page scrolls |
| `src/stage/drapes.js` | The same cobwebs and loose silk, scattered over some letters of the headlines and of the menu, where they are spun along with the links; `src/data/cobwebs.json` says where |
| `src/stage/model.js` | Reads the packed model, places its joints, and opens the web as she spins it |
| `src/stage/renderer.js` | WebGL drawing: her ink marks, and silk as threads |
| `src/ui/` | Menu, type tester (its invitation writes itself until somebody writes there), glyph viewer and its outline drawing |
| `src/data/`, `public/glyphs/` | Glyph names, outlines and contours, written by `scripts/fonts.py` and `scripts/outlines.py` |

## Storyboard

| Beat | Section | What she does |
|---|---|---|
| – | Opening | swings down and shoots the hero title out of silk, contour by contour; each word fills in with ink once it is whole |
| 0 | Hero | when the title is whole the camera moves round her in one slow arc and her web opens under her, tied to the letters; she takes hold of it, cuts the thread at her tail and strolls about on it |
| 0 → 1 | Hero | crawls down across the title, which climbs with the web it is part of, and off to the lower left |
| 1 → 2 | 1,448 glyphs | the page carries the title and its web off, and she walks out after them; the numbers are pushed in from both sides, line after line, with no web behind them, and she comes down on a new thread in the corner they leave free |
| 2 → 3 | Myth | on the same thread she swings over to the middle in one long arc, and comes closer |
| 3 → 4 | Languages | zoom in, the web bursts open, the page goes dark |
| 4 → 5 | Specimens | crawls off to the right and down past the corner, the web stays |
| 5 → 6 | Tester | the web closes |
| 6 | Glyphs | a web is spun behind the guides of the viewer, faint, thinning out before the sheet |
| 6 → 7 | Take the thread | the viewer leaves and that web grows until it fills the screen, where it stays to the end of the page; she crawls in over it from the upper left |
| 7 → 8 | Pricing | the camera closes in on her as she crawls; the first volley of silk throws it back, and she writes the prices on her way across to the lower right, always on the web |
| 8 → 9 | FAQ | crawls down off the screen; the web stays, fainter, under the questions, and now and then she comes by, across from one side or the other |

The opening plays when someone arrives at the top of the page. It is skipped for deep links and for reduced motion; scrolling, clicking or a key speeds it up.

## Regenerating assets

The source model is not in the repository. Put the export at `model/Vespera-Ink.glb`, then:

```bash
npm run model
```

It also draws the markings on her back and belly, those of a garden cross spider, in her own ink dots: `scripts/markings.mjs` says where. On a dark page the dots are light, so there the pale marks are drawn instead of the dark ones.

After a change to the headlines, the menu, the price lines or `cobwebs.json`:

```bash
python3 scripts/outlines.py
```

The sounds, out of real recordings:

```bash
npm pack game-sound-effects@0.2.6 && tar -xzf game-sound-effects-0.2.6.tgz
python3 scripts/sounds.py package/public/sounds
```

The old paper of the specimen poster, in two pictures of the same sheet, printed black and bare (needs `pip install numpy pillow`):

```bash
python3 scripts/paper.py
```

After a new version of the fonts (both need `pip install fonttools brotli uharfbuzz skia-pathops`):

```bash
python3 scripts/fonts.py ZenArakhne.woff2 ZenArakhne-Italic.woff2 ZenDS-VF.woff2 folder-of-static-otfs
```

It prints how many glyphs, ligatures, contextual alternatives and characters the font has, for the numbers in `index.html`. The folder holds `ZenArakhne-Regular.otf`, `-Medium`, `-Bold` and their italics; the glyph viewer shows their nodes and handles.

## Specimen PDF

`specimen/Zen-Arakhne-Specimen.pdf`: 23 pages, 16:9. Its pages are `specimen/index.html`, which draws the spider and all silk with the modules in `src/stage/`: she is a picture, the webs and cobwebs are vector threads, and the text is live text. `cobwebs.js` says where cobwebs hang, and `lines.json` holds the big lines they hang on.

`specimen/Zen-Arakhne-Thumbnail.jpg` is the cover as a square, 2160 × 2160 px, from `specimen/thumbnail.html`. The same command makes both.

```bash
node specimen/build.mjs
```

It needs Playwright with Chromium, and `pip install fonttools brotli uharfbuzz skia-pathops numpy pillow pikepdf`. What it makes on the way, static fonts among them, stays in `specimen/.build/`, out of the repository.
