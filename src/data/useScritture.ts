import { useCallback, useRef, useState, type RefObject } from 'react'
import type { SyncGuard } from '../lib/syncGuard'
import * as store from '../core/api/driveStore'

export function useScritture(guard: RefObject<SyncGuard>) {
  const [erroreSync, setErroreSync] = useState<string | null>(null)
  const fallita = useCallback((e: unknown) => {
    setErroreSync(String((e as Error)?.message || e))
  }, [])

  // Conserva le scritture non confermate, così «Riprova salvataggio» è sicuro
  // anche se nel frattempo lo stesso movimento viene modificato di nuovo.
  const scritture = useRef(
    new Map<
      string,
      { c: string; task: (requestId: string) => Promise<unknown>; requestId: string; fallita: boolean }
    >(),
  )
  const [riprovando, setRiprovando] = useState(false)
  const scrivi = useCallback(
    async (c: string, id: string, task: (requestId: string) => Promise<unknown>, requestId: string = crypto.randomUUID()) => {
      const key = `${c}/${id}`
      const voce = { c, task, requestId, fallita: false }
      scritture.current.set(key, voce)
      try {
        await guard.current.write(c, () => task(requestId))
        if (scritture.current.get(key) === voce) scritture.current.delete(key)
      } catch (e) {
        voce.fallita = true
        fallita(e)
      } finally {
        if (![...scritture.current.values()].some((v) => v.c === c))
          guard.current.confirmed(c)
        if (!scritture.current.size) setErroreSync(null)
      }
    },
    [fallita, guard],
  )
  const riprovaScritture = async () => {
    setRiprovando(true)
    try {
      await store.attendiScritture()
      for (const [key, voce] of [...scritture.current]) {
        if (voce.fallita && scritture.current.get(key) === voce) {
          await scrivi(voce.c, key.slice(voce.c.length + 1), voce.task, voce.requestId)
        }
      }
    } finally {
      setRiprovando(false)
    }
  }

  return { scrivi, scritture, riprovaScritture, riprovando, fallita, erroreSync, setErroreSync }
}
