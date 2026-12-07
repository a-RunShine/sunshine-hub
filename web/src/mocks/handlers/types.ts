import type { components, paths } from '@/types/api'

export type ProductSummary = components['schemas']['ProductSummary']
export type ProductDetail = components['schemas']['ProductDetail']
export type Sku = components['schemas']['Sku']
export type ProductInput = components['schemas']['ProductInput']
export type Category = components['schemas']['Category']
export type CategoryInput = components['schemas']['CategoryInput']
export type Subject = components['schemas']['Subject']
export type SubjectInput = components['schemas']['SubjectInput']
export type Me = components['schemas']['Me']
export type RegisterInput = paths['/auth/register']['post']['requestBody']['content']['application/json']
export type LoginInput = paths['/auth/login']['post']['requestBody']['content']['application/json']
export type RealNameInput = paths['/me/real-name']['put']['requestBody']['content']['application/json']
export type ChangePasswordInput = paths['/me/password']['put']['requestBody']['content']['application/json']
export type FlashCampaignDetail = components['schemas']['FlashCampaignDetail']
export type SimpleCampaignDetail = components['schemas']['SimpleCampaignDetail']
export type Order = components['schemas']['Order']
export type ClaimResult = components['schemas']['ClaimResult']
export type Address = components['schemas']['Address']
export type AddressInput = components['schemas']['AddressInput']
export type Fulfillment = components['schemas']['Fulfillment']
export type Refund = components['schemas']['Refund']
export type RefundCreateInput = paths['/refunds']['post']['requestBody']['content']['application/json']
export type OrderCreateInput = paths['/orders']['post']['requestBody']['content']['application/json']
export type OwnedItem = components['schemas']['OwnedItem']
export type AnnouncementSummary = components['schemas']['AnnouncementSummary']
export type Announcement = components['schemas']['Announcement']
export type EventSummary = components['schemas']['EventSummary']
export type Event = components['schemas']['Event']

export interface SeedAddress extends Address {
  createdAt: number
}

export interface SeedOrder extends Order {
  owner: string
  addressId?: number
}

export type SeedProduct = ProductSummary & {
  description: string
  skus?: Sku[]
  totalLimit?: number | null
  purchaseLimit?: number | null
}

export interface HandlerSeed {
  addresses?: Address[]
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  initialUsername?: string | null
}

export interface SeedAccount {
  id: number
  username: string
  password: string
  realNameVerified: boolean
  realName?: string | null
  idNumberTail?: string | null
}

export interface PersistedIdentityState {
  activeUsername: string | null
  accounts: SeedAccount[]
}
