import { chromium } from 'playwright'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mockDrive } from './fixtures.mjs'
const server = await createServer({ server: { host: '127.0.0.1', port: 5262, strictPort: true } })
await server.listen()
const root = 'http://127.0.0.1:5262/'
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
})
try {
  for (const width of [320, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(12000)
    const calls = [],
      errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const nome = 'Alessandro Gianmarco'
    const avversario = 'Unione Sportiva San Giovanni e San Bartolomeo della Montagna'
    const codice = 'codice-di-prova'
    await page.route('https://script.google.com/**', (r) => {
      const b = r.request().postDataJSON()
      calls.push(b)
      return r.fulfill({
        json:
          calls.length === 1
            ? {
                ok: true,
                stagione: '2026-27',
                scheda: { nome, cognome: 'Cognome composto molto lungo', maglia: 7, ruolo: 'DC' },
                allenamenti: {
                  totale: 10,
                  righe: [
                    { nome: 'Verdi G.', presenze: 9, io: false },
                    { nome: 'Rossi L.', presenze: 7, io: true },
                  ],
                },
                stats: { presenze: 4, gol: 2, assist: 1, vinte: 2, pari: 1, perse: 1 },
                partite: [
                  { data: '2026-12-19', ora: '15:00', avversario, inCasa: true, giocata: false },
                  {
                    data: '2026-12-05',
                    avversario: 'Blu',
                    inCasa: false,
                    giocata: true,
                    fatti: 2,
                    subiti: 1,
                  },
                ],
                classifica: { data: '2026-12-01', righe: [{ squadra: avversario, punti: 10, giocate: 5 }] },
              }
            : { ok: false },
      })
    })
    await page.goto(root)
    await page.getByText('Area tesserati', { exact: true }).click()
    await page.getByLabel('Codice personale').fill(codice)
    await page.getByText('Accedi', { exact: true }).click()
    await page.getByRole('heading', { name: /Alessandro/ }).waitFor()
    for (const [tab, txt] of [
      ['Scheda', 'La mia scheda'],
      ['Allenamenti', 'Verdi G.'],
      ['Partite', '1 – 2'],
      ['Classifica', avversario],
      ['Statistiche', 'Presenze · 4'],
    ]) {
      const t = page.getByRole('tab', { name: tab, exact: true })
      await t.click()
      assert.equal(await page.locator('input,textarea,[contenteditable=true]').count(), 0)
      const voce = page.getByRole('tabpanel').getByText(txt, { exact: true })
      await voce.waitFor()
      if (tab === 'Allenamenti') {
        const toggle = page.getByRole('tabpanel').locator('summary')
        await toggle.click()
        await voce.waitFor({ state: 'hidden' })
        await page.getByRole('tab', { name: 'Scheda', exact: true }).click()
        await t.click()
        await toggle.waitFor()
        await voce.waitFor({ state: 'hidden' })
        await toggle.click()
        await voce.waitFor()
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    }
    assert.equal(
      await page.evaluate(
        (c) => JSON.stringify([localStorage, sessionStorage, location.href]).includes(c),
        codice,
      ),
      false,
    )
    if (width === 320) {
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await page.getByText('Verifica accesso…').waitFor()
      assert.equal(await page.getByText(/Alessandro/).count(), 0)
      await page.evaluate(() => {
        Reflect.deleteProperty(document, 'hidden')
        document.dispatchEvent(new Event('visibilitychange'))
      })
    } else await page.getByText('Aggiorna', { exact: true }).click()
    await page.getByText(/Codice non valido/).waitFor()
    assert.deepEqual(calls, [true, false].map((ingresso) => ({ action: 'tesseratoLeggi', codice, ingresso })))
    await page.goto(root + '#/conti')
    await page.getByText('Entra', { exact: true }).waitFor()
    assert.deepEqual(errors, [])
    await page.close()
    const admin = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    admin.setDefaultTimeout(12000)
    await mockDrive(admin)
    await admin.addInitScript(() => localStorage.setItem('usriolunato:__management_token', 'demo-admin'))
    await admin.route('https://script.google.com/**', (r) => {
      const body = r.request().postDataJSON()
      if (body.action === 'standings')
        return r.fulfill({
          json: { ok: true, tipo: 'api', aggiornato: '2026-12-01', righe: [{ squadra: 'Blu', punti: 5 }] },
        })
      if (body.action !== 'managementTesserati') return r.fallback()
      return r.fulfill({
        json: body.operazione === 'crea' ? { ok: true, codice: 'x'.repeat(108) } : { ok: true },
      })
    })
    await admin.goto(root + '#/impostazioni')
    const card = admin.locator('.ant-card').filter({ hasText: 'Accessi tesserati' }).last()
    await card.locator('.ant-select').click()
    await admin.locator('.ant-select-item-option').first().click()
    await card.getByText('Genera codice').click()
    await admin.getByText('Genera', { exact: true }).click()
    await card.getByText(/Salva il codice/).waitFor()
    assert.equal(await admin.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
    await card.getByText('Revoca', { exact: true }).click()
    await admin.locator('.ant-popconfirm').getByText('Revoca', { exact: true }).click()
    await card.getByText('Accesso revocato.').waitFor()
    await admin.goto(root + '#/classifica')
    await admin.getByText('Pubblica per i tesserati', { exact: true }).click()
    await admin.getByText('Pubblica', { exact: true }).click()
    await admin.getByText('Classifica pubblicata', { exact: true }).waitFor()
    await admin.close()
    console.log(width, 'accesso, lettura, revoca e gestione verificati')
  }
} finally {
  await browser.close()
  await server.close()
}
