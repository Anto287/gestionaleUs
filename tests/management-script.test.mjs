import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'

class Sheet {
  rows = []
  constructor(name = '') { this.name = name }
  setName(name) { this.name = name }
  getName() { return this.name }
  appendRow(row) { this.rows.push(row) }
  setFrozenRows() {}
  deleteRows(start, count) { this.rows.splice(start - 1, count) }
  getLastRow() { return this.rows.length }
  getMaxRows() { return this.maxRows || 1000 }
  insertRowsAfter(_, count) { this.maxRows = this.getMaxRows() + count }
  getRange(row, col, count = 1, columns = 1) {
    const self = this
    return {
      getValue: () => self.rows[row - 1]?.[col - 1] ?? '',
      getValues: () => Array.from({ length: count }, (_, i) => Array.from({ length: columns }, (_, j) => self.rows[row + i - 1]?.[col + j - 1] ?? '')),
      setValues: (values) => values.forEach((r, i) => r.forEach((value, j) => { (self.rows[row + i - 1] ??= [])[col + j - 1] = value })),
      createTextFinder: (id) => {
        const finder = { matchEntireCell: () => finder, matchCase: () => finder, useRegularExpression: () => finder,
          findNext: () => {
            const i = self.rows.findIndex((r, i) => i >= row - 1 && i < row - 1 + count && r[col - 1] === id)
            return i < 0 ? null : { getRow: () => i + 1 }
          } }
        return finder
      },
    }
  }
}
function setup() {
  const props = new Map([['ADMIN_PASSWORD', 'admin-test-123456']]), cache = new Map(), sheets = [new Sheet('Sheet1')]
  const ss = { getId: () => 'private-management-id', getSheets: () => sheets, getSheetByName: (name) => sheets.find((s) => s.name === name), insertSheet: (name) => { const s = new Sheet(name); sheets.push(s); return s } }
  let locked = false, writes = 0, now = Date.now()
  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
  }
  const context = vm.createContext({ console, Date: ClockDate,
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: (k) => props.delete(k) }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) ?? null, put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    SpreadsheetApp: { create: () => ss, openById: () => ss, flush() {} },
    LockService: { getScriptLock: () => ({ waitLock() { assert.equal(locked, false, 'nessun lock annidato'); locked = true }, releaseLock() { locked = false } }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ setMimeType() { return this }, getContent: () => text }) },
    Utilities: { getUuid: randomUUID, sleep() {}, DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (_, s) => createHash('sha256').update(s).digest(), base64EncodeWebSafe: (bytes) => Buffer.from(bytes).toString('base64url'),
      formatDate: (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d),
    },
  })
  const source = readFileSync(process.env.APPS_SCRIPT_BASE || new URL('../backend/apps-script/apps-script.gs', import.meta.url), 'utf8').replace("const SECRET = '';", "const SECRET = 'app-test-secret';")
  vm.runInContext(source, context)
  if (process.env.APPS_SCRIPT_BASE) vm.runInContext(readFileSync(new URL('../backend/apps-script/apps-script-aggiunta.gs', import.meta.url), 'utf8'), context)
  const records = new Map()
  context.listDalFoglio_ = context.listItems = (c, season) => structuredClone(records.get(`${c}/${season}`) || [])
  context.rebuildSheet_ = (c, season, items) => { writes++; records.set(`${c}/${season}`, structuredClone(items)) }
  context.uploadDoc = () => { writes++; return { id: 'file-test', nome: 'test.pdf' } }
  const device = { id: randomUUID(), browser: 'Chrome', sistema: 'macOS' }
  const call = (body) => JSON.parse(context.route({ secret: 'app-test-secret', device, ...body }).getContent())
  const login = () => call({ action: 'managementLogin', password: 'admin-test-123456' })
  const logs = () => (ss.getSheetByName('Attivita')?.rows.slice(1) || []).map((r) => JSON.parse(r[1]))
  return { context, call, login, logs, records, device, props, cache, ss, writes: () => writes, advance: (ms) => { now += ms } }
}

test('management: password separata, sessione persistente legata al browser e revoca', () => {
  const s = setup()
  assert.equal(s.call({ action: 'managementDevices' }).code, 'ADMIN_AUTH')
  assert.equal(s.call({ action: 'managementLogin', password: 'app-test-secret' }).ok, false)
  const session = s.login()
  assert.equal(session.ok, true)
  assert.equal(s.call({ action: 'managementDevices', adminToken: session.token }).devices.length, 1)
  s.advance(366 * 24 * 60 * 60 * 1000)
  s.cache.clear()
  assert.equal(s.call({ action: 'managementSession', adminToken: session.token }).persistent, true)
  assert.equal(s.call({ action: 'managementDevices', adminToken: session.token, device: { id: randomUUID() } }).code, 'ADMIN_AUTH')
  assert.equal(JSON.stringify([...s.props.values()]).includes(session.token), false, 'sul server solo hash del token')
  const next = s.login()
  assert.equal(s.call({ action: 'managementDevices', adminToken: session.token }).code, 'ADMIN_AUTH', 'il nuovo accesso sostituisce il precedente sullo stesso browser')
  assert.equal(s.call({ action: 'managementLogout', adminToken: next.token }).ok, true)
  assert.equal(s.call({ action: 'managementDevices', adminToken: next.token }).code, 'ADMIN_AUTH')
})
test('management: blocco dopo cinque password errate e invalidazione al cambio password', () => {
  const s = setup(), session = s.login()
  for (let i = 0; i < 5; i++) s.call({ action: 'managementLogin', password: 'errata' })
  assert.match(s.login().error, /Troppi tentativi/)
  s.advance(300001)
  assert.equal(s.login().ok, true)
  s.props.set('ADMIN_PASSWORD', 'password-cambiata-1234')
  assert.equal(s.call({ action: 'managementDevices', adminToken: session.token }).code, 'ADMIN_AUTH')
})
test('management: salvataggi serializzati, differenze e deduplicazione dopo perdita risposta', () => {
  const s = setup(), requestId = randomUUID(), record = { id: 'g1', nome: 'Mario', documento: 'SEGRETO', certificatoMedico: true }
  const body = { action: 'put', collection: 'giocatori', season: '2026-27', record, requestId }
  assert.equal(s.call(body).ok, true)
  assert.equal(s.call(body).ok, true)
  assert.equal(s.writes(), 1)
  assert.equal(s.logs().length, 1)
  assert.equal(s.logs()[0].activity.azione, 'Creazione')
  assert.equal(JSON.stringify(s.logs()).includes('SEGRETO'), false)
  assert.equal(s.call({ ...body, record: { ...record, nome: 'Altro' } }).ok, false)
  assert.equal(s.call({ ...body, record: { ...record, nome: 'Marco' }, requestId: randomUUID() }).ok, true)
  const last = s.logs().at(-1).activity
  assert.equal(last.azione, 'Modifica')
  assert.deepEqual(last.dettagli.find((d) => d.campo === 'nome'), { campo: 'nome', prima: 'Mario', dopo: 'Marco' })
})
test('management: file caricati una sola volta con stesso requestId', () => {
  const s = setup(), body = { action: 'upload', season: '2026-27', nome: 'test.pdf', tipo: 'application/pdf', dataBase64: 'CONTENUTO-RISERVATO', requestId: randomUUID() }
  assert.equal(s.call(body).item.id, 'file-test')
  assert.equal(s.call(body).item.id, 'file-test')
  assert.equal(s.writes(), 1)
  assert.equal(JSON.stringify(s.logs()).includes('CONTENUTO-RISERVATO'), false)
})
test('management: dispositivo rinominato e file privato protetto dagli endpoint ordinari', () => {
  const s = setup(), { token } = s.login()
  assert.equal(s.call({ action: 'managementRenameDevice', adminToken: token, id: s.device.id, nome: '=PC Lavoro', requestId: randomUUID() }).device.nome, '=PC Lavoro')
  assert.equal(s.call({ action: 'managementDevices', adminToken: token }).devices[0].nome, '=PC Lavoro')
  const raw = s.ss.getSheetByName('Dispositivi').rows[1][1]
  assert.equal(raw.startsWith('='), false, 'nome conservato come JSON, non formula')
  for (const action of ['exportPdf', 'renameDoc', 'delete', 'archivioFile']) assert.equal(s.call({ action, id: 'private-management-id' }).ok, false)
  assert.equal(s.call({ action: 'list', collection: 'management' }).ok, false)
})
test('management: filtri e paginazione conservano gli eventi fuori dalla pagina', () => {
  const s = setup(), { token } = s.login()
  for (let i = 0; i < 30; i++) s.call({ action: 'put', collection: 'conti', season: 'globale', record: { id: `c${i}`, descrizione: `Movimento ${i}` }, requestId: randomUUID() })
  const first = s.call({ action: 'managementActivities', adminToken: token, filters: { sezione: 'conti' } })
  assert.equal(first.total, 30); assert.equal(first.activities.length, 25)
  const second = s.call({ action: 'managementActivities', adminToken: token, filters: { sezione: 'conti', offset: 25 } })
  assert.equal(second.activities.length, 5)
  assert.equal(s.call({ action: 'managementActivities', adminToken: token, filters: { ricerca: 'Movimento 29' } }).total, 1)
  assert.equal(s.call({ action: 'managementActivities', adminToken: token, filters: { dal: '2099-01-01' } }).total, 0)
})
test('management: errori di scrittura e richieste interrotte restano distinguibili', () => {
  const s = setup(), body = { action: 'put', collection: 'conti', season: 'globale', record: { id: 'c1' }, requestId: randomUUID() }
  s.context.rebuildSheet_ = () => { throw new Error('errore di prova') }
  assert.equal(s.call(body).ok, false)
  assert.equal(s.logs().at(-1).activity.esito, 'fallita')
  // Simula una esecuzione terminata dopo l'avvio: non ripete una modifica dall'esito incerto.
  const sheet = s.ss.getSheetByName('Attivita'), entry = JSON.parse(sheet.rows.at(-1)[1])
  entry.activity.esito = 'in_corso'; sheet.rows.at(-1)[1] = JSON.stringify(entry)
  assert.match(s.call(body).error, /Esito precedente da verificare/)
})
test('management: un errore prima della scrittura viene registrato senza modificare i dati', () => {
  const s = setup()
  s.context.listDalFoglio_ = () => { throw new Error('foglio non leggibile') }
  assert.equal(s.call({ action: 'put', collection: 'conti', season: 'globale', record: { id: 'c1' }, requestId: randomUUID() }).ok, false)
  assert.equal(s.writes(), 0)
  assert.equal(s.logs().at(-1).activity.esito, 'fallita')
})
test('management: senza configurazione della chiave applicativa nessuna richiesta è autorizzata', () => {
  const context = vm.createContext({ Utilities: { sleep() {} }, ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ setMimeType() { return this }, getContent: () => t }) } })
  vm.runInContext(readFileSync(new URL('../backend/apps-script/apps-script.gs', import.meta.url), 'utf8'), context)
  assert.equal(JSON.parse(context.route({ action: 'seasons', secret: '' }).getContent()).ok, false)
})

