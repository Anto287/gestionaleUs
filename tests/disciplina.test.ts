import test from 'node:test'
import assert from 'node:assert/strict'
import { calcolaDisciplina, descriviStato, regoleDi, REGOLE_BASE, squalificati } from '../src/lib/disciplina.ts'
import type { Partita } from '../src/types.ts'

let n = 0
const partita = (data: string, extra: Partial<Partita> = {}): Partita => ({
  id: 'p' + ++n, data, avversario: 'Avv ' + data, inCasa: true, giocata: true,
  golFatti: 1, golSubiti: 0, marcatori: [], assist: [], ammoniti: [], espulsi: [], ...extra,
})
const regole = { diffidaGialli: 2, squalificaGialli: 3, giornateGialli: 1, giornateRosso: 1 }

test('regole: valori salvati, altrimenti quelli predefiniti', () => {
  assert.deepEqual(regoleDi([]), REGOLE_BASE)
  assert.deepEqual(regoleDi([{ id: 'x', diffidaGialli: 4, squalificaGialli: 5, giornateGialli: 2, giornateRosso: -1 }]),
    { diffidaGialli: 4, squalificaGialli: 5, giornateGialli: 2, giornateRosso: 1 })
})

test('gialli: diffida, squalifica, partita scontata e conto da capo', () => {
  const pp = [
    partita('2026-10-01', { ammoniti: ['a'] }),
    partita('2026-10-08', { ammoniti: ['a', 'b'] }),
  ]
  let s = calcolaDisciplina(pp, regole)
  assert.equal(s.length, 1)
  assert.equal(s[0].giocatoreId, 'a')
  assert.equal(s[0].diffidato, true)
  assert.equal(descriviStato(s[0], regole).dettaglio, 'al prossimo giallo è squalificato')

  pp.push(partita('2026-10-15', { ammoniti: ['a'] }))
  s = calcolaDisciplina(pp, regole)
  assert.equal(s[0].rimanenti, 1)
  assert.equal(s[0].diffidato, false, 'dopo la squalifica i gialli ripartono da zero')
  assert.match(descriviStato(s[0], regole).etichetta, /salta la prossima/)

  // le partite in programma, rinviate e amichevoli non scontano la squalifica
  pp.push(partita('2026-10-22', { giocata: false }), partita('2026-10-23', { amichevole: true }))
  assert.equal(calcolaDisciplina(pp, regole)[0].rimanenti, 1)
  pp.push(partita('2026-10-29', { tavolino: 'vinta', golFatti: 3 }))
  assert.deepEqual(calcolaDisciplina(pp, regole), [])
})

test('espulsione: giornate decise nella partita e giallo della stessa partita non sommato', () => {
  const pp = [
    partita('2026-10-01', { ammoniti: ['a'] }),
    partita('2026-10-08', { ammoniti: ['a'], espulsi: ['a'], giornateSqualifica: { a: 3 } }),
    partita('2026-10-15'),
  ]
  const [s] = calcolaDisciplina(pp, regole)
  assert.equal(s.rimanenti, 2)
  assert.equal(s.gialli, 1)
  assert.equal(s.squalifiche[0].motivo, 'rosso')
  assert.ok(squalificati([s]).has('a'))
  assert.match(descriviStato(s, regole).dettaglio, /espulso contro Avv 2026-10-08 il 08\/10\/2026/)
})

test('competizioni separate e regole spente', () => {
  const pp = [
    partita('2026-10-01', { ammoniti: ['a'], torneoId: 'camp' }),
    partita('2026-10-02', { ammoniti: ['a'], torneoId: 'coppa' }),
  ]
  assert.deepEqual(calcolaDisciplina(pp, regole), [])
  const zero = { diffidaGialli: 0, squalificaGialli: 0, giornateGialli: 1, giornateRosso: 0 }
  assert.deepEqual(calcolaDisciplina([...pp, partita('2026-10-03', { ammoniti: ['a'], espulsi: ['b'], torneoId: 'camp' })], zero), [])
})
