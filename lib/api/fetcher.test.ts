import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { getBaseUrl, fetcher, FetchError, setOnUnauthorized } from './fetcher'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('getBaseUrl', () => {
  it('returns NEXT_PUBLIC_API_URL when set', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.enunas.com')
    expect(getBaseUrl()).toBe('https://api.enunas.com')
  })

  it('throws in production when the URL is unset (no silent localhost)', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', '')
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => getBaseUrl()).toThrow(/NEXT_PUBLIC_API_URL is not set/)
  })

  it('falls back to localhost outside production', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', '')
    vi.stubEnv('NODE_ENV', 'development')
    expect(getBaseUrl()).toBe('http://localhost:8080')
  })
})

describe('fetcher error envelope', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  })

  it('exposes a backend error code and path, and leaves code undefined when absent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({
        timestamp: 't', status: 409, error: 'Conflict',
        code: 'PRODUCT_HAS_ORDERS',
        message: 'Product 41 has been ordered', path: '/products/delete/41',
      }),
      { status: 409 },
    )))
    const err = await fetcher('/products/delete/41', { auth: false }).catch((e) => e) as FetchError
    expect(err.code).toBe('PRODUCT_HAS_ORDERS')
    expect(err.path).toBe('/products/delete/41')
    expect(err.serverMessage).toBe('Product 41 has been ordered')
    expect(err.message).toMatch(/bereits bestellt/)

    // An error without a code keeps falling back to the message.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({
        timestamp: 't', status: 404, error: 'Not Found',
        message: 'No product found with slug: nope', path: '/products/slug/nope',
      }),
      { status: 404 },
    )))
    const plain = await fetcher('/products/slug/nope', { auth: false }).catch((e) => e) as FetchError
    expect(plain.code).toBeUndefined()
    expect(plain.path).toBe('/products/slug/nope')
    expect(plain.message).toBe('No product found with slug: nope')
  })

  it('translates a 403 and keeps the English string for logs', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ timestamp: 't', status: 403, error: 'Forbidden', message: 'Access denied', path: '/admin/orders' }),
      { status: 403 },
    )))
    const err = await fetcher('/admin/orders', { auth: false }).catch((e) => e) as FetchError
    expect(err).toBeInstanceOf(FetchError)
    expect(err.status).toBe(403)
    expect(err.message).toMatch(/Berechtigung/)
    expect(err.serverMessage).toBe('Access denied')
  })

  it('passes a domain 409 through verbatim', async () => {
    const msg = 'Product 41 still has listings. Remove them first.'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ status: 409, error: 'Conflict', message: msg, path: '/products/delete/41' }),
      { status: 409 },
    )))
    const err = await fetcher('/products/delete/41', { auth: false }).catch((e) => e) as FetchError
    expect(err.message).toBe(msg)
  })
})

describe('fetcher error body', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  })

  it('keeps the parsed error body for callers that need extra fields', async () => {
    const payload = {
      status: 409, code: 'DEADLINE_PASSED', message: 'x', path: '/public/withdrawals',
      items: [{ itemId: 41, reasonNotWithdrawable: 'DEADLINE_PASSED' }],
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 409 })))
    const err = await fetcher('/public/withdrawals', { auth: false }).catch((e) => e)
    expect((err as FetchError).body).toEqual(payload)
    expect((err as FetchError).code).toBe('DEADLINE_PASSED')
  })

  it('body is undefined for a non-JSON error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Bad Gateway', { status: 502 })))
    const err = await fetcher('/public/withdrawals', { auth: false }).catch((e) => e)
    expect((err as FetchError).body).toBeUndefined()
  })
})

describe('401 handling', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
    localStorage.clear()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ status: 401, error: 'Unauthorized', message: 'Authentication required', path: '/users/me' }),
      { status: 401 },
    )))
  })

  it('does NOT clear auth state when no token was sent', async () => {
    const onUnauth = vi.fn()
    setOnUnauthorized(onUnauth)
    await fetcher('/users/me').catch(() => {})
    expect(onUnauth).not.toHaveBeenCalled()
  })

  it('clears auth state when a token was sent and rejected', async () => {
    localStorage.setItem('enunas_token', 'stale-jwt')
    const onUnauth = vi.fn()
    setOnUnauthorized(onUnauth)
    await fetcher('/users/me').catch(() => {})
    expect(onUnauth).toHaveBeenCalledTimes(1)
  })

  it('does NOT clear auth state for an explicitly anonymous request', async () => {
    localStorage.setItem('enunas_token', 'valid-jwt')
    const onUnauth = vi.fn()
    setOnUnauthorized(onUnauth)
    await fetcher('/products/1', { auth: false }).catch(() => {})
    expect(onUnauth).not.toHaveBeenCalled()
  })
})

describe('fetcher with a file upload', () => {
  it('leaves the content type to the browser for FormData, so the multipart boundary is set', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
    const spy = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', spy)
    const body = new FormData()
    body.set('file', new File(['x'], 'a.png'))
    await fetcher('/upload', { method: 'POST', body })
    const headers = spy.mock.calls[0][1].headers as Record<string, string>
    expect(headers['Content-Type']).toBeUndefined()
  })
})

describe('a 401 for a request that was already on its way', () => {
  it('does not end a login that got a new token meanwhile', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
    const loggedOut = vi.fn()
    setOnUnauthorized(loggedOut)
    localStorage.setItem('enunas_token', 'alt')
    vi.stubGlobal('fetch', vi.fn(async () => {
      localStorage.setItem('enunas_token', 'neu')
      return new Response(null, { status: 401 })
    }))
    await expect(fetcher('/users/me')).rejects.toBeInstanceOf(FetchError)
    expect(loggedOut).not.toHaveBeenCalled()
    localStorage.clear()
  })
})