test('promemoria tesserini condiviso, riservato agli admin e confermato fino alla versione vista', () => {
  const s = setup(), { token } = s.login()
  const season = '2026-27'
  const leggi = (st = season) => s.call({ action: 'promemoriaTessere', season: st, device: { id: randomUUID() } })
  const imposta = (attivo, adminToken = token) => s.call({ action: 'configuraPromemoriaTessere', season, attivo, adminToken })
  const salva = (id, tessera, st = season) => s.call({ action: 'put', collection: 'giocatori', season: st, record: { id, tessera } })
  const conferma = ({ ciclo, versione }) => s.call({ action: 'confermaStampaTessere', season, ciclo, versione })

  assert.equal(imposta(true, '').code, 'ADMIN_AUTH')
  assert.equal(leggi().attivo, false)
  assert.equal(salva('storico', '001').ok, true)
  assert.equal(imposta(true).nuovi, 0)
  assert.equal(salva('storico', '002').ok, true)
  assert.equal(salva('primo', '   ').ok, true)
  assert.equal(leggi().nuovi, 0)
  assert.equal(salva('primo', '003').ok, true)
  const avviso = leggi()
  assert.equal(avviso.nuovi, 1)
  assert.equal(salva('primo', '003 bis').ok, true)
  assert.deepEqual(leggi(), avviso, 'una correzione non crea un secondo tesseramento')
  assert.equal(salva('secondo', '004').ok, true)
  assert.equal(salva('altra-stagione', '005', '2027-28').ok, true)
  assert.equal(conferma(avviso).nuovi, 1, 'la conferma di un avviso vecchio conserva le aggiunte successive')
  assert.equal(conferma(avviso).nuovi, 1, 'la stessa conferma si può ripetere')
  assert.equal(leggi('2027-28').nuovi, 1)
  assert.equal(conferma(leggi()).nuovi, 0)
  assert.equal(leggi().nuovi, 0)

  assert.equal(salva('primo', '').ok, true)
  assert.equal(salva('primo', '003').ok, true)
  const primaDiDisattivare = leggi()
  assert.equal(primaDiDisattivare.nuovi, 1)
  assert.equal(imposta(false).attivo, false)
  assert.equal(salva('disattivato', '006').ok, true)
  assert.equal(imposta(true).nuovi, 0)
  assert.equal(salva('dopo', '007').ok, true)
  assert.equal(conferma(primaDiDisattivare).nuovi, 1, 'un avviso del ciclo precedente non conferma quello attuale')
})

test('promemoria tesserini per sostituzioni della rosa e scritture confermate', () => {
  const s = setup(), { token } = s.login()
  const season = '2026-27'
  const leggi = () => s.call({ action: 'promemoriaTessere', season })
  const importa = (records) => s.call({ action: 'putAll', collection: 'giocatori', season, records })
  assert.equal(importa([{ id: 'g1', tessera: '1' }, { id: 'g2' }]).ok, true)
  assert.equal(s.call({ action: 'configuraPromemoriaTessere', season, attivo: true, adminToken: token }).ok, true)
  const records = [{ id: 'g1', tessera: '2' }, { id: 'g2', tessera: '3' }, { id: 'g3', tessera: '4' }]
  const scrivi = s.context.rebuildSheet_
  s.context.rebuildSheet_ = () => { throw new Error('Salvataggio non riuscito') }
  assert.equal(importa(records).ok, false)
  assert.equal(leggi().nuovi, 0)
  s.context.rebuildSheet_ = scrivi
  assert.equal(importa(records).ok, true)
  assert.equal(leggi().nuovi, 2)
  assert.equal(s.call({ action: 'delete', collection: 'giocatori', season, id: 'g3' }).ok, true)
  assert.equal(leggi().nuovi, 1)
})
test('management: paginazione senza filtri e crescita del foglio oltre le righe iniziali', () => {
  const s = setup(), { token } = s.login()
  for (let i = 0; i < 26; i++) s.call({ action: 'deviceHello', requestId: randomUUID() })
  const first = s.call({ action: 'managementActivities', adminToken: token })
  assert.equal(first.total, 27); assert.equal(first.activities.length, 25)
  const next = s.call({ action: 'managementActivities', adminToken: token, filters: { offset: 25 } })
  assert.equal(next.activities.length, 2)
  const sheet = s.ss.getSheetByName('Attivita')
  s.context.mgmtWrite_(sheet, 1001, randomUUID(), { activity: {} })
  assert.equal(sheet.getMaxRows(), 1500)
})


