import { useEffect, useRef } from 'react'
import { money, number } from './activity'

const formats = {
  distance: (value: number) => number.format(value),
  rentals: (value: number) => String(value).padStart(2, '0'),
  spend: money,
  clock: (minutes: number) => Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0'),
}

export function CountUp({ value, format }: { value: number; format: keyof typeof formats }) {
  const counter = useRef<HTMLSpanElement>(null)
  const display = formats[format]

  useEffect(() => {
    const element = counter.current!
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let started = 0
    let observer: IntersectionObserver | undefined

    function start() {
      observer?.disconnect()
      started = performance.now()
      frame = requestAnimationFrame(tick)
    }

    function finish() {
      observer?.disconnect()
      cancelAnimationFrame(frame)
      element.textContent = display(value)
    }

    function tick(now: number) {
      const progress = Math.min((now - started) / 500, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      element.textContent = display(Math.round(value * eased))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }

    function onMotionChange() {
      if (motion.matches) finish()
    }

    element.textContent = display(0)
    if (motion.matches) finish()
    else if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) start()
      })
      observer.observe(element)
    } else start()
    motion.addEventListener('change', onMotionChange)

    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      motion.removeEventListener('change', onMotionChange)
    }
  }, [value, display])

  return (
    <span className="dash-count-up" aria-hidden="true">
      <span className="dash-count-width">{display(value)}</span>
      <span className="dash-count-live" ref={counter}>{display(0)}</span>
    </span>
  )
}
