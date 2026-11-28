import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, MapPinned } from 'lucide-react'
import { days, shortDate } from './activity'
import type { MapCity, Rental } from './activity'
import { CityStreetMap } from './CityStreetMap'

type Point = [number, number]
const markers: { city: MapCity; location: Point; offset: Point }[] = [
  { city: 'Munich', location: [11.58,48.14], offset: [-5,10] },
  { city: 'Vienna', location: [16.37,48.21], offset: [0,11] },
  { city: 'Nuremberg', location: [11.08,49.45], offset: [6,-3] },
  { city: 'Frankfurt', location: [8.68,50.11], offset: [-6,-5] },
]

// Simplified coastlines in longitude/latitude. Only rental cities represent trip data.
const land: Point[][] = [
  [[-8.9,37],[-8.8,38.4],[-9.5,38.7],[-9.4,39.4],[-8.7,40.3],[-8.9,41.8],[-9.3,43],[-8,43.8],[-4.3,43.4],[-1.8,43.4],[-1.2,44.6],[-1.1,45.6],[-1.8,46.6],[-2,47],[-3.2,47.7],[-4.8,48],[-4.6,48.6],[-3.5,48.9],[-2,48.6],[-1.5,48.7],[-1.9,49.7],[-1.2,49.7],[-1.1,49.3],[0.2,49.4],[1.5,50.1],[1.6,50.9],[3.4,51.4],[4.1,52],[4.7,53],[5.3,53.4],[7,53.6],[8.2,53.5],[8.9,54],[8.6,54.9],[8.1,55.6],[8.2,56.7],[9.8,57.6],[10.6,57.7],[10.3,56.6],[10.9,56.5],[9.8,55.5],[9.9,54.8],[10.8,54.3],[11,54],[12,54.2],[13.4,54.6],[14.2,53.9],[16.5,54.5],[18.3,54.8],[18.8,54.4],[20,54.6],[23,55],[26,56],[28,36],[22,37],[19,41],[16.7,43],[14.4,45.4],[13,45.7],[12.2,45.3],[12.4,44.2],[13.6,43.5],[15.2,41.9],[16,41.8],[16.1,41.4],[18.5,40.2],[18.4,39.8],[17,40.4],[16.6,39.9],[17.2,39.3],[16,37.9],[15.6,38.1],[16.1,39.7],[15.6,40.1],[14.5,40.6],[13.9,41.2],[12.4,41.8],[11.1,42.4],[10.2,43.9],[8.9,44.4],[7.6,43.8],[6.2,43.1],[5,43.3],[4.1,43.6],[3,42.8],[3.2,42.3],[2,41.3],[0.8,40.8],[0.1,39.9],[-0.3,39.4],[0.2,38.7],[-0.7,37.9],[-1.7,37.4],[-2.2,36.8],[-4.4,36.7],[-5.6,36],[-6.4,36.6],[-7,37.2],[-8,37],[-9,37]],
  [[-5.7,50.1],[-5,50.6],[-4.4,51],[-3.1,51.2],[-4.9,51.6],[-5.3,51.9],[-4.1,52.5],[-4.7,52.9],[-4.4,53.4],[-3.1,53.3],[-3.1,54.1],[-3.6,54.5],[-3.1,54.9],[-4.8,54.6],[-5.7,55.3],[-5.1,55.8],[-6.1,56.6],[-5.5,57.4],[-5,58.6],[-3,58.6],[-4,57.7],[-2,57.6],[-1.8,57],[-2.6,56.3],[-3.3,56],[-2,55.9],[-1.5,55.1],[-0.2,54.1],[0.3,53.6],[0.3,52.9],[1.1,53],[1.7,52.5],[1.2,51.9],[0.6,51.5],[1.4,51.3],[1,51],[0.2,50.8],[-1.4,50.7],[-2.5,50.6],[-3.7,50.2],[-4.4,50.4]],
  [[-10.5,51.5],[-9.5,53],[-10.2,53.5],[-10,54.2],[-8.5,54.3],[-8.2,55.2],[-7.1,55.4],[-6.1,55.2],[-5.4,54.5],[-6.1,53.9],[-6,52.9],[-6.4,52.2],[-8,51.8]],
  [[12,59],[11.8,57.5],[12.9,56.6],[12.5,56.2],[13,55.4],[14.4,55.4],[14.8,56.1],[16.1,56.2],[17,57.6],[18.5,59]],
  [[8.6,42.5],[9.4,43],[9.5,42.1],[9.2,41.4],[8.7,41.6]],
  [[8.2,40.9],[9.3,41.2],[9.8,40.3],[9.5,39.1],[8.4,39],[8.5,39.9]],
]
const project = ([lon, lat]: Point): Point => [(lon + 14) * 13.2, (58 - lat) * 18]
const outlines = land.map(points => 'M' + points.map(point => project(point).join(',')).join(' L') + ' Z')

const borders: Point[][] = [
  [[6.1,50.9],[6.5,49.8],[8.2,49],[7.6,47.6],[9.5,47.5],[10.2,47.3],[11,47.4],[12.2,47.7],[13,47.5],[12.8,48.2],[13.8,48.8],[12.2,50.2],[13.1,50.5],[14.8,50.9],[14.6,51.8],[14.1,52.9],[14.2,53.9]],
  [[13.8,48.8],[15,49],[16.1,48.75],[16.9,48.65],[17.1,48.1],[16.4,47.7],[16.5,47],[15.8,46.7],[14.5,46.4],[12.3,46.8],[11.2,47],[10.4,46.9],[9.5,47.5]],
  [[12.2,50.2],[12.5,50.4],[13.1,50.5]],
]

