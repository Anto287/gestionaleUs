import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures, mockDrive } from './fixtures.mjs'

// L'app separa le lettere delle etichette con U+2060 per bloccare l'autofill.
const etichetta = (nome) => new RegExp([...nome].join('\u2060?'))
const server = await createServer({ server: { host: '127.0.0.1', port: 5191, strictPort: true } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
  mkdirSync('/tmp/us-tavolino', { recursive: true })
  for (const width of [390, 820, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    const data = fixtures(), errori = []
    page.on('pageerror', (e) => errori.push(e.message))
    await mockDrive(page, data)
    await page.goto('http://127.0.0.1:5191/#/partite/p0')
    await page.getByRole('button', { name: 'Modifica' }).click()
    const modale = page.getByRole('dialog', { name: 'Modifica partita' })
    await modale.getByText('Sul campo', { exact: true }).click()
    await page.locator('.ant-select-item-option').getByText('Sconfitta a tavolino', { exact: true }).click()
    assert.equal(await modale.locator('.ant-form-item').filter({ hasText: etichetta('Gol fatti') }).locator('input').inputValue(), '0')
    assert.equal(await modale.locator('.ant-form-item').filter({ hasText: etichetta('Gol subiti') }).locator('input').inputValue(), '3')
    await modale.getByText(etichetta('Punteggio assegnato')).waitFor()
    await page.screenshot({ path: `/tmp/us-tavolino/modale-${width}.png` })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    const salvataggio = page.waitForRequest((r) => r.postDataJSON()?.record?.tavolino === 'persa')
    await modale.getByRole('button', { name: 'Salva' }).click()
    const { record } = (await salvataggio).postDataJSON()
    assert.equal(record.golFatti, 0)
    assert.equal(record.golSubiti, 3)
    await page.locator('.ant-tag', { hasText: 'Sconfitta a tavolino' }).waitFor()
    await page.screenshot({ path: `/tmp/us-tavolino/dettaglio-${width}.png` })
    await page.goto('http://127.0.0.1:5191/#/partite')
    await page.locator('.ant-tag', { hasText: 'Tavolino' }).first().waitFor()
    await page.screenshot({ path: `/tmp/us-tavolino/lista-${width}.png` })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    assert.deepEqual(errori, [])
    await page.close()
  }
  console.log('Partite a tavolino verificate su telefono, tablet e desktop.')
} finally {
  await browser?.close()
  await server.close()
}
