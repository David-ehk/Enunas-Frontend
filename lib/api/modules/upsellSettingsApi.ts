import { fetcher } from '../fetcher'

export interface UpsellSettings {
  enabled: boolean
  /** How many of 100 paid orders get an offer, 1 to 100. */
  chancePercent: number
}

/** The admin's settings for the post-purchase offer. Off stops new offers; open ones run out normally. */
export const upsellSettingsApi = {
  get(): Promise<UpsellSettings> {
    return fetcher<UpsellSettings>('/admin/upsell/settings')
  },
  save(settings: UpsellSettings): Promise<UpsellSettings> {
    return fetcher<UpsellSettings>('/admin/upsell/settings', { method: 'PUT', body: JSON.stringify(settings) })
  },
}
