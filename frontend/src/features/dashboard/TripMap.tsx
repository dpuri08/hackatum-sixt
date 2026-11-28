import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, MapPinned } from 'lucide-react'
import { days, shortDate } from './activity'
import type { MapCity, Rental } from './activity'
import { mapCities } from './cityMapData'
import type { CityMapEntry } from './cityMapData'
import { createRentalMap } from './rentalMap.js'
import type { RentalMapView } from './rentalMap.js'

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
  const [city, setCity] = useState<CityMapEntry | null>(null)
  const [open, setOpen] = useState(false)
  const selected = open ? city : null
  const chooseCity = useCallback((entry: CityMapEntry) => {
    setCity(entry)
    setOpen(true)
  }, [])
  const [attempt, retry] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const container = useRef<HTMLDivElement>(null)
  const view = useRef<RentalMapView | null>(null)
  const back = useRef<HTMLButtonElement>(null)
  const fallback = useRef<HTMLDivElement>(null)
  const previous = useRef<MapCity | null>(null)
  const stats = city && cityStats(city.city, history)
  const showRoute = Boolean(stats?.drives)

  useEffect(() => {
    const abort = new AbortController()
    const timer = window.setTimeout(() => setStatus('error'), 16000)
    createRentalMap(container.current!, mapCities, chooseCity, abort.signal, available => {
      if (abort.signal.aborted) return
      clearTimeout(timer)
      setStatus(available ? 'ready' : 'error')
    }).then(map => {
      if (abort.signal.aborted) map.remove()
      else view.current = map
    }).catch(() => {
      clearTimeout(timer)
      if (!abort.signal.aborted) setStatus('error')
    })
    return () => {
      abort.abort()
      clearTimeout(timer)
      view.current?.remove()
      view.current = null
    }
  }, [attempt, chooseCity])

  useLayoutEffect(() => {
    view.current?.show(selected, showRoute)
  }, [selected, showRoute, status])

  useLayoutEffect(() => {
    if (selected) {
      previous.current = selected.city
      back.current?.focus({ preventScroll: true })
    } else if (previous.current) {
      view.current?.focus(previous.current)
      fallback.current?.querySelector<HTMLButtonElement>(`[data-city="${previous.current}"]`)?.focus({ preventScroll: true })
    }
  }, [selected])

  return <section className="dash-tile atlas-tile" aria-labelledby="map-title"
    onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
    <div className="atlas-toolbar">
      <div className="dash-tile-label"><MapPinned size={17} /><h2 id="map-title">Trip map</h2></div>
      {selected && <button className="atlas-back" type="button" ref={back} onClick={() => setOpen(false)}><ArrowLeft size={14} />Back to Europe</button>}
    </div>
    <div className="atlas-body" data-city-open={open}>
      <div className="atlas-canvas" ref={container} aria-label="Rental trip map" />
      {city && <header className="atlas-city-heading" aria-hidden={!open}>
        <img src={city.photo} alt="" style={{ objectPosition: city.focalPoint }} />
        <h3>{city.city}</h3><span>{year}</span>
      </header>}
      <div className="atlas-stage">
        {status !== 'ready' && <div className="atlas-status" ref={fallback}>
          <p role="status">{status === 'loading' ? 'Loading map…' : 'Map unavailable'}</p>
          {status === 'error' && <button type="button" onClick={() => { setStatus('loading'); retry(n => n + 1) }}>Retry map</button>}
          {!selected && <div className="atlas-choices">{mapCities.map(city => <button type="button"
            data-city={city.city} key={city.city} onClick={() => chooseCity(city)}>{city.city}</button>)}</div>}
        </div>}
      </div>
      {stats && <div className="atlas-summary" aria-hidden={!open}>
        <dl className="atlas-counts">
          <div><dt>Drives through</dt><dd>{stats.drives}</dd></div>
          <div><dt>Pick-ups</dt><dd>{stats.pickups}</dd></div>
          <div><dt>Returns</dt><dd>{stats.returns}</dd></div>
        </dl>
        <dl className="atlas-facts">
          <div><dt>Last rental</dt><dd>{stats.last ? <>{stats.last.model}<small>{shortDate(stats.last.start)} · {days(stats.last)} days</small></> : 'No rental this year'}</dd></div>
          <div><dt>Favourite station</dt><dd>{stats.favourite ?? 'No station used'}</dd></div>
        </dl>
      </div>}
    </div>
  </section>
}
