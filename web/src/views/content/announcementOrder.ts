import type { AnnouncementSummary } from '@/api/content'

export function sortAnnouncements(
  items: readonly AnnouncementSummary[],
): AnnouncementSummary[] {
  return [...items].sort(
    (a, b) =>
      Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt),
  )
}
