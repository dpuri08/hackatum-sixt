import { Briefcase, Users, Zap } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import type { Recommendation } from '../../lib/api'
import { money } from '../../lib/format'

const TAG_LABEL: Record<Recommendation['tags'][number], string> = {
  best_match: 'Best match',
  lowest_price: 'Lowest price',
  most_luggage_space: 'Most luggage space',
}

type CarOptionsProps = {
  recommendations: Recommendation[]
  busy: boolean
  selectedId?: string
  onSelect: (offerId: string) => void
}

/** Up to three ranked cars, each with reasons built by the backend from service data. */
export function CarOptions({ recommendations, busy, selectedId, onSelect }: CarOptionsProps) {
  return (
    <div className="journey-cars">
      {recommendations.map((rec, index) => {
        const { offer } = rec
        const selected = offer.offer_id === selectedId
        return (
          <article
            key={offer.offer_id}
            className={`journey-car${selected ? ' is-selected' : ''}`}
            style={{ '--idea-delay': `${index * 130}ms` } as CSSProperties}
          >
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
            <button
              type="button"
              className={`journey-button${index === 0 ? '' : ' journey-button--quiet'}`}
              disabled={busy || selected}
              onClick={() => onSelect(offer.offer_id)}
            >
              {selected ? 'Selected' : 'Choose this car'}
            </button>
          </article>
        )
      })}
    </div>
  )
}

/** SIXT's photo, or the category name if there is none or it fails to load. */
function CarImage({ src, alt, category }: { src: string | null; alt: string; category: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <span aria-hidden="true">{category}</span>
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
}
