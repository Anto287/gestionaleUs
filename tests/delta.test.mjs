import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import vm from 'node:vm'
import { Delta } from '../src/core/sync/delta.ts'
import { attendiScritture, inCoda } from '../src/core/sync/queue.ts'

test('Delta confermato, modifica remota, risposta parziale, cambio stagione e logout', () => {
  let items = [{ id: 'a', nome: 'È' }]
  const ctx = {
    listAllItems: (rs) => rs.map((r) => ({ collection: r.collection, items: structuredClone(items) })),
    Utilities: {
      base64Encode: (b) => b.toString('base64'),
      computeDigest: (_, s) => createHash('sha256').update(s).digest(),
      DigestAlgorithm: {},
      Charset: {},
    },
  }
  vm.runInNewContext(readFileSync('backend/apps-script/delta-opzionale.gs', 'utf8'), ctx)
  const d = new Delta()
  const input = [{ collection: 'giocatori', season: '2026-27' }]
  assert.deepEqual(ctx.listAllItems(input)[0].items, items)
  const a = d.prepara(input)
  const dati = a.risolvi(ctx.listAllItems(a.input))
  dati.giocatori[0].nome = 'Locale'
  const b = d.prepara(input)
  const conferma = ctx.listAllItems(b.input)
  assert.equal(conferma[0].items, undefined)
  assert.equal(b.risolvi(conferma).giocatori[0].nome, 'È')
  assert.deepEqual(b.risolvi([{ ...conferma[0], versione: 'errata' }]), {})
  assert.deepEqual(b.risolvi([]), {})
  assert.deepEqual(b.risolvi([{ collection: 'giocatori', items: [] }]), { giocatori: [] })
  assert.equal(d.prepara([{ ...input[0], season: '2027-28' }]).input[0].versione, undefined)
  items = [{ id: 'b' }]
  assert.deepEqual(b.risolvi(ctx.listAllItems(b.input)).giocatori, items)
  d.reset()
  b.risolvi(ctx.listAllItems(b.input))
  assert.equal(d.prepara(input).input[0].versione, undefined)
})

test('Un errore non interrompe la coda e le letture attendono la scrittura successiva', async () => {
  const ordine = []
  const a = inCoda(async () => {
    ordine.push(1)
    throw Error('rete')
  })
  const b = inCoda(async () => {
    await Promise.resolve()
    ordine.push(2)
    return 42
  })
  await assert.rejects(a, /rete/)
  await attendiScritture()
  assert.deepEqual(ordine, [1, 2])
  assert.equal(await b, 42)
})

import { preparaScrittura, inviaConRiprova } from '../src/core/sync/checked.ts'

test('Compatibilità scritture, riprova di rete una volta sola e nessuna riprova su conflitto o logout', async () => {
  const x = { action: 'put', collection: 'partite', season: '2026-27', requestId: 'stabile', record: { id: 'm' } }
  assert.equal(preparaScrittura(x, null, false), x)
  assert.equal(preparaScrittura(x, undefined, true), x)
  assert.equal(preparaScrittura({ ...x, collection: 'documenti' }, null, true).action, 'put')
  assert.deepEqual(preparaScrittura(x, null, true), { ...x, action: 'putChecked', atteso: null })
  let calls = 0
  assert.equal(await inviaConRiprova(async () => {
    if (++calls === 1) throw new TypeError('rete')
    return 'ok'
  }, () => true, 1), 'ok')
  assert.equal(calls, 2)
  await assert.rejects(inviaConRiprova(async () => { calls++; throw Error('conflitto') }, () => true, 1))
  await assert.rejects(inviaConRiprova(async () => { calls++; throw TypeError('rete') }, () => false, 1))
  assert.equal(calls, 4)
})
