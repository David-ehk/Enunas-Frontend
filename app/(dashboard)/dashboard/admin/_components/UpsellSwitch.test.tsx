import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import UpsellSwitch from './UpsellSwitch'
import { upsellSettingsApi } from '@/lib/api/modules/upsellSettingsApi'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const offerSwitch = () => screen.getByRole('switch', { name: 'Angebot nach dem Kauf' })
const chance = () => screen.getByRole('spinbutton', { name: 'Häufigkeit in Prozent' }) as HTMLInputElement
const saveChance = () => screen.getByRole('button', { name: 'Speichern' }) as HTMLButtonElement

async function open(enabled: boolean, chancePercent = 20) {
  vi.spyOn(upsellSettingsApi, 'get').mockResolvedValue({ enabled, chancePercent })
  await act(async () => { render(<UpsellSwitch />) })
}

describe('UpsellSwitch', () => {
  it.each([true, false])('shows the saved state (%s) and saves the opposite on click', async enabled => {
    const save = vi.spyOn(upsellSettingsApi, 'save').mockImplementation(async s => s)
    await open(enabled)
    expect(offerSwitch().getAttribute('aria-checked')).toBe(String(enabled))

    await act(async () => { fireEvent.click(offerSwitch()) })

    expect(save).toHaveBeenCalledWith({ enabled: !enabled, chancePercent: 20 })
    expect(offerSwitch().getAttribute('aria-checked')).toBe(String(!enabled))
  })

  it('saves a new frequency and leaves the switch as it is', async () => {
    const save = vi.spyOn(upsellSettingsApi, 'save').mockImplementation(async s => s)
    await open(true)
    expect(chance().value).toBe('20')
    expect(saveChance().disabled).toBe(true)

    fireEvent.change(chance(), { target: { value: '35' } })
    await act(async () => { fireEvent.click(saveChance()) })

    expect(save).toHaveBeenCalledWith({ enabled: true, chancePercent: 35 })
    expect(chance().value).toBe('35')
    expect(saveChance().disabled).toBe(true)
  })

  it.each(['', '0', '101', '12.5'])('does not save the frequency "%s"', async value => {
    await open(true)
    fireEvent.change(chance(), { target: { value } })
    expect(saveChance().disabled).toBe(true)
  })

  it('warns above 50 and still lets the admin decide', async () => {
    const save = vi.spyOn(upsellSettingsApi, 'save').mockImplementation(async s => s)
    await open(true)
    fireEvent.change(chance(), { target: { value: '50' } })
    expect(screen.queryByText(/nur ein Teil der Kunden/)).toBeNull()

    fireEvent.change(chance(), { target: { value: '51' } })
    expect(screen.getByText(/nur ein Teil der Kunden/)).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Trotzdem speichern' })) })

    expect(save).toHaveBeenCalledWith({ enabled: true, chancePercent: 51 })
    expect(screen.getByText(/nur ein Teil der Kunden/)).toBeTruthy()
  })

  it('switching does not save a frequency that was only typed', async () => {
    const save = vi.spyOn(upsellSettingsApi, 'save').mockImplementation(async s => s)
    await open(true)
    fireEvent.change(chance(), { target: { value: '90' } })

    await act(async () => { fireEvent.click(offerSwitch()) })

    expect(save).toHaveBeenCalledWith({ enabled: false, chancePercent: 20 })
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
