const TIMEOUT_MS = 15_000

/**
 * Rejects when `work` has no answer after 15 s; a later answer is ignored. The request itself is
 * not cancelled, so use it only for reads: repeating a hung POST /orders could order twice.
 */
export function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('No answer in time')), TIMEOUT_MS)
  })
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer))
}
