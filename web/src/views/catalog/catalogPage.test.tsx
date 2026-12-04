import { fireEvent, screen, waitFor } from '@testing-library/react'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { useLocation } from 'react-router-dom'
import { renderWithDataRouter } from '@/test/dataRouter'
import { createHandlers } from '@/mocks/handlers'
import CatalogPage from './CatalogPage'

const server = setupServer(...createHandlers())

const productUrls: string[] = []
const categoryUrls: string[] = []
const subjectUrls: string[] = []

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname === '/api/products') productUrls.push(url.search)
    if (url.pathname === '/api/categories') categoryUrls.push(url.search)
    if (url.pathname === '/api/subjects') subjectUrls.push(url.search)
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  productUrls.length = 0
  categoryUrls.length = 0
  subjectUrls.length = 0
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

function renderCatalog(kind: 'VIRTUAL' | 'PHYSICAL', initialEntry?: string) {
  const path = kind === 'VIRTUAL' ? '/virtual' : '/merch'
  return renderWithDataRouter(
    [
      {
        path: '/virtual',
        element: (
          <>
            <CatalogPage kind="VIRTUAL" />
            <ProbeLocation />
          </>
        ),
      },
      {
        path: '/merch',
        element: (
          <>
            <CatalogPage kind="PHYSICAL" />
            <ProbeLocation />
          </>
        ),
      },
      { path: '/products/:productId', element: <ProbeLocation /> },
    ],
    { initialEntries: [initialEntry ?? path] },
  )
}

describe('S1 两个分馆各自渲染', () => {
  it('游戏道具分馆：标题、交付说明、kind 过滤后的分类与虚拟商品', async () => {
    renderCatalog('VIRTUAL')

    await screen.findByRole('heading', { name: '幽影长弓 磁轨狙击' })

    expect(screen.getByRole('heading', { name: '游戏道具' })).toBeInTheDocument()
    expect(
      screen.getByText('游戏内虚拟道具 · 秒到道具库 · 同账号限购 1 件'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '武器皮肤' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '角色皮肤' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '手办' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '服饰' })).not.toBeInTheDocument()

    expect(categoryUrls.some((query) => query.includes('kind=VIRTUAL'))).toBe(true)
    expect(productUrls.some((query) => query.includes('kind=VIRTUAL'))).toBe(true)

    for (const name of ['幽影长弓 磁轨狙击', '疾风行动 战术冲锋枪', '暗夜猎手 限定皮肤', '黑曜双枪典藏套装']) {
      expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    }
    expect(screen.queryByRole('heading', { name: '破晓之环 典藏手办' })).not.toBeInTheDocument()
    expect(screen.getByText('共 4 件')).toBeInTheDocument()
  })

  it('实体周边分馆：标题、交付说明与实体分类，不渲染分馆内形态切换', async () => {
    renderCatalog('PHYSICAL')

    await screen.findByRole('heading', { name: '破晓之环 典藏手办' })

    expect(screen.getByRole('heading', { name: '实体周边' })).toBeInTheDocument()
    expect(screen.getByText('实体周边 · 选规格尺码 · 快递配送 · 满额包邮')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '徽章' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '手办' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '服饰' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '武器皮肤' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '商品形态' })).not.toBeInTheDocument()

    expect(categoryUrls.some((query) => query.includes('kind=PHYSICAL'))).toBe(true)
    expect(screen.getByRole('heading', { name: '赛季队服' })).toBeInTheDocument()
    expect(screen.getByText('共 2 件')).toBeInTheDocument()
  })
})

