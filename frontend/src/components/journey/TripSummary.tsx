import type { ConversationView } from '../../lib/api'
import { day } from '../../lib/format'

const ORDER = ['pickup_location', 'return_location', 'pickup_at', 'return_at', 'passengers', 'luggage', 'budget', 'preferences', 'conditions']

const ISSUE: Record<string, string> = {
  pickup_in_past: 'is in the past',
  return_before_pickup: 'is before pickup',
}

/** What ORBIT has understood so far. Assumed details are marked so the customer can correct them. */
export function TripSummary({ trip }: { trip: ConversationView['trip'] }) {
  const items = ORDER.map((key) => [key, trip[key]] as const).filter(
    ([, f]) => f && f.display && (f.status === 'known' || f.status === 'inferred' || f.status === 'invalid'),
  )
  if (!items.length) return null
  return (
    <ul className="journey-summary" aria-label="Your trip so far">
      {items.map(([key, f]) => (
        <li key={key} className={`is-${f.status}`}>
          {f.display}
          {f.status === 'inferred' && !f.display?.includes('assumed') && <span> · assumed</span>}
          {f.status === 'invalid' && f.issue && <span> {ISSUE[f.issue] ?? f.issue}</span>}
        </li>
      ))}
    </ul>
  )
}

export function WeatherStrip({ weather }: { weather: NonNullable<ConversationView['weather']> }) {
  const days = weather.days.filter((d) => d.available)
  return (
    <section className="journey-weather" aria-label={`Weather for ${weather.place}`}>
      <p>
        Weather for {weather.place}
        {weather.is_sample ? ' (sample forecast)' : ''}
      </p>
      {days.length ? (
        <ul>
          {days.map((d) => (
            <li key={d.date} className={d.snow_or_ice_risk ? 'is-wintry' : undefined}>
              <strong>{day(d.date)}</strong>
              <span>{d.summary}</span>
              {d.temp_min_c !== null && d.temp_max_c !== null && (
                <span>{Math.round(d.temp_min_c)}° to {Math.round(d.temp_max_c)}°C</span>
              )}
              {d.confidence && d.confidence !== 'high' && <span className="journey-muted">{d.confidence} confidence</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="journey-muted">No forecast is available yet for these dates.</p>
      )}
    </section>
  )
}
