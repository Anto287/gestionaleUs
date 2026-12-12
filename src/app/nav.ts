import { loadValue } from '../core/storage/storage'
import { config } from '../config'
import type { ComponentType } from 'react'
import {
  DashboardOutlined,
  TeamOutlined,
  ScheduleOutlined,
  TrophyOutlined,
  AimOutlined,
  CalendarOutlined,
  ClusterOutlined,
  FlagOutlined,
  SolutionOutlined,
  InstagramOutlined,
  LineChartOutlined,
  InboxOutlined,
  ToolOutlined,
  WalletOutlined,
  SwapOutlined,
  FolderOpenOutlined,
  IdcardOutlined,
  SettingOutlined,
  UnorderedListOutlined,
  LockOutlined,
} from '@ant-design/icons'

export interface NavItem {
  to: string
  label: string
  icon: ComponentType
  /** descrizione breve, usata nella dashboard */
  descrizione: string
}

const catalogo: NavItem[] = [
  { to: '/', label: 'Panoramica', icon: DashboardOutlined, descrizione: 'Il colpo d’occhio sulla stagione.' },
  { to: '/rosa', label: 'Rosa', icon: TeamOutlined, descrizione: 'Giocatori e statistiche.' },
  { to: '/allenamenti', label: 'Allenamenti', icon: ScheduleOutlined, descrizione: 'Presenze alle sedute.' },
  { to: '/classifica', label: 'Classifica', icon: TrophyOutlined, descrizione: 'La classifica online del campionato.' },
  { to: '/partite', label: 'Partite', icon: TrophyOutlined, descrizione: 'Risultati, marcatori e cartellini.' },
  { to: '/avversari', label: 'Avversari', icon: AimOutlined, descrizione: 'Le squadre affrontate e come giocano.' },
  { to: '/calendario', label: 'Calendario', icon: CalendarOutlined, descrizione: 'Tutti gli impegni, mese per mese.' },
  { to: '/statistiche', label: 'Statistiche', icon: LineChartOutlined, descrizione: 'Marcatori, assist e andamento.' },
  { to: '/formazione', label: 'Formazione', icon: ClusterOutlined, descrizione: 'Genera titolari e panchina.' },
  { to: '/piazzati', label: 'Calci piazzati', icon: FlagOutlined, descrizione: 'Chi batte e chi va dove sulle palle ferme.' },
  { to: '/distinte', label: 'Distinte', icon: SolutionOutlined, descrizione: 'Genera la distinta per la partita.' },
  { to: '/loghi', label: 'Loghi squadre', icon: TeamOutlined, descrizione: 'Loghi condivisi per grafiche e classifiche.' },
  { to: '/social', label: 'Grafiche IG', icon: InstagramOutlined, descrizione: 'Foto per Instagram dei match.' },
  { to: '/magazzino', label: 'Magazzino', icon: InboxOutlined, descrizione: 'Scorte del bar.' },
  { to: '/manutenzioni-periodiche', label: 'Manutenzioni periodiche', icon: ToolOutlined, descrizione: 'Interventi ricorrenti e prossime scadenze.' },
  { to: '/conti', label: 'Conti', icon: WalletOutlined, descrizione: 'Entrate, uscite e insoluti.' },
  { to: '/incassi', label: 'Incassi per servizio', icon: WalletOutlined, descrizione: 'Pagamenti e consegne per attività e ordini.' },
  { to: '/spese', label: 'Spese condivise', icon: SwapOutlined, descrizione: 'Conti in comune con altre società.' },
  { to: '/liste', label: 'Liste', icon: UnorderedListOutlined, descrizione: 'Liste e campi personalizzati per ogni attività.' },
  { to: '/dati-societa', label: 'Dati società', icon: LockOutlined, descrizione: 'Campi e informazioni riservate della società.' },
  { to: '/documenti', label: 'Documenti', icon: FolderOpenOutlined, descrizione: 'Archivio della società.' },
  { to: '/archivio', label: 'Archivio', icon: IdcardOutlined, descrizione: 'Documenti e foto dei tesserati.' },
  { to: '/impostazioni', label: 'Impostazioni', icon: SettingOutlined, descrizione: 'Stagioni e preferenze.' },
]

// La visibilità nel menu non concede permessi. La panoramica resta sempre disponibile.
export const moduli = catalogo.filter(m => !['/', '/impostazioni'].includes(m.to) && !config.hiddenModules.includes(m.to))
function preferenze(): string[] {
  try {
    const v = JSON.parse(loadValue('__moduli') || '[]')
    return moduli.filter(m => Array.isArray(v) && v.includes(m.to)).map(m => m.to)
  } catch { return [] }
}
export const nascosti = config.modules ? preferenze() : []
export const navItems = catalogo.filter(m => ['/', '/impostazioni'].includes(m.to) || (moduli.includes(m) && !nascosti.includes(m.to)))
