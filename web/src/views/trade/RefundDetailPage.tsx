import { useParams } from 'react-router-dom'
import { getRefund, type RefundStatus } from '@/api/refunds'
import { ActionLink } from '@/components/common/ActionButton'
import { ContentNotFound } from '@/components/common/ContentNotFound'
import { PageState } from '@/components/common/PageState'
import { SectionHeader } from '@/components/common/SectionHeader'
import { formatPrice } from '@/components/Price'
import { useResource } from '@/hooks/useResource'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'

const STATUS_LABEL: Record<RefundStatus, string> = {
  REQUESTED: '待审核',
  APPROVED: '已同意',
  REFUNDED: '已退款',
  REJECTED: '已驳回',
}

const STATUS_TONE: Record<RefundStatus, string> = {
  REQUESTED: 'text-accent',
  APPROVED: 'text-foreground',
  REFUNDED: 'text-[#c4cac6]',
  REJECTED: 'text-danger',
}

interface TimeFieldProps {
  readonly label: string
  readonly value: string
}

function TimeField({ label, value }: TimeFieldProps) {
  return (
    <div>
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className="mt-1 text-[#c4cac6]">
        <time dateTime={value} className="tabular-nums">
          {formatDateTime(value)}
        </time>
      </dd>
    </div>
  )
}

export default function RefundDetailPage() {
  const { refundNo = '' } = useParams<{ refundNo: string }>()
  const { state, reload } = useResource(() => getRefund(refundNo), [refundNo], {
    notFoundCode: 'REFUND_NOT_FOUND',
  })

  if (state.status === 'loading') {
    return <PageState variant="loading" />
  }

  if (state.status === 'not-found') {
    return (
      <ContentNotFound
        title="退款单不存在"
        message="这张退款单可能不存在，或链接有误。"
        backTo="/fulfillments"
        backLabel="返回履约单"
      />
    )
  }

  if (state.status === 'error') {
    return <PageState variant="error" message={state.message} onRetry={reload} />
  }

  const refund = state.data

  return (
    <article className="mx-auto max-w-[760px]">
      <ActionLink to="/fulfillments" intent="link" className="mb-8 text-[13px]">
        <span aria-hidden="true">←</span>
        <span>返回履约单</span>
      </ActionLink>

      <SectionHeader as="h1" title="退款详情" className="mb-6" />

      <dl className="grid gap-x-6 gap-y-4 border-b border-line pb-5 sm:grid-cols-2">
        <div>
          <dt className="text-[12px] text-muted">退款单号</dt>
          <dd className="mt-1 font-mono text-[15px] text-foreground">{refund.refundNo}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-muted">退款状态</dt>
          <dd className={cn('mt-1 text-[15px] font-semibold', STATUS_TONE[refund.status])}>
            {STATUS_LABEL[refund.status]}
          </dd>
        </div>
        <div>
          <dt className="text-[12px] text-muted">退款金额</dt>
          <dd className="mt-1 text-[22px] font-bold tabular-nums text-foreground">
            {formatPrice(refund.amount)}
          </dd>
        </div>
        <TimeField label="申请时间" value={refund.createdAt} />
        {refund.approvedAt && <TimeField label="同意时间" value={refund.approvedAt} />}
        {refund.receivedAt && <TimeField label="收到退货时间" value={refund.receivedAt} />}
        {refund.refundedAt && <TimeField label="退款时间" value={refund.refundedAt} />}
      </dl>

      <p className="mt-3 text-[12px] text-muted">退款金额仅含商品金额，运费不退。</p>

      {refund.reason && (
        <section className="mt-6 border-t border-line pt-4">
          <h2 className="text-[13px] font-semibold text-foreground">申请原因</h2>
          <p className="mt-2 whitespace-pre-line text-[14px] leading-6 text-[#c4cac6]">
            {refund.reason}
          </p>
        </section>
      )}

      {refund.status === 'REJECTED' && (
        <section
          role="alert"
          className="mt-6 border border-danger/40 bg-danger/[0.06] px-4 py-3"
        >
          <h2 className="text-[13px] font-semibold text-danger">驳回原因</h2>
          <p className="mt-1.5 text-[14px] leading-6 text-[#c4cac6]">
            {refund.rejectReason ?? '运营未填写驳回原因'}
          </p>
        </section>
      )}

      {refund.status === 'REFUNDED' && (
        <p role="status" className="mt-6 border border-line px-4 py-3 text-[14px] text-foreground">
          退款完成
        </p>
      )}
    </article>
  )
}
