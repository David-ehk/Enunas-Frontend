import { describe, it, expect, vi, beforeEach } from 'vitest'
import { brandApi } from '@/lib/api/modules/brandApi'
import { uploadFileToS3 } from '@/lib/api/upload'
import { uploadProductVideo } from './productVideo'

vi.mock('@/lib/api/modules/brandApi', () => ({
  brandApi: { videos: { getUploadUrl: vi.fn(), add: vi.fn() } },
}))
vi.mock('@/lib/api/upload', async orig => ({ ...(await orig<object>()), uploadFileToS3: vi.fn() }))

const file = new File(['x'], 'v.mp4', { type: 'video/mp4' })
const poster = new Blob(['p'], { type: 'image/jpeg' })

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(brandApi.videos.getUploadUrl).mockImplementation(async (_id, purpose) => (
    { key: purpose, uploadUrl: 'u', expiresAt: '', requiredHeaders: {} }
  ))
})

const registered = () => vi.mocked(brandApi.videos.add).mock.calls[0]?.[1]

describe('uploadProductVideo', () => {
  it('uploads video and poster, then registers both', async () => {
    await uploadProductVideo('7', file, async () => poster)

    expect(vi.mocked(uploadFileToS3).mock.calls.map(c => c[0])).toEqual([file, poster])
    expect(registered()).toEqual({ storageKey: 'PRODUCT_VIDEO', thumbnailStorageKey: 'VIDEO_THUMB' })
  })

  it('saves the video without a poster when the poster fails', async () => {
    await uploadProductVideo('7', file, async () => { throw new Error('no frame') })

    expect(registered()).toEqual({ storageKey: 'PRODUCT_VIDEO' })
  })

  it('registers nothing when the video upload fails', async () => {
    vi.mocked(uploadFileToS3).mockRejectedValueOnce(new Error('S3'))

    await expect(uploadProductVideo('7', file, async () => poster)).rejects.toThrow('S3')
    expect(brandApi.videos.add).not.toHaveBeenCalled()
  })

  it('asks for nothing when the file is not MP4 or WebM', async () => {
    const mov = new File(['x'], 'v.mov', { type: 'video/quicktime' })

    await expect(uploadProductVideo('7', mov)).rejects.toThrow(/MP4/)
    expect(brandApi.videos.getUploadUrl).not.toHaveBeenCalled()
  })

  it('does not hang when the browser never reads a frame', async () => {
    vi.useFakeTimers()
    URL.createObjectURL = () => 'blob:v'
    URL.revokeObjectURL = () => {}

    const upload = uploadProductVideo('7', file)
    await vi.advanceTimersByTimeAsync(5000)
    await upload

    expect(registered()).toEqual({ storageKey: 'PRODUCT_VIDEO' })
    vi.useRealTimers()
  })
})
