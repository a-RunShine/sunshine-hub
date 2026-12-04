import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { useLocation } from 'react-router-dom'
import { renderWithDataRouter } from '@/test/dataRouter'
import { createHandlers } from '@/mocks/handlers'
import HomePage from './HomePage'

const server = setupServer(...createHandlers())

const productUrls: string[] = []
const upcomingUrls: string[] = []
const announcementUrls: string[] = []
const eventUrls: string[] = []

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname === '/api/products') productUrls.push(url.search)
    if (url.pathname === '/api/campaigns/upcoming') upcomingUrls.push(request.method)
    if (url.pathname === '/api/announcements') announcementUrls.push(url.search)
    if (url.pathname === '/api/events') eventUrls.push(request.method)
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  productUrls.length = 0
  upcomingUrls.length = 0
  announcementUrls.length = 0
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
  return <div data-testid="probe">{location.pathname}</div>
}

function renderHome() {
  return renderWithDataRouter([
    { path: '/', element: <HomePage /> },
    { path: '/virtual', element: <ProbeLocation /> },
    { path: '/products', element: <ProbeLocation /> },
    { path: '/products/:productId', element: <ProbeLocation /> },
    { path: '/campaigns/:campaignId', element: <ProbeLocation /> },
    { path: '/announcements', element: <ProbeLocation /> },
    { path: '/announcements/:announcementId', element: <ProbeLocation /> },
    { path: '/events', element: <ProbeLocation /> },
    { path: '/events/:eventId', element: <ProbeLocation /> },
  ])
}

const TWO_UPCOMING = {
  serverTime: new Date().toISOString(),
  items: [
    {
      id: 1,
      name: '暗夜猎手 首发',
      type: 'FLASH' as const,
      productId: 1,
      productName: '暗夜猎手 限定皮肤',
      startAt: new Date(Date.now() + 3600_000).toISOString(),
      coverUrl: '/assets/rifle-trim.png',
    },
    {
      id: 2,
      name: '破晓之环 返场',
      type: 'NORMAL' as const,
      productId: 2,
      productName: '破晓之环 典藏手办',
      startAt: new Date(Date.now() + 7200_000).toISOString(),
      coverUrl: '',
    },
  ],
}

describe('S1 首页渲染与数据映射', () => {
  it('首屏抢购海报、中文倒计时与第二屏 5 件手风琴展柜来自接口响应', async () => {
    renderHome()

    await screen.findByRole('heading', { name: '幽影长弓 磁轨狙击' })

    expect(screen.getByRole('heading', { name: '暗夜猎手 首发' })).toBeInTheDocument()
    const timer = screen.getByRole('timer', { name: '距离开售倒计时' })
    expect(within(timer).getByText('时')).toBeInTheDocument()
    expect(within(timer).getByText('分')).toBeInTheDocument()
    expect(within(timer).getByText('秒')).toBeInTheDocument()
    expect(screen.queryByText('HOURS')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /查看场次/ })).toHaveAttribute('href', '/campaigns/1')
    expect(screen.getByText(/开售/)).toBeInTheDocument()

    expect(screen.getByRole('heading', { name: '精选军需' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /查看全部/ })).toHaveAttribute('href', '/virtual')
    expect(productUrls.some((q) => q.includes('size=5'))).toBe(true)

    for (const name of [
      '幽影长弓 磁轨狙击',
      '疾风行动 战术冲锋枪',
      '暗夜猎手 限定皮肤',
      '破晓之环 典藏手办',
      '赛季队服',
    ]) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
    expect(screen.getAllByText('¥168').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('¥88').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('¥128').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('¥599').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('¥199').length).toBeGreaterThanOrEqual(1)
  })

  it('多场未开售时在第二屏下方渲染其余场次卡并指向 /campaigns/:id', async () => {
    server.use(http.get('/api/campaigns/upcoming', () => HttpResponse.json(TWO_UPCOMING)))
    renderHome()

    await screen.findByText('破晓之环 返场')
    const campaignCard = screen.getByText('破晓之环 返场').closest('a')
    expect(campaignCard).toHaveAttribute('href', '/campaigns/2')
  })
})

