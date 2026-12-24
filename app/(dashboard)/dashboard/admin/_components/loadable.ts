import { fmtEur } from './shared'

export type Loadable<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'failed' }

export const NOT_AVAILABLE = 'nicht verfügbar'

/** A backend figure as text. A failed request is never shown as 0. */
export function loadableText<T, V>(source: Loadable<T>, pick: (data: T) => V | undefined, format: (value: V) => string): string {
  if (source.kind === 'loading') return '…'
  const value = source.kind === 'ready' ? pick(source.data) : undefined
  return value === undefined ? NOT_AVAILABLE : format(value)
}

export const amountText = <T>(source: Loadable<T>, pick: (data: T) => number | undefined) => loadableText(source, pick, fmtEur)
