import { fetcher, getBaseUrl } from '../fetcher'

export interface PstgQuarter { consideration: number; numberOfSales: number; feesWithheld: number }

export interface PstgRow {
  brandId: number
  legalName: string | null
  sellerType: string | null
  addressStreet: string | null
  addressPostalCode: string | null
  addressCity: string | null
  addressCountry: string | null
  country: string | null
  taxIdentificationNumber: string | null
  taxNumber: string | null
  vatId: string | null
  businessRegistrationNumber: string | null
  dateOfBirth: string | null
  iban: string | null
  bankAccountHolder: string | null
  q1: PstgQuarter
  q2: PstgQuarter
  q3: PstgQuarter
  q4: PstgQuarter
  totalConsideration: number
  totalSales: number
  totalFees: number
  exempt: boolean
  missingFields: string[]
}

export const taxReportApi = {
  async get(year: number): Promise<PstgRow[]> {
    return fetcher<PstgRow[]>(`/admin/tax/pstg-report?year=${year}`)
  },

  // Raw fetch with the token: a plain link would carry no Authorization header.
  async downloadCsv(year: number): Promise<Blob> {
    const token = typeof window !== 'undefined' ? localStorage.getItem('enunas_token') : null
    const res = await fetch(`${getBaseUrl()}/admin/tax/pstg-report?year=${year}&format=csv`, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
    if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status})`)
    return res.blob()
  },
}
