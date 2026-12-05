import type { Address } from '@/api/addresses'

export function formatAddress(
  address: Pick<Address, 'province' | 'city' | 'district' | 'detail'>,
): string {
  return `${address.province}${address.city}${address.district}${address.detail}`
}
