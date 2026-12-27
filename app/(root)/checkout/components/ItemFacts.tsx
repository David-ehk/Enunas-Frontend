import Link from 'next/link'
import { SERVICE_FACTS } from '@/app/constants'
import RetryLink from '@/components/RetryLink'
import type { Loadable } from '@/lib/loadable'
import type { BrandShipping } from '@/lib/pricing'

// The brand's own time in working days, else the promise of the terms.
const deliveryTimeText = (days: number | null | undefined): string =>
  days ? `Lieferzeit: höchstens ${days} ${days === 1 ? 'Werktag' : 'Werktage'}` : `Lieferzeit: ${SERVICE_FACTS.deliveryDays} Werktage`

interface Props {
  name: string
  productPath?: string
  material: Loadable<string | null>
  onRetryMaterial: () => void
  shipping: Loadable<BrandShipping>
  onRetryShipping: () => void
}

function materialText(material: Loadable<string | null>): string {
  switch (material.kind) {
    case 'loading': return 'Material wird geladen …'
    case 'failed': return 'Material nicht verfügbar'
    case 'loaded': return material.value ?? 'Material: keine Angabe'
    default: {
      const _exhaustive: never = material
      return _exhaustive
    }
  }
}

/** The same facts in one line, for the closed summary on phones. An unknown delivery time blocks the order and is named there. */
export function ItemFactsLine({ name, material, shipping }: Pick<Props, 'name' | 'material' | 'shipping'>) {
  const facts = [name, materialText(material)]
  if (shipping.kind === 'loaded') facts.push(deliveryTimeText(shipping.value.deliveryDays))
  return <p>{facts.join(' · ')}</p>
}

/** Material and delivery time of one item. What is missing is said, never left out. */
export default function ItemFacts({ name, productPath, material, onRetryMaterial, shipping, onRetryShipping }: Props) {
  const article = productPath && (
    <Link href={productPath} target="_blank" className="text-enunas-purple underline underline-offset-2 hover:no-underline">
      {name} ansehen
    </Link>
  )
  return (
    <div className="mt-1 space-y-1 font-league-spartan text-[11px] leading-relaxed text-enunas-gray-dark">
      {material.kind === 'loading' && <p>Material wird geladen …</p>}
      {material.kind === 'failed' && (
        <p>Das Material ist gerade nicht verfügbar. <RetryLink label="Material erneut laden" onClick={onRetryMaterial} />{article && <> · {article}</>}</p>
      )}
      {material.kind === 'loaded' && (material.value
        ? <p>{`Material: ${material.value}`}</p>
        : <p>Material: keine Angabe der Marke{article && <> · {article}</>}</p>)}

      {shipping.kind === 'loading' && <p>Lieferzeit wird geladen …</p>}
      {shipping.kind === 'failed' && (
        <p>Die Lieferzeit ist gerade nicht verfügbar. <RetryLink label="Lieferzeit erneut laden" onClick={onRetryShipping} /></p>
      )}
      {shipping.kind === 'loaded' && <p>{deliveryTimeText(shipping.value.deliveryDays)}</p>}
    </div>
  )
}
