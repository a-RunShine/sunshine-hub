import { client } from './client'
import type { components } from '@/types/api'

export type Refund = components['schemas']['Refund']
export type RefundStatus = Refund['status']

export interface RequestRefundInput {
  readonly fulfillmentId: number
  readonly reason: string
}

export async function requestRefund(input: RequestRefundInput): Promise<Refund> {
  const { data } = await client.post<Refund>('/refunds', input)
  return data
}

export async function getRefund(refundNo: string): Promise<Refund> {
  const { data } = await client.get<Refund>(`/refunds/${encodeURIComponent(refundNo)}`)
  return data
}
