import type { MapCity } from './activity'
import frankfurt from '../../assets/dashboard/frankfurt.webp'
import munich from '../../assets/dashboard/munich.webp'
import nuremberg from '../../assets/dashboard/nuremberg.webp'
import vienna from '../../assets/dashboard/vienna.webp'

import type { Position } from './cityRoutes'
export type CityMapEntry = {
  city: MapCity
  location: Position
  photo: string
  focalPoint: string
  focus: Position
}

// The street view opens over the cluster of local rental routes.
export const mapCities: CityMapEntry[] = [
  {
    city: 'Munich', location: [11.582, 48.137], photo: munich, focalPoint: '53% 33%',
    focus: [11.555, 48.145],
  },
  {
    city: 'Vienna', location: [16.369, 48.207], photo: vienna, focalPoint: '66% 45%',
    focus: [16.303, 48.179],
  },
  {
    city: 'Nuremberg', location: [11.077, 49.452], photo: nuremberg, focalPoint: '68% 64%',
    focus: [11.080, 49.468],
  },
  {
    city: 'Frankfurt', location: [8.682, 50.109], photo: frankfurt, focalPoint: '60% 34%',
    focus: [8.660, 50.081],
  },
]
