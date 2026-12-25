import { UploadValidationError } from '@/lib/api/upload'

export interface ShrinkTarget {
  /** Pixels. */
  longestEdge: number
  /** What the backend takes, for an image this browser cannot shrink. */
  maxOriginalBytes: number
}

export const BRAND_LOGO: ShrinkTarget = { longestEdge: 800, maxOriginalBytes: 5 * 1024 * 1024 }
export const BRAND_HERO: ShrinkTarget = { longestEdge: 2560, maxOriginalBytes: 10 * 1024 * 1024 }
export const MAX_SHRUNK_BYTES = 1024 * 1024
/** What a brand may pick for logo and hero: any normal photo, it is shrunk before the upload. */
export const MAX_PICKED_IMAGE_MB = 30

const QUALITIES = [0.85, 0.75, 0.65]
const EDGE_STEP = 0.8
const MIN_EDGE = 100

interface Size { width: number; height: number }
type OutputType = 'image/jpeg' | 'image/png' | 'image/webp'

export interface ReadableImage extends Size {
  isTransparent(): boolean
  /** Like canvas.toBlob: a browser that cannot write `type` answers with a PNG. */
  encode(size: Size, type: OutputType, quality: number): Promise<Blob>
}

export function fitWithin({ width, height }: Size, longestEdge: number): Size {
  const scale = Math.min(1, longestEdge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export function hasTransparency(rgba: Uint8ClampedArray): boolean {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) return true
  return false
}

/** JPEG stays JPEG. PNG and WebP become WebP, or in Safari, which cannot write it, PNG or JPEG. */
async function outputTypeFor(inputType: string, image: ReadableImage): Promise<OutputType> {
  if (inputType === 'image/jpeg') return 'image/jpeg'
  const probe = await image.encode({ width: 1, height: 1 }, 'image/webp', 1)
  if (probe.type === 'image/webp') return 'image/webp'
  return image.isTransparent() ? 'image/png' : 'image/jpeg'
}

/**
 * The image with its longest edge at most `longestEdge` and at most 1 MB. The file itself if it already is,
 * or if it cannot be shrunk here but the backend takes it.
 */
export async function shrinkImage(
  file: File,
  { longestEdge, maxOriginalBytes }: ShrinkTarget,
  read: (file: File) => Promise<ReadableImage> = readInBrowser,
): Promise<Blob> {
  try {
    const image = await read(file)
    const sourceEdge = Math.max(image.width, image.height)
    if (sourceEdge <= longestEdge && file.size <= MAX_SHRUNK_BYTES) return file

    const type = await outputTypeFor(file.type, image)
    const qualities = type === 'image/png' ? [1] : QUALITIES
    for (let edge = Math.min(longestEdge, sourceEdge); edge >= MIN_EDGE; edge *= EDGE_STEP) {
      for (const quality of qualities) {
        const shrunk = await image.encode(fitWithin(image, edge), type, quality)
        if (shrunk.size > MAX_SHRUNK_BYTES) continue
        return shrunk.size < file.size ? shrunk : file
      }
    }
  } catch { /* handled below, like an image that never gets small enough */ }
  if (file.size <= maxOriginalBytes) return file
  throw new UploadValidationError('Dieses Bild können wir nicht lesen. Speichere es neu als JPG oder PNG und versuch es noch einmal.')
}

async function readInBrowser(file: File): Promise<ReadableImage> {
  const url = URL.createObjectURL(file)
  // An <img> has the EXIF rotation applied, in its natural size and when drawn.
  const img = new Image()
  img.src = url
  try {
    await img.decode()
  } finally {
    URL.revokeObjectURL(url)
  }

  function draw({ width, height }: Size): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no 2d canvas')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, width, height)
    return { canvas, ctx }
  }

  return {
    width: img.naturalWidth,
    height: img.naturalHeight,
    isTransparent() {
      const { width, height } = fitWithin({ width: img.naturalWidth, height: img.naturalHeight }, BRAND_LOGO.longestEdge)
      return hasTransparency(draw({ width, height }).ctx.getImageData(0, 0, width, height).data)
    },
    encode: (size, type, quality) => new Promise((resolve, reject) => {
      draw(size).canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('toBlob'))), type, quality)
    }),
  }
}
