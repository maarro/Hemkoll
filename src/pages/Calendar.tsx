import { BookOpen, Car, ChevronRight, Dumbbell, MapPin, Pencil, Plus, Settings2, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sheet } from '../components/Sheets'
import { config } from '../config'
import {
  calendarList,
  cleanTitle,
  eventKey,
  FAMILY,
  familyNames,
  isFiller,
  isGym,
  isInfo,
  isSchoolCal,
  isSport,
  isTimetable,
  lessonTitle,
  onDay,
  personColor,
  personOf,
  schoolTask,
  startMs,
  useEvents,
  useSkjuts,
  ymd,
  type CalInfo,
} from '../ha/calendar'
import { useHass } from '../ha/HassProvider'
import type { CalEvent } from '../ha/types'
import { hhmm } from '../ha/usePrices'
import { useUi } from '../ui/UiContext'

const HIDDEN_KEY = 'hemkoll.cal.hidden'
const DAYS = 7
/** Skolkortet visar prov och läxor två veckor framåt. */
const SCHOOL_DAYS = 14
const TASK_ICON = { prov: Pencil, läxa: BookOpen, deadline: TriangleAlert } as const

const dueLabel = (due?: string) => {
  if (!due) return ''
  const d = new Date(due.length === 10 ? `${due}T00:00` : due)
  const diff = Math.round((new Date(ymd(d)).getTime() - new Date(ymd(new Date())).getTime()) / 86400_000)
  if (diff < 0) return 'Försenad'
  if (diff === 0) return 'Idag'
  if (diff === 1) return 'Imorgon'
  return d.toLocaleDateString('sv-SE', { weekday: 'short', day: 'numeric', month: 'short' })
}
const weekdayShort = (d: Date) => d.toLocaleDateString('sv-SE', { weekday: 'short' }).replace('.', '')

type Mode = 'viktigt' | 'schema'

/**
 * Kalendern: filtrera på person, välj dag i remsan och växla mellan
 * Viktigt (allt utom vanliga lektioner) och Schema (lektioner sida vid sida per barn).
 */
