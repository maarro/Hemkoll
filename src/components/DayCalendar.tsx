import { Car, MapPin } from 'lucide-react'
import { calendarList, eventKey, isSport, startMs, useSkjuts, ymd, type CalInfo } from '../ha/calendar'
import { useHass } from '../ha/HassProvider'
import type { CalEvent } from '../ha/types'
import { hhmm } from '../ha/usePrices'

/** Pixlar per timme i dagsvyn. */
const HOUR = 44
/** Höjd för ett hopfällt tomt pass (två timmar eller mer utan något). */
const GAP = 22
/** Kortaste höjd för en händelse, så att titeln alltid får plats. */
const MIN_H = 26

/** Lektionsscheman (t.ex. "Schema Gry" från Skola24) visas bara i kalenderfliken, inte på Hem. */
const isTimetable = (cal?: CalInfo) => !!cal && /schema|skola24/i.test(`${cal.name} ${cal.id}`)
const isInfo = (e: CalEvent) => /^(info|ny bedömning)\b/i.test(e.summary)
const endMs = (e: CalEvent) => (e.end ? new Date(e.end).getTime() : startMs(e) + 3600_000)

/** Lägger överlappande händelser bredvid varandra: kolumn och antal kolumner i gruppen. */
function layout(list: CalEvent[]) {
  const sorted = [...list].sort((a, b) => startMs(a) - startMs(b) || endMs(b) - endMs(a))
  const out: { e: CalEvent; col: number; cols: number }[] = []
  let group: { e: CalEvent; col: number; cols: number }[] = []
  let groupEnd = 0
  const flush = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1))
    group.forEach((g) => out.push({ ...g, cols }))
    group = []
  }
  for (const e of sorted) {
    if (group.length && startMs(e) >= groupEnd) flush()
    const used = new Set(group.filter((g) => endMs(g.e) > startMs(e)).map((g) => g.col))
    let col = 0
    while (used.has(col)) col++
    group.push({ e, col, cols: 1 })
    groupEnd = Math.max(groupEnd, endMs(e))
  }
  if (group.length) flush()
  return out
}

/**
 * Dagens kalender på Hem, som i Apples Kalender: heldagshändelser överst och
 * en tidslinje med timmar, färg per kalender och en röd linje för "nu".
 * Efter kl 18, när dagen är tom, visas morgondagen i stället.
 */
