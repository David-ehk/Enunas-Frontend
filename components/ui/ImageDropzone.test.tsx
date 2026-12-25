import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react'
import ImageDropzone from './ImageDropzone'
import { shrinkImage, type ShrinkTarget } from '@/lib/shrinkImage'
import { uploadFileToS3 } from '@/lib/api/upload'

vi.mock('@/lib/shrinkImage', () => ({ shrinkImage: vi.fn() }))
vi.mock('@/lib/api/upload', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/api/upload')>()), uploadFileToS3: vi.fn(),
}))

afterEach(() => { cleanup(); vi.clearAllMocks() })

const photo = new File(['a big photo'], 'foto.png', { type: 'image/png' })

const target: ShrinkTarget = { longestEdge: 800, maxOriginalBytes: 5 }

function drop(props: { shrinkTo?: ShrinkTarget }) {
  const getUploadUrl = vi.fn().mockResolvedValue({ key: 'k', uploadUrl: 'u', requiredHeaders: {} })
  const { container } = render(
    <ImageDropzone label="Logo" maxSizeMB={5} getUploadUrl={getUploadUrl} onUploaded={async () => {}} {...props} />,
  )
  fireEvent.change(container.querySelector('input')!, { target: { files: [photo] } })
  return getUploadUrl
}

describe('ImageDropzone', () => {
  it('uploads the shrunk image, with its own type and size', async () => {
    const small = new Blob(['small'], { type: 'image/webp' })
    vi.mocked(shrinkImage).mockResolvedValue(small)
    const getUploadUrl = drop({ shrinkTo: target })
    await waitFor(() => expect(uploadFileToS3).toHaveBeenCalledWith(small, expect.anything()))
    expect(shrinkImage).toHaveBeenCalledWith(photo, target)
    expect(getUploadUrl).toHaveBeenCalledWith('image/webp', 5)
  })

  it('uploads the file as it is without a target size (product images)', async () => {
    drop({})
    await waitFor(() => expect(uploadFileToS3).toHaveBeenCalledWith(photo, expect.anything()))
    expect(shrinkImage).not.toHaveBeenCalled()
  })
})
