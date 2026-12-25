/** The fields of `next` that differ from the stored record, for a PATCH. A stored null counts as empty. */
export function changedFields<T extends object>(next: T, stored: { [K in keyof T]?: T[K] | null }): Partial<T> {
  const changed: Partial<T> = { ...next }
  for (const key in next) if (next[key] === (stored[key] ?? '')) delete changed[key]
  return changed
}
