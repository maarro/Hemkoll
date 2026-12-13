import { useHass } from '../ha/HassProvider'
import { Alerts } from '../components/Alerts'
import { TileGrid } from '../components/EntityTile'
import { AlarmCard, CameraStrip, NetworkCard } from '../components/HomeCards'
import { domainOf, nameOf, persons } from '../ha/selectors'
import { Events } from './Events'

/** Trygghet: larm, lås, kameror, vem som är hemma, internet, batterier och vad som hänt senaste dygnen. */
export function Security() {
  const { entities } = useHass()
  const locks = Object.values(entities).filter((e) => domainOf(e.entity_id) === 'lock')
  const people = persons(entities)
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
      {people.length > 0 && (
        <section>
          <h2 className="section-title">Hemma</h2>
          <div className="card presence">
            {people.map((p) => {
              const home = p.state === 'home'
              return (
                <div key={p.entity_id} className="presence-row">
                  <span className={`avatar ${home ? 'home' : 'away'}`}>{nameOf(p).slice(0, 1)}</span>
                  <span className="presence-name">{nameOf(p)}</span>
                  <span className={`presence-state ${home ? 'home' : ''}`}>{home ? 'Hemma' : p.state === 'not_home' ? 'Borta' : p.state}</span>
                </div>
              )
            })}
            <p className="muted small">Hämtas från telefonernas position i Home Assistant.</p>
          </div>
        </section>
      )}
      <section>
        <h2 className="section-title">Händelser</h2>
        <Events />
      </section>
    </div>
  )
}
