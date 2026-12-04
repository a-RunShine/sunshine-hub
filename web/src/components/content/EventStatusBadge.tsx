import type { EventSummary } from '@/api/content'
import { cn } from '@/lib/utils'
import { remainingLabel, statusLabel } from '@/views/content/eventTime'

interface EventStatusBadgeProps {
  readonly event: Pick<EventSummary, 'ongoing' | 'endAt' | 'serverTime'>
}

export function EventStatusBadge({ event }: EventStatusBadgeProps) {
  return (
    <>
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
    </>
  )
}
