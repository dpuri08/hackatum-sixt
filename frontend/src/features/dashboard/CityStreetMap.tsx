import type { MapCity } from './activity'

// Illustrated street plans. Each highlighted drive follows one of the arterial roads.
const plans = {
  Munich: {
    river: 'M344 -20 Q276 39 293 77 T267 142 L230 192', water: 'Isar', label: [311, 39],
    roads: 'M-8 31 L162 67 229 62 305 49 492 18 M34 180 L151 117 210 61 239 -8 M105 -8 L151 51 189 84 194 132 165 184 M-8 147 L150 117 194 132 270 132 488 98 M348 -8 L323 57 342 110 419 184',
    route: 'M90 124 L151 117 189 84 229 62 305 49 367 39', start: [90,124], end: [367,39],
    park: 'M225 -5 L313 -5 281 42 240 53 213 39 Z', angle: -13,
  },
  Vienna: {
    river: 'M160 -30 Q231 23 298 54 T501 133', water: 'Danube', label: [309, 53],
    roads: 'M-8 144 L134 107 181 84 239 94 303 65 362 -10 M71 -8 L135 51 181 84 184 136 212 182 M-8 57 L133 51 203 31 285 -8 M66 183 L134 107 127 78 151 60 190 59 215 78 208 109 184 123 151 120 134 107 M184 136 L298 117 492 153 M279 185 L298 117 330 87 458 19',
    route: 'M77 123 L134 107 151 120 184 123 208 109 215 78 239 94 303 65 327 35', start: [77,123], end: [327,35],
    park: 'M257 89 L286 66 346 93 318 116 282 108 Z', angle: 23,
  },
  Nuremberg: {
    river: 'M-12 110 Q69 131 130 100 T235 87 Q286 111 334 80 T492 59', water: 'Pegnitz', label: [361, 79],
    roads: 'M-10 48 L112 58 170 42 229 38 271 71 300 120 362 175 M30 180 L115 119 144 82 170 42 159 -10 M-6 147 L115 119 176 142 228 133 271 99 271 71 M199 186 L228 133 233 92 229 38 255 -8 M342 -8 L325 43 344 92 492 122',
    route: 'M85 139 L115 119 144 82 170 42 229 38 271 71 271 99 228 133', start: [85,139], end: [228,133],
    park: 'M67 71 L122 70 113 92 87 109 48 104 Z', angle: -26,
  },
  Frankfurt: {
    river: 'M-8 135 Q78 110 140 119 T258 117 Q332 89 491 86', water: 'Main', label: [342, 108],
    roads: 'M-8 65 L103 62 176 78 243 72 324 52 490 44 M23 184 L103 127 125 81 150 30 165 -8 M76 -8 L103 62 125 81 176 78 210 52 234 -8 M237 185 L251 141 243 72 290 -8 M-8 169 L103 151 180 147 251 141 360 121 491 137 M385 -8 L324 52 346 104 409 184',
    route: 'M83 62 L103 62 125 81 176 78 243 72 251 141 304 131', start: [83,62], end: [304,131],
    park: 'M181 6 L223 2 205 41 182 57 166 47 Z', angle: 12,
  },
} satisfies Record<MapCity, {
  river: string; water: string; label: number[]; roads: string; route: string
  start: number[]; end: number[]; park: string; angle: number
}>

export function CityStreetMap({ city, showRoute }: { city: MapCity; showRoute: boolean }) {
  const plan = plans[city]
  return <svg className="atlas-streets" viewBox="0 0 480 170" preserveAspectRatio="xMidYMid slice"
    role="img" aria-label={city + ' illustrated street map' + (showRoute ? ' with a sample drive' : '')}>
    <defs><pattern id="atlas-blocks" width="58" height="39" patternUnits="userSpaceOnUse" patternTransform={`rotate(${plan.angle})`}>
      <rect x="2" y="2" width="29" height="16" rx="2" /><rect x="34" y="2" width="22" height="16" rx="2" />
      <rect x="2" y="21" width="15" height="16" rx="2" /><rect x="20" y="21" width="36" height="16" rx="2" />
    </pattern></defs>
    <rect width="480" height="170" fill="url(#atlas-blocks)" />
    <path d={plan.park} fill="#b9c2ae" />
    <g fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path d={plan.river} stroke="#9daeb0" strokeWidth="14" />
      <path d={plan.roads} stroke="#bbbcb1" strokeWidth="8" /><path d={plan.roads} stroke="#fffdf2" strokeWidth="5.8" />
      {showRoute && <><path d={plan.route} stroke="#fff9e8" strokeWidth="7" /><path d={plan.route} stroke="#de5400" strokeWidth="3.6" />
        {[plan.start, plan.end].map(([x,y],i) => <circle key={i} cx={x} cy={y} r="4.3" fill={i ? '#de5400' : '#242722'} stroke="#fff" strokeWidth="2" />)}</>}
    </g>
    <text x={plan.label[0]} y={plan.label[1]}>{plan.water}</text>
  </svg>
}
