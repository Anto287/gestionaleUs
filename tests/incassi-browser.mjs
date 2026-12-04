import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures } from './fixtures.mjs'

const server = await createServer({ server: { host: '127.0.0.1', port: 5186, strictPort: true } })
await server.listen()
const url = 'http://127.0.0.1:5186/#'
// Le etichette del modulo contengono separatori invisibili per evitare l'autofill.
const etichetta = (nome) => new RegExp([...nome].join('\u2060?'))
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, headless: true })
  for (const width of [390, 820, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(12_000)
    const data = { ...fixtures(), serviziIncasso: [], partecipantiIncasso: [] }
    data.serviziIncasso.push({ id: 'uscita', nome: 'Rimborsi trasferte', direzione: 'pagamento' })
    data.partecipantiIncasso.push(...Array.from({ length: 6 }, (_, i) => ({
      id: 'rimborso-' + i, servizioId: 'uscita', nome: `Persona ${i + 1} con nome particolarmente lungo`,
      previsto: 20, contanti: 5, bonifico: 0, consegna: 'completa',
    })))
    let campiSocieta = []
    const actions = []
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    const backup = { automatici: true, copie: { manuale: { data: '2026-11-29T08:00:00.000Z' } } }
    await page.addInitScript(() => localStorage.setItem('usriolunato:__secret', 'test-only'))
    await page.route('https://script.google.com/**', async (route) => {
      const r = route.request().postDataJSON()
      actions.push(r)
      const res = { ok: true }
      if (r.action === 'archivioList') Object.assign(res, { documenti: [], foto: [] })
      if (r.action === 'listAll') res.liste = r.richieste.map(({ collection }) => ({ collection, items: data[collection] || [] }))
      if (r.action === 'seasons') Object.assign(res, { stagioni: ['2026/27'], attiva: '2026/27' })
      if (r.action === 'managementLogin') Object.assign(res, { persistent: true, token: 'test-admin' })
      if (r.action === 'managementDatiSocieta') {
        assert.equal(r.adminToken, 'test-admin')
        res.items = campiSocieta
        if (width !== 820) res.aliasSupportati = true
      }
      if (r.action === 'managementSalvaDatoSocieta') {
        assert.equal(r.adminToken, 'test-admin')
        const { id, nome, valore, riservato, alias } = r
        campiSocieta = [...campiSocieta.filter((x) => x.id !== id), { id, nome, valore, riservato, alias }]
      }
      if (r.action === 'localActivities') res.registrati = r.eventi.map((e) => e.id)
      if (r.action === 'managementStandingsConfig') res.config = { tipo: 'nessuna' }
      if (r.action === 'managementContiStatoBackup') Object.assign(res, backup)
      if (r.action === 'managementContiAnteprima') Object.assign(res, { revisione: 'rev', saldo: -7, aperti: 2, totale: 12 })
      if (r.action === 'managementContiReset') res.items = []
      if (r.action === 'managementContiRipristina') res.items = data.conti
      if (r.action === 'put') data[r.collection] = [...data[r.collection].filter((x) => x.id !== r.record.id), r.record]
      await route.fulfill({ json: res })
    })

    await page.goto(url + '/incassi')
    const nomeServizio = 'Seconda stampa di tute societarie per tutti i giocatori della stagione'
    await page.getByRole('button', { name: 'Nuovo servizio' }).click()
    await page.getByLabel(etichetta('Nome del servizio')).fill(nomeServizio)
    await page.getByRole('button', { name: 'Crea servizio' }).click()
    await page.getByRole('heading', { name: nomeServizio }).waitFor()
    await page.getByRole('button', { name: 'Aggiungi persona' }).click()
    await page.getByLabel(etichetta('Giocatore della rosa')).click()
    await page.getByText('Cognome Composto Molto Lungo Gianmarco Alessandro', { exact: true }).click()
    await page.getByLabel(etichetta('Totale da pagare')).fill('70')
    await page.getByLabel(etichetta('Pagato in contanti')).fill('20')
    await page.getByLabel(etichetta('Pagato con bonifico')).fill('10')
    await page.getByLabel(etichetta('Cosa resta da consegnare')).fill('Felpa della tuta e pantaloni della divisa da allenamento')
    await page.getByRole('button', { name: 'Salva', exact: true }).click()
    await page.getByRole('heading', { name: 'Cognome Composto Molto Lungo Gianmarco Alessandro' }).waitFor()

    await page.getByRole('button', { name: 'Aggiungi persona' }).click()
    await page.getByLabel(etichetta('Nome della persona esterna')).fill('Mario Esterno')
    await page.getByLabel(etichetta('Totale da pagare')).fill('45')
    await page.getByLabel(etichetta('Pagato con bonifico')).fill('45')
    await page.getByLabel(etichetta('Stato della consegna')).press('ArrowDown')
    await page.getByText('Consegnato tutto', { exact: true }).click()
    const salvato = page.waitForResponse((res) => res.request().postDataJSON()?.record?.nome === 'Mario Esterno')
    await page.getByRole('button', { name: 'Salva', exact: true }).click()
    await salvato
    await page.getByRole('heading', { name: 'Mario Esterno' }).waitFor()
    assert.match(await page.locator('.stat-card').first().innerText(), /75,00/)
    assert.match(await page.locator('.stat-card').nth(1).innerText(), /40,00/)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.getByLabel('Cerca persona o materiale').fill('felpa')
    await page.getByRole('heading', { name: 'Mario Esterno' }).waitFor({ state: 'hidden' })
    assert.match(await page.locator('.stat-card').first().innerText(), /75,00/)
    const scritture = actions.filter((r) => r.action === 'put')
    assert.equal(scritture.length, 3)
    assert.deepEqual(scritture.map((r) => r.collection), ['serviziIncasso', 'partecipantiIncasso', 'partecipantiIncasso'])
    assert.ok(scritture.every((r) => r.season === 'globale'))
    assert.equal(scritture[1].record.giocatoreId, 'g0')

    await page.goto(url + '/')
    const incassi = page.getByRole('button', { name: /Da incassare per servizio/ })
    const uscite = page.getByRole('button', { name: /Da pagare per servizio/ })
    assert.match(await incassi.innerText(), /40,00/)
    assert.match(await uscite.innerText(), /90,00/)
    await incassi.click()
    await page.getByRole('link', { name: /Cognome Composto Molto Lungo.*Seconda stampa/ }).waitFor()
    assert.equal(await page.getByRole('link', { name: /Mario Esterno/ }).count(), 0)
    await uscite.click()
    const righeUscita = page.getByRole('link', { name: /Persona .*Rimborsi trasferte/ })
    assert.equal(await righeUscita.count(), 5)
    await page.locator('.ant-collapse-item').filter({ has: uscite }).locator('.ant-pagination-next').click()
    await page.getByRole('link', { name: /Persona 6.*Rimborsi trasferte/ }).waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)

    await page.goto(url + '/liste')
    await page.getByRole('heading', { name: 'Liste', exact: true }).waitFor()
    assert.equal(await page.getByRole('tab', { name: 'Dati società' }).count(), 0)
    if (width < 992) await page.getByRole('button', { name: 'Apri menu' }).click()
    await page.getByRole('menuitem', { name: /Dati società/ }).click()
    await page.getByRole('heading', { name: 'Dati società', exact: true }).waitFor()
    assert.equal(new URL(page.url()).hash, '#/dati-societa')
    assert.equal(actions.some((r) => r.action === 'managementDatiSocieta'), false)
    await page.getByRole('button', { name: 'Accedi come amministratore' }).click()
    await page.getByLabel('Password amministratore').fill('test-password')
    await page.getByRole('button', { name: 'Accedi', exact: true }).click()
    await page.getByRole('button', { name: 'Aggiungi campo' }).click()
    await page.getByLabel(etichetta('Nome')).fill('Password posta societaria')
    if (width === 820) {
      await page.getByText('Per usare gli alias, aggiorna il servizio Apps Script.').waitFor()
      assert.equal(await page.getByLabel(etichetta('Alias')).count(), 0)
    } else await page.getByLabel(etichetta('Alias')).fill(' Posta club ')
    await page.getByLabel(etichetta('Valore')).fill('valore-test')
    await page.getByRole('button', { name: 'Salva', exact: true }).click()
    await page.getByText('Password posta societaria', { exact: true }).waitFor()
    if (width !== 820) {
      const campo = page.locator('.liste-indice-riga').filter({ hasText: 'Posta club' })
      await campo.getByText('Password posta societaria', { exact: true }).waitFor()
      const cerca = page.getByLabel('Cerca campi')
      await cerca.fill('inesistente')
      await campo.waitFor({ state: 'hidden' })
      await cerca.fill('POSTA CLUB')
      await campo.waitFor()
      await cerca.fill('societaria')
      await campo.waitFor()
      await cerca.clear()
      await page.reload()
      await campo.waitFor()
      assert.equal(actions.find((r) => r.action === 'managementSalvaDatoSocieta').alias, 'Posta club')
    } else {
      assert.equal('alias' in actions.find((r) => r.action === 'managementSalvaDatoSocieta'), false)
    }
    assert.equal(await page.getByText('valore-test', { exact: true }).count(), 0)
    await page.getByRole('button', { name: 'Mostra', exact: true }).click()
    await page.getByText('valore-test', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Modifica', exact: true }).click()
    await page.getByLabel(etichetta('Nome')).fill('Accesso posta societaria')
    if (width !== 820) {
      const alias = page.getByLabel(etichetta('Alias'))
      assert.equal(await alias.inputValue(), 'Posta club')
      await alias.clear()
    }
    await page.getByRole('button', { name: 'Salva', exact: true }).click()
    await page.getByText('Accesso posta societaria', { exact: true }).waitFor()
    assert.equal(await page.getByText('Posta club', { exact: true }).count(), 0)
    assert.equal(await page.getByText('valore-test', { exact: true }).count(), 0)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.evaluate(() => localStorage.removeItem('usriolunato:__management_token'))

    await page.goto(url + '/impostazioni')
    await page.reload()
    await page.getByRole('heading', { name: 'Info sull’app', exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Reset Conti' }).count(), 0)
    await page.evaluate(() => localStorage.setItem('usriolunato:__management_token', 'test-admin'))
    await page.reload()
    await page.getByRole('button', { name: 'Ripristina Conti' }).click()
    const ripristino = page.getByRole('dialog', { name: 'Ripristina Conti da backup' })
    await ripristino.getByRole('button', { name: 'Annulla' }).click()
    await ripristino.waitFor({ state: 'hidden' })
    assert.ok(!actions.some((r) => r.action === 'managementContiRipristina'))
    await page.getByRole('button', { name: 'Ripristina Conti' }).click()
    const ripristinato = page.waitForResponse((res) => res.request().postDataJSON()?.action === 'managementContiRipristina')
    await ripristino.getByRole('button', { name: 'Ripristina copia' }).click()
    assert.equal((await ripristinato).request().postDataJSON().tipo, 'manuale')
    await ripristino.waitFor({ state: 'hidden' })

    await page.getByRole('button', { name: 'Reset Conti' }).click()
    const reset = page.getByRole('dialog', { name: 'Conferma reset dei Conti' })
    await reset.getByLabel(etichetta('Saldo da cui ripartire')).fill('-10,75')
    const resettato = page.waitForResponse((res) => res.request().postDataJSON()?.action === 'managementContiReset')
    await reset.getByRole('button', { name: 'Reset Conti' }).click()
    const ultimo = (await resettato).request().postDataJSON()
    assert.equal(ultimo.adminToken, 'test-admin')
    assert.equal(ultimo.saldo, -10.75)
    await reset.waitFor({ state: 'hidden' })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(errors, [])
    await page.close()
  }
  console.log('Incassi e impostazioni Conti verificati su telefono, tablet e desktop.')
} finally {
  await browser?.close()
  await server.close()
}
