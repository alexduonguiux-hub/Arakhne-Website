// Makes the specimen: node specimen/build.mjs → specimen/Zen-Arakhne-Specimen.pdf, and its cover as a
// square, Zen-Arakhne-Thumbnail.jpg. The pages are index.html and thumbnail.html beside this file; they
// draw their spiders and their silk with the modules of the site. Needs Python with what fonts.py and
// paper.py ask for, and Playwright with its Chromium.
import { execFileSync } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)('playwright')
const here = name => fileURLToPath(new URL(name, import.meta.url)), python = (...args) => execFileSync('python3', args.map((a, i) => (i ? a : here(a))), { stdio: 'inherit' })
const out = here('Zen-Arakhne-Specimen.pdf')

python('fonts.py')
if (!existsSync(here('.build/ink.jpg'))) python('paper.py')
if (!existsSync(here('.build/ink-square.jpg'))) python('paper.py', 'square')

const server = await createServer({ root: here('..'), server: { port: 0 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] })
try {
  const open = async (name, options) => {
    const page = await browser.newPage(options)
    page.on('pageerror', error => { throw error })
    await page.goto(`http://localhost:${server.httpServer.address().port}/specimen/${name}.html`)
    await page.waitForFunction('window.ready', null, { timeout: 60000 })
    return page
  }
  const page = await open('index', { viewport: { width: 1920, height: 1080 } })
  await page.pdf({ path: out, width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true, tagged: true })
  const square = await open('thumbnail', { viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 2 })
  await square.screenshot({ path: here('Zen-Arakhne-Thumbnail.jpg'), type: 'jpeg', quality: 92 })
} finally {
  await browser.close()
  await server.close()
}
python('finish.py', out)
console.log(out, (statSync(out).size / 1e6).toFixed(1), 'MB')
