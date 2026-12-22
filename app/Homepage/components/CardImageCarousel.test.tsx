import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import CardImageCarousel from './CardImageCarousel'

function setup(images: string[]) {
  const view = render(<CardImageCarousel images={images} alt="Jacke" sizes="50vw" />)
  const track = view.container.querySelector('[data-carousel-track]') as HTMLElement | null
  if (track) {
    Object.defineProperty(track, 'clientWidth', { value: 200, configurable: true })
    track.scrollTo = vi.fn() as unknown as typeof track.scrollTo
  }
  return { ...view, track }
}

describe('CardImageCarousel', () => {
  it('shows one photo with no controls', () => {
    setup(['/a.jpg'])
    expect(screen.getAllByRole('img')).toHaveLength(1)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Bild 1 von/)).not.toBeInTheDocument()
  })

  // Performance requirement: photos load one step ahead, never all at once. Nothing beyond the
  // cover before the card is touched or hovered; then only the next photo; then the one after.
  it('loads the cover, then only the next photo, one step ahead of the shopper', () => {
    const { track } = setup(['/a.jpg', '/b.jpg', '/c.jpg'])
    expect(track!.querySelectorAll('img')).toHaveLength(1)
    expect(track!.children).toHaveLength(3) // the empty slides still make the track swipeable

    fireEvent.pointerEnter(track!)
    expect(track!.querySelectorAll('img')).toHaveLength(2)

    track!.scrollLeft = 200
    fireEvent.scroll(track!)
    expect(track!.querySelectorAll('img')).toHaveLength(3)
  })

  it('steps to the next photo with the arrow without opening the card link', () => {
    const { track } = setup(['/a.jpg', '/b.jpg', '/c.jpg'])
    expect(screen.queryByRole('button', { name: 'Vorheriges Bild' })).not.toBeInTheDocument()

    const notPrevented = fireEvent.click(screen.getByRole('button', { name: 'Nächstes Bild' }))

    expect(notPrevented).toBe(false) // preventDefault was called, so the surrounding link does not navigate
    expect(track!.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 200 }))
  })

  it('follows a swipe: the line shows the current photo and the end arrow goes away', () => {
    const { track } = setup(['/a.jpg', '/b.jpg', '/c.jpg'])
    expect(screen.getByLabelText('Bild 1 von 3')).toBeInTheDocument()

    track!.scrollLeft = 400
    fireEvent.scroll(track!)

    expect(screen.getByLabelText('Bild 3 von 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Nächstes Bild' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vorheriges Bild' })).toBeInTheDocument()
  })
})
