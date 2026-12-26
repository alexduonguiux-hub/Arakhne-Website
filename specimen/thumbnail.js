import { old, spider } from './cover.js'
import { know } from './silk.js'

// The cover again, for a square and with the name of the font, laid out as in Figma: three lines of letters,
// and she has come out in front of them, where the last line has room.
know(await (await fetch('./.build/outlines.json')).json())
const page = document.querySelector('.page'), em = 377.35
old(page, [['A', 46, 332], ['R', 411.47, 332], ['A', 757.13, 332], ['K', 46, 672], ['H', 402.6, 672], ['N', 769.36, 672], ['E', 46, 1012]].map(l => [...l, em]), [
  { a: [[0, 0.02], [0, 0.44]], b: [[0.02, 0], [0.5, 0]], pull: [0, 0], bow: 0.34, dense: 1, seed: 11 },
  { a: [[0.98, 0], [0.7, 0]], b: [[1, 0.02], [1, 0.34]], pull: [1, 0], bow: 0.36, dense: 0.55, seed: 5 },
  { a: [[1, 0.98], [1, 0.52]], b: [[0.98, 1], [0.54, 1]], pull: [1, 1], bow: 0.33, dense: 1, seed: 23 },
  { a: [[0, 0.98], [0, 0.72]], b: [[0.02, 1], [0.24, 1]], pull: [0, 1], bow: 0.36, dense: 0.4, seed: 37 },
], () => spider(page, 612, 857, 2672, { turn: 0.62, fine: 0.4, walk: { at: 2.35, pace: 0.16 } }, { sharp: 2, opacity: 0.95 }), { front: true, paper: '-square' })
await document.fonts.ready
await Promise.all([...document.querySelectorAll('img')].map(i => i.decode()))
window.ready = true
