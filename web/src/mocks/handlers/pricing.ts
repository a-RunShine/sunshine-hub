import type { Order } from './types'

const FREIGHT_FIRST_ITEM = 600
const FREIGHT_ADDITIONAL_ITEM = 300
const FREE_SHIPPING_THRESHOLD = 100000

export function calculateFreight(items: Order['items']): number {
  const physicalItems = items.filter((item) => item.kind === 'PHYSICAL')
  if (physicalItems.length === 0) return 0
  const physicalAmount = physicalItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  )
  if (physicalAmount >= FREE_SHIPPING_THRESHOLD) return 0
  const physicalCount = physicalItems.reduce((sum, item) => sum + item.quantity, 0)
  return FREIGHT_FIRST_ITEM + Math.max(0, physicalCount - 1) * FREIGHT_ADDITIONAL_ITEM
}
