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

## Where things are

| | |
|---|---|
| `index.html` | All copy, prices and buy links |
| `src/style.css` | Layout and type; `--u` is one pixel of the 1512 × 982 frames |
| `src/stage/story.js` | The storyboard: position, zoom, clip and page colour for each beat and each transition |
| `src/stage/stage.js` | Scroll → picture, thread, pendulum, pointer, poster |
| `src/stage/model.js` | Plays and blends the model's own clips (Descend, Weave, Ascend, Hold…, Flare) |
| `src/stage/walk.js` | Walks her over the web, feet on the strands |
| `src/stage/renderer.js` | WebGL drawing of the ink marks and silk |
| `src/ui/` | Menu, type tester, glyph sheet |

## Storyboard

| Beat | Section | What she does |
|---|---|---|
| 0 → 1 | Hero | runs down the thread, spins the web (Weave), walks off to the lower left |
| 1 → 2 | 927 glyphs | the camera moves into the web, she leaves the frame |
| 2 → 3 | Myth | the web gathers, she comes down on a new thread |
| 3 → 4 | Languages | zoom in, the web bursts open, the page goes dark |
| 4 → 5 | Specimens | climbs away (Ascend), the web stays |
| 5 → 6 | Tester, glyphs | the web closes |
| 6 → 7 | Take the thread | comes down in front of the text |
| 7 → 8 | Pricing | drops in front of the price list |

## Regenerating assets

The source model is not in the repository. Put the export at `model/Vespera-Ink.glb`, then:

```bash
npm run model
```

After a new version of the fonts (needs `pip install fonttools brotli uharfbuzz`):

```bash
python3 scripts/fonts.py ZenArakhne.woff2 ZenArakhne-Italic.woff2 ZenDS-VF.woff2
```
