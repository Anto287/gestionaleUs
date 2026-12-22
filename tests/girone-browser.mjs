import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures } from './fixtures.mjs'

// Squalifiche e diffide (home, formazione, cartellini, impostazioni) e statistiche
// del girone nella Classifica, su telefono, tablet e desktop. Solo dati fittizi.
const squadre = ['ATLETIC VIGNOLA', 'SAN VITO RANGER', 'GUIGLIA 2012', "ALBERO D'ORO POL.", 'SAMONE U.S.', 'RIOLUNATO U.S', 'SAN DAMASO', 'ESM1989', 'SANPA', 'VERICA']
const righe = (punti) => squadre.map((squadra, i) => ({ squadra, punti: punti[i], giocate: 9, vinte: 0, pareggiate: 0, perse: 0, golFatti: 10 + i, golSubiti: 8 }))
const ris = (data, casa, ospite, golCasa, golOspite) => ({ id: `${data}|${casa}|${ospite}`, data, ora: '20:30', casa, ospite, golCasa, golOspite, giornata: '8 - ANDATA' })
const attuale = { comunicato: '2026-12-16', righe: righe([22, 20, 18, 16, 14, 12, 10, 8, 6, 4]),
  risultati: [ris('2026-12-09', 'VERICA', 'RIOLUNATO U.S', 0, 1), ris('2026-12-10', 'SAN DAMASO', 'SAMONE U.S.', 2, 2)] }
const vecchio = { comunicato: '2026-12-02', righe: righe([19, 17, 15, 13, 11, 6, 9, 8, 5, 3]).sort((a, b) => b.punti - a.punti),
  risultati: [ris('2026-11-28', 'RIOLUNATO U.S', 'SAN DAMASO', 1, 3), ris('2026-11-29', 'SAMONE U.S.', 'VERICA', 1, 0)] }