test('eliminazione log riservata e con conferma, dispositivi conservati', () => {
  const s = setup(), session = s.login()
  assert.equal(s.call({ action: 'managementClearActivities', conferma: 'ELIMINA LOG' }).code, 'ADMIN_AUTH')
  assert.equal(s.call({ action: 'managementClearActivities', adminToken: session.token }).ok, false)
  assert.ok(s.logs().length > 0)
  assert.equal(s.call({ action: 'managementClearActivities', adminToken: session.token, conferma: 'ELIMINA LOG' }).ok, true)
  assert.equal(s.logs().length, 0)
  assert.equal(s.call({ action: 'managementDevices', adminToken: session.token }).devices.length, 1)
})
test('fonti classifica per stagione e chiave mai restituita', () => {
  const s = setup(), session = s.login()
  const body = { action: 'managementSaveStandings', season: '2026/27', config: { tipo: 'api', url: 'https://api.example.com/table', apiKey: 'PRIVATE-KEY' } }
  assert.equal(s.call(body).code, 'ADMIN_AUTH')
  assert.equal(s.call({ ...body, adminToken: session.token }).ok, true)
  const c = s.call({ action: 'managementStandingsConfig', season: '2026-27', adminToken: session.token })
  assert.equal(c.config.hasApiKey, true)
  assert.equal(JSON.stringify(c).includes('PRIVATE-KEY'), false)
  assert.equal(s.call({ action: 'standings', season: '2027-28' }).tipo, 'nessuna')
  for (const url of ['http://api.example.com', 'https://127.0.0.1/test', 'https://user:pass@example.com']) {
    assert.equal(s.call({ ...body, adminToken: session.token, config: { tipo: 'api', url } }).ok, false)
  }
  assert.equal(s.call({ ...body, adminToken: session.token, config: { tipo: 'widget', url: 'https://evil.com/WidgetV2/Classifica/test' } }).ok, false)
})
test('API classifica normalizza i dati, cache, ordine ufficiale e errori senza credenziali', () => {
  const s = setup(), session = s.login()
  let count = 0
  s.context.UrlFetchApp = { fetch: (url, options) => {
    count++
    assert.equal(options.followRedirects, false)
    assert.equal(options.headers.Authorization, 'Bearer PRIVATE')
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ righe: [{ squadra: 'B', punti: -1 }, { squadra: 'A', punti: 0 }] }) }
  } }
  s.call({ action: 'managementSaveStandings', adminToken: session.token, season: '2030/31', config: { tipo: 'api', url: 'https://api.example.com/table', apiKey: 'PRIVATE' } })
  const r = s.call({ action: 'standings', season: '2030/31' })
  assert.equal(r.ok, true)
  assert.deepEqual(r.righe.map((r) => r.squadra), ['B', 'A'])
  assert.equal(JSON.stringify(r).includes('PRIVATE'), false)
  s.call({ action: 'standings', season: '2030/31' })
  assert.equal(count, 1)
  s.cache.clear()
  s.context.UrlFetchApp.fetch = () => { throw new Error('PRIVATE') }
  const failure = s.call({ action: 'standings', season: '2030/31' })
  assert.equal(failure.ok, false)
  assert.equal(failure.error.includes('PRIVATE'), false)
})
test('pulizia log conserva la protezione dai replay senza dettagli personali', () => {
  const s = setup(), session = s.login(), requestId = randomUUID()
  const write = { action: 'put', requestId, collection: 'allenamenti', season: '2026-27', record: { id: 's1', programma: 'DETTAGLIO PRIVATO', presenze: {} } }
  assert.equal(s.call(write).ok, true)
  assert.equal(s.call({ action: 'managementClearActivities', adminToken: session.token, conferma: 'ELIMINA LOG' }).ok, true)
  assert.equal(s.logs().length, 0)
  assert.equal(s.call(write).ok, true)
  assert.equal(s.writes(), 1)
  assert.equal(JSON.stringify(s.ss.getSheetByName('Ricevute').rows).includes('DETTAGLIO PRIVATO'), false)
})

test('blocco aggiuntivo Apps Script: autenticazione, API e LOG operativi', () => {
  const s = setup()
  vm.runInContext(readFileSync(new URL('../backend/apps-script/apps-script-aggiunta.gs', import.meta.url), 'utf8'), s.context)
  assert.equal(s.call({ action: 'managementStandingsConfig', season: '2026/27' }).code, 'ADMIN_AUTH')
  const session = s.login()
  assert.equal(s.call({ action: 'managementSaveStandings', adminToken: session.token, season: '2040/41', config: { tipo: 'widget', url: 'https://www.tuttocampo.it/WidgetV2/Classifica/demo' } }).ok, true)
  assert.equal(s.call({ action: 'standings', season: '2040/41' }).tipo, 'widget')
  assert.equal(s.call({ action: 'managementClearActivities', adminToken: session.token, conferma: 'ELIMINA LOG' }).ok, true)
})

test('UISP: configurazione riservata, archivio per stagione, ultimo comunicato e PDF controllato', () => {
  const s = setup(), session = s.login()
  const save = { action: 'managementSaveStandings', season: '2026/27', config: { tipo: 'uisp', categoria: '3', girone: 'B' } }
  assert.equal(s.call(save).code, 'ADMIN_AUTH')
  assert.equal(s.call({ ...save, adminToken: session.token }).ok, true)
  assert.equal(s.call({ ...save, adminToken: session.token, config: { tipo: 'uisp', categoria: '3', girone: '*' } }).ok, false)
  const c = s.call({ action: 'managementStandingsConfig', season: '2026/27', adminToken: session.token })
  assert.equal(c.config.categoria, '3')
  assert.equal(c.config.girone, 'B')
  let pdf = '%PDF-1.7\ntest', calls = 0
  s.context.Utilities.base64Encode = (bytes) => Buffer.from(bytes).toString('base64')
  s.context.UrlFetchApp = { fetch: (url, options) => {
    calls++
    assert.equal(options.followRedirects, false)
    const text = url.endsWith('/') ? '<a href="https://calcio.uispmodena.it/comunicati-2026%252F2027">COMUNICATI 2026/2027</a>'
      : url.includes('comunicati-') ? '<li id="allegato_993"><h4>COMUNICATO SETTIMANALE N.07 DEL 21/10/2026</h4></li><li id="allegato_995"><h4>COMUNICATO SETTIMANALE N.08 DEL 28/10/2026</h4></li>https://calcio.uispmodena.it/upload/c_allegati/file/1/993.pdf https://calcio.uispmodena.it/upload/c_allegati/file/1/995.pdf' : pdf
    return { getResponseCode: () => 200, getContentText: () => text, getBlob: () => ({ getBytes: () => Array.from(Buffer.from(text)) }) }
  } }
  const r = s.call({ action: 'standings', season: '2026/27' })
  assert.equal(r.ok, true)
  assert.equal(r.tipo, 'uisp')
  assert.equal(r.comunicato, '2026-10-28')
  assert.match(r.pdfUrl, /995.pdf$/)
  assert.equal(s.call({ action: 'standingsPdf', season: '2026/27' }).dataBase64, Buffer.from(pdf).toString('base64'))
  assert.equal(calls, 3, 'indice in cache, nessun accesso a API commerciali')
  pdf = '<html>Errore</html>'
  assert.equal(s.call({ action: 'standingsPdf', season: '2026/27' }).ok, false)
  assert.equal(s.call({ action: 'standingsPdf', season: '2027/28' }).ok, false)
})
test('UISP: nessun ripiego sul campionato sbagliato o su un anno non disponibile', () => {
  const s = setup()
  s.context.UrlFetchApp = { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '<a href="https://calcio.uispmodena.it/comunicati-2026%252F2027">COMUNICATI 2026/2027</a>' }) }
  assert.throws(() => s.context.uispLatest_('2030/31'), /Archivio comunicati UISP non trovato/)
  assert.throws(() => s.context.uispLatest_('2026/29'), /due anni consecutivi/)
  vm.runInContext(readFileSync(new URL('../backend/apps-script/apps-script-uisp.gs', import.meta.url), 'utf8'), s.context)
  const session = s.login()
  assert.equal(s.call({ action: 'managementSaveStandings', adminToken: session.token, season: '2030/31', config: { tipo: 'uisp', categoria: '2', girone: 'A' } }).ok, true)
})

