import { lazy, Suspense, useEffect, useState } from 'react'
import OrbitScene from '../../orbit/OrbitScene'

const PorscheModel = lazy(() => import('./PorscheModel'))
const DEFAULT_BODY_COLOR = '#8f959a'

type HeroVisualProps = {
  docked: boolean
  hidden: boolean
}

export function HeroVisual({ docked, hidden }: HeroVisualProps) {
  const [suspended, setSuspended] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSuspended(hidden), hidden ? 650 : 0)
    return () => window.clearTimeout(timer)
  }, [hidden])

  return (
    <div className="orbit-visual" inert={hidden} aria-hidden={hidden}>
      <div className="orbit-car-scene">
        {(!hidden || !suspended) && <>
          <div className="orbit-key-light" aria-hidden="true" />
          <Suspense fallback={null}>
            <PorscheModel docked={docked} bodyColor={DEFAULT_BODY_COLOR} />
          </Suspense>
          <OrbitScene />
        </>}
      </div>
    </div>
  )
}
