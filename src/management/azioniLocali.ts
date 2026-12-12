import { callDrive, driveAttivo, getSecret } from '../core/api/driveStore'
import { keysWithPrefix, loadValue, removeValue, saveValue } from '../core/storage/storage'

const PREFIX = '__eventoLocale/'
type Azione = 'graficaPng' | 'graficaCanva' | 'distintaPdf' | 'piazzatiPdf' |
  'calendarioPdf' | 'calendarioPng' | 'calendarioIcs' | 'reportStagione' | 'classificaPdf' |
  'classificaPng' | 'contiPdf' | 'contiStampa' | 'presenzePdf'

let invio: Promise<void> | undefined

export function sincronizzaAzioniLocali() {
  if (invio || !driveAttivo() || !getSecret() || !navigator.onLine) return

  invio = (async () => {
    const secret = getSecret()
    const keys = keysWithPrefix(PREFIX)
    for (let i = 0; i < keys.length && secret === getSecret(); i += 20) {
      const eventi = keys.slice(i, i + 20).flatMap((key) => {
        const raw = loadValue(key)
        return raw ? [JSON.parse(raw)] : []
      })
      if (!eventi.length) continue
      const res = await callDrive({ action: 'localActivities', secret, eventi })
      if (!res.ok) return
      for (const id of res.registrati as string[]) removeValue(PREFIX + id)
    }
  })().catch(() => undefined).finally(() => { invio = undefined })
}

export function registraAzioneLocale(azione: Azione, stagione: string) {
  if (!driveAttivo() || !getSecret()) return
  const id = crypto.randomUUID()
  const evento = { id, azione, stagione, data: new Date().toISOString() }
  saveValue(PREFIX + id, JSON.stringify(evento))
  if (loadValue(PREFIX + id)) sincronizzaAzioniLocali()
  else void callDrive({ action: 'localActivities', secret: getSecret(), eventi: [evento] }).catch(() => undefined)
}
