import { client } from './client'
import type { components, paths } from '@/types/api'

export type Order = components['schemas']['Order']
export type OrderStatus = Order['status']
export type OrderList = paths['/orders']['get']['responses']['200']['content']['application/json']

export async function getOrders(signal?: AbortSignal): Promise<OrderList> {
  const { data } = await client.get<OrderList>('/orders', { signal })
  return data
}
