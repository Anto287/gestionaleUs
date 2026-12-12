import { lazy, Suspense } from 'react'
import { useLocation } from 'react-router-dom'
import { config } from '../config'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from '../core/auth/AuthContext'
import { SeasonProvider } from '../season/SeasonContext'
import { Gate } from '../shared/ui/Gate'
import { Layout } from './Layout'
import { ManagementProvider } from '../management/ManagementContext'
const DatiSocieta = lazy(() => import('../features/datiSocieta/DatiSocieta').then((m) => ({ default: m.DatiSocieta })))
const Liste = lazy(() => import('../features/liste/Liste').then((m) => ({ default: m.Liste })))
const Loghi = lazy(() => import('../features/loghi/Loghi').then((m) => ({ default: m.Loghi })))
const Classifica = lazy(() => import('../features/classifica/Classifica').then((m) => ({ default: m.Classifica })))
const Management = lazy(() => import('../features/management/Management').then((m) => ({ default: m.Management })))
const Dashboard = lazy(() =>
  import('../features/dashboard/Dashboard').then((m) => ({ default: m.Dashboard })),
)

/**
 * Le pagine, inclusa la Panoramica, si scaricano
 * quando ci si entra (poi il service worker se le tiene). Così al login
 * il telefono non tira giù anche Recharts, Konva, jsPDF e compagnia, che
 * servono in tre pagine su sedici. Il segnaposto durante il caricamento lo
 * mette il Layout, intorno all'Outlet.
 */
const Rosa = lazy(() =>
  import('../features/rosa/Rosa').then((m) => ({ default: m.Rosa })),
)
const GiocatoreDettaglio = lazy(() =>
  import('../features/rosa/GiocatoreDettaglio').then((m) => ({
    default: m.GiocatoreDettaglio,
  })),
)
const Allenamenti = lazy(() =>
  import('../features/allenamenti/Allenamenti').then((m) => ({ default: m.Allenamenti })),
)
const Partite = lazy(() =>
  import('../features/partite/Partite').then((m) => ({ default: m.Partite })),
)
const PartitaDettaglio = lazy(() =>
  import('../features/partite/PartitaDettaglio').then((m) => ({
    default: m.PartitaDettaglio,
  })),
)
const Avversari = lazy(() =>
  import('../features/avversari/Avversari').then((m) => ({ default: m.Avversari })),
)
const AvversarioDettaglio = lazy(() =>
  import('../features/avversari/AvversarioDettaglio').then((m) => ({
    default: m.AvversarioDettaglio,
  })),
)
const Formazione = lazy(() =>
  import('../features/formazione/Formazione').then((m) => ({ default: m.Formazione })),
)
const Piazzati = lazy(() =>
  import('../features/piazzati/Piazzati').then((m) => ({ default: m.Piazzati })),
)
const Calendario = lazy(() =>
  import('../features/calendario/Calendario').then((m) => ({ default: m.Calendario })),
)
const Statistiche = lazy(() =>
  import('../features/statistiche/Statistiche').then((m) => ({ default: m.Statistiche })),
)
const Distinte = lazy(() =>
  import('../features/distinte/Distinte').then((m) => ({ default: m.Distinte })),
)
const Social = lazy(() =>
  import('../features/social/Social').then((m) => ({ default: m.Social })),
)
const ManutenzioniPeriodiche = lazy(() =>
  import('../features/manutenzioniPeriodiche/ManutenzioniPeriodiche').then((m) => ({ default: m.ManutenzioniPeriodiche })),
)
const Magazzino = lazy(() =>
  import('../features/magazzino/Magazzino').then((m) => ({ default: m.Magazzino })),
)
const Conti = lazy(() =>
  import('../features/conti/Conti').then((m) => ({ default: m.Conti })),
)
const IncassiServizi = lazy(() => import('../features/incassiServizi/IncassiServizi').then((m) => ({ default: m.IncassiServizi })))
const Spese = lazy(() =>
  import('../features/spese/Spese').then((m) => ({ default: m.Spese })),
)
const Documenti = lazy(() =>
  import('../features/documenti/Documenti').then((m) => ({ default: m.Documenti })),
)
const Archivio = lazy(() =>
  import('../features/archivio/Archivio').then((m) => ({ default: m.Archivio })),
)
const Impostazioni = lazy(() =>
  import('../features/impostazioni/Impostazioni').then((m) => ({ default: m.Impostazioni })),
)

const AreaTesserati = lazy(() => import('../features/tesserati/AreaTesserati'))
function App() {
  const { sbloccato } = useAuth()
  const { pathname } = useLocation()
  if ((config.drive.url || config.demo) && pathname === '/tesserati') return <Suspense fallback={null}><AreaTesserati /></Suspense>

  if (!sbloccato) return <Gate />

  return (
    <ManagementProvider>
      <SeasonProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/rosa" element={<Rosa />} />
            <Route path="/rosa/:id" element={<GiocatoreDettaglio />} />
            <Route path="/loghi" element={<Loghi />} />
            <Route path="/classifica" element={<Classifica />} />
            <Route path="/allenamenti" element={<Allenamenti />} />
            <Route path="/partite" element={<Partite />} />
            <Route path="/partite/:id" element={<PartitaDettaglio />} />
            <Route path="/avversari" element={<Avversari />} />
            <Route path="/avversari/:id" element={<AvversarioDettaglio />} />
            <Route path="/formazione" element={<Formazione />} />
            <Route path="/piazzati" element={<Piazzati />} />
            <Route path="/calendario" element={<Calendario />} />
            <Route path="/statistiche" element={<Statistiche />} />
            <Route path="/distinte" element={<Distinte />} />
            <Route path="/social" element={<Social />} />
            <Route path="/manutenzioni-periodiche" element={<ManutenzioniPeriodiche />} />
            <Route path="/magazzino" element={<Magazzino />} />
            <Route path="/conti" element={<Conti />} />
            <Route path="/incassi" element={<IncassiServizi />} />
            <Route path="/incassi/:servizioId" element={<IncassiServizi />} />
            <Route path="/spese" element={<Spese />} />
            <Route path="/dati-societa" element={<DatiSocieta />} />
            <Route path="/liste" element={<Liste />} />
            <Route path="/liste/:id" element={<Liste />} />
            <Route path="/documenti" element={<Documenti />} />
            <Route path="/archivio" element={<Archivio />} />
            <Route path="/management" element={<Management />} />
            <Route path="/impostazioni" element={<Impostazioni />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </SeasonProvider>
    </ManagementProvider>
  )
}

export default App
