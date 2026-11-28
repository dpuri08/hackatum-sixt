import { useLayoutEffect, useRef } from 'react'

export function useTileReveal() {
  const grid = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) return

    const enteringTiles = Array.from(grid.current!.children).filter(
      (tile): tile is HTMLElement => tile instanceof HTMLElement && tile.getBoundingClientRect().top >= window.innerHeight * .8,
    )
    if (!enteringTiles.length) return

    const pending = new Set(enteringTiles)
    let frame = 0

    function show(tile: HTMLElement) {
      tile.style.removeProperty('--unrevealed')
      delete tile.dataset.scrollReveal
      pending.delete(tile)
    }

    function update() {
      frame = 0
      const height = window.innerHeight
      // Measure the stationary tile. Only its contents rotate.
      const positions = Array.from(pending, tile => ({ tile, bounds: tile.getBoundingClientRect() }))
      for (const { tile, bounds } of positions) {
        const travel = Math.min(bounds.height * .72, height * .23)
        const progress = Math.min(1, Math.max(0, (height - bounds.top) / travel))
        if (progress === 1 || motion.matches || tile.contains(document.activeElement)) show(tile)
        else {
          tile.dataset.scrollReveal = ''
          tile.style.setProperty('--unrevealed', ((1 - progress) ** 2).toFixed(4))
        }
      }
      if (!pending.size) stop()
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update)
    }

    function stop() {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      document.removeEventListener('focusin', schedule)
      motion.removeEventListener('change', schedule)
      cancelAnimationFrame(frame)
    }

    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    document.addEventListener('focusin', schedule)
    motion.addEventListener('change', schedule)
    update()
    return () => {
      stop()
      pending.forEach(show)
    }
  }, [])

  return grid
}
