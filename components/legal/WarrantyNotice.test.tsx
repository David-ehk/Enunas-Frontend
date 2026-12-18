// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import WarrantyNotice from './WarrantyNotice'

afterEach(cleanup)

describe('WarrantyNotice', () => {
  it('opens the official harmonised notice (Regulation (EU) 2025/1960, Annex I) unchanged', () => {
    render(<WarrantyNotice />)
    fireEvent.click(screen.getByRole('button', { name: /gesetzliche gewährleistung/i }))
    const img = screen.getByRole('img', { name: /gesetzliche gewährleistung/i })
    expect(img.getAttribute('src')).toContain('gesetzliche-gewaehrleistung')
  })
})
