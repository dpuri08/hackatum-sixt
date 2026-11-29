import './warm-glow.css'

/**
 * Decorative moving gradient behind the results screen (desktop only, see warm-glow.css).
 * Soft orange orbs drift and swell independently around the centre, so the colours keep blending,
 * with a fine static grain on top. Only transforms are animated, so it stays smooth.
 */
export function WarmGlow() {
  return (
    <div className="warm-glow" aria-hidden="true">
      <span className="warm-glow__orb warm-glow__orb--orange" />
      <span className="warm-glow__orb warm-glow__orb--amber" />
      <span className="warm-glow__orb warm-glow__orb--ember" />
      <span className="warm-glow__orb warm-glow__orb--rose" />
    </div>
  )
}
