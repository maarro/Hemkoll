import { Car, ChevronRight, Info, School, Users } from 'lucide-react'
import { config } from '../config'
import {
  calendarList,
  cleanTitle as clean,
  eventKey,
  FAMILY,
  isFiller,
  isGym,
  isInfo,
  isSchoolCal,
  isSport,
  isTimetable,
  onDay,
  personOf,
  schoolTask,
  startMs,
  useEvents,
  useSkjuts,
  ymd,
} from '../ha/calendar'
import { useHass } from '../ha/HassProvider'
import type { CalEvent } from '../ha/types'
import { hhmm } from '../ha/usePrices'

type Kind = 'school' | 'info' | 'sport' | 'shared'
interface Row {
  key: string
  person: string
  kind: Kind
  time?: string
  text: string
  driver?: string
  ask?: boolean
}

const endMs = (e: CalEvent) => (e.end ? new Date(e.allDay ? `${e.end}T00:00` : e.end).getTime() : startMs(e))

/**
 * Dagen i korthet på Hem: när skolan börjar och slutar för varje barn, viktig info och
 * prov från skolan, träningar (med vem som skjutsar) och det som ligger i den delade kalendern.
 * Från kl 18 visas morgondagen.
 */
export function DayGlance({ goCalendar }: { goCalendar: () => void }) {
  const { entities } = useHass()
  const { events } = useEvents(2)
  const skjuts = useSkjuts()
  const cals = calendarList(entities)
  if (!cals.length) return null
  const calOf = (id: string) => cals.find((c) => c.id === id)

  const evening = new Date().getHours() >= 18
  const offset = evening ? 1 : 0
  const d = new Date()
  d.setDate(d.getDate() + offset)
  const key = ymd(d)
  const day = events.filter((e) => onDay(e, key))
  const rows: Row[] = []

  // Skolan: första och sista lektionen per barn
  const lessons = new Map<string, CalEvent[]>()
  for (const e of day) {
    const cal = calOf(e.calendar)
    if (!isTimetable(cal) || e.allDay || isFiller(e)) continue
    const p = personOf(e, cal)
    lessons.set(p, [...(lessons.get(p) ?? []), e])
  }
  for (const [p, list] of lessons) {
    const first = Math.min(...list.map(startMs))
    const last = Math.max(...list.map(endMs))
    const gym = list.some(isGym)
    rows.push({ key: `school-${p}`, person: p, kind: 'school', time: hhmm(first), text: `Skola ${hhmm(first)}–${hhmm(last)}${gym ? ', idrott' : ''}` })
  }

  for (const e of day) {
    const cal = calOf(e.calendar)
    if (isTimetable(cal)) continue
    if (offset === 0 && !e.allDay && endMs(e) < Date.now()) continue
    const p = personOf(e, cal)
    const title = clean(e.summary).replace(new RegExp(`\\s+${p}$`), '')
    const time = e.allDay ? undefined : hhmm(e.start)
    if (isSchoolCal(cal)) {
      // Viktigt från skolan: info, prov och sista dagar. Vanliga läxor visas i Kalender.
      const task = schoolTask(e)
      if (isInfo(e) || task === 'prov' || task === 'deadline')
        rows.push({ key: eventKey(e), person: p, kind: 'info', time, text: title.replace(/^info:\s*/i, '') })
      continue
    }
    if (isSport(e, cal)) {
      const driver = skjuts.enabled ? skjuts.who(e) : undefined
      rows.push({ key: eventKey(e), person: p, kind: 'sport', time, text: title, driver, ask: skjuts.enabled && !driver })
      continue
    }
    rows.push({ key: eventKey(e), person: p, kind: 'shared', time, text: title })
  }

  const order: Kind[] = ['school', 'info', 'sport', 'shared']
  const people = [...config.family.map((p) => p.name), FAMILY]
  const color = (name: string) => config.family.find((p) => p.name === name)?.color
  const groups = people
    .map((p) => ({
      p,
      list: rows
        .filter((r) => r.person === p)
        .sort((a, b) => (a.kind === 'school' ? -1 : b.kind === 'school' ? 1 : (a.time ?? '').localeCompare(b.time ?? '') || order.indexOf(a.kind) - order.indexOf(b.kind))),
    }))
    .filter((g) => g.list.length)

  return (
    <section className="card glance">
      <button className="glance-head" onClick={goCalendar}>
        <span>
          <h2>{evening ? 'I morgon' : 'Idag'}</h2>
          <span className="muted small glance-date">{d.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
        </span>
        <ChevronRight size={18} aria-hidden />
      </button>
      {groups.length === 0 && <p className="muted glance-empty">Ingen skola, träning eller något i kalendern.</p>}
      {groups.map((g) => (
        <div key={g.p} className="glance-person">
          <span className="glance-avatar" style={color(g.p) ? { background: color(g.p) } : undefined} aria-label={g.p}>
            {g.p === FAMILY ? <Users size={14} strokeWidth={2.2} aria-hidden /> : g.p.slice(0, 1)}
          </span>
          <ul>
            {g.list.map((r) => (
              <li key={r.key} className={`glance-row ${r.kind}`}>
                <span className="glance-time">{r.kind === 'school' ? <School size={14} aria-hidden /> : r.kind === 'info' ? <Info size={14} aria-hidden /> : r.time ?? 'Heldag'}</span>
                <span className="glance-text">{r.text}</span>
                {r.kind === 'sport' && (r.driver || r.ask) && (
                  <span className={`t2-skjuts ${r.driver ? 'set' : ''}`}>
                    <Car size={13} aria-hidden /> {r.driver ?? 'Vem skjutsar?'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
