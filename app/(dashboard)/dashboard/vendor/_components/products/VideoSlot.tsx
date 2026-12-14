'use client'

import { useEffect, useState } from 'react'
import { brandApi } from '@/lib/api/modules/brandApi'
import { ALLOWED_VIDEO_TYPES, MAX_PRODUCT_VIDEO_MB } from '@/lib/api/upload'
import { uploadProductVideo } from '@/lib/productVideo'
import type { ApiProductVideo } from '@/types/api'

const FONT = { fontFamily: 'var(--font-league-spartan)' }

export default function VideoSlot({ productId }: { productId: string }) {
  // null until loaded, so the upload is never offered for a product that already has a video.
  const [videos, setVideos] = useState<ApiProductVideo[] | null>(null)
  const [busy, setBusy]     = useState(false)
  const [error, setError]   = useState<string | null>(null)

  useEffect(() => {
    brandApi.videos.list(productId)
      .then(setVideos)
      .catch(() => setError('Video konnte nicht geladen werden.'))
  }, [productId])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das hat nicht geklappt. Bitte erneut versuchen.')
    } finally {
      setBusy(false)
    }
  }

  function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) void run(async () => setVideos([await uploadProductVideo(productId, file)]))
  }

  function remove(id: string) {
    if (!window.confirm('Video wirklich löschen?')) return
    void run(async () => {
      await brandApi.videos.delete(productId, id)
      setVideos(prev => (prev ?? []).filter(v => v.id !== id))
    })
  }

  return (
    <div className="space-y-3 border-t border-[#E8E8E8] pt-6">
      <p className="text-[11px] uppercase tracking-[0.12em] text-[#2D2D2D] font-medium" style={FONT}>
        Produktvideo (optional)
      </p>
      <p className="text-[10px] text-[#9B9B9B]" style={FONT}>
        Ein Video je Produkt, für alle Farben. MP4 oder WebM, max. {MAX_PRODUCT_VIDEO_MB} MB, kurz (ca. 15 s), Hochformat.
        iPhone-Aufnahmen (MOV) bitte vorher als MP4 exportieren.
      </p>

      {videos?.map(v => (
        <div key={v.id} className="max-w-xs space-y-1.5">
          <video src={v.videoUrl} poster={v.thumbnailUrl ?? undefined} controls playsInline preload="metadata"
            className="w-full aspect-[3/4] object-contain bg-[#F5F5F0]" />
          <button type="button" onClick={() => remove(v.id)} disabled={busy}
            className="text-[11px] text-[#8B1E3F] underline disabled:opacity-40" style={FONT}>
            Video löschen
          </button>
        </div>
      ))}

      {videos?.length === 0 && (
        <label className={`inline-block border border-dashed border-[#C0C0BC] px-4 py-2.5 text-[11px] uppercase tracking-[0.1em] focus-within:outline focus-within:outline-2 focus-within:outline-[#370E4D] ${busy ? 'opacity-50' : 'cursor-pointer hover:border-[#370E4D]'}`} style={FONT}>
          {busy ? 'Video wird hochgeladen…' : 'Video hochladen'}
          <input type="file" accept={ALLOWED_VIDEO_TYPES.join(',')} onChange={upload} disabled={busy} className="sr-only" />
        </label>
      )}

      {error && <p role="alert" className="text-[11px] text-[#8B1E3F]" style={FONT}>{error}</p>}
    </div>
  )
}
