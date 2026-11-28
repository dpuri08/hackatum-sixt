const KEY = 'mate-customer-id'

/**
 * A random id for this browser, so MATE can show "your" bookings without a login.
 * Not authentication: production should use SIXT's customer login instead.
 */
export function customerId(): string {
  let id = localStorage.getItem(KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(KEY, id)
  }
  return id
}
