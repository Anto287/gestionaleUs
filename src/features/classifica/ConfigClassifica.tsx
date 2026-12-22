import { useEffect, useState } from 'react'
import { Alert, App, Button, Form, Input, Select, Skeleton } from 'antd'
import { useManagement } from '../../management/useManagement'
import { useSeason } from '../../season/SeasonContext'
import { callDrive, getSecret } from '../../core/api/driveStore'

export function ConfigClassifica() {
  const { attiva } = useSeason()
  return <Configurazione key={attiva} stagione={attiva} />
}
function Configurazione({ stagione }: { stagione: string }) {
  const { request } = useManagement()
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const tipo = Form.useWatch('tipo', form)
  const fornitore = Form.useWatch('fornitore', form) || 'json'
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [legacyWidget, setLegacyWidget] = useState(false)
  const [error, setError] = useState('')
  const [verifica, setVerifica] = useState<{ stato: 'in corso' | 'ok' | 'errore'; testo?: string; url?: string }>()
  useEffect(() => {
    let active = true
    request<{ config: Record<string, unknown> }>('managementStandingsConfig', { season: stagione }).then((r) => {
      if (active) { const widget = r.config.tipo === 'widget'; setLegacyWidget(widget); form.setFieldsValue(widget ? { tipo: 'uisp', categoria: '3', girone: 'B' } : { categoria: '3', girone: 'B', fornitore: 'json', ...r.config }); setReady(true) }
    }).catch((e: Error) => { if (active) setError(e.message) })
    return () => { active = false }
  }, [request, stagione, form])
  return <>
    <p>Classifica della stagione {stagione}. Ogni nuova stagione richiede il proprio collegamento: lo storico resta separato.</p>
    {legacyWidget && <Alert type="warning" showIcon message="Sostituisci il precedente widget con una fonte dati" description="Scegli UISP Modena per i comunicati settimanali gratuiti oppure configura un’API autorizzata." style={{ marginBottom: 16 }} />}
    {error && <Alert type="error" message={error} />}
    {!ready ? (error ? <p>Ricarica la pagina per riprovare dopo aver aggiornato lo script.</p> : <Skeleton active />) : <Form form={form} layout="vertical" onValuesChange={() => setVerifica(undefined)} onFinish={async (config) => {
      setBusy(true)
      try {
        const fonteUrl = typeof config.fonteUrl === 'string' ? config.fonteUrl.trim() : undefined
        await request('managementSaveStandings', { season: stagione, config: { ...config, fonteUrl } })
        form.setFieldValue('apiKey', '')
        setLegacyWidget(false)
        message.success('Fonte classifica salvata')
        // Verifica subito l'indirizzo dei comunicati: meglio saperlo qui che in Classifica.
        if (config.tipo === 'uisp') {
          setVerifica({ stato: 'in corso' })
          const r = await callDrive({ action: 'standings', season: stagione, secret: getSecret() }).catch((e: Error) => ({ ok: false, error: e.message }))
          setVerifica(r.ok && r.comunicato
            ? { stato: 'ok', testo: `Trovato il comunicato del ${String(r.comunicato).split('-').reverse().join('/')}${r.manuale ? ' (caricato a mano)' : ''}.`, url: r.pdfUrl }
            : { stato: 'errore', testo: r.error || 'Nessun comunicato trovato' })
        } else if (config.tipo === 'api') {
          setVerifica({ stato: 'in corso' })
          const r = await callDrive({ action: 'standings', season: stagione, secret: getSecret() }).catch((e: Error) => ({ ok: false, error: e.message }))
          setVerifica(r.ok && r.righe?.length && !r.avviso
            ? { stato: 'ok', testo: `Ricevute ${r.righe.length} squadre dalla fonte.` }
            : { stato: 'errore', testo: r.avviso || r.error || 'Nessuna classifica valida' })
        }
      }
      catch (e) { message.error((e as Error).message) }
      finally { setBusy(false) }
    }}>
      <Form.Item name="tipo" label="Fonte"><Select aria-label="Fonte classifica" options={[{ value: 'nessuna', label: 'Non configurata' }, { value: 'uisp', label: 'UISP Modena · gratuita, settimanale' }, { value: 'api', label: 'API JSON · fonte autorizzata' }]} /></Form.Item>
      {tipo === 'uisp' && <>
        <Alert type="info" showIcon message="Classifica e risultati dai comunicati ufficiali UISP Modena" description="Nessun account o chiave API. L’app cerca l’ultimo comunicato della stagione: i dati sono settimanali, non in tempo reale. Per il girone del link Riolunato seleziona Categoria 3, Girone B." style={{ marginBottom: 16 }} />
        <Form.Item name="categoria" label="Categoria" rules={[{ required: true }]}><Select aria-label="Categoria UISP" options={['1', '2', '3'].map((value) => ({ value, label: `Categoria ${value}` }))} /></Form.Item>
        <Form.Item name="girone" label="Girone" rules={[{ required: true }]}><Select aria-label="Girone UISP" options={'ABCDEFGHIJKL'.split('').map((value) => ({ value, label: `Girone ${value}` }))} /></Form.Item>
        <Form.Item name="fonteUrl" label="Indirizzo dei comunicati (facoltativo)" rules={[{ validator: (_, value?: string) => {
          if (!value?.trim()) return Promise.resolve()
          try { if (new URL(value.trim()).protocol === 'https:' && !/\s/.test(value.trim())) return Promise.resolve() } catch { /* sotto */ }
          return Promise.reject(new Error('Inserisci un indirizzo che inizia con https://'))
        } }]} extra="Pagina con l’elenco dei comunicati (si usa il più recente) oppure link diretto al PDF. Lascia vuoto per cercarlo in automatico su calcio.uispmodena.it. Dopo il salvataggio l’indirizzo viene verificato."><Input aria-label="Indirizzo dei comunicati" placeholder="https://calcio.uispmodena.it/comunicati-…" autoComplete="off" maxLength={999} /></Form.Item>
        {verifica && <Alert style={{ marginBottom: 16 }} showIcon type={verifica.stato === 'ok' ? 'success' : verifica.stato === 'errore' ? 'error' : 'info'}
          message={verifica.stato === 'in corso' ? 'Verifica dell’indirizzo in corso…' : verifica.stato === 'ok' ? 'Indirizzo verificato' : 'L’indirizzo non funziona'}
          description={verifica.testo && <>{verifica.testo}{verifica.url && <> <a href={verifica.url} target="_blank" rel="noopener noreferrer">Apri il PDF ↗</a></>}</>} />}
      </>}
      {tipo === 'api' && <>
      <Form.Item name="fornitore" label="Fornitore" initialValue="json"><Select aria-label="Fornitore classifica" options={[{ value: 'json', label: 'API JSON generica' }, { value: 'tuttocampo', label: 'TuttoCampo · API autorizzata' }]} /></Form.Item>
      {fornitore === 'tuttocampo' && <Alert type="info" showIcon message="Serve l’accesso API ufficiale di TuttoCampo" description={<>Configura l’endpoint autorizzato del girone oppure un adattatore JSON del servizio. Non è compatibile con il link della pagina o il widget. <a href="https://www.tuttocampo.it/WidgetApi" target="_blank" rel="noopener noreferrer">Servizio API TuttoCampo</a>.</>} style={{ marginBottom: 16 }} />}
      <Form.Item name="categoria" label="Campionato / categoria" rules={[{ required: fornitore === 'tuttocampo' }]}><Input aria-label="Categoria API" maxLength={150} placeholder="Calcio a 11 UISP Modena - Cat. 3" /></Form.Item>
      <Form.Item name="girone" label="Girone" rules={[{ required: fornitore === 'tuttocampo' }]}><Input aria-label="Girone API" maxLength={150} placeholder="B" /></Form.Item>
      <Form.Item name="squadra" label="Squadra da evidenziare" rules={[{ required: fornitore === 'tuttocampo' }]} extra="Nome esatto della squadra come restituito dalla fonte (spazi e punteggiatura non contano). Il server controlla che sia presente."><Input aria-label="Squadra API" maxLength={150} placeholder="RIOLUNATO U.S." /></Form.Item>
      <Form.Item name="url" label="URL HTTPS dell’API" rules={[{ required: true, message: 'Inserisci l’URL dell’API' }, { validator: (_, value: string) => {
        try { const url = new URL(value); if (url.protocol !== 'https:' || /\/WidgetV2\//i.test(url.pathname)) throw new Error(); return Promise.resolve() }
        catch { return Promise.reject(new Error('Inserisci un endpoint API HTTPS, non un widget')) }
      } }]} extra="Endpoint dati del fornitore. Risposta: { righe: [{ squadra, punti, giocate, vinte, pareggiate, perse, golFatti, golSubiti }] }."><Input aria-label="URL HTTPS dell’API" maxLength={2000} /></Form.Item>
      <Form.Item name="apiKey" label="Chiave API (facoltativa)" extra="Conservata sul server. Lascia vuoto per mantenere la chiave salvata; scrivi RIMUOVI per cancellarla."><Input.Password autoComplete="new-password" maxLength={500} /></Form.Item>
      {verifica && <Alert style={{ marginBottom: 16 }} showIcon type={verifica.stato === 'ok' ? 'success' : verifica.stato === 'errore' ? 'error' : 'info'} message={verifica.stato === 'in corso' ? 'Verifica API in corso…' : verifica.stato === 'ok' ? 'API verificata' : 'API non verificata'} description={verifica.testo} />}
      </>}
      <Button type="primary" htmlType="submit" loading={busy}>Salva fonte per {stagione}</Button>
    </Form>}
  </>
}
