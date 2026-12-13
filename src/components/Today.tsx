import { Car, ChevronRight, CloudRain, Dumbbell, Trash2, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { config } from '../config'
import { calendarList, eventKey, isSport, startMs, useEvents, useSkjuts, whoFor, ymd, type CalInfo } from '../ha/calendar'
import { useHass } from '../ha/HassProvider'
import { wastePickups, weather } from '../ha/selectors'
import type { CalEvent, ForecastHour } from '../ha/types'
import { hhmm } from '../ha/usePrices'

/** Lektionsscheman (t.ex. "Schema Gry" från Skola24). Där visas bara idrott på Hem. */
const isTimetable = (cal?: CalInfo) => !!cal && /schema|skola24/i.test(`${cal.name} ${cal.id}`)
const isGym = (e: CalEvent) => /idrott|idh\b|tävlingsidrott|gympa/i.test(e.summary)
const isInfo = (e: CalEvent) => /^(info|ny bedömning)\b/i.test(e.summary)
const FAMILY = 'Familjen'

const onDay = (e: CalEvent, key: string) =>
  e.allDay ? e.start <= key && (e.end ? e.end > key : e.start === key) : ymd(new Date(e.start)) === key

/** Vem en post gäller: namn i titeln, i "Gäller:" eller i kalenderns namn. */
function personOf(e: CalEvent, cal?: CalInfo) {
  const hay = `${e.summary} ${whoFor(e) ?? ''} ${cal?.name ?? ''}`
  return config.family.find((p) => new RegExp(`(^|[^\\p{L}])${p.name}([^\\p{L}]|$)`, 'u').test(hay))?.name ?? FAMILY
}

/** Kortare titel: ta bort "(Lo, 12ANK:A)" och liknande som redan syns på raden. */
const NAMES = config.family.map((p) => p.name).join('|')
const clean = (s: string) => (NAMES ? s.replace(new RegExp(`\\s*\\([^)]*(?:${NAMES})[^)]*\\)\\s*$`, 'u'), '').trim() : s)

/** Prognosen per timme för vädret i HA, laddas om varje halvtimme. */
function useForecast() {
  const { entities, getForecast, status } = useHass()
  const w = weather(entities)?.entity_id
  const [hours, setHours] = useState<ForecastHour[]>([])
  useEffect(() => {
    if (!w || (status !== 'connected' && status !== 'demo')) return
    let alive = true
    const load = () =>
      getForecast(w)
        .then((h) => alive && setHours(h))
        .catch(() => undefined)
    load()
    const t = setInterval(load, 30 * 60_000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [getForecast, w, status])
  return hours
}

interface Item {
  key: string
  person: string
  time?: string
  text: string
  sport?: boolean
  driver?: string
  gym?: boolean
  icon?: 'rain' | 'trash'
}

/**
 * Idag på Hem: det viktiga per person, inte hela schemat. Prov, läxor, sista dagar,
 * konfa, träningar och matcher (med vem som skjutsar) och idrottslektioner.
 * Från kl 18 visas också morgondagen, så att man hinner packa.
 */
export function Today({ goCalendar }: { goCalendar: () => void }) {
  const { entities } = useHass()
  const { events } = useEvents(2)
  const forecast = useForecast()
  const skjuts = useSkjuts()
  const cals = calendarList(entities)
  const calOf = (id: string) => cals.find((c) => c.id === id)
  const now = Date.now()
  const hour = new Date().getHours()

  const itemsFor = (offset: number): { items: Item[]; info: number } => {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    const key = ymd(d)
    let info = 0
    const items: Item[] = []
    for (const e of events.filter((x) => onDay(x, key)).sort((a, b) => (a.allDay ? -1 : b.allDay ? 1 : startMs(a) - startMs(b)))) {
      const cal = calOf(e.calendar)
      if (isInfo(e)) {
        info++
        continue
      }
      // Lektioner: bara idrott, och bara de som inte har passerat
      if (isTimetable(cal)) {
        if (!isGym(e) || e.allDay) continue
      }
      // Idag: hoppa över det som redan är slut
      if (offset === 0 && !e.allDay && (e.end ? new Date(e.end).getTime() : startMs(e)) < now) continue
      const gym = isTimetable(cal) && isGym(e)
      const sport = !gym && !e.allDay && isSport(e, cal)
      items.push({
        key: eventKey(e),
        person: personOf(e, cal),
        time: e.allDay ? undefined : hhmm(e.start),
        text: gym ? `${clean(e.summary)} – idrottskläder` : clean(e.summary),
        sport,
        driver: sport && skjuts.enabled ? skjuts.who(e) : undefined,
        gym,
      })
    }
    // Idrott: slå ihop flera lektioner samma dag till en rad per person
    const merged: Item[] = []
    for (const it of items) {
      const prev = merged.find((m) => m.gym && it.gym && m.person === it.person)
      if (prev) continue
      merged.push(it)
    }
    // Familjen: sopor och regn
    if (offset === 0 || hour >= 12) {
      for (const w of wastePickups(entities)) {
        if (w.days === offset) merged.push({ key: `w-${w.name}-${offset}`, person: FAMILY, text: offset === 0 ? `${w.name} idag` : `${w.name} – ställ ut kärlet ikväll`, icon: 'trash' })
      }
    }
    if (offset === 0) {
      const rain = forecast.find((f) => {
        const t = new Date(f.datetime)
        const h = t.getHours()
        return t.getTime() - now < 12 * 3600_000 && t.getTime() > now && h >= 6 && h <= 21 && ((f.precipitation_probability ?? 0) >= 60 || (f.precipitation ?? 0) >= 0.5)
      })
      if (rain) {
        const snow = /snow/.test(rain.condition ?? '')
        merged.push({ key: 'rain', person: FAMILY, time: hhmm(rain.datetime), text: snow ? 'Snö – varma kläder och vantar' : 'Regn – ta regnjackan', icon: 'rain' })
      }
    }
    return { items: merged, info }
  }

  const today = itemsFor(0)
  const evening = hour >= 18
  const tomorrow = evening ? itemsFor(1) : null
  if (!cals.length && !today.items.length) return null

  const date = (offset: number) => {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    return d.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long' })
  }

  return (
    <section className="today2">
      {(!evening || today.items.length > 0) && (
        <DayBlock title={evening ? 'Ikväll' : 'Idag'} sub={date(0)} items={today.items} info={today.info} goCalendar={goCalendar} />
      )}
      {tomorrow && <DayBlock title="Imorgon" sub={date(1)} items={tomorrow.items} info={tomorrow.info} goCalendar={goCalendar} />}
    </section>
  )
}

function DayBlock({ title, sub, items, info, goCalendar }: { title: string; sub: string; items: Item[]; info: number; goCalendar: () => void }) {
  const people = [...config.family.map((p) => p.name), FAMILY]
  const color = (name: string) => config.family.find((p) => p.name === name)?.color
  const byTime = (a: Item, b: Item) => (a.time ?? '').localeCompare(b.time ?? '')
  const groups = people.map((p) => ({ p, list: items.filter((i) => i.person === p).sort(byTime) })).filter((g) => g.list.length)
  return (
    <div className="t2-day">
      <button className="t2-head" onClick={goCalendar}>
        <span className="t2-title">{title}</span>
        <span className="t2-sub">{sub}</span>
        <ChevronRight size={16} aria-hidden />
      </button>
      {groups.length === 0 && <p className="t2-empty">Inget särskilt – bara vanliga lektioner</p>}
      {groups.map((g) => (
        <div key={g.p} className="t2-person">
          <span className="t2-avatar" style={color(g.p) ? { background: color(g.p) } : undefined} aria-label={g.p}>
            {g.p === FAMILY ? <Users size={14} strokeWidth={2.2} aria-hidden /> : g.p.slice(0, 1)}
          </span>
          <ul className="t2-list">
            {g.list.map((it) => (
              <li key={it.key}>
                {it.icon === 'rain' && <CloudRain size={14} aria-hidden />}
                {it.icon === 'trash' && <Trash2 size={14} aria-hidden />}
                {it.gym && <Dumbbell size={14} aria-hidden />}
                {it.time && <span className="t2-time">{it.time}</span>}
                <span className="t2-text">{it.text}</span>
                {it.sport && (
                  <span className={`t2-skjuts ${it.driver ? 'set' : ''}`}>
                    <Car size={13} aria-hidden /> {it.driver ?? 'Vem skjutsar?'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {info > 0 && (
        <button className="t2-info" onClick={goCalendar}>
          {info} {info === 1 ? 'meddelande' : 'meddelanden'} från skolan
        </button>
      )}
    </div>
  )
}