describe('S2 URL 同步与服务端筛选', () => {
  it('关键词、分类、主体与限量写入 URL，并作为 AND 参数请求 /api/products', async () => {
    renderCatalog('VIRTUAL')
    await screen.findByRole('heading', { name: '幽影长弓 磁轨狙击' })

    const searchInput = screen.getByRole('searchbox', { name: '搜索商品' })
    fireEvent.change(searchInput, { target: { value: '双枪' } })
    await waitFor(() => expect(productUrls.some((query) => query.includes('keyword='))).toBe(true))
    await screen.findByRole('heading', { name: '黑曜双枪典藏套装' })
    expect(screen.queryByRole('heading', { name: '幽影长弓 磁轨狙击' })).not.toBeInTheDocument()
    expect(screen.getByTestId('probe').textContent).toContain('keyword=')

    fireEvent.click(screen.getByRole('button', { name: '清空' }))
    await screen.findByRole('heading', { name: '幽影长弓 磁轨狙击' })

    fireEvent.click(screen.getByRole('button', { name: '武器皮肤' }))
    await waitFor(() => expect(productUrls.some((query) => query.includes('categoryId=1'))).toBe(true))
    expect(screen.getByTestId('probe').textContent).toContain('categoryId=1')

    fireEvent.click(screen.getByRole('button', { name: /^AWP/ }))
    await waitFor(() => expect(productUrls.some((query) => query.includes('subjectId=1'))).toBe(true))
    expect(screen.getByTestId('probe').textContent).toContain('subjectId=1')
    await screen.findByRole('heading', { name: '黑曜双枪典藏套装' })
    expect(screen.queryByRole('heading', { name: '疾风行动 战术冲锋枪' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^AWP/ }))
    await screen.findByRole('heading', { name: '幽影长弓 磁轨狙击' })

    fireEvent.click(screen.getByRole('button', { name: '仅看限量' }))
    await waitFor(() => expect(productUrls.some((query) => query.includes('limited=true'))).toBe(true))
    expect(screen.getByTestId('probe').textContent).toContain('limited=true')
    expect(screen.queryByRole('heading', { name: '疾风行动 战术冲锋枪' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '清空全部筛选' }))
    await screen.findByRole('heading', { name: '疾风行动 战术冲锋枪' })
    expect(screen.getByTestId('probe').textContent).not.toContain('categoryId=')
    expect(screen.getByTestId('probe').textContent).not.toContain('subjectId=')
    expect(screen.getByTestId('probe').textContent).not.toContain('limited=')
  })

  it('分页通过 URL 的 page 参数请求下一页', async () => {
    server.use(
      http.get('/api/products', ({ request }) => {
        const url = new URL(request.url, 'http://localhost:3000')
        const page = Number(url.searchParams.get('page') ?? '1')
        return HttpResponse.json({
          items: [
            {
              id: page === 2 ? 99 : 4,
              name: page === 2 ? '第二页测试军需' : '幽影长弓 磁轨狙击',
              kind: 'VIRTUAL',
              categoryId: 1,
              subjectIds: [1],
              coverUrl: '',
              minPrice: 16800,
              limited: true,
            },
          ],
          page,
          size: 12,
          total: 15,
        })
      }),
    )

    renderCatalog('VIRTUAL')
    await screen.findByText('第 1 / 2 页')

    fireEvent.click(screen.getByRole('button', { name: '下一页' }))
    await waitFor(() => expect(productUrls.some((query) => query.includes('page=2'))).toBe(true))
    await screen.findByRole('heading', { name: '第二页测试军需' })
    expect(screen.getByTestId('probe').textContent).toContain('page=2')
  })
})

describe('S3 Variant A 主体目录栏', () => {
  it('三个主体类别可折叠，默认只展开枪械；角色组按需展开并显示主体计数', async () => {
    renderCatalog('VIRTUAL')
    await screen.findByRole('heading', { name: '幽影长弓 磁轨狙击' })

    expect(subjectUrls.length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /^枪械/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^近战武器/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^角色（/ })).toBeInTheDocument()

    expect(screen.getByRole('button', { name: /^AWP/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^铁驭/ })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^角色（/ }))
    expect(await screen.findByRole('button', { name: /^铁驭/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^幽影/ })).toBeInTheDocument()
  })

  it('目录内联过滤只保留名称命中的主体', async () => {
    renderCatalog('VIRTUAL')
    await screen.findByRole('heading', { name: '幽影长弓 磁轨狙击' })

    const filterInput = screen.getByRole('searchbox', { name: '过滤目录条目' })
    fireEvent.change(filterInput, { target: { value: '铁驭' } })

    expect(await screen.findByRole('button', { name: /^铁驭/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^AWP/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^枪械/ })).not.toBeInTheDocument()
  })
})

describe('S5 主体目录计数覆盖全部分页', () => {
  it('商品总数超过单页上限时，目录计数按全部页统计且请求页大小不超过契约上限', async () => {
    const items = Array.from({ length: 60 }, (_, index) => ({
      id: 1000 + index,
      name: `批量商品 ${index + 1}`,
      kind: 'VIRTUAL' as const,
      categoryId: 1,
      subjectIds: index < 55 ? [1] : [2],
      coverUrl: '',
      minPrice: 100,
      limited: false,
    }))

    server.use(
      http.get('/api/products', ({ request }) => {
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

    renderCatalog('VIRTUAL')

    expect(await screen.findByRole('button', { name: '枪械（60 件）' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^AWP\s*55$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^M4A1\s*5$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /全部主题\s*60/ })).toBeInTheDocument()
    expect(productUrls.some((query) => query.includes('size=50'))).toBe(true)
    expect(productUrls.some((query) => query.includes('page=2'))).toBe(true)
    for (const query of productUrls) {
      const size = Number(new URLSearchParams(query).get('size'))
      expect(size).toBeLessThanOrEqual(50)
    }
  })
})

describe('S4 三态与重试', () => {
  it('分类 500：错误态可重试并重新请求 /api/categories', async () => {
    server.use(
      http.get('/api/categories', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '分类拉取失败' }, { status: 500 }),
      ),
    )
    renderCatalog('VIRTUAL')

    const retry = await screen.findByRole('button', { name: '重试' })
    expect(screen.getByText('分类拉取失败')).toBeInTheDocument()

    const before = categoryUrls.length
    fireEvent.click(retry)
    await waitFor(() => expect(categoryUrls.length).toBeGreaterThan(before))
  })

  it('商品 500：错误态可重试并重新请求 /api/products', async () => {
    server.use(
      http.get('/api/products', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '商品拉取失败' }, { status: 500 }),
      ),
    )
    renderCatalog('VIRTUAL')

    const retry = await screen.findByRole('button', { name: '重试' })
    expect(screen.getByText('商品拉取失败')).toBeInTheDocument()

    const before = productUrls.length
    fireEvent.click(retry)
    await waitFor(() => expect(productUrls.length).toBeGreaterThan(before))
  })
})
