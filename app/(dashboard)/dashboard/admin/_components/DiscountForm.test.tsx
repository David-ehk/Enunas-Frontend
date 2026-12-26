import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import DiscountForm from './DiscountForm'
import { FetchError } from '@/lib/api'
import type { DiscountResponse } from '@/types/api'

afterEach(cleanup)

const stored = { id: 3, code: 'SALE7', percent: 0.07, validFrom: null, validUntil: null, maxUses: null, usedCount: 0, active: true, type: 'BRAND' } as unknown as DiscountResponse

function open(initial?: DiscountResponse) {
  const send = vi.fn().mockResolvedValue(stored)
  const { container } = render(
    <DiscountForm open onClose={() => {}} onSaved={() => {}} initial={initial} maxPercent={15} isAdmin={false} onCreate={send} onUpdate={send} />,
  )
  return { send, submit: () => fireEvent.submit(container.querySelector('form')!) }
}

describe('discount percent', () => {
  it('sends 0.1 for the typed 10', async () => {
    const { send, submit } = open()
    fireEvent.change(screen.getByPlaceholderText('WELCOME10'), { target: { value: 'ZZTEST' } })
    fireEvent.change(screen.getByPlaceholderText('10'), { target: { value: '10' } })
    submit()
    await waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ percent: 0.1 })))
  })

  it('refuses more than the brand may give', () => {
    const { send, submit } = open()
    fireEvent.change(screen.getByPlaceholderText('WELCOME10'), { target: { value: 'ZZTEST' } })
    fireEvent.change(screen.getByPlaceholderText('10'), { target: { value: '16' } })
    submit()
    expect(screen.getByText('Maximal 15 % erlaubt.')).toBeTruthy()
    expect(send).not.toHaveBeenCalled()
  })

  it('shows a stored 0.07 as 7 and saves it unchanged', async () => {
    const { send, submit } = open(stored)
    expect(screen.getByPlaceholderText<HTMLInputElement>('10').value).toBe('7')
    submit()
    await waitFor(() => expect(send).toHaveBeenCalledWith(3, expect.objectContaining({ percent: 0.07 })))
  })
})

it('keeps start and end when only something else is saved, the backend sends UTC without a zone', async () => {
  const { send, submit } = open({ ...stored, validFrom: '2026-07-01T08:00:00', validUntil: '2026-12-31T22:59:00' })
  submit()
  await waitFor(() => expect(send).toHaveBeenCalledWith(3, expect.objectContaining({
    validFrom: '2026-07-01T08:00:00.000Z', validUntil: '2026-12-31T22:59:00.000Z',
  })))
})

describe('what a brand is told before saving', () => {
  const NEW = 'Neue Codes funktionieren erst, wenn Enunas sie freigegeben hat.'
  const EDIT = 'Mehr Rabatt, eine längere Gültigkeit oder mehr Nutzungen prüfen wir neu. Bis zur Freigabe funktioniert der Code nicht.'

  it('a new code waits for the approval', () => {
    open()
    expect(screen.getByText(NEW)).toBeTruthy()
    expect(screen.queryByText(EDIT)).toBeNull()
  })

  it('a bigger offer stops the code until it is approved again', () => {
    open(stored)
    expect(screen.getByText(EDIT)).toBeTruthy()
    expect(screen.queryByText(NEW)).toBeNull()
  })

  it.each([undefined, { ...stored, type: 'ADMIN' as const }])('an admin code needs no approval', (initial) => {
    render(<DiscountForm open onClose={() => {}} onSaved={() => {}} initial={initial} maxPercent={10} isAdmin />)
    expect(screen.queryByText(NEW)).toBeNull()
    expect(screen.queryByText(EDIT)).toBeNull()
  })
})

describe('a refused save', () => {
  it.each([
    [409, 'Dieser Code wurde von Enunas gesperrt. Du kannst ihn nicht ändern.', 'Dieser Code wurde von Enunas gesperrt. Du kannst ihn nicht ändern.'],
    [400, 'Discount code already exists: SALE7', 'Dieser Code existiert bereits.'],
  ])('%i %s', async (status, server, shown) => {
    const { send, submit } = open(stored)
    send.mockRejectedValue(new FetchError(status, server, server))
    submit()
    expect(await screen.findByText(shown)).toBeTruthy()
  })
})

it('says that a code created as inactive is still active, and shows it in the list', async () => {
  const alert = vi.spyOn(window, 'alert').mockReturnValue()
  const onSaved = vi.fn()
  const onClose = vi.fn()
  const onCreate = vi.fn().mockResolvedValue({ ...stored, code: 'ZZTEST', type: 'ADMIN', active: true })
  render(<DiscountForm open onClose={onClose} onSaved={onSaved} maxPercent={10} isAdmin onCreate={onCreate} />)
  fireEvent.change(screen.getByPlaceholderText('WELCOME10'), { target: { value: 'ZZTEST' } })
  fireEvent.change(screen.getByPlaceholderText('10'), { target: { value: '10' } })
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(screen.getByRole('button', { name: 'Erstellen' }))
  await waitFor(() => expect(onClose).toHaveBeenCalled())
  expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ active: false }))
  expect(onSaved).toHaveBeenCalled()
  expect(alert).toHaveBeenCalledWith(
    'Der Code „ZZTEST“ ist angelegt, aber vermutlich noch aktiv: Das Deaktivieren hat nicht geklappt. Bitte prüfe ihn in der Liste und deaktiviere ihn dort.',
  )
})
