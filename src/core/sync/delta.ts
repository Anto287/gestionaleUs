type Lista = { collection: string; items?: unknown[]; versione?: string; invariata?: boolean }
type Richiesta = { collection: string; season: string }

// Conserva solo risposte confermate dal server, mai lo stato ottimistico della UI.
export class Delta {
  private cache = new Map<string, { versione: string; items: unknown[] }>()
  private generazione = 0

  reset() {
    this.generazione++
    this.cache.clear()
  }

  prepara(richieste: Richiesta[]) {
    const generazione = this.generazione
    const base = new Map(this.cache)
    const chiavi = new Map(richieste.map((r) => [r.collection, JSON.stringify([r.season, r.collection])]))
    const input = richieste.map((r) => ({
      ...r,
      delta: 1,
      versione: base.get(chiavi.get(r.collection)!)?.versione,
    }))
    function risolvi(this: Delta, liste: Lista[]) {
      const risultato: Record<string, unknown[]> = {}
      for (const r of liste) {
        const key = chiavi.get(r.collection)
        if (!key) continue
        const precedente = base.get(key)
        if (Array.isArray(r.items)) {
          risultato[r.collection] = r.items
          if (generazione === this.generazione && typeof r.versione === 'string' && r.versione)
            this.cache.set(key, { versione: r.versione, items: structuredClone(r.items) })
        } else if (r.invariata === true && precedente && precedente.versione === r.versione) {
          risultato[r.collection] = structuredClone(precedente.items)
        }
        // In assenza di conferma esatta il provider rilegge la singola raccolta.
      }
      return risultato
    }
    return { input, risolvi: risolvi.bind(this) }
  }
}
