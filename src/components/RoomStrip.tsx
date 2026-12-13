import { config } from '../config'
import { useHass } from '../ha/HassProvider'
import { computers, domainOf, nameOf, roomTemperature } from '../ha/selectors'
import type { HassEntity } from '../ha/types'
import { iconFor } from '../ui/icons'
import { CONTROLLABLE } from './EntityTile'

const isActive = (e: HassEntity) =>
  ['on', 'playing', 'paused'].includes(e.state) && !['lock', 'alarm_control_panel'].includes(domainOf(e.entity_id))
const temp = (t?: number) => (t === undefined ? '' : `${t.toLocaleString('sv-SE', { maximumFractionDigits: 1 })}°`)

/** Små rum på Hem: temperatur och ikoner för det som är igång. Tryck för att öppna rummet. */
export function RoomStrip({ openRoom }: { openRoom: (id: string) => void }) {
  const { entities, areas, areaOf, noise } = useHass()
  if (!areas.length) return null
  const pcs = new Set(computers(entities).map((c) => c.entity_id))
  const devices = Object.values(entities).filter(
    (e) => CONTROLLABLE.includes(domainOf(e.entity_id)) && !noise.has(e.entity_id) && !config.hidden.includes(e.entity_id),
  )
  const rooms = areas
    .map((a) => {
      const list = devices.filter((e) => areaOf[e.entity_id] === a.id)
      return { a, on: list.filter(isActive), count: list.length, t: roomTemperature(entities, areaOf, a.id) }
    })
    .filter((r) => r.count || r.t !== undefined)
  if (!rooms.length) return null

  return (
    <section>
      <h2 className="section-title">Rum</h2>
      <div className="mini-rooms">
        {rooms.map(({ a, on, t }) => (
          <button key={a.id} className={`mini-room ${on.length ? 'lit' : ''}`} onClick={() => openRoom(a.id)} aria-label={`${a.name}${t !== undefined ? `, ${temp(t)}` : ''}${on.length ? `, ${on.length} på` : ''}`}>
            <span className="mini-room-name">{a.name}</span>
            <span className="mini-room-row">
              {t !== undefined && <span className="mini-room-temp">{temp(t)}</span>}
              <span className="mini-room-icons" title={on.map((e) => nameOf(e)).join(', ')}>
                {on.slice(0, 3).map((e) => {
                  const Icon = iconFor(e, pcs.has(e.entity_id))
                  return <Icon key={e.entity_id} size={14} strokeWidth={2} aria-hidden />
                })}
                {on.length > 3 && <span className="mini-room-more">+{on.length - 3}</span>}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
