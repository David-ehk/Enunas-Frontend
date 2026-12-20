import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SizeSheet from './SizeSheet'

describe('SizeSheet with buttons', () => {
  it('adds the tapped size at once and refuses a sold-out one', () => {
    const onConfirm = vi.fn()
    render(
      <SizeSheet
        buttons
        open
        onOpenChange={() => {}}
        productName="Hoodie"
        label="Größe"
        sizes={[{ size: 'S', unavailable: true }, { size: 'M', unavailable: false }]}
        onConfirm={onConfirm}
      />,
    )

    expect(screen.getByRole('button', { name: 'S, ausverkauft' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'M' }))
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith('M')
  })
})
