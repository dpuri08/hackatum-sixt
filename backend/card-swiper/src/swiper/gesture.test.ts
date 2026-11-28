import { describe, expect, it } from 'vitest'
import { CLICK_TOLERANCE_PX, classifyRelease, swipeProgress } from './gesture.ts'

const WIDTH = 300 // threshold = 100 px

describe('classifyRelease', () => {
  it('treats a motionless release as a click', () => {
    expect(classifyRelease(0, WIDTH)).toBe('click')
    expect(classifyRelease(CLICK_TOLERANCE_PX - 1, WIDTH)).toBe('click')
    expect(classifyRelease(-(CLICK_TOLERANCE_PX - 1), WIDTH)).toBe('click')
  })

  it('snaps back when dragged less than a third of the width', () => {
    expect(classifyRelease(CLICK_TOLERANCE_PX, WIDTH)).toBe('snapBack')
    expect(classifyRelease(99, WIDTH)).toBe('snapBack')
    expect(classifyRelease(-99, WIDTH)).toBe('snapBack')
  })

  it('books when dragged right by at least a third of the width', () => {
    expect(classifyRelease(100, WIDTH)).toBe('book')
    expect(classifyRelease(250, WIDTH)).toBe('book')
  })

  it('skips when dragged left by at least a third of the width', () => {
    expect(classifyRelease(-100, WIDTH)).toBe('skip')
    expect(classifyRelease(-250, WIDTH)).toBe('skip')
  })
})

describe('swipeProgress', () => {
  it('is 0 without movement and proportional below the threshold', () => {
    expect(swipeProgress(0, WIDTH)).toBe(0)
    expect(swipeProgress(50, WIDTH)).toBeCloseTo(0.5)
    expect(swipeProgress(-50, WIDTH)).toBeCloseTo(-0.5)
  })

  it('reaches ±1 exactly at the swipe threshold and clamps beyond it', () => {
    expect(swipeProgress(100, WIDTH)).toBe(1)
    expect(swipeProgress(-100, WIDTH)).toBe(-1)
    expect(swipeProgress(400, WIDTH)).toBe(1)
    expect(swipeProgress(-400, WIDTH)).toBe(-1)
  })
})
