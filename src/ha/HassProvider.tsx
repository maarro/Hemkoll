import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  callService as haCallService,
  createConnection,
  createLongLivedTokenAuth,
  subscribeEntities,
  type Connection,
} from 'home-assistant-js-websocket'
import type { Area, CalEvent, ChatMessage, ForecastHour, Hass, NewEvent, TodoItem, Usage, HassEntities, LogEvent, PricePoint, Settings, Status } from './types'
import { kindFromDevice, setKindHints, type MediaKind } from './selectors'
import { initialMockEntities, mockAreaOf, mockAreas, mockDailyCost, mockDeviceOf, mockEnergy, mockChat, mockEvents, mockForecast, mockTodos, mockHourly, mockUsage, mockLogbook, mockPowerHistory, mockPrices, mockService, tick } from './mock'

const Ctx = createContext<Hass | null>(null)

export function useHass() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useHass måste användas inom <HassProvider>')
  return v
}

export function HassProvider({ settings, children }: { settings: Settings; children: ReactNode }) {
  const [status, setStatus] = useState<Status>('connecting')
  const [error, setError] = useState<string>()
  const [entities, setEntities] = useState<HassEntities>({})
  const conn = useRef<Connection | null>(null)
  const [areas, setAreas] = useState<Area[]>([])
  const [areaOf, setAreaOf] = useState<Record<string, string>>({})
  const [deviceOf, setDeviceOf] = useState<Record<string, string>>({})
  const [noise, setNoise] = useState<Set<string>>(new Set())
  const [userName, setUserName] = useState('')
  const demoChat = useRef<ChatMessage[]>(mockChat())
  const demoEvents = useRef<CalEvent[]>([])
  const demoTodos = useRef<Record<string, TodoItem[]>>(mockTodos())

  useEffect(() => {
    let cancelled = false
    let unsub: (() => void) | undefined
    let timer: ReturnType<typeof setInterval> | undefined

    if (settings.demo) {
      setStatus('demo')
      setEntities(initialMockEntities())
      setAreas(mockAreas)
      setAreaOf(mockAreaOf)
      setNoise(new Set())
      setUserName('Marcus')
      timer = setInterval(() => setEntities((e) => tick(e)), 3000)
      return () => clearInterval(timer)
    }
    if (!settings.url || !settings.token) {
      setStatus('unconfigured')
      return
    }

    setStatus('connecting')
    setError(undefined)
    ;(async () => {
      try {
        const auth = createLongLivedTokenAuth(settings.url.replace(/\/$/, ''), settings.token)
        const c = await createConnection({ auth })
        if (cancelled) return c.close()
        conn.current = c
        unsub = subscribeEntities(c, (ents) => setEntities(ents))
        c.sendMessagePromise<{ name: string }>({ type: 'auth/current_user' })
          .then((u) => !cancelled && setUserName(u.name))
          .catch(() => undefined)
        loadRegistries(c)
          .then((r) => {
            if (cancelled) return
            setAreas(r.areas)
            setAreaOf(r.areaOf)
            setDeviceOf(r.deviceOf)
            setNoise(r.noise)
          })
          .catch(() => {
            /* utan rum fungerar appen ändå – visar allt under Enheter */
          })
        c.addEventListener('ready', () => setStatus('connected'))
        c.addEventListener('disconnected', () => setStatus('connecting'))
        setStatus('connected')
      } catch (e) {
        if (cancelled) return
        setStatus('error')
        setError(
          e === 2
            ? 'Fel token – skapa en ny långlivad åtkomsttoken i din HA-profil.'
            : 'Kunde inte nå Home Assistant. Kontrollera adressen och att du är på hemnätet.',
        )
      }
    })()

    return () => {
      cancelled = true
      unsub?.()
      conn.current?.close()
      conn.current = null
    }
  }, [settings.demo, settings.url, settings.token])

  const callService = useCallback<Hass['callService']>(
    async (domain, service, data, target) => {
      if (settings.demo) {
        setEntities((e) => mockService(e, domain, service, data, target))
        return
      }
      if (!conn.current) throw new Error('Inte ansluten')
      return haCallService(conn.current, domain, service, data, target)
    },
    [settings.demo],
  )

  /** Dagens elpriser via Tibber-integrationens tjänst tibber.get_prices. */
  const getPrices = useCallback(async (): Promise<PricePoint[]> => {
    if (settings.demo) return mockPrices()
    if (!conn.current) return []
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    // Idag och i morgon (morgondagens priser kommer vid lunch)
    const end = new Date(start.getTime() + 48 * 3600_000)
    const res = (await haCallService(
      conn.current,
      'tibber',
      'get_prices',
      { start: start.toISOString(), end: end.toISOString() },
      undefined,
      true,
    )) as { response?: { prices?: Record<string, { start_time: string; price: number }[]> } }
    const homes = Object.values(res?.response?.prices ?? {})
    return (homes[0] ?? []).map((p) => ({ start: p.start_time, price: p.price }))
  }, [settings.demo])

  /** Händelser från HA:s logbok. */
  const getLogbook = useCallback(
    async (start: Date, entityIds: string[]): Promise<LogEvent[]> => {
      if (settings.demo) return mockLogbook(start)
      if (!conn.current || entityIds.length === 0) return []
      const rows = await conn.current.sendMessagePromise<
        { when: number; entity_id?: string; state?: string; name?: string }[]
      >({ type: 'logbook/get_events', start_time: start.toISOString(), entity_ids: entityIds })
      return rows
        .filter((r) => r.entity_id && r.state)
        .map((r) => ({
          when: r.when * 1000,
          entity_id: r.entity_id as string,
          state: r.state as string,
          name: r.name ?? (r.entity_id as string),
        }))
    },
    [settings.demo],
  )

  const getHistory = useCallback(
    async (entityId: string, minutes: number): Promise<[number, number][]> => {
      if (settings.demo) return mockPowerHistory(minutes)
      if (!conn.current || !entityId) return []
      const res = await conn.current.sendMessagePromise<Record<string, { s: string; lu: number }[]>>({
        type: 'history/history_during_period',
        start_time: new Date(Date.now() - minutes * 60_000).toISOString(),
        entity_ids: [entityId],
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      })
      return (res[entityId] ?? [])
        .map((r) => [r.lu * 1000, Number(r.s)] as [number, number])
        .filter(([, v]) => Number.isFinite(v))
    },
    [settings.demo],
  )

  // Familjechatten ligger i en att-göra-lista i HA, t.ex. "Hemkoll chatt".
  const chatEntity = settings.demo
    ? 'todo.hemkoll_chatt'
    : Object.values(entities).find(
        (e) => e.entity_id.startsWith('todo.') && /chatt|chat/i.test(`${e.entity_id} ${e.attributes.friendly_name ?? ''}`),
      )?.entity_id

  const getChat = useCallback(async (): Promise<ChatMessage[]> => {
    if (settings.demo) return [...demoChat.current]
    if (!conn.current || !chatEntity) return []
    const res = (await haCallService(conn.current, 'todo', 'get_items', {}, { entity_id: chatEntity }, true)) as {
      response?: Record<string, { items?: { uid: string; summary: string; description?: string | null }[] }>
    }
    const items = res?.response?.[chatEntity]?.items ?? []
    return items.map((i) => {
      let meta: { from?: string; t?: string } = {}
      try {
        meta = i.description ? JSON.parse(i.description) : {}
      } catch {
        meta = {}
      }
      return { uid: i.uid, text: i.summary, from: meta.from ?? 'Hemmet', t: meta.t ? Date.parse(meta.t) : undefined }
    })
  }, [settings.demo, chatEntity])

  const sendChat = useCallback(
    async (text: string) => {
      const msg = { from: userName || 'Någon', t: new Date().toISOString() }
      if (settings.demo) {
        demoChat.current = [...demoChat.current, { uid: String(Date.now()), text, from: msg.from, t: Date.now() }]
        setEntities((e) => ({ ...e, 'todo.hemkoll_chatt': { ...e['todo.hemkoll_chatt'], state: String(demoChat.current.length), last_updated: new Date().toISOString() } }))
        return
      }
      if (!conn.current || !chatEntity) throw new Error('Ingen chatt')
      await haCallService(conn.current, 'todo', 'add_item', { item: text, description: JSON.stringify(msg) }, { entity_id: chatEntity })
      // Håll listan kort: ta bort de äldsta när den passerar 300 meddelanden
      const all = await getChat()
      if (all.length > 300)
        await haCallService(conn.current, 'todo', 'remove_item', { item: all.slice(0, all.length - 250).map((m) => m.uid) }, { entity_id: chatEntity })
    },
    [settings.demo, chatEntity, userName, getChat],
  )

  /** Kalenderhändelser, sorterade på starttid. */
  const getEvents = useCallback(
    async (calendarIds: string[], start: Date, end: Date): Promise<CalEvent[]> => {
      if (settings.demo)
        return [...mockEvents(), ...demoEvents.current]
          .filter((e) => calendarIds.includes(e.calendar))
          .filter((e) => new Date(e.allDay ? `${e.start}T23:59` : (e.end ?? e.start)).getTime() >= start.getTime() && new Date(e.allDay ? `${e.start}T00:00` : e.start).getTime() <= end.getTime())
          .sort((a, b) => new Date(a.allDay ? `${a.start}T00:00` : a.start).getTime() - new Date(b.allDay ? `${b.start}T00:00` : b.start).getTime())
      if (!conn.current || !calendarIds.length) return []
      const res = (await haCallService(
        conn.current,
        'calendar',
        'get_events',
        { start_date_time: start.toISOString(), end_date_time: end.toISOString() },
        { entity_id: calendarIds },
        true,
      )) as {
        response?: Record<string, { events?: { summary?: string; start: string; end?: string; location?: string; description?: string; uid?: string }[] }>
      }
      const out: CalEvent[] = []
      for (const [cal, v] of Object.entries(res?.response ?? {}))
        for (const e of v.events ?? [])
          out.push({
            calendar: cal,
            summary: e.summary ?? '',
            start: e.start,
            end: e.end,
            allDay: !e.start.includes('T'),
            location: e.location || undefined,
            description: e.description || undefined,
            uid: e.uid,
          })
      return out.sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
    },
    [settings.demo],
  )

  const createEvent = useCallback(
    async (calendar: string, ev: NewEvent) => {
      if (settings.demo) {
        demoEvents.current = [...demoEvents.current, { calendar, ...ev, uid: `demo-${Date.now()}` }]
        return
      }
      if (!conn.current) throw new Error('Inte ansluten')
      const data: Record<string, unknown> = { summary: ev.summary }
      if (ev.allDay) {
        data.start_date = ev.start
        data.end_date = ev.end
      } else {
        data.start_date_time = ev.start
        data.end_date_time = ev.end
      }
      if (ev.description) data.description = ev.description
      if (ev.location) data.location = ev.location
      await haCallService(conn.current, 'calendar', 'create_event', data, { entity_id: calendar })
    },
    [settings.demo],
  )

  const getTodo = useCallback(
    async (entity: string, all = false): Promise<TodoItem[]> => {
      if (settings.demo) return (demoTodos.current[entity] ?? []).filter((i) => all || i.status === 'needs_action')
      if (!conn.current) return []
      const res = (await haCallService(
        conn.current,
        'todo',
        'get_items',
        all ? { status: ['needs_action', 'completed'] } : {},
        { entity_id: entity },
        true,
      )) as { response?: Record<string, { items?: TodoItem[] }> }
      return res?.response?.[entity]?.items ?? []
    },
    [settings.demo],
  )

  const touchDemo = (entity: string) =>
    setEntities((e) =>
      e[entity]
        ? {
            ...e,
            [entity]: {
              ...e[entity],
              state: String((demoTodos.current[entity] ?? []).filter((i) => i.status === 'needs_action').length),
              last_updated: new Date().toISOString(),
            },
          }
        : e,
    )

  const addTodo = useCallback(
    async (entity: string, summary: string, extra: { description?: string; due_date?: string } = {}) => {
      if (settings.demo) {
        demoTodos.current[entity] = [
          ...(demoTodos.current[entity] ?? []),
          { uid: `demo-${Date.now()}`, summary, status: 'needs_action', due: extra.due_date, description: extra.description },
        ]
        touchDemo(entity)
        return
      }
      if (!conn.current) throw new Error('Inte ansluten')
      await haCallService(conn.current, 'todo', 'add_item', { item: summary, ...extra }, { entity_id: entity })
    },
    [settings.demo],
  )

  const updateTodo = useCallback(
    async (entity: string, uid: string, change: { status?: TodoItem['status']; description?: string; rename?: string }) => {
      if (settings.demo) {
        demoTodos.current[entity] = (demoTodos.current[entity] ?? []).map((i) =>
          i.uid === uid
            ? { ...i, status: change.status ?? i.status, description: change.description ?? i.description, summary: change.rename ?? i.summary }
            : i,
        )
        touchDemo(entity)
        return
      }
      if (!conn.current) throw new Error('Inte ansluten')
      await haCallService(conn.current, 'todo', 'update_item', { item: uid, ...change }, { entity_id: entity })
    },
    [settings.demo],
  )

  const removeTodo = useCallback(
    async (entity: string, uids: string[]) => {
      if (!uids.length) return
      if (settings.demo) {
        demoTodos.current[entity] = (demoTodos.current[entity] ?? []).filter((i) => !uids.includes(i.uid))
        touchDemo(entity)
        return
      }
      if (!conn.current) throw new Error('Inte ansluten')
      await haCallService(conn.current, 'todo', 'remove_item', { item: uids }, { entity_id: entity })
    },
    [settings.demo],
  )

  const getForecast = useCallback(
    async (entity: string): Promise<ForecastHour[]> => {
      if (settings.demo) return mockForecast()
      if (!conn.current) return []
      const res = (await haCallService(conn.current, 'weather', 'get_forecasts', { type: 'hourly' }, { entity_id: entity }, true)) as {
        response?: Record<string, { forecast?: ForecastHour[] }>
      }
      return res?.response?.[entity]?.forecast ?? []
    },
    [settings.demo],
  )

  /** Timförbrukning från Tibbers statistik (finns utan Pulse). */
  const getHourly = useCallback(
    async (hours: number) => {
      if (settings.demo) return mockHourly(hours)
      const c = conn.current
      if (!c) return []
      const ids = await c
        .sendMessagePromise<{ statistic_id: string }[]>({ type: 'recorder/list_statistic_ids', statistic_type: 'sum' })
        .catch(() => [])
      const id = ids.map((i) => i.statistic_id).find((i) => i.startsWith('tibber:energy_consumption'))
      if (!id) return []
      type Row = { start: number | string; change?: number | null }
      const res = await c.sendMessagePromise<Record<string, Row[]>>({
        type: 'recorder/statistics_during_period',
        start_time: new Date(Date.now() - hours * 3600_000).toISOString(),
        statistic_ids: [id],
        period: 'hour',
        types: ['change'],
      })
      return (res[id] ?? [])
        .map((r) => ({ t: typeof r.start === 'number' ? r.start : new Date(r.start).getTime(), kwh: r.change ?? NaN }))
        .filter((r) => Number.isFinite(r.kwh))
    },
    [settings.demo],
  )

  /** Förbrukning och kostnad från Tibbers statistik (finns utan Pulse). */
  const getUsage = useCallback(
    async (start: Date, period: 'hour' | 'day'): Promise<Usage[]> => {
      if (settings.demo) return mockUsage(start, period)
      const c = conn.current
      if (!c) return []
      const ids = (
        await c.sendMessagePromise<{ statistic_id: string }[]>({ type: 'recorder/list_statistic_ids', statistic_type: 'sum' }).catch(() => [])
      ).map((i) => i.statistic_id)
      const kwhId = ids.find((i) => i.startsWith('tibber:energy_consumption'))
      const costId = ids.find((i) => i.startsWith('tibber:energy_totalcost'))
      if (!kwhId) return []
      type Row = { start: number | string; change?: number | null }
      const res = await c.sendMessagePromise<Record<string, Row[]>>({
        type: 'recorder/statistics_during_period',
        start_time: start.toISOString(),
        statistic_ids: costId ? [kwhId, costId] : [kwhId],
        period,
        types: ['change'],
      })
      const ts = (r: Row) => (typeof r.start === 'number' ? r.start : new Date(r.start).getTime())
      const costs = new Map((costId ? res[costId] ?? [] : []).map((r) => [ts(r), r.change ?? undefined]))
      return (res[kwhId] ?? [])
        .map((r) => ({ t: ts(r), kwh: r.change ?? NaN, cost: costs.get(ts(r)) ?? undefined }))
        .filter((r) => Number.isFinite(r.kwh))
    },
    [settings.demo],
  )

  /** Energi per period från statistiken för energisensorer (t.ex. Shelly-uttagens "Energi"). */
  const getEnergy = useCallback(
    async (ids: string[], start: Date, period: '5minute' | 'hour' | 'day') => {
      if (settings.demo) return mockEnergy(ids, start, period)
      const c = conn.current
      if (!c || !ids.length) return {}
      type Row = { start: number | string; change?: number | null }
      const res = await c.sendMessagePromise<Record<string, Row[]>>({
        type: 'recorder/statistics_during_period',
        start_time: start.toISOString(),
        statistic_ids: ids,
        period,
        types: ['change'],
        units: { energy: 'kWh' },
      })
      const out: Record<string, { t: number; kwh: number }[]> = {}
      for (const [id, rows] of Object.entries(res))
        out[id] = rows
          .map((r) => ({ t: typeof r.start === 'number' ? r.start : new Date(r.start).getTime(), kwh: r.change ?? 0 }))
          .filter((r) => Number.isFinite(r.kwh) && r.kwh >= 0)
      return out
    },
    [settings.demo],
  )

  /**
   * Kostnad per dag. Tibber lägger in egen statistik (tibber:energy_totalcost_<hem>) som
   * finns även utan Pulse – den används i första hand. Annars dagens maxvärde från en
   * ackumulerande kostnadssensor.
   */
  const getDaily = useCallback(
    async (fallbackId: string, days: number) => {
      if (settings.demo) return mockDailyCost(days)
      const c = conn.current
      if (!c) return []
      const start = new Date()
      start.setHours(0, 0, 0, 0)
      start.setDate(start.getDate() - (days - 1))
      type Row = { start: number | string; max?: number | null; change?: number | null }
      const ids = await c
        .sendMessagePromise<{ statistic_id: string }[]>({ type: 'recorder/list_statistic_ids', statistic_type: 'sum' })
        .catch(() => [])
      const tibberCost = ids.map((i) => i.statistic_id).find((i) => i.startsWith('tibber:energy_totalcost'))
      const id = tibberCost ?? fallbackId
      if (!id) return []
      const res = await c.sendMessagePromise<Record<string, Row[]>>({
        type: 'recorder/statistics_during_period',
        start_time: start.toISOString(),
        statistic_ids: [id],
        period: 'day',
        types: [tibberCost ? 'change' : 'max'],
      })
      return (res[id] ?? [])
        .map((r) => ({ day: typeof r.start === 'number' ? r.start : new Date(r.start).getTime(), cost: (tibberCost ? r.change : r.max) ?? null }))
        .filter((r): r is { day: number; cost: number } => r.cost != null)
    },
    [settings.demo],
  )

  return (
    <Ctx.Provider
      value={{
        status,
        error,
        entities,
        callService,
        getPrices,
        getLogbook,
        getHistory,
        getDaily,
        getEvents,
        createEvent,
        getTodo,
        addTodo,
        updateTodo,
        removeTodo,
        getForecast,
        getHourly,
        getUsage,
        areas,
        userName,
        chatEntity,
        getChat,
        sendChat,
        areaOf,
        deviceOf: settings.demo ? mockDeviceOf : deviceOf,
        getEnergy,
        noise,
        baseUrl: settings.demo ? '' : settings.url.replace(/\/$/, ''),
      }}
    >
      {children}
    </Ctx.Provider>
  )
}

