import test from 'node:test'
import assert from 'node:assert/strict'
import { datiRisultato, etichettaTavolino, problemiPartita, sceltaRisultato } from '../src/lib/partita.ts'
import type { Partita } from '../src/types.ts'

const base: Partita = {
  id: 'p', data: '2026-12-13', avversario: 'Verica', inCasa: true, giocata: true,
  golFatti: 0, golSubiti: 3, marcatori: [{ giocatoreId: 'g', quantita: 2 }], assist: [], ammoniti: [], espulsi: [],
}

test('tavolino: salvataggio dal modulo e ritorno al risultato del campo', () => {
  assert.deepEqual(datiRisultato({ tavolino: 'vinta', golFatti: 3, golSubiti: 0 }, true), { golFatti: 3, golSubiti: 0, tavolino: 'vinta' })
  assert.deepEqual(datiRisultato({ tavolino: 'campo', golFatti: 2, golSubiti: 1 }, true), { golFatti: 2, golSubiti: 1, tavolino: undefined })
  assert.deepEqual(datiRisultato({ tavolino: 'persa', golFatti: 0, golSubiti: 3 }, false), { golFatti: 0, golSubiti: 0, tavolino: undefined })
  assert.equal(sceltaRisultato({}), 'campo')
  assert.equal(sceltaRisultato({ tavolino: 'persa' }), 'persa')
})

test('tavolino: etichetta e controlli di coerenza', () => {
  const persa = { ...base, tavolino: 'persa' as const }
  assert.equal(etichettaTavolino(persa), 'Sconfitta a tavolino')
  assert.equal(etichettaTavolino({ ...persa, giocata: false }), '')
  assert.deepEqual(problemiPartita(persa, String), [], 'i gol segnati sul campo restano validi')
  assert.equal(problemiPartita({ ...base, tavolino: undefined }, String).length, 1)
  assert.match(problemiPartita({ ...persa, golFatti: 3, golSubiti: 0 }, String)[0], /sconfitta a tavolino/)
})
