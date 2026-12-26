'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/context/AuthContext'
import { adminApi } from '@/lib/api'
import { awaitsApproval } from '@/lib/brandStatus'
import type { AdminBrand, AdminCustomer, AdminApiProduct, ApiOrder } from '@/types/api'
import {
  LayoutDashboard, Users, Store, Package,
  ShoppingBag, RotateCcw, BarChart2,
  ShieldAlert, MessageSquare, Sparkles, Tag, Receipt, Euro, FileText, AlertTriangle, ArrowRight, Wallet,
} from 'lucide-react'

import DashboardShell, { type ShellNavGroup } from '../_shared/DashboardShell'
import { Loader, PageHeader } from './_components/shared'
import { useOrders } from './_components/useOrders'
import { usePaymentAlerts } from './_components/usePaymentAlerts'
import { openReturns } from './_components/openReturns'
import Overview    from './_components/Overview'
import Customers   from './_components/Customers'
import Brands      from './_components/Brands'
import Products    from './_components/Products'
import Orders      from './_components/Orders'
import Returns      from './_components/Returns'
import Withdrawals  from './_components/Withdrawals'
import Refunds      from './_components/Refunds'
import Analytics    from './_components/Analytics'
import Storefront   from './_components/Storefront'
import Discounts    from './_components/Discounts'
import Settlements  from './_components/Settlements'
import PaymentAlerts, { ALERTS_NOT_LOADED } from './_components/PaymentAlerts'
import Business      from './_components/business/Business'

type Tab =
  | 'overview' | 'customers' | 'brands' | 'products'
  | 'orders'   | 'returns'   | 'withdrawals' | 'refunds'   | 'discounts' | 'settlements' | 'alerts' | 'business'
  | 'analytics'| 'content'   | 'support'   | 'storefront'

const NAV_SECTIONS: ShellNavGroup<Tab>[] = [
  {
    group: '',
    items: [
      { id: 'overview',   label: 'Übersicht',     icon: LayoutDashboard },
    ],
  },
  {
    group: 'Verwaltung',
    items: [
      { id: 'customers',   label: 'Kunden',         icon: Users },
      { id: 'brands',      label: 'Marken',         icon: Store },
      { id: 'products',    label: 'Produkte',       icon: Package },
      { id: 'orders',      label: 'Bestellungen',   icon: ShoppingBag },
      { id: 'storefront',  label: 'Schaufenster',   icon: Sparkles },
    ],
  },
  {
    group: 'Finanzen',
    items: [
      { id: 'alerts',       label: 'Zahlungswarnungen', icon: AlertTriangle },
      { id: 'returns',      label: 'Rückgaben',      icon: RotateCcw },
      { id: 'withdrawals',  label: 'Widerrufe',      icon: FileText },
      { id: 'refunds',      label: 'Erstattungen',   icon: Euro },
      { id: 'discounts',    label: 'Rabattcodes',    icon: Tag },
      { id: 'settlements',  label: 'Abrechnung',     icon: Receipt },
      { id: 'business',     label: 'Geschäftszahlen', icon: Wallet },
    ],
  },
  {
    group: 'Phase 2',
    items: [
      { id: 'analytics',  label: 'Analytics',      icon: BarChart2,      soon: true },
      { id: 'content',    label: 'Content',        icon: ShieldAlert,    soon: true },
      { id: 'support',    label: 'Support',        icon: MessageSquare,  soon: true },
    ],
  },
]

function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <p className="bg-white border border-[#E8E8E8] px-6 py-14 text-center text-[14px] text-[#6B6B6B]">Wird in Phase 2 aktiviert.</p>
    </>
  )
}

const ALERTS_OUTDATED = 'Zahlungswarnungen konnten nicht aktualisiert werden, die Liste ist eventuell veraltet. Vor dem Genehmigen von Auszahlungen die Seite neu laden.'

const NO_ORDERS: ApiOrder[] = []
const NO_PRODUCTS: AdminApiProduct[] = []

/** Tabs with figures from the orders. They load them again on opening, together with their figures from the ledger. */
const TABS_WITH_ORDER_FIGURES: ReadonlySet<Tab> = new Set<Tab>(['overview', 'analytics', 'customers', 'brands', 'products'])

