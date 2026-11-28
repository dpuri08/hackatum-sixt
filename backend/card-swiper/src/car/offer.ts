import type { Car, Offer, OfferPrice } from './types.ts'

export function carFromOffer(offer: Offer): Car {
  return { ...offer, id: offer.offer_id }
}

/** URL of the offer's side-view image (first image group if there is no side view), or '' if it has none. */
export function offerImageUrl(offer: Offer, size: 'small' | 'medium' | 'large'): string {
  const groups = offer.vehicle_images_v2
  const group = groups.find((g) => g.key === 'sideview') ?? groups[0]
  const image = group?.images[0]
  return image ? image[`${size}_url`] : ''
}

/** e.g. "€64.99 total", "€21.66 / day". */
export function formatPrice(price: OfferPrice): string {
  const { currency_code, value } = price.display_amount
  const amount = new Intl.NumberFormat(undefined, { style: 'currency', currency: currency_code }).format(value)
  return `${amount} ${price.display_suffix}`
}

/** A price split for display: `whole` is the integer amount; `prefix`/`rest` hold the currency sign, decimal separator and cents (locale order). */
export interface PriceParts {
  prefix: string
  whole: string
  rest: string
  suffix: string
}

export function priceParts(price: OfferPrice): PriceParts {
  const { currency_code, value } = price.display_amount
  const parts = new Intl.NumberFormat(undefined, { style: 'currency', currency: currency_code }).formatToParts(value)
  const firstInt = parts.findIndex((p) => p.type === 'integer')
  let lastInt = firstInt
  while (parts[lastInt + 1] && ['integer', 'group'].includes(parts[lastInt + 1].type)) lastInt++
  const join = (ps: Intl.NumberFormatPart[]) => ps.map((p) => p.value).join('')
  return {
    prefix: join(parts.slice(0, firstInt)),
    whole: join(parts.slice(firstInt, lastInt + 1)),
    rest: join(parts.slice(lastInt + 1)),
    suffix: price.display_suffix,
  }
}

/** "Electric", "Hybrid" or "Combustion" (the offer has only the two flags). */
export function driveType(offer: Offer): string {
  return offer.is_electric ? 'Electric' : offer.is_hybrid ? 'Hybrid' : 'Combustion'
}
