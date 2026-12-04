import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const script = fileURLToPath(new URL('../scripts/versione-app.mjs', import.meta.url))

test('lo storico GitHub segue le versioni pubblicate e non include il corpo dei commit', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'gestionale-versioni-'))
  const env = {
    ...process.env,
    GIT_AUTHOR_DATE: '2026-12-01T10:00:00Z',
    GIT_COMMITTER_DATE: '2026-12-01T10:00:00Z',
  }
  const esegui = (bin: string, ...args: string[]) =>
    execFileSync(bin, args, { cwd, env, encoding: 'utf8' }).trim()
  const git = (...args: string[]) => esegui('git', '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args)

  try {
    git('init', '-q')
    mkdirSync(join(cwd, 'scripts'))
    writeFileSync(join(cwd, 'scripts', 'versione-app.mjs'), 'versione iniziale\n')
    git('add', '.')
    git('commit', '-qm', 'feat: prima versione')
    git('commit', '--allow-empty', '-qm', 'feat: Schede atleti (#101)', '-m', 'Nota interna da non mostrare')
    git('commit', '--allow-empty', '-qm', 'Merge pull request #102 from progetto/branch', '-m', 'fix: Corregge un allineamento\n\nAltre informazioni interne')
    git('commit', '--allow-empty', '-qm', 'perf: Titolo diretto da non pubblicare')

    assert.equal(esegui(process.execPath, script), '1.3.2')
    const righe = JSON.parse(esegui(process.execPath, script, '--changelog'))
    assert.deepEqual(righe.map(({ versione }: { versione: string }) => versione), ['1.3.2', '1.3.1', '1.3.0', '1.2.0'])
    assert.equal(righe[0].nota, 'Aggiornamento del gestionale')
    assert.match(righe[0].url, /\/commit\/[a-f0-9]{40}$/)
    assert.equal(righe[1].nota, 'Corregge un allineamento')
    assert.match(righe[1].url, /\/pull\/102$/)
    assert.equal(righe[2].nota, 'Schede atleti')
    assert.match(righe[2].url, /\/pull\/101$/)
    assert.equal(righe[2].giorno, '2026-12-01')
    assert.doesNotMatch(JSON.stringify(righe), /informazioni interne|da non mostrare|da non pubblicare/)
  } finally {
    rmSync(cwd, { force: true, recursive: true })
  }
})
