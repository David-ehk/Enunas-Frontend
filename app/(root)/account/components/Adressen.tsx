'use client'

import { useCallback, useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { addressApi, FetchError } from '@/lib/api'
import { toUserAddressDto, type AddressFormValues } from '@/lib/address'
import type { ApiUserAddress } from '@/types/api'
import CheckoutAddressForm from '@/app/(root)/checkout/components/CheckoutAddressForm'
import AccountButton from './AccountButton'

const LINK = 'font-league-spartan text-[11px] tracking-[0.18em] uppercase transition-colors duration-200 disabled:opacity-50'

const errorText = (err: unknown, fallback: string) => (err instanceof FetchError ? err.message : fallback)

function AddressCard({ address, busy, onDelete, onSetDefault }: {
  address: ApiUserAddress
  busy: boolean
  onDelete: () => void
  onSetDefault: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className={cn('border p-6 relative', address.isDefault ? 'border-enunas-purple' : 'border-enunas-gray-light')}>
      {address.isDefault && (
        <span className="absolute top-4 right-4 font-league-spartan text-[10px] tracking-[0.2em] uppercase text-enunas-purple border border-enunas-purple px-2 py-1">
          Standard
        </span>
      )}
      <p className="font-league-spartan text-sm text-enunas-black leading-relaxed pr-20 break-words">
        {address.firstName} {address.lastName}<br />
        {address.street} {address.houseNumber}<br />
        {address.addressLine2 && <>{address.addressLine2}<br /></>}
        {address.postalCode} {address.city}<br />
        Deutschland
      </p>
      <div className="flex flex-wrap gap-x-5 gap-y-3 mt-5">
        {confirming ? (
          <>
            <span className="font-league-spartan text-[11px] text-enunas-gray-medium">Wirklich löschen?</span>
            <button type="button" onClick={onDelete} disabled={busy} className={`${LINK} text-enunas-error hover:opacity-70`}>
              Ja, löschen
            </button>
            <button type="button" onClick={() => setConfirming(false)} className={`${LINK} text-enunas-gray-medium hover:text-enunas-black`}>
              Abbrechen
            </button>
          </>
        ) : (
          <>
            {!address.isDefault && (
              <button type="button" onClick={onSetDefault} disabled={busy} className={`${LINK} text-enunas-gray-medium hover:text-enunas-purple`}>
                Als Standard
              </button>
            )}
            <button type="button" onClick={() => setConfirming(true)} disabled={busy} className={`${LINK} text-enunas-error hover:opacity-70`}>
              Löschen
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** The customer's address book, the same one the checkout offers. */
export default function Adressen() {
  // null = still loading, or loading failed (then `error` says so).
  const [addresses, setAddresses] = useState<ApiUserAddress[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Always read back from the backend: it decides which address is the default one.
  const load = useCallback(
    () => addressApi.getAll().then(
      list => { setAddresses(list); setError(null) },
      (err: unknown) => setError(errorText(err, 'Deine Adressen konnten nicht geladen werden.')),
    ),
    [],
  )
  useEffect(() => { load() }, [load])

  async function change(request: Promise<unknown>, fallback: string) {
    setBusy(true)
    setError(null)
    try {
      await request
      await load()
    } catch (err) {
      setError(errorText(err, fallback))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(id: number) {
    await change(
      addressApi.remove(id).then(() => setAddresses(prev => prev?.filter(a => a.id !== id) ?? null)),
      'Die Adresse konnte nicht gelöscht werden.',
    )
  }

  async function handleCreate(values: AddressFormValues) {
    setBusy(true)
    setFormError(null)
    try {
      await addressApi.create(toUserAddressDto(values))
      setShowForm(false)
      await load()
    } catch (err) {
      setFormError(errorText(err, 'Die Adresse konnte nicht gespeichert werden.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2 className="font-cormorant text-2xl md:text-[28px] font-normal text-enunas-black mb-4">Meine Adressen</h2>
      <p className="font-league-spartan text-xs text-enunas-gray-medium mb-8 leading-relaxed">
        {addresses?.length === 0
          ? 'Du hast noch keine Adresse gespeichert.'
          : 'Diese Adressen kannst du beim Bezahlen auswählen.'}
      </p>
      {error && <p role="alert" className="font-league-spartan text-sm text-enunas-error mb-6">{error}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        {addresses?.map(a => (
          <AddressCard
            key={a.id}
            address={a}
            busy={busy}
            onDelete={() => handleDelete(a.id)}
            onSetDefault={() => change(addressApi.setDefault(a.id), 'Die Standardadresse konnte nicht geändert werden.')}
          />
        ))}
      </div>

      {showForm ? (
        <div className="border border-enunas-gray-light p-6">
          <h3 className="font-cormorant text-xl text-enunas-black mb-6">Neue Adresse</h3>
          {/* "edit" is the form without the checkout's phone number and "save to address book". */}
          <CheckoutAddressForm
            mode="edit"
            submitLabel="Speichern"
            onSubmit={handleCreate}
            onCancel={() => { setShowForm(false); setFormError(null) }}
            submitting={busy}
            serverError={formError}
          />
        </div>
      ) : (
        <AccountButton onClick={() => setShowForm(true)}>+ Neue Adresse hinzufügen</AccountButton>
      )}
    </section>
  )
}
