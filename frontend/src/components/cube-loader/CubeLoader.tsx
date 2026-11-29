import { useEffect, useRef, type CSSProperties } from 'react'
import { CubeLoader as Engine, type CubeLoaderOptions } from './cube-loader.js'

type CubeLoaderProps = Partial<CubeLoaderOptions> & {
  /** true: the cube unfolds and keeps thinking. false: the rays retract and the cube folds away (~1 s). */
  active: boolean
  /** Called once the fold-away animation has finished. */
  onHidden?: () => void
  className?: string
  style?: CSSProperties
}

/** Orange "thinking" cube. Canvas 2D, no dependencies; the engine lives in cube-loader.js. */
export function CubeLoader({ active, onHidden, className, style, ...options }: CubeLoaderProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const activeRef = useRef(active)
  const onHiddenRef = useRef(onHidden)
  const optionsKey = JSON.stringify(options)

  useEffect(() => {
    activeRef.current = active
    onHiddenRef.current = onHidden
  })

  useEffect(() => {
    if (!boxRef.current) return
    const engine = new Engine(boxRef.current, JSON.parse(optionsKey) as Partial<CubeLoaderOptions>)
    engineRef.current = engine
    if (activeRef.current) engine.start()
    return () => {
      engine.destroy()
      if (engineRef.current === engine) engineRef.current = null
    }
  }, [optionsKey])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    if (active) engine.start()
    else if (engine.visible) {
      void engine.stop().then(() => {
        if (!activeRef.current && engineRef.current === engine) onHiddenRef.current?.()
      })
    }
  }, [active])

  return <div ref={boxRef} className={className} style={{ position: 'relative', width: '100%', height: '100%', ...style }} aria-hidden="true" />
}
