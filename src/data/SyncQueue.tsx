import { useEffect, useState } from 'react'
import { Alert } from 'antd'
import { records } from '../core/storage/offline'

export function SyncQueue() {
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    const refresh = () => records('pending').then(rows => {
      if (!active) return
      const issues = rows.filter(r => r.issue).length
      setNotice(rows.length ? `Modifiche da sincronizzare: ${rows.length}. ${issues ? 'Da verificare: ' + issues + '. Apri Cerca e verifica.' : ''}` : '')
    }).catch(() => { if (active) setNotice('Archivio locale non disponibile') })
    void refresh()
    window.addEventListener('us-sync', refresh)
    return () => { active = false; window.removeEventListener('us-sync', refresh) }
  }, [])
  return notice ? <Alert type="warning" showIcon message={notice} /> : null
}