function uispSito(s, pagine) {
  const pdf = Buffer.from('%PDF-1.7 comunicato')
  s.context.Utilities.base64Encode = (bytes) => Buffer.from(bytes).toString('base64')
  s.context.UrlFetchApp = { fetch: (url, options) => {
    assert.equal(options.followRedirects, false)
    const pagina = pagine(url)
    if (pagina === null) throw new Error('offline')
    if (pagina?.redirect) return { getResponseCode: () => 302, getHeaders: () => ({ Location: pagina.redirect }) }
    if (pagina?.pdf) return { getResponseCode: () => 200, getHeaders: () => pagina.headers || {}, getContentText: () => pagina.pdf, getBlob: () => ({ getBytes: () => Array.from(Buffer.from(pagina.pdf)) }) }
    const body = pagina === 'PDF' ? pdf : Buffer.from(pagina ?? '<html>Pagina non trovata</html>')
    return { getResponseCode: () => 200, getHeaders: () => ({}), getContentText: () => body.toString(), getBlob: () => ({ getBytes: () => Array.from(body) }) }
  } }
}
const homeUisp = '<a href="https://calcio.uispmodena.it/comunicati-2026%252F2027">Comunicati 2026/2027</a>'
const righeUisp = [
  { squadra: 'ATLETIC VIGNOLA', punti: 22, giocate: 9, vinte: 7, pareggiate: 1, perse: 1, golFatti: 18, golSubiti: 5 },
  { squadra: 'RIOLUNATO U.S', punti: 9, giocate: 9, vinte: 2, pareggiate: 3, perse: 4, golFatti: 11, golSubiti: 15 },
]

test('UISP: i link dei comunicati sono trovati in qualunque formato e verificati come PDF', () => {
  const formati = {
    // formato fino a novembre 2026
    vecchio: { archivio: '<li id="allegato_995"><h4>COMUNICATO N.08 DEL 28/10/2026</h4></li> https://calcio.uispmodena.it/upload/c_allegati/file/1/995.pdf', pdf: 'https://calcio.uispmodena.it/upload/c_allegati/file/1/995.pdf', data: '2026-10-28' },
    // formato di dicembre 2026, con un indirizzo che non è più un PDF prima di quello buono
    attuale: { archivio: `<li id='allegato_1026'><h4>COMUNICATO N.15 DEL16/12/2026</h4></li><li id='allegato_1018'><h4>COMUNICATO N. 7 DEL 21/10/2026</h4></li>
      <script>FixHover('#allegato_1026',('https://calcio.uispmodena.it/ajax.php?mod=download&amp;table=c_allegati&amp;field=file&amp;type=pdf&amp;file_name=N_15&amp;id=1026'!=''?'x':'y'));
      var vecchio = 'https://calcio.uispmodena.it/upload/c_allegati/file/1/1026.pdf'; var altro = 'https://altro-sito.it/download?id=1026'</script>`,
    pdf: 'https://calcio.uispmodena.it/ajax.php?mod=download&table=c_allegati&field=file&type=pdf&file_name=N_15&id=1026', data: '2026-12-16' },
    // un formato futuro qualsiasi: semplici link col titolo, link relativi e un reindirizzamento
    futuro: { archivio: '<ul><li><a href="/documenti/scarica/88123" title="Comunicato n. 17 del 6/1/2027">Scarica</a></li><li><a href="/documenti/scarica/88001">COMUNICATO N. 16 DEL 23/12/2026</a></li></ul>',
      redirect: { 'https://calcio.uispmodena.it/documenti/scarica/88123': 'https://calcio.uispmodena.it/files/c17.pdf' }, pdf: 'https://calcio.uispmodena.it/files/c17.pdf', data: '2027-01-06', url: 'https://calcio.uispmodena.it/documenti/scarica/88123' },
  }
  for (const [nome, f] of Object.entries(formati)) {
    const s = setup(), session = s.login()
    vm.runInContext(readFileSync('backend/apps-script/Aggiornamento-US.gs', 'utf8'), s.context)
    assert.equal(s.call({ action: 'managementSaveStandings', adminToken: session.token, season: '2026/27', config: { tipo: 'uisp', categoria: '3', girone: 'B' } }).ok, true)
    uispSito(s, (url) => url.endsWith('.it/') ? homeUisp : url.includes('comunicati-2026') ? f.archivio
      : f.redirect?.[url] ? { redirect: f.redirect[url] } : url === f.pdf ? 'PDF' : undefined)
    const meta = s.call({ action: 'standings', season: '2026/27' })
    assert.equal(meta.ok, true, nome + ': ' + meta.error)
    assert.equal(meta.comunicato, f.data, nome)
    assert.equal(meta.pdfUrl, f.url || f.pdf, nome)
    const file = s.call({ action: 'standingsPdf', season: '2026/27' })
    assert.equal(Buffer.from(file.dataBase64, 'base64').subarray(0, 5).toString(), '%PDF-', nome)
  }
})

test('UISP: indirizzo dei comunicati scelto dall’admin, pagina-elenco o PDF diretto', () => {
  const s = setup(), session = s.login()
  vm.runInContext(readFileSync('backend/apps-script/Aggiornamento-US.gs', 'utf8'), s.context)
  const salva = (fonteUrl, extra = {}) => s.call({ action: 'managementSaveStandings', adminToken: session.token, season: '2026/27', config: { tipo: 'uisp', categoria: '3', girone: 'B', fonteUrl }, ...extra })
  assert.equal(salva('https://altro-sito.it/comunicati', { adminToken: undefined }).code, 'ADMIN_AUTH', 'solo admin')
  assert.equal(salva('http://altro-sito.it/comunicati').ok, false, 'solo https')
  assert.equal(salva('javascript:alert(1)').ok, false)
  assert.equal(salva('https://altro-sito.it/calcio/comunicati.html').ok, true)
  const config = () => s.call({ action: 'managementStandingsConfig', season: '2026/27', adminToken: session.token }).config
  assert.equal(config().fonteUrl, 'https://altro-sito.it/calcio/comunicati.html')
  assert.equal(config().girone, 'B')
  let pdfDiretto = '%PDF-1.7 n.16'
  uispSito(s, (url) => ({
    'https://altro-sito.it/calcio/comunicati.html': '<a href="files/c15.pdf">Comunicato n. 15 del 16/12/2026</a> <a href="https://estraneo.it/c16.pdf">Comunicato n. 16 del 23/12/2026</a> <a href="/calcio/files/c14.pdf">Comunicato n. 14 del 10/12/2026</a>',
    'https://altro-sito.it/calcio/files/c15.pdf': 'PDF',
    'https://altro-sito.it/ultimo.pdf': { pdf: pdfDiretto, headers: { 'Last-Modified': 'Wed, 16 Dec 2026 09:27:42 GMT' } },
  })[url])
  const elenco = s.call({ action: 'standings', season: '2026/27' })
  assert.equal(elenco.ok, true, elenco.error)
  assert.equal(elenco.pdfUrl, 'https://altro-sito.it/calcio/files/c15.pdf', 'link relativo, sito della pagina; ignorato il sito estraneo')
  assert.equal(elenco.comunicato, '2026-12-16')
  assert.equal(salva('https://altro-sito.it/ultimo.pdf').ok, true)
  const diretto = s.call({ action: 'standings', season: '2026/27' })
  assert.equal(diretto.pdfUrl, 'https://altro-sito.it/ultimo.pdf')
  assert.equal(diretto.comunicato, '2026-12-16', 'data dall’ultima modifica del file')
  assert.equal(Buffer.from(s.call({ action: 'standingsPdf', season: '2026/27' }).dataBase64, 'base64').toString(), pdfDiretto)
  const righe = [{ squadra: 'A', punti: 3, giocate: 1, vinte: 1, pareggiate: 0, perse: 0, golFatti: 1, golSubiti: 0 }, { squadra: 'B', punti: 0, giocate: 1, vinte: 0, pareggiate: 0, perse: 1, golFatti: 0, golSubiti: 1 }]
  assert.equal(s.call({ action: 'standingsSalva', season: '2026/27', pdfUrl: diretto.pdfUrl, comunicato: diretto.comunicato, versione: diretto.versione, righe }).ok, true)
  assert.equal(s.call({ action: 'standings', season: '2026/27' }).righe.length, 2)
  // Stesso link e stessa data, ma PDF nuovo: la copia salvata non vale più.
  pdfDiretto = '%PDF-1.7 n.17'
  s.cache.clear()
  const nuovo = s.call({ action: 'standings', season: '2026/27' })
  assert.notEqual(nuovo.versione, diretto.versione)
  assert.equal(nuovo.righe, undefined)
  assert.equal(salva('').ok, true)
  assert.equal(config().fonteUrl, '', 'vuoto: ricerca automatica')
})