describe('S2 手风琴切换与页面跳转', () => {
  it('默认展开第一项，点击或键盘方向键可切换展开项，点查看详情进 /products/:id', async () => {
    renderHome()
    await screen.findByRole('heading', { name: '幽影长弓 磁轨狙击' })

    const slice1 = screen.getByRole('heading', { name: '幽影长弓 磁轨狙击' }).closest('article')!
    const slice2 = screen.getByRole('heading', { name: '疾风行动 战术冲锋枪' }).closest('article')!
    expect(slice1).toHaveAttribute('aria-expanded', 'true')
    expect(slice2).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(slice2)
    expect(slice2).toHaveAttribute('aria-expanded', 'true')
    expect(slice1).toHaveAttribute('aria-expanded', 'false')

    fireEvent.keyDown(slice2, { key: 'ArrowRight' })
    const slice3 = screen.getByRole('heading', { name: '暗夜猎手 限定皮肤' }).closest('article')!
    expect(slice3).toHaveAttribute('aria-expanded', 'true')

    fireEvent.click(within(slice3).getByRole('link', { name: /查看详情/ }))
    await screen.findByTestId('probe')
    expect(screen.getByTestId('probe').textContent).toBe('/products/1')
  })

  it('点「查看全部 →」进入游戏道具分馆', async () => {
    renderHome()
    await screen.findByRole('heading', { name: '精选军需' })

    fireEvent.click(screen.getByRole('link', { name: /查看全部/ }))
    await screen.findByTestId('probe')
    expect(screen.getByTestId('probe').textContent).toBe('/virtual')
  })

  it('点首屏「查看场次 →」进入 /campaigns/1', async () => {
    renderHome()
    await screen.findByRole('heading', { name: '暗夜猎手 首发' })

    fireEvent.click(screen.getByRole('link', { name: /查看场次/ }))
    await screen.findByTestId('probe')
    expect(screen.getByTestId('probe').textContent).toBe('/campaigns/1')
  })
})

describe('S3 三态与重试', () => {
  it('精选商品空数组时渲染空态与 BrandMark', async () => {
    server.use(
      http.get('/api/products', () => HttpResponse.json({ items: [], page: 1, size: 5, total: 0 })),
    )
    renderHome()

    await screen.findByText('暂时没有内容，稍后再来看看')
    expect(document.querySelector('img[src="/brand/shine-icon-02.png"]')).not.toBeNull()
  })

  it('精选商品 500：错误文案 + 重试按钮，点击后重新请求', async () => {
    server.use(
      http.get('/api/products', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '服务出了点问题，稍后再试' }, { status: 500 }),
      ),
    )
    renderHome()

    const retry = await screen.findByRole('button', { name: '重试' })
    expect(screen.getByText('服务出了点问题，稍后再试')).toBeInTheDocument()

    const before = productUrls.length
    fireEvent.click(retry)
    await waitFor(() => expect(productUrls.length).toBeGreaterThan(before))
  })

  it('分类接口 500 时不影响首页精选手风琴展示', async () => {
    server.use(
      http.get('/api/categories', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '分类拉取失败' }, { status: 500 }),
      ),
    )
    renderHome()

    await screen.findByRole('heading', { name: '幽影长弓 磁轨狙击' })
    expect(screen.queryByText('分类拉取失败')).not.toBeInTheDocument()
  })

  it('upcoming 挂起时展示加载态，不渲染场次内容', async () => {
    server.use(http.get('/api/campaigns/upcoming', () => new Promise(() => {})))
    renderHome()

    await screen.findByText('正在加载…')
    expect(screen.queryByRole('heading', { name: '暗夜猎手 首发' })).not.toBeInTheDocument()
  })

  it('upcoming 空数组时渲染空态与 BrandMark', async () => {
    server.use(
      http.get('/api/campaigns/upcoming', () =>
        HttpResponse.json({ serverTime: new Date().toISOString(), items: [] }),
      ),
    )
    renderHome()

    await screen.findByText('暂时没有内容，稍后再来看看')
    expect(document.querySelector('img[src="/brand/shine-icon-02.png"]')).not.toBeNull()
  })

  it('upcoming 500：错误文案 + 重试按钮，点击后重新请求', async () => {
    server.use(
      http.get('/api/campaigns/upcoming', () =>
        HttpResponse.json(
          { code: 'INTERNAL_ERROR', message: '场次拉取失败' },
          { status: 500 },
        ),
      ),
    )
    renderHome()

    const retry = await screen.findByRole('button', { name: '重试' })
    expect(screen.getByText('场次拉取失败')).toBeInTheDocument()

    const before = upcomingUrls.length
    fireEvent.click(retry)
    await waitFor(() => expect(upcomingUrls.length).toBeGreaterThan(before))
  })
})