const server = await createServer({ server: { host: '127.0.0.1', port: 5192, strictPort: true } })
await server.listen()
let browser
let storico = [vecchio], mancanti = ['2026-10-28']
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
  mkdirSync('/tmp/us-girone', { recursive: true })
  for (const width of [390, 820, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    const page = await context.newPage(), data = fixtures(), errori = [], scritture = []
    // g4: un giallo in ognuna delle 5 partite → squalificato al 3°, scontata, poi di nuovo diffidato.
    // g5: espulso nell'ultima, 2 giornate decise nella partita.
    data.partite[4].espulsi = ['g5']
    data.partite[4].giornateSqualifica = { g5: 2 }
    data.partite.push({ ...data.partite[0], id: 'prossima', data: '2099-01-10', avversario: 'San Damaso', giocata: false, golFatti: 0, golSubiti: 0, marcatori: [], assist: [], ammoniti: [], espulsi: [] })
    page.on('pageerror', (e) => errori.push(e.message))
    await page.addInitScript(() => { localStorage.setItem('usriolunato:__secret', 'test-only') })
    await context.route('https://script.google.com/**', async (route) => {
      const b = route.request().postDataJSON(), res = { ok: true }
      if (b.action === 'seasons') Object.assign(res, { stagioni: ['2026/27'], attiva: '2026/27' })
      if (b.action === 'listAll') res.liste = b.richieste.map((r) => ({ collection: r.collection, items: data[r.collection] || [] }))
      if (b.action === 'list') res.items = data[b.collection] || []
      if (b.action === 'put') scritture.push(b)
      if (b.action === 'standings') Object.assign(res, { tipo: 'uisp', categoria: '3', girone: 'B', pdfUrl: 'https://calcio.uispmodena.it/c15.pdf', ...attuale })
      if (b.action === 'standingsStorico') Object.assign(res, { categoria: '3', girone: 'B', storico, mancanti })
      if (b.action === 'standingsPdf' && b.comunicato) Object.assign(res, { pdfUrl: 'https://calcio.uispmodena.it/c5.pdf', comunicato: b.comunicato, dataBase64: readFileSync(new URL('./fixtures/uisp-girone.base64.txt', import.meta.url), 'utf8').trim() })
      if (b.action === 'standingsStoricoSalva') { storico = [...storico, { comunicato: b.comunicato, righe: b.righe, risultati: b.risultati }]; mancanti = [] }
      await route.fulfill({ json: res })
    })
    const senzaScroll = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, `scorrimento orizzontale a ${width}px`)

    // Home
    await page.goto('http://127.0.0.1:5192/#/')
    const card = page.locator('.ant-card', { hasText: 'Squalifiche e diffide' })
    const squalificati = card.getByRole('button', { name: /Squalificati · 1/ })
    const diffidati = card.getByRole('button', { name: /Diffidati · 1/ })
    await squalificati.waitFor()
    assert.equal(await squalificati.getAttribute('aria-expanded'), 'false')
    assert.equal(await diffidati.getAttribute('aria-expanded'), 'false')
    await squalificati.click()
    await diffidati.click()
    await card.getByText('Squalificato · ancora 2 giornate').waitFor()
    await card.getByText('Diffidato · 2 gialli').waitFor()
    await card.getByText(/espulso contro Squadra di prova 4/).waitFor()
    assert.equal(await card.locator('li').count(), 2, 'g4 ha già scontato la squalifica per somma di gialli')
    await senzaScroll()
    await card.screenshot({ path: `/tmp/us-girone/home-${width}.png` })

    // Formazione: lo squalificato non è tra i disponibili
    await page.goto('http://127.0.0.1:5192/#/formazione')
    await page.getByText('Squalificati esclusi').waitFor()

    // Cartellini: giornate di squalifica dell'espulso
    await page.goto('http://127.0.0.1:5192/#/partite/p4')
    const giornate = page.getByRole('spinbutton', { name: /Giornate di squalifica di/ })
    await giornate.waitFor()
    assert.equal(await giornate.inputValue(), '2')
    await giornate.scrollIntoViewIfNeeded()
    await page.locator('.ant-card', { hasText: 'Cerca un giocatore' }).screenshot({ path: `/tmp/us-girone/cartellini-${width}.png` })
    const salvaGiornate = page.waitForRequest((r) => r.postDataJSON()?.action === 'put' && r.postDataJSON()?.collection === 'partite')
    await giornate.fill('3')
    await giornate.blur()
    assert.deepEqual((await salvaGiornate).postDataJSON().record.giornateSqualifica, { g5: 3 })
    await senzaScroll()

    // Impostazioni: soglie
    await page.goto('http://127.0.0.1:5192/#/impostazioni')
    const regole = page.locator('.ant-card', { hasText: 'Squalifiche e diffide' })
    await regole.getByRole('spinbutton', { name: 'Diffida dopo' }).fill('3')
    await regole.getByRole('spinbutton', { name: 'Squalifica dopo' }).fill('2')
    await regole.getByRole('button', { name: 'Salva regole' }).click()
    await regole.getByText('La squalifica deve arrivare dopo la diffida').waitFor()
    await regole.getByRole('spinbutton', { name: 'Squalifica dopo' }).fill('4')
    const salvaRegole = page.waitForRequest((r) => r.postDataJSON()?.action === 'put' && r.postDataJSON()?.collection === 'disciplina')
    await regole.getByRole('button', { name: 'Salva regole' }).click()
    const r = (await salvaRegole).postDataJSON().record
    assert.deepEqual([r.diffidaGialli, r.squalificaGialli, r.giornateGialli, r.giornateRosso], [3, 4, 1, 1])
    await senzaScroll()
    await regole.screenshot({ path: `/tmp/us-girone/regole-${width}.png` })

    // Classifica → Statistiche del girone
    await page.goto('http://127.0.0.1:5192/#/classifica')
    // il comunicato mancante si legge dal PDF e si condivide (solo la prima volta)
    const condiviso = width === 390 ? page.waitForRequest((r) => r.postDataJSON()?.action === 'standingsStoricoSalva', { timeout: 30000 }) : null
    await page.getByRole('tab', { name: 'Statistiche del girone' }).click()
    await page.getByRole('heading', { name: 'Andamento' }).waitFor()
    if (condiviso) assert.equal((await condiviso).postDataJSON().righe.length, 10)
    await page.waitForFunction(() => !document.querySelector('.girone-statistiche .ant-alert-info'))
    assert.deepEqual(storico.map((s) => s.comunicato), ['2026-12-02', '2026-10-28'])
    const numeri = page.locator('.girone-numeri')
    await numeri.getByText('6°').waitFor()
    await numeri.getByText('▲ su di 2 dal 02/12').waitFor()
    await page.getByRole('heading', { name: 'Prossimo avversario' }).waitFor()
    await page.locator('.girone-vs th', { hasText: 'SAN DAMASO' }).waitFor()
    await page.locator('.girone-precedenti').getByText('28/11 RIOLUNATO U.S 1–3 SAN DAMASO').waitFor()
    await page.locator('.recharts-line').first().waitFor()
    await page.getByText('3 comunicati, dal 28/10 al 16/12').waitFor()
    assert.equal(await page.locator('.recharts-line').count(), 2)
    await senzaScroll()
    await page.screenshot({ path: `/tmp/us-girone/statistiche-${width}.png`, fullPage: true })
    assert.deepEqual(errori, [])
    await context.close()
  }
  console.log('Squalifiche e statistiche del girone verificate su telefono, tablet e desktop.')
} finally {
  await browser?.close()
  await server.close()
}
