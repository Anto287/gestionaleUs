import type { Giocatore } from '../types'

type Nominativo = Pick<Giocatore, 'nome' | 'cognome' | 'alias'>

export const LUNGHEZZA_ALIAS_GIOCATORE = 48

/** Etichetta informale per le schermate gestionali, non per le distinte o l'archivio. */
export function nominativoConAlias(g: Nominativo) {
  const ufficiale = `${g.cognome} ${g.nome}`
  return g.alias ? `${ufficiale} · ${g.alias}` : ufficiale
}

function normalizza(testo: string) {
  return testo.normalize('NFD').replace(/\p{M}/gu, '').trim().toLocaleLowerCase('it')
}

export function cercaTesserato(g: Nominativo, testo: string) {
  const ricerca = normalizza(testo)
  return [`${g.cognome} ${g.nome}`, `${g.nome} ${g.cognome}`, g.alias ?? '']
    .some((voce) => normalizza(voce).includes(ricerca))
}
