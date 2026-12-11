import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { authApi } from './authApi'

let spy: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  spy = vi.fn().mockResolvedValue(new Response(null, { status: 200, headers: { 'content-length': '0' } }))
  vi.stubGlobal('fetch', spy)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

// ISS-0029: the backend binds a reset code to the account it was sent to, so the email travels
// with the code. The old backend ignores the extra field, which is why this ships first.
describe('authApi.resetPassword', () => {
  it('sends email, token and new password together', async () => {
    await authApi.resetPassword({ email: 'kundin@example.de', token: '123456', newPassword: 'longenough' })
    const [url, init] = spy.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.test/auth/reset-password')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ email: 'kundin@example.de', token: '123456', newPassword: 'longenough' })
  })
})
