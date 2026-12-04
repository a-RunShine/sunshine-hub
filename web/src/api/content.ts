import { client } from './client'
import { fetchAllPages } from '@/lib/fetchAllPages'
import type { components, paths } from '@/types/api'

export type AnnouncementSummary = components['schemas']['AnnouncementSummary']
export type Announcement = components['schemas']['Announcement']
export type EventSummary = components['schemas']['EventSummary']
export type Event = components['schemas']['Event']

export type AnnouncementPage =
  paths['/announcements']['get']['responses']['200']['content']['application/json']
export type EventsResponse =
  paths['/events']['get']['responses']['200']['content']['application/json']

export interface AnnouncementQueryParams {
  readonly page?: number
  readonly size?: number
  readonly signal?: AbortSignal
}

export async function getAnnouncements(
  params: AnnouncementQueryParams = {},
): Promise<AnnouncementPage> {
  const query: Record<string, number> = {}
  if (params.page !== undefined) query.page = params.page
  if (params.size !== undefined) query.size = params.size

  const { data } = await client.get<AnnouncementPage>('/announcements', {
    params: query,
    signal: params.signal,
  })
  return data
}

export async function getAllAnnouncements(signal?: AbortSignal): Promise<AnnouncementSummary[]> {
  return fetchAllPages(
    (page, size, pageSignal) => getAnnouncements({ page, size, signal: pageSignal }),
    signal,
  )
}

export async function getAnnouncementDetail(announcementId: string): Promise<Announcement> {
  const { data } = await client.get<Announcement>(
    `/announcements/${encodeURIComponent(announcementId)}`,
  )
  return data
}

export async function getEvents(): Promise<EventsResponse> {
  const { data } = await client.get<EventsResponse>('/events')
  return data
}

export async function getEventDetail(eventId: string): Promise<Event> {
  const { data } = await client.get<Event>(`/events/${encodeURIComponent(eventId)}`)
  return data
}
