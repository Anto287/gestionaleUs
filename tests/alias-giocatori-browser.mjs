import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures, mockDrive } from './fixtures.mjs'

const server = await createServer({ server: { host: '127.0.0.1', port: 5193, strictPort: true } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
  for (const width of [390, 820, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(12000)
    page.on('pageerror', (err) => console.error(err.message))
    const data = fixtures()
    const giocatore = data.giocatori[0]
    await mockDrive(page, data)
    // Il mock salva il record restituito dal client esattamente come fa il Drive.
    page.on('request', (req) => {
      if (!req.url().startsWith('https://script.google.com/')) return
      const record = req.postDataJSON()?.record
      if (record?.id === giocatore.id) data.giocatori[0] = record
    })
    await page.goto('http://127.0.0.1:5193/#/rosa/g0')
    const form = page.getByRole('dialog', { name: /Modifica giocatore/ })
    const alias = form.getByRole('textbox', { name: 'Alias (facoltativo)', exact: true })
    const request = () => page.waitForRequest((req) => req.url().startsWith('https://script.google.com/') && req.postDataJSON()?.record?.id === giocatore.id)
    await page.getByRole('button', { name: /Modifica$/ }).click()
    await alias.fill('  Vénto Rosso  ')
    const salva = request()
    await form.getByRole('button', { name: 'Salva', exact: true }).click()
    const { record } = (await salva).postDataJSON()
    assert.equal(record.alias, 'Vénto Rosso')
    assert.equal(record.nome, giocatore.nome)
    assert.equal(record.cognome, giocatore.cognome)
    await page.getByText('Alias: Vénto Rosso', { exact: true }).waitFor()
    await page.reload()
    await page.getByText('Alias: Vénto Rosso', { exact: true }).waitFor()
    await page.goto('http://127.0.0.1:5193/#/rosa')
    const cerca = page.getByRole('textbox', { name: 'Cerca giocatore' })
    await cerca.fill('vento rosso')
    await page.getByText('Vénto Rosso', { exact: true }).waitFor()
    await cerca.fill('Gianmarco Alessandro Cognome')
    await page.getByText('Vénto Rosso', { exact: true }).waitFor()
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.goto('http://127.0.0.1:5193/#/rosa/g0')
    await page.getByRole('button', { name: /Modifica$/ }).click()
    await alias.clear()
    const rimuovi = request()
    await form.getByRole('button', { name: 'Salva', exact: true }).click()
    assert.equal((await rimuovi).postDataJSON().record.alias, undefined)
    await page.getByText('Alias: Vénto Rosso', { exact: true }).waitFor({ state: 'hidden' })
    await page.close()
  }
  console.log('Alias giocatori: salvataggio, ricarica, ricerca e rimozione verificati su telefono, tablet e desktop.')
} finally {
  await browser?.close()
  await server.close()
}
