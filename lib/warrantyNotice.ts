/**
 * Slot for the EU harmonised warranty notice and label (Implementing Regulation (EU) 2025/1960).
 * Until the official asset exists, production renders nothing and development shows a placeholder.
 */
export type WarrantySlotMode = 'devPlaceholder' | 'hidden'

export function warrantySlotMode(nodeEnv: string): WarrantySlotMode {
  return nodeEnv === 'production' ? 'hidden' : 'devPlaceholder'
}
