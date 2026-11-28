import { useEffect, useRef } from 'react'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { date, days, money, number, rentals, routeLabel, savedRoutes, trip } from './activity'
import type { Rental } from './activity'

export type DetailView = { type: 'trip' } | { type: 'history' } | { type: 'routes' } | { type: 'rental'; rental: Rental; fromHistory: boolean }

export function RentalDetails({ view, history, year, onView, onClose }: {
  view: DetailView
  history: readonly Rental[]
  year: string
  onView: (view: DetailView) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const trigger = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (trigger instanceof HTMLElement) trigger.focus()
    }
  }, [])
  useEffect(() => { heading.current?.focus() }, [view])
  const rental = view.type === 'rental' ? view.rental : null
  const title = view.type === 'routes' ? 'Saved routes' : view.type === 'history' ? 'Rental history' : rental ? routeLabel(rental) : trip.origin + ' → ' + trip.destination
  const facts = rental ? [
    ['Vehicle', rental.model], ['Pickup', date(rental.start)], ['Return', date(rental.end)],
    ['Pickup station', rental.origin + ' · ' + rental.pickupStation], ['Return station', rental.destination + ' · ' + rental.returnStation],
    ['Rental days', String(days(rental))], ['Distance driven', number.format(rental.km) + ' km'], ['Total paid', money(rental.euros)],
  ] : [
    ['Departing', date(trip.start)], ['Returning', date(trip.end)], ['Travellers', String(trip.travellers)],
    ['Luggage', trip.luggage], ['Rental status', 'Trip planned · car to be booked'],
  ]
  return (
    <dialog className="drive-dialog" ref={ref} aria-labelledby="dash-detail-title"
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === ref.current) onClose() }}>
      <div className="drive-detail-panel">
        <div className="drive-detail-tools">
          {view.type === 'rental' && view.fromHistory ?
            <button type="button" onClick={() => onView({ type: 'history' })}><ArrowLeft size={15} /> History</button> :
            <span className="dash-demo"><i />Demo data</span>}
          <button type="button" className="drive-close" aria-label="Close details" onClick={onClose}><X size={20} /></button>
        </div>
        <h2 id="dash-detail-title" tabIndex={-1} ref={heading}>{title}</h2>
        <p className="drive-detail-sub">{view.type === 'routes' ? 'Your saved journeys · Demo data' : view.type === 'history' ? 'Completed rentals in ' + year : rental ? 'Completed rental · Demo record' : 'Upcoming itinerary · Demo calendar'}</p>
        {view.type === 'routes' ? (
          <ul className="drive-saved-routes">{savedRoutes.map(route => {
            const count = rentals.filter(rental => rental.origin === route.origin && rental.destination === route.destination).length
            return <li key={routeLabel(route)}><strong>{routeLabel(route)}</strong><small>{count} {count === 1 ? 'completed rental' : 'completed rentals'}</small></li>
          })}</ul>
        ) : view.type === 'history' ? (
          <div className="drive-history-list">{history.length ? history.map(item => (
            <button key={item.start} type="button" onClick={() => onView({ type: 'rental', rental: item, fromHistory: true })}>
              <span><strong>{routeLabel(item)}</strong><small>{date(item.start)} · {item.model}</small></span>
              <span>{money(item.euros)} <ArrowRight size={16} /></span>
            </button>
          )) : <p>No completed rentals in {year}.</p>}</div>
        ) : <dl className="drive-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      </div>
    </dialog>
  )
}
