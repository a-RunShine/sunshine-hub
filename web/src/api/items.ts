import { client } from './client'
import type { components } from '@/types/api'

export type OwnedItem = components['schemas']['OwnedItem']

interface OwnedItemPage {
  items: OwnedItem[]
}

export async function getOwnedItems(signal?: AbortSignal): Promise<OwnedItem[]> {
  const { data } = await client.get<OwnedItemPage>('/me/items', { signal })
  return data.items
}
