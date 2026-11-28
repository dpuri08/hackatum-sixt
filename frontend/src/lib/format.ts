import type { Money, Recommendation } from './api'

export function money(m: Money, decimals = false): string {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency: m.currency,
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(m.amount)
}

export function dateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function day(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso))
}

/** The backend sends local times without a zone; <input type="datetime-local"> wants "YYYY-MM-DDTHH:mm". */
export function toInputValue(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, 16) : ''
}

export const TAG_LABEL: Record<Recommendation['tags'][number], string> = {
  best_match: 'Best match',
  lowest_price: 'Lowest price',
  most_luggage_space: 'Most luggage space',
  your_car: 'Your current car',
}
