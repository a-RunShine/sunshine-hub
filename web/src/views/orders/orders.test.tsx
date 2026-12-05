import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { useLocation } from 'react-router-dom'
import { renderWithDataRouter } from '@/test/dataRouter'
import { createHandlers } from '@/mocks/handlers'
import OrderListPage from './OrderListPage'

const server = setupServer(...createHandlers())

const orderUrls: string[] = []

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname === '/api/orders') orderUrls.push(url.pathname)
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  orderUrls.length = 0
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

function renderOrders(initialEntry = '/orders') {
  return renderWithDataRouter(
    [
      {
        path: '/orders',
        element: (
          <>
            <OrderListPage />
            <ProbeLocation />
          </>
        ),
      },
      { path: '/orders/:orderNo', element: <ProbeLocation /> },
    ],
    { initialEntries: [initialEntry] },
  )
}

describe('订单列表', () => {
  it('按创建时间倒序展示订单号、状态、金额、创建时间与商品数量', async () => {
    renderOrders()

    const list = await screen.findByRole('list', { name: '订单列表' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(4)

    const expected = [
      ['SO-UNPAID-1', '待支付', '¥287', '2026-12-04 16:00', '2 件商品'],
      ['SO-PAID-1', '已支付', '¥128', '2026-12-03 16:00', '1 件商品'],
      ['SO-CLOSED-1', '已关闭', '¥88', '2026-12-02 16:00', '1 件商品'],
      ['SO-REFUNDED-1', '已退款', '¥1009', '2026-12-01 16:00', '3 件商品'],
    ]

    rows.forEach((row, index) => {
      const [orderNo, status, amount, createdAt, itemCount] = expected[index]
      expect(row).toHaveTextContent(orderNo)
      expect(row).toHaveTextContent(status)
      expect(within(row).getByText(amount)).toBeInTheDocument()
      expect(within(row).getByText(createdAt)).toHaveAttribute(
        'dateTime',
        `2026-12-0${4 - index}T08:00:00.000Z`,
      )
      expect(row).toHaveTextContent(itemCount)
    })

    expect(within(rows[0]).getByRole('link')).toHaveAttribute('href', '/orders/SO-UNPAID-1')
  })

  it('点击订单行进入对应订单详情', async () => {
    renderOrders()

    const list = await screen.findByRole('list', { name: '订单列表' })
    fireEvent.click(within(list).getAllByRole('link')[1])

    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('/orders/SO-PAID-1'))
  })

  it('空列表展示空态', async () => {
    server.use(http.get('/api/orders', () => HttpResponse.json({ items: [] })))

    renderOrders()
    expect(await screen.findByText('暂时没有内容，稍后再来看看')).toBeInTheDocument()
  })

  it('请求返回前展示加载态', async () => {
    let release: (() => void) | undefined
    server.use(
      http.get('/api/orders', async () => {
        await new Promise<void>((resolve) => {
          release = resolve
        })
        return HttpResponse.json({ items: [] })
      }),
    )

    renderOrders()
    expect(await screen.findByText('正在加载…')).toBeInTheDocument()

    await waitFor(() => expect(release).toBeTypeOf('function'))
    release?.()
    expect(await screen.findByText('暂时没有内容，稍后再来看看')).toBeInTheDocument()
  })

  it('接口失败展示错误文案，重试后重新请求', async () => {
    server.use(
      http.get('/api/orders', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '订单拉取失败' }, { status: 500 }),
      ),
    )

    renderOrders()
    expect(await screen.findByText('订单拉取失败')).toBeInTheDocument()

    const before = orderUrls.length
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    await waitFor(() => expect(orderUrls.length).toBeGreaterThan(before))
  })
})
