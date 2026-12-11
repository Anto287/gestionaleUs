import { readdirSync, statSync } from 'node:fs'

const files = readdirSync('dist/assets').filter((path) => /\.(css|js)$/.test(path))
const sizes = files.map((path) => ({ path, bytes: statSync('dist/assets/' + path).size }))
const total = sizes.reduce((n, file) => n + file.bytes, 0)
const [largest] = sizes.sort((a, b) => b.bytes - a.bytes)
if (!largest) throw Error('Build assente')
console.log({ total, largest })
if (largest.bytes > 550000 || total > 5900000)
  throw Error('Verificare il peso della build prima di aumentare le soglie')
