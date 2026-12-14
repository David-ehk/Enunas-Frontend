import { brandApi } from '@/lib/api/modules/brandApi'
import { uploadFileToS3, validateVideoFile } from '@/lib/api/upload'
import type { ApiProductVideo } from '@/types/api'

/** Uploads a product video with a poster taken from it. The poster is best effort. */
export async function uploadProductVideo(
  productId: string,
  file: File,
  makePoster: (file: File) => Promise<Blob | null> = posterFrom,
): Promise<ApiProductVideo> {
  validateVideoFile(file)

  async function upload(purpose: 'PRODUCT_VIDEO' | 'VIDEO_THUMB', blob: Blob) {
    const presign = await brandApi.videos.getUploadUrl(productId, purpose, blob.type, blob.size)
    await uploadFileToS3(blob, presign)
    return presign.key
  }

  const storageKey = await upload('PRODUCT_VIDEO', file)
  let thumbnailStorageKey: string | undefined
  try {
    const poster = await makePoster(file)
    if (poster) thumbnailStorageKey = await upload('VIDEO_THUMB', poster)
  } catch { /* a video without a poster is still a video */ }

  return brandApi.videos.add(productId, { storageKey, ...(thumbnailStorageKey ? { thumbnailStorageKey } : {}) })
}

// JPEG, because Safari cannot write WebP from a canvas. Resolves null if no frame can be read.
function posterFrom(file: File): Promise<Blob | null> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    const done = (poster: Blob | null) => {
      clearTimeout(timer)
      URL.revokeObjectURL(url)
      resolve(poster)
    }
    const timer = setTimeout(() => done(null), 5000)
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.onerror = () => done(null)
    // Not the very first frame, which is often black. On metadata, not data: iOS may never load data unasked.
    video.onloadedmetadata = () => { video.currentTime = Math.min(0.5, video.duration / 2) }
    video.onseeked = () => {
      const scale = Math.min(1, 1200 / video.videoWidth)
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth * scale
      canvas.height = video.videoHeight * scale
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(done, 'image/jpeg', 0.8)
    }
    video.src = url
  })
}
