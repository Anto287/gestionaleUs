import { useEffect, useRef, useState } from 'react'
import { Alert, Modal } from 'antd'
import { CheckOutlined, ClockCircleOutlined, GiftOutlined, InfoCircleOutlined } from '@ant-design/icons'
import { CONFERME_COMPLEANNI } from '../../collections'
import { useData } from '../../data/DataProvider'
import { compleanniDaVedere, giornoCompleanni } from '../../lib/compleanni'
import { formatData } from '../../lib/format'
import type { Giocatore } from '../../types'

export function PromemoriaCompleanni() {
  const { getItems, confermaCompleanno } = useData()
  const [giorno, setGiorno] = useState(giornoCompleanni)
  const [rimandato, setRimandato] = useState<string>()
  const [salvataggio, setSalvataggio] = useState(false)
  const [errore, setErrore] = useState(false)
  const inCorso = useRef(false)
  const compleanni = compleanniDaVedere(
    getItems<Giocatore>('giocatori'),
    giorno,
    getItems<{ id: string }>(CONFERME_COMPLEANNI),
  )

  useEffect(() => {
    const aggiorna = () => {
      if (document.visibilityState === 'visible') setGiorno(giornoCompleanni())
    }
    const timer = window.setInterval(aggiorna, 30_000)
    document.addEventListener('visibilitychange', aggiorna)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', aggiorna)
    }
  }, [])

  async function conferma() {
    if (inCorso.current) return
    inCorso.current = true
    setSalvataggio(true)
    setErrore(false)
    try {
      const esiti = await Promise.allSettled(compleanni.map(({ id }) => confermaCompleanno(id)))
      setErrore(esiti.some(({ status }) => status === 'rejected'))
    } finally {
      inCorso.current = false
      setSalvataggio(false)
    }
  }

  return (
    <Modal
      className="compleanni-dialog"
      title={
        <span className="compleanni-intestazione">
          <span className="compleanni-fregio" aria-hidden><GiftOutlined /></span>
          <span>Promemoria compleanni</span>
        </span>
      }
      width={430}
      centered
      open={compleanni.length > 0 && rimandato !== giorno}
      okText="Ho visto"
      cancelText="Al prossimo accesso"
      okButtonProps={{ icon: <CheckOutlined /> }}
      onOk={conferma}
      onCancel={() => {
        if (inCorso.current) return
        setErrore(false)
        setRimandato(giorno)
      }}
      confirmLoading={salvataggio}
      cancelButtonProps={{
        disabled: salvataggio,
        icon: <ClockCircleOutlined />,
      }}
      closable={false}
      maskClosable={false}
    >
      <ul className="compleanni-elenco">{compleanni.map(({ id, nome, data }) => (
        <li key={id} className="compleanni-riga">
          <span className="compleanni-nome">{nome}</span>
          <time dateTime={data} className={data === giorno ? 'compleanni-oggi' : 'compleanni-data'}>
            {data === giorno ? 'Oggi' : formatData(data)}
          </time>
        </li>
      ))}</ul>
      <p className="compleanni-nota">
        <InfoCircleOutlined aria-hidden />
        <span>La conferma chiude l’avviso per tutta la dirigenza.</span>
      </p>
      {errore && <Alert type="error" showIcon message="Alcune conferme non sono state salvate. Riprova." />}
    </Modal>
  )
}
