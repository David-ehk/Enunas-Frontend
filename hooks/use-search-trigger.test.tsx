import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useSearchTrigger } from './use-search-trigger'

afterEach(cleanup)

function Bar() {
  const trigger = useSearchTrigger()
  return <><button ref={trigger.ref}>phone</button><button ref={trigger.ref}>desktop</button><button onClick={trigger.focus}>close</button></>
}

it('gives the focus back to the search button that is on screen', () => {
  render(<Bar />)
  // jsdom has no layout: only the desktop button counts as visible.
  Object.defineProperty(screen.getByText('desktop'), 'offsetParent', { value: document.body })
  fireEvent.click(screen.getByText('close'))
  expect(document.activeElement).toBe(screen.getByText('desktop'))
})
