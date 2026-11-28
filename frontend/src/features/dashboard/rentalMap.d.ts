import type { CityMapEntry } from './cityMapData'
import type { Position } from './cityRoutes'
import type { MapCity } from './activity'

export interface RentalMapView {
  show(city: CityMapEntry | null, routes: Position[][]): void
  focus(city: MapCity): void
  remove(): void
}

export function createRentalMap(
  container: HTMLElement,
  cities: CityMapEntry[],
  select: (city: CityMapEntry) => void,
  signal: AbortSignal,
  onAvailability: (available: boolean) => void,
): Promise<RentalMapView>
