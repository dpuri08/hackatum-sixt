import type { CSSProperties } from 'react'
import type { Recommendation } from '../../lib/api'
import { CarCardContent } from './CarCardContent'

type CarOptionsProps = {
  recommendations: Recommendation[]
  busy: boolean
  selectedId?: string
  onSelect: (offerId: string) => void
}

/** The ranked cars side by side, each with reasons built by the backend from service data. */
export function CarOptions({ recommendations, busy, selectedId, onSelect }: CarOptionsProps) {
  return (
    <div className="journey-cars">
      {recommendations.map((rec, index) => {
        const selected = rec.offer.offer_id === selectedId
        return (
          <article
            key={rec.offer.offer_id}
            className={`journey-car${selected ? ' is-selected' : ''}`}
            style={{ '--idea-delay': `${index * 130}ms` } as CSSProperties}
          >
            <CarCardContent rec={rec} />
            <button
              type="button"
              className={`journey-button${index === 0 ? '' : ' journey-button--quiet'}`}
              disabled={busy || selected}
              onClick={() => onSelect(rec.offer.offer_id)}
            >
              {selected ? 'Selected' : 'Choose this car'}
            </button>
          </article>
        )
      })}
    </div>
  )
}
