import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import { now } from './clock'
import { jsonError } from './http'
import { initialAnnouncements, initialEvents } from './seeds/content'
import type { EventSeed } from './seeds/content'
import type { Announcement, AnnouncementSummary, Event, EventSummary } from './types'

const toAnnouncementSummary = (announcement: Announcement): AnnouncementSummary => ({
  id: announcement.id,
  title: announcement.title,
  pinned: announcement.pinned,
  publishedAt: announcement.publishedAt,
})

const sortedAnnouncements = () =>
  [...initialAnnouncements].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt),
  )

const sortedEvents = () =>
  [...initialEvents].sort((a, b) => b.startAt.localeCompare(a.startAt))

const toEventSummary = (event: EventSeed): EventSummary => ({
  id: event.id,
  title: event.title,
  coverUrl: event.coverUrl,
  startAt: event.startAt,
  endAt: event.endAt,
  ongoing: event.ongoing,
  serverTime: now(),
})

const toEvent = (event: EventSeed): Event => ({
  ...event,
  serverTime: now(),
})

export function contentHandlers(): HttpHandler[] {
  return [
    http.get('/api/announcements', ({ request }) => {
      const url = new URL(request.url, 'http://localhost:3000')
      const pageRaw = Number(url.searchParams.get('page') ?? '1')
      const sizeRaw = Number(url.searchParams.get('size') ?? '20')
      const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1
      const size = Number.isInteger(sizeRaw) && sizeRaw >= 1 ? sizeRaw : 20
      const sorted = sortedAnnouncements()
      const start = (page - 1) * size
      return HttpResponse.json({
        items: sorted.slice(start, start + size).map(toAnnouncementSummary),
        page,
        size,
        total: sorted.length,
      })
    }),

    http.get('/api/announcements/:announcementId', ({ params }) => {
      const announcement = initialAnnouncements.find(
        (item) => item.id === Number(params.announcementId),
      )
      if (!announcement) {
        return jsonError(404, 'ANNOUNCEMENT_NOT_FOUND', '公告不存在')
      }
      return HttpResponse.json(announcement)
    }),

    http.get('/api/events', () => {
      return HttpResponse.json({ items: sortedEvents().map(toEventSummary) })
    }),

    http.get('/api/events/:eventId', ({ params }) => {
      const event = initialEvents.find((item) => item.id === Number(params.eventId))
      if (!event) {
        return jsonError(404, 'EVENT_NOT_FOUND', '活动不存在')
      }
      return HttpResponse.json(toEvent(event))
    }),
  ]
}