export function DayCalendar({ events }: { events: CalEvent[] }) {
  const { entities } = useHass()
  const cals = calendarList(entities)
  const skjuts = useSkjuts()
  const calOf = (id: string) => cals.find((c) => c.id === id)

  const now = new Date()
  const today = ymd(now)
  const tomorrowDate = new Date(now)
  tomorrowDate.setDate(now.getDate() + 1)
  const tomorrow = ymd(tomorrowDate)

  const onDay = (e: CalEvent, key: string) =>
    !isTimetable(calOf(e.calendar)) &&
    (e.allDay ? e.start <= key && (e.end ? e.end > key : e.start === key) : ymd(new Date(e.start)) === key)

  const leftToday = events.filter((e) => onDay(e, today) && (e.allDay || endMs(e) > now.getTime()))
  const showTomorrow = leftToday.filter((e) => !e.allDay).length === 0 && now.getHours() >= 18
  const key = showTomorrow ? tomorrow : today
  const dayEvents = events.filter((e) => onDay(e, key))
  const allDay = dayEvents.filter((e) => e.allDay)
  const timed = dayEvents.filter((e) => !e.allDay)

  if (!dayEvents.length) {
    return (
      <section className="daycal">
        <DayHead showTomorrow={showTomorrow} date={showTomorrow ? tomorrowDate : now} />
        <p className="daycal-empty">Inget inplanerat</p>
      </section>
    )
  }

  // Viktigt först, info sist och hopfällt om det är många
  const important = allDay.filter((e) => !isInfo(e))
  const info = allDay.filter(isInfo)

  // Tidsspannet: från nu (eller första händelsen) till sista händelsen. Tomma pass fälls ihop.
  const hourOf = (ms: number) => {
    const d = new Date(ms)
    return d.getHours() + d.getMinutes() / 60
  }
  const nowH = hourOf(now.getTime())
  const starts = timed.map((e) => hourOf(startMs(e)))
  const ends = timed.map((e) => (ymd(new Date(endMs(e))) !== key ? 24 : hourOf(endMs(e))))
  const firstH = Math.floor(Math.min(...starts, showTomorrow ? 24 : nowH))
  const from = Math.max(0, Math.min(firstH, 23))
  const to = Math.min(24, Math.max(Math.ceil(Math.max(...ends, 0)), from + 2))
  const busy = (h: number) => (!showTomorrow && Math.floor(nowH) === h) || timed.some((_, i) => starts[i] < h + 1 && ends[i] > h)
  // Varje timme får en höjd; tomma pass om minst två timmar blir en smal rad
  const slots: { h: number; height: number; gap: boolean }[] = []
  for (let h = from; h < to; ) {
    if (busy(h)) {
      slots.push({ h, height: HOUR, gap: false })
      h++
      continue
    }
    let run = h
    while (run < to && !busy(run)) run++
    if (run - h >= 2) slots.push({ h, height: GAP, gap: true })
    else for (let x = h; x < run; x++) slots.push({ h: x, height: HOUR, gap: false })
    h = run
  }
  const slotOf = (t: number) => slots.findIndex((sl, i) => t >= sl.h && (i === slots.length - 1 || t < slots[i + 1].h))
  const y = (t: number) => {
    const i = slotOf(Math.max(from, Math.min(to, t)))
    if (i < 0) return slots.reduce((a, sl) => a + sl.height, 0)
    const sl = slots[i]
    const span = (i === slots.length - 1 ? to : slots[i + 1].h) - sl.h
    return slots.slice(0, i).reduce((a, x) => a + x.height, 0) + (sl.gap ? sl.height : ((t - sl.h) / span) * sl.height)
  }
  const offs = slots.map((_, i) => slots.slice(0, i).reduce((a, x) => a + x.height, 0))
  const total = slots.reduce((a, sl) => a + sl.height, 0)
  const showNow = !showTomorrow && nowH >= from && nowH <= to

  return (
    <section className="daycal">
      <DayHead showTomorrow={showTomorrow} date={showTomorrow ? tomorrowDate : now} />

      {(important.length > 0 || info.length > 0) && (
        <div className="daycal-allday">
          {important.map((e) => (
            <AllDayChip key={eventKey(e)} e={e} cal={calOf(e.calendar)} />
          ))}
          {info.length > 0 && info.length <= 2 && info.map((e) => <AllDayChip key={eventKey(e)} e={e} cal={calOf(e.calendar)} dim />)}
          {info.length > 2 && (
            <details className="daycal-more">
              <summary>{info.length} meddelanden från skolan</summary>
              {info.map((e) => (
                <AllDayChip key={eventKey(e)} e={e} cal={calOf(e.calendar)} dim />
              ))}
            </details>
          )}
        </div>
      )}

      {timed.length > 0 && (
        <div className="daycal-grid" style={{ height: total }}>
          {slots.map((sl, i) => (
            <div key={sl.h} className={`daycal-hour ${sl.gap ? 'gap' : ''}`} style={{ top: offs[i], height: sl.height }}>
              <span>{String(sl.h % 24).padStart(2, '0')}</span>
            </div>
          ))}
          <div className="daycal-hour end" style={{ top: total }}>
            <span>{String(to % 24).padStart(2, '0')}</span>
          </div>
          {layout(timed).map(({ e, col, cols }) => {
            const cal = calOf(e.calendar)
            const color = cal?.color ?? '#888'
            const top = y(hourOf(startMs(e)))
            const end = ymd(new Date(endMs(e))) !== key ? 24 : hourOf(endMs(e))
            const height = Math.max(MIN_H, y(end) - top - 2)
            const sport = skjuts.enabled && isSport(e, cal) && endMs(e) > now.getTime()
            const driver = sport ? skjuts.who(e) : undefined
            const roomy = height >= 52
            return (
              <div
                key={eventKey(e)}
                className={`daycal-event ${endMs(e) < now.getTime() ? 'past' : ''}`}
                style={{
                  top,
                  height,
                  left: `calc(var(--gutter) + (100% - var(--gutter)) * ${col / cols})`,
                  width: `calc((100% - var(--gutter)) / ${cols} - 3px)`,
                  ['--c' as string]: color,
                }}
              >
                <span className="daycal-title">{e.summary}</span>
                {roomy && (
                  <span className="daycal-meta">
                    {hhmm(e.start)}
                    {e.end && `–${hhmm(e.end)}`}
                    {e.location && (
                      <>
                        {' '}
                        <MapPin size={11} aria-hidden /> {e.location}
                      </>
                    )}
                  </span>
                )}
                {sport && roomy && (
                  <span className={`daycal-skjuts ${driver ? 'set' : 'missing'}`}>
                    <Car size={12} aria-hidden /> {driver ? `${driver} skjutsar` : 'Ingen skjutsar'}
                  </span>
                )}
              </div>
            )
          })}
          {showNow && (
            <div className="daycal-now" style={{ top: y(nowH) }}>
              <i />
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function DayHead({ showTomorrow, date }: { showTomorrow: boolean; date: Date }) {
  const weekday = date.toLocaleDateString('sv-SE', { weekday: 'long' })
  return (
    <header className="daycal-head">
      <span className="daycal-day">{showTomorrow ? 'Imorgon' : 'Idag'}</span>
      <span className="daycal-date">
        {weekday} {date.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })}
      </span>
    </header>
  )
}

function AllDayChip({ e, cal, dim }: { e: CalEvent; cal?: CalInfo; dim?: boolean }) {
  return (
    <div className={`daycal-chip ${dim ? 'dim' : ''}`} style={{ ['--c' as string]: cal?.color ?? '#888' }}>
      <span className="daycal-title">{e.summary}</span>
      {cal && <span className="daycal-cal">{cal.name}</span>}
    </div>
  )
}
