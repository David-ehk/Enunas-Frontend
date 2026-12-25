import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ActionDialog } from './shared'

afterEach(cleanup)

/** Every way out of the dialog: the button, the cross, a click beside it and Escape. */
function tryToClose(submitting: boolean) {
  const onClose = vi.fn()
  const { container } = render(
    <ActionDialog eyebrow="Test" orderLabel="EN-1" submitLabel="Senden" busyLabel="Wird gesendet…" submitting={submitting}
      submitColor="#370E4D" onSubmit={() => {}} onClose={onClose}>Inhalt</ActionDialog>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  fireEvent.click(screen.getByRole('button', { name: '' }))
  fireEvent.click(container.querySelector('.backdrop-blur-\\[2px\\]')!)
  fireEvent.keyDown(document.body, { key: 'Escape' })
  return onClose
}

it('cannot be closed while it submits, so nobody leaves before the answer is there', () => {
  expect(tryToClose(true)).not.toHaveBeenCalled()
})

it('closes with the button, the cross and a click beside it when nothing is submitted', () => {
  expect(tryToClose(false)).toHaveBeenCalledTimes(3)
})
