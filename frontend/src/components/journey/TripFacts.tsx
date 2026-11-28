import type { ConversationView } from '../../lib/api'

const FIELDS: [key: string, label: string][] = [
  ['pickup_location', 'Pickup'],
  ['return_location', 'Return'],
  ['pickup_at', 'Pickup time'],
  ['return_at', 'Return time'],
  ['passengers', 'Travellers'],
  ['luggage', 'Luggage'],
  ['budget', 'Budget'],
  ['preferences', 'Car'],
  ['conditions', 'Trip'],
]

const ISSUE: Record<string, string> = {
  pickup_in_past: 'is in the past',
  return_before_pickup: 'is before pickup',
}

/**
 * What MATE has understood so far, as a labelled list (left column on wide screens, chips on small ones).
 * Assumed details are marked so the customer can correct them.
 */
export function TripFacts({ trip }: { trip: ConversationView['trip'] }) {
  const rows = FIELDS.map(([key, label]) => [key, label, trip[key]] as const).filter(
    ([, , f]) => f && f.display && (f.status === 'known' || f.status === 'inferred' || f.status === 'invalid'),
  )
  // Only the default "return = same as pickup" isn't something the customer said: wait for real details.
  const said = rows.some(([key, , f]) => !(key === 'return_location' && f.status === 'inferred'))
  if (!said) return null
  return (
    <aside className="trip-facts" aria-label="Your trip so far">
      <h2 className="trip-facts__title">
        <span aria-hidden="true" className="orbit-dot" /> Your trip
      </h2>
      <dl>
        {rows.map(([key, label, f]) => {
          const assumed = f.status === 'inferred' || f.display?.includes('(time assumed)')
          return (
            <div key={key} className={`trip-facts__row is-${f.status}`}>
              <dt>{label}</dt>
              <dd>
                {f.display?.replace(' (time assumed)', '')}
                {assumed && <span className="trip-facts__tag">assumed</span>}
                {f.status === 'invalid' && f.issue && <span className="trip-facts__issue"> {ISSUE[f.issue] ?? f.issue}</span>}
              </dd>
            </div>
          )
        })}
      </dl>
    </aside>
  )
}
