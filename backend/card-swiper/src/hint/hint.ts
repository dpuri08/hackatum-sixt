/** The mouse has to rest this long on an element before its hint shows. */
export const HINT_DELAY_MS = 500

/** Moving the mouse further than this (px) from where it came to rest counts as moving. */
export const HINT_MOVE_TOLERANCE_PX = 4

/** True if (x, y) is more than `tolerance` px away from the rest point (ax, ay). */
export function movedTooFar(ax: number, ay: number, x: number, y: number, tolerance = HINT_MOVE_TOLERANCE_PX): boolean {
  return Math.hypot(x - ax, y - ay) > tolerance
}
