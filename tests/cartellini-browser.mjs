import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures, mockDrive } from './fixtures.mjs'

const server = await createServer({ server: { host: '127.0.0.1', port: 5188, strictPort: true } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
  for (const width of [390, 820, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    const data = fixtures()
    const gara = data.partite[0]
    const riserva = { ...data.giocatori[12], nome: 'Pietro', cognome: 'Riserva Non Entrata' }
    data.giocatori[12] = riserva
    data.giocatori.push({ id: 'dir', nome: 'Giovanni', cognome: 'Dirigente dal cognome composto', categoria: 'dirigente', ruoloDirigenza: 'Accompagnatore' })
    data.distinte[0] = { ...data.distinte[0], data: gara.data, avversario: gara.avversario,
      convocati: [{ id: riserva.id, amount: 19, label: riserva.cognome, raw: {} }] }
    const errori = []
    page.on('pageerror', (errore) => errori.push(errore.message))
    await mockDrive(page, data)
    await page.goto('http://127.0.0.1:5188/#/partite/p0')
    const ricerca = page.getByRole('combobox', { name: 'Cerca giocatore o dirigente' })
    const ammonisci = page.getByRole('button', { name: 'Ammonisci' })
    const espelli = page.getByRole('button', { name: 'Espelli' })
    const seleziona = async (termine, nome) => {
      await ricerca.fill(termine)
      await page.locator('.ant-select-item-option-content').getByText(nome).click()
    }

    assert.equal(await ammonisci.isEnabled(), false)
    await seleziona('Riserva Non Entrata', /Riserva Non Entrata Pietro · Convocato · #19/)
    const salvataggio = page.waitForRequest((request) => request.postDataJSON()?.record?.ammoniti?.includes(riserva.id))
    await ammonisci.click()
    const { record } = (await salvataggio).postDataJSON()
    assert.deepEqual(record.titolari, gara.titolari)
    assert.deepEqual(record.subentrati, gara.subentrati)
    const riservaRiga = page.getByRole('listitem').filter({ hasText: 'Riserva Non Entrata Pietro' })
    await riservaRiga.getByText('Ammonizione').waitFor()
    await seleziona('Accompagnatore', /Dirigente dal cognome composto Giovanni/)
    await espelli.click()
    const dirigenteRiga = page.getByRole('listitem').filter({ hasText: 'Dirigente dal cognome composto Giovanni' })
    await dirigenteRiga.getByText('Espulsione').waitFor()
    await seleziona('Accompagnatore', /Dirigente dal cognome composto Giovanni/)
    assert.equal(await espelli.isEnabled(), false)
    await ammonisci.click()
    await dirigenteRiga.getByText('Ammonizione').waitFor()
    assert.equal(await page.getByText(/non risulta in campo/).count(), 0)
    await dirigenteRiga.getByRole('button', { name: /Rimuovi espulsione/ }).click()
    await dirigenteRiga.getByText('Espulsione').waitFor({ state: 'hidden' })
    await dirigenteRiga.getByText('Ammonizione').waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(errori, [])
    await page.close()
  }
  console.log('Cartellini verificati su telefono, tablet e desktop.')
} finally {
  await browser?.close()
  await server.close()
}
