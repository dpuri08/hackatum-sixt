import { ArrowRight, Bookmark, CarFront, Gauge } from 'lucide-react'
import garageImage from '../../assets/dashboard/garage-collection.png'
import { glassMotion } from './glassMotion'
import { rentals, savedRoutes } from './activity'
import type { Rental } from './activity'

const modelCounts = rentals.reduce((counts, { model }) => counts.set(model, (counts.get(model) ?? 0) + 1), new Map<string, number>())
const models = [...modelCounts].map(([model, count]) => ({ model, count }))
  .sort((a, b) => b.count - a.count || a.model.localeCompare(b.model))
  .slice(0, 6)
const bodyStyles: Rental['bodyStyle'][] = ['Hatchback', 'Sedan', 'SUV']
const styles = bodyStyles.map(name => ({
  name, count: rentals.filter(rental => rental.bodyStyle === name).length,
})).filter(style => style.count > 0).sort((a, b) => b.count - a.count)
const plurals = { SUV: 'SUVs', Sedan: 'sedans', Hatchback: 'hatchbacks' }
const favourites = styles.filter(style => style.count === styles[0]?.count).map(style => plurals[style.name]).join(' & ')
export function GarageRoutes({ onOpenRoutes }: { onOpenRoutes: () => void }) {
  return <>
    <section className="dash-tile garage-tile">
      <div className="garage-photo" {...glassMotion}><img src={garageImage} alt="" />
        <div className="dash-tile-label dash-glass"><CarFront size={17} /><h2>Your garage</h2></div>
      </div>
      <div className="garage-inventory">
        <ul aria-label="Rentals by model, most frequent first">{models.map(({ model, count }) => <li key={model}>
          <span>{model}</span><strong>{count} <small>{count === 1 ? 'rental' : 'rentals'}</small></strong>
        </li>)}</ul>
      </div>
    </section>
    <section className="dash-tile style-tile">
      <div className="dash-tile-label"><Gauge size={17} /><h2>Driving style</h2></div>
      <p className="style-lead">Mostly {favourites}</p>
      <p className="style-note">Based on rentals across all years</p>
      <div className="style-band" aria-hidden="true">{styles.map(s => <i key={s.name} style={{ flex: s.count }} />)}</div>
      <ul className="style-legend">{styles.map(s => <li key={s.name}><span>{s.name}</span><strong>{s.count} <small>{s.count === 1 ? 'rental' : 'rentals'}</small></strong></li>)}</ul>
    </section>
    <section className="dash-tile routes-tile" aria-labelledby="saved-routes-title">
      <div className="dash-tile-label">
        <Bookmark size={17} />
        <h2 id="saved-routes-title">Saved routes</h2>
      </div>
      <ul className="routes-list">
        {savedRoutes.slice(0, 3).map(({ origin, destination }) => (
          <li key={`${origin}-${destination}`}>
            <span>{origin}</span>
            <ArrowRight size={16} aria-label="to" />
            <span>{destination}</span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="routes-all"
        aria-label="See all saved routes"
        aria-haspopup="dialog"
        onClick={onOpenRoutes}
      >
        See all <ArrowRight size={16} aria-hidden="true" />
      </button>
    </section>
  </>
}
