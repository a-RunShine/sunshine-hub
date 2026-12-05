import { Link } from 'react-router-dom'
import { getAllAnnouncements } from '@/api/content'
import { PageState } from '@/components/common/PageState'
import { PaginationNav } from '@/components/common/PaginationNav'
import { SectionHeader } from '@/components/common/SectionHeader'
import { usePageParam } from '@/hooks/usePageParam'
import { useResource } from '@/hooks/useResource'
import { formatDateTime } from '@/lib/format'
import { sortAnnouncements } from './announcementOrder'

const PAGE_SIZE = 10

export default function AnnouncementListPage() {
  const { page, goToPage } = usePageParam()
  const announcements = useResource((signal) => getAllAnnouncements(signal), [])

  const allItems = announcements.state.status === 'ready' ? announcements.state.data : []
  const items = sortAnnouncements(allItems)
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  const visibleItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div>
      <SectionHeader
        as="h1"
        title="公告"
        titleId="announcements-title"
        className="mb-6"
        right={
          items.length > 0 ? (
            <span className="text-[13px] font-medium tabular-nums text-[#c4cac6]">
              共 {items.length} 条
            </span>
          ) : null
        }
      />

      {announcements.state.status === 'loading' && <PageState variant="loading" />}
      {announcements.state.status === 'error' && (
        <PageState
          variant="error"
          message={announcements.state.message}
          onRetry={announcements.reload}
        />
      )}
      {announcements.state.status === 'ready' && items.length === 0 && (
        <PageState variant="empty" />
      )}

      {visibleItems.length > 0 && (
        <>
          <ul aria-label="公告列表" className="border-t border-line">
            {visibleItems.map((announcement) => (
              <li key={announcement.id} className="border-b border-line">
                <Link
                  to={`/announcements/${announcement.id}`}
                  className="group flex items-start justify-between gap-5 py-4 transition-colors hover:bg-ink-900/60"
                >
                  <span className="flex min-w-0 items-start gap-2.5">
                    {announcement.pinned && (
                      <span className="mt-0.5 shrink-0 border border-accent/60 px-1.5 py-0.5 text-[12px] font-medium text-accent">
                        置顶
                      </span>
                    )}
                    <span className="text-[15px] font-medium leading-6 text-foreground transition-colors group-hover:text-accent">
                      {announcement.title}
                    </span>
                  </span>
                  <time
                    dateTime={announcement.publishedAt}
                    className="shrink-0 pt-0.5 text-[12px] tabular-nums text-muted"
                  >
                    {formatDateTime(announcement.publishedAt)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>

          {items.length > PAGE_SIZE && (
            <PaginationNav
              page={page}
              totalPages={totalPages}
              onPageChange={goToPage}
              ariaLabel="公告分页"
            />
          )}
        </>
      )}
    </div>
  )
}
