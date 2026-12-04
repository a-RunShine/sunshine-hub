import { useParams } from 'react-router-dom'
import { getEventDetail } from '@/api/content'
import { EventCover } from '@/components/content/EventCover'
import { ActionLink } from '@/components/common/ActionButton'
import { PageState } from '@/components/common/PageState'
import { formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { remainingLabel, statusLabel } from './eventTime'
import { useContentDetail } from './useContentDetail'

export default function EventDetailPage() {
  const { eventId = '' } = useParams<{ eventId: string }>()
  const { state, reload } = useContentDetail(
    () => getEventDetail(eventId),
    'EVENT_NOT_FOUND',
    [eventId],
  )

  if (state.status === 'loading') {
    return <PageState variant="loading" />
  }

  if (state.status === 'not-found') {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <h1 className="text-[22px] font-semibold text-foreground">活动不存在</h1>
        <p className="text-[13px] text-muted">这个活动可能已经下线，或链接有误。</p>
        <ActionLink to="/events" intent="link">
          返回活动列表
        </ActionLink>
      </div>
    )
  }

  if (state.status === 'error') {
    return <PageState variant="error" message={state.message} onRetry={reload} />
  }

  const event = state.data

  return (
    <article className="mx-auto max-w-[860px]">
      <ActionLink to="/events" intent="link" className="mb-8 text-[13px]">
        <span aria-hidden="true">←</span>
        <span>返回活动列表</span>
      </ActionLink>

      <EventCover title={event.title} coverUrl={event.coverUrl} className="h-[280px]" />

      <header className="mt-7">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={cn(
              'border px-1.5 py-0.5 text-[12px] font-medium',
              event.ongoing ? 'border-accent/60 text-accent' : 'border-line-2 text-muted',
            )}
          >
            {statusLabel(event.ongoing)}
          </span>
          {event.ongoing && (
            <span className="text-[12px] tabular-nums text-[#c4cac6]">{remainingLabel(event)}</span>
          )}
          <span className="text-[12px] tabular-nums text-muted">
            {formatDateTime(event.startAt)} 至 {formatDateTime(event.endAt)}
          </span>
        </div>
        <h1 className="mt-3 text-[28px] font-bold leading-[1.25] tracking-[-0.015em] text-foreground max-[860px]:text-[23px]">
          {event.title}
        </h1>
      </header>

      <div className="mt-6 whitespace-pre-line border-t border-line pt-6 text-[15px] leading-7 text-[#c4cac6]">
        {event.body}
      </div>

      {event.campaignId !== null && event.campaignId !== undefined && (
        <div className="mt-8 border-t border-line pt-6">
          <ActionLink to={`/campaigns/${event.campaignId}`} intent="primary">
            <span>立即前往</span>
            <span aria-hidden="true">→</span>
          </ActionLink>
        </div>
      )}
    </article>
  )
}
