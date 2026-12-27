import { expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import Loading from './loading'

it('takes a new page to its top, wherever the last one was scrolled to', () => {
  // Newer Chrome answers with a promise; React must not take it for the effect's clean-up.
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => Promise.resolve() as never)
  const { unmount } = render(<Loading />)
  expect(scrollTo).toHaveBeenCalledWith(0, 0)
  expect(unmount).not.toThrow()
})
