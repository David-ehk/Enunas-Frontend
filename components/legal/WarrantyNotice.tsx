import { warrantySlotMode } from '@/lib/warrantyNotice'

interface WarrantyNoticeProps {
  guaranteeYears?: number | null
  variant: 'product' | 'cart'
}

export default function WarrantyNotice({ guaranteeYears, variant }: WarrantyNoticeProps) {
  if (warrantySlotMode(process.env.NODE_ENV) === 'hidden') return null

  const showLabel = variant === 'product' && guaranteeYears != null
  return (
    <div className="border border-dashed border-enunas-gray-medium p-4 font-league-spartan text-xs text-enunas-gray-medium">
      <p>Platzhalter: harmonisierter Hinweis (EU 2025/1960), Asset fehlt</p>
      {showLabel && <p className="mt-1">Label: {guaranteeYears} Jahre</p>}
    </div>
  )
}
