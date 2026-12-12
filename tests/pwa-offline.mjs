import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { fixtures } from './fixtures.mjs'
import assert from 'node:assert/strict'
const root = 'http://127.0.0.1:5280'
const outDir = 'dist-demo/pwa'
Object.assign(process.env, {
  VITE_DRIVE_URL: root + '/fake-drive',
  VITE_OFFLINE: 'true',
  VITE_CLUB_ID: 'club-test',
  VITE_CLUB_NAME: 'Atletico Demo',
  VITE_PRIMARY: '#226655',
  VITE_TABLE_BACKUPS: 'true',
})
await build({ build: { outDir }, logLevel: 'error' })
const data = fixtures()
const writes = []
let accessoNegato = false
const server = await preview({
  base: '/gestionaleUs/',
  build: { outDir },
  preview: { host: '127.0.0.1', port: 5280, strictPort: true },
  plugins: [
    {
      name: 'solo-fixture',
      configurePreviewServer(s) {
        s.middlewares.use('/fake-drive', async (req, res) => {
          let raw = ''
          for await (const chunk of req) raw += chunk
          const b = JSON.parse(raw)
          if (accessoNegato) return res.end(JSON.stringify({ ok: false, error: 'Accesso negato' }))
          const r = { ok: true }
          if (b.action === 'seasons') Object.assign(r, { stagioni: ['2026/27'], attiva: '2026/27' })
          if (b.action === 'listAll')
            r.liste = b.richieste.map(({ collection }) => ({ collection, items: data[collection] ?? [] }))
          if (b.action === 'list') r.items = data[b.collection] ?? []
          if (b.action === 'deleteChecked') {
            writes.push(b.requestId)
            data[b.collection] = data[b.collection].filter((x) => x.id !== b.id)
          }
          if (b.action === 'managementBackupUS') {
            if (b.operazione === 'stato')
              Object.assign(r, {
                automatico: false,
                copie: [{ slot: 'manuale', data: new Date().toISOString() }],
              })
            else if (b.operazione === 'vedi')
              Object.assign(r, {
                data: new Date().toISOString(),
                tabelle: [{ collection: 'partite', season: '2026-27', count: 4 }],
              })
            else writes.push('imprevista')
          }
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify(r))
        })
      },
    },
  ],
})
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  })
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message)
  })
  await page.route(/^https:/, (route) => route.abort())
  await page.addInitScript(() => {
    localStorage.setItem('club-test:__secret', 'fixture')
    localStorage.setItem('club-test:__management_token', 'fixture-admin')
    localStorage.setItem('usriolunato:__secret', 'altro')
  })
  await page.goto(root + '/gestionaleUs/#/impostazioni')
  await page.getByText('Cerca e verifica', { exact: true }).waitFor()
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  assert.match(await page.title(), /Atletico Demo/)
  await page.getByText('Verifica copie', { exact: true }).click()
  await page.getByText('Crea copia manuale', { exact: true }).waitFor()
  await page
    .locator('.ant-card')
    .filter({ hasText: 'Backup delle tabelle' })
    .last()
    .locator('.ant-select')
    .first()
    .click()
  await page.locator('.ant-select-item-option-content').filter({ hasText: 'manuale' }).click()
  await page.getByText('Anteprima copia', { exact: true }).click()
  await page.getByText('Scegli la tabella', { exact: true }).waitFor()
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
  }
  await context.setOffline(true)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page
    .getByText(/Offline · Copia locale/)
    .first()
    .waitFor()
  await page.evaluate(() => (location.hash = '/conti'))
  await page.locator('.app-container .page-header').filter({ hasText: 'Conti' }).waitFor()
  assert.equal(await page.evaluate(() => localStorage.getItem('usriolunato:__secret')), 'altro')
  // Una risposta di diniego non deve mai essere sostituita dalla cache.
  accessoNegato = true
  await context.setOffline(false)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByText('Non riesco a leggere le stagioni dal Drive').waitFor()
  assert.equal(await page.locator('.app-container').count(), 0)
  assert.deepEqual(errors, [])
  assert.deepEqual(writes, [])
  console.log(
    'PWA di prova riaperta senza rete. Profilo alternativo, cache, dashboard backup e layout verificati.',
  )
} finally {
  await browser?.close()
  await server.close()
}
