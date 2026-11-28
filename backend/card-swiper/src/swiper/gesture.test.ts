import { describe, expect, it } from 'vitest'
import { CLICK_TOLERANCE_PX, classifyRelease } from './gesture.ts'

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