export default function AdminPage() {
  const { user, logout, isLoading } = useAuth()
  const router = useRouter()

  const [activeTab, setActiveTab] = useState<Tab>('overview')
  // Each list is null when it could not be loaded.
  const [brands, setBrands]       = useState<AdminBrand[] | null>(null)
  const [products, setProducts]   = useState<AdminApiProduct[] | null>(null)
  const [customers, setCustomers] = useState<AdminCustomer[] | null>(null)
  const [loading, setLoading]     = useState(true)
  const { orders, returnRequests, loading: ordersLoading, reload: reloadOrders } = useOrders()
  const { alerts: paymentAlerts, outdated: alertsOutdated, reload: reloadAlerts, remove: removeAlert } = usePaymentAlerts()

  useEffect(() => {
    if (isLoading) return
    if (!user || user.role !== 'ADMIN') { router.replace('/dashboard/login'); return }
    Promise.all([
      adminApi.brands.getAll().catch(() => null),
      adminApi.products.getAll().catch(() => null),
      adminApi.customers.getAll().catch(() => null),
      reloadAlerts(),
      reloadOrders(),
    ]).then(([b, p, c]) => {
      setBrands(b); setProducts(p); setCustomers(c)
    }).finally(() => setLoading(false))
  }, [isLoading, user, router, reloadOrders, reloadAlerts])

  function openTab(tab: Tab) {
    if (tab === activeTab) return
    setActiveTab(tab)
    if (TABS_WITH_ORDER_FIGURES.has(tab)) reloadOrders()
    if (tab === 'alerts') reloadAlerts()
  }

  if (isLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen" style={{ background: '#F5F5F0' }}>
        <div className="flex flex-col items-center gap-4">
          <div className="relative w-8 h-8">
            <div className="absolute inset-0 rounded-full border-2 border-[#E8E8E8]" />
            <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#370E4D] animate-spin" />
          </div>
          <p className="text-[14px] text-[#6B6B6B]"
            style={{ fontFamily: 'var(--font-league-spartan)' }}>
            Wird geladen
          </p>
        </div>
      </div>
    )
  }

  const pendingBrands   = brands && brands.filter(b => awaitsApproval(b.status)).length
  const pendingProducts = products && products.filter(p => p.status === 'PENDING').length
  const loadedOrders    = orders ?? NO_ORDERS
  const openPaymentAlerts = paymentAlerts && paymentAlerts.length
  // The alerts tab itself says when there is no list at all.
  const alertsNotice = paymentAlerts === null
    ? (activeTab === 'alerts' ? null : ALERTS_NOT_LOADED)
    : (alertsOutdated ? ALERTS_OUTDATED : null)

  const BADGES: Partial<Record<Tab, number | string | null>> = {
    brands:   pendingBrands,
    products: pendingProducts,
    returns:  openReturns(orders, returnRequests),
    alerts:   openPaymentAlerts,
  }

  const nav = NAV_SECTIONS.map(g => ({ ...g, items: g.items.map(i => ({ ...i, badge: BADGES[i.id] })) }))

  return (
    <DashboardShell
      portal="Admin Portal"
      nav={nav}
      active={activeTab}
      onSelect={openTab}
      email={user?.email}
      onLogout={() => { logout(); router.replace('/dashboard/login') }}
    >
        {alertsNotice && (
          <p
            role="alert"
            className="w-full mb-5 flex items-center gap-3 px-4 py-3 border text-[14px] leading-snug"
            style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(139,30,63,0.05)', borderColor: 'rgba(139,30,63,0.25)', color: '#8B1E3F' }}
          >
            <AlertTriangle aria-hidden className="w-4 h-4 shrink-0" />
            <span>{alertsNotice}</span>
          </p>
        )}
        {openPaymentAlerts !== null && openPaymentAlerts > 0 && activeTab !== 'alerts' && (
          <button
            onClick={() => openTab('alerts')}
            className="group w-full mb-5 flex items-center gap-3 text-left px-4 py-3 border transition-colors duration-200 hover:bg-[rgba(139,30,63,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E3F]/40"
            style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(139,30,63,0.05)', borderColor: 'rgba(139,30,63,0.25)', color: '#8B1E3F' }}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="flex-1 text-[14px] leading-snug">
              <strong className="font-semibold">
                {openPaymentAlerts} offene Zahlungswarnung{openPaymentAlerts > 1 ? 'en' : ''}
              </strong>
              {' '}— vor dem Genehmigen von Auszahlungen prüfen.
            </span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 ease-out-quart group-hover:translate-x-0.5" />
          </button>
        )}
        {ordersLoading && TABS_WITH_ORDER_FIGURES.has(activeTab) ? <Loader /> : (
          <>
            {activeTab === 'overview'  && <Overview orders={orders} returnRequests={returnRequests} brands={brands} products={products} customers={customers} alerts={openPaymentAlerts} onNavigate={openTab} />}
            {activeTab === 'customers' && <Customers orders={orders} />}
            {activeTab === 'brands'    && <Brands orders={orders} />}
            {activeTab === 'products'  && <Products orders={orders} />}
            {activeTab === 'orders'    && <Orders customers={customers ?? undefined} />}
            {activeTab === 'returns'   && <Returns customers={customers ?? undefined} />}
            {activeTab === 'withdrawals' && <Withdrawals />}
            {activeTab === 'refunds'   && <Refunds />}
            {activeTab === 'discounts'   && <Discounts />}
            {activeTab === 'settlements' && <Settlements paymentAlerts={paymentAlerts} orders={loadedOrders} />}
            {activeTab === 'alerts'      && <PaymentAlerts alerts={paymentAlerts} onResolved={removeAlert} />}
            {activeTab === 'business'    && <Business orders={orders} onNavigate={openTab} />}
            {activeTab === 'analytics'   && <Analytics orders={orders} />}
            {activeTab === 'storefront'  && <Storefront products={products ?? NO_PRODUCTS} />}
            {activeTab === 'content'     && <ComingSoon title="Content Moderation" />}
            {activeTab === 'support'     && <ComingSoon title="Support" />}
          </>
        )}
    </DashboardShell>
  )
}
