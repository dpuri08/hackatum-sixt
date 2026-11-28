import type { MapCity } from './activity'
import frankfurt from '../../assets/dashboard/frankfurt.webp'
import munich from '../../assets/dashboard/munich.webp'
import nuremberg from '../../assets/dashboard/nuremberg.webp'
import vienna from '../../assets/dashboard/vienna.webp'

export type Position = [number, number]
export type CityMapEntry = {
  city: MapCity
  location: Position
  photo: string
  focalPoint: string
  street: string
  streetBounds: [Position, Position]
}

// The two corners frame the highlighted road. Its actual geometry comes from the vector tiles.
export const mapCities: CityMapEntry[] = [
  {
    city: 'Munich', location: [11.582, 48.137], photo: munich, focalPoint: '53% 33%',
    street: 'Maximilianstraße', streetBounds: [[11.5783, 48.1361], [11.5975, 48.1400]],
  },
  {
    city: 'Vienna', location: [16.369, 48.207], photo: vienna, focalPoint: '66% 45%',
    street: 'Opernring', streetBounds: [[16.3618, 48.2004], [16.3710, 48.2048]],
  },
  {
    city: 'Nuremberg', location: [11.077, 49.452], photo: nuremberg, focalPoint: '68% 64%',
    street: 'Frauentorgraben', streetBounds: [[11.0660, 49.4452], [11.0810, 49.4485]],
  },
  {
    city: 'Frankfurt', location: [8.682, 50.109], photo: frankfurt, focalPoint: '60% 34%',
    street: 'Schaumainkai', streetBounds: [[8.6682, 50.1007], [8.6874, 50.1091]],
  },
]
