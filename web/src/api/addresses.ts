import { client } from './client'
import type { components } from '@/types/api'

export type Address = components['schemas']['Address']
export type AddressInput = components['schemas']['AddressInput']

export const ADDRESS_LIMIT = 10

export async function getAddresses(signal?: AbortSignal): Promise<Address[]> {
  const { data } = await client.get<{ items: Address[] }>('/addresses', { signal })
  return data.items
}

export async function createAddress(input: AddressInput): Promise<Address> {
  const { data } = await client.post<Address>('/addresses', input)
  return data
}

export async function updateAddress(addressId: number, input: AddressInput): Promise<Address> {
  const { data } = await client.put<Address>(`/addresses/${addressId}`, input)
  return data
}

export async function deleteAddress(addressId: number): Promise<void> {
  await client.delete(`/addresses/${addressId}`)
}

export async function setDefaultAddress(addressId: number): Promise<Address> {
  const { data } = await client.put<Address>(`/addresses/${addressId}/default`)
  return data
}
