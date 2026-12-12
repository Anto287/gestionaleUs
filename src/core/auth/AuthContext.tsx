import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { clearOffline, records } from '../storage/offline'
import { config } from '../../config'
import * as store from '../api/driveStore'
import { loadValue, removeValue, saveValue } from '../storage/storage'

const GATE_KEY = '__gate'
const driveMode = !!config.drive.url

type EsitoAccesso = 'ok' | 'password' | 'salvataggio'

interface AuthValue {
  sbloccato: boolean
  sblocca: (password: string) => Promise<EsitoAccesso>
  esci: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

function initSbloccato(): boolean {
  if (driveMode) return store.getSecret() !== ''
  return loadValue(GATE_KEY) === 'ok'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sbloccato, setSbloccato] = useState(initSbloccato)

  const sblocca = useCallback(async (password: string): Promise<EsitoAccesso> => {
    const chiave = password.trim()
    if (!chiave) return 'password'
    if (driveMode) {
      if (!await store.testSecret(chiave)) return 'password'
      if (!store.setSecret(chiave)) return 'salvataggio'
    } else {
      // Modalità senza Drive, solo sviluppo.
      saveValue(GATE_KEY, 'ok')
      if (loadValue(GATE_KEY) !== 'ok') return 'salvataggio'
    }
    setSbloccato(true)
    return 'ok'
  }, [])

  const esci = useCallback(async () => {
    // le modifiche ancora in viaggio partono con la chiave: la si toglie solo
    // dopo (al massimo 10 s, per non restare appesi se la rete non risponde)
    if (driveMode) {
      await Promise.race([
        store.attendiScritture(),
        new Promise<void>((res) => setTimeout(res, 10_000)),
      ])
      if (config.offline) {
        if ((await records('pending')).length && !window.confirm('Hai modifiche non inviate. Uscendo verranno eliminate da questo dispositivo. Uscire comunque?')) return
        await clearOffline()
        removeValue('__stagioni_cfg')
      }
      store.clearSecret()
    }
    else removeValue(GATE_KEY)
    // le copie locali (dati dei tesserati e archivio documenti) non devono
    // restare sul dispositivo di chi è uscito
    store.pulisciCacheArchivio()
    store.pulisciCacheDati()
    setSbloccato(false)
  }, [])

  const value = useMemo(() => ({ sbloccato, sblocca, esci }), [sbloccato, sblocca, esci])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve stare dentro AuthProvider')
  return ctx
}
