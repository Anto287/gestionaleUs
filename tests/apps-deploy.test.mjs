import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

test('deploy simulato su sorgente singolo e blocco se cambia impronta', () => {
  const dir = mkdtempSync(join(tmpdir(), 'clasp-finto-'))
  const source = 'function mgmtSnapshot_(){}\nfunction listAllItems(){}\n'
  const log = join(dir, 'log')
  try {
    writeFileSync(
      join(dir, 'clasp'),
      '#!' +
        process.execPath +
        '\n' +
        `
      const fs = require('node:fs')
      const action = process.argv[2]
      fs.appendFileSync(process.env.LOG,action+' ')
      if(action==='clone') fs.writeFileSync('Code.js',process.env.SOURCE)
      if(action==='push'){
        const s=fs.readFileSync('Code.js','utf8')
        if(!s.startsWith(process.env.SOURCE)||s.split('// BEGIN GESTIONALE US V2').length!==2||!s.includes('function usBackupAdmin_')) process.exit(1)
      }
    `,
      { mode: 0o700 },
    )
    const run = (hash) =>
      execFileSync(process.execPath, ['scripts/apps-script.mjs', '--pubblica'], {
        env: {
          PATH: dir,
          LOG: log,
          SOURCE: source,
          US_SCRIPT_ID: 'fixture',
          US_DEPLOYMENT_ID: 'fixture',
          US_PROJECT_HASH: hash,
        },
        stdio: 'pipe',
      })
    assert.throws(() => run('errato'), /Sorgente diverso/)
    run(createHash('sha256').update(source).digest('hex'))
    assert.equal(readFileSync(log, 'utf8'), 'clone clone push redeploy ')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
