import { Car, Check, MapPin, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sheet } from '../components/Sheets'
import {
  calendarList,
  eventKey,
  familyNames,
  isSport,
  schoolList,
  startMs,
  useEvents,
  useSkjuts,
  useTodo,
  whoFor,
  ymd,
  type CalInfo,
} from '../ha/calendar'
import { useHass } from '../ha/HassProvider'
import type { CalEvent } from '../ha/types'
import { hhmm } from '../ha/usePrices'
import { useUi } from '../ui/UiContext'

const HIDDEN_KEY = 'hemkoll.cal.hidden'
const DAYS = 7

function dayTitle(d: Date) {
  const today = new Date()
  const diff = Math.round((new Date(ymd(d)).getTime() - new Date(ymd(today)).getTime()) / 86400_000)
  if (diff === 0) return 'Idag'
  if (diff === 1) return 'Imorgon'
  const s = d.toLocaleDateString('sv-SE', { weekday: 'long' })
  return s[0].toUpperCase() + s.slice(1)
}
const dateSub = (d: Date) => d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })
const dueLabel = (due?: string) => {
  if (!due) return ''
  const d = new Date(due.length === 10 ? `${due}T00:00` : due)
  const diff = Math.round((new Date(ymd(d)).getTime() - new Date(ymd(new Date())).getTime()) / 86400_000)
  if (diff < 0) return 'Försenad'
  if (diff === 0) return 'Idag'
  if (diff === 1) return 'Imorgon'
  return d.toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function Calendar() {
  const { entities, status, updateTodo } = useHass()
  const { toast } = useUi()
  const cals = calendarList(entities)
  const { events, loaded, reload } = useEvents(DAYS)
  const skjuts = useSkjuts()
  const school = schoolList(entities)
  const { items: tasks, reload: reloadTasks } = useTodo(school)
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
    } catch {
      return []
    }
  })
  const [adding, setAdding] = useState(false)
  const [pick, setPick] = useState<CalEvent | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden))
    } catch {
      /* privat läge */
    }
  }, [hidden])

  const calOf = (id: string) => cals.find((c) => c.id === id)
  const shown = events.filter((e) => !hidden.includes(e.calendar))

  if (!cals.length && status === 'connected')
    return (
      <section className="card">
        <h2>Inga kalendrar än</h2>
        <p className="muted">
          Lägg till familjekalendern i Home Assistant med integrationen CalDAV (iCloud) och lagkalendrarna med Remote Calendar. Då
          syns de här för hela familjen.
        </p>
      </section>
    )

  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() + i)
    return d
  })

  return (
    <div className="stack">
      <div className="cal-bar">
        <div className="cal-filters" role="list" aria-label="Kalendrar">
          {cals.map((c) => {
            const off = hidden.includes(c.id)
            return (
              <button
                key={c.id}
                role="listitem"
                className={`cal-filter ${off ? 'off' : ''}`}
                aria-pressed={!off}
                onClick={() => setHidden((h) => (off ? h.filter((x) => x !== c.id) : [...h, c.id]))}
              >
                <i style={{ background: c.color }} />
                {c.name}
              </button>
            )
          })}
        </div>
        {cals.some((c) => c.writable) && (
          <button className="btn small primary" onClick={() => setAdding(true)}>
            <Plus size={16} strokeWidth={2.4} aria-hidden /> Händelse
          </button>
        )}
      </div>

      {school && tasks.length > 0 && (
        <section className="card">
          <h2>Skolan</h2>
          <ul className="tasks">
            {tasks
              .slice()
              .sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9'))
              .map((t) => {
                const label = dueLabel(t.due)
                return (
                  <li key={t.uid}>
                    <button
                      className="task-check"
                      aria-label={`Klar: ${t.summary}`}
                      onClick={async () => {
                        await updateTodo(school, t.uid, { status: 'completed' })
                        toast(`${t.summary} bockad`)
                        reloadTasks()
                      }}
                    >
                      <Check size={14} strokeWidth={3} aria-hidden />
                    </button>
                    <div className="task-text">
                      <span className="task-title">{t.summary}</span>
                      {t.description && <span className="muted small">{t.description}</span>}
                    </div>
                    {label && <span className={`task-due ${label === 'Idag' || label === 'Imorgon' || label === 'Försenad' ? 'soon' : ''}`}>{label}</span>}
                  </li>
                )
              })}
          </ul>
        </section>
      )}

      {!loaded && <p className="empty">Hämtar kalendrarna…</p>}

      {loaded &&
        days.map((d) => {
          const key = ymd(d)
          const list = shown
            .filter((e) => (e.allDay ? e.start <= key && (e.end ? e.end > key : e.start === key) : ymd(new Date(e.start)) === key))
            .sort((a, b) => (a.allDay ? -1 : b.allDay ? 1 : startMs(a) - startMs(b)))
          return (
            <section key={key} className="cal-day">
              <h3>
                {dayTitle(d)} <span>{dateSub(d)}</span>
              </h3>
              {list.length === 0 ? (
                <p className="cal-empty">Inget inplanerat</p>
              ) : (
                <ul className="cal-events">
                  {list.map((e) => {
                    const cal = calOf(e.calendar)
                    const sport = skjuts.enabled && !e.allDay && isSport(e, cal) && startMs(e) > Date.now() - 3600_000
                    const driver = sport ? skjuts.who(e) : undefined
                    const person = whoFor(e)
                    return (
                      <li key={eventKey(e)} className="cal-event">
                        <span className="cal-time">
                          {e.allDay ? (
                            'Heldag'
                          ) : (
                            <>
                              {hhmm(e.start)}
                              {e.end && <small>{hhmm(e.end)}</small>}
                            </>
                          )}
                        </span>
                        <span className="cal-stripe" style={{ background: cal?.color ?? '#888' }} />
                        <div className="cal-body">
                          <span className="cal-title">{e.summary}</span>
                          <span className="cal-meta">
                            {cal && <span>{cal.name}</span>}
                            {person && <span>Gäller {person}</span>}
                            {e.location && (
                              <span className="cal-loc">
                                <MapPin size={12} aria-hidden /> {e.location}
                              </span>
                            )}
                          </span>
                          {sport && (
                            <button className={`skjuts ${driver ? 'set' : 'missing'}`} onClick={() => setPick(e)}>
                              <Car size={14} aria-hidden /> {driver ? `${driver} skjutsar` : 'Vem skjutsar?'}
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )
        })}

      {adding && (
        <AddEvent
          cals={cals.filter((c) => c.writable)}
          onClose={() => setAdding(false)}
          onDone={(title) => {
            setAdding(false)
            toast(`${title} inlagd`)
            reload()
          }}
        />
      )}
      {pick && (
        <PickDriver
          ev={pick}
          current={skjuts.who(pick)}
          onClose={() => setPick(null)}
          onPick={async (p) => {
            setPick(null)
            await skjuts.set(pick, p)
            toast(p ? `${p} skjutsar` : 'Ingen vald')
          }}
        />
      )}
    </div>
  )
}

function PickDriver({ ev, current, onClose, onPick }: { ev: CalEvent; current?: string; onClose: () => void; onPick: (p: string | null) => void }) {
  const { entities } = useHass()
  const names = familyNames(entities)
  return (
    <Sheet title="Vem skjutsar?" sub={`${ev.summary}, ${hhmm(ev.start)}`} onClose={onClose}>
      <div className="rooms-pick">
        {[...names, 'Samåker', 'Åker själv'].map((n) => (
          <button key={n} className={`pick ${current === n ? 'on' : ''}`} onClick={() => onPick(n)}>
            {n}
          </button>
        ))}
        {current && (
          <button className="pick" onClick={() => onPick(null)}>
            Ingen än
          </button>
        )}
      </div>
    </Sheet>
  )
}

function AddEvent({ cals, onClose, onDone }: { cals: CalInfo[]; onClose: () => void; onDone: (title: string) => void }) {
  const { entities, createEvent } = useHass()
  const names = familyNames(entities)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(ymd(new Date()))
  const [allDay, setAllDay] = useState(false)
  const [from, setFrom] = useState('18:00')
  const [to, setTo] = useState('19:00')
  const [cal, setCal] = useState(cals[0]?.id ?? '')
  const [who, setWho] = useState<string[]>([])
  const [place, setPlace] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    if (!title.trim() || !cal) return
    setBusy(true)
    setError('')
    try {
      const next = new Date(`${date}T00:00`)
      next.setDate(next.getDate() + 1)
      const start = allDay ? date : new Date(`${date}T${from}`).toISOString()
      let end = allDay ? ymd(next) : new Date(`${date}T${to}`).toISOString()
      if (!allDay && new Date(end) <= new Date(start)) end = new Date(new Date(start).getTime() + 3600_000).toISOString()
      await createEvent(cal, {
        summary: title.trim(),
        start,
        end,
        allDay,
        location: place.trim() || undefined,
        description: who.length ? `Gäller: ${who.join(', ')}` : undefined,
      })
      onDone(title.trim())
    } catch {
      setError('Händelsen kunde inte sparas. Kontrollera att kalendern går att skriva i.')
      setBusy(false)
    }
  }

  return (
    <Sheet title="Ny händelse" onClose={onClose}>
      <label className="field">
        Vad
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Till exempel Tandläkare" autoFocus />
      </label>
      <div className="row">
        <label className="field grow">
          Dag
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button className={`pick toggle ${allDay ? 'on' : ''}`} onClick={() => setAllDay(!allDay)} aria-pressed={allDay}>
          Heldag
        </button>
      </div>
      {!allDay && (
        <div className="row">
          <label className="field grow">
            Från
            <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field grow">
            Till
            <input type="time" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      )}
      <label className="field">
        Plats (valfritt)
        <input value={place} onChange={(e) => setPlace(e.target.value)} />
      </label>
      {names.length > 0 && (
        <div className="sheet-section">
          <h3>Gäller</h3>
          <div className="rooms-pick">
            {names.map((n) => (
              <button key={n} className={`pick ${who.includes(n) ? 'on' : ''}`} onClick={() => setWho((w) => (w.includes(n) ? w.filter((x) => x !== n) : [...w, n]))}>
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      {cals.length > 1 && (
        <div className="sheet-section">
          <h3>Kalender</h3>
          <div className="rooms-pick">
            {cals.map((c) => (
              <button key={c.id} className={`pick ${cal === c.id ? 'on' : ''}`} onClick={() => setCal(c.id)}>
                <i className="dot" style={{ background: c.color }} /> {c.name}
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p className="error small">{error}</p>}
      <button className="btn big primary wide" onClick={save} disabled={!title.trim() || busy}>
        {busy ? 'Sparar…' : 'Lägg till'}
      </button>
    </Sheet>
  )
}
