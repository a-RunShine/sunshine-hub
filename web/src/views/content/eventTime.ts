import type { EventSummary } from '@/api/content'

const DAY_MS = 86_400_000

export function remainingDays(endAt: string, serverTime: string): number {
  const end = Date.parse(endAt)
  const server = Date.parse(serverTime)
  if (!Number.isFinite(end) || !Number.isFinite(server)) return 0
  return Math.max(0, Math.ceil((end - server) / DAY_MS))
}

export function statusLabel(ongoing: boolean): string {
  return ongoing ? '进行中' : '已结束'
}

export function remainingLabel(
  event: Pick<EventSummary, 'endAt' | 'ongoing' | 'serverTime'>,
): string {
  if (!event.ongoing) return '已结束'
  const days = remainingDays(event.endAt, event.serverTime)
  return days <= 0 ? '今天结束' : `剩余 ${days} 天`
}
