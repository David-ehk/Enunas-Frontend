import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { gunzipSync } from 'node:zlib'

vi.mock('next/navigation', () => ({ usePathname: () => '/orders/ENS-2026-1/confirmation' }))

// The installed PostHog library runs for real here; only the network is replaced. The fake server
// switches on every feature a PostHog project can enable remotely, because those requests do not
// pass `before_send`.
const REMOTE_CONFIG = {
  hasFeatureFlags: true, surveys: true, heatmaps: true, productTours: true,
  autocaptureExceptions: true, capturePerformance: true, captureDeadClicks: true,
  sessionRecording: { endpoint: '/s/' }, logs: { captureConsoleLogs: true },
  conversations: { enabled: true, token: 't' }, supportedCompression: [],
}

const sent: string[] = []

/** The library sends plain JSON, base64 in a form field, or gzip. */
function readable(bytes: Buffer): string {
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) return gunzipSync(bytes).toString('utf8')
  const text = bytes.toString('utf8')
  return text.startsWith('data=') ? atob(decodeURIComponent(text.slice(5))) : text
}

function bytesOf(body: unknown): Promise<Buffer> {
  if (body instanceof Blob) {
    return new Promise(resolve => {
      const reader = new FileReader()
      reader.onload = () => resolve(Buffer.from(reader.result as ArrayBuffer))
      reader.readAsArrayBuffer(body)
    })
  }
  return Promise.resolve(typeof body === 'string' ? Buffer.from(body) : Buffer.from((body ?? '') as ArrayBuffer))
}

async function record(url: string, body: unknown): Promise<void> {
  sent.push(`${url} ${readable(await bytesOf(body))}`)
}

beforeEach(() => {
  sent.length = 0
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test')
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_HOST', 'https://posthog.test')
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    await record(url, init?.body)
    return new Response(JSON.stringify(REMOTE_CONFIG))
  }))
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: (url: string, body: unknown) => { void record(url, body); return true },
  })
  Object.defineProperty(document, 'referrer', {
    configurable: true, value: 'https://www.google.com/search?q=searched-words&order=ENS-2026-1',
  })
  // jsdom loads no scripts and reports nothing. A browser reports the failure, and the library
  // then asks for the config as JSON.
  const append = Node.prototype.appendChild
  const insert = Node.prototype.insertBefore
  const fail = (node: Node) => {
    if (node instanceof HTMLScriptElement) setTimeout(() => node.dispatchEvent(new Event('error')), 0)
  }
  vi.spyOn(Node.prototype, 'appendChild').mockImplementation(function <T extends Node>(this: Node, node: T) {
    fail(node)
    return append.call(this, node) as T
  })
  vi.spyOn(Node.prototype, 'insertBefore').mockImplementation(function <T extends Node>(this: Node, node: T, child: Node | null) {
    fail(node)
    return insert.call(this, node, child) as T
  })
  window.history.replaceState(null, '', '/orders/ENS-2026-1/confirmation?email=a@b.de&gclid=ad-click-1&fbclid=ad-click-2&utm_source=ad-campaign')
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('sends no order number, e-mail, advertising id or origin of the visit, and leaves nothing on the device', async () => {
  const { PostHogProvider } = await import('./providers')
  render(<PostHogProvider><p>Shop</p></PostHogProvider>)
  // Longer than the batch interval of the library (3 s), so that queued events go out too.
  await new Promise(resolve => setTimeout(resolve, 3500))
  window.dispatchEvent(new Event('pagehide'))
  await new Promise(resolve => setTimeout(resolve, 100))

  // Otherwise the checks below would pass because nothing was sent at all.
  expect(sent.some(request => request.includes('$pageview'))).toBe(true)
  expect(sent.some(request => request.includes('$pageleave'))).toBe(true)
  expect(sent.filter(request => /ENS-2026-1|a(@|%40)b\.de/.test(request))).toEqual([])
  // The policy names what is sent. Origin and campaign are not on that list, not even as empty fields.
  expect(sent.filter(request => /ad-click|ad-campaign|searched-words|google|gclid|fbclid|utm_|ph_keyword|search_engine|session_entry|referr/i.test(request))).toEqual([])
  expect(sent.map(request => new URL(request.split(' ')[0]).pathname).filter(path => path !== '/e/' && path !== '/i/v0/e/')).toEqual([])
  expect([localStorage.length, sessionStorage.length, document.cookie]).toEqual([0, 0, ''])
}, 15000)
