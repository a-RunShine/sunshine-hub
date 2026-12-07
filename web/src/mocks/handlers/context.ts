import type { MockScenario } from '../scenarios'
import { IDENTITY_STORAGE_KEY, loadIdentityState } from './identity'
import { initialAddresses } from './seeds/addresses'
import { initialCategories, initialSubjects, products } from './seeds/catalog'
import { initialFulfillments } from './seeds/fulfillments'
import { initialOwnedItems } from './seeds/items'
import { seedOrders } from './seeds/orders'
import { initialRefunds } from './seeds/refunds'
import type {
  Address,
  Category,
  Fulfillment,
  HandlerSeed,
  Order,
  OwnedItem,
  PersistedIdentityState,
  ProductDetail,
  ProductSummary,
  Refund,
  SeedAccount,
  SeedAddress,
  SeedOrder,
  SeedProduct,
  Sku,
  Subject,
} from './types'

export interface MockContext {
  readonly registry: readonly MockScenario[]
  identityState: PersistedIdentityState
  getActiveAccount: () => SeedAccount | null
  persistIdentity: () => void
  catalogProducts: Map<number, SeedProduct>
  categories: Map<number, Category>
  nextCategoryId: number
  subjects: Map<number, Subject>
  nextSubjectId: number
  addresses: Map<number, SeedAddress>
  nextAddressId: number
  orders: Map<string, SeedOrder>
  nextOrderNo: () => string
  fulfillments: Map<number, Fulfillment>
  fulfillmentOwners: Map<number, string>
  refunds: Map<string, Refund>
  refundOwners: Map<string, string>
  nextRefundNo: () => string
  hasOpenRefund: (fulfillmentId: number) => boolean
  ownedItemsByAccount: Map<string, OwnedItem[]>
  reservedByCampaign: Map<number, boolean>
  toAddress: (address: SeedAddress) => Address
  toSummary: (product: SeedProduct) => ProductSummary
  toDetail: (product: SeedProduct) => ProductDetail
  resolveSku: (skuId: number) => { product: SeedProduct; sku: Sku } | null
  toOrder: (order: SeedOrder) => Order
}

