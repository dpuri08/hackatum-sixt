import { ArrowRight, Bookmark, CarFront, Gauge } from 'lucide-react'
import garageImage from '../../assets/dashboard/garage.webp'
import { glassMotion } from './glassMotion'
import { CountUp } from './CountUp'
import { rentals } from './activity'

const models = [...new Set(rentals.map(rental => rental.model))]
const styles = (['Hatchback', 'Estate', 'Saloon'] as const).map(name => ({
  name, count: rentals.filter(rental => rental.bodyStyle === name).length,
}))
const savedRoutes = [
  { from: 'Munich', to: 'Innsbruck' },
  { from: 'Lisbon', to: 'Cascais' },
  { from: 'Berlin', to: 'Potsdam' },
]

export function GarageRoutes() {
  return <div className="dash-insights dash-collection">
    <section className="dash-tile garage-tile">
      <div className="garage-photo" {...glassMotion}><img src={garageImage} alt="" />
        <div className="dash-tile-label dash-glass"><CarFront size={17} /><h2>Your garage</h2></div>
      </div>
      <div className="garage-inventory">
        <div className="garage-heading"><strong className="dash-secondary-value" role="img" aria-label={models.length + ' models rented'}>
          <CountUp value={models.length} format="rentals" />
        </strong><span>Models rented</span></div>
        <ul>{models.map(model => <li key={model}>{model}</li>)}</ul>
      </div>
    </section>
    <section className="dash-tile style-tile">
      <div className="dash-tile-label"><Gauge size={17} /><h2>Driving style</h2></div>
      <p className="style-lead">Mostly hatchbacks</p>
      <p className="style-note">Based on the cars you rented</p>
      <div className="style-band" aria-hidden="true">{styles.map(s => <i key={s.name} style={{ flex: s.count }} />)}</div>
      <ul className="style-legend">{styles.map(s => <li key={s.name}><span>{s.name}</span><strong>{s.count} <small>{s.count === 1 ? 'rental' : 'rentals'}</small></strong></li>)}</ul>
    </section>
    <section className="dash-tile routes-tile">
      <div className="dash-tile-label"><Bookmark size={17} /><h2>Saved routes</h2></div>
      <ul>{savedRoutes.map(({ from, to }) => <li key={from + to}><span>{from}</span><ArrowRight size={16} aria-label="to" /><span>{to}</span></li>)}</ul>
    </section>
  </div>
}
