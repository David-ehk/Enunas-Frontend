'use client'

import { useState, useEffect, useRef } from 'react'
import { brandApi } from '@/lib/api/modules/brandApi'
import { FetchError } from '@/lib/api'
import { parseMissingSafety } from '@/lib/safetyServerErrors'
import type { ApiBrandPartner } from '@/types/api'
import { StatusBadge, SectionCard, fmt } from '../../admin/_components/shared'
import { VPageHeader } from './vshared'
import ImageDropzone from '@/components/ui/ImageDropzone'
import { changedFields } from '@/lib/changedFields'
import { BRAND_HERO, BRAND_LOGO, MAX_PICKED_IMAGE_MB } from '@/lib/shrinkImage'
import { Check, Info } from 'lucide-react'
import { SafetyFields } from '../../_shared/SafetyFields'
import { safetyFromBrand, companyAsManufacturer, safetyFieldLabel } from '@/lib/productSafetyForm'
import { parseDeliveryDays } from '@/lib/deliveryDate'
import { isEuCountry, COUNTRIES } from '@/lib/euCountries'
import { useSafetyForm } from '@/hooks/useSafetyForm'
import { vatIdError, postalCodeError, returnAddressError, normalizeSocialHandle, normalizeVatId, identityPatch, type IdentityForm } from '@/lib/brandSettingsValidation'
import { useSellerIdentity } from '@/hooks/useSellerIdentity'
import { SellerIdentityFields } from '../../_shared/SellerIdentityFields'

function identityFromBrand(b: ApiBrandPartner | null): IdentityForm {
  return {
    sellerType: b?.sellerType ?? '',
    dateOfBirth: b?.dateOfBirth ?? '',
    taxIdentificationNumber: b?.taxIdentificationNumber ?? '',
    businessRegistrationNumber: b?.businessRegistrationNumber ?? '',
  }
}

