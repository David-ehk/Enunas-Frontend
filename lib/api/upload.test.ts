import { describe, it, expect } from 'vitest'
import { validateImageFile, UploadValidationError, MAX_PRODUCT_IMAGE_MB } from './upload'

const file = (kb: number, type = 'image/jpeg') =>
  new File([new Uint8Array(kb * 1024)], 'f', { type })

describe('validateImageFile with a size limit under 1 MB', () => {
  const limitKB = 500
  const limitMB = limitKB / 1024

  it('accepts a file at the limit', () => {
    expect(() => validateImageFile(file(limitKB), limitMB)).not.toThrow()
  })

  it('rejects a 5 MB photo and states the limit in KB, with the actual size', () => {
    expect(() => validateImageFile(file(5 * 1024), limitMB)).toThrow(UploadValidationError)
    expect(() => validateImageFile(file(5 * 1024), limitMB)).toThrow(
      new RegExp(`max\\. ${limitKB} KB.*5,0 MB`),
    )
  })

  it('still states larger limits in MB', () => {
    expect(() => validateImageFile(file(6 * 1024), 5)).toThrow(/max\. 5 MB/)
  })
})

describe('product image limit', () => {
  it('is 1 MB: a 1 MB photo passes, anything above is rejected naming the limit', () => {
    expect(MAX_PRODUCT_IMAGE_MB).toBe(1)
    expect(() => validateImageFile(file(1024), MAX_PRODUCT_IMAGE_MB)).not.toThrow()
    expect(() => validateImageFile(file(1025), MAX_PRODUCT_IMAGE_MB)).toThrow(/max\. 1 MB/)
  })
})
