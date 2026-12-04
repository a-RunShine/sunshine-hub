import { Link, useSearchParams } from 'react-router-dom'
import { getAnnouncements } from '@/api/content'
import { ActionButton } from '@/components/common/ActionButton'
import { PageState } from '@/components/common/PageState'
import { SectionHeader } from '@/components/common/SectionHeader'
import { useResource } from '@/hooks/useResource'
import { formatDateTime } from '@/lib/format'

const PAGE_SIZE = 10

function parsePage(value: string | null): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1
}

export default function AnnouncementListPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const page = parsePage(searchParams.get('page'))
  const announcements = useResource(
    () => getAnnouncements({ page, size: PAGE_SIZE }),
    [page],
  )

  const pageData = announcements.state.status === 'ready' ? announcements.state.data : null
  const totalPages = pageData ? Math.max(1, Math.ceil(pageData.total / pageData.size)) : 1

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(searchParams)
    if (nextPage <= 1) next.delete('page')
    else next.set('page', String(nextPage))
    setSearchParams(next)
  }

  return (
    <div>
      <SectionHeader
        as="h1"
        title="公告"
        titleId="announcements-title"
        className="mb-6"
        right={
          pageData ? (
            <span className="text-[13px] font-medium tabular-nums text-[#c4cac6]">
              共 {pageData.total} 条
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
      {pageData && pageData.items.length === 0 && <PageState variant="empty" />}

      {pageData && pageData.items.length > 0 && (
        <>
          <ul aria-label="公告列表" className="border-t border-line">
            {pageData.items.map((announcement) => (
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

          {pageData.total > pageData.size && (
            <nav
              aria-label="公告分页"
              className="mt-8 flex items-center justify-center gap-4 border-t border-line pt-6"
            >
              <ActionButton
                intent="secondary"
                disabled={page <= 1}
                onClick={() => goToPage(page - 1)}
              >
                上一页
              </ActionButton>
              <span className="font-mono text-[13px] tabular-nums text-muted">
                第 {page} / {totalPages} 页
              </span>
              <ActionButton
                intent="secondary"
                disabled={page >= totalPages}
                onClick={() => goToPage(page + 1)}
              >
                下一页
              </ActionButton>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
