import { legs } from './cityRoutes'
import type { CityLeg } from './cityRoutes'

// Invented, completed rentals for the personal dashboard. No booking or account IDs.
export type MapCity = 'Munich' | 'Vienna' | 'Nuremberg' | 'Frankfurt'

export type MemoryFrame = 'family' | 'marienplatz' | 'overlook' | 'copilot' | 'coffee'

export type Rental = {
  origin: MapCity
  destination: MapCity
  mapLegs: CityLeg[]
  pickupStation: string
  returnStation: string
  model: string
  bodyStyle: 'Hatchback' | 'Sedan' | 'SUV'
  drivingMinutes: number
  start: string
  end: string
  km: number
  euros: number
  memories?: readonly { frame: MemoryFrame; takenOn: string; location: string }[]
}

export const rentals: readonly Rental[] = [
  { origin: 'Munich', destination: 'Munich', pickupStation: 'Central station', returnStation: 'Central station',
    mapLegs: [legs.munichWest],
    model: 'BMW 1 Series', bodyStyle: 'Hatchback', drivingMinutes: 168, start: '2026-11-20', end: '2026-11-22', km: 62, euros: 138 },
  { origin: 'Vienna', destination: 'Munich', pickupStation: 'Westbahnhof', returnStation: 'Central station',
    mapLegs: [legs.viennaWest, legs.munichEast],
    model: 'BMW X1', bodyStyle: 'SUV', drivingMinutes: 342, start: '2026-10-16', end: '2026-10-19', km: 458, euros: 329,
    memories: [{ frame: 'coffee', takenOn: '2026-10-17', location: 'Chiemgau Alps' }] },
  { origin: 'Frankfurt', destination: 'Munich', pickupStation: 'Airport', returnStation: 'Airport',
    mapLegs: [legs.frankfurtAirportEast, legs.nurembergBypass, legs.munichAirport],
    model: 'BMW 3 Series', bodyStyle: 'Sedan', drivingMinutes: 305, start: '2026-09-11', end: '2026-09-14', km: 432, euros: 279 },
  { origin: 'Nuremberg', destination: 'Frankfurt', pickupStation: 'Central station', returnStation: 'Central station',
    mapLegs: [legs.nurembergWest, legs.frankfurtEast],
    model: 'BMW 1 Series', bodyStyle: 'Hatchback', drivingMinutes: 181, start: '2026-08-21', end: '2026-08-23', km: 238, euros: 169,
    memories: [{ frame: 'copilot', takenOn: '2026-08-22', location: 'Spessart Forest' }] },
  { origin: 'Munich', destination: 'Munich', pickupStation: 'Central station', returnStation: 'Central station',
    mapLegs: [legs.munichSouth],
    model: 'MINI Cooper', bodyStyle: 'Hatchback', drivingMinutes: 196, start: '2026-07-17', end: '2026-07-20', km: 78, euros: 389,
    memories: [{ frame: 'marienplatz', takenOn: '2026-07-18', location: 'Marienplatz' }] },
  { origin: 'Vienna', destination: 'Munich', pickupStation: 'Westbahnhof', returnStation: 'Central station',
    mapLegs: [legs.viennaSouth, legs.munichSoutheast],
    model: 'BMW 1 Series', bodyStyle: 'Hatchback', drivingMinutes: 354, start: '2026-06-12', end: '2026-06-15', km: 472, euros: 359,
    memories: [{ frame: 'overlook', takenOn: '2026-06-13', location: 'Attersee' }] },
  { origin: 'Nuremberg', destination: 'Munich', pickupStation: 'Central station', returnStation: 'Central station',
    mapLegs: [legs.nurembergSouth, legs.munichNorth],
    model: 'Porsche Macan', bodyStyle: 'SUV', drivingMinutes: 142, start: '2026-05-15', end: '2026-05-17', km: 184, euros: 489,
    memories: [{ frame: 'family', takenOn: '2026-05-16', location: 'Altmühl Valley' }] },
  { origin: 'Frankfurt', destination: 'Munich', pickupStation: 'Airport', returnStation: 'Central station',
    mapLegs: [legs.frankfurtNorth, legs.munichRing],
    model: 'Mercedes-Benz C-Class', bodyStyle: 'Sedan', drivingMinutes: 318, start: '2026-04-10', end: '2026-04-13', km: 446, euros: 309 },
  { origin: 'Nuremberg', destination: 'Frankfurt', pickupStation: 'Airport', returnStation: 'Airport',
    mapLegs: [legs.nurembergAirport, legs.frankfurtForest],
    model: 'BMW 3 Series', bodyStyle: 'Sedan', drivingMinutes: 187, start: '2026-03-06', end: '2026-03-08', km: 246, euros: 419 },
  { origin: 'Munich', destination: 'Munich', pickupStation: 'Central station', returnStation: 'Central station',
    mapLegs: [legs.munichRiver],
    model: 'BMW 1 Series', bodyStyle: 'Hatchback', drivingMinutes: 161, start: '2026-02-06', end: '2026-02-09', km: 56, euros: 279 },
]

export const routeLabel = (rental: Pick<Rental, 'origin' | 'destination'>) => rental.origin + ' → ' + rental.destination

export const savedRoutes: readonly Pick<Rental, 'origin' | 'destination'>[] = [
  { origin: 'Nuremberg', destination: 'Frankfurt' },
  { origin: 'Vienna', destination: 'Munich' },
  { origin: 'Frankfurt', destination: 'Munich' },
  { origin: 'Munich', destination: 'Munich' },
  { origin: 'Nuremberg', destination: 'Munich' },
]

export function cityStats(city: MapCity, history: readonly Rental[]) {
  const visits = history.filter(rental => rental.origin === city || rental.destination === city || rental.mapLegs.some(leg => leg.city === city))
  const stations = new Map<string, number>()
  let pickups = 0, returns = 0
  let last: Rental | undefined
  for (const rental of visits) {
    if (rental.origin === city) {
      pickups++
      stations.set(rental.pickupStation, (stations.get(rental.pickupStation) ?? 0) + 1)
    }
    if (rental.destination === city) {
      returns++
      stations.set(rental.returnStation, (stations.get(rental.returnStation) ?? 0) + 1)
    }
    if (!last || last.start < rental.start) last = rental
  }
  const favourite = [...stations].sort((a, b) => b[1] - a[1])[0]?.[0]
  return { drives: visits.length, pickups, returns, last, favourite }
}

export const trip = {
  origin: 'Munich',
  destination: 'Innsbruck',
  start: '2026-12-26',
  end: '2027-01-02',
  travellers: 4,
  luggage: 'Ski equipment',
} as const

export const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const number = new Intl.NumberFormat('en-GB')
export const money = (euros: number) => '€' + number.format(euros)

const calendar = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const date = (iso: string) => calendar.format(new Date(iso + 'T00:00:00Z'))
const shortCalendar = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const shortDate = (iso: string) => shortCalendar.format(new Date(iso + 'T00:00:00Z'))
export const days = (rental: Rental) => (Date.parse(rental.end) - Date.parse(rental.start)) / 86_400_000

export function activity(year: string) {
  const history = rentals.filter(rental => rental.start.startsWith(year + '-'))
  const monthly = Array<number>(12).fill(0)
  let distance = 0
  let spend = 0
  let duration = 0
  for (const rental of history) {
    monthly[Number(rental.start.slice(5, 7)) - 1] += rental.km
    distance += rental.km
    spend += rental.euros
    duration += days(rental)
  }
  return { history, monthly, distance, spend, duration }
}
