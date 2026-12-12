import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
})
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.log(e.message.slice(0, 200))
  })
  await page.route(/^https?:/, (route) => {
    errors.push(route.request().url())
    return route.abort()
  })
  await page.goto(pathToFileURL('dist-demo/Anteprima.html').href)
  await page.getByText('Demo · Cerca e verifica', { exact: true }).waitFor({ timeout: 10000 })
  await page.evaluate(() => (location.hash = '/impostazioni'))
  await page.getByText('Menu su questo dispositivo', { exact: true }).waitFor()
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(300)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false)
  }
  await page.getByRole('checkbox', { name: 'Grafiche IG', exact: true }).click()
  await Promise.all([page.waitForEvent('load'), page.getByText('Salva menu', { exact: true }).click()])
  await page.getByText('Menu su questo dispositivo', { exact: true }).waitFor()
  assert.equal(await page.getByRole('checkbox', { name: 'Grafiche IG', exact: true }).isChecked(), false)
  assert.deepEqual(errors, [])
  console.log('Anteprima autonoma senza rete, menu e preferenze verificati')
} finally {
  await browser.close()
}
