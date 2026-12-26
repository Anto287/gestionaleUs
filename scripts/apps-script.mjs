import { readFileSync, writeFileSync, mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const dir = 'backend/apps-script/'
const blocks = ['delta-opzionale.gs', 'conflitti-opzionale.gs', 'backup-tabelle.gs', 'tesserati.gs', 'management.gs', 'classifica.gs']
const code = blocks.map((file) => readFileSync(dir + file, 'utf8').trimEnd()).join('\n\n')
const version = createHash('sha256').update(code).digest('hex').slice(0, 12)
const start = '// BEGIN GESTIONALE US V2'
const end = '// END GESTIONALE US V2'
const output = start + '\n// Versione ' + version + '\n' + code + '\n' + end + '\n'
const artifact = dir + 'Aggiornamento-US.gs'
if (process.argv.includes('--genera')) writeFileSync(artifact, output)
if (readFileSync(artifact, 'utf8') !== output)
  throw Error('Rigenera il blocco unificato con npm run backend:build')
console.log('Aggiornamento verificato', version)
if (process.argv.includes('--pubblica')) {
  const { US_SCRIPT_ID: script, US_DEPLOYMENT_ID: deployment, US_PROJECT_HASH: hash } = process.env
  if (!script || !deployment || !hash)
    throw Error('Specificare progetto, deployment e impronta del sorgente di prova')
  const cwd = mkdtempSync(join(tmpdir(), 'us-script-'))
  const clasp = (...args) => execFileSync('clasp', args, { cwd, stdio: 'inherit' })
  try {
    clasp('clone', script)
    const files = readdirSync(cwd).filter((f) => /\.(js|gs)$/.test(f))
    if (files.length !== 1) throw Error('Aggiornamento automatico solo per progetti a sorgente unico')
    const file = join(cwd, files[0])
    const current = readFileSync(file, 'utf8')
    if (createHash('sha256').update(current).digest('hex') !== hash)
      throw Error('Sorgente diverso da quello verificato')
    const base = current.split(start)[0]
    if (
      !base.includes('function mgmtSnapshot_') ||
      !base.includes('function listAllItems') ||
      base.includes('function usBackupAdmin_') ||
      base.includes('p.verificaVersione') ||
      base.includes('req.delta !== 1') ||
      (current.includes(start) && !current.trimEnd().endsWith(end))
    )
      throw Error('Verificare manualmente i blocchi già presenti')
    writeFileSync(file, base.trimEnd() + '\n\n' + output)
    clasp('push')
    clasp('redeploy', deployment, '-d', 'Gestionale US ' + version)
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
}