test('UISP: copia condivisa, sito non leggibile e comunicato caricato a mano', () => {
  const s = setup(), session = s.login()
  vm.runInContext(readFileSync('backend/apps-script/Aggiornamento-US.gs', 'utf8'), s.context)
  assert.equal(s.call({ action: 'managementSaveStandings', adminToken: session.token, season: '2026/27', config: { tipo: 'uisp', categoria: '3', girone: 'B' } }).ok, true)
  let archivio = '<li id="allegato_1026"><h4>COMUNICATO N.15 DEL 16/12/2026</h4></li> https://calcio.uispmodena.it/upload/c_allegati/file/2/1026.7'
  let online = true
  uispSito(s, (url) => !online ? null : url.endsWith('.it/') ? homeUisp : url.includes('comunicati-') ? archivio : url.endsWith('/1026.7') || url.endsWith('/1030.pdf') ? 'PDF' : undefined)
  const meta = s.call({ action: 'standings', season: '2026/27' })
  assert.equal(meta.righe, undefined, 'nessuna copia finché nessuno ha letto il PDF')
  const risultati = [{ id: '2026-12-09|VERICA|RIOLUNATO U.S', data: '2026-12-09', ora: '20:30', casa: 'VERICA', ospite: 'RIOLUNATO U.S', golCasa: 0, golOspite: 1, giornata: '7 - ANDATA' }]
  const salva = { action: 'standingsSalva', season: '2026/27', pdfUrl: meta.pdfUrl, comunicato: meta.comunicato, righe: righeUisp, risultati }
  assert.equal(s.call({ ...salva, secret: 'sbagliata' }).ok, false)
  assert.equal(s.call({ ...salva, comunicato: '2026-10-21' }).ok, false, 'solo il comunicato attuale')
  assert.equal(s.call({ ...salva, righe: [{ ...righeUisp[0], punti: 'x' }, righeUisp[1]] }).ok, false)
  assert.equal(s.call(salva).ok, true)
  const condivisa = s.call({ action: 'standings', season: '2026/27' })
  assert.deepEqual(condivisa.righe, righeUisp)
  assert.deepEqual(condivisa.risultati, risultati)

  // Sito irraggiungibile o cambiato: resta l'ultima classifica salvata, con un avviso.
  online = false
  s.cache.clear()
  const ripiego = s.call({ action: 'standings', season: '2026/27' })
  assert.equal(ripiego.ok, true)
  assert.deepEqual(ripiego.righe, righeUisp)
  assert.match(ripiego.avviso, /non è leggibile/)
  assert.equal(s.call({ action: 'standings', season: '2026/27', secret: 'sbagliata' }).righe, undefined, 'nulla senza chiave')

  // Caricamento a mano del PDF dall'app: vale finché il sito non pubblica un comunicato più recente.
  const manuale = s.call({ action: 'standingsSalva', season: '2026/27', manuale: true, righe: [righeUisp[1], righeUisp[0]], risultati: [] })
  assert.equal(manuale.ok, true)
  assert.equal(s.call({ action: 'standings', season: '2026/27' }).manuale, true)
  online = true
  s.cache.clear()
  const ancoraManuale = s.call({ action: 'standings', season: '2026/27' })
  assert.equal(ancoraManuale.manuale, true, 'il comunicato del sito è più vecchio del caricamento')
  assert.equal(ancoraManuale.righe[0].squadra, 'RIOLUNATO U.S')
  archivio += '<li id="allegato_1030"><h4>COMUNICATO N.16 DEL 23/12/2099</h4></li> https://calcio.uispmodena.it/upload/c_allegati/file/1/1030.pdf'
  s.cache.clear()
  const nuovo = s.call({ action: 'standings', season: '2026/27' })
  assert.equal(nuovo.comunicato, '2099-12-23')
  assert.equal(nuovo.righe, undefined, 'comunicato più recente sul sito: si torna alla lettura automatica')

  // Senza nessuna copia l'errore porta categoria e girone per il caricamento a mano.
  assert.equal(s.call({ action: 'managementSaveStandings', adminToken: session.token, season: '2026/27', config: { tipo: 'uisp', categoria: '3', girone: 'C' } }).ok, true)
  online = false
  s.cache.clear()
  const errore = s.call({ action: 'standings', season: '2026/27' })
  assert.equal(errore.ok, false)
  assert.equal(errore.girone, 'C')
})

// Drive in memoria: cartelle per nome e file di testo.
function driveFinto(s) {
  const cartella = (nome) => {
    const figli = new Map(), files = new Map()
    const iter = (x) => { let dato = x; return { hasNext: () => !!dato, next: () => { const d = dato; dato = null; return d } } }
    return { nome, figli, files,
      getFoldersByName: (n) => iter(figli.get(n)),
      createFolder: (n) => { const c = cartella(n); figli.set(n, c); return c },
      getFilesByName: (n) => iter(files.get(n)),
      createFile: (n, testo) => { let contenuto = testo; const f = { getBlob: () => ({ getDataAsString: () => contenuto }), setContent: (t) => { contenuto = t } }; files.set(n, f); return f },
    }
  }
  const radice = cartella('GESTIONALE')
  s.context.DriveApp = { getFolderById: () => radice }
  s.context.MimeType = { PLAIN_TEXT: 'text/plain' }
  return radice
}

