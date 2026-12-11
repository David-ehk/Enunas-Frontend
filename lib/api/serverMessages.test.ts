import { describe, it, expect } from 'vitest'
import { namesAfter } from './serverMessages'

describe('namesAfter', () => {
  it('returns the trimmed comma-separated names after the marker', () => {
    expect(namesAfter('Seller identity incomplete, missing: a, b ,c', 'Seller identity incomplete, missing:')).toEqual(['a', 'b', 'c'])
  })
  it('finds the marker anywhere in the message', () => {
    expect(namesAfter('409 Produktsicherheitsangaben unvollständig: manufacturerName', 'Produktsicherheitsangaben unvollständig:')).toEqual(['manufacturerName'])
  })
  it('returns [] without the marker, and drops empty names', () => {
    expect(namesAfter('Something else', 'missing:')).toEqual([])
    expect(namesAfter('missing: a,, ', 'missing:')).toEqual(['a'])
  })
})
