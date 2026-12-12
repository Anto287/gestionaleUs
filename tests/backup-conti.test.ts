import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'

function setup() {
  const props = new Map<string, string>()
  const records = new Map<string, unknown[]>()
  let now = Date.now()
  class ClockDate extends Date {
    constructor() { super(now) }
  }
  const accesso = randomUUID()
  const sessione = randomUUID()
  const context = vm.createContext({
    Date: ClockDate,
    SpreadsheetApp: { flush() {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text: string) => ({ setMimeType() { return this }, getContent: () => text }) },
    Utilities: {
      getUuid: randomUUID, sleep() {}, DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_: string, value: string) => createHash('sha256').update(value).digest(),
      base64EncodeWebSafe: (bytes: Buffer) => bytes.toString('base64url'),
      formatDate: () => '2026-11-29',
    },
  })
  const source = readFileSync(new URL('../backend/apps-script/apps-script.gs', import.meta.url), 'utf8')
  vm.runInContext('const accessoTest = ' + JSON.stringify(accesso) + '\n' + source.replace("const SECRET = '';", 'const SECRET = accessoTest;'), context)
  context.mgmtProps_ = () => ({ getProperty: (k: string) => props.get(k), setProperty: (k: string, v: string) => props.set(k, v) })
  context.mgmtSession_ = (p: { adminToken?: string }) => p.adminToken === sessione
  context.listDalFoglio_ = (c: string, season: string) => structuredClone(records.get(c + '/' + season) || [])
  context.rebuildSheet_ = (c: string, season: string, items: unknown[]) => { records.set(c + '/' + season, structuredClone(items)) }
  const call = (body: Record<string, unknown>) => JSON.parse(context.route({ secret: accesso, ...body }).getContent())
  return { context, records, call, sessione, advance: (ms: number) => { now += ms } }
}

test('conti: tre copie indipendenti, ripristino riservato e reset con insoluti', () => {
  const s = setup()
  const files = new Map<string, { getId: () => string }>()
  const triggers: { getHandlerFunction: () => string }[] = []
  const newTrigger = (nome: string) => {
    const trigger = {
      timeBased: () => trigger, inTimezone: () => trigger, atHour: () => trigger,
      everyDays: () => trigger, onWeekDay: () => trigger,
      create: () => triggers.push({ getHandlerFunction: () => nome }),
    }
    return trigger
  }
  s.context.ScriptApp = { getProjectTriggers: () => triggers, newTrigger, WeekDay: { SUNDAY: 1 } }
  s.context.MimeType = { PLAIN_TEXT: 'text/plain' }
  s.context.DriveApp = { getFileById: (id: string) => files.get(id) }
  s.context.parentFolder_ = () => ({})
  s.context.ensureChildFolder_ = () => ({
    createFile(nome: string, testo: string) {
      const id = randomUUID()
      const file = {
        nome, testo, aggiornato: vm.runInContext('new Date()', s.context),
        getId: () => id, isTrashed: () => false, getLastUpdated: () => file.aggiornato,
        getBlob: () => ({ getDataAsString: () => file.testo }),
        setContent: (nuovo: string) => { file.testo = nuovo; file.aggiornato = vm.runInContext('new Date()', s.context) },
      }
      files.set(id, file)
      return file
    },
  })
  const adminToken = s.sessione
  const admin = (azione: string, body = {}) => s.call({ action: 'managementConti' + azione, adminToken, ...body })
  const dati = 'conti/globale'
  const mov = (id: string, importo: number, tipo: 'entrata' | 'uscita', saldato: boolean) => ({ id, data: '2026-11-28', descrizione: id, importo, tipo, saldato })
  const credito = mov('credito', 14, 'entrata', false)
  const debito = mov('debito', 6, 'uscita', false)
  const originale = [mov('entrata', 20.51, 'entrata', true), mov('uscita', 32.01, 'uscita', true), credito, debito]
  s.records.set(dati, originale)

  for (const azione of ['StatoBackup', 'AttivaBackup', 'BackupManuale', 'Ripristina', 'Reset']) {
    assert.equal(s.call({ action: 'managementConti' + azione }).code, 'ADMIN_AUTH')
  }
  assert.equal(admin('AttivaBackup').automatici, true)
  assert.equal(admin('AttivaBackup').automatici, true)
  assert.equal(triggers.length, 2)
  s.context.backupContiGiornaliero_()
  s.context.backupContiSettimanale_()
  const prima = admin('BackupManuale')
  assert.equal(files.size, 3)
  s.advance(10000)
  const dopo = admin('BackupManuale')
  assert.equal(files.size, 3)
  assert.notEqual(dopo.copie.manuale.data, prima.copie.manuale.data)
  assert.deepEqual(dopo.copie.giornaliero, prima.copie.giornaliero)
  assert.deepEqual(dopo.copie.settimanale, prima.copie.settimanale)
  assert.match(s.call({ action: 'exportPdf', id: [...files.keys()][0] }).error, /riservata/)

  const anteprima = admin('Anteprima')
  assert.equal(anteprima.saldo, -11.5)
  assert.equal(anteprima.aperti, 2)
  assert.equal(admin('Reset', { revisione: 'vecchia', saldo: 12 }).ok, false)
  assert.deepEqual(s.records.get(dati), originale)
  const reset = admin('Reset', { revisione: anteprima.revisione, saldo: -8.25 })
  assert.equal(reset.ok, true)
  assert.deepEqual(reset.items.slice(0, 2), [credito, debito])
  assert.deepEqual(reset.items.slice(2).map(({ tipo, importo, saldato }: ReturnType<typeof mov>) => ({ tipo, importo, saldato })), [{ tipo: 'uscita', importo: 8.25, saldato: true }])
  assert.equal(admin('Anteprima').saldo, -8.25)
  assert.equal(admin('Reset', { revisione: anteprima.revisione, saldo: 12 }).ok, false)

  const revisione = admin('Anteprima').revisione
  assert.equal(admin('Ripristina', { revisione, tipo: 'manuale', dataBackup: prima.copie.manuale.data }).ok, false)
  assert.deepEqual(admin('Ripristina', { revisione, tipo: 'settimanale', dataBackup: dopo.copie.settimanale.data }).items, originale)
})
