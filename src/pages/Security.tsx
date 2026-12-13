import { useHass } from '../ha/HassProvider'
import { Alerts } from '../components/Alerts'
import { TileGrid } from '../components/EntityTile'
import { AlarmCard, CameraStrip, NetworkCard } from '../components/HomeCards'
import { domainOf } from '../ha/selectors'
import { Events } from './Events'

/** Trygghet: larm, lås, kameror, internet, batterier och vad som hänt senaste dygnen. */
export function Security() {
  const { entities } = useHass()
  const locks = Object.values(entities).filter((e) => domainOf(e.entity_id) === 'lock')
  return (
    <div className="stack">
      <Alerts scope="security" />
      <div className="status-row">
        <AlarmCard />
        <NetworkCard />
      </div>
      {locks.length > 0 && (
        <section>
          <h2 className="section-title">Lås</h2>
          <TileGrid list={locks} />
        </section>
      )}
      <CameraStrip />
      <section>
        <h2 className="section-title">Händelser</h2>
        <Events />
      </section>
    </div>
  )
}
