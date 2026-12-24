import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ImageGallery from './ImageGallery'

beforeAll(() => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  // Missing in jsdom; the gallery's desktop cursor asks it.
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})

const close = () => screen.queryByRole('button', { name: 'Zurück zu den Produktfotos' })

describe('ImageGallery back-to-photos button', () => {
  it('is not there while the page rests on the photos', () => {
    render(<ImageGallery images={['/a.jpg']} productName="Jacke" />)
    expect(close()).toBeNull()
  })

  it('is offered on a product without photos too', () => {
    const onBackToPhotos = vi.fn()
    render(<ImageGallery images={[]} productName="Jacke" onBackToPhotos={onBackToPhotos} />)

    fireEvent.click(close()!)
    expect(onBackToPhotos).toHaveBeenCalledTimes(1)
  })

  it('is offered once the page has swiped up, and asks to go back', () => {
    const onBackToPhotos = vi.fn()
    render(<ImageGallery images={['/a.jpg']} productName="Jacke" onBackToPhotos={onBackToPhotos} />)

    fireEvent.click(close()!)
    expect(onBackToPhotos).toHaveBeenCalledTimes(1)
  })
})

describe('ImageGallery product video', () => {
  const video = { url: '/v.mp4', poster: '/p.jpg' }
  const slides = (c: HTMLElement) =>
    Array.from(c.querySelectorAll('img[alt*="Ansicht"], video')).map(el => el.tagName)

  it('has no video element without a video', () => {
    const { container } = render(<ImageGallery images={['/a.jpg']} productName="Jacke" />)
    expect(container.querySelector('video')).toBeNull()
  })

  it('shows the video second, loading nothing before it is on screen and without player controls', () => {
    const { container } = render(<ImageGallery images={['/a.jpg', '/b.jpg']} productName="Jacke" video={video} />)
    expect(slides(container)).toEqual(['IMG', 'VIDEO', 'IMG'])
    const el = container.querySelector('video')!
    expect(el.getAttribute('preload')).toBe('none')
    expect(el.getAttribute('poster')).toBe('/p.jpg')
    expect(el.hasAttribute('src')).toBe(false)
    expect(el.hasAttribute('controls')).toBe(false)
    expect(el.hasAttribute('playsinline')).toBe(true)
    expect(el.hasAttribute('autoplay')).toBe(false)
  })

  it('shows the video of a product without photos', () => {
    const { container } = render(<ImageGallery images={[]} productName="Jacke" video={video} />)
    expect(container.querySelector('video')).not.toBeNull()
  })

  it('zooms the photo that was clicked, also behind the video', () => {
    HTMLImageElement.prototype.decode = () => Promise.resolve()
    render(<ImageGallery images={['/a.jpg', '/b.jpg']} productName="Jacke" video={video} />)

    fireEvent.click(screen.getByAltText('Jacke - Ansicht 2'))

    expect(screen.getByRole('button', { name: 'Zu Bild 2' }).getAttribute('aria-current')).toBe('true')
  })
})
