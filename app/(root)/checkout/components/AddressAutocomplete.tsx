'use client'

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import Image from 'next/image'
import { Check } from 'lucide-react'
import { loadGooglePlaces } from '@/lib/googleMaps'
import {
  ALLOWED_SHIPPING_COUNTRIES,
  describeAddress,
  matchHouseNumber,
  parseGooglePlaceComponents,
  splitStreet,
  trailingHouseNumber,
  type GooglePlaceSelection,
} from '@/lib/address'

/** Lets the separate house number field use the lookup and suggestion list of the street field. */
export interface AddressAutocompleteHandle {
  onHouseNumberInput: (e: React.ChangeEvent<HTMLInputElement>) => void
  onHouseNumberKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void
  onHouseNumberFocus: () => void
  onHouseNumberBlur: () => void
}

interface AddressAutocompleteProps {
  id: string
  name?: string
  value: string
  onChange: (value: string) => void
  /** The other address fields as the form shows them. */
  address: { houseNumber: string; postalCode: string; city: string }
  onSelect: (selection: GooglePlaceSelection) => void
  /** Fills in what is known about the typed house number, without moving the focus. */
  onHouseNumberFound: (selection: GooglePlaceSelection) => void
  ref?: Ref<AddressAutocompleteHandle>
  /** Shown under the field until an address is taken. */
  hint?: string
  placeholder?: string
  required?: boolean
  disabled?: boolean
  className: string
  autoComplete?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

// Keystroke-vs-autofill heuristic: only real edits trigger a Places lookup. Chrome/Edge autofill
// fires "insertReplacementText" for the input event, which is deliberately excluded here — see
// the design spec (docs/superpowers/specs/2026-08-05-checkout-address-design.md §6). Not airtight
// across every browser, but fails safe: worst case is one harmless extra lookup, never a missed
// keystroke.
const KEYSTROKE_INPUT_TYPES = new Set(['insertText', 'deleteContentBackward', 'deleteContentForward', 'insertFromPaste'])

const DEBOUNCE_MS = 300
// A house number is a few quick keystrokes, so wait a little longer before asking Google.
const HOUSE_NUMBER_DEBOUNCE_MS = 450
const MIN_QUERY_LENGTH = 3

// Deliverable addresses only — keeps shops, landmarks and other businesses out of the list.
// Until a house number is typed, whole streets are included so partial input still gets
// suggestions; once one is typed, only exact addresses are returned.
const STREET_OR_ADDRESS_TYPES = ['street_address', 'premise', 'subpremise', 'route']
const EXACT_ADDRESS_TYPES = ['street_address', 'premise', 'subpremise']

interface Suggestion {
  label: string
  mainText?: google.maps.places.FormattableText
  secondaryText?: string
  placePrediction: google.maps.places.PlacePrediction
}

// Emphasises the parts of Google's text that match what the customer typed.
function HighlightedText({ text }: { text: google.maps.places.FormattableText }) {
  const parts: { value: string; match: boolean }[] = []
  let cursor = 0
  for (const { startOffset, endOffset } of text.matches) {
    if (startOffset > cursor) parts.push({ value: text.text.slice(cursor, startOffset), match: false })
    parts.push({ value: text.text.slice(startOffset, endOffset), match: true })
    cursor = endOffset
  }
  if (cursor < text.text.length) parts.push({ value: text.text.slice(cursor), match: false })

  return (
    <>
      {parts.map((part, i) => (
        <span key={i} className={part.match ? 'font-medium' : undefined}>
          {part.value}
        </span>
      ))}
    </>
  )
}

export default function AddressAutocomplete({
  id,
  name,
  value,
  onChange,
  address,
  onSelect,
  onHouseNumberFound,
  ref,
  hint,
  placeholder,
  required,
  disabled,
  className,
  autoComplete,
  ...aria
}: AddressAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  // What Google confirmed so far; the line under the field compares it with the form.
  const [confirmed, setConfirmed] = useState<GooglePlaceSelection | null>(null)
  const [checking, setChecking] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null)
  const requestIdRef = useRef(0)
  // City and district of the picked suggestion, e.g. "Berlin-Bezirk Pankow, Deutschland".
  const areaRef = useRef<string | undefined>(undefined)
  const houseNumberFocusedRef = useRef(false)
  const selectingRef = useRef(false)

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  function endSession() {
    sessionTokenRef.current = null
    setSuggestions([])
    setOpen(false)
    setActiveIndex(-1)
  }

  function cancelLookup() {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    requestIdRef.current++
    setChecking(false)
  }

