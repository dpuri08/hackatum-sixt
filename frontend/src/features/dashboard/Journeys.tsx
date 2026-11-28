import { Clock3, Flag, ReceiptText } from 'lucide-react'
import { money, shortDate } from './activity'
import type { Rental } from './activity'
import { CountUp } from './CountUp'
import { TripMap } from './TripMap'

export function Journeys({ history, year }: { history: Rental[]; year: string }) {
  const places = [...new Set(history.map(rental => rental.city))]
  const longest = history.reduce<Rental | undefined>((best, rental) => !best || rental.km > best.km ? rental : best, undefined)
  const minutes = history.reduce((sum, rental) => sum + rental.drivingMinutes, 0)
  const bySpend = history.toSorted((a, b) => b.euros - a.euros)
  return <div className="dash-insights dash-journeys">
    <TripMap places={places} year={year} />
    <section className="dash-tile journey-record">
      <div className="dash-tile-label"><Flag size={17} /><h2>Longest trip</h2></div>
      {longest ? <>
        <p className="dash-secondary-value" role="img" aria-label={longest.km + ' kilometres'}>
          <CountUp value={longest.km} format="distance" /><small aria-hidden="true">KM</small>
        </p>
        <p className="journey-model">{longest.city}<span>{longest.model}</span></p>
      </> : <p className="journey-no-data">No completed rentals in {year}.</p>}
    </section>
    <section className="dash-tile journey-clock">
      <div className="dash-tile-label"><Clock3 size={17} /><h2>Time behind the wheel</h2></div>
      <p className="dash-secondary-value" role="img" aria-label={Math.floor(minutes / 60) + ' hours and ' + minutes % 60 + ' minutes'}>
        <CountUp value={minutes} format="clock" />
      </p>
      <p className="journey-unit">Hours / minutes</p>
    </section>
    <section className="dash-tile journey-spend">
      <div className="dash-tile-label"><ReceiptText size={17} /><h2>Spend by trip</h2></div>
      {bySpend.length ? <ol className="journey-spend-list">
        {bySpend.map((rental, index) => <li key={rental.start}>
          <span>{rental.city}</span><time dateTime={rental.start}>{shortDate(rental.start)}</time>
          <span className="journey-track" aria-hidden="true"><i className={index === 0 ? 'peak' : ''} style={{ width: rental.euros / bySpend[0].euros * 100 + '%' }} /></span>
          <strong>{money(rental.euros)}</strong>
        </li>)}
      </ol> : <p className="journey-no-data">No rental spend in {year}. Select another year to see your trips.</p>}
    </section>
  </div>
}
