// ============================================================
// ENUNAS — Address form values, validation, and Google Places parsing
// ============================================================
//
// Frontend validation exists only for UX — it mirrors the backend's @Size/@Pattern constraints
// (see UserAddressDto / ShippingAddressDto, both verified against the Java source) closely
// enough to avoid round-trips, but the backend remains authoritative. Its error messages are
// what surface on an actual rejection.

import type { UserAddressDto } from '@/lib/api/modules/addressApi';
import type { ShippingAddressDto } from '@/lib/api/modules/orderApi';

export interface AddressFormValues {
  firstName: string;
  lastName: string;
  street: string;
  houseNumber: string;
  addressLine2: string;
  postalCode: string;
  city: string;
  country: string;
  phone: string;
}

export const EMPTY_ADDRESS_FORM: AddressFormValues = {
  firstName: '',
  lastName: '',
  street: '',
  houseNumber: '',
  addressLine2: '',
  postalCode: '',
  city: '',
  country: 'DE',
  phone: '',
};

// Mirrors the backend's AllowedShippingCountries check (ISO 3166-1 alpha-2). UX only — used to
// restrict Places suggestions; the backend recheck on order creation stays authoritative.
export const ALLOWED_SHIPPING_COUNTRIES = ['DE'] as const;

export type AddressFormErrors = Partial<Record<keyof AddressFormValues, string>>;

// The resolved choice a customer has made at checkout — maps 1:1 onto the backend's
// @ExactlyOneAddressSource contract on CreateOrderDto (see lib/api/modules/orderApi.ts).
export type AddressSelection =
  | { mode: 'saved'; id: number }
  | { mode: 'new'; address: AddressFormValues; savedToBook: boolean };

/** Maps form values onto the saved-address-book DTO — no phone, that field doesn't exist there. */
export function toUserAddressDto(values: AddressFormValues): UserAddressDto {
  return {
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    street: values.street.trim(),
    houseNumber: values.houseNumber.trim(),
    addressLine2: values.addressLine2.trim() || undefined,
    postalCode: values.postalCode.trim(),
    city: values.city.trim(),
    country: values.country,
  };
}

/** Maps form values onto the ad-hoc order-shipping DTO — includes phone. */
export function toShippingAddressDto(values: AddressFormValues): ShippingAddressDto {
  return {
    ...toUserAddressDto(values),
    phone: values.phone.trim() || undefined,
  };
}

const HOUSE_NUMBER_RE = /^[A-Za-z0-9 /-]{1,16}$/;
const GERMAN_POSTAL_CODE_RE = /^\d{5}$/;
const PHONE_RE = /^[+0-9 ()-]*$/;

/**
 * Validates address form values for UX purposes. `phone` is only checked when `requirePhone`-
 * adjacent fields matter to the caller — the field itself is always optional, so an empty value
 * never errors.
 */
export function validateAddressForm(values: AddressFormValues): AddressFormErrors {
  const errors: AddressFormErrors = {};

  if (!values.firstName.trim()) errors.firstName = 'Vorname ist erforderlich.';
  else if (values.firstName.length > 100) errors.firstName = 'Vorname ist zu lang.';

  if (!values.lastName.trim()) errors.lastName = 'Nachname ist erforderlich.';
  else if (values.lastName.length > 100) errors.lastName = 'Nachname ist zu lang.';

  if (!values.street.trim()) errors.street = 'Straße ist erforderlich.';
  else if (values.street.length > 255) errors.street = 'Straße ist zu lang.';

  if (!values.houseNumber.trim()) errors.houseNumber = 'Hausnummer ist erforderlich.';
  else if (!HOUSE_NUMBER_RE.test(values.houseNumber)) errors.houseNumber = 'Ungültige Hausnummer.';

  if (values.addressLine2.length > 255) errors.addressLine2 = 'Adresszusatz ist zu lang.';

  if (!values.postalCode.trim()) errors.postalCode = 'Postleitzahl ist erforderlich.';
  else if (values.country === 'DE' && !GERMAN_POSTAL_CODE_RE.test(values.postalCode)) {
    errors.postalCode = 'Bitte eine gültige 5-stellige PLZ eingeben.';
  }

  if (!values.city.trim()) errors.city = 'Stadt ist erforderlich.';
  else if (values.city.length > 128) errors.city = 'Stadt ist zu lang.';

  if (!values.country.trim() || values.country.length !== 2) {
    errors.country = 'Land ist erforderlich.';
  }

  if (values.phone && (values.phone.length > 30 || !PHONE_RE.test(values.phone))) {
    errors.phone = 'Ungültige Telefonnummer.';
  }

  return errors;
}

export function isAddressFormValid(values: AddressFormValues): boolean {
  return Object.keys(validateAddressForm(values)).length === 0;
}

/**
 * Parses a Google Places (New) `Place.addressComponents` array into partial address form values.
 * Never throws — an unparseable or missing component is simply omitted, leaving that field for
 * the user to fill in manually. Country is only returned when it is in ALLOWED_SHIPPING_COUNTRIES,
 * so a result outside the shipping area never overwrites the form's country.
 */
