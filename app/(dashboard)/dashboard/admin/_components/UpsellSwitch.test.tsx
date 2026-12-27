import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import UpsellSwitch from './UpsellSwitch'
import { upsellSettingsApi } from '@/lib/api/modules/upsellSettingsApi'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const offerSwitch = () => screen.getByRole('switch', { name: 'Angebot nach dem Kauf' })

async function open(enabled: boolean) {
  vi.spyOn(upsellSettingsApi, 'get').mockResolvedValue({ enabled })
  await act(async () => { render(<UpsellSwitch />) })
}

describe('UpsellSwitch', () => {
  it.each([true, false])('shows the saved state (%s) and saves the opposite on click', async enabled => {
    const save = vi.spyOn(upsellSettingsApi, 'save').mockImplementation(async s => s)
    await open(enabled)
    expect(offerSwitch().getAttribute('aria-checked')).toBe(String(enabled))

    await act(async () => { fireEvent.click(offerSwitch()) })

    expect(save).toHaveBeenCalledWith({ enabled: !enabled })
    expect(offerSwitch().getAttribute('aria-checked')).toBe(String(!enabled))
  })

  it('keeps the old state and says so when saving fails', async () => {
    vi.spyOn(upsellSettingsApi, 'save').mockRejectedValue(new Error('down'))
    await open(true)

    await act(async () => { fireEvent.click(offerSwitch()) })

    expect(offerSwitch().getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('alert').textContent).toContain('nicht gespeichert')
  })

  it('offers no switch when the saved state could not be loaded', async () => {
    vi.spyOn(upsellSettingsApi, 'get').mockRejectedValue(new Error('down'))
    await act(async () => { render(<UpsellSwitch />) })

    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.getByRole('alert').textContent).toContain('konnte nicht geladen werden')
  })
})