type RegEntity = {
  entity_id?: string
  ei?: string
  area_id?: string | null
  ai?: string | null
  device_id?: string | null
  di?: string | null
  entity_category?: string | null
  ec?: number | null
  hidden_by?: string | null
  hb?: boolean
}

/** Rum och dolda entiteter från HA:s register. Enhetens rum gäller om entiteten saknar eget. */
async function loadRegistries(c: Connection) {
  const [areaList, devices, entityList] = await Promise.all([
    c.sendMessagePromise<{ area_id: string; name: string; icon?: string | null }[]>({ type: 'config/area_registry/list' }),
    c.sendMessagePromise<{ id: string; area_id: string | null; manufacturer?: string | null; model?: string | null }[]>({
      type: 'config/device_registry/list',
    }),
    c.sendMessagePromise<RegEntity[]>({ type: 'config/entity_registry/list' }),
  ])
  const deviceArea = new Map(devices.map((d) => [d.id, d.area_id]))
  const deviceOf: Record<string, string> = {}
  const deviceKind = new Map(devices.map((d) => [d.id, kindFromDevice(d.manufacturer ?? '', d.model ?? '')]))
  const hints: Record<string, MediaKind> = {}
  const areaOf: Record<string, string> = {}
  const noise = new Set<string>()
  for (const e of entityList) {
    const id = e.entity_id ?? e.ei
    if (!id) continue
    if (e.entity_category || e.ec != null || e.hidden_by || e.hb) noise.add(id)
    const dev = e.device_id ?? e.di
    if (dev) deviceOf[id] = dev
    const kind = dev ? deviceKind.get(dev) : undefined
    if (kind && id.startsWith('media_player.')) hints[id] = kind
    const area = e.area_id ?? e.ai ?? (dev ? deviceArea.get(dev) : null)
    if (area) areaOf[id] = area
  }
  const areas = areaList.map((a) => ({ id: a.area_id, name: a.name })).sort((a, b) => a.name.localeCompare(b.name, 'sv'))
  setKindHints(hints)
  return { areas, areaOf, noise, deviceOf }
}