describe('S4 首屏公告竖栏', () => {
  it('展示置顶标记、最新公告与全部公告入口', async () => {
    renderHome()

    const allLink = await screen.findByRole('link', { name: /全部公告/ })
    expect(allLink).toHaveAttribute('href', '/announcements')
    expect(screen.getByRole('link', { name: /赛季 4 停服维护公告/ })).toHaveAttribute(
      'href',
      '/announcements/1',
    )
    expect(screen.getAllByText('置顶')).toHaveLength(1)
    expect(announcementUrls.some((query) => query.includes('size=50'))).toBe(true)
  })

  it('置顶公告位于后续分页时仍展示在竖栏最前', async () => {
    const items = Array.from({ length: 8 }, (_, index) => ({
      id: index + 1,
      title: `公告 ${index + 1}`,
      pinned: index === 7,
      publishedAt:
        index === 7
          ? '2026-11-01T02:00:00.000Z'
          : `2026-12-${String(20 - index).padStart(2, '0')}T02:00:00.000Z`,
    }))

    server.use(
      http.get('/api/announcements', ({ request }) => {
        const url = new URL(request.url, 'http://localhost:3000')
        const page = Number(url.searchParams.get('page') ?? '1')
        const size = Number(url.searchParams.get('size') ?? '20')
        const start = (page - 1) * size
        return HttpResponse.json({
          items: items.slice(start, start + size),
          page,
          size,
          total: items.length,
        })
      }),
    )

    renderHome()
    const aside = await screen.findByRole('complementary', { name: '公告' })
    const links = within(aside).getAllByRole('link')

    expect(links[0]).toHaveTextContent('公告 8')
    expect(within(links[0]).getByText('置顶')).toBeInTheDocument()
  })

  it('点公告条目进入公告详情', async () => {
    renderHome()
    await screen.findByRole('link', { name: /赛季 4 停服维护公告/ })

    fireEvent.click(screen.getByRole('link', { name: /赛季 4 停服维护公告/ }))
    await screen.findByTestId('probe')
    expect(screen.getByTestId('probe').textContent).toBe('/announcements/1')
  })

  it('公告接口失败时在竖栏内展示错误与重试', async () => {
    server.use(
      http.get('/api/announcements', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '公告拉取失败' }, { status: 500 }),
      ),
    )
    renderHome()

    expect(await screen.findByText('公告拉取失败')).toBeInTheDocument()
    const before = announcementUrls.length
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(announcementUrls.length).toBeGreaterThan(before))
  })

  it('公告为空时在竖栏内展示空态', async () => {
    server.use(
      http.get('/api/announcements', () =>
        HttpResponse.json({ items: [], page: 1, size: 6, total: 0 }),
      ),
    )
    renderHome()

    expect(await screen.findByText('暂时没有内容，稍后再来看看')).toBeInTheDocument()
  })
})

describe('S5 首屏运营活动条', () => {
  it('展示进行中状态、基于 serverTime 的剩余天数与全部活动入口', async () => {
    renderHome()

    const allLink = await screen.findByRole('link', { name: /全部活动/ })
    expect(allLink).toHaveAttribute('href', '/events')
    expect(screen.getByRole('link', { name: /暗夜猎手 折扣周/ })).toHaveAttribute(
      'href',
      '/events/2',
    )
    expect(screen.getAllByText('进行中').length).toBeGreaterThanOrEqual(3)
    expect(screen.getAllByText(/剩余 \d+ 天/).length).toBeGreaterThanOrEqual(3)
  })

  it('点活动卡进入活动详情', async () => {
    renderHome()
    await screen.findByRole('link', { name: /暗夜猎手 折扣周/ })

    fireEvent.click(screen.getByRole('link', { name: /暗夜猎手 折扣周/ }))
    await screen.findByTestId('probe')
    expect(screen.getByTestId('probe').textContent).toBe('/events/2')
  })

  it('活动接口失败时在活动条内展示错误与重试', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '活动拉取失败' }, { status: 500 }),
      ),
    )
    renderHome()

    expect(await screen.findByText('活动拉取失败')).toBeInTheDocument()
    const before = eventUrls.length
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(eventUrls.length).toBeGreaterThan(before))
  })

  it('活动为空时在活动条内展示空态', async () => {
    server.use(http.get('/api/events', () => HttpResponse.json({ items: [] })))
    renderHome()

    expect(await screen.findByText('暂时没有内容，稍后再来看看')).toBeInTheDocument()
  })
})
