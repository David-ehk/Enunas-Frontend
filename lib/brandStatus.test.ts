import { describe, it, expect } from 'vitest'
import { awaitsApproval, isBrandApproved } from './brandStatus'
import type { BrandStatus } from '@/types/api'

describe('the status of a brand', () => {
  const all: BrandStatus[] = ['PENDING', 'PENDING_REVIEW', 'VERIFIED', 'APPROVED', 'ACTIVE', 'REJECTED', 'SUSPENDED']

  it('is approved for ACTIVE, the status the backend sends, and for APPROVED, set by the page itself', () => {
    expect(all.filter(isBrandApproved)).toEqual(['APPROVED', 'ACTIVE'])
  })
  it('is never approved and still waiting at once', () => {
    expect(all.filter(s => isBrandApproved(s) && awaitsApproval(s))).toEqual([])
  })
})
