import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@ant-design/v5-patch-for-react-19'
import { App as AntApp } from 'antd'
import dayjs from 'dayjs'
import 'dayjs/locale/it'
import 'antd/dist/reset.css'

dayjs.locale('it')
import './lib/installazione'
import './pwa'
import { AuthProvider } from './core/auth/AuthContext'
import { TemaProvider } from './theme/TemaProvider'
import './styles/global.css'
import './styles/natale.css'
import './shared/ui/lista-sezione.css'
import App from './app/App.tsx'
import { avviaScrollPopup } from './lib/scrollPopup'
import { avviaSenzaAutofill } from './lib/senzaAutofill'

// Date locali inclusive, anche se la pagina resta aperta a mezzanotte.
function aggiornaNatale() {
  const oggi = new Date()
  const mese = oggi.getMonth()
  const giorno = oggi.getDate()
  document.documentElement.classList.toggle(
    'natale',
    (mese === 11 && giorno >= 8) || (mese === 0 && giorno <= 6),
  )
  const domani = new Date(oggi.getFullYear(), mese, giorno + 1)
  window.setTimeout(aggiornaNatale, domani.getTime() - oggi.getTime())
}

aggiornaNatale()

avviaSenzaAutofill()
avviaScrollPopup()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TemaProvider>
      <AntApp message={{ duration: 8, maxCount: 3 }}>
        <HashRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </HashRouter>
      </AntApp>
    </TemaProvider>
  </StrictMode>,
)
