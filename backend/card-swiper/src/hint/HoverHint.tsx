import type { ReactNode } from 'react'
import { useRestHint } from './useRestHint.ts'
import './hoverHint.css'

export interface HoverHintProps {
  /** Concise description of what the wrapped element does: "[verb] [noun]", "[noun]" or "[verb]". */
  text: string
  /** Side of the element the hint appears on. */
  placement?: 'top' | 'bottom'
  /** Which edge of the element the hint lines up with (use start/end near a clipping edge). */
  align?: 'center' | 'start' | 'end'
  /** Extra class for the wrapper, e.g. to position it instead of the child. */
  className?: string
  children: ReactNode
}

/**
 * Shows `text` next to its child once the mouse has rested on it for HINT_DELAY_MS
 * without moving more than HINT_MOVE_TOLERANCE_PX. Moving further, leaving or pressing hides it.
 */
export function HoverHint({ text, placement = 'top', align = 'center', className, children }: HoverHintProps) {
  const hint = useRestHint()

  return (
    <span
      className={className ? `hover-hint ${className}` : 'hover-hint'}
      onMouseEnter={(e) => hint.move(e.clientX, e.clientY)}
      onMouseMove={(e) => hint.move(e.clientX, e.clientY)}
      onMouseLeave={hint.hide}
      onMouseDown={hint.hide}
    >
      {children}
      {hint.shownAt && (
        <span className={`hover-hint__bubble hover-hint__bubble--${placement} hover-hint__bubble--${align}`} role="tooltip">
          {text}
        </span>
      )}
    </span>
  )
}

/** A hint bubble placed just below-right of the mouse, for large areas (e.g. a backdrop) that use useRestHint directly. */
export function CursorHint({ text, at }: { text: string; at: { x: number; y: number } }) {
  return (
    <span className="hover-hint__bubble hover-hint__bubble--cursor" role="tooltip" style={{ left: at.x + 12, top: at.y + 16 }}>
      {text}
    </span>
  )
}
