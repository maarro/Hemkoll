# Hemkoll

Egen app för att se och styra hemmet: elförbrukning i realtid (Tibber Pulse), dagens
elpris, uttag (Deltaco, IKEA, Shelly), Sonos, Apple TV, Google TV, Google Home,
PlayStation och datorer. Allt går via **Home Assistant**, så appen pratar bara med ett API.

## Kom igång (demoläge – ingen hårdvara behövs)

```bash
npm install
npm run dev
```

Öppna adressen som visas (även från mobilen på samma wifi). Appen startar i **demoläge**
med låtsasdata för dina prylar.

## Koppla mot riktiga Home Assistant

1. Installera Home Assistant (Green) och lägg till integrationerna:
   **Tibber**, **Shelly**, **IKEA (Matter/Dirigera)**, **Tuya** (Deltaco), **Sonos**,
   **Apple TV**, **Android TV Remote** (Google TV), **Google Cast**,
   **PlayStation Network**, **Wake on LAN**.
2. Profil → Säkerhet → *Långlivade åtkomsttoken* → skapa en token.
3. I appen: Inställningar → fyll i adress + token → Anslut.
4. Justera `src/config.ts` om något inte hittas automatiskt (t.ex. sensorerna för tvättmaskin och torktumlare,
   uttag som ska döljas eller aldrig stängas av).

### Köra appen från Home Assistant (rekommenderat)

```bash
npm run build
# kopiera innehållet i dist/ till /config/www/hemkoll/ på HA (Samba- eller File editor-tillägget)
```

