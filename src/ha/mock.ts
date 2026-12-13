// Demoläge: låtsas-Home Assistant med dina prylar, så att appen går att
// utveckla och visa innan hårdvaran är på plats.
import type { Area, CalEvent, ChatMessage, ForecastHour, TodoItem, Usage, HassEntities, HassEntity, LogEvent, PricePoint } from './types'

const now = () => new Date().toISOString()

function ent(entity_id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity {
  const t = now()
  return {
    entity_id,
    state,
    attributes,
    last_changed: t,
    last_updated: t,
    context: { id: entity_id, parent_id: null, user_id: null },
  }
}

const W = { unit_of_measurement: 'W', device_class: 'power', state_class: 'measurement' }

// Påhittade kamerabilder för demot (SVG), så att kamerarutorna har något att visa.
const svg = (body: string) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">${body}</svg>`)
const DEMO_CAM_ENTRE = svg(
  '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d2b3a"/><stop offset="1" stop-color="#0d141c"/></linearGradient></defs>' +
    '<rect width="320" height="180" fill="url(#g)"/><rect x="0" y="120" width="320" height="60" fill="#18232f"/>' +
    '<rect x="128" y="40" width="64" height="100" rx="3" fill="#263a4d"/><circle cx="182" cy="92" r="3" fill="#f5b748"/>' +
    '<rect x="40" y="56" width="52" height="40" fill="#f5b748" opacity=".55"/><rect x="230" y="56" width="52" height="40" fill="#f5b748" opacity=".35"/>' +
    '<path d="M0 150 L320 132 L320 180 L0 180Z" fill="#101922"/><text x="8" y="14" font-family="sans-serif" font-size="9" fill="#9fb0c3">ENTRÉ</text>',
)
const DEMO_CAM_PRINTER = svg(
  '<rect width="320" height="180" fill="#11181f"/><rect x="60" y="120" width="200" height="14" fill="#2b3946"/>' +
    '<rect x="120" y="70" width="80" height="50" fill="#e9eef3" opacity=".85"/><rect x="120" y="58" width="80" height="12" fill="#e9eef3" opacity=".45"/>' +
    '<rect x="146" y="20" width="28" height="24" fill="#3a4b5c"/><rect x="157" y="44" width="6" height="12" fill="#f5b748"/>' +
    '<text x="8" y="14" font-family="sans-serif" font-size="9" fill="#9fb0c3">P1S</text>',
)

export function initialMockEntities(): HassEntities {
  const list: HassEntity[] = [
    // Tibber + Pulse
    ent('sensor.power_hemma', '1840', { ...W, friendly_name: 'Effekt hemma' }),
    ent('sensor.electricity_price_hemma', String(currentMockPrice()), {
      unit_of_measurement: 'SEK/kWh',
      friendly_name: 'Elpris',
    }),
    ent('sensor.accumulated_cost_hemma', '18.4', { unit_of_measurement: 'SEK', friendly_name: 'Kostnad idag' }),
    ent('sensor.accumulated_consumption_hemma', '14.2', {
      unit_of_measurement: 'kWh',
      friendly_name: 'Förbrukning idag',
    }),

    // Tvättmaskin på Shelly Plug PM
    ent('sensor.tvattmaskin_power', '1980', { ...W, friendly_name: 'Tvättmaskin' }),
    ...['tvattmaskin', 'torktumlare', 'tv_bank', 'deltaco_vardagsrum', 'kaffebryggare', 'bambu'].map((k) =>
      ent(`sensor.${k}_energy`, String(40 + k.length * 7.3), { device_class: 'energy', state_class: 'total_increasing', unit_of_measurement: 'kWh', friendly_name: 'Energi' }),
    ),
    ent('input_boolean.tvatt_pagar', 'on', { friendly_name: 'Tvätt pågår' }),
    ent('sensor.torktumlare_power', '1', { ...W, friendly_name: 'Torktumlare' }),
    ent('input_boolean.tork_pagar', 'off', { friendly_name: 'Tork pågår' }),

    // Uttag
    ent('switch.tv_bank', 'on', { friendly_name: 'TV-bänk' }),
    ent('sensor.tv_bank_power', '96', { ...W, friendly_name: 'TV-bänk' }),
    ent('switch.deltaco_vardagsrum', 'on', { friendly_name: 'Golvlampa vardagsrum (Deltaco)' }),
    ent('sensor.deltaco_vardagsrum_power', '9', { ...W, friendly_name: 'Golvlampa vardagsrum' }),
    ent('switch.ikea_hall', 'off', { friendly_name: 'Hallampa (IKEA)' }),
    ent('switch.kaffebryggare', 'off', { friendly_name: 'Kaffebryggare' }),
    ent('switch.lampa_skank', 'on', { friendly_name: 'Lampa skänk' }),
    ent('switch.ljusslinga_vardagsrum', 'off', { friendly_name: 'Ljusslinga vardagsrum' }),
    ent('light.taklampa_kok', 'on', { friendly_name: 'Taklampa kök', brightness: 180 }),
    ent('switch.saras_plats_uttag', 'off', { friendly_name: 'Saras plats' }),
    ent('sensor.kaffebryggare_power', '0', { ...W, friendly_name: 'Kaffebryggare' }),

    // Media
    ent('media_player.sonos_vardagsrum', 'playing', {
      friendly_name: 'Sonos Vardagsrum',
      media_title: 'Morgonpasset',
      media_artist: 'Sveriges Radio P3',
      volume_level: 0.22,
      is_volume_muted: false,
      source_list: ['P3', 'P4 Stockholm', 'Spotify: Dagens mix', 'Spotify: Fokus', 'Rix FM'],
      source: 'P3',
      group_members: ['media_player.sonos_vardagsrum'],
    }),
    ent('media_player.sonos_kok', 'idle', {
      friendly_name: 'Sonos Kök',
      volume_level: 0.3,
      is_volume_muted: false,
      source_list: ['P3', 'P4 Stockholm', 'Spotify: Dagens mix', 'Spotify: Fokus', 'Rix FM'],
      group_members: ['media_player.sonos_kok'],
    }),
    ent('media_player.sonos_sovrum', 'idle', {
      friendly_name: 'Sonos Sovrum',
      volume_level: 0.15,
      is_volume_muted: false,
      source_list: ['P3', 'P4 Stockholm', 'Spotify: Dagens mix', 'Spotify: Fokus', 'Rix FM'],
      group_members: ['media_player.sonos_sovrum'],
    }),
    ent('media_player.apple_tv', 'paused', {
      friendly_name: 'Apple TV',
      app_name: 'SVT Play',
      media_title: 'Melodifestivalen',
      volume_level: 0.4,
      source_list: ['SVT Play', 'Netflix', 'YouTube', 'Disney+', 'Spotify', 'TV4 Play'],
    }),
    ent('remote.apple_tv', 'on', { friendly_name: 'Apple TV' }),
    ent('media_player.google_tv', 'playing', {
      friendly_name: 'Google TV',
      app_name: 'YouTube',
      media_title: 'Innebandy – SSL highlights',
      volume_level: 0.35,
      is_volume_muted: false,
    }),
    ent('remote.google_tv', 'on', { friendly_name: 'Google TV' }),
    ent('media_player.google_home_kok', 'idle', { friendly_name: 'Google Home Kök', volume_level: 0.4 }),
    ent('media_player.playstation_5', 'on', { friendly_name: 'PlayStation 5', media_title: 'EA Sports FC 26', app_name: 'Spelar' }),

    // Lås och larm
    ent('lock.ytterdorr', 'unlocked', { friendly_name: 'Ytterdörren' }),
    ent('alarm_control_panel.hemlarm', 'disarmed', { friendly_name: 'Hemlarm', code_format: 'number', code_arm_required: false }),

    // Kalender, sopor och uppdateringar
    ent('calendar.familjen', 'off', { friendly_name: 'Familjen', supported_features: 7 }),
    ent('calendar.sportadmin', 'off', { friendly_name: 'Innebandy F12' }),
    ent('calendar.skola_gry_lo', 'off', { friendly_name: 'Skola Gry Lo' }),
    ent('calendar.schema_lo', 'off', { friendly_name: 'Schema Lo' }),
    ent('calendar.schema_gry', 'off', { friendly_name: 'Schema Gry' }),
    ent('todo.hemkoll_skjuts', '0', { friendly_name: 'Hemkoll skjuts' }),
    ent('person.sara', 'home', { friendly_name: 'Sara' }),
    ent('sensor.sophamtning', new Date(Date.now() + 86400_000).toISOString().slice(0, 10), { device_class: 'date', friendly_name: 'Sophämtning' }),
    ent('update.home_assistant_core_update', 'on', { friendly_name: 'Home Assistant Core', title: 'Home Assistant', latest_version: '2026.12.0' }),

    ent('todo.hemkoll_chatt', '6', { friendly_name: 'Hemkoll chatt' }),

    // Nätverk och batterier
    ent('sensor.google_wifi_status', 'Online', { friendly_name: 'Google Wifi status' }),
    ent('sensor.google_wifi_uptime', '12.4', { unit_of_measurement: 'days', friendly_name: 'Google Wifi drifttid' }),
    ent('sensor.ytterdorr_batteri', '14', { device_class: 'battery', unit_of_measurement: '%', friendly_name: 'Ytterdörren batteri' }),

    // Väder och personer
    ent('weather.forecast_hem', 'snowy', { friendly_name: 'Hem', temperature: -3.4, temperature_unit: '°C' }),
    ent('person.marcus', 'home', { friendly_name: 'Marcus' }),

    // Klimat per rum
    ent('sensor.vardagsrum_temperatur', '21.4', { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Vardagsrum temperatur' }),
    ent('sensor.sovrum_temperatur', '19.2', { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Sovrum temperatur' }),
    ent('sensor.kontor_temperatur', '22.0', { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Kontor temperatur' }),

    // Badrumsfläkt Fresh Intellivent SKY
    ent('sensor.intellivent_sky_humidity', '72', { device_class: 'humidity', unit_of_measurement: '%', friendly_name: 'Badrum luftfuktighet' }),
    ent('sensor.intellivent_sky_temperature', '23.1', { device_class: 'temperature', unit_of_measurement: '°C', friendly_name: 'Badrum temperatur' }),
    ent('fan.intellivent_sky', 'on', { friendly_name: 'Badrumsfläkt', percentage: 60 }),
    ent('switch.intellivent_sky_airing', 'off', { friendly_name: 'Vädring' }),

    // Bambu Lab (ha-bambulab)
    ent('sensor.p1s_print_status', 'running', { friendly_name: 'P1S status' }),
    ent('sensor.p1s_print_progress', '64', { unit_of_measurement: '%', friendly_name: 'P1S progress' }),
    ent('sensor.p1s_remaining_time', '47', { unit_of_measurement: 'min', friendly_name: 'P1S tid kvar' }),
    ent('sensor.p1s_task_name', 'Innebandyklubba-hållare v3', { friendly_name: 'P1S utskrift' }),
    ent('sensor.p1s_nozzle_temperature', '220', { unit_of_measurement: '°C', friendly_name: 'P1S munstycke' }),
    ent('sensor.p1s_bed_temperature', '65', { unit_of_measurement: '°C', friendly_name: 'P1S bädd' }),
    ent('switch.bambu', 'on', { friendly_name: 'Bambu-skrivare' }),
    ent('sensor.bambu_power', '142', { ...W, friendly_name: 'Bambu-skrivare' }),

    // Kameror
    ent('camera.entre', 'idle', { friendly_name: 'Entré', entity_picture: DEMO_CAM_ENTRE }),
    ent('camera.p1s_camera', 'idle', { friendly_name: 'Skrivarkamera', entity_picture: DEMO_CAM_PRINTER }),

    // Datorer (Wake-on-LAN)
    ent('switch.dator_kontor', 'on', { friendly_name: 'Dator kontor' }),
    ent('switch.mac_marcus', 'off', { friendly_name: 'Mac Marcus' }),
  ]
  return Object.fromEntries(list.map((e) => [e.entity_id, e]))
}

/** Typisk svensk vinterdag: dyrt morgon och kväll, billigt natt. Kvartspriser. */
function priceAt(d: Date) {
  const h = d.getHours() + d.getMinutes() / 60
  const morning = Math.exp(-((h - 8) ** 2) / 3) * 1.4
  const evening = Math.exp(-((h - 18) ** 2) / 4) * 1.8
  const base = 0.45 + 0.15 * Math.sin(h / 3)
  return Math.round((base + morning + evening) * 100) / 100
}

export function currentMockPrice() {
  return priceAt(new Date())
}

/** Familjekalendern i demot. */
export function mockEvents(): CalEvent[] {
  const at = (dayOffset: number, h: number, m = 0) => {
    const d = new Date()
    d.setDate(d.getDate() + dayOffset)
    d.setHours(h, m, 0, 0)
    return d.toISOString()
  }
  const ev = (calendar: string, summary: string, day: number, h: number, m: number, mins: number, location?: string): CalEvent => {
    const start = at(day, h, m)
    return { calendar, summary, start, end: new Date(new Date(start).getTime() + mins * 60_000).toISOString(), allDay: false, location, uid: `${calendar}-${day}-${h}-${summary}` }
  }
  const dayStr = (d: number) => {
    const x = new Date()
    x.setDate(x.getDate() + d)
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  }
  return [
    ev('calendar.sportadmin', 'Innebandyträning Gry', 0, 18, 0, 90, 'Påskbergshallen'),
    ev('calendar.schema_lo', 'Idrott och hälsa (Lo)', 0, 13, 5, 60, 'IdA'),
    ev('calendar.schema_lo', 'Matematik (Lo)', 0, 14, 10, 50, 'S09'),
    ev('calendar.schema_lo', 'Engelska (Lo)', 0, 8, 10, 60, 'S04'),
    ev('calendar.schema_lo', 'Lunch (Lo)', 0, 11, 30, 40),
    ev('calendar.schema_gry', 'Svenska 2 (Gry)', 0, 8, 30, 80, 'B12'),
    ev('calendar.schema_gry', 'Naturkunskap (Gry)', 0, 13, 0, 110, 'C03'),
    ev('calendar.schema_gry', 'Matematik 2c (Gry)', 1, 9, 0, 80, 'B10'),
    ev('calendar.schema_lo', 'Svenska (Lo)', 1, 8, 10, 60, 'S04'),
    ev('calendar.schema_lo', 'Bild (Lo)', 1, 13, 0, 90, 'Bi1'),
    ev('calendar.schema_lo', 'Idrott och hälsa (Lo)', 1, 9, 10, 50, 'IdB'),
    ev('calendar.familjen', 'Föräldramöte', 0, 20, 30, 60, 'Skolan'),
    ev('calendar.familjen', 'Tandläkare Elsa', 1, 8, 30, 45),
    ev('calendar.sportadmin', 'Innebandyträning F12', 2, 17, 30, 90, 'Påskbergshallen'),
    ev('calendar.sportadmin', 'Match mot Varla IBK', 4, 10, 0, 120, 'Varla sporthall'),
    ev('calendar.familjen', 'Middag hos mormor', 5, 17, 0, 180),
    { calendar: 'calendar.familjen', summary: 'Lucia i skolan', start: dayStr(3), end: dayStr(4), allDay: true, uid: 'lucia' },
    ev('calendar.sportadmin', 'Innebandyträning F12', 6, 17, 30, 90, 'Påskbergshallen'),
    { calendar: 'calendar.skola_gry_lo', summary: 'Läxa: Tyska, Spanska (Lo)', start: dayStr(1), end: dayStr(2), allDay: true, uid: 'sk1', description: 'Tyska: se Classroom.\nSpanska: verbet ir, s. 46–47.\n\nKälla: Vecka 50 - 12ANK:A' },
    { calendar: 'calendar.skola_gry_lo', summary: 'Biologiprov: kapitel 3 (Lo, 12ANK:A)', start: dayStr(4), end: dayStr(5), allDay: true, uid: 'sk2' },
    { calendar: 'calendar.skola_gry_lo', summary: 'Sista dag: lämna in tillståndslapp (Gry)', start: dayStr(9), end: dayStr(10), allDay: true, uid: 'sk3' },
    { calendar: 'calendar.skola_gry_lo', summary: 'Info: Jul på Rosenfred (Lo, Ankarskolan)', start: dayStr(0), end: dayStr(1), allDay: true, uid: 'sk4' },
  ]
}

/** Att-göra-listor i demot: vem som skjutsar. */
export function mockTodos(): Record<string, TodoItem[]> {
  return {
    'todo.hemkoll_skjuts': [],
  }
}

/** Timprognos i demot: regn mitt på eftermiddagen. */
export function mockForecast(): ForecastHour[] {
  const out: ForecastHour[] = []
  const t = new Date()
  t.setMinutes(0, 0, 0)
  for (let i = 1; i <= 24; i++) {
    const d = new Date(t.getTime() + i * 3600_000)
    const h = d.getHours()
    const rain = h >= 14 && h <= 16
    out.push({ datetime: d.toISOString(), condition: rain ? 'rainy' : 'cloudy', precipitation: rain ? 1.2 : 0, precipitation_probability: rain ? 80 : 10, temperature: 2 })
  }
  return out
}

/** Timförbrukning (kWh): runt 0,35 på natten, toppar på morgon och kväll. */
export function mockHourly(hours: number): { t: number; kwh: number }[] {
  const out: { t: number; kwh: number }[] = []
  const now = new Date()
  now.setMinutes(0, 0, 0)
  for (let i = hours; i > 0; i--) {
    const t = now.getTime() - i * 3600_000
    const h = new Date(t).getHours()
    const base = h >= 1 && h < 6 ? 0.34 : h >= 17 && h < 22 ? 1.6 : h >= 6 && h < 9 ? 1.2 : 0.8
    out.push({ t, kwh: +(base + ((i * 7919) % 10) / 100).toFixed(2) })
  }
  return out
}

/** Demopris för en viss timme: dyrt morgon och kväll, billigt på natten. */
const demoPrice = (t: number) => {
  const d = new Date(t)
  const h = d.getHours()
  const day = Math.floor(t / 86400_000)
  const base = 0.55 + ((day * 37) % 9) / 20
  const shape = h < 5 ? 0.35 : h < 7 ? 0.8 : h < 10 ? 1.7 : h < 16 ? 0.9 : h < 20 ? 1.9 : 0.8
  return +(base * shape).toFixed(3)
}

/** Förbrukning och kostnad per timme eller dag sedan start. */
export function mockUsage(start: Date, period: 'hour' | 'day'): Usage[] {
  const hours: Usage[] = []
  const end = new Date()
  end.setMinutes(0, 0, 0)
  for (let t = new Date(start).setMinutes(0, 0, 0); t < end.getTime(); t += 3600_000) {
    const d = new Date(t)
    const h = d.getHours()
    const weekend = d.getDay() === 0 || d.getDay() === 6
    let kwh = h >= 1 && h < 6 ? 0.34 : h >= 17 && h < 21 ? 1.7 : h >= 6 && h < 9 ? (weekend ? 0.9 : 1.3) : weekend && h >= 10 && h < 15 ? 1.4 : 0.75
    kwh += ((t / 3600_000) * 7919) % 10 / 40
    // Tvätt två kvällar i veckan
    if ((d.getDay() === 2 || d.getDay() === 5) && (h === 18 || h === 19)) kwh += 1.6
    hours.push({ t, kwh: +kwh.toFixed(2), cost: +(kwh * demoPrice(t)).toFixed(2) })
  }
  if (period === 'hour') return hours
  const days = new Map<number, Usage>()
  for (const u of hours) {
    const d = new Date(u.t)
    d.setHours(0, 0, 0, 0)
    const k = d.getTime()
    const cur = days.get(k) ?? { t: k, kwh: 0, cost: 0 }
    cur.kwh += u.kwh
    cur.cost = (cur.cost ?? 0) + (u.cost ?? 0)
    days.set(k, cur)
  }
  return [...days.values()]
}

/** Demo: effekt och energi från samma uttag hör till samma enhet. */
export const mockDeviceOf: Record<string, string> = Object.fromEntries(
  ['tvattmaskin', 'torktumlare', 'tv_bank', 'deltaco_vardagsrum', 'kaffebryggare', 'bambu'].flatMap((k) => [
    [`sensor.${k}_power`, `dev_${k}`],
    [`sensor.${k}_energy`, `dev_${k}`],
    [`switch.${k}`, `dev_${k}`],
  ]),
)

/** Demo: energi per period för uttagen, med rimliga mönster per apparat. */
export function mockEnergy(ids: string[], start: Date, period: '5minute' | 'hour' | 'day') {
  const step = period === '5minute' ? 300_000 : period === 'hour' ? 3600_000 : 86400_000
  const out: Record<string, { t: number; kwh: number }[]> = {}
  for (const id of ids) {
    const rows: { t: number; kwh: number }[] = []
    let t = start.getTime()
    if (period === 'day') t = new Date(start).setHours(0, 0, 0, 0)
    for (; t < Date.now(); t += step) {
      // kWh per timme vid en viss tidpunkt
      const perHour = (ms: number) => {
        const d = new Date(ms)
        const h = d.getHours()
        const day = d.getDay()
        if (id.includes('tvattmaskin')) return (day === 2 || day === 5 || day === 6) && (h === 18 || h === 19) ? 0.55 : 0.002
        if (id.includes('torktumlare')) return (day === 2 || day === 5 || day === 6) && (h === 20 || h === 21) ? 1.2 : 0.002
        if (id.includes('tv_bank')) return h >= 18 && h < 23 ? 0.095 : 0.006
        if (id.includes('deltaco')) return h >= 16 && h < 23 ? 0.009 : 0
        if (id.includes('kaffe')) return h === 7 ? 0.35 : 0.001
        if (id.includes('bambu')) return h >= 9 && h < 15 && day % 2 === 0 ? 0.14 : 0.004
        return 0.02
      }
      let kwh = 0
      if (period === 'day') for (let i = 0; i < 24; i++) kwh += perHour(t + i * 3600_000)
      else kwh = perHour(t) * (step / 3600_000)
      rows.push({ t, kwh: +kwh.toFixed(4) })
    }
    out[id] = rows
  }
  return out
}

/** Familjechatten i demot. */
export function mockChat(): ChatMessage[] {
  const ago = (min: number) => Date.now() - min * 60_000
  return [
    { uid: '1', from: 'Anna', text: 'Kan någon hämta på innebandyn ikväll?', t: ago(26 * 60) },
    { uid: '2', from: 'Marcus', text: 'Jag tar det, slutar 17', t: ago(25 * 60) },
    { uid: '3', from: 'Hemkoll', text: 'Tvätten är klar 🧺', t: ago(180) },
    { uid: '4', from: 'Anna', text: 'Middag kl 18 idag, tacos 🌮', t: ago(95) },
    { uid: '5', from: 'Elsa', text: 'Yes!! 🙌', t: ago(90) },
    { uid: '6', from: 'Anna', text: 'Vi behöver mjölk och bröd om någon åker förbi affären', t: ago(12) },
  ]
}

export function mockPrices(): PricePoint[] {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const out: PricePoint[] = []
  for (let i = 0; i < 192; i++) {
    const d = new Date(start.getTime() + i * 15 * 60_000)
    out.push({ start: d.toISOString(), price: priceAt(d) })
  }
  return out
}

/** Små slumpmässiga ändringar så att demot känns levande. */
export function tick(entities: HassEntities): HassEntities {
  const next = { ...entities }
  const jitter = (id: string, base: number, spread: number) => {
    if (!next[id]) return
    const v = Math.max(0, Math.round(base + (Math.random() - 0.5) * spread))
    next[id] = { ...next[id], state: String(v), last_updated: now() }
  }
  const sw = (id: string) => next[id]?.state === 'on'
  const washing = next['input_boolean.tvatt_pagar']?.state === 'on'
  jitter('sensor.tvattmaskin_power', washing ? 1900 : 1, washing ? 300 : 1)
  const drying = next['input_boolean.tork_pagar']?.state === 'on'
  jitter('sensor.torktumlare_power', drying ? 750 : 1, drying ? 120 : 1)
  jitter('sensor.tv_bank_power', sw('switch.tv_bank') ? 95 : 0, sw('switch.tv_bank') ? 10 : 0)
  jitter('sensor.deltaco_vardagsrum_power', sw('switch.deltaco_vardagsrum') ? 9 : 0, 1)
  jitter('sensor.kaffebryggare_power', sw('switch.kaffebryggare') ? 1100 : 0, sw('switch.kaffebryggare') ? 40 : 0)
  const parts = ['sensor.tvattmaskin_power', 'sensor.torktumlare_power','sensor.tv_bank_power', 'sensor.deltaco_vardagsrum_power', 'sensor.kaffebryggare_power']
    .map((id) => Number(next[id]?.state ?? 0))
    .reduce((a, b) => a + b, 0)
  jitter('sensor.power_hemma', 650 + parts, 80)
  jitter('sensor.bambu_power', sw('switch.bambu') ? 140 : 0, sw('switch.bambu') ? 30 : 0)
  if (next['switch.intellivent_sky_airing']?.state === 'on') jitter('sensor.intellivent_sky_humidity', 55, 2)
  next['sensor.electricity_price_hemma'] = {
    ...next['sensor.electricity_price_hemma'],
    state: String(currentMockPrice()),
  }
  return next
}

/** Fejkad tjänsteanrop: slå av/på och styr media. */
export function mockService(
  entities: HassEntities,
  domain: string,
  service: string,
  data: Record<string, unknown> = {},
  target?: { entity_id: string | string[] },
): HassEntities {
  const ids = ([] as string[]).concat(target?.entity_id ?? (data.entity_id as string) ?? [])
  const next = { ...entities }
  for (const id of ids) {
    const e = next[id]
    if (!e) continue
    let state = e.state
    const attributes = { ...e.attributes }
    if (service === 'turn_on') state = e.entity_id.startsWith('media_player') ? 'idle' : 'on'
    if (service === 'turn_off') state = 'off'
    if (domain === 'lock' && service === 'lock') state = 'locked'
    if (domain === 'lock' && service === 'unlock') state = 'unlocked'
    if (domain === 'alarm_control_panel') {
      if (service === 'alarm_disarm') state = data.code === '1234' ? 'disarmed' : e.state
      if (service === 'alarm_arm_away') state = 'armed_away'
      if (service === 'alarm_arm_home') state = 'armed_home'
      if (service === 'alarm_arm_night') state = 'armed_night'
    }
    if (service === 'toggle') state = e.state === 'off' ? 'on' : 'off'
    if (service === 'media_play_pause') state = e.state === 'playing' ? 'paused' : 'playing'
    if (service === 'volume_set') attributes.volume_level = data.volume_level
    if (service === 'volume_mute') attributes.is_volume_muted = data.is_volume_muted
    if (service === 'select_source') {
      attributes.source = data.source
      if (id.includes('tv')) attributes.app_name = data.source
      attributes.media_title = String(data.source)
      attributes.media_artist = undefined
      state = 'playing'
    }
    if (service === 'media_next_track' || service === 'media_previous_track') {
      const songs = ['Nästa låt', 'Ett annat spår', 'Morgonpasset']
      attributes.media_title = songs[Math.floor(Math.random() * songs.length)]
    }
    if (service === 'join') {
      const members = new Set([id, ...((data.group_members as string[]) ?? [])])
      for (const m of members) if (next[m]) next[m] = { ...next[m], attributes: { ...next[m].attributes, group_members: [...members] } }
      Object.assign(attributes, { group_members: [...members] })
    }
    if (service === 'unjoin') {
      for (const other of Object.values(next)) {
        const gm = other.attributes.group_members as string[] | undefined
        if (gm?.includes(id) && other.entity_id !== id)
          next[other.entity_id] = { ...other, attributes: { ...other.attributes, group_members: gm.filter((x) => x !== id) } }
      }
      attributes.group_members = [id]
    }
    if (domain === 'remote' && service === 'turn_on' && data.activity) {
      const tv = next[id.replace('remote.', 'media_player.')]
      if (tv) next[tv.entity_id] = { ...tv, state: 'playing', attributes: { ...tv.attributes, app_name: String(data.activity).replace(/^https?:\/\/(www\.)?/, '').replace('com.netflix.ninja', 'Netflix') } }
    }
    if (domain === 'remote') continue // fjärrkontrollen själv ändrar inte läge
    next[id] = { ...next[id], ...{ state, attributes: { ...next[id].attributes, ...attributes } }, last_changed: now(), last_updated: now() }
  }
  return next
}

export const mockAreas: Area[] = [
  { id: 'vardagsrum', name: 'Vardagsrum', icon: '🛋️' },
  { id: 'kok', name: 'Kök', icon: '🍳' },
  { id: 'sovrum', name: 'Sovrum', icon: '🛏️' },
  { id: 'kontor', name: 'Kontor', icon: '💻' },
  { id: 'tvattstuga', name: 'Tvättstuga', icon: '🧺' },
  { id: 'hall', name: 'Hall', icon: '🚪' },
  { id: 'badrum', name: 'Badrum', icon: '🛁' },
]

export const mockAreaOf: Record<string, string> = {
  'switch.tv_bank': 'vardagsrum',
  'switch.deltaco_vardagsrum': 'vardagsrum',
  'media_player.sonos_vardagsrum': 'vardagsrum',
  'media_player.apple_tv': 'vardagsrum',
  'media_player.playstation_5': 'vardagsrum',
  'media_player.sonos_kok': 'kok',
  'media_player.google_home_kok': 'kok',
  'switch.kaffebryggare': 'kok',
  'media_player.sonos_sovrum': 'sovrum',
  'media_player.google_tv': 'sovrum',
  'switch.dator_kontor': 'kontor',
  'switch.mac_marcus': 'kontor',
  'sensor.tvattmaskin_power': 'tvattstuga',
  'sensor.torktumlare_power': 'tvattstuga',
  'switch.ikea_hall': 'hall',
  'switch.lampa_skank': 'hall',
  'switch.ljusslinga_vardagsrum': 'vardagsrum',
  'light.taklampa_kok': 'kok',
  'switch.saras_plats_uttag': 'sovrum',
  'lock.ytterdorr': 'hall',
  'alarm_control_panel.hemlarm': 'hall',
  'camera.entre': 'hall',
  'sensor.vardagsrum_temperatur': 'vardagsrum',
  'sensor.sovrum_temperatur': 'sovrum',
  'sensor.kontor_temperatur': 'kontor',
  'switch.bambu': 'kontor',
  'sensor.bambu_power': 'kontor',
  'camera.p1s_camera': 'kontor',
  'fan.intellivent_sky': 'badrum',
  'switch.intellivent_sky_airing': 'badrum',
  'sensor.intellivent_sky_humidity': 'badrum',
  'sensor.intellivent_sky_temperature': 'badrum',
}

/** Påhittad logbok för senaste dygnet. */
export function mockLogbook(start: Date): LogEvent[] {
  const now = Date.now()
  const ago = (min: number) => now - min * 60_000
  const list: LogEvent[] = [
    { when: ago(12), entity_id: 'lock.ytterdorr', state: 'unlocked', name: 'Ytterdörren' },
    { when: ago(38), entity_id: 'input_boolean.tvatt_pagar', state: 'on', name: 'Tvätt pågår' },
    { when: ago(95), entity_id: 'input_boolean.tork_pagar', state: 'off', name: 'Tork pågår' },
    { when: ago(170), entity_id: 'input_boolean.tork_pagar', state: 'on', name: 'Tork pågår' },
    { when: ago(185), entity_id: 'input_boolean.tvatt_pagar', state: 'off', name: 'Tvätt pågår' },
    { when: ago(290), entity_id: 'input_boolean.tvatt_pagar', state: 'on', name: 'Tvätt pågår' },
    { when: ago(540), entity_id: 'lock.ytterdorr', state: 'locked', name: 'Ytterdörren' },
    { when: ago(610), entity_id: 'lock.ytterdorr', state: 'unlocked', name: 'Ytterdörren' },
    { when: ago(900), entity_id: 'lock.ytterdorr', state: 'locked', name: 'Ytterdörren' },
  ]
  return list.filter((e) => e.when >= start.getTime())
}

/** Effekt senaste timmen, en punkt per minut. */
export function mockPowerHistory(minutes: number): [number, number][] {
  const now = Date.now()
  const out: [number, number][] = []
  for (let i = minutes; i >= 0; i--) {
    const t = now - i * 60_000
    const washing = i < 38 ? 1900 + Math.sin(i / 2) * 250 : 0
    const kettle = i > 44 && i < 48 ? 2100 : 0
    out.push([t, Math.round(620 + Math.sin(i / 6) * 90 + washing + kettle + Math.random() * 60)])
  }
  return out
}

/** Kostnad per dag (kr) de senaste dagarna, idag sist. */
export function mockDailyCost(days: number): { day: number; cost: number }[] {
  const out: { day: number; cost: number }[] = []
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const base = [38.2, 42.9, 35.1, 51.7, 46.4, 33.8, 18.4, 29.5, 44.1, 39.9]
  for (let i = days - 1; i >= 0; i--) out.push({ day: today.getTime() - i * 86_400_000, cost: i === 0 ? 18.4 : base[i % base.length] })
  return out
}
