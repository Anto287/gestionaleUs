import { Button, Card, Checkbox, Space } from 'antd'
import { useState } from 'react'
import { moduli, nascosti } from '../../app/nav'
import { saveValue, loadValue } from '../../core/storage/storage'

export function Moduli() {
  const [hidden, setHidden] = useState(nascosti)
  const [error,setError] = useState(false)
  return <Card title="Menu su questo dispositivo">
    <p>Seleziona le sezioni da mostrare. I permessi restano invariati.</p>
    <Space direction="vertical">
      {moduli.map(m => <Checkbox key={m.to} checked={!hidden.includes(m.to)}
        onChange={e => setHidden(e.target.checked ? hidden.filter(k => k !== m.to) : [...hidden,m.to])}>
        {m.label}
      </Checkbox>)}
      <Button onClick={() => {
        const value = JSON.stringify(hidden)
        saveValue('__moduli',value)
        if (loadValue('__moduli') !== value) setError(true)
        else window.location.reload()
      }}>Salva menu</Button>
      {error && <span role="alert">Preferenze non salvate</span>}
    </Space>
  </Card>
}
