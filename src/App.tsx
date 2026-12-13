import { CalendarDays, ChevronLeft, House, MessageCircle, Shield, Zap, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { HassProvider, useHass } from './ha/HassProvider'
import { loadSettings, saveSettings } from './ha/settings'
import type { Settings } from './ha/types'
import { Home } from './pages/Home'
import { Rooms } from './pages/Rooms'
import { Security } from './pages/Security'
import { Energy } from './pages/Energy'
import { Events } from './pages/Events'
import { SettingsPage } from './pages/SettingsPage'
import { Chat, useChat, useUnread } from './pages/Chat'
import { Calendar } from './pages/Calendar'
import { MediaDetail } from './components/MediaDetail'
import { AlarmSheet, CameraSheet } from './components/Sheets'
import { Greeting } from './components/Greeting'
import { UiProvider } from './ui/UiContext'

type Tab = 'home' | 'calendar' | 'rooms' | 'energy' | 'security' | 'chat' | 'more'

const TABS: [Tab, LucideIcon, string][] = [
  ['home', House, 'Hem'],
  ['calendar', CalendarDays, 'Kalender'],
  ['energy', Zap, 'Energi'],
  ['security', Shield, 'Trygghet'],
  ['chat', MessageCircle, 'Chatt'],
]

function Shell({ settings, onSave }: { settings: Settings; onSave: (s: Settings) => void }) {
  const { status, userName } = useHass()
  const [tab, setTab] = useState<Tab>(status === 'unconfigured' ? 'more' : 'home')
  const [room, setRoom] = useState<string | null>(null)
  const [more, setMore] = useState<'events' | 'settings'>(status === 'unconfigured' ? 'settings' : 'events')
  const { msgs, reload } = useChat()
  const { unread, markRead } = useUnread(msgs, userName)
  const go = (t: Tab) => {
    setTab(t)
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="app">
      {tab === 'home' ? (
        <Greeting status={status} onMore={() => go('more')} />
      ) : (
        <header className="page-head">
          {(tab === 'more' || tab === 'rooms') && (
            <button className="back" onClick={() => go('home')}>
              <ChevronLeft size={20} aria-hidden /> Hem
            </button>
          )}
          <h1>{tab === 'chat' ? 'Familjen' : tab === 'more' ? 'Mer' : tab === 'rooms' ? 'Rum' : TABS.find((t) => t[0] === tab)?.[2]}</h1>
          {tab === 'more' && (
            <div className="segmented" role="tablist">
              <button role="tab" aria-selected={more === 'events'} className={more === 'events' ? 'sel' : ''} onClick={() => setMore('events')}>
                Händelser
              </button>
              <button role="tab" aria-selected={more === 'settings'} className={more === 'settings' ? 'sel' : ''} onClick={() => setMore('settings')}>
                Inställningar
              </button>
            </div>
          )}
        </header>
      )}
      <main>
        {tab === 'home' && (
          <Home
            goEnergy={() => go('energy')}
            goCalendar={() => go('calendar')}
            goRooms={() => {
              setRoom(null)
              go('rooms')
            }}
            openRoom={(id) => {
              setRoom(id)
              go('rooms')
            }}
          />
        )}
        {tab === 'rooms' && <Rooms key={room ?? 'all'} initial={room} />}
        {tab === 'security' && <Security />}
        {tab === 'energy' && <Energy />}
        {tab === 'calendar' && <Calendar />}
        {tab === 'chat' && <Chat msgs={msgs} reload={reload} onSeen={markRead} />}
        {tab === 'more' && more === 'events' && <Events />}
        {tab === 'more' && more === 'settings' && <SettingsPage settings={settings} onSave={onSave} />}
      </main>
      <nav className="tabs" aria-label="Flikar">
        {TABS.map(([id, Icon, label]) => (
          <button key={id} className={tab === id ? 'sel' : ''} onClick={() => go(id)} aria-current={tab === id ? 'page' : undefined}>
            <span className="tab-icon">
              <Icon size={22} strokeWidth={tab === id ? 2.1 : 1.7} aria-hidden />
              {id === 'chat' && unread > 0 && tab !== 'chat' && <span className="badge">{unread > 9 ? '9+' : unread}</span>}
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const save = (s: Settings) => {
    saveSettings(s)
    setSettings(s)
  }
  return (
    <HassProvider settings={settings}>
      <UiProvider
        renderSheet={(kind, id, close) =>
          kind === 'media' ? (
            <MediaDetail entityId={id} onClose={close} />
          ) : kind === 'alarm' ? (
            <AlarmSheet entityId={id} onClose={close} />
          ) : (
            <CameraSheet entityId={id} onClose={close} />
          )
        }
      >
        <Shell settings={settings} onSave={save} />
      </UiProvider>
    </HassProvider>
  )
}