test('UISP: storico del girone, comunicati mancanti recuperati una volta sola', () => {
  const s = setup(), session = s.login()
  vm.runInContext(readFileSync('backend/apps-script/Aggiornamento-US.gs', 'utf8'), s.context)
  const radice = driveFinto(s)
  assert.equal(s.call({ action: 'managementSaveStandings', adminToken: session.token, season: '2026/27', config: { tipo: 'uisp', categoria: '3', girone: 'B' } }).ok, true)
  const archivio = '<li id="allegato_1026"><h4>COMUNICATO N.15 DEL 16/12/2026</h4></li> https://calcio.uispmodena.it/upload/c_allegati/file/1/1026.pdf' +
    '<li id="allegato_1018"><h4>COMUNICATO N.14 DEL 09/12/2026</h4></li> https://calcio.uispmodena.it/upload/c_allegati/file/1/1018.pdf' +
    '<li id="allegato_1001"><h4>COMUNICATO N.1 DEL 02/09/2026</h4></li> https://calcio.uispmodena.it/upload/c_allegati/file/1/1001.pdf' +
    '<li id="allegato_900"><h4>COMUNICATO N.30 DEL 20/05/2026</h4></li> https://calcio.uispmodena.it/upload/c_allegati/file/1/900.pdf'
  uispSito(s, (url) => url.endsWith('.it/') ? homeUisp : url.includes('comunicati-') ? archivio : /\/(1026|1018|1001|900)\.pdf$/.test(url) ? 'PDF' : undefined)
  assert.equal(s.call({ action: 'standingsStorico', season: '2026/27', secret: 'sbagliata' }).ok, false)

  // La lettura del comunicato attuale finisce anche nello storico.
  const meta = s.call({ action: 'standings', season: '2026/27' })
  assert.equal(s.call({ action: 'standingsSalva', season: '2026/27', pdfUrl: meta.pdfUrl, comunicato: meta.comunicato, righe: righeUisp, risultati: [] }).ok, true)
  let st = s.call({ action: 'standingsStorico', season: '2026/27' })
  assert.equal(st.ok, true, st.error)
  assert.deepEqual(st.storico.map((x) => x.comunicato), ['2026-12-16'])
  assert.deepEqual(st.mancanti, ['2026-09-02', '2026-12-09'], 'solo i comunicati della stagione, dal più vecchio')

  // Un comunicato vecchio: l'app scarica il PDF e salva la classifica letta.
  const pdf = s.call({ action: 'standingsPdf', season: '2026/27', comunicato: '2026-12-09' })
  assert.equal(pdf.ok, true, pdf.error)
  assert.equal(pdf.pdfUrl, 'https://calcio.uispmodena.it/upload/c_allegati/file/1/1018.pdf')
  assert.equal(s.call({ action: 'standingsPdf', season: '2026/27', comunicato: '2026-05-20' }).ok, false, 'fuori stagione')
  const vecchie = [{ ...righeUisp[0], punti: 19 }, { ...righeUisp[1], punti: 6 }]
  assert.equal(s.call({ action: 'standingsStoricoSalva', season: '2026/27', comunicato: '2026-12-09', righe: vecchie, risultati: [] }).ok, true)
  assert.equal(s.call({ action: 'standingsStoricoSalva', season: '2026/27', comunicato: '2026-09-02', vuoto: true }).ok, true)
  assert.equal(s.call({ action: 'standingsStoricoSalva', season: '2026/27', comunicato: '2026-11-11', righe: vecchie }).ok, false, 'comunicato inesistente')
  assert.equal(s.call({ action: 'standingsStoricoSalva', season: '2026/27', comunicato: '2026-12-09', righe: [{ squadra: 'X', punti: 'a' }] }).ok, false)
  st = s.call({ action: 'standingsStorico', season: '2026/27' })
  assert.deepEqual(st.storico.map((x) => [x.comunicato, x.righe[1].punti]), [['2026-12-09', 6], ['2026-12-16', 9]])
  assert.deepEqual(st.mancanti, [], 'il comunicato senza il girone non si richiede più')
  assert.ok(radice.figli.get('2026-27').files.has('Classifica storico.json'), 'file nella cartella della stagione')

  // Un PDF caricato a mano non sostituisce un comunicato ufficiale dello stesso giorno.
  s.context.uispStoricoAggiungi_('2026/27', { categoria: '3', girone: 'B' }, '2026-12-16', { righe: vecchie, risultati: [], manuale: true })
  assert.equal(s.call({ action: 'standingsStorico', season: '2026/27' }).storico[1].righe[1].punti, 9)
})

test('stagioni: creazione, selezione e rimozione richiedono una sessione admin valida', () => {
  for (const aggiunta of [false, true]) {
    const s = setup()
    if (aggiunta) vm.runInContext(readFileSync(new URL('../backend/apps-script/apps-script-aggiunta.gs', import.meta.url), 'utf8'), s.context)
    let config = { ok: true, stagioni: ['2026/27'], attiva: '2026/27' }
    s.context.readSeasons = () => structuredClone(config)
    s.context.writeSeasons = (stagioni, attiva) => { config = { ok: true, stagioni: [...stagioni], attiva }; return config }
    const { token } = s.login()
    for (const modifica of [
      { stagioni: ['2026/27', '2027/28'], attiva: '2027/28' },
      { stagioni: ['2026/27', '2027/28'], attiva: '2026/27' },
      { stagioni: ['2026/27'], attiva: '2026/27' },
    ]) {
      const body = { action: 'setSeasons', ...modifica, requestId: randomUUID() }
      const before = structuredClone(config)
      assert.equal(s.call(body).code, 'ADMIN_AUTH')
      assert.deepEqual(config, before)
      assert.equal(s.call({ ...body, adminToken: token }).ok, true)
      assert.deepEqual(config.stagioni, modifica.stagioni)
      assert.equal(config.attiva, modifica.attiva)
    }
    s.call({ action: 'managementLogout', adminToken: token })
    assert.equal(s.call({ action: 'setSeasons', adminToken: token, stagioni: [], attiva: '', requestId: randomUUID() }).code, 'ADMIN_AUTH')
  }
})

test('management: esportazioni locali autorizzate, attribuite al dispositivo e deduplicate', () => {
  const s = setup()
  const id = randomUUID()
  const data = new Date(Date.now() - 1000).toISOString()
  const request = { action: 'localActivities', eventi: [
    { id, azione: 'graficaPng', stagione: '2026/27', data, nome: 'contenuto privato' },
    { id: randomUUID(), azione: 'toString' },
  ] }
  assert.equal(s.call({ ...request, secret: '' }).ok, false)
  assert.deepEqual(s.call(request), { ok: true, registrati: [id] })
  assert.deepEqual(s.call(request), { ok: true, registrati: [id] })
  const eventi = s.logs().filter(({ activity }) => activity.id === id)
  assert.equal(eventi.length, 1)
  assert.deepEqual(eventi[0].activity, {
    id, deviceId: s.device.id, data, azione: 'Esportazione grafica PNG',
    sezione: 'grafica', stagione: '2026-27', elemento: '', esito: 'riuscita', dettagli: [],
  })
})

test('dati società: lettura e scrittura amministrative, valori assenti dal registro', () => {
  const s = setup()
  const adminToken = s.login().token
  const campo = { id: randomUUID(), nome: 'Password della casella', valore: '=cred-test-123', riservato: true }
  const salva = { action: 'managementSalvaDatoSocieta', ...campo }
  const leggi = { action: 'managementDatiSocieta', adminToken }
  assert.equal(s.call(salva).code, 'ADMIN_AUTH')
  assert.equal(s.call({ ...salva, adminToken }).ok, true)
  assert.equal(s.call({ ...leggi, adminToken: '' }).code, 'ADMIN_AUTH')
  assert.equal(s.call({ ...leggi, device: { id: randomUUID() } }).code, 'ADMIN_AUTH')
  assert.equal(s.call({ action: 'exportPdf', id: s.ss.getId() }).ok, false)
  assert.deepEqual(s.call(leggi).items, [campo])
  assert.equal(s.call({ ...salva, adminToken, modifica: true, nome: 'Nuovo nome' }).ok, true)
  assert.equal(s.call(leggi).items[0].nome, 'Nuovo nome')
  assert.equal(s.call({ action: 'managementEliminaDatoSocieta', adminToken, id: campo.id }).ok, true)
  assert.deepEqual(s.call(leggi).items, [])
  assert.doesNotMatch(JSON.stringify(s.logs()), /Password della casella|cred-test-123|Nuovo nome/)
})

