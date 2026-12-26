import { backendTime } from './backendTime'
import type { DiscountResponse } from '@/types/api'

export interface DiscountState {
  label: string
  tone: 'success' | 'warn' | 'error' | 'muted'
  /** Customers can use the code, as far as approval and the switch decide it. */
  works: boolean
}

const ON: DiscountState = { label: 'Aktiv', tone: 'success', works: true }
const OFF: DiscountState = { label: 'Inaktiv', tone: 'muted', works: false }
const WAITING: DiscountState = { label: 'Wartet auf Freigabe', tone: 'warn', works: false }
const REJECTED: DiscountState = { label: 'Abgelehnt', tone: 'error', works: false }
const BLOCKED: DiscountState = { label: 'Von Enunas gesperrt', tone: 'error', works: false }

/** The status filter of both dashboards; the values are the labels of the states. */
export const DISCOUNT_STATE_OPTIONS = [
  { value: 'all', label: 'Status: Alle' },
  ...[ON, OFF, WAITING, REJECTED, BLOCKED].map(({ label }) => ({ value: label, label: `Status: ${label}` })),
]

/** What a code is worth now: Enunas' decision first, then the switch. */
export function discountState({ approvalStatus, active }: Pick<DiscountResponse, 'approvalStatus' | 'active'>): DiscountState {
  switch (approvalStatus) {
    case 'WAITING': return WAITING
    case 'REJECTED': return REJECTED
    case 'BLOCKED': return BLOCKED
    // A backend without approval sends no status.
    case 'APPROVED':
    case undefined: return active ? ON : OFF
    default: {
      const _exhaustive: never = approvalStatus
      return _exhaustive
    }
  }
}

export function fmtDateTime(iso: string | null): string {
  if (!iso) return '—'
  try {
    const d = backendTime(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch {
    return '—'
  }
}
