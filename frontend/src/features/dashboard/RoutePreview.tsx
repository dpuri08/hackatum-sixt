import { useRef, useState } from 'react'
import type { CityMapEntry } from './cityMapData'
import type { Position } from './cityRoutes'

// Local metric projection for the route-only view while street tiles are unavailable.
export function RoutePreview({ city, routes }: { city: CityMapEntry; routes: Position[][] }) {
  const [lng, lat] = city.focus
  const pixelsPerDegree = 111320 / (2000 / (96 / 2.54))
  const paths = routes.map(route => route.map(([x, y]) => [
    (x - lng) * Math.cos(lat * Math.PI / 180) * pixelsPerDegree,
    (lat - y) * pixelsPerDegree,
  ]))
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number } | null>(null)
  const points = paths.flat()
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y)
  function move(x: number, y: number) {
    setPan({
      x: Math.max(-Math.max(0, ...xs) - 40, Math.min(-Math.min(0, ...xs) + 40, x)),
      y: Math.max(-Math.max(0, ...ys) - 40, Math.min(-Math.min(0, ...ys) + 40, y)),
    })
  }
  return <svg className="atlas-preview" role="img" aria-label={city.city + ' trip routes. Drag or use arrow keys to pan.'}
    tabIndex={0} onKeyDown={event => {
      const deltas: Record<string, number[]> = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }
      const delta = deltas[event.key]
      if (delta) { event.preventDefault(); move(pan.x + delta[0], pan.y + delta[1]) }
    }} onPointerDown={event => {
      if (event.button !== 0) return
      drag.current = { x: event.clientX - pan.x, y: event.clientY - pan.y }
      event.currentTarget.setPointerCapture(event.pointerId)
    }} onPointerMove={event => {
      if (drag.current) move(event.clientX - drag.current.x, event.clientY - drag.current.y)
    }} onLostPointerCapture={() => { drag.current = null }}>
    <defs><pattern id="atlas-grid" width="38" height="38" patternUnits="userSpaceOnUse" x={pan.x} y={pan.y}>
      <path d="M38 0H0V38" fill="none" stroke="#c8cdc5" />
    </pattern></defs>
    <rect width="100%" height="100%" fill="url(#atlas-grid)" />
    <svg x="50%" y="50%" overflow="visible">
      <g transform={`translate(${pan.x} ${pan.y})`} fill="none" stroke="#e65a08" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        {paths.map((path, i) => <polyline key={i} points={path.map(point => point.join(',')).join(' ')} />)}
      </g>
    </svg>
  </svg>
}
