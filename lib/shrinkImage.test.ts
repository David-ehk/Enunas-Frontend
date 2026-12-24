import { describe, it, expect, vi } from 'vitest'
import { shrinkImage, BRAND_LOGO, BRAND_HERO, fitWithin, hasTransparency, MAX_SHRUNK_BYTES, type ReadableImage } from './shrinkImage'

const KB = 1024
const blob = (bytes: number, type: string) => Object.defineProperty(new Blob([], { type }), 'size', { value: bytes })
const file = (bytes: number, type = 'image/jpeg') =>
  Object.defineProperty(new File([], 'bild', { type }), 'size', { value: bytes })

/** An image whose encoded size is `bytesPerPixel × pixels × quality`, like a real encoder roughly behaves. */
function image(width: number, height: number, opts: { bytesPerPixel?: number; writesWebp?: boolean; transparent?: boolean } = {}) {
  const { bytesPerPixel = 0.1, writesWebp = true, transparent = false } = opts
  const encode = vi.fn<ReadableImage['encode']>(async (size, type, quality) => {
    // Safari answers a WebP request with a PNG.
    const written = type === 'image/webp' && !writesWebp ? 'image/png' : type
    return blob(Math.round(size.width * size.height * bytesPerPixel * (written === 'image/png' ? 1 : quality)), written)
  })
  return { width, height, encode, isTransparent: () => transparent } satisfies ReadableImage
}

describe('fitWithin', () => {
  it('scales the longest edge down and keeps the proportions', () => {
    expect(fitWithin({ width: 4000, height: 3000 }, 2560)).toEqual({ width: 2560, height: 1920 })
    expect(fitWithin({ width: 3000, height: 4000 }, 800)).toEqual({ width: 600, height: 800 })
  })
  it('never enlarges and never reaches zero', () => {
    expect(fitWithin({ width: 400, height: 300 }, 800)).toEqual({ width: 400, height: 300 })
    expect(fitWithin({ width: 9000, height: 2 }, 800)).toEqual({ width: 800, height: 1 })
  })
})

describe('hasTransparency', () => {
  it('looks at every alpha value', () => {
    expect(hasTransparency(new Uint8ClampedArray([0, 0, 0, 255, 9, 9, 9, 255]))).toBe(false)
    expect(hasTransparency(new Uint8ClampedArray([0, 0, 0, 255, 9, 9, 9, 254]))).toBe(true)
  })
})

describe('shrinkImage', () => {
  it('scales a big photo to the longest edge', async () => {
    const photo = image(4000, 3000)
    const out = await shrinkImage(file(5000 * KB), BRAND_HERO, async () => photo)
    expect(out.type).toBe('image/jpeg')
    expect(out.size).toBeLessThanOrEqual(MAX_SHRUNK_BYTES)
    expect(photo.encode.mock.calls[0][0]).toEqual({ width: 2560, height: 1920 })
  })

  it('uploads a file that is already small enough untouched', async () => {
    const small = image(700, 700)
    const original = file(80 * KB, 'image/png')
    expect(await shrinkImage(original, BRAND_LOGO, async () => small)).toBe(original)
    expect(small.encode).not.toHaveBeenCalled()
  })

  it('uploads the original when the shrunk file would be bigger', async () => {
    const original = file(40 * KB)
    expect(await shrinkImage(original, BRAND_LOGO, async () => image(1000, 1000))).toBe(original)
  })

  it('lowers the quality before the size', async () => {
    const photo = image(2560, 1920, { bytesPerPixel: 0.28 })
    const out = await shrinkImage(file(5000 * KB), BRAND_HERO, async () => photo)
    expect(out.size).toBeLessThanOrEqual(MAX_SHRUNK_BYTES)
    expect(photo.encode.mock.calls.length).toBeGreaterThan(1)
    expect(new Set(photo.encode.mock.calls.map(([size]) => size.width))).toEqual(new Set([2560]))
  })

  it('lowers the size when quality alone is not enough', async () => {
    const photo = image(2560, 1920, { bytesPerPixel: 1 })
    const out = await shrinkImage(file(9000 * KB), BRAND_HERO, async () => photo)
    expect(out.size).toBeLessThanOrEqual(MAX_SHRUNK_BYTES)
    expect(photo.encode.mock.lastCall![0].width).toBeLessThan(2560)
  })

  it('writes WebP for a PNG where the browser can', async () => {
    const out = await shrinkImage(file(3000 * KB, 'image/png'), BRAND_LOGO, async () => image(2000, 2000, { transparent: true }))
    expect(out.type).toBe('image/webp')
  })

  it('keeps transparency in a browser that cannot write WebP, by staying with PNG', async () => {
    const out = await shrinkImage(file(3000 * KB, 'image/webp'), BRAND_LOGO, async () => image(2000, 2000, { writesWebp: false, transparent: true }))
    expect(out.type).toBe('image/png')
  })

  it('writes JPEG there when nothing is transparent', async () => {
    const out = await shrinkImage(file(3000 * KB, 'image/png'), BRAND_LOGO, async () => image(2000, 2000, { writesWebp: false }))
    expect(out.type).toBe('image/jpeg')
  })

  it('uploads an image this browser cannot read as it is, when the backend takes that size', async () => {
    const unreadable = async () => { throw new Error('decode') }
    const logo = file(5 * 1024 * KB)
    const hero = file(10 * 1024 * KB)
    expect(await shrinkImage(logo, BRAND_LOGO, unreadable)).toBe(logo)
    expect(await shrinkImage(hero, BRAND_HERO, unreadable)).toBe(hero)
    await expect(shrinkImage(hero, BRAND_LOGO, unreadable)).rejects.toThrow('Dieses Bild können wir nicht lesen.')
  })

  it('says clearly in German when the image cannot be read and is too big as it is', async () => {
    await expect(shrinkImage(file(6000 * KB), BRAND_LOGO, async () => { throw new Error('decode') }))
      .rejects.toThrow('Dieses Bild können wir nicht lesen. Speichere es neu als JPG oder PNG und versuch es noch einmal.')
  })
})
