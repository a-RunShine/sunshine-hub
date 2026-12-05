import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ApiError } from '@/api/client'
import { errorMessage } from '@/api/errors'
import type { Fulfillment, FulfillmentStatus } from '@/api/fulfillments'
import { getFulfillments, signFulfillment } from '@/api/fulfillments'
import { requestRefund } from '@/api/refunds'
import { ActionButton } from '@/components/common/ActionButton'
import { FormField, fieldInputClassName } from '@/components/common/FormField'
import { PageState } from '@/components/common/PageState'
import { SectionHeader } from '@/components/common/SectionHeader'
import { ProductKindMark } from '@/components/product/ProductKindMark'
import { useResource } from '@/hooks/useResource'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

const STATUS_LABEL: Record<FulfillmentStatus, string> = {
  PENDING: '待发货',
  SHIPPED: '已发货',
  SIGNED: '已签收',
  COMPLETED: '已完成',
}

const STATUS_OPTIONS: ReadonlyArray<{ value: FulfillmentStatus; label: string }> = (
  ['PENDING', 'SHIPPED', 'SIGNED', 'COMPLETED'] as const
).map((value) => ({ value, label: STATUS_LABEL[value] }))

function parseStatus(value: string | null): FulfillmentStatus | undefined {
  return STATUS_OPTIONS.find((option) => option.value === value)?.value
}

function formatAddress(address: NonNullable<Fulfillment['address']>): string {
  return [
    `${address.receiver} ${address.phone}`,
    `${address.province}${address.city}${address.district}${address.detail}`,
  ].join(' · ')
}

const REFUND_ERROR_MESSAGE: Partial<Record<string, string>> = {
  REFUND_NOT_ALLOWED: '这个履约单当前不支持退款',
  REFUND_ALREADY_OPEN: '这个履约单已有进行中的退款申请，请勿重复提交',
}

function refundErrorMessage(error: unknown): string {
  const fallback = errorMessage(error, '退款申请提交失败，请稍后重试')
  return error instanceof ApiError ? REFUND_ERROR_MESSAGE[error.code] ?? fallback : fallback
}

interface RefundRequestFormProps {
  readonly fulfillmentId: number
  readonly onCancel: () => void
}

