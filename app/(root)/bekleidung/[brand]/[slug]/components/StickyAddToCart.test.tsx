import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import StickyAddToCart from './StickyAddToCart'

describe('StickyAddToCart inline', () => {
  it('can be used straight away, before any scrolling', () => {
    const onCta = vi.fn()
    render(
      <StickyAddToCart
        inline
        productName="Cargo Pant"
        formattedPrice="99,95 €"
        selectedSize={null}
        ctaLabel="Größe wählen"
        isOutOfStock={false}
        onCta={onCta}
        watchRef={{ current: null }}
      />,
    )

    // getByRole leaves out hidden elements, which the scroll-triggered bar is at this point.
    fireEvent.click(screen.getByRole('button', { name: 'Größe wählen' }))

    expect(onCta).toHaveBeenCalledTimes(1)
  })

  it.each([[true, true], [false, false]])('shows the price in the sale red only for a sale (%s)', (onSale, red) => {
    render(
      <StickyAddToCart
        inline
        onSale={onSale}
        productName="Hoodie"
        formattedPrice="69,95 €"
        selectedSize={null}
        ctaLabel="Größe wählen"
        isOutOfStock={false}
        onCta={() => {}}
        watchRef={{ current: null }}
      />,
    )

    expect(screen.getByText('69,95 €').classList.contains('text-[#B3261E]')).toBe(red)
  })

  it.each([['89,95 €', true], [null, false]])('crosses out the old price only when there is one (%s)', (originalPrice, shown) => {
    const { container } = render(
      <StickyAddToCart
        inline
        onSale={shown}
        productName="Hoodie"
        formattedPrice="69,95 €"
        originalPrice={originalPrice}
        selectedSize={null}
        ctaLabel="Größe wählen"
        isOutOfStock={false}
        onCta={() => {}}
        watchRef={{ current: null }}
      />,
    )

    expect(container.querySelector('s')?.textContent ?? null).toBe(shown ? '89,95 €' : null)
  })

  it('is gone once dismissed, so only one buy button is left', () => {
    render(
      <StickyAddToCart
        inline
        dismissed
        productName="Cargo Pant"
        formattedPrice="99,95 €"
        selectedSize={null}
        ctaLabel="Größe wählen"
        isOutOfStock={false}
        onCta={() => {}}
        watchRef={{ current: null }}
      />,
    )

    expect(screen.queryByRole('button', { name: 'Größe wählen' })).not.toBeInTheDocument()
  })

  it('goes back up only when the product name itself is tapped', () => {
    const onNameClick = vi.fn()
    render(
      <StickyAddToCart
        inline
        productName="Cargo Pant"
        formattedPrice="99,95 €"
        selectedSize={null}
        ctaLabel="Größe wählen"
        isOutOfStock={false}
        onCta={() => {}}
        onNameClick={onNameClick}
        watchRef={{ current: null }}
      />,
    )

    fireEvent.click(screen.getByText('99,95 €'))
    expect(onNameClick).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cargo Pant' }))
    expect(onNameClick).toHaveBeenCalledTimes(1)
  })
})