function cityStats(city: MapCity, history: readonly Rental[]) {
  let drives = 0, pickups = 0, returns = 0
  let last: Rental | undefined
  const stations = new Map<string, number>()
  for (const rental of history) {
    const stop = rental.mapActivity?.find(stop => stop.city === city)
    if (!stop) continue
    drives += stop.drivesThrough
    if (stop.pickup) pickups++
    if (stop.dropoff) returns++
    for (const station of [stop.pickup, stop.dropoff]) {
      if (station) stations.set(station, (stations.get(station) ?? 0) + 1)
    }
    if (!last || last.start < rental.start) last = rental
  }
  const favourite = [...stations].sort((a,b) => b[1] - a[1])[0]?.[0]
  return { drives, pickups, returns, last, favourite }
}

export function TripMap({ history, year }: { history: readonly Rental[]; year: string }) {
  const [selected, setSelected] = useState(markers[0])
  const [zoomed, setZoomed] = useState(false)
  const back = useRef<HTMLButtonElement>(null)
  const trigger = useRef<SVGGElement | null>(null)
  useLayoutEffect(() => {
    const target = zoomed ? back.current : trigger.current
    target?.focus({ preventScroll: true })
  }, [selected, zoomed])

  const { city, location } = selected
  const [x,y] = project(location)
  const stats = cityStats(city, history)

  return <section className="dash-tile atlas-tile" data-zoomed={zoomed}
    aria-labelledby="map-title" onKeyDown={event => {
      if (zoomed && event.key === 'Escape') setZoomed(false)
    }}>
    <div className="atlas-toolbar">
      <div className="dash-tile-label"><MapPinned size={17} /><h2 id="map-title">Trip map</h2></div>
      {zoomed && <button className="atlas-back" type="button" ref={back} onClick={() => setZoomed(false)}><ArrowLeft size={14} />Back to Europe</button>}
    </div>
    <div className="atlas-stage">
      <div className="atlas-overview" inert={zoomed} aria-hidden={zoomed}>
        <svg className="atlas-map" viewBox="238 77 204 155" role="group" aria-label="Choose a city in Europe">
          <defs><pattern id="atlas-grid" width="15" height="15" patternUnits="userSpaceOnUse"><path d="M15 0H0V15" fill="none" stroke="#abb2a6" strokeWidth=".25" /></pattern></defs>
          <g className="atlas-camera" style={{ transform: zoomed ? `translate(340px,154.5px) scale(5) translate(${-x}px,${-y}px)` : 'none' }}>
            <rect width="480" height="385" fill="#dedfd7" />
            {outlines.map(path => <path key={path} d={path} fill="#f4f3eb" stroke="#b6bcaf" strokeWidth=".55" />)}
            {borders.map((points,i) => <polyline key={i} points={points.map(point=>project(point).join(',')).join(' ')} fill="none" stroke="#c4c6bb" strokeWidth=".65" />)}
            <rect width="480" height="385" fill="url(#atlas-grid)" />
            <g className="atlas-country" aria-hidden="true"><text x="300" y="115">GERMANY</text><text x="374" y="145">CZECHIA</text><text x="353" y="190">AUSTRIA</text></g>
            {markers.map(marker => {
              const [px,py] = project(marker.location)
              const [dx,dy] = marker.offset
              function select(node: SVGGElement) {
                trigger.current = node
                setSelected(marker)
                setZoomed(true)
              }
              return <g key={marker.city} className="atlas-pin" transform={`translate(${px} ${py})`}
                role="button" tabIndex={zoomed ? -1 : 0} aria-label={'Explore ' + marker.city}
                onClick={event => select(event.currentTarget)} onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    select(event.currentTarget)
                  }
                }}>
                <circle r="8" fill="transparent" /><circle className="atlas-pin-ring" r="4.8" /><circle r="2.55" fill="#fb6600" stroke="#282b23" strokeWidth=".6" />
                <text x={dx} y={dy} textAnchor={dx < 0 ? 'end' : 'start'}>{marker.city}</text>
              </g>
            })}
          </g>
        </svg>
        <p className="atlas-hint"><span className="atlas-key" /> Select a city</p>
      </div>
      <div className="atlas-detail" inert={!zoomed} aria-hidden={!zoomed}>
        <header className="atlas-city-heading"><h3>{city}</h3><span>{year}</span></header>
        <CityStreetMap city={city} showRoute={stats.drives > 0} />
        <dl className="atlas-counts">
          <div><dt>Drives through</dt><dd>{stats.drives}</dd></div>
          <div><dt>Pick-ups</dt><dd>{stats.pickups}</dd></div>
          <div><dt>Returns</dt><dd>{stats.returns}</dd></div>
        </dl>
        <dl className="atlas-facts">
          <div><dt>Last rental</dt><dd>{stats.last ? <>{stats.last.model}<small>{shortDate(stats.last.start)} · {days(stats.last)} days</small></> : 'No rental this year'}</dd></div>
          <div><dt>Favourite station</dt><dd>{stats.favourite ?? 'No station used'}</dd></div>
        </dl>
      </div>
    </div>
  </section>
}
