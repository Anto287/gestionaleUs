import { useState } from 'react'
import { loadValue, saveValue } from '../../core/storage/storage'

/** Memorizza solo chiavi dell'interfaccia, mai contenuti o codici di accesso. */
export function useSezioni(gruppo: string, iniziali: string[] = []) {
  const chiave = 'ui:sezioni:' + gruppo
  const [aperte, imposta] = useState<string[]>(() => {
    try {
      const valore = JSON.parse(loadValue(chiave) ?? 'null')
      if (Array.isArray(valore) && valore.every((k) => typeof k === 'string')) return valore as string[]
    } catch { return iniziali }
    return iniziali
  })
  function salva(keys: string[]) {
    imposta(keys)
    saveValue(chiave, JSON.stringify(keys))
  }
  return [aperte, salva] as const
}
