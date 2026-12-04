import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { useLocation } from 'react-router-dom'
import { renderWithDataRouter } from '@/test/dataRouter'
import { createHandlers } from '@/mocks/handlers'
import AnnouncementDetailPage from './AnnouncementDetailPage'
import AnnouncementListPage from './AnnouncementListPage'

const server = setupServer(...createHandlers())

const announcementUrls: string[] = []

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/announcements')) {
      announcementUrls.push(`${url.pathname}${url.search}`)
    }
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  announcementUrls.length = 0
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

function renderAnnouncements(initialEntry: string) {
  return renderWithDataRouter(
    [
      {
        path: '/announcements',
        element: (
          <>
            <AnnouncementListPage />
            <ProbeLocation />
          </>
        ),
      },
      { path: '/announcements/:announcementId', element: <AnnouncementDetailPage /> },
      { path: '/probe', element: <ProbeLocation /> },
    ],
    { initialEntries: [initialEntry] },
  )
}

describe('公告列表', () => {
  it('置顶公告排在最前，展示发布时间并链接到详情', async () => {
    renderAnnouncements('/announcements')

    await screen.findByRole('heading', { name: '公告' })
    const list = await screen.findByRole('list', { name: '公告列表' })
    const items = within(list).getAllByRole('listitem')

    expect(items[0]).toHaveTextContent('赛季 4 停服维护公告')
    expect(within(items[0]).getByText('置顶')).toBeInTheDocument()
    expect(within(items[0]).getByRole('link')).toHaveAttribute('href', '/announcements/1')
    expect(within(items[0]).getByText('2026-11-30 10:00')).toHaveAttribute(
      'dateTime',
      '2026-11-30T02:00:00.000Z',
    )
    expect(items[1]).toHaveTextContent('周末双倍经验开启')
  })

  it('分页写入 URL 并请求对应页', async () => {
    server.use(
      http.get('/api/announcements', ({ request }) => {
        const url = new URL(request.url, 'http://localhost:3000')
        const page = Number(url.searchParams.get('page') ?? '1')
        return HttpResponse.json({
          items: [
            {
              id: page === 2 ? 99 : 1,
              title: page === 2 ? '第二页公告' : '第一页公告',
              pinned: false,
              publishedAt: '2026-12-04T02:00:00.000Z',
            },
          ],
          page,
          size: 10,
          total: 12,
        })
      }),
    )

    renderAnnouncements('/announcements')
    await screen.findByRole('link', { name: /第一页公告/ })
    expect(announcementUrls.some((url) => url.includes('size=10'))).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: '下一页' }))

    await screen.findByRole('link', { name: /第二页公告/ })
    expect(screen.getByTestId('probe').textContent).toContain('page=2')
    expect(announcementUrls.some((url) => url.includes('page=2'))).toBe(true)
  })

  it('空列表展示空态', async () => {
    server.use(
      http.get('/api/announcements', () =>
        HttpResponse.json({ items: [], page: 1, size: 10, total: 0 }),
      ),
    )

    renderAnnouncements('/announcements')
    expect(await screen.findByText('暂时没有内容，稍后再来看看')).toBeInTheDocument()
  })

  it('接口失败展示错误文案，重试后重新请求', async () => {
    server.use(
      http.get('/api/announcements', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '公告拉取失败' }, { status: 500 }),
      ),
    )

    renderAnnouncements('/announcements')
    expect(await screen.findByText('公告拉取失败')).toBeInTheDocument()

    const before = announcementUrls.length
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(announcementUrls.length).toBeGreaterThan(before))
  })
})

describe('公告详情', () => {
  it('展示标题、置顶标记、发布时间、正文与返回列表入口', async () => {
    renderAnnouncements('/announcements/1')

    expect(
      await screen.findByRole('heading', { name: '赛季 4 停服维护公告' }),
    ).toBeInTheDocument()
    expect(screen.getByText('置顶')).toBeInTheDocument()
    expect(screen.getByText('2026-11-30 10:00')).toHaveAttribute(
      'dateTime',
      '2026-11-30T02:00:00.000Z',
    )
    expect(screen.getByText(/服务器将于 12 月 5 日 02:00 起停服维护/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /返回公告列表/ })).toHaveAttribute(
      'href',
      '/announcements',
    )
  })

  it('公告不存在时展示提示与返回入口', async () => {
    server.use(
      http.get('/api/announcements/:announcementId', () =>
        HttpResponse.json(
          { code: 'ANNOUNCEMENT_NOT_FOUND', message: '公告不存在' },
          { status: 404 },
        ),
      ),
    )

    renderAnnouncements('/announcements/404')
    expect(await screen.findByRole('heading', { name: '公告不存在' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /返回公告列表/ })).toHaveAttribute(
      'href',
      '/announcements',
    )
  })

  it('接口失败展示错误文案，重试后重新请求详情', async () => {
    server.use(
      http.get('/api/announcements/:announcementId', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '详情拉取失败' }, { status: 500 }),
      ),
    )

    renderAnnouncements('/announcements/1')
    expect(await screen.findByText('详情拉取失败')).toBeInTheDocument()

    const before = announcementUrls.length
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(announcementUrls.length).toBeGreaterThan(before))
  })
})