export function Calendar() {
  const { entities, status } = useHass()
  const { toast } = useUi()
  const cals = calendarList(entities)
  const { events, loaded, reload } = useEvents(SCHOOL_DAYS)
  const skjuts = useSkjuts()
  const [hidden, setHidden] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
    } catch {
      return []
    }
  })
  const [who, setWho] = useState<string>('Alla')
  const [mode, setMode] = useState<Mode>('viktigt')
  const [dayIdx, setDayIdx] = useState(0)
  const [adding, setAdding] = useState(false)
  const [settings, setSettings] = useState(false)
  const [pick, setPick] = useState<CalEvent | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden))
    } catch {
      /* privat läge */
    }
  }, [hidden])

  const calOf = (id: string) => cals.find((c) => c.id === id)
  const people = [...config.family.map((p) => p.name), FAMILY]
  const shown = events.filter((e) => !hidden.includes(e.calendar) && (who === 'Alla' || personOf(e, calOf(e.calendar)) === who))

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
  const day = days[dayIdx]
  const key = ymd(day)
  const lesson = (e: CalEvent) => isTimetable(calOf(e.calendar))
  const important = (e: CalEvent) =>
    !isInfo(e) && (lesson(e) ? isGym(e) : true) && (!!schoolTask(e) || isSport(e, calOf(e.calendar)) || /konf|läger|match|cup/i.test(`${e.summary} ${calOf(e.calendar)?.name}`))
  const dotFor = (d: Date) => shown.some((e) => onDay(e, ymd(d)) && important(e))

  const schoolTasks = shown.filter((e) => isSchoolCal(calOf(e.calendar)) && schoolTask(e)).sort((a, b) => startMs(a) - startMs(b))
  const dayEvents = shown.filter((e) => onDay(e, key)).sort((a, b) => (a.allDay ? -1 : b.allDay ? 1 : startMs(a) - startMs(b)))

  return (
    <div className="stack">
      <div className="cal-bar">
        <div className="seg" role="tablist" aria-label="Person">
          {['Alla', ...people].map((p) => (
            <button
              key={p}
              role="tab"
              aria-selected={who === p}
              className={who === p ? 'sel' : ''}
              onClick={() => setWho(p)}
              style={who === p && p !== 'Alla' ? { background: personColor(p), color: '#10131c' } : undefined}
            >
              {p}
            </button>
          ))}
        </div>
        <button className="icon-btn" onClick={() => setSettings(true)} aria-label="Välj kalendrar">
          <Settings2 size={18} aria-hidden />
        </button>
        {cals.some((c) => c.writable) && (
          <button className="icon-btn primary" onClick={() => setAdding(true)} aria-label="Ny händelse">
            <Plus size={18} strokeWidth={2.4} aria-hidden />
          </button>
        )}
      </div>

      <div className="daystrip" role="tablist" aria-label="Dag">
        {days.map((d, i) => (
          <button key={i} role="tab" aria-selected={i === dayIdx} className={`daychip ${i === dayIdx ? 'sel' : ''}`} onClick={() => setDayIdx(i)}>
            <span className="daychip-wd">{i === 0 ? 'Idag' : weekdayShort(d)}</span>
            <span className="daychip-n">{d.getDate()}</span>
            <span className={`daychip-dot ${dotFor(d) ? 'on' : ''}`} />
          </button>
        ))}
      </div>

      <div className="seg wide" role="tablist" aria-label="Visning">
        <button role="tab" aria-selected={mode === 'viktigt'} className={mode === 'viktigt' ? 'sel' : ''} onClick={() => setMode('viktigt')}>
          Viktigt
        </button>
        <button role="tab" aria-selected={mode === 'schema'} className={mode === 'schema' ? 'sel' : ''} onClick={() => setMode('schema')}>
          Schema
        </button>
      </div>

      {!loaded && <p className="empty">Hämtar kalendrarna…</p>}

      {loaded && mode === 'viktigt' && (
        <ImportantDay
          events={dayEvents}
          calOf={calOf}
          skjuts={skjuts}
          onPickDriver={setPick}
          onSchema={() => setMode('schema')}
        />
      )}
      {loaded && mode === 'schema' && <ScheduleDay events={dayEvents.filter(lesson)} calOf={calOf} who={who} />}

      {mode === 'viktigt' && schoolTasks.length > 0 && (
        <section className="card">
          <h2>Prov och läxor</h2>
          <ul className="tasks">
            {schoolTasks.map((t) => {
              const kind = schoolTask(t)!
              const Icon = TASK_ICON[kind]
              const label = dueLabel(t.start)
              const detail = t.description?.split('\n\nKälla:')[0]?.trim()
              return (
                <li key={eventKey(t)}>
                  <span className={`task-kind ${kind}`} aria-hidden>
                    <Icon size={14} strokeWidth={2.2} />
                  </span>
                  <div className="task-text">
                    <span className="task-title">{cleanTitle(t.summary)}</span>
                    {detail && <span className="muted small task-detail">{detail}</span>}
                  </div>
                  {label && <span className={`task-due ${label === 'Idag' || label === 'Imorgon' ? 'soon' : ''}`}>{label}</span>}
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {settings && (
        <Sheet title="Kalendrar" sub="Välj vilka som syns" onClose={() => setSettings(false)}>
          <div className="cal-filters" role="list">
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
        </Sheet>
      )}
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

/** Viktigt: allt utom vanliga lektioner. Lektionerna blir en sammanfattning per barn, info en hopfälld rad. */
function ImportantDay({
  events,
  calOf,
  skjuts,
  onPickDriver,
  onSchema,
}: {
  events: CalEvent[]
  calOf: (id: string) => CalInfo | undefined
  skjuts: ReturnType<typeof useSkjuts>
  onPickDriver: (e: CalEvent) => void
  onSchema: () => void
}) {
  const info = events.filter(isInfo)
  const lessons = events.filter((e) => isTimetable(calOf(e.calendar)) && !isFiller(e))
  const main = events.filter((e) => !isInfo(e) && (!isTimetable(calOf(e.calendar)) || isGym(e)))
  // Skoldagen per barn: första och sista lektionen
  const school = config.family
    .map((p) => {
      const l = lessons.filter((e) => personOf(e, calOf(e.calendar)) === p.name && !e.allDay)
      if (!l.length) return null
      const first = Math.min(...l.map(startMs))
      const last = Math.max(...l.map((e) => (e.end ? new Date(e.end).getTime() : startMs(e))))
      return { name: p.name, from: hhmm(first), to: hhmm(last), n: l.length }
    })
    .filter((x): x is NonNullable<typeof x> => !!x)

  if (!main.length && !school.length && !info.length) return <p className="cal-empty">Inget inplanerat</p>

  return (
    <section className="cal-day">
      <ul className="cal-events">
        {school.map((s) => (
          <li key={`school-${s.name}`} className="cal-event school" onClick={onSchema}>
            <span className="cal-time">
              {s.from}
              <small>{s.to}</small>
            </span>
            <span className="cal-stripe" style={{ background: personColor(s.name) }} />
            <div className="cal-body">
              <span className="cal-title">Skola</span>
              <span className="cal-meta">
                <span>{s.name}</span>
                <span>{s.n} lektioner</span>
              </span>
            </div>
            <ChevronRight size={16} className="cal-chev" aria-hidden />
          </li>
        ))}
        {main.map((e) => {
          const cal = calOf(e.calendar)
          const person = personOf(e, cal)
          const gym = isTimetable(cal) && isGym(e)
          const sport = skjuts.enabled && !e.allDay && !gym && isSport(e, cal) && startMs(e) > Date.now() - 3600_000
          const driver = sport ? skjuts.who(e) : undefined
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
              <span className="cal-stripe" style={{ background: personColor(person) }} />
              <div className="cal-body">
                <span className="cal-title">
                  {gym && <Dumbbell size={14} aria-hidden />} {gym ? `${lessonTitle(e.summary)} – idrottskläder` : cleanTitle(e.summary)}
                </span>
                <span className="cal-meta">
                  <span>{person}</span>
                  {e.location && !gym && (
                    <span className="cal-loc">
                      <MapPin size={12} aria-hidden /> {e.location}
                    </span>
                  )}
                </span>
                {sport && (
                  <button className={`skjuts ${driver ? 'set' : 'missing'}`} onClick={() => onPickDriver(e)}>
                    <Car size={14} aria-hidden /> {driver ? `${driver} skjutsar` : 'Vem skjutsar?'}
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {info.length > 0 && (
        <details className="cal-info">
          <summary>
            {info.length} {info.length === 1 ? 'meddelande' : 'meddelanden'} från skolan
          </summary>
          <ul>
            {info.map((e) => (
              <li key={eventKey(e)}>
                <span className="cal-dot" style={{ background: personColor(personOf(e, calOf(e.calendar))) }} />
                <div>
                  <span className="cal-info-title">{cleanTitle(e.summary).replace(/^info:\s*/i, '')}</span>
                  {e.description && <span className="muted small">{e.description.split('\n\nKälla:')[0]}</span>}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

/** Schema: lektionerna sida vid sida, en kolumn per barn. */
function ScheduleDay({ events, calOf, who }: { events: CalEvent[]; calOf: (id: string) => CalInfo | undefined; who: string }) {
  const cols = config.family
    .filter((p) => who === 'Alla' || who === p.name)
    .map((p) => ({ p, list: events.filter((e) => personOf(e, calOf(e.calendar)) === p.name && !e.allDay && !isFiller(e)).sort((a, b) => startMs(a) - startMs(b)) }))
  if (!cols.some((c) => c.list.length)) return <p className="cal-empty">Inga lektioner den här dagen</p>
  return (
    <div className="sched" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}>
      {cols.map(({ p, list }) => (
        <section key={p.name} className="sched-col">
          <h3 style={{ color: p.color }}>{p.name}</h3>
          {list.length === 0 && <p className="cal-empty">Ledig</p>}
          {list.map((e) => (
            <div key={eventKey(e)} className={`sched-item ${isGym(e) ? 'gym' : ''}`} style={{ ['--c' as string]: p.color }}>
              <span className="sched-time">
                {hhmm(e.start)}–{e.end ? hhmm(e.end) : ''}
              </span>
              <span className="sched-title">{lessonTitle(e.summary)}</span>
              {e.location && <span className="sched-room">{e.location.split(',')[0]}</span>}
            </div>
          ))}
        </section>
      ))}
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
