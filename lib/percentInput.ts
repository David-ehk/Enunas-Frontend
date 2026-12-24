/** A typed percentage ("10", "12,5", "15 %") as the fraction the backend stores, or null if it is not one from 1 up. */
export function parsePercentInput(input: string): number | null {
  const text = input.trim().replace(/\s*%$/, '')
  if (!/^\d+([.,]\d{1,2})?$/.test(text)) return null
  const percent = Number(text.replace(',', '.'))
  // Below 1 is almost certainly the old notation, "0.1" for 10 %.
  return percent < 1 ? null : Math.round(percent * 100) / 10000
}

/** A stored fraction the way it is typed: 0.125 → "12,5". */
export function percentInputText(fraction: number): string {
  return String(Math.round(fraction * 10000) / 100).replace('.', ',')
}
