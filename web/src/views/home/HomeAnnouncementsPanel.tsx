import { Link } from 'react-router-dom'
import { getAllAnnouncements } from '@/api/content'
import { ActionLink } from '@/components/common/ActionButton'
import { PageState } from '@/components/common/PageState'
import { useResource } from '@/hooks/useResource'
import { formatDateTime } from '@/lib/format'
import { sortAnnouncements } from '@/views/content/announcementOrder'

const ANNOUNCEMENT_COUNT = 6

export function HomeAnnouncementsPanel() {
  const announcements = useResource((signal) => getAllAnnouncements(signal), [])
  const items =
    announcements.state.status === 'ready'
      ? sortAnnouncements(announcements.state.data).slice(0, ANNOUNCEMENT_COUNT)
      : []

  return (
    <aside
      aria-labelledby="home-announcements-title"
      className="flex min-h-[460px] flex-col border border-line bg-ink-900"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
        <h2
          id="home-announcements-title"
          className="m-0 text-[15px] font-semibold tracking-[0.02em] text-foreground"
        >
          公告
        </h2>
        <span className="text-[12px] tabular-nums text-muted">
          {items.length > 0 ? `最新 ${items.length} 条` : ''}
        </span>
      </div>

      <div className="flex-1">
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
        {announcements.state.status === 'ready' && items.length > 0 && (
          <ul className="divide-y divide-line">
            {items.map((announcement) => (
              <li key={announcement.id}>
                <Link
                  to={`/announcements/${announcement.id}`}
                  className="group flex flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-ink-800/60"
                >
                  <span className="flex items-start gap-2">
                    {announcement.pinned && (
                      <span className="mt-0.5 shrink-0 border border-accent/60 px-1 py-0.5 text-[12px] font-medium leading-4 text-accent">
                        置顶
                      </span>
                    )}
                    <span className="line-clamp-2 text-[13px] font-medium leading-5 text-foreground transition-colors group-hover:text-accent">
                      {announcement.title}
                    </span>
                  </span>
                  <time
                    dateTime={announcement.publishedAt}
                    className="text-[12px] tabular-nums text-muted"
                  >
                    {formatDateTime(announcement.publishedAt)}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="border-t border-line px-4 py-3">
        <ActionLink to="/announcements" intent="link" className="text-[13px]">
          <span>全部公告</span>
          <span aria-hidden="true">→</span>
        </ActionLink>
      </div>
    </aside>
  )
}