  /** Google's predictions, 'stale' when a newer lookup replaced this one, null when unavailable. */
  async function requestSuggestions(query: string): Promise<Suggestion[] | 'stale' | null> {
    const requestId = ++requestIdRef.current
    const ready = await loadGooglePlaces()
    if (requestId !== requestIdRef.current) return 'stale'
    if (!ready) return null

    if (!sessionTokenRef.current) {
      sessionTokenRef.current = new google.maps.places.AutocompleteSessionToken()
    }

    try {
      const { suggestions: results } = await google.maps.places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: query,
        sessionToken: sessionTokenRef.current,
        includedPrimaryTypes: trailingHouseNumber(query) ? EXACT_ADDRESS_TYPES : STREET_OR_ADDRESS_TYPES,
        includedRegionCodes: ALLOWED_SHIPPING_COUNTRIES.map((c) => c.toLowerCase()),
        language: 'de',
      })
      // Stale response from an earlier keystroke — drop it.
      if (requestId !== requestIdRef.current) return 'stale'

      return results
        .filter((s) => s.placePrediction)
        .map((s) => {
          const prediction = s.placePrediction!
          return {
            label: prediction.text.text,
            mainText: prediction.mainText,
            secondaryText: prediction.secondaryText?.text,
            placePrediction: prediction,
          }
        })
    } catch {
      // Google Places unavailable mid-session — fall back to plain typing silently.
      return requestId === requestIdRef.current ? null : 'stale'
    }
  }

  function showSuggestions(next: Suggestion[]) {
    setSuggestions(next)
    setOpen(next.length > 0)
    setActiveIndex(-1)
  }

  async function fetchSuggestions(query: string) {
    const next = await requestSuggestions(query)
    if (next !== 'stale') showSuggestions(next ?? [])
  }

  function scheduleHouseNumberLookup(houseNumber: string, street: string) {
    setChecking(true)
    debounceRef.current = setTimeout(() => lookUpHouseNumber(houseNumber, street), HOUSE_NUMBER_DEBOUNCE_MS)
  }

  async function lookUpHouseNumber(houseNumber: string, street: string) {
    const city = address.city.trim()
    // A PLZ that Google filled in belongs to the previous number; one the customer typed stays.
    const typedPostalCode = address.postalCode.trim() !== confirmed?.postalCode ? address.postalCode.trim() : ''
    const area = city && areaRef.current?.includes(city) ? areaRef.current : undefined
    const place = area ?? [typedPostalCode, city].filter(Boolean).join(' ')

    const next = await requestSuggestions([`${street} ${houseNumber}`, place].filter(Boolean).join(', '))
    if (next === 'stale') return
    if (!next) {
      // Nothing could be checked, so say nothing about the address.
      setConfirmed(null)
      setChecking(false)
      return
    }

    const match = matchHouseNumber(
      next.map((s) => ({ mainText: s.mainText?.text ?? '', secondaryText: s.secondaryText ?? '' })),
      { street, houseNumber, city, postalCode: typedPostalCode, area },
    )

    if (match.kind === 'match') {
      const requestId = requestIdRef.current
      try {
        const found = next[match.index]
        const { place: detailed } = await found.placePrediction.toPlace().fetchFields({ fields: ['addressComponents'] })
        if (requestId !== requestIdRef.current) return
        // The customer's own number stays: Google may only know 50 when they live at 50a.
        const selection = { ...parseGooglePlaceComponents(detailed.addressComponents), houseNumber }
        areaRef.current = found.secondaryText
        setConfirmed(selection)
        onHouseNumberFound({ ...selection, postalCode: typedPostalCode || selection.postalCode })
      } catch {
        if (requestId !== requestIdRef.current) return
        setConfirmed(null)
      }
      setChecking(false)
      endSession()
      return
    }

    setChecking(false)
    if (match.kind === 'choose' && houseNumberFocusedRef.current) {
      showSuggestions(match.indexes.map((i) => next[i]))
    } else {
      showSuggestions([])
    }
    // Without a city there was nothing to compare with yet, so an unknown number is no warning.
    setConfirmed(city ? { street, city } : null)
  }

  function handleInput(e: React.ChangeEvent<HTMLInputElement>) {
    const nextValue = e.target.value
    onChange(nextValue)
    cancelLookup()
    setConfirmed(null)
    areaRef.current = undefined

    const inputType = (e.nativeEvent as InputEvent).inputType
    const isKeystroke = inputType ? KEYSTROKE_INPUT_TYPES.has(inputType) : false

    if (!isKeystroke || nextValue.trim().length < MIN_QUERY_LENGTH) {
      setOpen(false)
      return
    }

    debounceRef.current = setTimeout(() => {
      fetchSuggestions(nextValue.trim())
    }, DEBOUNCE_MS)
  }

  async function handleSelect(suggestion: Suggestion) {
    selectingRef.current = true
    try {
      const place = suggestion.placePrediction.toPlace()
      const { place: detailed } = await place.fetchFields({ fields: ['addressComponents'] })
      const parsed = parseGooglePlaceComponents(detailed.addressComponents)
      // Google omits the number when a whole street was picked, and the letter when it only knows
      // the building — keep what the customer typed in both cases.
      const typed = trailingHouseNumber(value) ?? (houseNumberFocusedRef.current ? address.houseNumber.trim() : undefined)
      const houseNumber = typed && (!parsed.houseNumber || typed.toLowerCase().startsWith(parsed.houseNumber.toLowerCase()))
        ? typed
        : parsed.houseNumber
      const selection = { ...parsed, houseNumber }
      areaRef.current = suggestion.secondaryText
      onSelect(selection)
      if (selection.street) onChange(selection.street)
      setConfirmed(selection)
    } catch {
      // Detail lookup failed — keep whatever the user had typed, no disruption.
    } finally {
      selectingRef.current = false
      endSession()
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => (i + 1) % suggestions.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1))
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault()
      handleSelect(suggestions[activeIndex])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  useImperativeHandle(ref, () => ({
    onHouseNumberInput(e) {
      cancelLookup()
      showSuggestions([])
      const houseNumber = e.target.value.trim()
      const inputType = (e.nativeEvent as InputEvent).inputType
      if (!KEYSTROKE_INPUT_TYPES.has(inputType) || !/\d/.test(houseNumber) || value.trim().length < MIN_QUERY_LENGTH) return
      scheduleHouseNumberLookup(houseNumber, value.trim())
    },
    onHouseNumberKeyDown: handleKeyDown,
    onHouseNumberFocus() {
      houseNumberFocusedRef.current = true
    },
    // A running lookup may still finish and fill the PLZ; only the open list closes.
    onHouseNumberBlur() {
      houseNumberFocusedRef.current = false
      setOpen(false)
    },
  }))

  const confirmation = confirmed && !checking
    ? describeAddress({ street: value, ...address }, confirmed)
    : null

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-controls={`${id}-listbox`}
        autoComplete={autoComplete}
        value={value}
        onChange={handleInput}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          // onMouseDown on a suggestion already preventDefault()s to stop this from firing on
          // click-select; the short delay is just a safety net for touch/other edge cases.
          // Leaving the field without a selection completes the session: drop any pending or
          // in-flight lookup and discard the token so the next search bills as a new session.
          cancelLookup()
          setTimeout(endSession, 120)
          // "Leopoldstraße 50" without picking a suggestion: put the number into its own field.
          const typed = splitStreet(value)
          if (typed && !address.houseNumber.trim() && !selectingRef.current) {
            onHouseNumberFound(typed)
            scheduleHouseNumberLookup(typed.houseNumber, typed.street)
          }
        }}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        className={className}
        aria-describedby={hint && !confirmed ? `${id}-hint` : undefined}
        {...aria}
      />
      {open && suggestions.length > 0 && (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-20 left-0 right-0 mt-1 bg-white border border-enunas-gray-light shadow-sm"
        >
          {!trailingHouseNumber(value) && !address.houseNumber.trim() && (
            <p className="px-4 pt-3 pb-1 font-league-spartan text-[11px] text-enunas-gray-medium">
              Hausnummer eingeben für genaue Adressen
            </p>
          )}
          <ul id={`${id}-listbox`} role="listbox" className="max-h-80 overflow-y-auto">
            {suggestions.map((s, i) => (
              <li key={s.label + i} role="option" aria-selected={i === activeIndex}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(s)}
                  className={`w-full text-left px-4 py-3 font-league-spartan transition-colors duration-150 ${
                    i === activeIndex ? 'bg-enunas-off-white' : 'hover:bg-enunas-off-white'
                  }`}
                >
                  <span className="block text-sm text-enunas-black">
                    {s.mainText ? <HighlightedText text={s.mainText} /> : s.label}
                  </span>
                  {s.secondaryText && (
                    <span className="block mt-0.5 text-xs text-enunas-gray-medium">{s.secondaryText}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {/* Google Maps Platform attribution — required when showing Places results without a Google
              map. Official logo at 16px tall, with Google's minimum clear space (10px sides/top, 5px bottom). */}
          <div className="flex justify-end border-t border-enunas-gray-light px-2.5 pt-2.5 pb-1.5">
            <Image
              src="/assets/icons/google-maps-logo-gray.svg"
              alt="Google Maps"
              width={98}
              height={18}
              unoptimized
              className="h-4 w-auto"
            />
          </div>
        </div>
      )}
      {hint && !confirmed && (
        <p id={`${id}-hint`} className="font-league-spartan text-[11px] mt-1 text-enunas-gray-medium">{hint}</p>
      )}
      {confirmed && checking && (
        <p className="font-league-spartan text-[11px] mt-1 text-enunas-gray-medium">Adresse wird geprüft …</p>
      )}
      {confirmation && (
        <p
          key={confirmation.complete ? 'complete' : 'open'}
          aria-live="polite"
          className={`animate-fade-in flex items-start gap-1 font-league-spartan text-[11px] mt-1 ${confirmation.complete ? 'text-enunas-success' : 'text-enunas-warning'}`}
        >
          {confirmation.complete && <Check aria-hidden className="w-3 h-3 mt-px shrink-0" strokeWidth={2} />}
          <span>{confirmation.text}</span>
        </p>
      )}
    </div>
  )
}
