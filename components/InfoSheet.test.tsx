import { useState } from 'react'
import { expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import InfoSheet from './InfoSheet'

function Page() {
  const [open, setOpen] = useState(false)
  return <><button onClick={() => setOpen(true)}>Größentabelle öffnen</button><InfoSheet open={open} onOpenChange={setOpen} title="Größentabelle">Text</InfoSheet></>
}

it('gives the focus back to the button that opened it, after Escape', async () => {
  render(<Page />)
  const opener = screen.getByText('Größentabelle öffnen')
  opener.focus()
  fireEvent.click(opener)
  await screen.findByRole('dialog')
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  await waitFor(() => expect(document.activeElement).toBe(opener))
})
