import { render, screen } from '@testing-library/react'
import { describe, it, expect, beforeAll } from 'vitest'
import ComingSoonNewsletter from './ComingSoonNewsletter'

beforeAll(() => {
  HTMLMediaElement.prototype.play = () => Promise.resolve()
})

describe('ComingSoonNewsletter', () => {
  it('has no sign-up form (no newsletter backend yet)', () => {
    const { container } = render(<ComingSoonNewsletter />)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(container.querySelector('form')).toBeNull()
  })
})