test('Controllo opzionale sotto lock, concorrenza, ricevute e client precedenti', () => {
  const s = setup()
  const record = { id: 'm', descrizione: 'inizio', importo: 10 }
  const base = { action: 'putChecked', collection: 'conti', season: 'globale', record, atteso: null, requestId: randomUUID() }
  assert.equal(s.call(base).ok, false)
  vm.runInContext(readFileSync('backend/apps-script/conflitti-opzionale.gs', 'utf8'), s.context)
  assert.equal(s.call({ ...base, secret: 'errata' }).ok, false)
  assert.equal(s.call(base).ok, true)
  assert.equal(s.call(base).ok, true)
  assert.equal(s.writes(), 1)
  const modifica = { ...base, atteso: record, record: { ...record, importo: 20 }, requestId: randomUUID() }
  assert.equal(s.call(modifica).ok, true)
  assert.match(s.call({ ...modifica, requestId: randomUUID() }).error, /Conflitto/)
  const elimina = { action: 'deleteChecked', collection: 'conti', season: 'globale', id: 'm', requestId: randomUUID() }
  assert.equal(s.call(elimina).ok, false)
  assert.match(s.call({ ...elimina, atteso: record }).error, /Conflitto/)
  assert.equal(s.writes(), 2)
  assert.equal(s.call({ ...elimina, requestId: randomUUID(), atteso: modifica.record }).ok, true)
  assert.equal(s.call({ ...base, action: 'put', requestId: randomUUID() }).ok, true)
  assert.equal(s.writes(), 4)
})

test('Backup tabelle in memoria, permessi, trigger, migrazione, integrità, conflitto e ripristino selettivo', () => {
  const s = setup()
  const files = new Map(), triggers = []
  const folder = {
    getId: () => 'folder',
    createFile(blob) {
      const id = randomUUID()
      const f = {getId:()=>id, getName:()=>blob.name, getBlob:()=>blob}
      files.set(id,f)
      return f
    },
    getFilesByName: () => ({hasNext:()=>false})
  }
  const ctx = s.context
  ctx.DriveApp = {createFolder:()=>folder, getFolderById:()=>folder, getFileById:id=>files.get(id)}
  ctx.Utilities.newBlob = (text,type,name) => ({name, text, getDataAsString(){return this.text}})
  ctx.ScriptApp = {
    getProjectTriggers:()=>triggers, deleteTrigger:t=>triggers.splice(triggers.indexOf(t),1),
    newTrigger(name){ return { timeBased(){return this},inTimezone(){return this},atHour(){return this},everyDays(){return this},create(){triggers.push({getHandlerFunction:()=>name})} } }
  }
  ctx.readSeasons = () => ({stagioni:['2025/26','2026/27'],attiva:'2026/27'})
  vm.runInContext(readFileSync('backend/apps-script/backup-tabelle.gs','utf8'),ctx)
  assert.equal(ctx.usMigra_({versione:1,data:'2026-01-01',items:[]}).versione,2)
  assert.throws(()=>ctx.usMigra_({versione:3}),/Schema/)
  assert.throws(()=>ctx.usValidaRighe_([{id:'a'},{id:'a'}]),/duplicato/)
  assert.equal(s.call({action:'managementBackupUS',operazione:'crea'}).ok,false)
  assert.equal(files.size,0)
  const adminToken = s.login().token
  const run = (operazione,extra={}) => s.call({action:'managementBackupUS',adminToken,operazione,slot:'manuale',...extra})
  run('attiva'); run('attiva')
  assert.equal(triggers.length,1)
  run('ferma')
  assert.equal(triggers.length,0)
  s.records.set('partite/2026-27',[{id:'p1'}])
  assert.equal(run('crea').ok,true)
  const preview = run('vedi')
  assert.equal(preview.tabelle.length,40)
  const table = preview.tabelle.find(t => t.collection==='partite' && t.season==='2026-27')
  const args = {...table, data:preview.data, conferma:'RIPRISTINA'}
  assert.equal(run('ripristina',{...args,conferma:''}).ok,false)
  s.records.set('partite/2026-27',[{id:'p2'}])
  assert.equal(run('ripristina',args).ok,false)
  assert.equal(s.writes(),0)
  const updated = run('vedi').tabelle.find(t=>t.collection==='partite' && t.season==='2026-27')
  assert.equal(run('ripristina',{...args,...updated}).ok,true)
  assert.equal(s.writes(),1)
  assert.equal(s.records.get('partite/2026-27')[0].id,'p1')
  assert.equal(run('vedi',{slot:'sicurezza'}).ok,true)
  files.values().next().value.getBlob().text = '{}'
  assert.match(run('vedi').error,/danneggiata/)
})

test('Backup unificato: tutte le operazioni richiedono chiave, dispositivo e sessione attiva', () => {
  const s = setup()
  const ctx = s.context
  vm.runInContext(readFileSync('backend/apps-script/Aggiornamento-US.gs', 'utf8'), ctx)
  let calls = 0
  ctx.usBackupAdmin_ = () => { calls++; return { ok: true } }
  const adminToken = s.login().token
  const run = (operazione, extra = {}) => s.call({ action: 'managementBackupUS', operazione, adminToken, ...extra })
  const actions = ['stato', 'attiva', 'ferma', 'crea', 'vedi', 'ripristina']
  for (const action of actions) {
    for (const extra of [{secret:''}, {adminToken:''}, {device:{id:randomUUID()}}]) {
      assert.equal(run(action, extra).code, 'ADMIN_AUTH')
    }
  }
  assert.equal(run('sconosciuta').ok, false)
  assert.equal(calls, 0)
  assert.equal(run('stato').ok, true)
  assert.equal(s.call({action:'managementLogout', adminToken}).ok, true)
  for (const action of actions) assert.equal(run(action).code, 'ADMIN_AUTH')
  assert.equal(calls, 1)
  assert.equal(s.writes(), 0)
})

test('Backup: verifica la revoca dopo il lock e mantiene privati gli errori interni', () => {
  const s = setup()
  const ctx = s.context
  vm.runInContext(readFileSync('backend/apps-script/Aggiornamento-US.gs', 'utf8'), ctx)
  const adminToken = s.login().token
  const run = () => s.call({action:'managementBackupUS', operazione:'stato', adminToken})
  let calls = 0
  ctx.usBackupAdmin_ = () => { calls++; throw Error('Dettaglio privato di prova') }
  assert.deepEqual(run(), {ok:false, error:'Operazione di backup non riuscita'})
  ctx.withLock_ = fn => {
    ctx.mgmtProps_().deleteProperty('MANAGEMENT_SESSION_' + s.device.id)
    return fn()
  }
  assert.equal(run().code, 'ADMIN_AUTH')
  assert.equal(calls, 1)
  assert.equal(s.writes(), 0)
})

