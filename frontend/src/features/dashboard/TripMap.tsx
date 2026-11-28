import { MapPinned } from 'lucide-react'

type Point = [number, number]
const cities: Record<string, { location: Point; offset: Point }> = {
  Lisbon: { location: [-9.14, 38.72], offset: [10, -8] },
  Amsterdam: { location: [4.90, 52.37], offset: [-12, 12] },
  Hamburg: { location: [9.99, 53.55], offset: [-10, -12] },
  Berlin: { location: [13.40, 52.52], offset: [12, -6] },
  Stuttgart: { location: [9.18, 48.78], offset: [-10, -8] },
  Munich: { location: [11.58, 48.14], offset: [-8, 21] },
  Vienna: { location: [16.37, 48.21], offset: [12, 8] },
}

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

export function TripMap({ places, year }: { places: string[]; year: string }) {
  return <section className="dash-tile atlas-tile">
    <div className="dash-tile-label"><MapPinned size={17} /><h2>Trip map</h2></div>
    <svg className="atlas-map" viewBox="0 0 480 385" role="img" aria-label={places.length ? 'Rental cities: ' + places.join(', ') : 'No rental cities in ' + year}>
      <defs><pattern id="atlas-grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0H0V44" fill="none" stroke="#abb2a6" strokeWidth=".8" /></pattern></defs>
      <rect width="480" height="385" fill="#dedfd7" />
      {outlines.map(path => <path key={path} d={path} fill="#f4f3eb" stroke="#b6bcaf" strokeWidth=".95" />)}
      <rect width="480" height="385" fill="url(#atlas-grid)" opacity=".55" />
      {places.map(city => {
        const { location, offset: [dx, dy] } = cities[city]
        const [x, y] = project(location)
        return <g key={city} transform={`translate(${x} ${y})`}>
          <circle r="8" fill="#ff6700" fillOpacity=".18" /><circle r="3.8" fill="#ff6400" stroke="#171a15" strokeWidth="1.2" />
          <text x={dx} y={dy} textAnchor={dx < 0 ? 'end' : 'start'}>{city}</text>
        </g>
      })}
    </svg>
    <div className="atlas-caption"><span className="atlas-key" />Rental cities <strong>{String(places.length).padStart(2,'0')}</strong></div>
  </section>
}
