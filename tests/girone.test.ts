import test from 'node:test'
import assert from 'node:assert/strict'
import { andamento, formaSquadre, precedenti, trovaSquadra, tuttiRisultati, unisciStorico } from '../src/lib/girone.ts'

const riga = (squadra: string, punti: number) => ({ squadra, punti, giocate: 1 })
const ris = (data: string, casa: string, ospite: string, golCasa: number, golOspite: number) =>
  ({ id: `${data}|${casa}|${ospite}`, data, ora: '20:30', casa, ospite, golCasa, golOspite, giornata: '' })

test('storico: un comunicato per data, quello del sito vince sul PDF caricato a mano', () => {
  const sito = { comunicato: '2026-12-16', righe: [riga('A', 9)], risultati: [] }
  const mano = { comunicato: '2026-12-16', righe: [riga('A', 1)], risultati: [], manuale: true }
  const vecchio = { comunicato: '2026-12-09', righe: [riga('A', 6)], risultati: [] }
  const s = unisciStorico([mano, sito], vecchio, { comunicato: '2026-12-01', righe: [], risultati: [] })
  assert.deepEqual(s.map((x) => [x.comunicato, x.righe[0].punti]), [['2026-12-09', 6], ['2026-12-16', 9]])
  assert.equal(unisciStorico([sito], mano)[0].righe[0].punti, 9)
  const a = andamento([{ comunicato: 'x', righe: [riga('B', 4), riga('A', 3)], risultati: [] }])
  assert.deepEqual(a[0].squadre.get('A'), { posizione: 2, punti: 3, giocate: 1 })
})

test('forma: esiti in ordine, rendimento in casa e fuori, precedenti', () => {
  const r1 = ris('2026-12-09', 'A', 'B', 2, 0), r2 = ris('2026-12-16', 'B', 'A', 1, 1), r3 = ris('2026-12-02', 'C', 'A', 3, 1)
  const tutti = tuttiRisultati([{ comunicato: '1', righe: [], risultati: [r1, r3] }, { comunicato: '2', righe: [], risultati: [r2, r1] }])
  assert.equal(tutti.length, 3)
  const f = formaSquadre(tutti).get('A')!
  assert.deepEqual(f.esiti, ['P', 'V', 'N'])
  assert.deepEqual(f.casa, { partite: 1, punti: 3, vinte: 1, pari: 0, perse: 0 })
  assert.deepEqual(f.trasferta, { partite: 2, punti: 1, vinte: 0, pari: 1, perse: 1 })
  assert.deepEqual(precedenti(tutti, 'A', 'B').map((r) => r.data), ['2026-12-09', '2026-12-16'])
})

test('aggancio del nome scritto a mano alla squadra del girone', () => {
  const squadre = ['SAMONE U.S.', 'SAN DAMASO', 'SAN VITO RANGER', "ALBERO D'ORO POL.", 'RIOLUNATO U.S']
  assert.equal(trovaSquadra(squadre, 'Samone'), 'SAMONE U.S.')
  assert.equal(trovaSquadra(squadre, 'San Vito'), 'SAN VITO RANGER')
  assert.equal(trovaSquadra(squadre, 'Albero d’Oro'), "ALBERO D'ORO POL.")
  assert.equal(trovaSquadra(squadre, 'San'), undefined, 'ambiguo')
  assert.equal(trovaSquadra(squadre, 'Pol. Montecreto', ['San Damaso']), 'SAN DAMASO', 'alias dal logo')
})