export default function SettingsTab({
  brand,
  onUpdate,
}: {
  brand: ApiBrandPartner
  onUpdate: (b: ApiBrandPartner) => void
}) {
  const [description, setDescription]       = useState(brand?.description ?? '')
  const [websiteUrl, setWebsiteUrl]         = useState(brand?.websiteUrl ?? '')
  const [instagramHandle, setInstagramHandle] = useState(brand?.instagramHandle ?? '')
  const [tiktokHandle, setTiktokHandle]     = useState(brand?.tiktokHandle ?? '')
  const [contactEmail, setContactEmail]     = useState(brand?.contactEmail ?? '')
  const [profileSaving, setProfileSaving]   = useState(false)
  const [profileSaved, setProfileSaved]     = useState(false)
  const [profileError, setProfileError]     = useState<string | null>(null)

  const [legalName, setLegalName]           = useState(brand?.legalName ?? '')
  const [street, setStreet]                 = useState(brand?.addressStreet ?? '')
  const [postalCode, setPostalCode]         = useState(brand?.addressPostalCode ?? '')
  const [city, setCity]                     = useState(brand?.addressCity ?? '')
  const [country, setCountry]               = useState(brand?.addressCountry ?? 'DE')
  const [vatId, setVatId]                   = useState(brand?.vatId ?? '')
  const [taxNumber, setTaxNumber]           = useState(brand?.taxNumber ?? '')
  const [addrSaving, setAddrSaving]         = useState(false)
  const [addrSaved, setAddrSaved]           = useState(false)
  const [addrError, setAddrError]           = useState<string | null>(null)

  // Return (warehouse) address — kept separate from the legal address above.
  const [retRecipient, setRetRecipient]     = useState(brand?.returnRecipient ?? '')
  const [retStreet, setRetStreet]           = useState(brand?.returnStreet ?? '')
  const [retPostalCode, setRetPostalCode]   = useState(brand?.returnPostalCode ?? '')
  const [retCity, setRetCity]               = useState(brand?.returnCity ?? '')
  const [retCountry, setRetCountry]         = useState(brand?.returnCountry ?? 'DE')
  const [retInstructions, setRetInstructions] = useState(brand?.returnInstructions ?? '')
  const [retSaving, setRetSaving]           = useState(false)
  const [retSaved, setRetSaved]             = useState(false)
  const [retError, setRetError]             = useState<string | null>(null)

  const [days, setDays] = useState(String(brand?.shippingProfile?.avgShippingDays ?? ''))
  const [daysSaving, setDaysSaving] = useState(false)
  const [daysMessage, setDaysMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function saveDays() {
    const value = parseDeliveryDays(days)
    if (value == null) { setDaysMessage({ ok: false, text: 'Bitte eine ganze Zahl von 1 bis 60 eingeben.' }); return }
    setDaysSaving(true); setDaysMessage(null)
    try {
      const updated = await brandApi.updateMe({ avgShippingDays: value })
      onUpdate(updated)
      setDays(String(updated.shippingProfile?.avgShippingDays ?? ''))
      setDaysMessage({ ok: true, text: 'Gespeichert.' })
    } catch {
      setDaysMessage({ ok: false, text: 'Speichern fehlgeschlagen. Bitte erneut versuchen.' })
    } finally { setDaysSaving(false) }
  }

  const safety = useSafetyForm(safetyFromBrand(brand))
  const setSafetyValue = safety.setValue
  const [safetySaving, setSafetySaving] = useState(false)
  const [safetySaved, setSafetySaved]   = useState(false)
  const [safetyError, setSafetyError]   = useState<string | null>(null)

  const { identity, setIdentity, errs: identityErrs, banner: identityBannerError, validate: validateIdentity, applyServerError } = useSellerIdentity(() => identityFromBrand(brand))
  const [identitySaving, setIdentitySaving] = useState(false)
  const [identitySaved, setIdentitySaved]   = useState(false)
  const [identityError, setIdentityError]   = useState<string | null>(null)

  // Syncs the brand-partner record into the form. Only fields whose stored value changed are
  // overwritten, so saving one card keeps the unsaved edits in the others. A save also resets its
  // own card (below), since the server may normalise the input back to the stored value.
  const syncedRef = useRef<ApiBrandPartner | null>(null)
  useEffect(() => {
    if (!brand) return
    const prev = syncedRef.current
    syncedRef.current = brand
    const changed = (pick: (b: ApiBrandPartner) => unknown) =>
      !prev || JSON.stringify(pick(prev)) !== JSON.stringify(pick(brand))

    if (changed(safetyFromBrand)) setSafetyValue(safetyFromBrand(brand))
    if (changed(identityFromBrand)) setIdentity(identityFromBrand(brand))
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (changed(b => b.description)) setDescription(brand.description ?? '')
    if (changed(b => b.websiteUrl)) setWebsiteUrl(brand.websiteUrl ?? '')
    if (changed(b => b.instagramHandle)) setInstagramHandle(brand.instagramHandle ?? '')
    if (changed(b => b.tiktokHandle)) setTiktokHandle(brand.tiktokHandle ?? '')
    if (changed(b => b.contactEmail)) setContactEmail(brand.contactEmail ?? '')
    if (changed(b => b.legalName)) setLegalName(brand.legalName ?? '')
    if (changed(b => b.addressStreet)) setStreet(brand.addressStreet ?? '')
    if (changed(b => b.addressPostalCode)) setPostalCode(brand.addressPostalCode ?? '')
    if (changed(b => b.addressCity)) setCity(brand.addressCity ?? '')
    if (changed(b => b.addressCountry)) setCountry(brand.addressCountry ?? 'DE')
    if (changed(b => b.vatId)) setVatId(brand.vatId ?? '')
    if (changed(b => b.taxNumber)) setTaxNumber(brand.taxNumber ?? '')
    if (changed(b => b.returnRecipient)) setRetRecipient(brand.returnRecipient ?? '')
    if (changed(b => b.returnStreet)) setRetStreet(brand.returnStreet ?? '')
    if (changed(b => b.returnPostalCode)) setRetPostalCode(brand.returnPostalCode ?? '')
    if (changed(b => b.returnCity)) setRetCity(brand.returnCity ?? '')
    if (changed(b => b.returnCountry)) setRetCountry(brand.returnCountry ?? 'DE')
    if (changed(b => b.returnInstructions)) setRetInstructions(brand.returnInstructions ?? '')
    if (changed(b => b.shippingProfile?.avgShippingDays)) setDays(String(brand.shippingProfile?.avgShippingDays ?? ''))
  }, [brand, setSafetyValue, setIdentity])

  function resetProfile(b: ApiBrandPartner | null) {
    setDescription(b?.description ?? '')
    setWebsiteUrl(b?.websiteUrl ?? '')
    setInstagramHandle(b?.instagramHandle ?? '')
    setTiktokHandle(b?.tiktokHandle ?? '')
    setContactEmail(b?.contactEmail ?? '')
  }

  function resetAddress(b: ApiBrandPartner | null) {
    setLegalName(b?.legalName ?? '')
    setStreet(b?.addressStreet ?? '')
    setPostalCode(b?.addressPostalCode ?? '')
    setCity(b?.addressCity ?? '')
    setCountry(b?.addressCountry ?? 'DE')
    setVatId(b?.vatId ?? '')
    setTaxNumber(b?.taxNumber ?? '')
    setAddrError(null)
  }

  function resetReturnAddress(b: ApiBrandPartner | null) {
    setRetRecipient(b?.returnRecipient ?? '')
    setRetStreet(b?.returnStreet ?? '')
    setRetPostalCode(b?.returnPostalCode ?? '')
    setRetCity(b?.returnCity ?? '')
    setRetCountry(b?.returnCountry ?? 'DE')
    setRetInstructions(b?.returnInstructions ?? '')
    setRetError(null)
  }

  const [mediaError, setMediaError] = useState<string | null>(null)

  // Logo/Hero upload separately from the rest of the profile form and save immediately on
  // drop — same pattern as product images (ImagesSection), not batched behind "Speichern".
  async function uploadLogo(key: string) {
    setMediaError(null)
    try {
      const updated = await brandApi.updateMe({ logoStorageKey: key })
      onUpdate(updated)
    } catch (err) {
      setMediaError(err instanceof FetchError ? `Logo speichern fehlgeschlagen: ${err.message}` : 'Logo speichern fehlgeschlagen.')
    }
  }

  async function uploadHero(key: string) {
    setMediaError(null)
    try {
      const updated = await brandApi.updateMe({ heroStorageKey: key })
      onUpdate(updated)
    } catch (err) {
      setMediaError(err instanceof FetchError ? `Hero-Bild speichern fehlgeschlagen: ${err.message}` : 'Hero-Bild speichern fehlgeschlagen.')
    }
  }

  async function saveProfile() {
    setProfileSaving(true)
    setProfileError(null)
    try {
      const updated = await brandApi.updateMe({
        description: description.trim(),
        websiteUrl: websiteUrl.trim(),
        instagramHandle: normalizeSocialHandle(instagramHandle),
        tiktokHandle: normalizeSocialHandle(tiktokHandle),
        contactEmail: contactEmail.trim(),
      })
      onUpdate(updated)
      resetProfile(updated)
      setProfileSaved(true)
      setTimeout(() => setProfileSaved(false), 2500)
    } catch (err) {
      setProfileError(
        err instanceof FetchError
          ? `Speichern fehlgeschlagen: ${err.message} (${err.status})`
          : 'Speichern fehlgeschlagen. Bitte erneut versuchen.',
      )
    } finally {
      setProfileSaving(false)
    }
  }

  async function saveAddress() {
    if (!legalName.trim() || !street.trim() || !postalCode.trim() || !city.trim()) return
    const invalid = postalCodeError(postalCode, country) ?? vatIdError(vatId, country, !!brand?.vatId)
    if (invalid) { setAddrError(invalid); return }
    setAddrSaving(true)
    setAddrError(null)
    try {
      const updated = await brandApi.updateMe(changedFields({
        legalName: legalName.trim(),
        addressStreet: street.trim(),
        addressPostalCode: postalCode.trim(),
        addressCity: city.trim(),
        addressCountry: country,
        // Emptied is sent as empty: the backend keeps the old value of a field that is left out.
        vatId: normalizeVatId(vatId),
        taxNumber: taxNumber.trim(),
      }, brand))
      onUpdate(updated)
      resetAddress(updated)
      setAddrSaved(true)
      setTimeout(() => setAddrSaved(false), 2500)
    } catch (err) {
      setAddrError(
        err instanceof FetchError
          ? `Speichern fehlgeschlagen: ${err.message} (${err.status})`
          : 'Speichern fehlgeschlagen. Bitte erneut versuchen.',
      )
    } finally {
      setAddrSaving(false)
    }
  }

  async function saveIdentity() {
    if (!validateIdentity(brand?.addressCountry ?? 'DE')) return
    setIdentitySaving(true)
    setIdentityError(null)
    try {
      const updated = await brandApi.updateMe(identityPatch(identity, identityFromBrand(brand)))
      onUpdate(updated)
      setIdentity(identityFromBrand(updated))
      setIdentitySaved(true)
      setTimeout(() => setIdentitySaved(false), 2500)
    } catch (err) {
      const missing = applyServerError(err, true)
      if (missing) {
        if (missing.unknownCount > 0) {
          setIdentityError('Für die steuerliche Meldung fehlen weitere Angaben in „Unternehmens- & Steuerdaten“ (Firmenname, Anschrift, Steuernummer / USt-IdNr.).')
        }
      } else {
        setIdentityError(
          err instanceof FetchError
            ? `Speichern fehlgeschlagen: ${err.message} (${err.status})`
            : 'Speichern fehlgeschlagen. Bitte erneut versuchen.',
        )
      }
    } finally {
      setIdentitySaving(false)
    }
  }

  async function saveReturnAddress() {
    const invalid = returnAddressError({ street: retStreet, postalCode: retPostalCode, city: retCity, country: retCountry })
    if (invalid) { setRetError(invalid); return }
    setRetSaving(true)
    setRetError(null)
    try {
      const updated = await brandApi.updateMe({
        returnRecipient: retRecipient.trim(),
        returnStreet: retStreet.trim(),
        returnPostalCode: retPostalCode.trim(),
        returnCity: retCity.trim(),
        returnCountry: retCountry,
        returnInstructions: retInstructions.trim(),
      })
      onUpdate(updated)
      resetReturnAddress(updated)
      setRetSaved(true)
      setTimeout(() => setRetSaved(false), 2500)
    } catch (err) {
      setRetError(
        err instanceof FetchError
          ? `Speichern fehlgeschlagen: ${err.message} (${err.status})`
          : 'Speichern fehlgeschlagen. Bitte erneut versuchen.',
      )
    } finally {
      setRetSaving(false)
    }
  }

  async function saveSafety() {
    if (!safety.validate()) return
    setSafetySaving(true)
    setSafetyError(null)
    try {
      const updated = await brandApi.updateMe(safety.patch(safetyFromBrand(brand)))
      onUpdate(updated)
      setSafetyValue(safetyFromBrand(updated))
      setSafetySaved(true)
      setTimeout(() => setSafetySaved(false), 2500)
    } catch (err) {
      const missing = err instanceof FetchError ? parseMissingSafety(err.serverMessage ?? '') : []
      if (safety.applyServerError(err) === null) setSafetyError(
        missing.length > 0
        ? `Nicht gespeichert: Deine aktiven Produkte brauchen diese Angaben: ${missing.map(f => safetyFieldLabel(f)).join(', ')}`
        : err instanceof FetchError
          ? `Speichern fehlgeschlagen: ${err.message} (${err.status})`
          : 'Speichern fehlgeschlagen. Bitte erneut versuchen.',
      )
    } finally {
      setSafetySaving(false)
    }
  }

  const labelCls = 'text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5'
  const inputCls = 'w-full text-[14px] border border-[#E8E8E8] bg-white rounded-none px-3.5 py-2.5 focus:outline-none focus:border-[#370E4D]/50 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200'

  const profileDirty =
    description !== (brand?.description ?? '') ||
    websiteUrl !== (brand?.websiteUrl ?? '') ||
    instagramHandle !== (brand?.instagramHandle ?? '') ||
    tiktokHandle !== (brand?.tiktokHandle ?? '') ||
    contactEmail !== (brand?.contactEmail ?? '')

  const addrDirty =
    legalName !== (brand?.legalName ?? '') ||
    street !== (brand?.addressStreet ?? '') ||
    postalCode !== (brand?.addressPostalCode ?? '') ||
    city !== (brand?.addressCity ?? '') ||
    country !== (brand?.addressCountry ?? 'DE') ||
    vatId !== (brand?.vatId ?? '') ||
    taxNumber !== (brand?.taxNumber ?? '')

  const identityDirty = Object.keys(identityPatch(identity, identityFromBrand(brand))).length > 0

  const retDirty =
    retRecipient !== (brand?.returnRecipient ?? '') ||
    retStreet !== (brand?.returnStreet ?? '') ||
    retPostalCode !== (brand?.returnPostalCode ?? '') ||
    retCity !== (brand?.returnCity ?? '') ||
    retCountry !== (brand?.returnCountry ?? 'DE') ||
    retInstructions !== (brand?.returnInstructions ?? '')

  const safetyDirty = Object.keys(safety.patch(safetyFromBrand(brand))).length > 0

  // Blank return address ⇒ the platform falls back to the registered business address.
  const hasReturnAddress = Boolean(
    (brand?.returnStreet ?? '').trim() && (brand?.returnCity ?? '').trim(),
  )

  return (
    <div className="max-w-[1600px] columns-1 xl:columns-2 2xl:columns-3 gap-5 [&>*]:mb-5 [&>*]:break-inside-avoid [&>*:first-child]:[column-span:all]">
      <VPageHeader
       
        title="Einstellungen"
        sub="Markenname und Kontoinformationen verwalten."
      />

      {/* Brand Profile */}
      <SectionCard title="Markenprofil">
        <div className="p-6 space-y-5">
          <div>
            {/* Backend UpdateBrandPartnerDto hat kein brandName-Feld — Name ist nach
                der Registrierung fix und nur über den Support/Admin änderbar. */}
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Markenname (nicht änderbar)</p>
            <p className="text-[14px] text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {brand?.brandName ?? '—'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Status</p>
              <div className="py-1">
                {brand ? <StatusBadge status={brand.status} /> : <span className="text-[#6B6B6B] text-[13px]">—</span>}
              </div>
            </div>
            <div>
              <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Mitglied seit</p>
              <p className="text-[14px] text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                {brand?.createdAt ? fmt(brand.createdAt) : '—'}
              </p>
            </div>
          </div>

          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>E-Mail (nicht änderbar)</p>
            <p className="text-[14px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {brand?.email ?? brand?.userEmail ?? '—'}
            </p>
          </div>

        </div>
      </SectionCard>

      {/* Öffentliches Profil — wird auf marken/[brand] und überall sonst gezeigt,
          wo der Shop diese Marke im Storefront darstellt. */}
      <SectionCard title="Öffentliches Profil">
        <div className="p-6 space-y-5">
          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Beschreibung</p>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={4}
              placeholder="Kurzer Text über deine Marke — erscheint auf deiner öffentlichen Markenseite."
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)', resize: 'vertical' }}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <ImageDropzone
              label="Logo"
              hint="JPG, PNG, WebP · wird automatisch verkleinert"
              currentUrl={brand?.logoUrl}
              maxSizeMB={MAX_PICKED_IMAGE_MB}
              shrinkTo={BRAND_LOGO}
              aspect="aspect-square"
              getUploadUrl={(contentType, contentLength) => brandApi.media.getUploadUrl('BRAND_LOGO', contentType, contentLength)}
              onUploaded={uploadLogo}
            />
            <ImageDropzone
              label="Hero-Bild"
              hint="JPG, PNG, WebP · wird automatisch verkleinert"
              currentUrl={brand?.heroImageUrl}
              maxSizeMB={MAX_PICKED_IMAGE_MB}
              shrinkTo={BRAND_HERO}
              aspect="aspect-[16/10]"
              getUploadUrl={(contentType, contentLength) => brandApi.media.getUploadUrl('BRAND_HERO', contentType, contentLength)}
              onUploaded={uploadHero}
            />
          </div>
          {mediaError && (
            <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {mediaError}
            </p>
          )}

          {/* Guidance for the public hero (HeroBrand): full-width, object-cover, centre-cropped on
              phones, with name + description over a dark gradient at the bottom-left. */}
          <div className="space-y-1.5 text-[12px] leading-[1.6] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            <p className={labelCls}>So sieht dein Hero-Bild gut aus</p>
            <p><span className="text-[#2D2D2D]">Format:</span> Querformat 16:9, ideal 2400 × 1350 px (mindestens 1600 × 900 px).</p>
            <p><span className="text-[#2D2D2D]">Motiv mittig:</span> Auf dem Handy ist nur der mittlere Bereich (etwa ein Drittel der Breite) zu sehen.</p>
            <p><span className="text-[#2D2D2D]">Unteres Drittel frei:</span> Dort stehen Markenname und Beschreibung auf einem dunklen Verlauf.</p>
            <p><span className="text-[#2D2D2D]">Kein Text im Bild:</span> Schrift im Bild wird auf kleinen Displays abgeschnitten.</p>
            <p><span className="text-[#2D2D2D]">Logo:</span> Quadratisch, ideal 400 × 400 px, mit eigener Hintergrundfläche, damit es sich vom Hero abhebt.</p>
          </div>

          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Website</p>
            <input
              type="text"
              value={websiteUrl}
              onChange={e => setWebsiteUrl(e.target.value)}
              placeholder="https://…"
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Instagram</p>
              <input
                type="text"
                value={instagramHandle}
                onChange={e => setInstagramHandle(e.target.value)}
                placeholder="@marke"
                className={inputCls}
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              />
            </div>
            <div>
              <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>TikTok</p>
              <input
                type="text"
                value={tiktokHandle}
                onChange={e => setTiktokHandle(e.target.value)}
                placeholder="@marke"
                className={inputCls}
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              />
            </div>
          </div>

          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Kontakt-E-Mail <span className="normal-case text-[12px] tracking-[0.04em] text-[#6B6B6B]">(optional, abweichend vom Login)</span></p>
            <input
              type="email"
              value={contactEmail}
              onChange={e => setContactEmail(e.target.value)}
              placeholder={brand?.email ?? brand?.userEmail ?? ''}
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            />
          </div>

          {profileError && (
            <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {profileError}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={saveProfile}
              disabled={profileSaving || !profileDirty}
              className="flex items-center gap-2 h-9 px-5 rounded-none text-[13px] font-medium text-white transition-all duration-200 disabled:opacity-40"
              style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
            >
              {profileSaving ? 'Speichert…' : profileSaved ? <><Check className="w-3.5 h-3.5" /> Gespeichert</> : 'Speichern'}
            </button>
            {profileDirty && !profileSaving && (
              <button
                onClick={() => resetProfile(brand)}
                className="h-9 px-4 rounded-none text-[13px] text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              >
                Abbrechen
              </button>
            )}
          </div>
        </div>
      </SectionCard>

      {/* Unternehmens- & Steuerdaten */}
      <SectionCard title="Unternehmens- & Steuerdaten">
        <div className="p-6 space-y-5">
          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Firmenbezeichnung (Rechtsform)</p>
            <input
              type="text"
              value={legalName}
              onChange={e => setLegalName(e.target.value)}
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
              placeholder="z. B. Muster GmbH"
            />
          </div>

          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Straße und Hausnummer</p>
            <input
              type="text"
              value={street}
              onChange={e => setStreet(e.target.value)}
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            />
          </div>

          <div className="grid grid-cols-[120px_1fr] gap-3">
            <div>
              <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>PLZ</p>
              <input
                type="text"
                value={postalCode}
                onChange={e => setPostalCode(e.target.value)}
                className={inputCls}
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              />
            </div>
            <div>
              <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Ort</p>
              <input
                type="text"
                value={city}
                onChange={e => setCity(e.target.value)}
                className={inputCls}
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              />
            </div>
          </div>

          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Land</p>
            <select
              value={country}
              onChange={e => setCountry(e.target.value)}
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)', cursor: 'pointer' }}
            >
              {COUNTRIES.map(c => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Steuertyp — read-only, server-seitig aus dem Land abgeleitet (DE ⇒ Inland 19 % USt, sonst Reverse Charge) */}
          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Steuertyp (abgeleitet aus Land)</p>
            <span
              className="inline-block px-2.5 py-1 text-[12px] font-semibold"
              style={{
                fontFamily: 'var(--font-league-spartan)',
                letterSpacing: '0.04em',
                background: country === 'DE' ? 'rgba(26,90,60,0.08)' : 'rgba(55,14,77,0.08)',
                color: country === 'DE' ? '#1A5A3C' : '#370E4D',
              }}
            >
              {country === 'DE' ? 'Inland · 19 % USt'
                : isEuCountry(country) ? 'EU-Ausland · Reverse Charge (§ 3a Abs. 2 UStG)'
                : 'Drittland · ohne deutsche USt'}
            </span>
            <p className="mt-1 text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Wird automatisch aus dem Land bestimmt und steuert die Provisionsabrechnung.
            </p>
          </div>

          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>
              USt-IdNr.{' '}
              <span className="normal-case text-[12px] tracking-[0.04em] text-[#6B6B6B]">
                — für Provisionsabrechnung &amp; Compliance erforderlich
              </span>
            </p>
            <input
              type="text"
              value={vatId}
              onChange={e => setVatId(e.target.value)}
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
              placeholder="DE123456789"
            />
          </div>

          <div>
            <p className={labelCls} style={{ fontFamily: 'var(--font-league-spartan)' }}>Steuernummer <span className="normal-case text-[12px] tracking-[0.04em] text-[#6B6B6B]">(optional)</span></p>
            <input
              type="text"
              value={taxNumber}
              onChange={e => setTaxNumber(e.target.value)}
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            />
          </div>

          {addrError && (
            <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {addrError}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={saveAddress}
              disabled={addrSaving || !addrDirty || !legalName.trim() || !street.trim() || !postalCode.trim() || !city.trim()}
              className="flex items-center gap-2 h-9 px-5 rounded-none text-[13px] font-medium text-white transition-all duration-200 disabled:opacity-40"
              style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
            >
              {addrSaving ? 'Speichert…' : addrSaved ? <><Check className="w-3.5 h-3.5" /> Gespeichert</> : 'Speichern'}
            </button>
            {addrDirty && !addrSaving && (
              <button
                onClick={() => resetAddress(brand)}
                className="h-9 px-4 rounded-none text-[13px] text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              >
                Abbrechen
              </button>
            )}
          </div>
        </div>
      </SectionCard>

      {/* Steuerliche Meldung: seller identity, optional until the backend flag is switched on */}
      <SectionCard title="Steuerliche Angaben">
        <div className="p-6 space-y-5">
          <SellerIdentityFields value={identity} onChange={setIdentity} errors={identityErrs} bannerError={identityBannerError} />
          {identityError && (
            <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{identityError}</p>
          )}
          <button
            onClick={saveIdentity}
            disabled={identitySaving || !identityDirty}
            className="flex items-center gap-2 h-9 px-5 rounded-none text-[13px] font-medium text-white transition-all duration-200 disabled:opacity-40"
            style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
          >
            {identitySaving ? 'Speichert…' : identitySaved ? <><Check className="w-3.5 h-3.5" /> Gespeichert</> : 'Speichern'}
          </button>
        </div>
      </SectionCard>

      {/* Return address — deliberately its own section, not part of the legal
          company data above: this is a logistics address, not an identity one. */}
      <SectionCard title="Retouren">
        <div className="p-6 space-y-4">
          <div
            className="flex gap-2.5 p-3 border"
            style={{ borderColor: hasReturnAddress ? '#E8E8E8' : '#FDBA74', background: hasReturnAddress ? '#FAFAF8' : '#FFF7ED' }}
          >
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: hasReturnAddress ? '#6B6B6B' : '#9A3412' }} />
            <p className="text-[12px] leading-[1.6]" style={{ fontFamily: 'var(--font-league-spartan)', color: hasReturnAddress ? '#6B6B6B' : '#9A3412' }}>
              {hasReturnAddress
                ? 'Diese Adresse wird Kundinnen und Kunden bei einer Retoure angezeigt. Bereits erstellte Retouren behalten die damals gültige Adresse.'
                : 'Keine Retourenadresse hinterlegt — Enunas verwendet deine registrierte Geschäftsadresse.'}
            </p>
          </div>

          <div>
            <p className={labelCls}>Retouren-Empfänger</p>
            <input
              type="text"
              value={retRecipient}
              onChange={e => setRetRecipient(e.target.value)}
              placeholder={brand?.legalName ?? ''}
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            />
          </div>

          <div>
            <p className={labelCls}>Straße &amp; Hausnummer</p>
            <input
              type="text"
              value={retStreet}
              onChange={e => setRetStreet(e.target.value)}
              placeholder={brand?.addressStreet ?? ''}
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <p className={labelCls}>PLZ</p>
              <input
                type="text"
                value={retPostalCode}
                onChange={e => setRetPostalCode(e.target.value)}
                placeholder={brand?.addressPostalCode ?? ''}
                className={inputCls}
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              />
            </div>
            <div className="col-span-2">
              <p className={labelCls}>Stadt</p>
              <input
                type="text"
                value={retCity}
                onChange={e => setRetCity(e.target.value)}
                placeholder={brand?.addressCity ?? ''}
                className={inputCls}
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              />
            </div>
          </div>

          <div>
            <p className={labelCls}>Land</p>
            <select
              value={retCountry}
              onChange={e => setRetCountry(e.target.value)}
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            >
              {COUNTRIES.map(c => (
                <option key={c.code} value={c.code}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <p className={labelCls}>Hinweise zur Retoure</p>
            <textarea
              value={retInstructions}
              onChange={e => setRetInstructions(e.target.value)}
              rows={3}
              placeholder="z. B. Rücksendung bitte mit Originalverpackung, Tor 3, Mo–Fr 8–16 Uhr"
              className={inputCls}
              style={{ fontFamily: 'var(--font-league-spartan)', resize: 'vertical' }}
            />
          </div>

          {retError && (
            <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {retError}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={saveReturnAddress}
              disabled={retSaving || !retDirty}
              className="flex items-center gap-2 h-9 px-5 rounded-none text-[13px] font-medium text-white transition-all duration-200 disabled:opacity-40"
              style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
            >
              {retSaving ? 'Speichert…' : retSaved ? <><Check className="w-3.5 h-3.5" /> Gespeichert</> : 'Speichern'}
            </button>
            {retDirty && !retSaving && (
              <button
                onClick={() => resetReturnAddress(brand)}
                className="h-9 px-4 rounded-none text-[13px] text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              >
                Abbrechen
              </button>
            )}
          </div>
        </div>
      </SectionCard>

      {/* Delivery time, shown as the expected arrival date on product pages */}
      <SectionCard title="Lieferzeit">
        <div className="p-6 space-y-3" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          <label htmlFor="delivery-days" className="block text-[13px] leading-[1.6] text-[#6B6B6B]">
            Wie viele Werktage (Mo–Fr) braucht eine Bestellung in der Regel bis zur Kundschaft? Daraus wird auf deinen Produktseiten das voraussichtliche Lieferdatum berechnet.
          </label>
          <div className="flex items-center gap-3">
            <input
              id="delivery-days"
              inputMode="numeric"
              value={days}
              onChange={e => { setDays(e.target.value); setDaysMessage(null) }}
              placeholder="z. B. 5"
              className="h-9 w-28 px-3 border border-[#E8E8E8] text-[14px] focus:outline-none focus:border-[#370E4D]"
            />
            <button
              type="button"
              onClick={saveDays}
              disabled={daysSaving || days.trim() === ''}
              className="h-9 px-5 rounded-none text-[13px] font-medium text-white bg-[#370E4D] hover:bg-[#4A1566] transition-colors duration-200 ease-out-expo disabled:opacity-40"
            >
              {daysSaving ? 'Speichert…' : 'Speichern'}
            </button>
          </div>
          {daysMessage && <p role="status" className={`text-[12px] ${daysMessage.ok ? 'text-[#1A5A3C]' : 'text-[#8B1E3F]'}`}>{daysMessage.text}</p>}
        </div>
      </SectionCard>

      {/* Product safety defaults (GPSR) */}
      <SectionCard title="Produktsicherheit (Standard der Marke)">
        <div className="p-6 space-y-5">
          <div className="space-y-2 text-[13px] leading-[1.6] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            <p className="text-[14px] font-semibold text-[#0A0A0A]">Wer steht hinter deinen Produkten?</p>
            <p>Kund:innen müssen wissen, an wen sie sich bei Fragen zur Sicherheit wenden können. Das schreibt die EU vor. Die Angaben sind optional und erscheinen klein auf der Produktseite.</p>
            <p>Verkaufst du unter eigenem Markennamen, trag <strong className="text-[#2D2D2D]">deine eigenen Daten</strong> ein, nicht die der Näherei.</p>
            <p>
              Diese Angaben sind auf deinen Produktseiten öffentlich sichtbar und gelten für alle Produkte, solange ein Produkt keine eigenen Angaben hat.{' '}
              <a href="https://eur-lex.europa.eu/legal-content/DE/TXT/HTML/?uri=CELEX:32023R0988#art_19" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 text-[#370E4D] hover:text-[#4A1566] transition-colors duration-200">
                Gesetzestext (Art. 19)
              </a>
            </p>
            {!isEuCountry(country) && (
              <p className="text-[#2D2D2D]">Dein Sitz ist außerhalb der EU: Nenne eine Person oder Firma in der EU, die für deine Produkte verantwortlich ist, z. B. deinen Importeur.</p>
            )}
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => safety.setValue(v => ({ ...v, ...companyAsManufacturer(brand) }))}
              disabled={Object.keys(companyAsManufacturer(brand)).length === 0}
              className="h-9 px-4 rounded-none text-[13px] text-[#370E4D] border border-[#370E4D] hover:bg-[#370E4D] hover:text-white transition-colors duration-200 ease-out-expo disabled:opacity-40 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#370E4D]"
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            >
              Meine Firmendaten übernehmen
            </button>
            <p className="text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Bitte prüfen und speichern. Die Angaben werden öffentlich sichtbar.
            </p>
          </div>
          <SafetyFields
            value={safety.value}
            onChange={safety.setValue}
            errors={safety.errors}
            showEu={!isEuCountry(country)}
          />
          {safetyError && (
            <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{safetyError}</p>
          )}
          <button
            onClick={saveSafety}
            disabled={safetySaving || !safetyDirty}
            className="flex items-center gap-2 h-9 px-5 rounded-none text-[13px] font-medium text-white transition-all duration-200 disabled:opacity-40"
            style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
          >
            {safetySaving ? 'Speichert…' : safetySaved ? <><Check className="w-3.5 h-3.5" /> Gespeichert</> : 'Speichern'}
          </button>
        </div>
      </SectionCard>

      {/* Account info */}
      <SectionCard title="Konto-Informationen">
        <div className="p-6 space-y-3">
          {[
            {
              title: 'Retourenadresse',
              text:  'Genehmigte Retouren gehen an die Adresse im Abschnitt „Retouren“ — ist dort nichts hinterlegt, an deine Geschäftsadresse. Jede Retoure speichert die zum Zeitpunkt der Anfrage gültige Adresse; spätere Änderungen gelten nur für neue Retouren.',
            },
            {
              title: 'Produktprüfung',
              text:  'Neue Produkte erscheinen automatisch im Shop, sobald sie einen Preis haben. Das Enunas-Team prüft sie danach und kann sie ausblenden.',
            },
            {
              title: 'Versandverantwortung',
              text:  'Du bist als Brand Partner für den Versand deiner Bestellungen verantwortlich. Halte Tracking-Informationen stets aktuell.',
            },
          ].map(({ title, text }) => (
            <div key={title} className="flex items-start gap-3 px-4 py-3.5 border border-[#E8E8E8] bg-white rounded-none">
              <Info className="w-3.5 h-3.5 text-[#767676] shrink-0 mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                  {title}
                </p>
                <p className="text-[12px] text-[#6B6B6B] mt-0.5 leading-snug" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                  {text}
                </p>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  )
}
