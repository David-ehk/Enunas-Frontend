import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import RegisterPage from './page'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

const fetchMock = vi.fn()
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const form = () => document.querySelector('form')!
const fill = (selector: string, value: string) => fireEvent.change(document.querySelector(selector)!, { target: { value } })
function fillAll() {
  form().querySelectorAll<HTMLInputElement>('input[required]').forEach((el, i) => {
    if (el.type === 'checkbox') fireEvent.click(el)
    else fireEvent.change(el, { target: { value: el.type === 'email' ? 'a@b.de' : el.type === 'url' ? 'https://b.de' : `Wert ${i}` } })
  })
}

it('points out every missing field of an empty application', () => {
  render(<RegisterPage />)
  fireEvent.submit(form())
  expect(screen.getByText('Bitte füllen Sie die rot markierten Felder aus.')).toBeTruthy()
  expect(document.activeElement).toBe(form().querySelector('input:invalid'))
  expect(fetchMock).not.toHaveBeenCalled()
})

it('refuses a short password and a German postcode that is none, before sending', () => {
  render(<RegisterPage />)
  fillAll()
  fill('input[type=password]', 'kurz')
  fireEvent.submit(form())
  expect(screen.getByText('Das Passwort braucht mindestens 8 Zeichen.')).toBeTruthy()
  fill('input[type=password]', 'lang genug 1')
  fill('input[autocomplete=postal-code]', 'abc')
  fireEvent.submit(form())
  expect(screen.getByText('PLZ: 5 Ziffern.')).toBeTruthy()
  expect(fetchMock).not.toHaveBeenCalled()
})

// ISS-0035: German brands only for now.
it('offers only Germany as the country and sends it', async () => {
  fetchMock.mockResolvedValue(new Response('{}', { status: 201, headers: { 'Content-Type': 'application/json' } }))
  render(<RegisterPage />)
  expect(screen.getByText('Deutschland')).toBeTruthy()
  expect(screen.queryByText('Frankreich')).toBeNull()
  fillAll()
  fill('input[type=password]', 'lang genug 1')
  fill('input[autocomplete=postal-code]', '10115')
  fill('input[placeholder=DE123456789]', 'DE123456789')
  fireEvent.submit(form())
  expect(await screen.findByText('Bewerbung eingegangen')).toBeTruthy()
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).addressCountry).toBe('DE')
})

it('links the privacy policy in the form, in a new tab so the form is not lost', () => {
  render(<RegisterPage />)
  const link = screen.getByRole('link', { name: 'Datenschutzerklärung' })
  expect(link.closest('form')).not.toBeNull()
  expect(link.getAttribute('href')).toBe('/datenschutzerklaerung')
  expect(link.getAttribute('target')).toBe('_blank')
})
