import { ChevronRight, Lamp, LampCeiling, LampDesk, LampFloor, Lightbulb, Power, Sparkles, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useHass } from '../ha/HassProvider'
import { domainOf, lamps, nameOf, num, powerFor, tibber } from '../ha/selectors'
import type { HassEntity, PricePoint } from '../ha/types'
import { kr, priceLevel, priceStats, usePrices } from '../ha/usePrices'
import { watts } from './Tiles'

const dec = (n: number, d = 1) => n.toLocaleString('sv-SE', { minimumFractionDigits: d, maximumFractionDigits: d })

/** Priserna per hel timme, även när Tibber ger kvartspriser. */
function hourly(prices: PricePoint[]) {
  const by = new Map<number, number[]>()
  for (const p of prices) {
    const d = new Date(p.start)
    d.setMinutes(0, 0, 0)
    const k = d.getTime()
    by.set(k, [...(by.get(k) ?? []), p.price])
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([t, v]) => ({ t, price: v.reduce((a, b) => a + b, 0) / v.length }))
}

/** De två färgkorten överst: elpriset just nu och vad huset drar. */
export function ElCards({ onOpen }: { onOpen: () => void }) {
  const { entities } = useHass()
  const { prices } = usePrices()
  const st = priceStats(prices)
  const t = tibber(entities)
  const power = num(t.power)
  const kwh = num(t.consumption)
  const lvl = st?.now !== undefined ? priceLevel(st.now, st.avg) : undefined
  // Mätaren: 12 streck, ett per halv kilowatt upp till 6 kW
  const segs = power === undefined ? 0 : Math.min(12, Math.ceil(power / 500))

  return (
    <div className="el-cards">
      <button className={`mesh price ${lvl?.tone ?? 'none'}`} onClick={onOpen}>
        <span className="mesh-top">
          <span className="mesh-label">Elpris nu</span>
          {lvl && <span className="mesh-badge">{lvl.name}</span>}
        </span>
        <span className="mesh-num">
          {st?.now !== undefined ? kr(st.now) : '–'}
          <small>kr/kWh</small>
        </span>
        <span className="mesh-foot">{st ? `Snittet idag ${kr(st.avg)} kr` : 'Inget pris från Tibber än'}</span>
      </button>
      <button className="mesh power" onClick={onOpen}>
        <span className="mesh-top">
          <span className="mesh-label">Huset drar</span>
        </span>
        <span className="mesh-num">
          {power === undefined ? '–' : power >= 1000 ? dec(power / 1000, 1) : Math.round(power)}
          <small>{power !== undefined && power >= 1000 ? 'kW' : 'W'}</small>
        </span>
        <span className="mesh-foot">{kwh !== undefined ? `${dec(kwh, 1)} kWh idag` : 'Effekt från Tibber Pulse'}</span>
        <span className="mesh-meter" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} className={i < segs ? 'on' : ''} />
          ))}
        </span>
      </button>
    </div>
  )
}

