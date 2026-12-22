import test from 'node:test'
import assert from 'node:assert/strict'
import { puoPassareSoloAllenamento } from '../src/lib/categoria.ts'

test('solo giocatori in rosa senza numero tessera UISP possono tornare ospiti', () => {
  for (const tessera of [undefined, '', '  ']) {
    assert.equal(puoPassareSoloAllenamento({ tessera }), true)
    assert.equal(puoPassareSoloAllenamento({ categoria: 'extra', tessera }), true)
  }
  for (const tessera of ['UISP001', ' 00123 ', '0']) {
    assert.equal(puoPassareSoloAllenamento({ tessera }), false)
    assert.equal(puoPassareSoloAllenamento({ tessera, categoria: 'entrambi' }), false)
  }
  assert.equal(puoPassareSoloAllenamento({ categoria: 'dirigente' }), false)
  assert.equal(puoPassareSoloAllenamento({ soloAllenamento: true }), false)
})
