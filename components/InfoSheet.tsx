'use client'

import { useRef, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'

interface InfoSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Top left, small caps; also the dialog's accessible name. */
  title: string
  children: ReactNode
}

/** The size popup's frame (frosted sheet from the bottom, a card from tablet width) around any content. */
export default function InfoSheet({ open, onOpenChange, title, children }: InfoSheetProps) {
  // Opened without a Dialog.Trigger, so Radix does not know where the focus belongs afterwards.
  const opener = useRef<HTMLElement | null>(null)
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="size-sheet-scrim fixed inset-0 z-[9998]" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={() => { opener.current = document.activeElement as HTMLElement | null }}
          onCloseAutoFocus={e => { e.preventDefault(); opener.current?.focus() }}
          className="size-sheet fixed inset-x-0 bottom-0 z-[9999] flex max-h-[85dvh] flex-col px-6 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] font-league-spartan md:inset-0 md:m-auto md:h-fit md:max-w-lg md:px-8 md:pb-8"
        >
          <div className="flex shrink-0 items-center justify-between gap-4">
            <Dialog.Title className="truncate text-[11px] font-normal uppercase tracking-[0.15em] text-enunas-gray-dark">{title}</Dialog.Title>
            <Dialog.Close
              aria-label="Schließen"
              className="-mr-3 flex h-11 w-11 shrink-0 items-center justify-center text-enunas-black"
            >
              <svg width="16" height="16" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="0.7" aria-hidden>
                <path d="M1 1l8 8M9 1L1 9" />
              </svg>
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
