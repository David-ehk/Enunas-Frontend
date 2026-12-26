import { expect, it } from 'vitest'
import { discountState } from './discountState'
import type { DiscountResponse } from '@/types/api'

type Approval = DiscountResponse['approvalStatus']

it.each<[Approval, boolean, string, string, boolean]>([
  ['WAITING', true, 'Wartet auf Freigabe', 'warn', false],
  ['WAITING', false, 'Wartet auf Freigabe', 'warn', false],
  ['REJECTED', true, 'Abgelehnt', 'error', false],
  ['REJECTED', false, 'Abgelehnt', 'error', false],
  ['BLOCKED', true, 'Von Enunas gesperrt', 'error', false],
  ['BLOCKED', false, 'Von Enunas gesperrt', 'error', false],
  ['APPROVED', true, 'Aktiv', 'success', true],
  ['APPROVED', false, 'Inaktiv', 'muted', false],
  [undefined, true, 'Aktiv', 'success', true],
  [undefined, false, 'Inaktiv', 'muted', false],
])('%s, active %s: %s', (approvalStatus, active, label, tone, works) => {
  expect(discountState({ approvalStatus, active })).toEqual({ label, tone, works })
})
