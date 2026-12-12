import type { Appuntamento } from '../../lib/appuntamenti'
import { formatData } from '../../lib/format'

export function slug(s: string) {
  return (
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'grafica'
  )
}

/** Da un testo scritto a mano (uno per riga, o separati da virgola) a elenco. */
export function righe(testo: string): string[] {
  return testo
    .split(/[\n,;]+/)
    .map((r) => r.trim())
    .filter(Boolean)
}

export function doveLabel(inCasa: boolean, luogo?: string) {
  return luogo?.trim() ? luogo.trim().toUpperCase() : inCasa ? 'IN CASA' : 'IN TRASFERTA'
}

export function labelAppuntamento(a: Appuntamento) {
  return `${formatData(a.data, true)}${a.ora ? ' ' + a.ora : ''} · ${a.avversario} (${a.inCasa ? 'casa' : 'trasf.'})`
}

/** Una riga del mese si riconosce da data e avversario (come per i doppioni). */
export function chiaveVoce(v: { data: string; avversario: string }) {
  return `${v.data}|${v.avversario.trim().toLowerCase()}`
}
