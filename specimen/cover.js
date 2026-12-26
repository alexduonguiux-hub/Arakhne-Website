import { hangOver, node, outline, sheet, trace } from './silk.js'
import { drawSpider } from './spider.js'

// What the cover, the back and the thumbnail share.
export const CREAM = '#edebe6', INK = '#121212'
let books = 0

/** Puts her on a page, her middle at x, y, `size` px to the metre; answers with where her thread leaves her. */
export function spider(page, x, y, size, shot = {}, { sharp = 2.4, opacity = 1 } = {}) {
  const { url, side, tip } = drawSpider({ size: Math.round(size * sharp), night: page.matches('.night, .cover') ? 1 : 0, ...shot }), img = new Image()
  img.className = 'spider'; img.alt = ''; img.src = url
  Object.assign(img.style, { left: `${x}px`, top: `${y}px`, width: `${side * size}px`, opacity })
  page.append(img)
  return [x + tip[0] * size, y + tip[1] * size]
}

/** The old book: bare letters on black, a spider under them, or in front of them, cobwebs over everything. `letters`: name in lines.json, x, y and em. */
export function old(page, letters, sheets, her, { mirror, front, paper = '' } = {}) {
  const under = sheet(page, 'silk paper'), { offsetWidth: W, offsetHeight: H } = page, id = `bare${++books}`, flip = mirror ? { transform: `translate(${W} 0) scale(-1 1)` } : {}
  const picture = (name, more = {}) => node('image', { href: `./.build/${name}${paper}.jpg`, width: W, height: H, preserveAspectRatio: 'none', ...flip, ...more })
  under.append(picture('ink'))
  if (her) her()
  const type = sheet(page), over = front ? sheet(page) : type, d = letters.map(([line, x, y, em]) => trace(outline(line), x, y, em / 2000)).join('')
  over.style.zIndex = 4
  type.append(node('defs', {}, node('clipPath', { id }, node('path', { d }))), node('g', { 'clip-path': `url(#${id})` }, picture('bare')))
  hangOver(over, sheets, W, d, { ink: CREAM, paper: INK, bite: 1 })
}
