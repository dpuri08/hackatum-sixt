// Invented, completed rentals for the personal dashboard. No booking or account IDs.
export type MapCity = 'Munich' | 'Vienna' | 'Nuremberg' | 'Frankfurt'

type CityActivity = {
  city: MapCity
  drivesThrough: number
  pickup?: string
  dropoff?: string
}

export type Rental = {
  mapActivity?: readonly CityActivity[]
  city: string
  model: string
  bodyStyle: 'Hatchback' | 'Estate' | 'Saloon'
  drivingMinutes: number
  start: string
  end: string
  km: number
  euros: number
}

export const rentals: readonly Rental[] = [
  { city: 'Berlin', model: 'BMW 1 Series', bodyStyle: 'Hatchback', drivingMinutes: 302, start: '2026-11-12', end: '2026-11-15', km: 326, euros: 186 },
  { city: 'Lisbon', model: 'Volkswagen ID.3', bodyStyle: 'Hatchback', drivingMinutes: 487, start: '2026-09-04', end: '2026-09-09', km: 514, euros: 290 },
  { city: 'Munich', model: 'Audi A4 Avant', bodyStyle: 'Estate', drivingMinutes: 610, start: '2026-08-15', end: '2026-08-19', km: 678, euros: 248,
    mapActivity: [
      { city: 'Munich', drivesThrough: 2, pickup: 'Central station' },
      { city: 'Nuremberg', drivesThrough: 1, dropoff: 'Central station' },
      { city: 'Frankfurt', drivesThrough: 1 },
    ],
  },
  { city: 'Hamburg', model: 'Volkswagen Golf', bodyStyle: 'Hatchback', drivingMinutes: 288, start: '2026-06-08', end: '2026-06-11', km: 293, euros: 156 },
  { city: 'Stuttgart', model: 'BMW 3 Series', bodyStyle: 'Saloon', drivingMinutes: 412, start: '2026-04-17', end: '2026-04-20', km: 423, euros: 212,
    mapActivity: [
      { city: 'Frankfurt', drivesThrough: 2, dropoff: 'Airport' },
    ],
  },
  { city: 'Vienna', model: 'MINI Cooper', bodyStyle: 'Hatchback', drivingMinutes: 245, start: '2026-02-07', end: '2026-02-09', km: 252, euros: 124,
    mapActivity: [
      { city: 'Vienna', drivesThrough: 3, pickup: 'Westbahnhof', dropoff: 'Westbahnhof' },
    ],
  },
  { city: 'Amsterdam', model: 'Volkswagen ID.3', bodyStyle: 'Hatchback', drivingMinutes: 396, start: '2025-10-10', end: '2025-10-14', km: 421, euros: 216,
    mapActivity: [
      { city: 'Frankfurt', drivesThrough: 1, dropoff: 'Central station' },
    ],
  },
  { city: 'Munich', model: 'Audi A3', bodyStyle: 'Hatchback', drivingMinutes: 341, start: '2025-07-04', end: '2025-07-07', km: 358, euros: 165,
    mapActivity: [
      { city: 'Munich', drivesThrough: 1, pickup: 'Central station', dropoff: 'Central station' },
      { city: 'Nuremberg', drivesThrough: 1 },
    ],
  },
  { city: 'Berlin', model: 'BMW 1 Series', bodyStyle: 'Hatchback', drivingMinutes: 277, start: '2025-05-16', end: '2025-05-19', km: 287, euros: 147 },
]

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
