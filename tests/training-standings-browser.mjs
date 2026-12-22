import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures } from './fixtures.mjs'
const server = await createServer({ server: { host: '127.0.0.1', port: 5181, strictPort: true } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    headless: true,
  })
  for (const width of [1440, 820, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 950 },
      reducedMotion: 'reduce',
      colorScheme: width < 576 ? 'dark' : 'light',
    })
    const page = await context.newPage(), data = fixtures(), errors = []
    let saved, config = { tipo: 'api', url: '' }, cleared = false, legacy = false
    data.allenamenti = [{ id: 'seduta-test', data: '2026-10-30', presenze: {} }]
    data.giocatori[2].tessera = '   ' // codice vuoto importato: non è una tessera
    page.on('pageerror', (e) => errors.push(e.message))
    await page.addInitScript(() => {
      localStorage.setItem('usriolunato:__secret', 'test-only')
      localStorage.setItem('usriolunato:__management_token', JSON.stringify('test-session'))
    })
    await context.route('https://script.google.com/**', async (route) => {
      const b = route.request().postDataJSON(), res = { ok: true }
      if (b.action === 'seasons') Object.assign(res, { stagioni: ['2026/27'], attiva: '2026/27' })
      if (b.action === 'listAll') res.liste = b.richieste.map((r) => ({ collection: r.collection, items: data[r.collection] || [] }))
      if (b.action === 'archivioList') Object.assign(res, { documenti: [], foto: [] })
      if (b.action === 'list') res.items = data[b.collection] || []
      if (b.action === 'put' && b.collection === 'giocatori') {
        data.giocatori = [...data.giocatori.filter((g) => g.id !== b.record.id), b.record]
      }
      if (b.action === 'put' && b.collection === 'allenamenti') { saved = b.record; data.allenamenti = [saved] }
      if (b.action === 'standings') Object.assign(res, { tipo: legacy ? 'widget' : 'api', righe: [{ squadra: 'U.S. Riolunato', punti: 12 }], aggiornato: new Date().toISOString() })
      if (b.action === 'managementDevices') res.devices = []
      if (b.action === 'managementActivities') Object.assign(res, { activities: [], total: 0 })
      if (b.action === 'managementStandingsConfig') res.config = legacy ? { tipo: 'widget', url: 'https://www.tuttocampo.it/WidgetV2/Classifica/demo' } : config
      if (b.action === 'managementSaveStandings') config = b.config
      if (b.action === 'managementClearActivities') cleared = true
      await route.fulfill({ json: res })
    })
    await page.goto('http://127.0.0.1:5181/#/rosa')
    const sezioneOspiti = page.getByRole('region', { name: 'Solo allenamento', exact: true })
    await sezioneOspiti.getByText('Nessun ospite nella lista.', { exact: true }).waitFor()
    // La presenza del codice UISP, non del documento d'identità, blocca lo spostamento.
    const azione = { name: 'Passa a solo allenamento', exact: true }
    const riga = (g) => page.getByRole(width < 576 ? 'article' : 'row').filter({ hasText: g.cognome + ' ' + g.nome })
    for (const [g, ammesso] of [[data.giocatori[1], false], [data.giocatori[2], true], [data.giocatori[14], false]]) {
      const tesserato = riga(g)
      await tesserato.waitFor()
      if (width < 576) await tesserato.getByText('Dettagli', { exact: true }).click()
      assert.equal(await tesserato.getByRole('button', azione).count(), ammesso ? 1 : 0)
    }
    for (const [g, ammesso] of [[data.giocatori[1], false], [data.giocatori[2], true]]) {
      await page.goto('http://127.0.0.1:5181/#/rosa/' + g.id)
      await page.getByRole('heading', { name: g.cognome + ' ' + g.nome, exact: true }).waitFor()
      assert.equal(await page.getByRole('button', azione).count(), ammesso ? 1 : 0)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
      const toolbar = page.getByRole('group', { name: 'Azioni giocatore' })
      assert.equal(await toolbar.getByRole('button').count(), ammesso ? 4 : 3)
      assert.equal(await toolbar.getByRole('button', { name: 'Elimina giocatore', exact: true }).count(), 0)
      assert.equal(await toolbar.getByRole('button', { name: 'Archivia giocatore', exact: true }).count(), 1)
      // Non basta misurare lo scroll della pagina: le etichette possono uscire
      // dal singolo pulsante e sovrapporsi anche senza overflow del documento.
      for (const w of width === 390 ? [320, 360, 390, 430] : [width]) {
        await page.setViewportSize({ width: w, height: 950 })
        assert.ok(await toolbar.evaluate((el) => {
          const bounds = el.getBoundingClientRect()
          const buttons = [...el.querySelectorAll('button')]
          const inside = (a, b) => a.left >= b.left - 1 && a.right <= b.right + 1 &&
            a.top >= b.top - 1 && a.bottom <= b.bottom + 1
          const rects = buttons.map((b) => b.getBoundingClientRect())
          return el.scrollWidth <= el.clientWidth + 1 && bounds.right <= innerWidth + 1 &&
            buttons.every((b, i) => {
              const r = rects[i]
              const label = b.querySelector(':scope > span:not(.ant-btn-icon)')
              const range = document.createRange()
              if (label) range.selectNodeContents(label)
              const textRects = label ? [...range.getClientRects()] : []
              return inside(r, bounds) &&
                textRects.every((t) => inside(t, r)) &&
                rects.every((other, j) => i === j || r.right <= other.left + 1 ||
                  r.left >= other.right - 1 || r.bottom <= other.top + 1 || r.top >= other.bottom - 1)
            })
        }), `Azioni leggibili senza sovrapposizioni a ${w}px, tessera assente=${ammesso}`)
        if (ammesso && (w === 390 || w === 320)) {
          await page.screenshot({ path: join(tmpdir(), `scheda-giocatore-${w}.png`) })
        }
        if (w < 768 && ammesso) {
          const move = await toolbar.getByRole('button', azione).boundingBox()
          const first = await toolbar.getByRole('button', { name: 'Scansiona', exact: true }).boundingBox()
          const bounds = await toolbar.boundingBox()
          assert.ok(move.y >= first.y + first.height && Math.abs(move.width - bounds.width) <= 1,
            'Lo spostamento occupa una riga dedicata a tutta larghezza')
        }
      }
      await page.setViewportSize({ width, height: 950 })
    }
    await page.goto('http://127.0.0.1:5181/#/rosa')
    await sezioneOspiti.getByText('Nessun ospite nella lista.', { exact: true }).waitFor()

    await sezioneOspiti.getByRole('button', { name: 'Aggiungi ospite', exact: true }).click()
    const editor = page.getByRole('dialog', { name: 'Aggiungi ospite' })
    assert.equal(await editor.getByRole('textbox').count(), 2)
    // L'app separa le lettere delle etichette con U+2060 per bloccare l'autofill.
    const etichetta = (nome) => [...nome].join('\u2060')
    await editor.getByLabel(etichetta('Nome'), { exact: true }).fill('Mario')
    await editor.getByLabel(etichetta('Cognome'), { exact: true }).fill('Ospitetest')
    const salvataggio = page.waitForRequest((r) => r.url().startsWith('https://script.google.com/') &&
      r.postDataJSON()?.collection === 'giocatori' && r.postDataJSON()?.action === 'put')
    await editor.getByRole('button', { name: 'Aggiungi', exact: true }).click()
    const ospite = (await salvataggio).postDataJSON().record
    assert.deepEqual(ospite, { id: ospite.id, nome: 'Mario', cognome: 'Ospitetest', soloAllenamento: true })
    await sezioneOspiti.getByText('Ospitetest Mario', { exact: true }).waitFor()
    await sezioneOspiti.getByText('1 ospite', { exact: true }).waitFor()
    const rigaOspite = sezioneOspiti.locator('.ospiti-allenamento-row')
    await rigaOspite.getByRole('button', { name: 'Modifica Mario Ospitetest', exact: true }).waitFor()
    const dimensioniProva = width < 576 ? [320, width] : [820, width]
    for (const w of dimensioniProva) {
      await page.setViewportSize({ width: w, height: 950 })
      assert.ok(await rigaOspite.evaluate((riga) => {
        const nome = riga.querySelector('.ospiti-allenamento-name')
        const azioni = riga.querySelector('.ospiti-allenamento-azioni')
        if (!nome || !azioni) return false
        const rect = riga.getBoundingClientRect()
        const testo = nome.getBoundingClientRect()
        const comandi = azioni.getBoundingClientRect()
        return riga.scrollWidth <= riga.clientWidth + 1
          && rect.right <= window.innerWidth + 1 && comandi.right <= rect.right
          && (testo.right <= comandi.left || testo.bottom <= comandi.top)
      }), 'Nome e azioni degli ospiti non si sovrappongono né escono dalla riga')
    }
    await page.goto('http://127.0.0.1:5181/#/archivio')
    await page.getByRole('heading', { name: 'Archivio tesserati', exact: true }).waitFor()
    await page.getByText(data.giocatori[0].cognome + ' ' + data.giocatori[0].nome, { exact: true }).waitFor()
    assert.equal(await page.getByText(/Ospitetest/).count(), 0)
    await page.goto('http://127.0.0.1:5181/#/allenamenti?seduta=seduta-test')
    const dialog = page.getByRole('dialog')
    const presenza = dialog.getByRole('button', { name: 'Ospitetest Mario', exact: true })
    await presenza.click()
    assert.equal(await presenza.getAttribute('aria-pressed'), 'true')
    await dialog.getByRole('button', { name: 'Genera esercizi', exact: true }).click()
    assert.match(await page.getByLabel('Programma di allenamento', { exact: true }).inputValue(), /90 minuti/)
    await page.getByLabel('Attività svolta e osservazioni', { exact: true }).fill('Lavoro sul possesso eseguito')
    await page.getByRole('button', { name: 'Salva programma e resoconto', exact: true }).click()
    await page.waitForTimeout(1000)
    assert.deepEqual(saved.presenzeOspiti, { [ospite.id]: true })
    assert.deepEqual(saved.presenze, {})
    await page.reload()
    await presenza.waitFor()
    assert.equal(await presenza.getAttribute('aria-pressed'), 'true')
    const giocatoriAttesi = data.giocatori.filter((g) => !g.soloAllenamento && g.categoria !== 'dirigente').length
    await dialog.getByText(`1 di ${giocatoriAttesi + 1} presenti`, { exact: true }).waitFor()
    assert.match(saved.programma, /90 minuti/)
    assert.equal(saved.svolto, 'Lavoro sul possesso eseguito')
    const urlRosa = 'http://127.0.0.1:5181/#/rosa'
    const urlSeduta = 'http://127.0.0.1:5181/#/allenamenti?seduta=seduta-test'
    const scritturaGiocatore = () => page.waitForResponse((r) => {
      const req = r.request()
      if (!req.url().startsWith('https://script.google.com/') || req.method() !== 'POST') return false
      const b = req.postDataJSON()
      return b.action === 'put' && b.collection === 'giocatori' && b.record.id === ospite.id
    })
    await page.goto(urlRosa)
    const promozione = scritturaGiocatore()
    await page.getByRole('button', { name: 'Passa in rosa', exact: true }).click()
    await promozione
    assert.equal(data.giocatori.find((g) => g.id === ospite.id).soloAllenamento, undefined)
    await page.goto(urlSeduta)
    await presenza.waitFor()
    assert.equal(await presenza.getAttribute('aria-pressed'), 'true')

    await page.goto(urlRosa)
    const scheda = page.getByRole(width < 576 ? 'article' : 'row').filter({ hasText: 'Ospitetest Mario' })
    if (width < 576) await scheda.getByText('Dettagli', { exact: true }).click()
    await scheda.getByRole('button', { name: 'Passa a solo allenamento', exact: true }).click()
    const passaggioAOspite = scritturaGiocatore()
    await page.getByRole('button', { name: 'Sposta', exact: true }).click()
    await passaggioAOspite
    assert.equal(data.giocatori.find((g) => g.id === ospite.id).soloAllenamento, true)
    await page.goto(urlSeduta)
    await presenza.waitFor()
    assert.equal(await presenza.getAttribute('aria-pressed'), 'true')
    await dialog.getByText(`1 di ${giocatoriAttesi + 1} presenti`, { exact: true }).waitFor()

    // Anche dalla scheda individuale: annullamento, conferma e conservazione dell'ID/presenze.
    await page.goto(urlRosa)
    const secondaPromozione = scritturaGiocatore()
    await page.getByRole('button', { name: 'Passa in rosa', exact: true }).click()
    await secondaPromozione
    await page.goto(urlRosa + '/' + ospite.id)
    const spostaDaScheda = page.getByRole('button', azione)
    await spostaDaScheda.click()
    await page.getByRole('button', { name: 'Annulla', exact: true }).click()
    assert.equal(data.giocatori.find((g) => g.id === ospite.id).soloAllenamento, undefined)
    await spostaDaScheda.click()
    const secondaRetrocessione = scritturaGiocatore()
    await page.getByRole('button', { name: 'Sposta', exact: true }).click()
    await secondaRetrocessione
    await sezioneOspiti.getByText('Ospitetest Mario', { exact: true }).waitFor()
    assert.equal(data.giocatori.find((g) => g.id === ospite.id).soloAllenamento, true)
    await page.goto(urlSeduta)
    await presenza.waitFor()
    assert.equal(await presenza.getAttribute('aria-pressed'), 'true')

    await page.goto('http://127.0.0.1:5181/#/classifica')
    await page.getByRole('cell', { name: 'U.S. Riolunato', exact: true }).waitFor()
    assert.equal(await page.locator('iframe').count(), 0)
    await page.goto('http://127.0.0.1:5181/#/management')
    await page.getByRole('button', { name: 'Elimina tutti i LOG', exact: true }).click()
    await page.getByRole('button', { name: 'Elimina tutti', exact: true }).click()
    await page.waitForTimeout(500)
    assert.equal(cleared, true)
    await page.goto('http://127.0.0.1:5181/#/impostazioni')
    await page.getByRole('heading', { name: 'Classifica', exact: true }).waitFor()
    await page.getByLabel('URL HTTPS dell’API', { exact: true }).fill('https://api.example.com/standings')
    await page.getByRole('button', { name: 'Salva fonte per 2026/27', exact: true }).click()
    await page.waitForTimeout(500)
    assert.match(config.url, /api.example.com/)
    legacy = true
    await page.goto('http://127.0.0.1:5181/#/classifica')
    await page.getByText('La fonte di questa stagione usa ancora un widget', { exact: true }).waitFor()
    assert.equal(await page.locator('iframe').count(), 0)
    await page.goto('http://127.0.0.1:5181/#/impostazioni')
    await page.getByRole('heading', { name: 'Classifica', exact: true }).waitFor()
    await page.getByText('Sostituisci il precedente widget con una fonte dati', { exact: true }).waitFor()
    assert.equal(await page.getByLabel('URL HTTPS dell’API', { exact: true }).count(), 0)
    await page.getByRole('combobox', { name: 'Categoria UISP', exact: true }).waitFor()
    assert.deepEqual(errors, [])
    await page.screenshot({ path: join(tmpdir(), `training-standings-${width}.png`), fullPage: true })
    await context.close()
  }
  console.log('Programma, resoconto, classifica, configurazione e pulizia log verificati su desktop e mobile')
} finally { await browser?.close(); await server.close() }
