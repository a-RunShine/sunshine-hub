import { fireEvent, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHandlers } from '@/mocks/handlers'
import { router } from '@/router'
import { useAuth } from '@/stores/auth'
import { renderWithDataRouter } from '@/test/dataRouter'
import ItemLibraryPage from './ItemLibraryPage'

const server = setupServer(...createHandlers())

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  useAuth.setState({ me: null, status: 'uninitialized' })
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

function renderLibrary() {
  return renderWithDataRouter([{ path: '/items', element: <ItemLibraryPage /> }], {
    initialEntries: ['/items'],
  })
}

describe('我的道具库', () => {
  it('展示道具名称、形态与获得时间，限量藏品编号保留前导零', async () => {
    renderLibrary()

    expect(await screen.findByRole('heading', { name: '我的道具库' })).toBeInTheDocument()

    const list = await screen.findByRole('list', { name: '我的道具库列表' })
    const cards = within(list).getAllByRole('listitem')
    expect(cards).toHaveLength(3)

    const virtual = cards.find((card) => card.textContent?.includes('幽影长弓 磁轨狙击'))
    expect(virtual).toBeDefined()
    expect(within(virtual!).getByText('虚拟道具')).toBeInTheDocument()
    expect(within(virtual!).getByText('2026-11-22 21:45')).toBeInTheDocument()

    const collectible = cards.find((card) => card.textContent?.includes('破晓之环 典藏手办'))
    expect(collectible).toBeDefined()
    expect(within(collectible!).getByText('实体周边')).toBeInTheDocument()
    expect(within(collectible!).getByText('0427')).toBeInTheDocument()
    expect(within(collectible!).getByText('2026-11-18 09:05')).toBeInTheDocument()

    expect(screen.queryByText('赛季队服')).not.toBeInTheDocument()
  })

  it('没有道具时显示空态而不是空白页', async () => {
    server.use(http.get('/api/me/items', () => HttpResponse.json({ items: [] })))

    renderLibrary()

    expect(await screen.findByText('暂时没有内容，稍后再来看看')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: '我的道具库列表' })).not.toBeInTheDocument()
  })

  it('加载失败显示错误态，重试成功后展示道具', async () => {
    let failing = true
    server.use(
      http.get('/api/me/items', () => {
        if (failing) {
          return HttpResponse.json(
            { code: 'INTERNAL_ERROR', message: '服务出了点问题，稍后再试' },
            { status: 500 },
          )
        }
        return HttpResponse.json({
          items: [
            {
              productId: 4,
              productName: '幽影长弓 磁轨狙击',
              kind: 'VIRTUAL',
              collectibleNumber: null,
              acquiredAt: '2026-11-22T13:45:00.000Z',
            },
          ],
        })
      }),
    )

    renderLibrary()

    expect(await screen.findByText('服务出了点问题，稍后再试')).toBeInTheDocument()

    failing = false
    fireEvent.click(screen.getByRole('button', { name: '重试' }))

    expect(await screen.findByText('幽影长弓 磁轨狙击')).toBeInTheDocument()
  })

  it('支付成功后刷新能看到该订单的虚拟道具，实体周边不入库', async () => {
    const first = renderLibrary()
    await screen.findByRole('heading', { name: '我的道具库' })
    expect(screen.queryByText('疾风行动 战术冲锋枪')).not.toBeInTheDocument()

    const pay = await fetch('http://localhost:3000/api/orders/SO-UNPAID-1/pay', {
      method: 'POST',
    })
    expect(pay.status).toBe(200)

    first.unmount()
    renderLibrary()

    expect(await screen.findByText('疾风行动 战术冲锋枪')).toBeInTheDocument()
    expect(screen.queryByText('赛季队服')).not.toBeInTheDocument()
  })

  it('/items 路由用道具库页面替换占位页，路径不变', async () => {
    useAuth.setState({
      me: { id: 1, username: 'demo', realNameVerified: false },
      status: 'ready',
    })

    renderWithDataRouter(router.routes, { initialEntries: ['/items'] })

    expect(await screen.findByRole('heading', { name: '我的道具库' })).toBeInTheDocument()
    expect(screen.queryByText('这个页面还没实现，先占住路由。')).not.toBeInTheDocument()
  })

  it('/items 仍保留登录校验，未登录时跳转登录页', async () => {
    useAuth.setState({ me: null, status: 'ready' })

    renderWithDataRouter(router.routes, { initialEntries: ['/items'] })

    expect(await screen.findByRole('heading', { name: '登录账号' })).toBeInTheDocument()
  })
})
