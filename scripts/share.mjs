// The picture that comes with a link to the page, public/share.jpg: the spider in the dark, as the stage
// shows her behind the languages, with the name under her. 1200 × 630, from twice the size.
//
// needs: npm run dev, playwright with its Chromium
// usage: node scripts/share.mjs [http://localhost:5173/] [seconds to wait: she never holds quite still] [file]
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const { chromium } = createRequire(import.meta.url)('playwright')
const url = process.argv[2] ?? 'http://localhost:5173/', out = process.argv[4] ?? fileURLToPath(new URL('../public/share.jpg', import.meta.url))

const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 })
await page.goto(`${url}#languages`)
await page.waitForFunction(() => document.documentElement.dataset.stage === 'ready')
await page.evaluate(() => {
  const name = document.createElement('p')
  name.className = 'display'
  name.textContent = 'Zen Arakhne'
  name.style.cssText = 'position: fixed; z-index: 9; left: 0; right: 0; bottom: 44px; margin: 0; font-size: 188px; text-align: center; white-space: nowrap; color: rgb(237 235 230)'
  document.body.append(name)
  // Behind the languages she is dimmed; here she is not.
  document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0"><filter id="clear" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="linear" slope="1.6"/><feFuncG type="linear" slope="1.6"/><feFuncB type="linear" slope="1.6"/><feFuncA type="linear" slope="1.6"/></feComponentTransfer></filter></svg>')
  const style = document.createElement('style')
  style.textContent = 'main { visibility: hidden !important } .nav, .jump { display: none !important } #stage { filter: url(#clear) }'
  document.head.append(style)
  document.documentElement.style.scrollBehavior = 'auto'
  scrollTo(0, document.querySelector('#languages').offsetTop)
})
await page.waitForTimeout(1000 * (process.argv[3] ?? 4.4)) // until she has come down
const picture = (await page.screenshot({ type: 'png' })).toString('base64')
const small = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
await small.setContent(`<body style="margin:0"><img width="1200" height="630" src="data:image/png;base64,${picture}">`)
await small.waitForFunction(() => document.images[0].complete)
await small.screenshot({ path: out, type: 'jpeg', quality: 88 })
await browser.close()
