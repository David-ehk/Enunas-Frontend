'use client'

import { useState, useEffect, useMemo } from 'react'
import { brandApi } from '@/lib/api/modules/brandApi'
import type { AdminApiProduct, ApiOrder, AdminPayout, ApiBrandPartner } from '@/types/api'
import {
  ownSkus, ownItems, itemGross, isRevenueOrder, participatesIn,
  grossProductAmount, refundedAmount, summarise, partnerSettlementAmount,
} from '@/lib/brandRevenue'
import { isReadyToShip, openWithdrawnItems } from '@/lib/brandWithdrawal'
import { withdrawalCopy } from '@/lib/withdrawalCopy'
import { groupLowStock } from './lowStock'
import {
  VPageHeader, VKPIGrid, VKPI, VCard, VAreaChart, HBar,
  Grid21, VBtn, fmtEur, fmtEurExact, Loader, EmptyState,
} from './vshared'

// Umsatzdefinition lebt in lib/brandRevenue (isRevenueOrder): bezahlte Bestellungen zählen,
// PENDING/CANCELLED nicht — und Erstattungen werden als BETRAG abgezogen, statt die Bestellung
// per Status auszuschließen. Sonst verschwänden Verkauf und Erstattung gemeinsam.

const LOW_STOCK_THRESHOLD = 5

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function Overview({ onNavigate, onPickOrder }: {
  onNavigate: (tab: string) => void
  /** Called before moving to the orders, with the number of the order the task is about. */
  onPickOrder?: (orderNumber: string) => void
}) {
  const [products, setProducts] = useState<AdminApiProduct[]>([])
  const [orders, setOrders]     = useState<ApiOrder[]>([])
  // Needed to pick this brand's own shipping snapshot and its own returns off a shared order.
  const [brand, setBrand]       = useState<ApiBrandPartner | null>(null)
  const brandId = brand ? String(brand.id) : null
  // Server-computed settlement. The only source for a commission-adjusted figure — the
  // frontend must not re-derive one.
  const [payouts, setPayouts]   = useState<AdminPayout[]>([])
  const [loading, setLoading]   = useState(true)

  useEffect(() => {
    Promise.all([
      brandApi.products.getMy().catch(() => [] as AdminApiProduct[]),
      brandApi.orders.getAll().catch(() => [] as ApiOrder[]),
      brandApi.getMe().catch(() => null),
      brandApi.payouts.getMine().catch(() => [] as AdminPayout[]),
    ]).then(([p, o, b, pay]) => { setProducts(p); setOrders(o); setBrand(b); setPayouts(pay) })
      .finally(() => setLoading(false))
  }, [])

  const now = new Date()
  const monthLabel = now.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })

  const {
    merchandiseMTD, refundedMTD, shippingMTD, settlementAmount,
    openOrders, pendingReturns, toShip,
    chartData, chartCompare, chartLabels, categoryMix, lowStock,
  } = useMemo(() => {
    const startMTD = new Date(now.getFullYear(), now.getMonth(), 1)

    // /brand/orders liefert ganze Bestellungen — bei Multi-Brand-Bestellungen also auch die
    // Positionen anderer Marken. Deshalb NICHT die Order-Summe nehmen, sondern nur die eigenen
    // Positionen (Join über variantSku) und die eigene Versand-/Retouren-Zeile.
    const skus = ownSkus(products)
    const revenueOrders = orders.filter(o => isRevenueOrder(o) && participatesIn(o, brandId))

    const mtd = revenueOrders.filter(o => new Date(o.createdAt) >= startMTD)
    const ledger = summarise(mtd, skus, brandId)

    // Warenumsatz = eigener Bruttoumsatz − eigene Erstattungen. KEINE Provisionslogik.
    const merchandiseMTD = ledger.netMerchandiseValue
    const refundedMTD    = ledger.refundedAmount
    const shippingMTD    = ledger.shippingAmount
    // Auszahlung kommt ausschließlich aus den serverseitig berechneten Payouts. null = noch
    // nicht abgerechnet — dann zeigt die Kachel "—" statt einer erfundenen Zahl.
    const settlementAmount = partnerSettlementAmount(payouts)

    // Auch diese Zähler nur über die eigenen Bestellungen — sonst zeigt eine Marke Aufgaben an,
    // die zu einer anderen Marke derselben Bestellung gehören. Status pro Marke aus der eigenen
    // shipments[]-Zeile (isReadyToShip) — der globale `order.status` kippt bei Multi-Brand-
    // Bestellungen auf PARTIALLY_SHIPPED, sobald eine andere Marke versendet, und die Kachel
    // würde die noch offene eigene Bestellung nicht mehr zählen.
    const ownOrders      = revenueOrders
    const readyOrders    = ownOrders.filter(o => isReadyToShip(o, brandId))
    const openOrders     = readyOrders.length
    const toShip         = readyOrders.slice(0, 3)
    // Retouren gehören einer Marke, nicht der Bestellung — deshalb über returns[].brandId
    // zählen statt über den Order-Status.
    const pendingReturns = ownOrders.reduce((n, o) =>
      n + (o.returns ?? []).filter(r =>
        String(r.brandId) === String(brandId) && r.status === 'REQUESTED').length, 0)

    // Umsatzverlauf — letzte 14 Tage, Vergleich: die 14 Tage davor. Wie die KPI netto nach
    // Erstattungen, damit Kachel und Kurve dieselbe Zahl erzählen. Die Erstattung wird dem Tag
    // der Bestellung zugeordnet (nicht dem Erstattungsdatum), damit sich die Kurve zur MTD-Summe
    // aufaddiert.
    const byDay = new Map<string, number>()
    for (const o of revenueOrders) {
      const k = dayKey(new Date(o.createdAt))
      const net = grossProductAmount(o, skus) - refundedAmount(o, brandId)
      byDay.set(k, (byDay.get(k) ?? 0) + net)
    }
    const chartData: number[] = []
    const chartCompare: number[] = []
    const chartLabels: string[] = []
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now); d.setDate(now.getDate() - i)
      const prev = new Date(now); prev.setDate(now.getDate() - i - 14)
      chartData.push(byDay.get(dayKey(d)) ?? 0)
      chartCompare.push(byDay.get(dayKey(prev)) ?? 0)
      chartLabels.push(String(d.getDate()))
    }

    // Umsatz-Mix nach Katalogkategorie — aus echten Order-Items + eigenen Produkten
    // Zuordnung über variantSku statt productId/price — die sendet das Backend nicht
    // (siehe ApiOrderItem in types/api.ts), der Mix wäre sonst dauerhaft leer.
    const catBySku = new Map<string, string>()
    for (const p of products) {
      const cat = Array.isArray(p.catalogueCategory) ? p.catalogueCategory[0] : p.catalogueCategory
      for (const v of p.variants ?? []) {
        if (v.sku) catBySku.set(v.sku, cat ?? 'Sonstige')
      }
    }
    const mixMap = new Map<string, number>()
    for (const o of revenueOrders) {
      for (const item of ownItems(o, skus)) {
        const cat = catBySku.get(item.variantSku ?? '') ?? 'Sonstige'
        mixMap.set(cat, (mixMap.get(cat) ?? 0) + itemGross(item))
      }
    }
    const categoryMix = [...mixMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, value]) => ({
        label: label.charAt(0) + label.slice(1).toLowerCase(),
        value,
      }))
    // Lagerwarnungen — echte Varianten mit niedrigem Bestand
    const lowStock = groupLowStock(products, LOW_STOCK_THRESHOLD).slice(0, 4)

    return {
      merchandiseMTD, refundedMTD, shippingMTD, settlementAmount,
      openOrders, pendingReturns, toShip, chartData, chartCompare, chartLabels, categoryMix, lowStock,
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders, products, brandId, payouts])

  if (loading) return <Loader />

  // Blank return address ⇒ the storefront falls back to the legal/business address on every
  // new return. Nudge the brand to set a dedicated one.
  const needsReturnAddress =
    brand != null && !((brand.returnStreet ?? '').trim() && (brand.returnCity ?? '').trim())

  const hasTasks = needsReturnAddress || toShip.length > 0 || lowStock.length > 0

  return (
    <div className="space-y-6">
      <VPageHeader
        title="Übersicht"
        italicTitle={monthLabel}
        sub="Deine Performance auf einen Blick — live aus deinen Bestellungen."
      />

      <VKPIGrid>
        <VKPI label="Warenumsatz im Monat" value={fmtEurExact(merchandiseMTD)}
              delta={refundedMTD > 0 ? `abzgl. ${fmtEurExact(refundedMTD)} Erstattungen` : 'ohne Versand'}
              deltaTone={refundedMTD > 0 ? 'down' : 'muted'} />
        <VKPI label="Zu versenden"      value={openOrders}     delta="bezahlt, noch nicht versandt" />
        <VKPI label="Offene Retouren"   value={pendingReturns} delta={pendingReturns > 0 ? 'Aktion erforderlich' : 'keine offenen'} deltaTone={pendingReturns > 0 ? 'down' : 'muted'} />
        <VKPI label="Offene Auszahlung"
              value={settlementAmount === null ? '—' : fmtEurExact(settlementAmount)}
              delta={settlementAmount === null ? 'noch nicht abgerechnet' : 'laut Abrechnung, nach Provision'} />
      </VKPIGrid>

      <Grid21>
        {/* First in the source so phones show the tasks before the charts. */}
        <VCard title="Offene Punkte" flush className="xl:order-2 self-start">
          {!hasTasks && <EmptyState message="Keine offenen Punkte." />}
          <ul className="divide-y divide-[#EFEFEA]">
            {needsReturnAddress && (
              <Task title="Retourenadresse hinterlegen"
                    detail="Ohne eigene Retourenadresse gehen Rücksendungen an deine Geschäftsadresse."
                    action="Einrichten" onClick={() => onNavigate('settings')} />
            )}
            {toShip.map(o => {
              const withdrawal = openWithdrawnItems(o, brandId).length > 0
              return (
                <Task key={o.id}
                      title={`Bestellung ${o.orderNumber ?? `#${String(o.id).slice(0, 8).toUpperCase()}`}`}
                      detail={withdrawal ? withdrawalCopy.brand.answerNeeded : `${fmtEurExact(o.total ?? o.totalAmount ?? 0)}, bezahlt und versandbereit`}
                      action={withdrawal ? 'Beantworten' : 'Versenden'} onClick={() => { onPickOrder?.(o.orderNumber ?? String(o.id)); onNavigate('orders') }} />
              )
            })}
            {lowStock.map(row => (
              <Task key={row.id} title={row.name}
                    detail={[
                      row.soldOut.length > 0 && `Ausverkauft: ${row.soldOut.join(', ')}`,
                      row.low.length > 0 && `Niedriger Bestand: ${row.low.join(', ')}`,
                    ].filter(Boolean).join(' · ')}
                    action="Auffüllen" onClick={() => onNavigate('products')} />
            ))}
          </ul>
        </VCard>

        <div className="space-y-4 min-w-0 xl:order-1">
          {/* Versanderlöse sind eine eigene Ledger-Zeile: keine Provision darauf, deshalb getrennt
              vom Warenumsatz ausgewiesen statt hineingerechnet. */}
          <VCard title="Umsatzverlauf" eyebrow="Letzte 14 Tage, gestrichelt die 14 Tage davor"
            action={<span className="text-[13px] text-[#6B6B6B]">Versanderlöse im Monat {fmtEurExact(shippingMTD)}</span>}>
            <VAreaChart data={chartData} compare={chartCompare} labels={chartLabels} fmt={fmtEur} height={260} />
          </VCard>

          <VCard title="Umsatz nach Kategorie">
            {categoryMix.length > 0
              ? <HBar items={categoryMix} fmt={fmtEur} />
              : <EmptyState message="Noch keine Verkäufe. Der Mix erscheint mit der ersten Bestellung." />}
          </VCard>
        </div>
      </Grid21>
    </div>
  )
}

function Task({ title, detail, action, onClick }: { title: string; detail: string; action: string; onClick: () => void }) {
  return (
    <li className="flex items-center justify-between gap-4 px-4 sm:px-6 py-4">
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-[#0A0A0A] break-words">{title}</p>
        <p className="mt-1 text-[13px] leading-snug text-[#6B6B6B]">{detail}</p>
      </div>
      <div className="shrink-0"><VBtn sm onClick={onClick}>{action}</VBtn></div>
    </li>
  )
}
