import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures } from './fixtures.mjs'

const server = await createServer({ server: { host: '127.0.0.1', port: 5177, strictPort: true } })
await server.listen()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, headless: true })
  for (const width of [1440, 768, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 950 }, reducedMotion: 'reduce' })
    const page = await context.newPage(), data = fixtures(), errors = [], calls = []
    const old = { id: '00000000-0000-4000-8000-000000000001', nome: 'Vecchio tablet', browser: 'Safari', sistema: 'iOS', primoAccesso: '2025-01-01T10:00:00Z', ultimoAccesso: '2025-02-01T10:00:00Z' }
    let removed = false
    let device, nome = '', token = '', requestIds = []
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
    await context.route('https://script.google.com/**', async (route) => {
      const b = route.request().postDataJSON(), res = { ok: true }
      calls.push(b.action)
      if (b.device) device = b.device
      if (b.action === 'seasons') {
        if (b.secret !== 'test-only') Object.assign(res, { ok: false, error: 'non autorizzato' })
        else Object.assign(res, { stagioni: ['2026/27'], attiva: '2026/27' })
      }
      else if (b.action === 'listAll') res.liste = b.richieste.map((r) => ({ collection: r.collection, items: data[r.collection] || [] }))
      else if (b.action === 'list') res.items = data[b.collection] || []
      else if (b.action === 'managementLogin') {
        if (b.password !== 'test-admin') Object.assign(res, { ok: false, error: 'Password amministratore errata.' })
        else { token = 'test-session'; Object.assign(res, { token, persistent: true }) }
      } else if (b.action.startsWith('management')) {
        if (!token || b.adminToken !== token) Object.assign(res, { ok: false, code: 'ADMIN_AUTH', error: 'Sessione scaduta' })
        else if (b.action === 'managementLogout') token = ''
        else if (b.action === 'managementOverview') Object.assign(res, {
          totale: 14, campione: 14, tesserati: 2, admin: 1, aperture: 4,
          ultimi: [{id: 'evt', azione: 'Accesso tesserato', deviceId: 'tesserato', giocatore: 'Marco Bianchi', data: old.ultimoAccesso}],
        })
        else if (b.action === 'managementDevices') res.devices = [...(removed ? [] : [old]), { ...device, nome, primoAccesso: '2026-10-28T10:00:00Z', ultimoAccesso: '2026-10-28T12:00:00Z' }]
        else if (b.action === 'managementRemoveDevice') {
          assert.equal(b.id, old.id)
          assert.equal(b.ultimoAccesso, old.ultimoAccesso)
          removed = true
        }
        else if (b.action === 'managementActivities' && b.filters.sezione === 'tesserati') {
          res.total = 1
          res.activities = [{ id: 'accesso', deviceId: 'tesserato', data: old.ultimoAccesso, azione: 'Accesso tesserato', sezione: 'tesserati', stagione: '2026-27', elemento: 'Ada Rossi', esito: 'riuscita', dettagli: [] }]
        }
        else if (b.action === 'managementRenameDevice') { nome = b.nome; res.device = { ...device, nome, primoAccesso: '2026-10-28T10:00:00Z', ultimoAccesso: '2026-10-28T12:00:00Z' } }
        else if (b.action === 'managementActivities') { res.total = 1; res.activities = [{ id: 'activity-test', deviceId: device.id, data: '2026-10-28T12:00:00Z', azione: 'Modifica', sezione: 'conti', stagione: 'globale', elemento: 'Movimento di prova', esito: 'riuscita', dettagli: [{ campo: 'importo', prima: '100', dopo: '120' }] }] }
      } else if (b.action === 'put') {
        requestIds.push(b.requestId)
        // Primo tentativo fallito, il secondo simula il replay della risposta.
        if (requestIds.length === 1) Object.assign(res, { ok: false, error: 'risposta persa di prova' })
      }
      await route.fulfill({ json: res })
    })
    await page.goto('http://127.0.0.1:5177/#/management')
    const ingresso = page.locator('.gate')
    const passwordApp = ingresso.getByPlaceholder('••••••••')
    const entra = ingresso.locator('button[type="submit"]')
    await passwordApp.fill('errata')
    await entra.click()
    await ingresso.getByText('Password errata. Riprova.', { exact: true }).waitFor()

    await page.evaluate(() => {
      const salva = Storage.prototype.setItem
      Storage.prototype.setItem = function (chiave, valore) {
        if (this === localStorage && chiave === 'usriolunato:__secret') throw new DOMException('Salvataggio di prova bloccato', 'QuotaExceededError')
        return salva.call(this, chiave, valore)
      }
      window.addEventListener('abilita-salvataggio-di-prova', () => { Storage.prototype.setItem = salva }, { once: true })
    })
    await passwordApp.fill('test-only')
    await entra.click()
    await ingresso.getByText('Il browser non riesce a salvare l’accesso.', { exact: true }).waitFor()
    assert.equal(await page.locator('.app-container').count(), 0)
    assert.equal(await page.evaluate(() => localStorage.getItem('usriolunato:__secret')), null)
    await page.evaluate(() => window.dispatchEvent(new Event('abilita-salvataggio-di-prova')))
    await entra.click()
    await page.locator('.app-container').waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('usriolunato:__secret')), 'test-only')
    await page.waitForURL('**/#/')
    assert.equal(await page.getByRole('menuitem', { name: /Management$/ }).count(), 0)
    assert.equal(calls.includes('managementDevices'), false)
    const logo = page.locator(width > 1000 ? '.brand-logo' : '.topbar-logo')
    for (let i = 0; i < 4; i++) await logo.click()
    assert.equal(await page.getByRole('dialog', { name: 'Accesso Management' }).count(), 0)
    await logo.click()
    const dialog = page.getByRole('dialog', { name: 'Accesso Management' })
    await dialog.getByLabel('Password amministratore', { exact: true }).fill('errata')
    await dialog.getByRole('button', { name: 'Accedi', exact: true }).click()
    await page.getByText('Password amministratore errata.', { exact: true }).waitFor()
    await dialog.getByLabel('Password amministratore', { exact: true }).fill('test-admin')
    await dialog.getByRole('button', { name: 'Accedi', exact: true }).click()
    await page.getByRole('tab', { name: 'Dispositivi', exact: true }).waitFor()
    await page.getByText('Movimento di prova', { exact: true }).waitFor()
    const filtri = page.locator('.registro-filtri > summary')
    await filtri.click()
    await page.getByRole('button', { name: 'Applica filtri' }).waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    await filtri.click()
    await page.locator('.ant-table-row-expand-icon').first().click()
    await page.getByText('importo', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Accessi tesserati', exact: true }).click()
    await page.getByText('Accesso tesserato', { exact: true }).waitFor()
    await page.getByText('Ada Rossi', { exact: true }).first().waitFor()
    await page.getByRole('button', { name: 'Azzera filtri', exact: true }).click()
    await page.getByText('Movimento di prova', { exact: true }).waitFor()
    await page.screenshot({ path: `/tmp/team-management-activities-${width}.png`, fullPage: true })
    if (width >= 1024) {
      await page.getByRole('tab', { name: 'Riepilogo', exact: true }).click()
      await page.getByText('Marco Bianchi', { exact: true }).waitFor()
    }
    await page.getByRole('tab', { name: 'Dispositivi', exact: true }).click()
    await page.getByRole('button', { name: /Inattivi oltre 90 giorni/ }).click()
    await page.getByText('Vecchio tablet', { exact: true }).waitFor()
    await page.getByRole('button', { name: 'Tutti i dispositivi' }).click()
    await page.getByRole('button', { name: 'Rimuovi', exact: true }).click()
    await page.locator('.ant-popconfirm').getByRole('button', { name: 'Rimuovi', exact: true }).click()
    await page.getByText('Vecchio tablet', { exact: true }).waitFor({ state: 'hidden' })
    assert.equal(removed, true)
    await page.getByRole('button', { name: 'Rinomina', exact: true }).click()
    await page.getByLabel('Nome dispositivo', { exact: true }).fill('PC Lavoro')
    await page.getByRole('button', { name: 'Salva', exact: true }).click()
    await page.getByRole('tabpanel', { name: 'Dispositivi', exact: true }).getByText('PC Lavoro', { exact: true }).waitFor()
    await page.screenshot({ path: `/tmp/team-management-devices-${width}.png`, fullPage: true })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'nessun overflow della pagina')
    assert.equal(await page.evaluate(() => localStorage.getItem('usriolunato:__management_token')), 'test-session')
    const loginsBeforeReload = calls.filter((a) => a === 'managementLogin').length
    await page.reload()
    await page.getByRole('tab', { name: 'Dispositivi', exact: true }).waitFor()
    await page.getByText('Movimento di prova', { exact: true }).waitFor()
    assert.equal(calls.filter((a) => a === 'managementLogin').length, loginsBeforeReload, 'nessun nuovo login al ricaricamento')
    const reopened = await context.newPage()
    reopened.on('pageerror', (e) => errors.push(e.message))
    await reopened.goto('http://127.0.0.1:5177/#/management')
    await reopened.getByRole('tab', { name: 'Dispositivi', exact: true }).waitFor()
    await reopened.close()
    assert.equal(calls.filter((a) => a === 'managementLogin').length, loginsBeforeReload, 'accesso mantenuto riaprendo una scheda')
    if (width < 1000) await page.getByRole('button', { name: 'Apri menu', exact: true }).click()
    const managementMenu = page.getByRole('menuitem', { name: /Management$/ })
    await managementMenu.waitFor()
    await managementMenu.click()
    await page.getByRole('button', { name: 'Disconnetti Management' }).waitFor()
    await page.clock.install()
    await page.clock.fastForward(31 * 60 * 1000)
    await page.getByRole('button', { name: 'Disconnetti Management' }).waitFor()
    assert.equal(calls.includes('managementLogout'), false, 'nessuna revoca automatica dopo 30 minuti')
    const observer = await context.newPage()
    await observer.goto('http://127.0.0.1:5177/#/management')
    await observer.getByRole('tab', { name: 'Dispositivi', exact: true }).waitFor()
    await page.getByRole('button', { name: 'Disconnetti Management' }).click()
    await observer.waitForURL('**/#/')
    await observer.close()
    await page.waitForURL('**/#/')
    await page.waitForFunction(() => !document.querySelector('h3')?.textContent?.includes('Management'))
    assert.equal(calls.includes('managementLogout'), true)
    assert.equal(await page.evaluate(() => localStorage.getItem('usriolunato:__management_token')), null)
    await page.reload()
    await page.locator('.app-container').waitFor()
    assert.equal(await page.getByRole('menuitem', { name: /Management$/ }).count(), 0, 'disconnessione conservata al riavvio')
    // Una scrittura ritentata conserva lo stesso requestId.
    await page.goto('http://127.0.0.1:5177/#/conti')
    await page.getByText('12 di 12 movimenti').waitFor()
    await page.getByRole('button', { name: /Nuovo movimento/ }).click()
    const spaced = (text) => text.split(/(\s+)/).map((part) => /\s/.test(part) ? part : [...part].join('\u2060')).join('')
    await page.getByPlaceholder(spaced('es. Sponsor, Pagamento campo…')).fill('Prova identificativo richiesta')
    await page.getByLabel(spaced('Importo (€)'), { exact: true }).fill('8')
    await page.getByRole('button', { name: /Registra/ }).click()
    await page.getByRole('button', { name: /Riprova salvataggio/ }).click()
    await page.getByRole('button', { name: /Riprova salvataggio/ }).waitFor({ state: 'hidden' })
    assert.equal(requestIds.length, 2)
    assert.ok(requestIds[0])
    assert.equal(requestIds[0], requestIds[1], 'stesso requestId al ritentativo')
    const firstId = await page.evaluate(() => localStorage.getItem('usriolunato:__device_id'))
    await page.reload()
    await page.getByText('12 di 12 movimenti').waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('usriolunato:__device_id')), firstId)
    assert.deepEqual(errors, [])
    console.log(`Management verificato a ${width}px: accesso diretto bloccato, cinque click, password errata, login, dettagli, rinomina, menu e sessione persistenti, revoca e persistenza dispositivo`)
    await context.close()
  }
} finally { await browser?.close(); await server.close() }
