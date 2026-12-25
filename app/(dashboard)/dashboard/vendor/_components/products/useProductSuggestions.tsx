'use client'

import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { sizeChartApi } from '@/lib/api/modules/sizeChartApi'
import { createSuggester, type ProductSuggestion } from '@/lib/sizeChart'

/**
 * Name and description ideas while the brand types the product name. Waits for a pause in typing
 * (see createSuggester): every answer costs money.
 */
export function useProductSuggestions(context: { category?: string; gender?: string }) {
  const [suggestions, setSuggestions] = useState<ProductSuggestion[]>([])
  const [limited, setLimited] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  // The suggester outlives renders, so it reads the latest context from a ref. It is created in
  // an effect, not during render, because it closes over that ref.
  const ctx = useRef(context)
  useEffect(() => { ctx.current = context })

  const [suggester, setSuggester] = useState<ReturnType<typeof createSuggester> | null>(null)
  useEffect(() => {
    const s = createSuggester({
      fetch: query => sizeChartApi.suggestProducts({ query, ...ctx.current }),
      onResult: found => { setSuggestions(found); setUnavailable(false) },
      onLimit: () => setLimited(true),
      onError: () => setUnavailable(true),
    })
    setSuggester(s)
    return () => s.cancel()
  }, [])

  return {
    suggestions,
    limited,
    unavailable,
    onType: (text: string) => suggester?.input(text),
    clear: () => { suggester?.cancel(); setSuggestions([]) },
  }
}

const FONT = { fontFamily: 'var(--font-league-spartan)' }

export function SuggestionList({ suggestions, onPick }: {
  suggestions: ProductSuggestion[]; onPick: (s: ProductSuggestion) => void
}) {
  if (suggestions.length === 0) return null
  return (
    <div className="border border-[#E8E8E8] bg-white mt-1" role="listbox" aria-label="Vorschläge">
      <p className="flex items-center gap-1.5 px-3.5 pt-2.5 text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B]" style={FONT}>
        <Sparkles className="w-3 h-3" aria-hidden /> Vorschläge. Du kannst alles danach ändern.
      </p>
      {suggestions.map(s => (
        <button
          key={s.name} type="button" role="option" aria-selected={false}
          onClick={() => onPick(s)}
          className="block w-full text-left px-3.5 py-2.5 hover:bg-[#F5F5F0] focus-visible:bg-[#F5F5F0] outline-none transition-colors duration-150"
        >
          <span className="block text-[14px] text-[#0A0A0A]" style={FONT}>{s.name}</span>
          <span className="block text-[12px] text-[#6B6B6B] line-clamp-2" style={FONT}>{s.description}</span>
        </button>
      ))}
    </div>
  )
}
