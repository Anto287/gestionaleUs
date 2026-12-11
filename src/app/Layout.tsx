import { lazy, createElement, Suspense, useLayoutEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Layout as AntLayout,
  Menu,
  Button,
  Drawer,
  Grid,
  Typography,
} from 'antd'
import {
  LogoutOutlined,
  SafetyOutlined,
  MenuOutlined,
  MoonOutlined,
  SunOutlined,
} from '@ant-design/icons'
import { config } from '../config'
import { navItems } from './nav'
import { useManagement } from '../management/useManagement'
import { useAuth } from '../core/auth/AuthContext'
import { useSeason } from '../season/SeasonContext'
import { useTema } from '../theme/TemaProvider'
import { DataProvider, DataFeedback } from '../data/DataProvider'
import { ArchivioProvider } from '../data/ArchivioProvider'
import { PalloneSpinner } from '../shared/ui/PalloneSpinner'
import { PromemoriaCompleanni } from '../shared/ui/PromemoriaCompleanni'
import { PromemoriaTessereProvider } from '../shared/ui/PromemoriaTessere'

const { Sider, Header, Content } = AntLayout
const { Text } = Typography

const Strumenti = lazy(() => import('../features/strumenti/Strumenti'))

/** Segnaposto mentre si scarica il pezzo della pagina (vedi le lazy in App.tsx). */
function PaginaInArrivo() {
  return (
    <div className="pagina-in-arrivo">
      <PalloneSpinner />
    </div>
  )
}

function Brand() {
  const { logoClick } = useManagement()
  const { attiva } = useSeason()
  return (
    <div className="brand">
      <img
        className="brand-logo"
        onClick={logoClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); logoClick() } }}
        src={config.logo}
        alt={config.clubName}
      />
      <div className="brand-copy"><strong>{config.clubName}</strong><Text className="brand-season">Stagione {attiva}</Text></div>
    </div>
  )
}

export function Layout() {
  const { attiva } = useSeason()
  return (
    <PromemoriaTessereProvider>
      <DataProvider key={attiva}><LayoutPronto /></DataProvider>
    </PromemoriaTessereProvider>
  )
}

function LayoutPronto() {
  const { esci } = useAuth()
  const { sbloccato: admin, logoClick, chiudi } = useManagement()
  const navigation = admin ? [navItems[0], { to: '/management', label: 'Management', icon: SafetyOutlined, descrizione: 'Dispositivi e attività' }, ...navItems.slice(1)] : navItems
  const { tema, alterna } = useTema()
  const navigate = useNavigate()
  const location = useLocation()

  // Ogni nuova pagina parte dall'alto, anche se la precedente era scorsa.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    document.querySelector('.app-content')?.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [location.pathname])
  const screens = Grid.useBreakpoint()
  const [drawer, setDrawer] = useState(false)

  const isDesktop = screens.lg
  const sezione = navigation.find((n) => n.to !== '/' && (location.pathname === n.to || location.pathname.startsWith(n.to + '/'))) ?? navItems[0]

  const menu = (
    <Menu
      mode="inline"
      selectedKeys={[sezione.to]}
      items={[
        ...navigation.filter((item) => ['/', '/management'].includes(item.to)).map((item) => ({ key: item.to, icon: createElement(item.icon), label: item.label })),
        ...[
          { label: 'Squadra', paths: ['/rosa', '/allenamenti'] },
          { label: 'Campionato', paths: ['/classifica', '/partite', '/avversari', '/calendario', '/statistiche'] },
          { label: 'Preparazione', paths: ['/formazione', '/piazzati', '/distinte'] },
          { label: 'Comunicazione', paths: ['/loghi', '/social'] },
          { label: 'Società', paths: ['/magazzino', '/manutenzioni-periodiche', '/conti', '/incassi', '/spese', '/liste', '/dati-societa', '/documenti', '/archivio', '/impostazioni'] },
        ].map((group) => ({ type: 'group' as const, label: group.label, children: group.paths.flatMap((path) => {
          const item = navigation.find((n) => n.to === path)
          return item ? [{ key: item.to, icon: createElement(item.icon), label: item.label }] : []
        }) })),
      ]}
      onClick={({ key }) => {
        navigate(key)
        setDrawer(false)
      }}
      style={{ border: 'none' }}
    />
  )

  const sidebarContent = (
    <div className="sidebar-inner">
      <Brand />
      <div className="sidebar-nav">{menu}</div>
      <div className="sidebar-foot">
        <Button
          block
          icon={tema === 'scuro' ? <SunOutlined /> : <MoonOutlined />}
          onClick={alterna}
          style={{ marginBottom: 8 }}
        >
          {tema === 'scuro' ? 'Tema chiaro' : 'Tema scuro'}
        </Button>
        <Button block icon={<LogoutOutlined />} onClick={() => { chiudi(); void esci() }}>
          Esci
        </Button>
      </div>
    </div>
  )

  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      {isDesktop ? (
        <Sider theme="light" width={252} className="app-sider">
          {sidebarContent}
        </Sider>
      ) : (
        <Drawer
          title="Navigazione"
          placement="left"
          open={drawer}
          onClose={() => setDrawer(false)}
          width={252}
          // stesso colore della sidebar (in scuro l'elevated di antd stona)
          styles={{
            body: { padding: 0 },
            content: { background: 'var(--cartoncino)' },
          }}
          className="app-drawer"
        >
          {sidebarContent}
        </Drawer>
      )}

      <AntLayout>
        {!isDesktop && (
          <Header className="app-topbar">
            <Button
              type="text"
              icon={<MenuOutlined />}
              aria-label="Apri menu"
              onClick={() => setDrawer(true)}
            />
            <img
              className="topbar-logo"
              onClick={logoClick}
              role="button"
              tabIndex={0}
              aria-label={config.clubName}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); logoClick() } }}
              src={config.logo}
              alt=""
            />
            <span className="topbar-title">
              {sezione.label}
            </span>
            <Button
              type="text"
              style={{ marginLeft: 'auto' }}
              icon={tema === 'scuro' ? <SunOutlined /> : <MoonOutlined />}
              onClick={alterna}
              aria-label={
                tema === 'scuro'
                  ? 'Passa al tema chiaro'
                  : 'Passa al tema scuro'
              }
            />
          </Header>
        )}
        <Content className="app-content">
          <DataFeedback />
          <PromemoriaCompleanni />
            <ArchivioProvider
              attivo={
                location.pathname === '/archivio' ||
                location.pathname === '/rosa' ||
                location.pathname.startsWith('/rosa/')
              }
            >
              <div className="app-container">
                {config.search && <Suspense fallback={null}><Strumenti /></Suspense>}
                <Suspense fallback={<PaginaInArrivo />}>
                  <Outlet />
                </Suspense>
              </div>
            </ArchivioProvider>

        </Content>
      </AntLayout>
    </AntLayout>
  )
}
