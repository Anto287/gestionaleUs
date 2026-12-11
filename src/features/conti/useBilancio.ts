import { useMemo, useState } from 'react'
import { useFiltro } from '../../shared/hooks/useFiltro'
import dayjs from 'dayjs'
import { mesiPeriodo, type PeriodoChart } from '../../lib/periodo'
import type { MeseBilancio, TipoBilancio } from './BilancioMensile'
import type { VoceCategoria } from './PerCategoria'
import type { Movimento } from '../../types'
import { filtraMovimento, type FiltriConti } from '../../lib/contiReport'
/** Categorie proposte nel form (si può comunque scrivere qualsiasi testo). */
const CATEGORIE_SUGGERITE = [
  'Quote',
  'Bar',
  'Sponsor',
  'Arbitri',
  'Iscrizioni e tesseramenti',
  'Materiale',
  'Manutenzione campo',
  'Trasferte',
  'Utenze',
  'Altro',
]

const SENZA_CATEGORIA = 'Senza categoria'

/** Arrotonda ai centesimi (niente "-0,00 €" né 1234.5600000000002 nell'Excel). */
const cent = (n: number) => Math.round(n * 100) / 100 || 0

function labelMese(chiave: string) {
  const [y, m] = chiave.split('-')
  return `${m}/${y.slice(2)}`
}

