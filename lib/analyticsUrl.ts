// Page addresses may hold an e-mail, an order number or a tracking number. The privacy policy
// promises that none of these reach the analytics service.

/** A page address without query and hash, and with the order number in the path masked. */
export function anonymousPath(url: string): string {
  return url
    .replace(/[?#].*$/, '')
    .replace(/\/(orders|mock-checkout)\/[^/]+/, '/$1/_')
}

// All that may leave the browser, so a property the library adds on its own (advertising ids, campaign,
// referrer, search words) stays here. The privacy policy names each of these: change both together.
const ALLOWED = new Set([
  // Needed to accept and count an event. The ids are random and live in memory only.
  'token', 'distinct_id', '$device_id', '$session_id', '$window_id', '$pageview_id', '$insert_id', '$time',
  '$lib', '$lib_version', '$is_identified', '$process_person_profile',
  // Browser, screen size and page.
  '$browser', '$browser_version', '$screen_height', '$screen_width', '$current_url', '$host', '$pathname',
  // Our own events, see analyticsEvents.ts.
  'term', 'result_count', 'product_id', 'brand_slug', 'price', 'size', 'value', 'item_count',
])
const ADDRESSES = new Set(['$current_url', '$pathname'])

interface AnalyticsEvent {
  properties: Record<string, unknown>
  $set?: Record<string, unknown>
  $set_once?: Record<string, unknown>
}

/** PostHog `before_send`: keeps only what the privacy policy names. */
export function withoutPersonalData<E extends AnalyticsEvent>(event: E | null): E | null {
  if (!event) return null
  const properties = Object.fromEntries(
    Object.entries(event.properties)
      .filter(([key]) => ALLOWED.has(key))
      .map(([key, value]) => [key, ADDRESSES.has(key) && typeof value === 'string' ? anonymousPath(value) : value]),
  )
  return { ...event, properties, $set: undefined, $set_once: undefined }
}
