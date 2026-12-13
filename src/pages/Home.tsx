import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useHass } from '../ha/HassProvider'
import { Alerts } from '../components/Alerts'
import { FavRow } from '../components/EntityTile'
import { ApplianceCards, BambuCard, BathroomCard } from '../components/HomeCards'
import { RoomStrip } from '../components/RoomStrip'
import { Scenes } from '../components/Scenes'
import { DayGlance } from '../components/DayGlance'
import { HouseHero } from '../components/HouseHero'
import { ElCards, LampList, PriceDay } from '../components/Dash'
import { useFavorites } from '../ui/favorites'

const MORE_KEY = 'hemkoll.home.more'

/**
 * Hem: huset, elen och lamporna först, eftersom det är det som används mest.
 * Dagen i korthet under lamporna. Rummen, favoriterna, scenerna och resten ligger under Mer längst ner.
 * Larm, lås och kameror finns under Trygghet.
 */
export function Home({
  goEnergy,
  goCalendar,
  goRooms,
  openRoom,
}: {
  goEnergy: () => void
  goCalendar: () => void
  goRooms: () => void
  openRoom: (id: string) => void
}) {
  const { entities } = useHass()
  const favs = useFavorites().map((id) => entities[id]).filter(Boolean)
  const [more, setMore] = useState(() => {
    try {
      return localStorage.getItem(MORE_KEY) === '1'
    } catch {
      return false
    }
  })
  const flip = () => {
    setMore(!more)
    try {
      localStorage.setItem(MORE_KEY, more ? '0' : '1')
    } catch {
      /* privat läge */
    }
  }

  return (
    <div className="stack">
      <HouseHero showPrice={false} />
      <ElCards onOpen={goEnergy} />
      <LampList onAll={goRooms} />
      <DayGlance goCalendar={goCalendar} />
      <PriceDay onOpen={goEnergy} />
      <Alerts />
      <button className={`more-toggle ${more ? 'open' : ''}`} onClick={flip} aria-expanded={more}>
        {more ? 'Visa mindre' : 'Mer: rum, favoriter och scener'}
        <ChevronDown size={18} aria-hidden />
      </button>
      {more && (
        <>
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
        </>
      )}
    </div>
  )
}
