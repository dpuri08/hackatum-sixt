import { useEffect, useState } from 'react'
import type { PointerEvent } from 'react'
import {
  ArrowRight, ArrowUpRight, CalendarDays, CarFront, ChevronDown, ChevronRight,
  History, LayoutDashboard, MessageCircle, Navigation, Wallet,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import alpineImage from '../../assets/dashboard/alpine-drive.webp'
import { activity, date, money, shortDate, trip } from './activity'
import { DistanceTile } from './DistanceTile'
import { CountUp } from './CountUp'
import { RentalDetails } from './RentalDetails'
import type { DetailView } from './RentalDetails'

function moveGlass(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const tile = event.currentTarget
  const rect = tile.getBoundingClientRect()
  const x = (event.clientX - rect.left) / rect.width - 0.5
  const y = (event.clientY - rect.top) / rect.height - 0.5
  tile.style.setProperty('--lens-x', (x * 7).toFixed(1) + 'px')
  tile.style.setProperty('--lens-y', (y * 5).toFixed(1) + 'px')
  tile.style.setProperty('--shine', (50 + x * 80).toFixed(1) + '%')
}

function NextTrip({ onOpen }: { onOpen: () => void }) {
  return (
    <section className="dash-tile dash-next" aria-labelledby="dash-next-title"
      onPointerMove={moveGlass}
      onPointerLeave={event => {
        for (const property of ['--lens-x', '--lens-y', '--shine']) event.currentTarget.style.removeProperty(property)
      }}>
      <div className="dash-photo">
        <img src={alpineImage} alt="A silver touring car on an Alpine pass" />
        <span className="dash-photo-label dash-glass"><i />Upcoming trip</span>
      </div>
      <div className="dash-next-copy">
        <h2 id="dash-next-title">{trip.origin} <ArrowRight aria-label="to" /> {trip.destination}</h2>
        <p><CalendarDays size={14} />{shortDate(trip.start)} – {shortDate(trip.end)}<span>·</span>{trip.travellers} travellers</p>
      </div>
      <button type="button" className="dash-trip-open dash-glass" aria-label="View upcoming trip to Innsbruck" onClick={onOpen}>
        <ArrowUpRight strokeWidth={1.65} />
      </button>
      <svg width="0" height="0" aria-hidden="true" className="dash-filter">
        <defs><filter id="drive-lens" x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency=".018 .03" numOctaves="1" seed="4" result="ripple" />
          <feDisplacementMap in="SourceGraphic" in2="ripple" scale="6" xChannelSelector="R" yChannelSelector="G" />
        </filter></defs>
      </svg>
    </section>
  )
}

export default function Dashboard() {
  const [year, setYear] = useState('2026')
  const [detail, setDetail] = useState<DetailView | null>(null)
  const { history, distance, monthly, spend, duration } = activity(year)
  useEffect(() => {
    const title = document.title
    document.title = 'Dashboard · SIXT Concierge'
    return () => { document.title = title }
  }, [])
  return (
    <div className="drive-dashboard">
      <header className="dash-mast">
        <div className="dash-shell dash-nav-inner">
          <Link to="/" className="dash-brand" aria-label="SIXT Concierge home"><span>SiXT</span></Link>
          <nav aria-label="Main navigation" className="dash-nav">
            <Link to="/"><MessageCircle size={15} />Concierge</Link>
            <Link to="/dashboard" aria-current="page"><LayoutDashboard size={15} />Dashboard</Link>
          </nav>
          <div className="dash-profile"><span className="dash-demo"><i />Demo profile</span><span className="dash-avatar" aria-label="Alex Muster">AM</span></div>
        </div>
      </header>
      <main className="dash-shell dash-main">
        <div className="dash-heading">
          <h1>Dashboard</h1>
          <label className="dash-period"><CalendarDays size={15} />
            <select aria-label="Activity year" value={year} onChange={event => setYear(event.target.value)}>
              <option value="2026">2026 activity</option>
              <option value="2025">2025 activity</option>
              <option value="2024">2024 activity</option>
            </select><ChevronDown size={14} />
          </label>
        </div>
        <div className="dash-grid">
          <DistanceTile key={year} year={year} distance={distance} monthly={monthly} />
          <NextTrip onOpen={() => setDetail({ type: 'trip' })} />
          <section className="dash-tile dash-count" aria-labelledby="dash-count-title">
            <div className="dash-tile-label"><CarFront size={17} /><h2 id="dash-count-title">Completed rentals</h2></div>
            <p key={year} className="dash-secondary-value" role="img" aria-label={history.length + ' completed rentals'}><CountUp value={history.length} format="rentals" /></p>
            <p className="dash-footnote">{duration} rental days</p>
          </section>
          <section className="dash-tile dash-spend" aria-labelledby="dash-spend-title">
            <div className="dash-tile-label"><Wallet size={17} /><h2 id="dash-spend-title">Rental spend</h2></div>
            <p key={year} className="dash-secondary-value" role="img" aria-label={money(spend) + ' rental spend'}><CountUp value={spend} format="spend" /></p>
            <p className="dash-footnote">{history.length ? money(Math.round(spend / history.length)) + ' average per rental' : 'No charges this year'}</p>
          </section>
          <section className="dash-tile dash-history" aria-labelledby="dash-history-title">
            <div className="dash-history-head">
              <div className="dash-tile-label"><History size={17} /><h2 id="dash-history-title">Recent rentals</h2></div>
              {history.length > 0 && <button type="button" onClick={() => setDetail({ type: 'history' })}>View all <ArrowUpRight size={13} /></button>}
            </div>
            <div className="dash-history-rows">
              {history.length ? history.slice(0, 2).map(rental => (
                <button type="button" key={rental.start} className="dash-history-row"
                  onClick={() => setDetail({ type: 'rental', rental, fromHistory: false })}>
                  <span><strong>{rental.city}</strong><small>{rental.model}</small></span>
                  <span className="dash-row-date">{date(rental.start)}</span><ChevronRight size={16} />
                </button>
              )) : <p className="dash-empty">No completed rentals in {year}. Select another year to see your trips.</p>}
            </div>
          </section>
        </div>
        <footer className="dash-footer"><span><i />Demo data</span><span><Navigation size={12} /> Munich, DE</span></footer>
      </main>
      {detail && <RentalDetails view={detail} history={history} year={year} onView={setDetail} onClose={() => setDetail(null)} />}
    </div>
  )
}
