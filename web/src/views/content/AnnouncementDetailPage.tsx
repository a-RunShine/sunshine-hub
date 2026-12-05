import { useParams } from 'react-router-dom'
import { getAnnouncementDetail } from '@/api/content'
import { ActionLink } from '@/components/common/ActionButton'
import { ContentNotFound } from '@/components/common/ContentNotFound'
import { PageState } from '@/components/common/PageState'
import { useResource } from '@/hooks/useResource'
import { formatDateTime } from '@/lib/format'

export default function AnnouncementDetailPage() {
  const { announcementId = '' } = useParams<{ announcementId: string }>()
  const { state, reload } = useResource(
    () => getAnnouncementDetail(announcementId),
    [announcementId],
    { notFoundCode: 'ANNOUNCEMENT_NOT_FOUND' },
  )

  if (state.status === 'loading') {
    return <PageState variant="loading" />
  }

  if (state.status === 'not-found') {
    return (
      <ContentNotFound
        title="公告不存在"
        message="这条公告可能已经下线，或链接有误。"
        backTo="/announcements"
        backLabel="返回公告列表"
      />
    )
  }

  if (state.status === 'error') {
    return <PageState variant="error" message={state.message} onRetry={reload} />
  }

  const announcement = state.data

  return (
    <article className="mx-auto max-w-[760px]">
      <ActionLink to="/announcements" intent="link" className="mb-8 text-[13px]">
        <span aria-hidden="true">←</span>
        <span>返回公告列表</span>
      </ActionLink>

      <header className="border-b border-line pb-6">
        <div className="flex flex-wrap items-center gap-3">
          {announcement.pinned && (
            <span className="border border-accent/60 px-1.5 py-0.5 text-[12px] font-medium text-accent">
              置顶
            </span>
          )}
          <time
            dateTime={announcement.publishedAt}
            className="text-[12px] tabular-nums text-muted"
          >
            {formatDateTime(announcement.publishedAt)}
          </time>
        </div>
        <h1 className="mt-3 text-[28px] font-bold leading-[1.25] tracking-[-0.015em] text-foreground max-[860px]:text-[23px]">
          {announcement.title}
        </h1>
      </header>

      <div className="mt-7 whitespace-pre-line text-[15px] leading-7 text-[#c4cac6]">
        {announcement.body}
      </div>
    </article>
  )
}
