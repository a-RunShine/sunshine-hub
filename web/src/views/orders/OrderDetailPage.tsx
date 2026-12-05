import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { errorMessage } from '@/api/errors'
import { cancelOrder, getOrder, payOrder, type Order, type OrderStatus } from '@/api/orders'
import { ActionButton, ActionLink } from '@/components/common/ActionButton'
import { PageState } from '@/components/common/PageState'
import { SectionHeader } from '@/components/common/SectionHeader'
import { formatPrice } from '@/components/Price'
import { useResource } from '@/hooks/useResource'
import { formatDateTime, pad2 } from '@/lib/format'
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

interface CountdownAnchor {
  readonly deadlineMs: number
  readonly offsetMs: number
}

function useRemainingSeconds(
  enabled: boolean,
  secondsLeft: number | null | undefined,
  serverTime: string,
): number | null {
  const anchor = useMemo<CountdownAnchor | null>(() => {
    if (!enabled || secondsLeft === null || secondsLeft === undefined) return null
    const serverMs = Date.parse(serverTime)
    if (Number.isNaN(serverMs)) return null
    return {
      deadlineMs: serverMs + secondsLeft * 1000,
      offsetMs: Date.now() - serverMs,
    }
  }, [enabled, secondsLeft, serverTime])

  const [, forceTick] = useState(0)

  useEffect(() => {
    if (anchor === null) return
    const timer = window.setInterval(() => forceTick((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [anchor])

  if (anchor === null) return null
  const remainingMs = anchor.deadlineMs - (Date.now() - anchor.offsetMs)
  return Math.max(0, Math.ceil(remainingMs / 1000))
}

const ACTION_HINT: Partial<Record<OrderStatus, string>> = {
  PAID: '订单已支付，不可重复支付，也不可取消。',
  CLOSED: '订单已关闭，无法支付或取消。',
  REFUNDED: '订单已退款，无法支付或取消。',
}

function formatCountdown(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) return `${hours}:${pad2(minutes)}:${pad2(seconds)}`
  return `${pad2(minutes)}:${pad2(seconds)}`
}

function OrderItems({ order }: { readonly order: Order }) {
  return (
    <ul aria-label="订单商品明细" className="border-t border-line">
      {order.items.map((item) => (
        <li key={item.skuId} className="border-b border-line py-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[15px] font-medium text-foreground">{item.productName}</p>
              <p className="mt-1 text-[13px] text-muted">{item.skuName}</p>
              {item.collectibleNumber !== null && item.collectibleNumber !== undefined && (
                <p className="mt-1 text-[12px] text-accent">收藏编号 {item.collectibleNumber}</p>
              )}
            </div>
            <div className="flex items-baseline gap-5 text-[13px] tabular-nums text-[#c4cac6]">
              <span>× {item.quantity}</span>
              <span>单价 {formatPrice(item.unitPrice)}</span>
              <span className="text-[15px] font-semibold text-foreground">
                小计 {formatPrice(item.unitPrice * item.quantity)}
              </span>
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function OrderDetailPage() {
  const { orderNo = '' } = useParams()
  const order = useResource((signal) => getOrder(orderNo, signal), [orderNo], {
    notFoundCode: 'ORDER_NOT_FOUND',
  })
  const data = order.state.status === 'ready' ? order.state.data : null
  const remainingSeconds = useRemainingSeconds(
    data?.status === 'PENDING_PAYMENT',
    data?.secondsLeft,
    data?.serverTime ?? '',
  )
  const [busy, setBusy] = useState<'pay' | 'cancel' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const actionInFlight = useRef(false)

  async function handlePay() {
    if (actionInFlight.current) return
    actionInFlight.current = true
    setBusy('pay')
    setActionError(null)
    try {
      await payOrder(orderNo)
      await order.reload()
    } catch (error) {
      setActionError(
        error instanceof ApiError && error.code === 'ORDER_NOT_PAYABLE'
          ? '订单已关闭，无法支付'
          : errorMessage(error, '支付失败，请稍后重试'),
      )
    } finally {
      actionInFlight.current = false
      setBusy(null)
    }
  }

  async function handleCancel() {
    if (actionInFlight.current) return
    actionInFlight.current = true
    setBusy('cancel')
    setActionError(null)
    try {
      await cancelOrder(orderNo)
      await order.reload()
    } catch (error) {
      setActionError(
        error instanceof ApiError && error.code === 'ORDER_NOT_CANCELLABLE'
          ? '订单已支付或已关闭，无法取消'
          : errorMessage(error, '取消失败，请稍后重试'),
      )
    } finally {
      actionInFlight.current = false
      setBusy(null)
    }
  }

  if (order.state.status === 'loading') {
    return <PageState variant="loading" />
  }

  if (order.state.status === 'not-found') {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
        <p className="text-[13px] text-foreground">订单不存在</p>
        <p className="text-[12px] text-muted">这笔订单可能已被删除，或不属于当前账号。</p>
      </div>
    )
  }

  if (order.state.status === 'error') {
    return <PageState variant="error" message={order.state.message} onRetry={order.reload} />
  }

  if (data === null) {
    return null
  }

  return (
    <section aria-label="订单详情" className="flex flex-col gap-6">
      <SectionHeader
        as="h1"
        title="订单详情"
        titleId="order-detail-title"
        right={
          <span className={cn('text-[13px] font-medium', STATUS_TONE[data.status])}>
            {STATUS_LABEL[data.status]}
          </span>
        }
      />

      {remainingSeconds !== null && (
        <p className="tabular-nums text-[13px] text-accent">
          剩余支付时间 {formatCountdown(remainingSeconds)}
        </p>
      )}

      <dl className="grid gap-4 border-y border-line py-4 text-[13px] sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-[12px] text-muted">订单号</dt>
          <dd className="mt-1 font-mono text-foreground">{data.orderNo}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-muted">创建时间</dt>
          <dd className="mt-1 tabular-nums text-[#c4cac6]">
            <time dateTime={data.createdAt}>{formatDateTime(data.createdAt)}</time>
          </dd>
        </div>
        <div>
          <dt className="text-[12px] text-muted">商品金额</dt>
          <dd className="mt-1 tabular-nums text-foreground">{formatPrice(data.amount)}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-muted">运费</dt>
          <dd className="mt-1 tabular-nums text-foreground">{formatPrice(data.freight)}</dd>
        </div>
      </dl>

      <div>
        <h2 className="mb-3 text-[15px] font-semibold text-foreground">商品明细</h2>
        <OrderItems order={data} />
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-5">
        {actionError !== null && (
          <p role="alert" className="text-[13px] text-danger">
            {actionError}
          </p>
        )}

        {ACTION_HINT[data.status] !== undefined && (
          <p className="text-[12px] text-muted">{ACTION_HINT[data.status]}</p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <ActionButton
            disabled={data.status !== 'PENDING_PAYMENT' || busy !== null}
            onClick={() => void handlePay()}
          >
            {busy === 'pay' ? '支付中…' : '立即支付'}
          </ActionButton>
          <ActionButton
            intent="secondary"
            disabled={data.status !== 'PENDING_PAYMENT' || busy !== null}
            onClick={() => void handleCancel()}
          >
            {busy === 'cancel' ? '取消中…' : '取消订单'}
          </ActionButton>
        </div>

        {data.status === 'PAID' && (
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <ActionLink to="/items">去道具库</ActionLink>
            <ActionLink to="/fulfillments" intent="secondary">
              去履约单
            </ActionLink>
          </div>
        )}
      </div>
    </section>
  )
}
