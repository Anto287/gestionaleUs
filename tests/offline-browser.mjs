import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures, mockDrive } from './fixtures.mjs'

const server = await createServer({
  cacheDir: 'node_modules/.cache/offline-tests',
  define: {
    'import.meta.env.VITE_OFFLINE': '"true"',
    'import.meta.env.VITE_DRIVE_URL': '"https://script.google.com/fixture-offline"',
  },
  server: { host: '127.0.0.1', port: 5297, strictPort: true },
})
await server.listen()
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  })
  for (const width of [390, 768, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
    const errors = []
    const calls = []
    const data = fixtures()
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (route) =>
      new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
    )
    await mockDrive(page, data)
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'onLine', { get: () => !sessionStorage.testOffline }),
    )
    await page.route('https://script.google.com/**', async (route) => {
      const body = route.request().postDataJSON()
      if (!body.action.endsWith('Checked')) return route.fallback()
      calls.push(body.requestId)
      const rows = data[body.collection]
      const old = rows.find((x) => x.id === (body.record?.id ?? body.id)) ?? null
      if (JSON.stringify(old) !== JSON.stringify(body.atteso))
        return route.fulfill({ json: { ok: false, error: 'Conflitto simulato' } })
      if (old) rows.splice(rows.indexOf(old), 1)
      if (body.record) rows.push(body.record)
      await route.fulfill({ json: { ok: true } })
    })
    await page.goto('http://127.0.0.1:5297/#/partite')
    const ready = page.getByText('Cerca e verifica', { exact: true })
    await ready.waitFor()
    await page.evaluate(async () => {
      sessionStorage.testOffline = '1'
      window.dispatchEvent(new Event('offline'))
      const api = await import('/src/core/api/driveStore.ts')
      const row = (await api.listAll([{ collection: 'partite', season: '2026/27' }])).partite[0]
      await api.remove('partite', '2026/27', row.id, crypto.randomUUID(), row)
    })
    assert.equal(calls.length, 0)
    await page.reload()
    await ready.waitFor()
    await page
      .getByText(/Modifiche da sincronizzare: 1/)
      .first()
      .waitFor()
    assert.equal(
      await page.evaluate(async () => {
        const api = await import('/src/core/api/driveStore.ts')
        return (await api.listAll([{ collection: 'partite', season: '2026/27' }])).partite.length
      }),
      4,
    )
    await page.evaluate(() => {
      delete sessionStorage.testOffline
      window.dispatchEvent(new Event('online'))
    })
    await page.waitForFunction(
      async () => (await (await import('/src/core/storage/offline.ts')).records('history')).length === 1,
    )
    assert.equal(data.partite.length, 4)
    await ready.click()
    await page.locator('.ant-drawer:visible .ant-select:visible').last().click()
    await page.locator('.ant-select-item-option-content').filter({ hasText: 'Cestino' }).click()
    await page.getByText('Ripristina', { exact: true }).last().click()
    await Promise.all([
      page.waitForEvent('load'),
      page.locator('.ant-popconfirm button.ant-btn-primary').click(),
    ])
    await ready.waitFor()
    assert.equal(data.partite.length, 5)
    assert.equal(calls.length, 2)
    const result = await page.evaluate(async () => {
      const api = await import('/src/core/api/driveStore.ts')
      const db = await import('/src/core/storage/offline.ts')
      await api.remove('partite', '2026/27', 'p0', crypto.randomUUID(), { id: 'p0' })
      await api.sincronizzaCoda()
      const queue = await db.records('pending')
      await db.clearOffline()
      return [queue.length, queue[0]?.issue, (await db.records('history')).length]
    })
    assert.equal(result[0], 1)
    assert.match(result[1], /Conflitto/)
    assert.equal(result[2], 0)
    assert.equal(calls.length, 3)
    assert.deepEqual(errors, [])
    console.log(width, 'offline, ricarica, invio, ripristino, conflitto e pulizia verificati')
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