/** Dagens kostnad och priset timme för timme, som höga piller. Nuvarande timme är svart. */
export function PriceDay({ onOpen }: { onOpen: () => void }) {
  const { entities } = useHass()
  const { ahead } = usePrices()
  const [day, setDay] = useState<'today' | 'tomorrow'>('today')
  const t = tibber(entities)
  const cost = num(t.cost)
  const kwh = num(t.consumption)

  const hours = useMemo(() => hourly(ahead), [ahead])
  const pick = (offset: number) => {
    const d = new Date()
    d.setDate(d.getDate() + offset)
    return hours.filter((h) => new Date(h.t).toDateString() === d.toDateString())
  }
  const today = pick(0)
  const tomorrow = pick(1)
  const list = day === 'tomorrow' && tomorrow.length ? tomorrow : today
  const nowH = new Date().setMinutes(0, 0, 0)
  const max = Math.max(...list.map((h) => h.price), 0.01)
  const min = Math.min(...list.map((h) => h.price))
  const avg = list.reduce((a, h) => a + h.price, 0) / Math.max(1, list.length)
  const cheapest = list.find((h) => h.price === min)
  const dearest = list.find((h) => h.price === max)
  const hh = (ms: number) => String(new Date(ms).getHours()).padStart(2, '0')

  return (
    <section className="card usage">
      <div className="usage-head">
        <div>
          <h2>{day === 'today' ? 'Idag' : 'I morgon'}</h2>
          <p className="muted small">{day === 'today' ? 'Kostnad och pris per timme' : 'Pris per timme'}</p>
        </div>
        {tomorrow.length > 0 && (
          <div className="seg-pill" role="tablist">
            <button role="tab" aria-selected={day === 'today'} className={day === 'today' ? 'sel' : ''} onClick={() => setDay('today')}>
              Idag
            </button>
            <button role="tab" aria-selected={day === 'tomorrow'} className={day === 'tomorrow' ? 'sel' : ''} onClick={() => setDay('tomorrow')}>
              I morgon
            </button>
          </div>
        )}
      </div>

      {day === 'today' ? (
        <button className="usage-big" onClick={onOpen}>
          <span className="usage-num">
            {cost !== undefined ? kr(cost) : '–'}
            <small>kr</small>
          </span>
          <span className="muted small">{kwh !== undefined ? `för ${dec(kwh, 1)} kWh hittills idag` : 'Kostnad idag från Tibber'}</span>
        </button>
      ) : (
        <div className="usage-big">
          <span className="usage-num">
            {kr(avg)}
            <small>kr snitt</small>
          </span>
          <span className="muted small">Priset för i morgon kom från Tibber vid 13</span>
        </div>
      )}

      {list.length > 0 ? (
        <>
          <div className="pills" role="img" aria-label={`Elpris per timme. Billigast klockan ${cheapest ? hh(cheapest.t) : ''}, dyrast klockan ${dearest ? hh(dearest.t) : ''}.`}>
            {list.map((h) => {
              const isNow = h.t === nowH
              const past = day === 'today' && h.t < nowH
              const lvl = priceLevel(h.price, avg).tone
              return (
                <span key={h.t} className={`pill-col ${isNow ? 'now' : ''} ${past ? 'past' : ''}`} title={`${hh(h.t)}: ${kr(h.price)} kr`}>
                  <span className={`pill-bar ${lvl}`} style={{ height: `${Math.max(12, (h.price / max) * 100)}%` }} />
                </span>
              )
            })}
          </div>
          <div className="pills-axis" aria-hidden>
            {['00', '06', '12', '18', '23'].map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
          <div className="usage-legend">
            {cheapest && (
              <span>
                <i className="low" /> Billigast kl {hh(cheapest.t)}, {kr(cheapest.price)} kr
              </span>
            )}
            {dearest && (
              <span>
                <i className="high" /> Dyrast kl {hh(dearest.t)}, {kr(dearest.price)} kr
              </span>
            )}
          </div>
        </>
      ) : (
        <p className="muted small">Priserna visas när Tibber är kopplat.</p>
      )}
    </section>
  )
}

function lampIcon(e: HassEntity): LucideIcon {
  const n = nameOf(e).toLowerCase()
  if (/tak|plafond/.test(n)) return LampCeiling
  if (/golv/.test(n)) return LampFloor
  if (/skriv|bord|plats/.test(n)) return LampDesk
  if (/slinga|stjärn|stake/.test(n)) return Sparkles
  if (domainOf(e.entity_id) === 'light') return Lightbulb
  return /uttag/.test(n) ? Power : Lamp
}

/** Lamporna: en rad per lampa, tryck för att tända eller släcka. */
export function LampList({ onAll }: { onAll?: () => void }) {
  const { entities, areas, areaOf, noise, callService } = useHass()
  const areaName = (id: string) => areas.find((a) => a.id === id)?.name ?? ''
  const list = lamps(entities, areaOf, areaName, noise)
  const [busy, setBusy] = useState<string | null>(null)
  if (!list.length) return null
  const on = list.filter((e) => e.state === 'on')

  const toggle = async (e: HassEntity) => {
    setBusy(e.entity_id)
    try {
      await callService('homeassistant', e.state === 'on' ? 'turn_off' : 'turn_on', {}, { entity_id: e.entity_id })
    } finally {
      setBusy(null)
    }
  }
  const all = (turnOn: boolean) =>
    callService('homeassistant', turnOn ? 'turn_on' : 'turn_off', {}, { entity_id: (turnOn ? list : on).map((e) => e.entity_id) })

  return (
    <section className="card lamps">
      <div className="lamps-head">
        <span className="lamps-icon">
          <Lightbulb size={18} aria-hidden />
        </span>
        <div className="lamps-title">
          <h2>Lampor</h2>
          <p className="muted small">{on.length ? `${on.length} av ${list.length} tända` : 'Alla släckta'}</p>
        </div>
        <button className="pill-btn" onClick={() => all(!on.length)}>
          {on.length ? 'Släck alla' : 'Tänd alla'}
        </button>
      </div>
      <ul className="lamp-list">
        {list.map((e) => {
          const lit = e.state === 'on'
          const Icon = lampIcon(e)
          const p = num(powerFor(entities, e.entity_id))
          const room = areaName(areaOf[e.entity_id] ?? '')
          const sub = [room, lit && p !== undefined && p > 0 ? watts(p) : lit ? 'Tänd' : 'Släckt'].filter(Boolean).join(', ')
          return (
            <li key={e.entity_id}>
              <button className={`lamp ${lit ? 'on' : ''}`} onClick={() => toggle(e)} aria-pressed={lit} disabled={busy === e.entity_id}>
                <span className="lamp-icon">
                  <Icon size={18} aria-hidden />
                </span>
                <span className="lamp-text">
                  <span className="lamp-name">{nameOf(e).replace(/\s*\((ikea|deltaco|shelly)\)/i, '').replace(/\s+uttag$/i, '')}</span>
                  <span className="lamp-sub">{sub}</span>
                </span>
                <span className="switch" aria-hidden>
                  <i />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {onAll && (
        <button className="lamps-more" onClick={onAll}>
          Alla enheter per rum <ChevronRight size={16} aria-hidden />
        </button>
      )}
    </section>
  )
}
