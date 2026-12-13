import { useCallback, useEffect, useState } from 'react'
import { config } from '../config'
import { useHass } from './HassProvider'
import { calendars, domainOf, nameOf, persons } from './selectors'
import type { CalEvent, HassEntities, TodoItem } from './types'

/** Kalenderfärger i fast ordning, som i Apples Kalender. Färgen följer kalendern, inte ordningen på skärmen. */
export const CAL_COLORS = ['#0a84ff', '#ff9f0a', '#30d158', '#ff375f', '#bf5af2', '#64d2ff', '#ffd60a', '#ff453a']

export function calendarList(ents: HassEntities) {
  return calendars(ents)
    .sort((a, b) => a.entity_id.localeCompare(b.entity_id))
    .map((e, i) => ({
      id: e.entity_id,
      name: nameOf(e),
      color: CAL_COLORS[i % CAL_COLORS.length],
      // CREATE_EVENT = 1 i HA:s calendar-funktioner
      writable: ((Number(e.attributes.supported_features) || 0) & 1) === 1,
    }))
}
export type CalInfo = ReturnType<typeof calendarList>[number]

const SPORT = /sport|sportadmin|laget|innebandy|fotboll|handboll|hockey|basket|simning|gymnastik|träning|match|cup/i

/** Träningar och matcher: de som behöver någon som skjutsar. */
export const isSport = (ev: CalEvent, cal?: CalInfo) => SPORT.test(ev.summary) || (!!cal && SPORT.test(`${cal.name} ${cal.id}`))

/** Starttid i ms, heldag räknas från midnatt lokal tid. */
export const startMs = (e: CalEvent) => new Date(e.allDay ? `${e.start}T00:00` : e.start).getTime()

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Nyckel för en händelse, stabil även för kalendrar utan uid. */
export const eventKey = (e: CalEvent) => `${e.calendar}|${e.start}|${e.summary}`

/** "Gäller: Elsa" i beskrivningen, som Hemkoll skriver när man lägger in en händelse. */
export const whoFor = (e: CalEvent) => /Gäller:\s*([^\n]+)/i.exec(e.description ?? '')?.[1]?.trim()

/** Skolkalendrar (t.ex. Google-kalendern "Skola Gry Lo" via Fjärrkalender). */
export const isSchoolCal = (cal?: CalInfo) => !!cal && /skola|unikum/i.test(`${cal.name} ${cal.id}`)

/**
 * Det man behöver göra något åt i skolkalendern: prov, läxor, inlämningar och sista dagar.
 * Info-poster och nya bedömningar räknas inte.
 */
export function schoolTask(ev: CalEvent): 'prov' | 'läxa' | 'deadline' | undefined {
  const s = ev.summary
  if (/^(info|ny bedömning)\b/i.test(s)) return undefined
  if (/^sista dag/i.test(s) || /inlämning/i.test(s)) return 'deadline'
  if (/^läxa/i.test(s)) return 'läxa'
  if (/prov|bedömning|redovisning|novellskrivning/i.test(s)) return 'prov'
  return undefined
}

export const skjutsList = (ents: HassEntities) =>
  Object.values(ents).find((e) => domainOf(e.entity_id) === 'todo' && /skjuts/i.test(`${e.entity_id} ${nameOf(e)}`))?.entity_id

export const familyNames = (ents: HassEntities) => persons(ents).map((p) => nameOf(p))

/** Händelser från alla kalendrar, idag och framåt ett antal dagar. Laddas om var 15:e minut. */
export function useEvents(days: number) {
  const { entities, getEvents, status } = useHass()
  const ids = calendars(entities).map((e) => e.entity_id)
  const key = ids.join(',')
  const [events, setEvents] = useState<CalEvent[]>([])
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(() => {
    if (!key) return
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date(start.getTime() + days * 86400_000 - 60_000)
    getEvents(key.split(','), start, end)
      .then((ev) => {
        setEvents(ev)
        setLoaded(true)
      })
      .catch(() => setLoaded(true))
  }, [getEvents, key, days])

  useEffect(() => {
    if (status !== 'connected' && status !== 'demo') return
    load()
    const t = setInterval(load, 15 * 60_000)
    return () => clearInterval(t)
  }, [load, status])

  return { events, loaded, reload: load }
}

