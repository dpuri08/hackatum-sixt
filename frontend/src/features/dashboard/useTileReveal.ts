import { useLayoutEffect, useRef } from 'react'

export function useTileReveal() {
  const grid = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const container = grid.current!
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')

    function update() {
      if (motion.matches) return

      const viewport = document.documentElement.clientHeight
      const gridTop = container.getBoundingClientRect().top
      // Measure grid slots before writing styles. offsetTop ignores the tile's own transform.
      const tiles = Array.from(container.children, element => {
        const tile = element as HTMLElement
        return { tile, top: gridTop + tile.offsetTop, height: tile.offsetHeight }
      })

      for (const { tile, top, height } of tiles) {
        const visible = Math.max(0, Math.min(top + height, viewport) - Math.max(0, top))
        const travel = Math.min(viewport * .4, height * .85)
        const progress = travel > 0 ? Math.min(1, visible / travel) : 1
        if (progress === 1) {
          tile.style.removeProperty('--tile-opacity')
          tile.style.removeProperty('--tile-transform')
          tile.style.removeProperty('--text-angle')
          continue
        }
        const eased = progress * progress * (3 - 2 * progress)
        const offset = (1 - eased) * (top < 0 ? -1 : 1)
        tile.style.setProperty('--tile-opacity', eased.toFixed(3))
        tile.style.setProperty('--tile-transform',
          `perspective(950px) translateY(${(offset * 64).toFixed(1)}px) rotateX(${(-offset * 22).toFixed(2)}deg)`)
        tile.style.setProperty('--text-angle', (-offset * 38).toFixed(2) + 'deg')
      }
    }

    update()
    window.addEventListener('scroll', update, { passive: true, capture: true })
    window.addEventListener('resize', update)
    motion.addEventListener('change', update)
    const resize = new ResizeObserver(update)
    resize.observe(container)
    return () => {
      resize.disconnect()
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
      motion.removeEventListener('change', update)
    }
  }, [])

  return grid
}
