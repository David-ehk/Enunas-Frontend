'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/context/AuthContext'
import { brandApi } from '@/lib/api/modules/brandApi'
import type { ApiBrandPartner } from '@/types/api'
import { LayoutDashboard, Package, ShoppingBag, BarChart2, RotateCcw, CreditCard, Megaphone, Settings2, Tag, Ruler } from 'lucide-react'
import { statusLabel } from '../admin/_components/shared'
import DashboardShell, { type ShellNavGroup } from '../_shared/DashboardShell'
import Overview from './_components/Overview'
import Products from './_components/Products'
import Fulfillment from './_components/Fulfillment'
import SettingsTab from './_components/Settings'
import Analytics from './_components/Analytics'
import VendorReturns from './_components/VendorReturns'
import Payouts from './_components/Payouts'
import Marketing from './_components/Marketing'
import Discounts from './_components/Discounts'
import SizeCharts from './_components/SizeCharts'

type Tab = 'overview' | 'orders' | 'products' | 'analytics' | 'returns' | 'payouts' | 'marketing' | 'discounts' | 'sizecharts' | 'settings'

const NAV: ShellNavGroup<Tab>[] = [
  { group: '', items: [{ id: 'overview', label: 'Übersicht', icon: LayoutDashboard }] },
  { group: 'Verkauf', items: [
    { id: 'orders',    label: 'Bestellungen', icon: ShoppingBag },
    { id: 'returns',   label: 'Retouren',     icon: RotateCcw },
    { id: 'payouts',   label: 'Auszahlungen', icon: CreditCard },
    { id: 'discounts', label: 'Rabattcodes',  icon: Tag },
  ] },
  { group: 'Sortiment', items: [
    { id: 'products',   label: 'Produkte',       icon: Package },
    { id: 'sizecharts', label: 'Größentabellen', icon: Ruler },
  ] },
  { group: 'Marke', items: [
    { id: 'settings',  label: 'Einstellungen', icon: Settings2 },
    { id: 'analytics', label: 'Analytics',     icon: BarChart2, soon: true },
    { id: 'marketing', label: 'Marketing',     icon: Megaphone, soon: true },
  ] },
]

export default function VendorPage() {
  const { user, logout, isLoading } = useAuth()
  const router = useRouter()
  const [tab, setTab] = useState<Tab>('overview')
  // The order a task on the overview leads to; any other way to the orders shows all of them.
  const [orderSearch, setOrderSearch] = useState('')
  const [brand, setBrand] = useState<ApiBrandPartner | null>(null)

  useEffect(() => {
    if (isLoading) return
    if (!user || user.role !== 'BRAND_PARTNER') { router.replace('/dashboard/login'); return }
    brandApi.getMe().catch(() => null).then(b => { if (b) setBrand(b) })
  }, [isLoading, user, router])

  if (isLoading) return (
    <div className="flex items-center justify-center min-h-screen" style={{ background: '#F5F5F0' }}>
      <div className="w-8 h-8 border-2 border-[#370E4D]/20 border-t-[#370E4D] rounded-full animate-spin" />
    </div>
  )

  const suspended = brand != null && ['REJECTED', 'SUSPENDED', 'DEACTIVATED'].includes(brand.status)

  return (
    <DashboardShell
      portal="Brand Portal"
      nav={NAV}
      active={tab}
      onSelect={t => { setOrderSearch(''); setTab(t) }}
      email={user?.email}
      onLogout={() => { logout(); router.replace('/dashboard/login') }}
      identity={brand && (
        <>
          <p className="text-[15px] font-medium text-white truncate">{brand.brandName}</p>
          <p className="mt-1.5 flex items-center gap-2 text-[13px] text-white/80">
            <span aria-hidden className={`w-1.5 h-1.5 rounded-full ${suspended ? 'bg-[#F2A7BC]' : 'bg-[#9ADBB8]'}`} />
            {statusLabel(brand.status)}
          </p>
        </>
      )}
    >
      <div className="space-y-6">
      {tab === 'overview'   && <Overview    onNavigate={(t) => setTab(t as Tab)} onPickOrder={setOrderSearch} />}
      {tab === 'orders'     && <Fulfillment initialSearch={orderSearch} />}
      {tab === 'products'   && <Products />}
      {tab === 'analytics'  && <Analytics />}
      {tab === 'returns'    && <VendorReturns />}
      {tab === 'payouts'    && <Payouts />}
      {tab === 'marketing'  && <Marketing />}
      {tab === 'discounts'  && <Discounts />}
      {tab === 'sizecharts' && <SizeCharts />}
      {tab === 'settings'   && (brand
        ? <SettingsTab brand={brand} onUpdate={setBrand} />
        : <p className="text-[14px] text-[#6B6B6B]">Deine Daten werden geladen. Wenn sie nicht erscheinen, lade die Seite neu.</p>)}
      </div>
    </DashboardShell>
  )
}
