import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures, mockDrive } from './fixtures.mjs'

const server = await createServer({
  define: {
    'import.meta.env.VITE_INCREMENTAL': '"true"',
    'import.meta.env.VITE_CHECK_WRITES': '"true"',
    'import.meta.env.VITE_GLOBAL_SEARCH': '"true"',
  },
  server: { host: '127.0.0.1', port: 5298, strictPort: true },
})
await server.listen()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const url = 'http://127.0.0.1:5298'
  await page.goto(url + '/tests/catalogo.html')
  await page.getByText('Presenze').first().waitFor()
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
  }
  const dati = fixtures()
  dati.conti[0].descrizione = 'Acquisto dimostrativo'
  await mockDrive(page, dati)
  const richieste = []
  await page.route('https://script.google.com/**', async route => {
    const body = route.request().postDataJSON()
    if (body.action === 'listAll') {
      richieste.push(body.richieste)
      const liste = body.richieste.map(r => ({
        collection: r.collection, versione: 'v1',
        ...(r.versione === 'v1' ? { invariata: true } : { items: dati[r.collection] ?? [] }),
      }))
      return route.fulfill({ json: { ok: true, liste } })
    }
    if (body.action.endsWith('Checked')) {
      richieste.push(body)
      return route.fulfill({ json: { ok: false, error: 'Conflitto simulato' } })
    }
    return route.fallback()
  })
  await page.goto(url + '/#/rosa')
  await page.getByText('Cerca nel gestionale', { exact: true }).first().click()
  await page.getByLabel('Ricerca globale').fill('Acquisto dimostrativo')
  await page.getByText(/Conti · Acquisto dimostrativo/).first().click()
  await page.locator('.ant-modal:visible').getByText('Modifica movimento', { exact: true }).waitFor()
  const esito = await page.evaluate(async () => {
    const store = await import('/src/core/api/driveStore.ts')
    const r = await store.listAll([{ collection: 'conti', season: 'globale' }])
    const old = r.conti[0]
    try { await store.put('conti', 'globale', { ...old, importo: 12 }, crypto.randomUUID(), old) }
    catch (e) { return e.message }
  })
  assert.equal(esito, 'Conflitto simulato')
  assert.equal(richieste.at(-2)[0].versione, 'v1')
  assert.equal(richieste.at(-1).action, 'putChecked')
  assert.deepEqual(richieste.at(-1).atteso, dati.conti[0])
  assert.equal(richieste.filter(r => r.action === 'putChecked').length, 1)
  assert.deepEqual(errors, [])
  console.log('Catalogo, ricerca movimento, conferma incrementale e conflitto verificati')
} finally { await browser?.close(); await server.close() }
