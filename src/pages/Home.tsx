import { useHass } from '../ha/HassProvider'
import { Alerts } from '../components/Alerts'
import { FavRow } from '../components/EntityTile'
import { ApplianceCards, BambuCard, BathroomCard } from '../components/HomeCards'
import { RoomStrip } from '../components/RoomStrip'
import { Scenes } from '../components/Scenes'
import { Today } from '../components/Today'
import { HouseHero } from '../components/HouseHero'
import { useFavorites } from '../ui/favorites'

/**
 * Hem, en daglig översikt: huset med väder och elpris, det viktiga idag per person,
 * det som behöver göras något åt, rummen, favoriterna och scenerna.
 * Larm, lås och kameror finns under Trygghet.
 */
export function Home({ goEnergy, goCalendar, openRoom }: { goEnergy: () => void; goCalendar: () => void; openRoom: (id: string) => void }) {
  const { entities } = useHass()
  const favs = useFavorites().map((id) => entities[id]).filter(Boolean)

  return (
    <div className="stack">
      <HouseHero onPrice={goEnergy} />
      <Today goCalendar={goCalendar} />
      <Alerts />
      <RoomStrip openRoom={openRoom} />
      <section>
        <h2 className="section-title">Favoriter</h2>
        {favs.length ? <FavRow list={favs} /> : <p className="empty">Håll inne på en enhet i ett rum för att fästa den här.</p>}
      </section>
      <Scenes />
      <BambuCard />
      <div className="status-row">
        <BathroomCard />
        <ApplianceCards />
      </div>
    </div>
  )
}