function RefundRequestForm({ fulfillmentId, onCancel }: RefundRequestFormProps) {
  const navigate = useNavigate()
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fieldId = `refund-reason-${fulfillmentId}`

  async function submit() {
    if (reason.trim() === '') {
      setError('请填写退款原因')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const refund = await requestRefund({ fulfillmentId, reason: reason.trim() })
      navigate(`/refunds/${encodeURIComponent(refund.refundNo)}`)
    } catch (err) {
      setError(refundErrorMessage(err))
      setSubmitting(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    void submit()
  }

  return (
    <form
      aria-label="退款申请表单"
      onSubmit={handleSubmit}
      className="mt-4 flex flex-col gap-3 border-t border-line/70 pt-4"
    >
      <FormField
        id={fieldId}
        label="退款原因"
        error={error}
        hint="最多 200 字，运费不在退款范围内"
      >
        {(inputProps) => (
          <textarea
            {...inputProps}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={200}
            rows={3}
            placeholder="说明退款原因，便于运营审核"
            className={fieldInputClassName(error !== null)}
          />
        )}
      </FormField>
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton type="submit" disabled={submitting}>
          {submitting ? '提交中…' : '提交申请'}
        </ActionButton>
        <ActionButton intent="secondary" onClick={onCancel} disabled={submitting}>
          取消
        </ActionButton>
      </div>
    </form>
  )
}

interface FulfillmentItemProps {
  readonly fulfillment: Fulfillment
  readonly signing: boolean
  readonly onSign: () => void
  readonly refundFormOpen: boolean
  readonly onOpenRefund: () => void
  readonly onCancelRefund: () => void
}

function FulfillmentItem({
  fulfillment,
  signing,
  onSign,
  refundFormOpen,
  onOpenRefund,
  onCancelRefund,
}: FulfillmentItemProps) {
  return (
    <li aria-label={`履约单 ${fulfillment.orderNo}`} className="border-b border-line py-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[15px] font-medium text-foreground">{fulfillment.orderNo}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <ProductKindMark kind={fulfillment.kind} />
            <span className="border border-line px-1.5 py-0.5 text-[12px] font-medium text-[#c4cac6]">
              {STATUS_LABEL[fulfillment.status]}
            </span>
            {fulfillment.signedAt && (
              <span className="text-[12px] text-muted">
                签收时间 {formatDateTime(fulfillment.signedAt)}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {fulfillment.kind === 'PHYSICAL' && fulfillment.status === 'SHIPPED' && (
            <ActionButton intent="secondary" disabled={signing} onClick={onSign}>
              {signing ? '签收中…' : '确认签收'}
            </ActionButton>
          )}
          {fulfillment.kind === 'PHYSICAL' && !refundFormOpen && (
            <ActionButton intent="secondary" onClick={onOpenRefund}>
              申请退款
            </ActionButton>
          )}
        </div>
      </div>

      <dl className="mt-4 grid gap-3 border-t border-line/70 pt-3 text-[13px] sm:grid-cols-2">
        <div>
          <dt className="text-[12px] text-muted">物流单号</dt>
          <dd className="mt-1 font-mono text-[#c4cac6]">
            {fulfillment.trackingNo ?? '暂无物流单号'}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] text-muted">发货时间</dt>
          <dd className="mt-1 text-[#c4cac6]">
            {fulfillment.shippedAt ? formatDateTime(fulfillment.shippedAt) : '—'}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-[12px] text-muted">收货信息</dt>
          <dd className="mt-1 text-[#c4cac6]">
            {fulfillment.address
              ? formatAddress(fulfillment.address)
              : fulfillment.kind === 'VIRTUAL'
                ? '虚拟道具，无需配送'
                : '收货信息缺失'}
          </dd>
        </div>
      </dl>

      {fulfillment.items && fulfillment.items.length > 0 && (
        <div className="mt-3 flex flex-col gap-1 text-[13px] text-[#c4cac6]">
          {fulfillment.items.map((item) => (
            <p key={item.skuId}>
              {item.productName} · {item.skuName} × {item.quantity}
            </p>
          ))}
        </div>
      )}

      {refundFormOpen && (
        <RefundRequestForm fulfillmentId={fulfillment.id} onCancel={onCancelRefund} />
      )}
    </li>
  )
}

export default function FulfillmentListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const status = parseStatus(searchParams.get('status'))
  const fulfillments = useResource(
    (signal) => getFulfillments({ status, signal }),
    [status],
  )
  const items = fulfillments.state.status === 'ready' ? fulfillments.state.data : []
  const [signingId, setSigningId] = useState<number | null>(null)
  const [signError, setSignError] = useState<string | null>(null)
  const [refundFormId, setRefundFormId] = useState<number | null>(null)

  async function handleSign(fulfillmentId: number) {
    if (signingId !== null) return
    setSigningId(fulfillmentId)
    setSignError(null)
    try {
      await signFulfillment(fulfillmentId)
      await fulfillments.reload()
    } catch (error) {
      setSignError(errorMessage(error, '签收失败，请稍后重试'))
    } finally {
      setSigningId(null)
    }
  }

  function selectStatus(next: FulfillmentStatus | undefined) {
    const params = new URLSearchParams(searchParams)
    if (next === undefined) params.delete('status')
    else params.set('status', next)
    setSearchParams(params)
  }

  return (
    <div>
      <SectionHeader
        as="h1"
        title="我的履约单"
        className="mb-6"
        right={
          items.length > 0 ? (
            <span className="text-[13px] font-medium tabular-nums text-[#c4cac6]">
              共 {items.length} 条
            </span>
          ) : null
        }
      />

      <div
        role="group"
        aria-label="履约状态筛选"
        className="mb-5 flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          aria-pressed={status === undefined}
          onClick={() => selectStatus(undefined)}
          className={cn(
            'rounded-[2px] border px-3 py-1 text-[13px] transition-colors',
            status === undefined
              ? 'border-accent bg-accent/[0.1] font-semibold text-accent'
              : 'border-line bg-ink-950 text-[#c4cac6] hover:border-[#3c4640] hover:text-foreground',
          )}
        >
          全部
        </button>
        {STATUS_OPTIONS.map((option) => {
          const active = status === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => selectStatus(option.value)}
              className={cn(
                'rounded-[2px] border px-3 py-1 text-[13px] transition-colors',
                active
                  ? 'border-accent bg-accent/[0.1] font-semibold text-accent'
                  : 'border-line bg-ink-950 text-[#c4cac6] hover:border-[#3c4640] hover:text-foreground',
              )}
            >
              {option.label}
            </button>
          )
        })}
      </div>

      {fulfillments.state.status === 'loading' && <PageState variant="loading" />}
      {fulfillments.state.status === 'error' && (
        <PageState
          variant="error"
          message={fulfillments.state.message}
          onRetry={fulfillments.reload}
        />
      )}
      {fulfillments.state.status === 'ready' && items.length === 0 && (
        <PageState variant="empty" />
      )}

      {signError !== null && (
        <p role="alert" className="mb-4 text-[13px] text-danger">
          {signError}
        </p>
      )}

      {items.length > 0 && (
        <ul aria-label="履约单列表" className="border-t border-line">
          {items.map((fulfillment) => (
            <FulfillmentItem
              key={fulfillment.id}
              fulfillment={fulfillment}
              signing={signingId === fulfillment.id}
              onSign={() => void handleSign(fulfillment.id)}
              refundFormOpen={refundFormId === fulfillment.id}
              onOpenRefund={() => setRefundFormId(fulfillment.id)}
              onCancelRefund={() => setRefundFormId(null)}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
