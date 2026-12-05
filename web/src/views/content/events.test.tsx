import { fireEvent, screen, waitFor } from '@testing-library/react'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { useLocation } from 'react-router-dom'
import { renderWithDataRouter } from '@/test/dataRouter'
import { createHandlers } from '@/mocks/handlers'
import EventDetailPage from './EventDetailPage'
import EventListPage from './EventListPage'

const server = setupServer(...createHandlers())

const eventUrls: string[] = []

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/events')) eventUrls.push(url.pathname)
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  eventUrls.length = 0
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

function ProbeLocation() {
  const location = useLocation()
  return <div data-testid="probe">{`${location.pathname}${location.search}`}</div>
}

function renderEvents(initialEntry: string) {
  return renderWithDataRouter(
    [
      {
        path: '/events',
        element: (
          <>
            <EventListPage />
            <ProbeLocation />
          </>
        ),
      },
      { path: '/events/:eventId', element: <EventDetailPage /> },
      { path: '/campaigns/:campaignId', element: <ProbeLocation /> },
    ],
    { initialEntries: [initialEntry] },
  )
}

function eventItem(index: number) {
  return {
    id: index,
    title: `活动${index}`,
    coverUrl: '',
    startAt: '2026-12-01T00:00:00.000Z',
    endAt: '2026-12-10T00:00:00.000Z',
    ongoing: true,
    serverTime: '2026-12-04T00:00:00.000Z',
  }
}

describe('运营活动列表', () => {
  it('展示封面兜底、进行中与已结束状态，并链接到活动详情', async () => {
    renderEvents('/events')

    await screen.findByRole('heading', { name: '运营活动' })
    expect(screen.getByRole('link', { name: /暗夜猎手 折扣周/ })).toHaveAttribute(
      'href',
      '/events/2',
    )
    expect(screen.getByRole('link', { name: /冬季行动 双倍经验/ })).toHaveAttribute(
      'href',
      '/events/1',
    )
    expect(screen.getAllByText('进行中').length).toBeGreaterThanOrEqual(3)
    expect(screen.getAllByText('已结束').length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByAltText('破晓之环 手办首发')).not.toBeInTheDocument()
  })

  it('剩余天数按响应 serverTime 与 endAt 的差值计算', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({
          items: [
            {
              id: 9,
              title: '倒计时活动',
              startAt: '2026-12-01T00:00:00.000Z',
              endAt: '2026-12-07T12:00:00.000Z',
              ongoing: true,
              serverTime: '2026-12-04T00:00:00.000Z',
            },
          ],
        }),
      ),
    )

    renderEvents('/events')
    expect(await screen.findByText('剩余 4 天')).toBeInTheDocument()
  })

  it('客户端分页切换页签并把页码写入 URL', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({
          items: Array.from({ length: 8 }, (_, index) => eventItem(index + 1)),
        }),
      ),
    )

    renderEvents('/events')
    await screen.findByRole('link', { name: /活动1/ })
    expect(screen.getByText('共 8 个活动')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /活动6/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /活动7/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '下一页' }))

    await screen.findByRole('link', { name: /活动7/ })
    expect(screen.queryByRole('link', { name: /活动1/ })).not.toBeInTheDocument()
    expect(screen.getByTestId('probe').textContent).toContain('page=2')
  })

  it('空列表展示空态', async () => {
    server.use(http.get('/api/events', () => HttpResponse.json({ items: [] })))

    renderEvents('/events')
    expect(await screen.findByText('暂时没有内容，稍后再来看看')).toBeInTheDocument()
  })

  it('接口失败展示错误文案，重试后重新请求', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '活动拉取失败' }, { status: 500 }),
      ),
    )

    renderEvents('/events')
    expect(await screen.findByText('活动拉取失败')).toBeInTheDocument()

    const before = eventUrls.length
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(eventUrls.length).toBeGreaterThan(before))
  })
})

describe('运营活动详情', () => {
  it('campaignId 非空时展示单向「立即前往」入口', async () => {
    renderEvents('/events/2')

    expect(await screen.findByRole('heading', { name: '暗夜猎手 折扣周' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /立即前往/ })).toHaveAttribute(
      'href',
      '/campaigns/2',
    )
    expect(screen.getByText('进行中')).toBeInTheDocument()
    expect(screen.getByText(/剩余 \d+ 天/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /返回活动列表/ })).toHaveAttribute('href', '/events')
  })

  it('campaignId 为空时不展示「立即前往」', async () => {
    renderEvents('/events/1')

    expect(await screen.findByRole('heading', { name: '冬季行动 双倍经验' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /立即前往/ })).not.toBeInTheDocument()
  })

  it('已结束活动展示已结束状态', async () => {
    renderEvents('/events/4')

    expect(await screen.findByRole('heading', { name: '赛季末冲分赛' })).toBeInTheDocument()
    expect(screen.getByText('已结束')).toBeInTheDocument()
    expect(screen.queryByText(/剩余 \d+ 天/)).not.toBeInTheDocument()
  })

  it('活动不存在时展示提示与返回入口', async () => {
    server.use(
      http.get('/api/events/:eventId', () =>
        HttpResponse.json({ code: 'EVENT_NOT_FOUND', message: '活动不存在' }, { status: 404 }),
      ),
    )

    renderEvents('/events/404')
    expect(await screen.findByRole('heading', { name: '活动不存在' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /返回活动列表/ })).toHaveAttribute('href', '/events')
  })
})
