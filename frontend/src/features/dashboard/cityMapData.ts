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
  stationRoutes: Partial<Record<string, Position[]>>
}

// Illustrative local portions of demo rentals, keyed by the station in the rental record.
export const mapCities: CityMapEntry[] = [
  {
    city: 'Munich', location: [11.582, 48.137], photo: munich, focalPoint: '53% 33%',
    stationRoutes: {
      // Central station west along Arnulfstraße to Romanplatz.
      'Central station': [[11.559,48.1424],[11.5553,48.1428],[11.5528,48.1434],[11.5476,48.1444],
        [11.5443,48.1451],[11.5403,48.1465],[11.5341,48.1491],[11.5302,48.1509],
        [11.5238,48.1524],[11.5185,48.1535],[11.511,48.1551],[11.5058,48.1557]],
      Airport: [[11.7836,48.3531],[11.7791,48.3535],[11.774,48.3544],[11.764,48.3538],
        [11.754,48.3537],[11.746,48.3551],[11.7365,48.3567],[11.726,48.3552]],
    },
  },
  {
    city: 'Vienna', location: [16.369, 48.207], photo: vienna, focalPoint: '66% 45%',
    stationRoutes: {
      // Westbahnhof towards the western exit via outer Mariahilfer Straße.
      Westbahnhof: [[16.3382,48.196],[16.3375,48.1937],[16.3348,48.1932],[16.3295,48.1921],
        [16.3243,48.191],[16.3195,48.1903],[16.3156,48.1899],[16.3112,48.1904],
        [16.3067,48.1908],[16.302,48.1914],[16.296,48.1921],[16.2897,48.193]],
    },
  },
  {
    city: 'Nuremberg', location: [11.077, 49.452], photo: nuremberg, focalPoint: '68% 64%',
    stationRoutes: {
      // From the station along the old town wall towards Plärrer and the west.
      'Central station': [[11.081,49.4468],[11.078,49.447],[11.0737,49.4477],[11.069,49.4485],
        [11.0644,49.4497],[11.062,49.4503],[11.06,49.4504],[11.0565,49.4488],
        [11.052,49.4469],[11.0474,49.4455],[11.041,49.4435],[11.035,49.4416]],
      Airport: [[11.0787,49.494],[11.0801,49.4914],[11.0821,49.4886],[11.0847,49.4858],
        [11.0862,49.4817],[11.085,49.4781],[11.0824,49.4738]],
    },
  },
  {
    city: 'Frankfurt', location: [8.682, 50.109], photo: frankfurt, focalPoint: '60% 34%',
    stationRoutes: {
      // Airport access road past Frankfurter Kreuz onto the eastbound A3.
      Airport: [[8.5706,50.0511],[8.576,50.0522],[8.5824,50.0528],[8.589,50.0537],
        [8.5956,50.0557],[8.6014,50.0575],[8.607,50.0585],[8.617,50.0592],
        [8.628,50.0596],[8.642,50.06],[8.655,50.0603],[8.671,50.0602],[8.684,50.0599]],
      'Central station': [[8.664,50.1065],[8.6652,50.1045],[8.6674,50.1028],[8.6726,50.104],
        [8.678,50.1058],[8.6853,50.108],[8.692,50.1092],[8.6986,50.1099]],
    },
  },
]
