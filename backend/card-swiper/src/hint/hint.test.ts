import { describe, expect, it } from 'vitest'
import { HINT_MOVE_TOLERANCE_PX, movedTooFar } from './hint.ts'

describe('movedTooFar', () => {
  it('ignores movement within the tolerance', () => {
    expect(movedTooFar(10, 10, 10, 10)).toBe(false)
    expect(movedTooFar(10, 10, 10 + HINT_MOVE_TOLERANCE_PX, 10)).toBe(false)
  })

  it('detects movement beyond the tolerance, in any direction', () => {
    expect(movedTooFar(10, 10, 10 + HINT_MOVE_TOLERANCE_PX + 1, 10)).toBe(true)
    expect(movedTooFar(10, 10, 6, 6)).toBe(true) // ~5.7 px diagonally
  })
})
