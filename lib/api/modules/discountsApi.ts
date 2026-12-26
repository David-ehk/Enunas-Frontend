import { fetcher } from '../fetcher'
import type {
  DiscountResponse,
  CreateDiscountRequest,
  UpdateDiscountRequest,
} from '@/types/api'

// Both audiences use the same three requests. No DELETE endpoint in the backend:
// codes are deactivated, not deleted.
function discountsAt(path: '/admin/discounts' | '/brand/discounts') {
  async function update(id: number, dto: UpdateDiscountRequest): Promise<DiscountResponse> {
    return fetcher<DiscountResponse>(`${path}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dto),
    })
  }
  return {
    async list(): Promise<DiscountResponse[]> {
      return fetcher<DiscountResponse[]>(path)
    },
    // The create DTO has no `active` field and rejects the request if it is sent
    // (400 "Unknown field: active"); codes start active, so an inactive one is switched off
    // right after creation through the update endpoint, which does accept it. If that fails the
    // code exists all the same, so the answer is the code as created: still active.
    async create(dto: CreateDiscountRequest): Promise<DiscountResponse> {
      const { active, ...body } = dto
      const created = await fetcher<DiscountResponse>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      if (active !== false) return created
      return update(created.id, { active: false }).catch(() => created)
    },
    update,
  }
}

export const discountsApi = {
  admin: {
    ...discountsAt('/admin/discounts'),
    /** `version` is the one the admin has seen: the backend refuses (409) when the brand changed the code since. */
    async approve(id: number, version: number): Promise<DiscountResponse> {
      return fetcher<DiscountResponse>(`/admin/discounts/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ version }),
      })
    },
    async reject(id: number, version: number, reason: string): Promise<DiscountResponse> {
      return fetcher<DiscountResponse>(`/admin/discounts/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ version, reason }),
      })
    },
    async block(id: number): Promise<DiscountResponse> {
      return fetcher<DiscountResponse>(`/admin/discounts/${id}/block`, { method: 'POST' })
    },
  },
  brand: discountsAt('/brand/discounts'),
}
