import { ArrowUp, MessageCircle } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useHass } from '../ha/HassProvider'
import type { ChatMessage } from '../ha/types'

const QUICK = ['Jag är på väg hem 🚗', 'Middagen är klar 🍽️', 'Kan någon handla? 🛒', 'Sover över hos kompis', 'Tack! ❤️']
const READ_KEY = 'hemkoll.chat.read'

const time = (t?: number) => (t ? new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }) : '')
function dayLabel(t?: number) {
  if (!t) return ''
  const d = new Date(t)
  const today = new Date()
  const y = new Date()
  y.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Idag'
  if (d.toDateString() === y.toDateString()) return 'Igår'
  const s = d.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })
  return s[0].toUpperCase() + s.slice(1)
}
const isSystem = (m: ChatMessage) => /^(hemkoll|hemmet|home assistant)$/i.test(m.from)

/** Hämtar chatten och laddar om när listan i HA ändras. Delas av fliken (olästa) och sidan. */
export function useChat() {
  const { chatEntity, entities, getChat, status } = useHass()
  const [msgs, setMsgs] = useState<ChatMessage[]>([])
  const marker = chatEntity ? `${entities[chatEntity]?.state}|${entities[chatEntity]?.last_updated}` : ''
  const load = useCallback(() => {
    getChat()
      .then(setMsgs)
      .catch(() => undefined)
  }, [getChat])
  useEffect(() => {
    if ((status !== 'connected' && status !== 'demo') || !chatEntity) return
    load()
  }, [load, status, chatEntity, marker])
  // Reserv om en ändring missas
  useEffect(() => {
    const t = setInterval(load, 60_000)
    return () => clearInterval(t)
  }, [load])
  return { msgs, reload: load }
}

/** Antal olästa meddelanden från andra, för siffran på fliken. */
export function useUnread(msgs: ChatMessage[], userName: string) {
  const [read, setRead] = useState(() => {
    try {
      return Number(localStorage.getItem(READ_KEY) ?? 0)
    } catch {
      return 0
    }
  })
  const unread = msgs.filter((m) => m.t && m.t > read && m.from !== userName).length
  const markRead = useCallback(() => {
    const now = Date.now()
    setRead(now)
    try {
      localStorage.setItem(READ_KEY, String(now))
    } catch {
      /* privat läge */
    }
  }, [])
  return { unread, markRead }
}

export function Chat({ msgs, reload, onSeen }: { msgs: ChatMessage[]; reload: () => void; onSeen: () => void }) {
  const { chatEntity, sendChat, userName, status, baseUrl } = useHass()
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  // Visa senaste och markera som läst
  useLayoutEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
    onSeen()
  }, [msgs.length, onSeen])

  const send = async (t: string) => {
    const v = t.trim()
    if (!v || sending) return
    setSending(true)
    setError('')
    try {
      await sendChat(v)
      setText('')
      reload()
    } catch {
      setError('Meddelandet kunde inte skickas. Kontrollera anslutningen och försök igen.')
    } finally {
      setSending(false)
    }
  }

  if (!chatEntity && status === 'connected')
    return (
      <div className="stack">
        <section className="card chat-setup">
          <span className="chip-icon blue">
            <MessageCircle size={18} strokeWidth={2.2} aria-hidden />
          </span>
          <div>
            <strong>Starta familjechatten</strong>
            <p className="muted small">
              Chatten sparas i Home Assistant, så alla som har Hemkoll ser samma meddelanden. Skapa en lista en gång:
            </p>
            <ol className="small muted setup-steps">
              <li>Inställningar → Enheter och tjänster → Lägg till integration</li>
              <li>Välj Lokal att-göra-lista och döp den till Hemkoll chatt</li>
              <li>Ladda om Hemkoll</li>
            </ol>
            {baseUrl && (
              <a className="btn small primary" href={`${baseUrl}/config/integrations/dashboard`} target="_blank" rel="noreferrer">
                Öppna Home Assistant
              </a>
            )}
          </div>
        </section>
      </div>
    )

  // Gruppera per dag, och slå ihop meddelanden i följd från samma person
  let lastDay = ''
  return (
    <div className="chat">
      <div className="chat-list" aria-live="polite">
        {msgs.length === 0 && <p className="empty center">Inga meddelanden än. Skriv något till familjen.</p>}
        {msgs.map((m, i) => {
          const day = dayLabel(m.t)
          const showDay = day && day !== lastDay
          if (day) lastDay = day
          const prev = msgs[i - 1]
          const next = msgs[i + 1]
          const mine = m.from === userName
          const first = !prev || prev.from !== m.from || showDay
          const last = !next || next.from !== m.from || (next.t && m.t && dayLabel(next.t) !== day)
          return (
            <div key={m.uid}>
              {showDay && <div className="chat-day">{day}</div>}
              {isSystem(m) ? (
                <div className="chat-system">
                  {m.text}
                  {m.t && <span> {time(m.t)}</span>}
                </div>
              ) : (
                <div className={`bubble-row ${mine ? 'mine' : ''} ${last ? 'last' : ''}`}>
                  {!mine && <span className={`chat-avatar ${last ? '' : 'ghost'}`}>{last ? m.from.slice(0, 1) : ''}</span>}
                  <div className="bubble-col">
                    {first && !mine && <span className="chat-from">{m.from}</span>}
                    <div className={`bubble ${mine ? 'mine' : ''}`}>{m.text}</div>
                    {last && <span className="chat-time">{time(m.t)}</span>}
                  </div>
                </div>
              )}
            </div>
          )
        })}
        <div ref={endRef} className="chat-end" />
      </div>

      <div className="composer-wrap">
        {error && <p className="error small">{error}</p>}
        <div className="quick" role="list">
          {QUICK.map((q) => (
            <button key={q} className="chip" role="listitem" onClick={() => send(q)} disabled={sending}>
              {q}
            </button>
          ))}
        </div>
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault()
            send(text)
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Skriv till familjen" aria-label="Meddelande" enterKeyHint="send" />
          <button type="submit" className="send" disabled={!text.trim() || sending} aria-label="Skicka">
            <ArrowUp size={20} strokeWidth={2.6} />
          </button>
        </form>
      </div>
    </div>
  )
}
