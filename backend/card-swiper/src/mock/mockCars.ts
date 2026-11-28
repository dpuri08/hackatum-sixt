// MOCK DATA — not production.
// TODO: replace with the real list of available cars (e.g. SIXT MCP search results via the backend).
import type { Car } from '../car/types.ts'
import { mockCarImage } from './mockCarImage.ts'

const LONG_DESCRIPTION = [
  'A spacious estate that swallows luggage for the whole family and still feels quick on the motorway.',
  'The cabin is quiet, with supportive seats and a large touchscreen that mirrors your phone.',
  'Adaptive cruise control and lane assist take the strain out of long drives.',
  'The boot is wide and flat, with a low loading lip and a hidden under-floor compartment.',
  'Fuel economy is excellent for the size, so fewer stops on the way.',
  'Rear passengers get their own air vents and two USB-C ports.',
  'Free cancellation up to 24 hours before pick-up. Winter tyres are included from November to March.',
  'Pick-up and return are available at all major airports and city branches.',
].join('\n\n')

export const MOCK_CARS: Car[] = [
  {
    id: 'mock-car-1',
    name: 'Mock Estate 2.0',
    imageUrl: mockCarImage('#f4a261'),
    description: LONG_DESCRIPTION,
  },
  {
    id: 'mock-car-2',
    name: 'Mock City Hatch',
    imageUrl: mockCarImage('#2a9d8f'),
    description: 'Small, nimble and easy to park. Ideal for short city trips.',
  },
  {
    id: 'mock-car-3',
    name: 'Mock Roadster',
    imageUrl: mockCarImage('#e76f51'),
    description: 'Two seats, folding roof, plenty of fun on a sunny coastal road.',
  },
  {
    id: 'mock-car-4',
    name: 'Mock Electric SUV',
    imageUrl: mockCarImage('#8ab17d'),
    description: 'Roomy electric SUV with around 450 km of range and fast charging.',
  },
  {
    id: 'mock-car-5',
    name: 'Mock Van',
    imageUrl: mockCarImage('#6d597a'),
    description: 'Nine seats for group trips, with a large shared boot.',
  },
]
