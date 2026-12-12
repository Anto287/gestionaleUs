import '@ant-design/v5-patch-for-react-19'
import 'antd/dist/reset.css'
import '../src/styles/global.css'
import { createRoot } from 'react-dom/client'
import { App, Card, Col, Form, Row } from 'antd'
import { WalletOutlined, TeamOutlined } from '@ant-design/icons'
import { TemaProvider } from '../src/theme/TemaProvider'
import { PageHeader } from '../src/shared/ui/PageHeader'
import { StatCard } from '../src/shared/ui/StatCard'
import { CampoEuro } from '../src/shared/ui/CampoEuro'
import { DataPicker } from '../src/shared/ui/DataPicker'
import { ElencoCompatto } from '../src/shared/ui/ElencoCompatto'
import { FiltriDrawer, FiltroCampo } from '../src/shared/ui/FiltriDrawer'

createRoot(document.getElementById('root')!).render(
  <TemaProvider><App><div className="app-content"><main className="app-container">
    <PageHeader titolo="Catalogo componenti" sottotitolo="Esempi locali con dati fittizi"
      azioni={<FiltriDrawer count={0} onReset={() => {}}>
        <FiltroCampo label="Data"><DataPicker /></FiltroCampo>
      </FiltriDrawer>} />
    <Row gutter={[16, 16]}>
      <Col xs={24} sm={12}><StatCard icona={<TeamOutlined />} titolo="Presenze" valore={18} /></Col>
      <Col xs={24} sm={12}><StatCard icona={<WalletOutlined />} titolo="Saldo da verificare a fine stagione" valore="1.250,00 €" /></Col>
      <Col span={24}><Card title="Campi del modulo"><Form layout="vertical">
        <Form.Item label="Data"><DataPicker /></Form.Item>
        <Form.Item label="Importo in euro"><CampoEuro /></Form.Item>
      </Form></Card></Col>
      <Col span={24}><ElencoCompatto titolo="Attività" voci={['Allenamento', 'Verifica del materiale per la prossima trasferta']} /></Col>
    </Row>
  </main></div></App></TemaProvider>,
)