/** En att-göra-lista som laddas om när den ändras i Home Assistant. */
export function useTodo(entity: string | undefined, all = false) {
  const { entities, getTodo, status } = useHass()
  const [items, setItems] = useState<TodoItem[]>([])
  const marker = entity ? `${entities[entity]?.state}|${entities[entity]?.last_updated}` : ''
  const load = useCallback(() => {
    if (!entity) return
    getTodo(entity, all)
      .then(setItems)
      .catch(() => undefined)
  }, [getTodo, entity, all])
  useEffect(() => {
    if (status !== 'connected' && status !== 'demo') return
    load()
  }, [load, status, marker])
  return { items, reload: load }
}

/**
 * Vem skjutsar: sparas i en att-göra-lista i HA ("Hemkoll skjuts") så att alla ser samma sak.
 * Varje rad = en händelse (nyckeln) och beskrivningen = vem som kör.
 */
export function useSkjuts() {
  const { entities, addTodo, updateTodo, removeTodo } = useHass()
  const list = skjutsList(entities)
  const { items, reload } = useTodo(list)
  const who = (e: CalEvent) => items.find((i) => i.summary === eventKey(e))?.description || undefined
  const set = async (e: CalEvent, person: string | null) => {
    if (!list) return
    const existing = items.find((i) => i.summary === eventKey(e))
    if (!person) {
      if (existing) await removeTodo(list, [existing.uid])
    } else if (existing) await updateTodo(list, existing.uid, { description: person })
    else await addTodo(list, eventKey(e), { description: person })
    // Städa bort det som passerat mer än ett dygn sedan
    const old = items.filter((i) => {
      const start = i.summary.split('|')[1]
      return start && new Date(start.length === 10 ? `${start}T23:59` : start).getTime() < Date.now() - 86400_000
    })
    if (old.length) await removeTodo(list, old.map((i) => i.uid))
    reload()
  }
  return { enabled: !!list, who, set }
}


/** Lektionsscheman (t.ex. "Schema Gry" från Skola24). */
export const isTimetable = (cal?: CalInfo) => !!cal && /schema|skola24/i.test(`${cal.name} ${cal.id}`)
/** Idrottslektion. */
export const isGym = (e: CalEvent) => /idrott|idh\b|tävlingsidrott|gympa/i.test(e.summary)
/** Info-poster och nya bedömningar från skolan. */
export const isInfo = (e: CalEvent) => /^(info|ny bedömning)\b/i.test(e.summary)
/** Lektioner som inte är värda att visa: lunch, mentorstid, rast. */
export const isFiller = (e: CalEvent) => /^(lunch|mat\b|rast)/i.test(e.summary)
export const FAMILY = 'Familjen'

/** Vem en post gäller: namn i titeln, i "Gäller:" eller i kalenderns namn. */
export function personOf(e: CalEvent, cal?: CalInfo) {
  // Titeln och "Gäller:" först, kalenderns namn sist (en kalender kan gälla flera barn)
  const find = (hay: string) => config.family.find((p) => new RegExp(`(^|[^\\p{L}])${p.name}([^\\p{L}]|$)`, 'u').test(hay))?.name
  return find(`${e.summary} ${whoFor(e) ?? ''}`) ?? find(cal?.name ?? '') ?? FAMILY
}
export const personColor = (name: string) => config.family.find((p) => p.name === name)?.color ?? '#8e8e93'

const NAMES = config.family.map((p) => p.name).join('|')
/** Kortare titel: ta bort "(Lo, 12ANK:A)" och liknande som redan syns. */
export const cleanTitle = (s: string) => (NAMES ? s.replace(new RegExp(`\\s*\\([^)]*(?:${NAMES})[^)]*\\)\\s*$`, 'u'), '').trim() : s)
/** Lektionsnamn utan nivå: "Engelska, Nivå 1" → "Engelska". */
export const lessonTitle = (s: string) => cleanTitle(s).replace(/,\s*nivå\s*\w+$/i, '').trim()

/** Gäller posten en viss dag (YYYY-MM-DD)? */
export const onDay = (e: CalEvent, key: string) =>
  e.allDay ? e.start <= key && (e.end ? e.end > key : e.start === key) : ymd(new Date(e.start)) === key
