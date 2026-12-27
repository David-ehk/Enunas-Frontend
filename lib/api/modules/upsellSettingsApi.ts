import { fetcher } from '../fetcher'

export interface UpsellSettings {
  enabled: boolean
}

/** The admin's switch for the post-purchase offer. Off stops new offers; open ones run out normally. */
export const upsellSettingsApi = {
  get(): Promise<UpsellSettings> {
    return fetcher<UpsellSettings>('/admin/upsell/settings')
  },
  save(settings: UpsellSettings): Promise<UpsellSettings> {
    return fetcher<UpsellSettings>('/admin/upsell/settings', { method: 'PUT', body: JSON.stringify(settings) })
  },
}
