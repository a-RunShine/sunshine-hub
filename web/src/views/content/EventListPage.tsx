import { Link } from 'react-router-dom'
import { getEvents } from '@/api/content'
import { EventCover } from '@/components/content/EventCover'
import { EventStatusBadge } from '@/components/content/EventStatusBadge'
import { PageState } from '@/components/common/PageState'
import { PaginationNav } from '@/components/common/PaginationNav'
import { SectionHeader } from '@/components/common/SectionHeader'
import { usePageParam } from '@/hooks/usePageParam'
import { useResource } from '@/hooks/useResource'
import { formatDateTime } from '@/lib/format'

const PAGE_SIZE = 6

export default function EventListPage() {
  const { page, goToPage } = usePageParam()
  const events = useResource(() => getEvents(), [])

  const items = events.state.status === 'ready' ? events.state.data.items : []
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const visibleItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div>
      <SectionHeader
        as="h1"
        title="运营活动"
        titleId="events-title"
        className="mb-6"
        right={
          items.length > 0 ? (
            <span className="text-[13px] font-medium tabular-nums text-[#c4cac6]">
              共 {items.length} 个活动
            </span>
          ) : null
        }
      />

      {events.state.status === 'loading' && <PageState variant="loading" />}
      {events.state.status === 'error' && (
        <PageState variant="error" message={events.state.message} onRetry={events.reload} />
      )}
      {events.state.status === 'ready' && items.length === 0 && <PageState variant="empty" />}

      {visibleItems.length > 0 && (
        <ul aria-label="运营活动列表" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((event) => (
            <li key={event.id} className="min-w-0">
              <Link to={`/events/${event.id}`} className="group block h-full">
                <article className="flex h-full flex-col border border-line bg-ink-900 transition-colors group-hover:border-line-2">
                  <EventCover title={event.title} coverUrl={event.coverUrl} className="h-[156px]" />
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <EventStatusBadge event={event} />
                    </div>
                    <h2 className="mt-3 text-[17px] font-semibold leading-6 text-foreground transition-colors group-hover:text-accent">
                      {event.title}
                    </h2>
                    <p className="mt-auto pt-3 text-[12px] tabular-nums text-muted">
                      {formatDateTime(event.startAt)} 至 {formatDateTime(event.endAt)}
                    </p>
                  </div>
                </article>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {items.length > PAGE_SIZE && (
        <PaginationNav
          page={page}
          totalPages={totalPages}
          onPageChange={goToPage}
          ariaLabel="活动分页"
        />
      )}
    </div>
  )
}