Öppna `http://homeassistant.local/local/hemkoll/index.html` (nyare installationer kör på port 80; äldre använder `:8123`` och lägg till på hemskärmen.
Då behöver du bara klistra in token första gången, och adressen fylls i automatiskt.

## Det som visas automatiskt

Hemkoll letar själv upp det som finns i Home Assistant. Saknas något visas det bara inte.

| Del | Kommer från | Visas på |
| --- | --- | --- |
| Husets puls, elpris, kostnad | Tibber + Pulse KM | Hem, Energi |
| Kostnad per dag, 7 dagar | HA:s statistik för Tibbers kostnadssensor | Energi |
| Väder | Väderintegrationen (Met.no följer med HA) | Hem |
| Vem är hemma | Personer + Home Assistant-appen i mobilen | Hem |
| Larm | Verisure, Sector Alarm, Ajax m.fl. (`alarm_control_panel`) | Hem, Rum |
| Lås | Yale, ID Lock, Nuki m.fl. (`lock`) | Hem, Rum |
| Bambu Lab | ha-bambulab (via Marknadsplatsen/HACS) | Hem medan den skriver ut |
| Badrumsfläkt | Fresh Intellivent SKY (communityintegration) | Hem, Rum |
| Kameror | Reolink, Bambu-kameran m.fl. (`camera`) | Hem, Rum |
| Temperatur per rum | Temperaturgivare som ligger i ett område | Rum |

Namn som inte hittas automatiskt kan sättas i `src/config.ts` (`bambu`, `bathroom`, `appliances`).

## Flikarna

- **Hem:** en daglig översikt. Huset visar vädret ute (moln, regn, snö, dimma, blixt, blåst), utomhustemperaturen och elpriset just nu. Under det *Idag* per person (prov, läxor, sista dagar, konfa, träningar med vem som skjutsar och idrottslektioner – inte vanliga lektioner), sedan det som behöver göras något åt, rummen som små rutor, favoriterna som runda knappar och scenerna. Från kl 18 visas också *Imorgon*.
- **Kalender:** alla kalendrar, skolkortet med prov och läxor, och lektionsscheman.
- **Energi:** effekt, kostnad, tvätt och tork, elpris med billigaste timmen och vad som drar mest.
- **Trygghet:** larm, lås, kameror, internet, batterier, uppdateringar och händelser.
- **Rum** öppnas genom att trycka på ett rum på Hem.

Barnen ställs in i `config.family` i `src/config.ts`; Hemkoll känner igen namnet i kalenderposterna.

**Favoriter:** håll inne på en enhet för att fästa den på startsidan, eller tryck på stjärnan i kontrollvyn. Favoriterna sparas per mobil.

**Scener:** ställs in i `config.scenes` i `src/config.ts`. Varje steg är `on`, `off`, `play`, `pause` eller `lock` på en lista entiteter (eller `'allOn'` = allt som är på). Entiteter som inte finns hoppas över.

**Lås:** låsa med ett tryck. Låsa upp kräver ett andra tryck inom 4 sekunder.

## Styra enheter

Tryck på en högtalare, TV eller konsol under **Enheter** för att öppna kontrollvyn:

- **Sonos:** spela/pausa/nästa, volym, mute, favoriter (Sonos-favoriter visas automatiskt) och *Spela även i* för att gruppera rum.
- **Apple TV:** fjärrkontroll (piltangenter, OK, Tillbaka, Hem, volym) och appar.
- **Google TV:** samma fjärrkontroll plus snabbknappar för appar (`config.tvApps`).
- **Google Home:** spela/pausa, volym.
- **PlayStation:** status via PSN. På/av kräver tillägget PS5-MQTT och `config.consolePower`.

Fjärrkontrollen kräver att `remote.*`-entiteten finns. Den skapas automatiskt av integrationerna Apple TV och Android TV Remote.

## Tvättstugan → Sonos

`homeassistant/packages/hemkoll_tvattstuga.yaml` innehåller automationerna "Tvätten är klar" och "Torken är klar" (en Shelly Plug PM Gen3 per maskin). Instruktioner står överst i filen. Sensornamnen ställs in i `config.appliances` i `src/config.ts`.

## Struktur

```
src/
  config.ts            ← dina entity_id:n och överstyrningar
  ha/HassProvider.tsx  ← WebSocket-anslutning + demoläge
  ha/selectors.ts      ← hittar Tibber, uttag, media, datorer automatiskt
  ha/mock.ts           ← demodata
  components/          ← elprisgraf, enhetsrutor
  pages/               ← Översikt, Enheter, Inställningar
homeassistant/packages ← automationer att lägga i HA
```

## Att tänka på

- **"Stäng av allt"** stänger av alla uttag som är på. Lägg kyl, frys och router i
  `config.hidden` eller använd en Shelly Plug PM (har ingen strömbrytare).
- Tibber har kvartspriser, och grafen hanterar både 15- och 60-minutersintervall.

## Kalendern

Kalenderfliken visar alla `calendar.*` i Home Assistant, en färg per kalender. Lägg in källorna i HA så dyker de upp här:

- **Skolan (Unikum):** Claude läser Unikum-mejlen varje kväll och lägger in prov, läxor och information i Google-kalendern
  *Skola Gry Lo*. Den läggs in i HA med Fjärrkalender (Remote Calendar) och kalenderns *hemliga iCal-adress*.
- **Lagen (SportAdmin):** varje lags kalenderlänk läggs in med Fjärrkalender. Träningar och matcher får "Vem skjutsar?".
- **Lektionsschema (Skola24):** `homeassistant/packages/hemkoll_skola24.yaml` + `homeassistant/skola24/skola24_ics.py`
  hämtar ett öppet klassschema varje natt till en .ics-fil som läggs in med Fjärrkalender. Kalendrar med "Schema"
  i namnet visas bara i kalenderfliken, inte i dagsvyn på Hem. Scheman som kräver inloggning läggs in för hand.
- **Notis kvällen innan:** `homeassistant/packages/hemkoll_kalender.yaml`, kl 19 med morgondagens poster från alla kalendrar (utom lektionsscheman).
- **Påminnelse till den som skjutsar:** `homeassistant/sport/automation_skjuts_paminnelse.yaml`, en trigger per lagkalender.

## Smarta tillägg
- **Idag**: familjekalendern (alla `calendar.*`) och nästa sophämtning (sensor med "sop", "avfall" eller "tömning" i namnet).
- **Kvällsrutin**: från kl 22 (`eveningFrom` i config) föreslås God natt om dörren är olåst eller larmet av.
- **Alla har gått**: varning om larmet är av eller om TV, konsol eller dator står på, med knapp för att stänga av.
- **Uppdateringar**: syns när Home Assistant har nya versioner.
- **Lågt batteri** under 20 % och **Internet nere** (Google Wifi).
- **Energi**: bästa tid att tvätta (`kwh` och `hours` per vitvara i config), standby på natten från Tibbers timstatistik och prognos för månadens kostnad.

## Scener
Scenknapparna på Hem är dina scener och skript i Home Assistant (Inställningar → Automatiseringar och scener).
Skapa eller ändra dem där, så dyker de upp i Hemkoll. Ikonen väljs efter namnet (natt, lämna, hemma, film, morgon, middag, musik, fika, spel).
Vill du dölja en: lägg dess entity_id i `hidden` i config.ts eller dölj entiteten i Home Assistant.
Exempelscenerna i config.ts används bara i demoläget.
