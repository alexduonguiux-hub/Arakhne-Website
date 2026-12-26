// Makes the specimen: node specimen/build.mjs → specimen/Zen-Arakhne-Specimen.pdf
// The pages are index.html beside this file; they draw their spiders and their silk with the modules of
// the site. Needs Python with what fonts.py and paper.py ask for, and Playwright with its Chromium.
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

const server = await createServer({ root: here('..'), server: { port: 0 }, logLevel: 'error' })
await server.listen()
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
  page.on('pageerror', error => { throw error })
  await page.goto(`http://localhost:${server.httpServer.address().port}/specimen/index.html`)
  await page.waitForFunction('window.ready', null, { timeout: 60000 })
  await page.pdf({ path: out, width: '1920px', height: '1080px', printBackground: true, preferCSSPageSize: true, tagged: true })
} finally {
  await browser.close()
  await server.close()
}
python('finish.py', out)
console.log(out, (statSync(out).size / 1e6).toFixed(1), 'MB')
