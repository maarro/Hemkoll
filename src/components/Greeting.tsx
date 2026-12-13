import { Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Moon, Sun, Wind, Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'

export const COND: Record<string, [string, typeof Sun]> = {
  sunny: ['Soligt', Sun],
  'clear-night': ['Klart', Moon],
  partlycloudy: ['Halvklart', CloudSun],
  cloudy: ['Mulet', Cloud],
  rainy: ['Regn', CloudRain],
  pouring: ['Skyfall', CloudRain],
  snowy: ['Snö', CloudSnow],
  'snowy-rainy': ['Snöblandat regn', CloudSnow],
  fog: ['Dimma', CloudFog],
  windy: ['Blåsigt', Wind],
  lightning: ['Åska', CloudLightning],
  'lightning-rainy': ['Åska och regn', CloudLightning],
}

function greeting(h: number) {
  if (h < 5) return 'God natt'
  if (h < 10) return 'God morgon'
  if (h < 17) return 'Hej'
  if (h < 23) return 'God kväll'
  return 'God natt'
}

/** Överst på Hem: hälsning och datum. Vädret syns i huset, vem som är hemma under Trygghet. */
export function Greeting({ status, onMore }: { status: string; onMore?: () => void }) {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  const date = now.toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'short' }).replace('.', '')

  return (
    <header className="greet">
      <div>
        <h1>
          {greeting(now.getHours())} <span className="greet-date">{date}</span>
        </h1>
      </div>
      <div className="greet-right">
        {onMore && (
          <button className="icon-btn" onClick={onMore} aria-label="Händelser och inställningar">
            <Settings2 size={18} aria-hidden />
          </button>
        )}
        {status !== 'connected' && <span className={`pill ${status}`}>{status === 'demo' ? 'Demo' : status === 'connecting' ? 'Ansluter' : 'Offline'}</span>}
      </div>
    </header>
  )
}