export function parseGooglePlaceComponents(
  components: google.maps.places.AddressComponent[] | undefined | null
): Partial<Pick<AddressFormValues, 'street' | 'houseNumber' | 'postalCode' | 'city' | 'country'>> {
  if (!components?.length) return {};

  const byType = (type: string) =>
    components.find((c) => c.types.includes(type))?.longText ?? undefined;

  const result: Partial<Pick<AddressFormValues, 'street' | 'houseNumber' | 'postalCode' | 'city' | 'country'>> = {};

  const countryCode = components.find((c) => c.types.includes('country'))?.shortText?.toUpperCase();
  if (countryCode && (ALLOWED_SHIPPING_COUNTRIES as readonly string[]).includes(countryCode)) {
    result.country = countryCode;
  }

  const route = byType('route');
  if (route) result.street = route;

  const streetNumber = byType('street_number');
  if (streetNumber) result.houseNumber = streetNumber;

  const postalCode = byType('postal_code');
  if (postalCode) result.postalCode = postalCode;

  // Prefer locality; German villages/small towns sometimes only carry postal_town.
  const city = byType('locality') ?? byType('postal_town');
  if (city) result.city = city;

  return result;
}

// ─── House number typed in its own field ─────────────────────────────────────

export type GooglePlaceSelection = Partial<Pick<AddressFormValues, 'street' | 'houseNumber' | 'postalCode' | 'city' | 'country'>>;

// Trailing house number, e.g. "Leopoldstraße 50", "Hauptstr. 12a", "Weg 3-5".
const TRAILING_HOUSE_NUMBER = /\s(\d+\s?[a-zA-Z]?(?:\s?[-/]\s?\d+\s?[a-zA-Z]?)?)\s*$/;

export function trailingHouseNumber(text: string): string | undefined {
  return text.match(TRAILING_HOUSE_NUMBER)?.[1].replace(/\s+/g, '');
}

const plain = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').replace(/[\s.-]+/g, '');
const plainStreet = (s: string) => plain(s).replace(/str$/, 'strasse');
/** The building without its letter: 50 for "50a". */
const building = (houseNumber: string) => houseNumber.match(/\d+/)?.[0];

/** Splits "Leopoldstraße 50". Undefined without a number, or when the number is the name ("Straße 12"). */
export function splitStreet(text: string): { street: string; houseNumber: string } | undefined {
  const houseNumber = trailingHouseNumber(text);
  const street = text.replace(TRAILING_HOUSE_NUMBER, '').trim().replace(/,$/, '');
  return houseNumber && street && plainStreet(street) !== 'strasse' ? { street, houseNumber } : undefined;
}

export type HouseNumberMatch = { kind: 'match'; index: number } | { kind: 'choose'; indexes: number[] } | { kind: 'none' };

/**
 * Finds the typed house number among Google's predictions. The same street name can exist several
 * times in one city (Berlin has many Hauptstraßen, each with its own PLZ), so only an address in
 * the district the customer picked, or the only one in the city, is taken without asking.
 */
export function matchHouseNumber(
  predictions: { mainText: string; secondaryText: string }[],
  { street, houseNumber, city, postalCode, area }: { street: string; houseNumber: string; city?: string; postalCode?: string; area?: string }
): HouseNumberMatch {
  const found = predictions.flatMap(({ mainText, secondaryText }, index) => {
    const number = trailingHouseNumber(mainText);
    if (!number || building(number) !== building(houseNumber)) return [];
    if (plainStreet(mainText.replace(TRAILING_HOUSE_NUMBER, '')) !== plainStreet(street)) return [];
    if (city && !plain(secondaryText).includes(plain(city))) return [];
    return [{ index, secondaryText, exact: plain(number) === plain(houseNumber) }];
  });
  const candidates = found.some((c) => c.exact) ? found.filter((c) => c.exact) : found;
  if (candidates.length === 0) return { kind: 'none' };

  const picked = area
    ? candidates.find((c) => c.secondaryText === area)
    : candidates.length === 1 && (city || postalCode) ? candidates[0] : undefined;
  return picked ? { kind: 'match', index: picked.index } : { kind: 'choose', indexes: candidates.map((c) => c.index) };
}

/**
 * The line under the street field. It is built from what the form shows now, compared with what
 * Google confirmed, so it never claims more than was actually checked.
 */
export function describeAddress(
  { street, houseNumber, postalCode, city }: Pick<AddressFormValues, 'street' | 'houseNumber' | 'postalCode' | 'city'>,
  confirmed: GooglePlaceSelection
): { text: string; complete: boolean } {
  const address = [[street, houseNumber], [postalCode, city]]
    .map((part) => part.map((p) => p.trim()).filter(Boolean).join(' '))
    .filter(Boolean)
    .join(', ');
  const ask = (fields: string[], verb: string) => ({ text: `${address} — bitte ${fields.join(' und ')} ${verb}`, complete: false });

  // The PLZ usually follows from the house number, so ask for the number alone first.
  if (!houseNumber.trim()) return ask(['Hausnummer'], 'ergänzen');
  const missing = [!postalCode.trim() && 'PLZ', !city.trim() && 'Stadt'].filter((f): f is string => !!f);
  if (missing.length) return ask(missing, 'ergänzen');

  if (!confirmed.houseNumber || plain(confirmed.houseNumber) !== plain(houseNumber)) return ask(['Hausnummer', 'PLZ'], 'prüfen');
  const changed = [
    confirmed.postalCode !== postalCode.trim() && 'PLZ',
    plain(confirmed.city ?? '') !== plain(city) && 'Stadt',
  ].filter((f): f is string => !!f);
  return changed.length ? ask(changed, 'prüfen') : { text: `Übernommen: ${address}`, complete: true };
}
