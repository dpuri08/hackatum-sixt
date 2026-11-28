import type { PointerEvent } from 'react'

function moveGlass(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const tile = event.currentTarget
  const rect = tile.getBoundingClientRect()
  const x = (event.clientX - rect.left) / rect.width - 0.5
  const y = (event.clientY - rect.top) / rect.height - 0.5
  tile.style.setProperty('--lens-x', (x * 7).toFixed(1) + 'px')
  tile.style.setProperty('--lens-y', (y * 5).toFixed(1) + 'px')
  tile.style.setProperty('--shine', (50 + x * 80).toFixed(1) + '%')
}

export const glassMotion = {
  onPointerMove: moveGlass,
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    for (const property of ['--lens-x', '--lens-y', '--shine']) event.currentTarget.style.removeProperty(property)
  },
}
