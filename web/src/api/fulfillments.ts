import { client } from './client'
import type { components } from '@/types/api'

export type Fulfillment = components['schemas']['Fulfillment']
export type FulfillmentKind = Fulfillment['kind']
export type FulfillmentStatus = Fulfillment['status']

interface FulfillmentQuery {
  readonly status?: FulfillmentStatus
  readonly signal?: AbortSignal
}

export async function getFulfillments(params: FulfillmentQuery = {}): Promise<Fulfillment[]> {
  const { data } = await client.get<{ items: Fulfillment[] }>('/fulfillments', {
    params: params.status === undefined ? undefined : { status: params.status },
    signal: params.signal,
  })
  return data.items
}

export async function signFulfillment(fulfillmentId: number): Promise<Fulfillment> {
  const { data } = await client.post<Fulfillment>(`/fulfillments/${fulfillmentId}/sign`)
  return data
}
