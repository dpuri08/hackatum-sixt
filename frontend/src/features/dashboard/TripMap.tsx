import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, MapPinned } from 'lucide-react'
import { cityStats, days, shortDate } from './activity'
import type { MapCity, Rental } from './activity'
import { mapCities } from './cityMapData'
import type { CityMapEntry } from './cityMapData'
import { createRentalMap } from './rentalMap.js'
import type { RentalMapView } from './rentalMap.js'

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
  const last = stats?.last
  const station = last?.origin === city?.city ? last?.pickupStation : last?.returnStation
  const route = selected && station ? selected.stationRoutes[station] : undefined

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
    view.current?.show(selected, route)
  }, [selected, route, status])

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
          <div className={last ? 'atlas-last-rental' : undefined}><dt>Last rental</dt>
            {last ? <dd><strong>{last.model}</strong><small>{shortDate(last.start)} · {days(last)} days</small></dd> : <dd>No rental this year</dd>}
          </div>
          <div><dt>Favourite station</dt><dd>{stats.favourite ?? 'No station used'}</dd></div>
        </dl>
      </div>}
    </div>
  </section>
}