export function useBilancio(items: Movimento[]) {
  const [q, setQ] = useFiltro('conti.q', '')
  const [tipo, setTipo] = useFiltro<string | undefined>('conti.tipo', undefined)
  const [stato, setStato] = useFiltro<string | undefined>(
    'conti.stato',
    undefined,
  )
  const [annoF, setAnnoF] = useFiltro<string | undefined>(
    'conti.annoF',
    undefined,
  )
  const [meseF, setMeseF] = useFiltro<string | undefined>(
    'conti.meseF',
    undefined,
  )
  const [categoriaF, setCategoriaF] = useFiltro<string | undefined>(
    'conti.categoriaF',
    undefined,
  )
  const [controparteF, setControparteF] = useFiltro<string | undefined>(
    'conti.controparteF',
    undefined,
  )
  // filtro importo: soglia + verso (≥ dalla soglia in su, ≤ dalla soglia in giù)
  const [importoF, setImportoF] = useFiltro<number | null>(
    'conti.importoF',
    null,
  )
  const [importoOp, setImportoOp] = useFiltro<'maggiore' | 'minore'>(
    'conti.importoOp',
    'maggiore',
  )
  const [tipoBilancio, setTipoBilancio] = useState<TipoBilancio>('barre')
  const [periodoBilancio, setPeriodoBilancio] = useState<PeriodoChart>('tutto')
  const [tipoCategorie, setTipoCategorie] = useState<'uscita' | 'entrata'>(
    'uscita',
  )
  const [periodoCategorie, setPeriodoCategorie] =
    useState<PeriodoChart>('tutto')

  const anni = useMemo(() => {
    const chiavi = new Set(items.map((m) => (m.data ?? '').slice(0, 4)))
    return [...chiavi]
      .sort((a, b) => b.localeCompare(a))
      .map((y) => ({ value: y, label: y }))
  }, [items])

  // i mesi disponibili si restringono all'anno scelto
  const mesi = useMemo(() => {
    const chiavi = new Set(
      items
        .filter((m) => !annoF || (m.data ?? '').slice(0, 4) === annoF)
        .map((m) => (m.data ?? '').slice(0, 7)),
    )
    return [...chiavi]
      .sort((a, b) => b.localeCompare(a))
      .map((k) => ({ value: k, label: labelMese(k) }))
  }, [items, annoF])

  const nFiltri =
    [tipo, stato, annoF, meseF, categoriaF, controparteF].filter(Boolean)
      .length + (importoF != null ? 1 : 0)
  function azzeraFiltri() {
    setTipo(undefined)
    setStato(undefined)
    setAnnoF(undefined)
    setMeseF(undefined)
    setCategoriaF(undefined)
    setControparteF(undefined)
    setImportoF(null)
    setImportoOp('maggiore')
  }

  // le controparti già usate, per il filtro a tendina
  const controparti = useMemo(() => {
    const usate = new Set(
      items.map((m) => m.controparte?.trim()).filter(Boolean) as string[],
    )
    return [...usate].sort((a, b) => a.localeCompare(b))
  }, [items])

  // le categorie già usate, per filtro e suggerimenti del form
  const categorieUsate = useMemo(() => {
    const usate = new Set(
      items.map((m) => m.categoria?.trim()).filter(Boolean) as string[],
    )
    return [...usate].sort((a, b) => a.localeCompare(b))
  }, [items])

  const opzioniCategoria = useMemo(() => {
    const tutte = [...new Set([...categorieUsate, ...CATEGORIE_SUGGERITE])]
    return tutte.map((c) => ({ value: c }))
  }, [categorieUsate])

  // saldo progressivo su TUTTI i movimenti (i filtri non alterano la cassa)
  const vista = useMemo(() => {
    const chrono = [...items].sort((a, b) =>
      (a.data ?? '').localeCompare(b.data ?? ''),
    )
    let cassa = 0
    const conCassa = chrono.map((m) => {
      if (m.saldato) cassa += m.tipo === 'entrata' ? m.importo : -m.importo
      return { m, cassa: cent(cassa) }
    })
    return conCassa.reverse()
  }, [items])

  const filtriAttivi: FiltriConti = {
    q,
    tipo,
    stato,
    anno: annoF,
    mese: meseF,
    categoria: categoriaF,
    controparte: controparteF,
    importo: importoF,
    importoOp,
  }
  const vistaFiltrata = useMemo(
    () =>
      vista.filter(({ m }) =>
        filtraMovimento(m, {
          q,
          tipo,
          stato,
          anno: annoF,
          mese: meseF,
          categoria: categoriaF,
          controparte: controparteF,
          importo: importoF,
          importoOp,
        }),
      ),
    [
      vista,
      q,
      tipo,
      stato,
      annoF,
      meseF,
      categoriaF,
      controparteF,
      importoF,
      importoOp,
    ],
  )
  const saldo = cent(
    items
      .filter((m) => m.saldato)
      .reduce((s, m) => s + (m.tipo === 'entrata' ? m.importo : -m.importo), 0),
  )
  const daIncassare = cent(
    items
      .filter((m) => !m.saldato && m.tipo === 'entrata')
      .reduce((s, m) => s + m.importo, 0),
  )
  const daPagare = cent(
    items
      .filter((m) => !m.saldato && m.tipo === 'uscita')
      .reduce((s, m) => s + m.importo, 0),
  )

  const bilancio: MeseBilancio[] = useMemo(() => {
    const perMese = new Map<string, { entrate: number; uscite: number; movimenti: number; daIncassare: number; daPagare: number }>()
    for (const m of items) {
      const k = (m.data ?? '').slice(0, 7)
      const v = perMese.get(k) ?? { entrate: 0, uscite: 0, movimenti: 0, daIncassare: 0, daPagare: 0 }
      if (m.tipo === 'entrata') v.entrate += m.importo
      else v.uscite += m.importo
      v.movimenti++
      if (!m.saldato) { if (m.tipo === 'entrata') v.daIncassare += m.importo; else v.daPagare += m.importo }
      perMese.set(k, v)
    }
    const ordinati = [...perMese.entries()].sort((a, b) =>
      a[0].localeCompare(b[0]),
    )
    // restringe alla finestra scelta (di default 'tutto' = tutti i mesi), contando da oggi come «Per categoria»
    const mesi = mesiPeriodo(periodoBilancio)
    const cutoff = mesi
      ? dayjs()
          .subtract(mesi - 1, 'month')
          .format('YYYY-MM')
      : ''
    const sel = cutoff ? ordinati.filter(([k]) => k >= cutoff) : ordinati
    return sel.map(([k, v]) => ({
      mese: labelMese(k),
      entrate: v.entrate,
      uscite: v.uscite,
      movimenti: v.movimenti,
      daIncassare: v.daIncassare,
      daPagare: v.daPagare,
    }))
  }, [items, periodoBilancio])

  // dove vanno (o da dove arrivano) i soldi, raggruppati per categoria
  const perCategoria: VoceCategoria[] = useMemo(() => {
    const mesi = mesiPeriodo(periodoCategorie)
    const cutoff = mesi
      ? dayjs().subtract(mesi, 'month').format('YYYY-MM-DD')
      : ''
    const somme = new Map<string, number>()
    for (const m of items) {
      if (m.tipo !== tipoCategorie) continue
      if (cutoff && m.data < cutoff) continue
      const k = m.categoria?.trim() || SENZA_CATEGORIA
      somme.set(k, (somme.get(k) ?? 0) + m.importo)
    }
    return [...somme.entries()]
      .map(([categoria, importo]) => ({ categoria, importo }))
      .sort((a, b) => b.importo - a.importo)
  }, [items, tipoCategorie, periodoCategorie])

  return {
    q,
    setQ,
    tipo,
    setTipo,
    stato,
    setStato,
    annoF,
    setAnnoF,
    meseF,
    setMeseF,
    categoriaF,
    setCategoriaF,
    controparteF,
    setControparteF,
    importoF,
    setImportoF,
    importoOp,
    setImportoOp,
    tipoBilancio,
    setTipoBilancio,
    periodoBilancio,
    setPeriodoBilancio,
    tipoCategorie,
    setTipoCategorie,
    periodoCategorie,
    setPeriodoCategorie,
    anni,
    mesi,
    nFiltri,
    azzeraFiltri,
    controparti,
    categorieUsate,
    opzioniCategoria,
    filtriAttivi,
    vistaFiltrata,
    saldo,
    daIncassare,
    daPagare,
    bilancio,
    perCategoria,
    SENZA_CATEGORIA,
  }
}
