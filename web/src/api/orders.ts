import { client } from './client'
import type { components, paths } from '@/types/api'

export type Order = components['schemas']['Order']
export type OrderStatus = Order['status']
export type OrderList = paths['/orders']['get']['responses']['200']['content']['application/json']
export type CreateOrderInput =
  paths['/orders']['post']['requestBody']['content']['application/json']

export async function getOrders(signal?: AbortSignal): Promise<OrderList> {
  const { data } = await client.get<OrderList>('/orders', { signal })
  return data
}

export async function createOrder(input: CreateOrderInput): Promise<Order> {
  const { data } = await client.post<Order>('/orders', input)
  return data
}

export async function getOrder(orderNo: string, signal?: AbortSignal): Promise<Order> {
  const { data } = await client.get<Order>(`/orders/${encodeURIComponent(orderNo)}`, { signal })
  return data
}

export type PaySession =
  paths['/orders/{orderNo}/pay']['post']['responses']['200']['content']['application/json']

export async function payOrder(orderNo: string): Promise<PaySession> {
  const { data } = await client.post<PaySession>(`/orders/${encodeURIComponent(orderNo)}/pay`)
  return data
}

export async function cancelOrder(orderNo: string): Promise<Order> {
  const { data } = await client.post<Order>(`/orders/${encodeURIComponent(orderNo)}/cancel`)
  return data
}
