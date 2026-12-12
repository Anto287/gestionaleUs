import { logoUrl } from '../../club.ts'
import { useState } from 'react'
import { Button, Card, Form, Input, Typography, Alert } from 'antd'
import { config } from '../../config'
import { useAuth } from '../../core/auth/AuthContext'
import { seasonsConfigCache } from '../../core/api/driveStore'

const { Title, Text } = Typography

/** Schermata di accesso: la password è la chiave del Drive. */
export function Gate() {
  const { sblocca } = useAuth()
  const [errore, setErrore] = useState<'password' | 'salvataggio' | null>(null)
  const [verifica, setVerifica] = useState(false)

  async function onFinish({ password }: { password: string }) {
    setVerifica(true)
    setErrore(null)
    try {
      const esito = await sblocca(password)
      if (esito !== 'ok') setErrore(esito)
    } finally {
      setVerifica(false)
    }
  }

  return (
    <div className="gate">
      <Card className="gate-card" variant="borderless">
        <div className="gate-bar" />
        <img className="gate-logo" src={logoUrl} alt={config.clubName} />
        <Title level={3} className="gate-title">
          Gestionale
        </Title>
        <Text type="secondary" className="gate-sub">
          Accesso riservato alla società
        </Text>

        <Form layout="vertical" onFinish={onFinish} requiredMark={false} style={{ marginTop: 20 }}>
          <Form.Item
            label="Password"
            name="password"
            rules={[{ required: true, message: 'Inserisci la password' }]}
          >
            <Input.Password
              autoFocus
              size="large"
              placeholder="••••••••"
              onChange={() => setErrore(null)}
            />
          </Form.Item>

          {errore && (
            <Alert
              type="error"
              message={errore === 'salvataggio' ? 'Il browser non riesce a salvare l’accesso.' : 'Password errata. Riprova.'}
              description={errore === 'salvataggio' ? 'Consenti il salvataggio dei dati del sito nelle impostazioni del browser, poi riprova.' : undefined}
              showIcon
              style={{ marginBottom: 16 }}
            />
          )}

          <Button type="primary" htmlType="submit" size="large" block loading={verifica}>
            Entra
          </Button>
        </Form>
        {config.drive.url && <Button block type="link" href="#/tesserati">Area tesserati</Button>}
      </Card>
      <Text type="secondary" className="gate-foot">
        {/* il Gate sta fuori dal SeasonProvider: si usa l'ultima stagione attiva nota */}
        Stagione {seasonsConfigCache()?.attiva || config.season}
      </Text>
    </div>
  )
}
