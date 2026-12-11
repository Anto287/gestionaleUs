import { chromium } from 'playwright'
import { createServer } from 'vite'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { mockDrive } from './fixtures.mjs'

const baseline = process.argv[2]
if (!baseline || resolve(baseline) === process.cwd()) throw Error('Indicare il percorso di un secondo checkout di riferimento')
const servers = []
const differences = []
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
try {
  const pages = []
  for (const root of [baseline, '.']) {
    const port = 5290 + pages.length
    const server = await createServer({
      root: resolve(root), cacheDir: resolve('node_modules/.cache/visual-' + port),
      server: { host: '127.0.0.1', port, strictPort: true },
    })
    servers.push(server)
    await server.listen()
    const page = await browser.newPage({ reducedMotion: 'reduce', serviceWorkers: 'block' })
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
    await mockDrive(page)
    await page.goto('http://127.0.0.1:' + port + '/#/rosa')
    await page.locator('.app-container .page-header').waitFor()
    pages.push(page)
  }
  for (const route of ['rosa', 'conti', 'spese', 'partite', 'social']) {
    await Promise.all(pages.map(async page => {
      await page.goto(page.url().split('#')[0] + '#/' + route)
      await page.waitForTimeout(500)
      await page.locator('.app-container .page-header').waitFor()
    }))
    for (const width of [390, 768, 1440]) {
      const images = await Promise.all(pages.map(async page => {
        await page.setViewportSize({ width, height: 900 })
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(900)
        return page.screenshot({ animations: 'disabled', caret: 'hide' })
      }))
      const name = route + '-' + width
      console.log(name, images[0].equals(images[1]) ? 'uguale' : 'da verificare')
      if (!images[0].equals(images[1])) {
        differences.push(name)
        await mkdir('/tmp/us-visual', { recursive: true })
        for (const [i, image] of images.entries()) await writeFile('/tmp/us-visual/' + name + '-' + i + '.png', image)
      }
    }
  }
  if (differences.length) throw Error('Confrontare le immagini in /tmp/us-visual per ' + differences.join(', '))
} finally {
  await browser.close()
  await Promise.all(servers.map(s => s.close()))
}
