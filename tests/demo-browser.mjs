import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({
  mode: 'demo',
  server: { host: '127.0.0.1', port: 5199, strictPort: true },
})
await server.listen()
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    headless: true,
  })
  for (const width of [320, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.hostname === '127.0.0.1') return route.continue()
      if (url.hostname.includes('script.google')) errors.push('Chiamata a Drive')
      return route.abort()
    })
    await page.goto('http://127.0.0.1:5199/tests/demo.html')
    const apri = page.getByText('Demo · Cerca e verifica', { exact: true })
    await apri.click()
    await page.getByLabel('Ricerca globale').fill('Gianmarco')
    await page
      .getByText(/Rosa · Gianmarco/)
      .first()
      .waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    await page.keyboard.press('Escape')
    await page.evaluate(async () => {
      const store = await import('/src/core/api/driveStore.ts')
      const { season } = (await import('/src/config.ts')).config
      const righe = await store.list('partite', season)
      if (righe.length !== 5) throw Error('Fixture mancanti')
      await store.remove('partite', season, 'p0')
      const journal = await import('/src/core/storage/journal.ts')
      await journal.sincronizza()
    })
    await page.reload()
    await apri.click()
    await page.getByRole('button', { name: 'Cestino', exact: true }).click()
    await page.getByRole('button', { name: 'Ripristina', exact: true }).click()
    await Promise.all([
      page.waitForEvent('load'),
      page.locator('.ant-popconfirm button.ant-btn-primary').click(),
    ])
    await apri.waitFor()
    assert.equal(await page.evaluate(() => JSON.parse(localStorage['us-demo:2026/27/partite']).length), 5)
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Demo isolata, ricerca, cancellazione e ripristino a 320/768/1440 px')
} finally {
  await browser?.close()
  await server.close()
}
