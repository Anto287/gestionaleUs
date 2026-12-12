import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { readFile, writeFile } from 'node:fs/promises'

// Un solo HTML di prova, senza service worker né configurazione del Drive.
process.env.VITE_DRIVE_URL = ''
const logo = (await readFile('public/logo.png')).toString('base64')
await build({
  configFile: false,
  mode: 'demo',
  base: './',
  publicDir: false,
  envDir: false,
  plugins: [
    react(),
    {
      name: 'demo-isolata',
      resolveId(id) {
        if (id === 'virtual:pwa-register') return '\0no-sw'
      },
      load(id) {
        if (id === '\0no-sw') return 'export const registerSW=()=>()=>{}'
      },
      transform(code, id) {
        if (id.endsWith('/src/club.ts'))
          return code.replace(
            /export const logoUrl = .*/,
            "export const logoUrl = 'data:image/png;base64," + logo + "'",
          )
      },
    },
  ],
  build: {
    outDir: 'dist-demo',
    assetsInlineLimit: 16000000,
    cssCodeSplit: false,
    target: 'esnext',
    rolldownOptions: { input: 'tests/demo.html', output: { codeSplitting: false } },
  },
})
const html = await readFile('dist-demo/tests/demo.html', 'utf8')
const js = await readFile('dist-demo/' + html.match(/src="\.\.\/(assets\/[^"]+\.js)"/)[1], 'utf8')
const css = await readFile('dist-demo/' + html.match(/href="\.\.\/(assets\/[^"]+\.css)"/)[1], 'utf8')
if (js.includes('script.google.com/macros/s/')) throw Error('Endpoint Drive incluso nella demo')
const csp =
  '<meta http-equiv="Content-Security-Policy" content="connect-src data: blob:; img-src data: blob:; font-src data:; frame-src blob: data:; object-src \'none\'">'
await writeFile(
  'dist-demo/Anteprima.html',
  html
    .replace('<head>', '<head>' + csp)
    .replace(/<link[^>]*\.css"[^>]*>/, () => '<style>' + css + '</style>')
    .replace(
      /<script[^>]+><\/script>/,
      () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>',
    ),
)
