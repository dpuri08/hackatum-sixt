import { Briefcase, Users, Zap } from 'lucide-react'
import type { Recommendation } from '../../lib/api'
import { money, TAG_LABEL } from '../../lib/format'
import { CarImage } from './CarImage'

/** The full car card: rank, tags, photo, specs, every reason and the price. Used by the list and the swipe deck. */
export function CarCardContent({ rec }: { rec: Recommendation }) {
  const { offer } = rec
  return (
    <>
      <div className="journey-car__head">
        <span className="idea-cloud__number">{String(rec.rank).padStart(2, '0')}</span>
        {rec.tags.map((t) => (
          <span key={t} className={`journey-tag${t === 'best_match' ? ' journey-tag--best' : ''}`}>
            {TAG_LABEL[t]}
          </span>
        ))}
      </div>
      <div className="journey-car__image">
        <CarImage src={offer.image_url} alt={offer.name} category={offer.category} />
      </div>
      <h3>{offer.name}</h3>
      <p className="journey-car__similar">or similar · {offer.category}</p>
      <ul className="journey-car__specs" aria-label="Vehicle details">
        <li><Users size={14} aria-hidden="true" /> {offer.seats} seats</li>
        <li><Briefcase size={14} aria-hidden="true" /> {offer.bags} bags</li>
        <li>{offer.transmission.toLowerCase()}</li>
        {offer.electric && <li><Zap size={14} aria-hidden="true" /> electric</li>}
      </ul>
      <ul className="journey-car__reasons">
        {rec.reasons.map((r) => (
          <li key={r.code + r.text}>{r.text}</li>
        ))}
      </ul>
      <div className="journey-car__price">
        <strong>{money(offer.price_total)}</strong>
        <span>
          total{offer.price_per_day ? ` · ${money(offer.price_per_day, true)} / day` : ''}
          {offer.is_sample ? ' · sample price' : ''}
        </span>
      </div>
    </>
  )
}
