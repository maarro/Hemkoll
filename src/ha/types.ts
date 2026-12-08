import type { HassEntities, HassEntity } from 'home-assistant-js-websocket'

export type { HassEntities, HassEntity }

export type Status = 'demo' | 'connecting' | 'connected' | 'error' | 'unconfigured'

export interface PricePoint {
  start: string // ISO
  price: number // kr/kWh
}

export interface Area {
  id: string
  name: string
  icon?: string
}

export interface LogEvent {
  when: number // ms
  entity_id: string
  state: string
  name: string
}

export interface CalEvent {
  calendar: string
  summary: string
  start: string // ISO eller datum (heldag)
  end?: string
  allDay: boolean
  location?: string
  description?: string
  uid?: string
}

export interface TodoItem {
  uid: string
  summary: string
  status: 'needs_action' | 'completed'
  due?: string
  description?: string
}

export interface ForecastHour {
  datetime: string
  condition?: string
  precipitation?: number
  precipitation_probability?: number
  temperature?: number
}

export interface NewEvent {
  summary: string
  /** YYYY-MM-DD för heldag, annars ISO med tid */
  start: string
  end: string
  allDay: boolean
  description?: string
  location?: string
}

export interface Usage {
  t: number
  kwh: number
  /** Kostnad i kr, saknas om Tibber inte lagt in kostnadsstatistik */
  cost?: number
}

export interface ChatMessage {
  uid: string
  text: string
  from: string
  /** Tidpunkt i ms, saknas om meddelandet lagts in utanför Hemkoll */
  t?: number
}

export interface Hass {
  /** Lägg in en händelse i en kalender som går att skriva i (calendar.create_event). */
  createEvent: (calendar: string, ev: NewEvent) => Promise<void>
  /** Att-göra-lista: hämta, lägg till, ändra och ta bort. */
  getTodo: (entity: string, all?: boolean) => Promise<TodoItem[]>
  addTodo: (entity: string, summary: string, extra?: { description?: string; due_date?: string }) => Promise<void>
  updateTodo: (entity: string, uid: string, change: { status?: TodoItem['status']; description?: string; rename?: string }) => Promise<void>
  removeTodo: (entity: string, uids: string[]) => Promise<void>
  /** Väderprognos per timme (weather.get_forecasts). */
  getForecast: (entity: string) => Promise<ForecastHour[]>
  /** Namnet på den som är inloggad (HA-användaren som äger token). */
  userName: string
  /** Familjechatten: en att-göra-lista i HA vars namn innehåller "chatt". */
  chatEntity?: string
  getChat: () => Promise<ChatMessage[]>
  sendChat: (text: string) => Promise<void>
  /** Kalenderhändelser via calendar.get_events. */
  getEvents: (calendarIds: string[], start: Date, end: Date) => Promise<CalEvent[]>
  /** Förbrukning per timme (kWh) från Tibbers statistik, äldst först. */
  getHourly: (hours: number) => Promise<{ t: number; kwh: number }[]>
  /** Förbrukning och kostnad per timme eller dag från Tibbers statistik, sedan start. */
  getUsage: (start: Date, period: 'hour' | 'day') => Promise<Usage[]>
  /** Rum från Home Assistant (area registry). Tom lista om inga rum finns. */
  areas: Area[]
  /** entity_id -> area_id. Entiteter som är dolda eller diagnostik saknas här och i ui:t. */
  areaOf: Record<string, string>
  /** entity_id → enhetens id i HA, för att para ihop effekt och energi från samma uttag */
  deviceOf: Record<string, string>
  /** Energi (kWh) per period för valfria energisensorer, från HA:s statistik. Sedan start. */
  getEnergy: (ids: string[], start: Date, period: '5minute' | 'hour' | 'day') => Promise<Record<string, { t: number; kwh: number }[]>>
  /** Entiteter som HA markerat som dolda, inställningar eller diagnostik. */
  noise: Set<string>
  /** Historik för en sensor: [tid ms, värde]. */
  getHistory: (entityId: string, minutes: number) => Promise<[number, number][]>
  /** Dagliga maxvärden från HA:s statistik (t.ex. ackumulerad kostnad per dag). */
  getDaily: (statisticId: string, days: number) => Promise<{ day: number; cost: number }[]>
  /** Logbok (händelser) sedan start, för valda entiteter. */
  getLogbook: (start: Date, entityIds: string[]) => Promise<LogEvent[]>
  status: Status
  /** Adress till HA, för bilder (entity_picture). Tom i demoläge. */
  baseUrl: string
  error?: string
  entities: HassEntities
  callService: (
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: { entity_id: string | string[] },
  ) => Promise<unknown>
  getPrices: () => Promise<PricePoint[]>
}

export interface Settings {
  url: string
  token: string
  demo: boolean
}
