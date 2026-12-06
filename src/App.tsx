import { DoorOpen, Ellipsis, House, MessageCircle, Zap, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { HassProvider, useHass } from './ha/HassProvider'
import { loadSettings, saveSettings } from './ha/settings'
import type { Settings } from './ha/types'
import { Home } from './pages/Home'
import { Rooms } from './pages/Rooms'
import { Energy } from './pages/Energy'
import { Events } from './pages/Events'
import { SettingsPage } from './pages/SettingsPage'
import { Chat, useChat, useUnread } from './pages/Chat'
import { MediaDetail } from './components/MediaDetail'
import { AlarmSheet, CameraSheet } from './components/Sheets'
import { Greeting } from './components/Greeting'
import { UiProvider } from './ui/UiContext'

type Tab = 'home' | 'rooms' | 'energy' | 'chat' | 'more'

const TABS: [Tab, LucideIcon, string][] = [
  ['home', House, 'Hem'],
  ['rooms', DoorOpen, 'Rum'],
  ['energy', Zap, 'Energi'],
  ['chat', MessageCircle, 'Chatt'],
  ['more', Ellipsis, 'Mer'],
]

function Shell({ settings, onSave }: { settings: Settings; onSave: (s: Settings) => void }) {
  const { status, userName } = useHass()
  const [tab, setTab] = useState<Tab>(status === 'unconfigured' ? 'more' : 'home')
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
        <Greeting status={status} />
      ) : (
        <header className="page-head">
          <h1>{tab === 'chat' ? 'Familjen' : tab === 'more' ? 'Mer' : TABS.find((t) => t[0] === tab)?.[2]}</h1>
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
        {tab === 'home' && <Home goEnergy={() => go('energy')} />}
        {tab === 'rooms' && <Rooms />}
        {tab === 'energy' && <Energy />}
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