export function createMockContext(
  registry: readonly MockScenario[],
  seed?: HandlerSeed,
): MockContext {
  const identityState = loadIdentityState(seed)
  const persistIdentity = () => {
    if (!seed?.storage) return
    seed.storage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(identityState))
  }
  if (seed?.storage && !seed.storage.getItem(IDENTITY_STORAGE_KEY)) {
    persistIdentity()
  }
  const getActiveAccount = (): SeedAccount | null => {
    if (identityState.activeUsername === null) return null
    return (
      identityState.accounts.find((account) => account.username === identityState.activeUsername) ??
      null
    )
  }
  const categories = new Map<number, Category>(initialCategories.map((c) => [c.id, c]))
  const nextCategoryId = initialCategories.length + 1
  const subjects = new Map<number, Subject>(initialSubjects.map((s) => [s.id, s]))
  const nextSubjectId = Math.max(...initialSubjects.map((s) => s.id)) + 1
  const catalogProducts = new Map<number, SeedProduct>(products.map((p) => [p.id, { ...p }]))
  const seedAddresses: SeedAddress[] = (seed?.addresses ?? initialAddresses).map((address, index) => ({
    ...address,
    createdAt: index + 1,
  }))
  const addresses = new Map<number, SeedAddress>(seedAddresses.map((a) => [a.id, a]))
  const nextAddressId = addresses.size === 0 ? 1 : Math.max(...addresses.keys()) + 1
  const fulfillments = new Map<number, Fulfillment>(
    initialFulfillments.map((f) => [
      f.id,
      {
        ...f,
        address: f.address ? { ...f.address } : undefined,
        items: f.items ? f.items.map((item) => ({ ...item })) : undefined,
      },
    ]),
  )
  const refunds = new Map<string, Refund>(initialRefunds.map((refund) => [refund.refundNo, { ...refund }]))
  const fulfillmentOwners = new Map<number, string>(
    initialFulfillments.map((fulfillment) => [fulfillment.id, 'demo']),
  )
  const refundOwners = new Map<string, string>(
    initialRefunds.map((refund) => [refund.refundNo, 'demo']),
  )
  let nextRefundSeq = 0
  const nextRefundNo = () => `RF${Date.now()}${String(nextRefundSeq++).padStart(2, '0')}`
  const hasOpenRefund = (fulfillmentId: number) =>
    [...refunds.values()].some(
      (refund) =>
        refund.fulfillmentId === fulfillmentId &&
        (refund.status === 'REQUESTED' || refund.status === 'APPROVED'),
    )
  const orders = new Map<string, SeedOrder>(seedOrders.map((order) => [order.orderNo, { ...order }]))
  let nextOrderSeq = 0
  const nextOrderNo = () => `SO${Date.now()}${String(nextOrderSeq++).padStart(2, '0')}`
  const ownedItemsByAccount = new Map<string, OwnedItem[]>([
    ['demo', initialOwnedItems.map((item) => ({ ...item }))],
  ])
  const reservedByCampaign = new Map<number, boolean>()

  const toAddress = (address: SeedAddress): Address => ({
    id: address.id,
    receiver: address.receiver,
    phone: address.phone,
    province: address.province,
    city: address.city,
    district: address.district,
    detail: address.detail,
    isDefault: address.isDefault,
  })

  const toSummary = (product: SeedProduct): ProductSummary => ({
    id: product.id,
    name: product.name,
    kind: product.kind,
    categoryId: product.categoryId,
    subjectIds: product.subjectIds,
    coverUrl: product.coverUrl,
    minPrice: product.minPrice,
    limited: product.limited,
  })

  const skusOf = (product: SeedProduct): Sku[] =>
    product.skus ?? [
      {
        id: product.id * 10,
        name: product.kind === 'VIRTUAL' ? '默认' : '黑色 L 码',
        attrs: product.kind === 'VIRTUAL' ? {} : { 颜色: '黑', 尺码: 'L' },
        price: product.minPrice,
        stock: 100,
      },
    ]

  const toDetail = (product: SeedProduct): ProductDetail => ({
    ...toSummary(product),
    description: product.description,
    totalLimit:
      product.totalLimit !== undefined
        ? product.totalLimit
        : product.limited
          ? 5000
          : null,
    purchaseLimit:
      product.purchaseLimit !== undefined
        ? product.purchaseLimit
        : product.kind === 'VIRTUAL'
          ? 1
          : null,
    skus: skusOf(product),
  })

  const resolveSku = (skuId: number): { product: SeedProduct; sku: Sku } | null => {
    for (const product of catalogProducts.values()) {
      const sku = skusOf(product).find((item) => item.id === skuId)
      if (sku) return { product, sku }
    }
    return null
  }

  const toOrder = (order: SeedOrder): Order => ({
    orderNo: order.orderNo,
    status: order.status,
    amount: order.amount,
    freight: order.freight,
    payDeadline: order.payDeadline ?? null,
    secondsLeft: order.secondsLeft ?? null,
    serverTime: order.serverTime,
    closeReason: order.closeReason ?? null,
    items: order.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      skuId: item.skuId,
      skuName: item.skuName,
      kind: item.kind,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      collectibleNumber: item.collectibleNumber ?? null,
    })),
    createdAt: order.createdAt,
  })

  return {
    registry,
    identityState,
    getActiveAccount,
    persistIdentity,
    catalogProducts,
    categories,
    nextCategoryId,
    subjects,
    nextSubjectId,
    addresses,
    nextAddressId,
    orders,
    nextOrderNo,
    fulfillments,
    fulfillmentOwners,
    refunds,
    refundOwners,
    nextRefundNo,
    hasOpenRefund,
    ownedItemsByAccount,
    reservedByCampaign,
    toAddress,
    toSummary,
    toDetail,
    resolveSku,
    toOrder,
  }
}
