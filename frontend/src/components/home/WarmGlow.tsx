import './warm-glow.css'

/**
 * Decorative background for the results screen (desktop only, see warm-glow.css): a soft orange blob whose
 * edges dissolve into grain, drawn entirely in SVG. The grain comes from a noise filter that "dithers" the
 * blob's edges; the whole layer drifts slowly via transforms only.
 */
export function WarmGlow() {
  return (
    <div className="warm-glow" aria-hidden="true">
      <svg className="warm-glow__blob" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="wg-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ff6a00" stopOpacity="1" />
            <stop offset="60%" stopColor="#ff7f11" stopOpacity=".9" />
            <stop offset="100%" stopColor="#ff7f11" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="wg-amber" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffc46b" stopOpacity="1" />
            <stop offset="100%" stopColor="#ffc46b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="wg-red" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ff4410" stopOpacity="1" />
            <stop offset="100%" stopColor="#ff4410" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="wg-rose" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ff5c8f" stopOpacity=".8" />
            <stop offset="100%" stopColor="#ff4f7b" stopOpacity="0" />
          </radialGradient>

          {/* Grainy edges: add noise to the blob's alpha, then sharpen it, so the soft falloff breaks into speckles. */}
          <filter id="wg-grain" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="7" result="noise" />
            <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="noiseAlpha" />
            <feComposite in="SourceAlpha" in2="noiseAlpha" operator="arithmetic" k1="0" k2="1.15" k3="0.95" k4="-0.42" result="sum" />
            <feComponentTransfer in="sum" result="mask">
              <feFuncA type="linear" slope="5" intercept="-2.1" />
            </feComponentTransfer>
            <feComposite in="SourceGraphic" in2="mask" operator="in" />
          </filter>
        </defs>

        <g filter="url(#wg-grain)">
          <ellipse cx="560" cy="520" rx="330" ry="380" fill="url(#wg-core)" />
          <ellipse cx="420" cy="380" rx="240" ry="220" fill="url(#wg-amber)" />
          <ellipse cx="650" cy="690" rx="280" ry="230" fill="url(#wg-red)" />
          <ellipse cx="360" cy="640" rx="200" ry="180" fill="url(#wg-rose)" />
          <ellipse cx="700" cy="330" rx="200" ry="240" fill="url(#wg-core)" />
        </g>
      </svg>
    </div>
  )
}
