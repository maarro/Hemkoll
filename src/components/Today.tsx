import { Car, CloudRain, Lightbulb, Trash2, type LucideIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { calendarList, isSchoolCal, isSport, schoolTask, startMs, useEvents, useSkjuts, ymd } from '../ha/calendar'
import { useHass } from '../ha/HassProvider'
import { wastePickups, weather } from '../ha/selectors'
import type { ForecastHour } from '../ha/types'
import { DayCalendar } from './DayCalendar'
import { hhmm } from '../ha/usePrices'

interface Reminder {
  id: string
  icon: LucideIcon
  tone: 'yellow' | 'blue' | 'green' | 'orange'
  text: string
}

const dayOffset = (ms: number) => Math.round((new Date(ymd(new Date(ms))).getTime() - new Date(ymd(new Date())).getTime()) / 86400_000)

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

/**
 * Idag: "Kom ihåg" överst (packa väskan, regnjacka, soporna, prov och läxor, skjuts som saknas),
 * sedan dagens kalender som en riktig dagsvy (DayCalendar).
 */
export function Today() {
  const { entities } = useHass()
  const { events } = useEvents(2)
  const forecast = useForecast()
  const skjuts = useSkjuts()
  const cals = calendarList(entities)
  const hour = new Date().getHours()
  const now = Date.now()
  const reminders: Reminder[] = []

  // Träningar och matcher: idag de som är kvar, imorgon från kl 15
  for (const e of events) {
    if (e.allDay) continue
    const cal = cals.find((c) => c.id === e.calendar)
    if (!isSport(e, cal)) continue
    const s = startMs(e)
    const off = dayOffset(s)
    if (s < now || off > 1 || (off === 1 && hour < 15)) continue
    const when = off === 0 ? hhmm(e.start) : `imorgon ${hhmm(e.start)}`
    const driver = skjuts.enabled ? skjuts.who(e) : undefined
    reminders.push({ id: `sport-${e.start}-${e.summary}`, icon: Lightbulb, tone: 'yellow', text: `${e.summary} ${when} – packa väskan` })
    if (skjuts.enabled && !driver)
      reminders.push({ id: `skjuts-${e.start}-${e.summary}`, icon: Car, tone: 'orange', text: `Ingen skjutsar till ${e.summary} ${when} än` })
  }

  // Regn de närmaste tolv timmarna, dagtid
  const rain = forecast.find((f) => {
    const d = new Date(f.datetime)
    const h = d.getHours()
    return d.getTime() - now < 12 * 3600_000 && h >= 6 && h <= 21 && ((f.precipitation_probability ?? 0) >= 60 || (f.precipitation ?? 0) >= 0.5)
  })
  if (rain) {
    const d = new Date(rain.datetime)
    const snow = /snow/.test(rain.condition ?? '')
    const when = dayOffset(d.getTime()) === 0 ? `vid ${hhmm(rain.datetime)}` : `imorgon ${hhmm(rain.datetime)}`
    reminders.push({ id: 'rain', icon: CloudRain, tone: 'blue', text: snow ? `Snö ${when} – varma kläder och vantar` : `Regn ${when} – ta regnjackan` })
  }

  // Soporna
  for (const w of wastePickups(entities)) {
    if (w.days === 0) reminders.push({ id: `w-${w.name}`, icon: Trash2, tone: 'green', text: `${w.name} idag` })
    else if (w.days === 1 && hour >= 12) reminders.push({ id: `w-${w.name}`, icon: Trash2, tone: 'green', text: `${w.name} imorgon – ställ ut kärlet ikväll` })
  }

  // Prov, läxor och sista dagar i skolkalendern, idag och imorgon
  for (const e of events) {
    const kind = schoolTask(e)
    if (!kind || !isSchoolCal(cals.find((c) => c.id === e.calendar))) continue
    const off = dayOffset(startMs(e))
    if (off < 0 || off > 1) continue
    reminders.push({ id: `school-${e.start}-${e.summary}`, icon: Lightbulb, tone: 'yellow', text: `${e.summary} ${off === 0 ? 'idag' : 'imorgon'}` })
  }

  const hasCalendars = cals.length > 0
  if (!reminders.length && !hasCalendars) return null
  return (
    <>
      {reminders.length > 0 && (
        <section className="today">
          {reminders.map((r) => {
            const Icon = r.icon
            return (
              <div key={r.id} className={`today-row remind ${r.tone}`}>
                <Icon size={16} strokeWidth={1.8} aria-hidden />
                <span className="today-what">{r.text}</span>
              </div>
            )
          })}
        </section>
      )}
      {hasCalendars && <DayCalendar events={events} />}
    </>
  )
}
