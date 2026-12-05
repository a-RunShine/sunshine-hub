import { Link } from 'react-router-dom'
import { getOrders, type Order, type OrderStatus } from '@/api/orders'
import { PageState } from '@/components/common/PageState'
import { SectionHeader } from '@/components/common/SectionHeader'
import { formatPrice } from '@/components/Price'
import { useResource } from '@/hooks/useResource'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: '待支付',
  PAID: '已支付',
  CLOSED: '已关闭',
  REFUNDED: '已退款',
}

const STATUS_TONE: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'text-accent',
  PAID: 'text-foreground',
  CLOSED: 'text-muted',
  REFUNDED: 'text-[#c4cac6]',
}

function totalItemCount(order: Order): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0)
}

export default function OrderListPage() {
  const orders = useResource((signal) => getOrders(signal), [])
  const items = orders.state.status === 'ready' ? orders.state.data.items : []

  return (
    <div>
      <SectionHeader
        as="h1"
        title="我的订单"
        titleId="orders-title"
        className="mb-6"
        right={
          items.length > 0 ? (
            <span className="text-[13px] font-medium tabular-nums text-[#c4cac6]">
              共 {items.length} 笔
            </span>
          ) : null
        }
      />

      {orders.state.status === 'loading' && <PageState variant="loading" />}
      {orders.state.status === 'error' && (
        <PageState variant="error" message={orders.state.message} onRetry={orders.reload} />
      )}
      {orders.state.status === 'ready' && items.length === 0 && <PageState variant="empty" />}

      {items.length > 0 && (
        <ul aria-label="订单列表" className="border-t border-line">
          {items.map((order) => (
            <li key={order.orderNo} className="border-b border-line">
              <Link
                to={`/orders/${encodeURIComponent(order.orderNo)}`}
                className="group flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-4 transition-colors hover:bg-ink-900/60"
              >
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="text-[15px] font-medium leading-6 text-foreground transition-colors group-hover:text-accent">
                    订单号 {order.orderNo}
                  </span>
                  <span className="text-[12px] text-muted">
                    <time dateTime={order.createdAt} className="tabular-nums">
                      {formatDateTime(order.createdAt)}
                    </time>
                    <span aria-hidden="true"> · </span>
                    {totalItemCount(order)} 件商品
                  </span>
                </span>
                <span className="flex items-center gap-6">
                  <span className={cn('text-[13px] font-medium', STATUS_TONE[order.status])}>
                    {STATUS_LABEL[order.status]}
                  </span>
                  <span className="text-[15px] font-semibold tabular-nums text-foreground">
                    {formatPrice(order.amount + order.freight)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
