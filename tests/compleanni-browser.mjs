import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures } from './fixtures.mjs'

const server = await createServer({ server: { host: '127.0.0.1', port: 5174, strictPort: true } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    headless: true,
  })
  const data = fixtures()
  data.giocatori = [
    { id: 'oggi', nome: 'Mario', cognome: 'Rossi', categoria: 'dirigente', nascita: '27/11/1990' },
    { id: 'ieri', nome: 'Luca', cognome: 'Verdi', nascita: '1992-11-26' },
    { id: 'ospite', nome: 'Anna', cognome: 'Neri', nascita: '27/11/1991', soloAllenamento: true },
  ]
  const conferme = new Map()
  let rifiutaScrittura = true
  const url = 'http://127.0.0.1:5174/#/'

  async function dispositivo({ width = 390, height = 844, pagina = 'conti', tema = 'scuro' } = {}) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    await page.clock.setFixedTime(new Date('2026-11-26T23:30:00Z'))
    await page.addInitScript((temaAttivo) => {
      localStorage.setItem('usriolunato:__secret', 'test-only')
      localStorage.setItem('usriolunato:tema', temaAttivo)
    }, tema)
    await page.route('https://script.google.com/**', async (route) => {
      const richiesta = route.request().postDataJSON()
      const risposta = { ok: true }
      if (richiesta.action === 'seasons') {
        Object.assign(risposta, { stagioni: ['2026/27'], attiva: '2026/27' })
      }
      if (richiesta.action === 'listAll') {
        risposta.liste = richiesta.richieste.map(({ collection, season }) => {
          if (collection !== 'confermeCompleanni') return { collection, items: data[collection] ?? [] }
          assert.equal(season, 'globale')
          return { collection, items: [...conferme.values()] }
        })
      }
      if (richiesta.action === 'list') risposta.items = data[richiesta.collection] ?? []
      if (richiesta.action === 'put') {
        assert.equal(richiesta.collection, 'confermeCompleanni')
        assert.equal(richiesta.season, 'globale')
        if (rifiutaScrittura) Object.assign(risposta, { ok: false, error: 'errore di prova' })
        else conferme.set(richiesta.record.id, richiesta.record)
      }
      await route.fulfill({ json: risposta })
    })
    await page.goto(url + pagina)
    return page
  }

  const primo = await dispositivo()
  const dialogo = (page) => page.getByRole('dialog', { name: 'Promemoria compleanni' })
  const conferma = (page) => dialogo(page).getByRole('button', { name: 'Ho visto' })
  await dialogo(primo).getByRole('listitem').filter({ hasText: 'Mario Rossi' }).getByText('Oggi', { exact: true }).waitFor()
  await dialogo(primo).getByRole('listitem').filter({ hasText: 'Luca Verdi' }).getByText('26 novembre 2026').waitFor()
  assert.equal(await dialogo(primo).getByText('Anna Neri', { exact: false }).count(), 0)
  await dialogo(primo).getByRole('button', { name: 'Al prossimo accesso' }).click()
  await dialogo(primo).waitFor({ state: 'hidden' })
  assert.equal(conferme.size, 0)
  await primo.reload()
  await dialogo(primo).waitFor()
  await conferma(primo).click()
  await dialogo(primo).getByRole('alert').waitFor()
  assert.equal(conferme.size, 0)

  rifiutaScrittura = false
  await conferma(primo).click()
  await dialogo(primo).waitFor({ state: 'hidden' })
  assert.deepEqual([...conferme.keys()], ['2026-11-27:oggi', '2026-11-26:ieri'])
  const secondo = await dispositivo()
  await secondo.getByText('12 di 12 movimenti').waitFor()
  assert.equal(await dialogo(secondo).count(), 0)
  conferme.clear()
  const viewport = [
    { width: 320, height: 640, tema: 'scuro' },
    { width: 390, height: 844, tema: 'scuro' },
    { width: 844, height: 390, tema: 'chiaro' },
    { width: 768, height: 1024, tema: 'chiaro' },
    { width: 1440, height: 900, tema: 'chiaro' },
  ]
  data.giocatori[0].nome = 'Alessandro NomeMoltoLungoPerLaProva'
  for (const misura of viewport) {
    const page = await dispositivo({ ...misura, pagina: '' })
    await page.locator(`html[data-tema="${misura.tema}"]`).waitFor({ state: 'attached' })
    await dialogo(page).getByText('Alessandro NomeMoltoLungoPerLaProva Rossi').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await dialogo(page).evaluate((el) => Promise.allSettled(el.getAnimations({ subtree: true }).map((animazione) => animazione.finished)))
    const modale = await dialogo(page).boundingBox()
    const rimanda = await dialogo(page).getByRole('button', { name: 'Al prossimo accesso' }).boundingBox()
    const ok = await conferma(page).boundingBox()
    assert.ok(modale.x >= 0 && modale.x + modale.width <= misura.width + 1, 'dialogo senza overflow orizzontale')
    assert.ok(Math.abs((modale.y + modale.height / 2) - misura.height / 2) < 20, 'dialogo centrato')
    assert.ok(Math.abs(rimanda.width - ok.width) < 1 && Math.abs(rimanda.height - ok.height) < 1, `azioni della stessa misura: ${JSON.stringify({ rimanda, ok, misura })}`)
    assert.ok(ok.y + ok.height <= misura.height, 'azioni visibili')
    await page.keyboard.press('Escape')
    await dialogo(page).waitFor({ state: 'hidden' })
    const riepilogo = page.locator('.stat-card')
    await riepilogo.nth(4).waitFor()
    const alto = await riepilogo.evaluateAll((card) => card.slice(0, 5).map((el) => el.getBoundingClientRect().width))
    if (misura.width < 576) assert.ok(alto[0] > alto[1] * 1.8, 'Saldo a tutta larghezza su telefono, come prima')
    else {
      assert.ok(Math.abs(alto[0] - alto[1]) < 1 && Math.abs(alto[0] - alto[2]) < 1, 'prime tre card del riepilogo in terzi')
      assert.ok(alto[3] > alto[0] * 1.4 && Math.abs(alto[3] - alto[4]) < 1, 'ultime due card del riepilogo a metà')
    }
    const scorciatoie = page.locator('.panoramica-sezioni .tile-card')
    await scorciatoie.first().waitFor()
    const misure = await scorciatoie.evaluateAll((card) =>
      card.map((el) => {
        const { width, height, left, right } = el.getBoundingClientRect()
        return { width, height, left, right }
      }),
    )
    assert.ok(misure.length > 1, 'scorciatoie mostrate in Panoramica')
    for (const card of misure) {
      assert.ok(Math.abs(card.width - misure[0].width) < 1 && Math.abs(card.height - misure[0].height) < 1, 'scorciatoie uniformi')
      assert.ok(card.left >= 0 && card.right <= misura.width + 1, 'scorciatoie senza overflow orizzontale')
    }
    await page.close()
  }
  console.log('Compleanni e card Panoramica verificati su telefono, tablet e desktop')
  console.log('Compleanni verificati su due dispositivi, incluso il rinvio e il recupero dopo un errore Drive')
} finally {
  await browser?.close()
  await server.close()
}
