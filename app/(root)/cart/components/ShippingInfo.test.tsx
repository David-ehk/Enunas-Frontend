import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import ShippingInfo from './ShippingInfo'

afterEach(cleanup)

const line = (brand: string) => ({ brand, subtotal: 50, cost: 5, free: false, remaining: null })

describe('shipping info behind the i in the cart', () => {
  it('shows the explanation only after the i is clicked, without repeating a single brand', () => {
    render(<ShippingInfo lines={[line('Acme')]} />)
    expect(screen.queryByText(/Jede Marke versendet selbst/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Info zum Versand' }))
    expect(screen.getByText(/Jede Marke versendet selbst/)).toBeTruthy()
    expect(screen.queryByText(/Acme/)).toBeNull()
  })

  it('breaks the amount down when several brands ship', () => {
    render(<ShippingInfo lines={[line('Acme'), line('Bolt')]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Info zum Versand' }))
    expect(screen.getByText(/Acme: 5,00/)).toBeTruthy()
    expect(screen.getByText(/Bolt: 5,00/)).toBeTruthy()
  })
})
