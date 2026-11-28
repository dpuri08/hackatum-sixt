import { useState } from 'react'
import type { CSSProperties } from 'react'
import { Route } from 'lucide-react'
import { months, number } from './activity'
import { CountUp } from './CountUp'

export function DistanceTile({ distance, monthly, year }: { distance: number; monthly: number[]; year: string }) {
  const [month, setMonth] = useState<number | null>(null)
  const peak = Math.max(1, ...monthly)
  return (
    <section className="dash-tile dash-distance" aria-labelledby="dash-distance-title">
      <svg className="dash-contours" viewBox="0 0 480 350" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        {Array.from({ length: 21 }, (_, index) => (
          <path key={index} transform={`translate(${index * 11},${-index * 4})`}
            d="M140 -64 C36 0 270 63 169 131 S96 188 160 231 S309 272 215 381" />
        ))}
      </svg>
      <div className="dash-tile-label"><Route size={17} /><h2 id="dash-distance-title">Distance driven</h2></div>
      <div className="dash-poster-stage">
        <p className="dash-poster" role="img" aria-label={number.format(distance) + ' kilometres'}>
          <CountUp value={distance} format="distance" /><small aria-hidden="true">KM</small>
        </p>
      </div>
      <div className="dash-plot">
        <div className="dash-plot-caption">
          <span>Monthly distance</span>
          <output>{month === null ? year : months[month] + ' · ' + number.format(monthly[month]) + ' km'}</output>
        </div>
        <div className="dash-months" aria-label="Monthly distance in kilometres">
          {monthly.map((km, i) => (
            <button type="button" key={months[i]} className={month === i ? 'is-selected' : ''}
              style={{ '--height': (km / peak) * 100 + '%' } as CSSProperties}
              aria-label={months[i] + ', ' + number.format(km) + ' kilometres'}
              aria-pressed={month === i}
              onClick={() => setMonth(current => current === i ? null : i)}>
              <span className="dash-bar-track"><i /></span><span>{months[i]}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
