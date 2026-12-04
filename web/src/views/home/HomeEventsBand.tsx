import { Link } from 'react-router-dom'
import { getEvents } from '@/api/content'
import { EventCover } from '@/components/content/EventCover'
import { ActionLink } from '@/components/common/ActionButton'
import { PageState } from '@/components/common/PageState'
import { useResource } from '@/hooks/useResource'
import { cn } from '@/lib/utils'
import { remainingLabel, statusLabel } from '@/views/content/eventTime'

export function HomeEventsBand() {
  const events = useResource(() => getEvents(), [])
  const items = events.state.status === 'ready' ? events.state.data.items : []

  return (
    <section
      aria-labelledby="home-events-title"
      className="col-span-2 flex min-h-0 flex-col border border-line bg-ink-900 max-[1080px]:col-span-1"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <h2
          id="home-events-title"
          className="m-0 text-[15px] font-semibold tracking-[0.02em] text-foreground"
        >
          运营活动
        </h2>
        <ActionLink to="/events" intent="link" className="text-[13px]">
          <span>全部活动</span>
          <span aria-hidden="true">→</span>
        </ActionLink>
      </div>

      <div className="min-h-0 flex-1">
        {events.state.status === 'loading' && <PageState variant="loading" />}
        {events.state.status === 'error' && (
          <PageState
            variant="error"
            message={events.state.message}
            onRetry={events.reload}
          />
        )}
        {events.state.status === 'ready' && items.length === 0 && <PageState variant="empty" />}
        {events.state.status === 'ready' && items.length > 0 && (
          <ul
            aria-label="运营活动"
            className="flex h-full items-stretch gap-3 overflow-x-auto px-4 py-3"
          >
            {items.map((event) => (
              <li key={event.id} className="flex-none">
                <Link
                  to={`/events/${event.id}`}
                  className="group flex h-full w-[268px] items-center gap-3 border border-line bg-ink-950/60 px-3 py-2.5 transition-colors hover:border-line-2"
                >
                  <EventCover
                    title={event.title}
                    coverUrl={event.coverUrl}
                    className="h-[76px] w-[104px] shrink-0 border-b-0"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'border px-1 py-0.5 text-[12px] font-medium leading-4',
                          event.ongoing
                            ? 'border-accent/60 text-accent'
                            : 'border-line-2 text-muted',
                        )}
                      >
                        {statusLabel(event.ongoing)}
                      </span>
                      {event.ongoing && (
                        <span className="text-[12px] tabular-nums text-muted">
                          {remainingLabel(event)}
                        </span>
                      )}
                    </span>
                    <span className="mt-2 line-clamp-2 text-[14px] font-medium leading-5 text-foreground transition-colors group-hover:text-accent">
                      {event.title}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
