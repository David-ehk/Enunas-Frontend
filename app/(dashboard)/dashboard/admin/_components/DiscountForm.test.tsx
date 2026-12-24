import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import DiscountForm from './DiscountForm'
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
