import type { OrderStatus } from '@/api/orders'

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: '待支付',
  PAID: '已支付',
  CLOSED: '已关闭',
  REFUNDED: '已退款',
}

export const ORDER_STATUS_TONE: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'text-accent',
  PAID: 'text-foreground',
  CLOSED: 'text-muted',
  REFUNDED: 'text-[#c4cac6]',
}