test('Tesserati: scheda individuale, classifica pubblicata e sole statistiche consentite', () => {
  const s = setup()
  vm.runInContext(readFileSync('backend/apps-script/Aggiornamento-US.gs','utf8'),s.context)
  const season = '2026/27'
  const adminToken = s.login().token
  const admin = (operazione, extra={})=>s.call({action:'managementTesserati',season,adminToken,operazione,id:'a',...extra})
  const read = codice=>s.call({action:'tesseratoLeggi',codice,secret:undefined,device:undefined})
  s.records.set('giocatori/2026-27',[
    {id:'a',nome:'Ada',cognome:'Rossi',ruoloPreferito:'DC',numeroMaglia:5,documento:'privato',note:'privato',quotaPagata:true},
    {id:'b',nome:'Bruno',categoria:'giocatore'},
    {id:'c',nome:'Ospite',soloAllenamento:true}
  ])
  s.records.set('partite/2026-27',[
    {avversario:'Blu',data:'2026-10-12',titolari:['a'],golFatti:2,golSubiti:1,marcatori:[{giocatoreId:'a',quantita:2}],note:'privato'},
    {avversario:'Rossi',giocata:false,golFatti:99,titolari:['a'],formazione:{note:'privato'}}
  ])
  for(const op of ['crea','revoca','pubblica'])assert.equal(admin(op,{adminToken:''}).code,'ADMIN_AUTH')
  assert.equal(admin('crea',{id:'c'}).ok,false)
  const {codice}=admin('crea')
  assert.ok(codice)
  assert.equal(read(codice).classifica,null)
  assert.equal(admin('pubblica',{righe:[{squadra:'Blu',punti:3,note:'privato'}]}).ok,true)
  const data=read(codice)
  assert.deepEqual(data.scheda,{nome:'Ada',cognome:'Rossi',ruolo:'DC',maglia:5})
  assert.deepEqual(data.stats,{presenze:1,gol:2,assist:0,vinte:1,pari:0,perse:0})
  assert.equal(data.partite[1].fatti,undefined)
  assert.equal(data.classifica.righe[0].punti,3)
  assert.doesNotMatch(JSON.stringify(data),/privato|Bruno|quotaPagata|titolari|formazione/)
  assert.equal([...s.props.values()].some(v=>v.includes(codice)),false)
  const other=admin('crea',{id:'b'}).codice
  assert.equal(read(other).scheda.nome,'Bruno')
  const next=admin('crea').codice
  assert.equal(read(codice).ok,false)
  assert.equal(read(next).ok,true)
  assert.equal(admin('revoca').ok,true)
  assert.equal(read(next).ok,false)
  assert.equal(read(other).ok,true)
  s.advance(90*86400000)
  assert.equal(read(other).ok,false)
  assert.equal(s.writes(),0)
})

test('Area sportiva: proiezione personale, presenze aggregate, appuntamenti e revoca', () => {
  const s = setup()
  vm.runInContext(readFileSync('backend/apps-script/Aggiornamento-US.gs','utf8'),s.context)
  const id = 'id-personale'
  const other = 'id-altro'
  const rosa = [
    {id,nome:'Luca',cognome:'Rossi',tessera:'privato',note:'privato',bravura:4,quotaPagata:true},
    {id:other,nome:'Gianni',cognome:'Verdi',documento:'privato',scadenzaCertificato:'privato'},
    {id:'team',categoria:'dirigente',cognome:'privato'},
    {id:'guest',soloAllenamento:true,cognome:'privato'}
  ]
  s.records.set('giocatori/2026-27',rosa)
  s.records.set('allenamenti/2026-27',[
    {data:'2020-01-01',presenze:{[id]:true,[other]:true},note:'privato'},
    {data:'2020-01-02',presenzeOspiti:{[id]:true}},
    {data:'2099-12-10',presenze:{[other]:true}}
  ])
  s.records.set('partite/2026-27',[
    {data:'2020-01-05',avversario:'Blu',subentrati:[id],titolari:[other],ammoniti:[other],espulsi:[id],
      marcatori:[{giocatoreId:other,quantita:3}],assist:[{giocatoreId:id,quantita:1}],note:'privato'},
    {data:'2020-01-09',avversario:'Rosa',giocata:false,rinvii:[{dataPrecedente:'2020-01-07',motivo:'privato'}]}
  ])
  s.records.set('appuntamenti/2026-27',[{data:'2020-01-07',avversario:' ROSA '},{data:'2020-01-10',avversario:'Gialli',note:'privato'}])
  const adminToken=s.login().token
  const {codice}=s.call({action:'managementTesserati',operazione:'crea',season:'2026/27',id,adminToken})
  const read=()=>s.call({action:'tesseratoLeggi',codice,secret:undefined,device:undefined})
  const d=read()
  assert.equal(d.ok,true)
  assert.deepEqual(d.allenamenti,{totale:2,righe:[{nome:'Rossi L.',presenze:2,io:true},{nome:'Verdi G.',presenze:1,io:false}]})
  assert.equal(d.partite.length,3)
  assert.equal(d.partite[1].rinviata,true)
  assert.equal(d.partite[1].mia,undefined)
  assert.deepEqual(d.partite[0].mia,{titolare:false,subentrato:true,gol:0,assist:1,giallo:false,rosso:true})
  assert.doesNotMatch(JSON.stringify(d),/privato|Gianni|id-altro|id-personale|quotaPagata|bravura|documento|tessera|certificato|presenzeOspiti/i)
  rosa[0].categoria='dirigente'
  assert.equal(read().ok,false)
  assert.equal(s.writes(),0)
})

test('API autorizzata: configurazione per stagione, squadra e ultima copia condivisa', () => {
  const s = setup(), session = s.login()
  vm.runInContext(readFileSync('backend/apps-script/Aggiornamento-US.gs', 'utf8'), s.context)
  const config = { tipo: 'api', fornitore: 'tuttocampo', url: 'https://api.example.com/classifica', categoria: 'Amatori UISP', girone: 'B', squadra: 'RIO U.S.', apiKey: 'PRIVATE' }
  const save = (extra = {}, token = session.token) => s.call({ action: 'managementSaveStandings', season: '2026/27', adminToken: token, config: { ...config, ...extra } })
  const read = () => s.call({ action: 'standings', season: '2026/27' })
  assert.equal(save({}, 'bad').code, 'ADMIN_AUTH')
  assert.equal(save({ girone: '' }).ok, false)
  assert.equal(save({ url: 'https://www.tuttocampo.it/WidgetV2/Classifica/demo' }).ok, false)
  s.context.UrlFetchApp = { fetch: (_url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer PRIVATE')
    assert.equal(options.followRedirects, false)
    return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ righe: [{ squadra: 'RIO US', punti: 6 }, { squadra: 'Altra', punti: 3 }] }) }
  } }
  assert.equal(save().ok, true)
  let c = s.call({ action: 'managementStandingsConfig', season: '2026/27', adminToken: session.token }).config
  assert.equal(c.fornitore, 'tuttocampo')
  assert.equal(c.girone, 'B')
  assert.equal(c.squadra, 'RIO U.S.')
  assert.equal(c.hasApiKey, true)
  assert.equal(JSON.stringify(c).includes('PRIVATE'), false)
  const r = read()
  assert.equal(r.ok, true)
  assert.equal(r.squadra, 'RIO U.S.')
  assert.equal(r.girone, 'B')
  assert.equal(r.righe[0].punti, 6)
  assert.equal(JSON.stringify(r).includes('PRIVATE'), false)
  s.cache.clear()
  s.context.UrlFetchApp.fetch = () => { throw new Error('PRIVATE') }
  const stale = read()
  assert.equal(stale.ok, true)
  assert.equal(stale.aggiornato, r.aggiornato)
  assert.equal(stale.righe[0].punti, 6)
  assert.ok(stale.avviso)
  assert.equal(JSON.stringify(stale).includes('PRIVATE'), false)
  assert.equal(save({ girone: 'C', squadra: 'Altra' }).ok, false, 'una fonte non verificata non sostituisce la precedente')
  assert.equal(read().girone, 'B')
  s.context.UrlFetchApp.fetch = () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ girone: 'C', righe: [{ squadra: 'RIO US', punti: 6 }] }) })
  assert.equal(save({ girone: 'C', squadra: 'Altra' }).ok, false, 'la squadra configurata deve essere presente')
  s.context.UrlFetchApp.fetch = () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify({ girone: 'C', righe: [{ squadra: 'Altra', punti: 9 }] }) })
  assert.equal(save({ girone: 'C', squadra: 'Altra' }).ok, true)
  assert.equal(read().righe[0].squadra, 'Altra')
  s.cache.clear()
  s.context.UrlFetchApp.fetch = () => { throw new Error('PRIVATE') }
  assert.equal(read().girone, 'C', 'mai la stessa copia per un altro girone')
  assert.equal(s.call({ action: 'standings', season: '2027/28' }).tipo, 'nessuna')
})
