// Page addresses may hold an e-mail, an order number or a tracking number. The privacy policy
// promises that none of these reach the analytics service.

/** A page address without query and hash, and with the order number in the path masked. */
export function anonymousPath(url: string): string {
  return url
    .replace(/[?#].*$/, '')
    .replace(/\/(orders|mock-checkout)\/[^/]+/, '/$1/_')
}

const HOLDS_ADDRESS = /url|pathname|referrer$/i

function cleanAddresses(props: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(props).map(([key, value]) =>
      [key, typeof value === 'string' && HOLDS_ADDRESS.test(key) ? anonymousPath(value) : value]),
  )
}

interface AnalyticsEvent {
  properties: Record<string, unknown>
  $set?: Record<string, unknown>
  $set_once?: Record<string, unknown>
}

/** PostHog `before_send`: cleans the addresses it adds to every event on its own. */
export function withoutPersonalUrls<E extends AnalyticsEvent>(event: E | null): E | null {
  if (!event) return null
  return {
    ...event,
    properties: cleanAddresses(event.properties),
    ...(event.$set && { $set: cleanAddresses(event.$set) }),
    ...(event.$set_once && { $set_once: cleanAddresses(event.$set_once) }),
  }
}
