import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithDataRouter } from '@/test/dataRouter'
import { createHandlers } from '@/mocks/handlers'
import OrderDetailPage from './OrderDetailPage'

const server = setupServer(...createHandlers())
const payRequests: string[] = []
const cancelRequests: string[] = []
const detailRequests: string[] = []

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (request.method === 'GET' && /^\/api\/orders\/[^/]+$/.test(url.pathname)) {
      detailRequests.push(url.pathname)
    }
    if (request.method !== 'POST') return
    if (url.pathname.endsWith('/pay')) payRequests.push(url.pathname)
    if (url.pathname.endsWith('/cancel')) cancelRequests.push(url.pathname)
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  payRequests.length = 0
  cancelRequests.length = 0
  detailRequests.length = 0
})

afterEach(() => {
  server.resetHandlers()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

afterAll(() => {
  server.close()
})

function renderDetail(orderNo = 'SO-UNPAID-1') {
  return renderWithDataRouter(
    [
      { path: '/orders', element: <div>订单列表占位</div> },
      { path: '/orders/:orderNo', element: <OrderDetailPage /> },
      { path: '/items', element: <div>道具库占位</div> },
      { path: '/fulfillments', element: <div>履约单占位</div> },
    ],
    { initialEntries: [`/orders/${orderNo}`] },
  )
}

describe('订单详情', () => {
  it('展示订单号、状态、商品明细、商品金额、运费与创建时间', async () => {
    renderDetail('SO-REFUNDED-1')

    expect(screen.getByText('正在加载…')).toBeInTheDocument()

    const detail = await screen.findByRole('region', { name: '订单详情' })
    expect(within(detail).getByText('SO-REFUNDED-1')).toBeInTheDocument()
    expect(within(detail).getByText('已退款')).toBeInTheDocument()

    const items = within(detail).getByRole('list', { name: '订单商品明细' })
    const rows = within(items).getAllByRole('listitem')
    expect(rows).toHaveLength(2)

    expect(within(rows[0]).getByText('破晓之环 典藏手办')).toBeInTheDocument()
    expect(within(rows[0]).getByText('黑色 L 码')).toBeInTheDocument()
    expect(within(rows[0]).getByText('× 1')).toBeInTheDocument()
    expect(within(rows[0]).getByText('单价 ¥599')).toBeInTheDocument()
    expect(within(rows[0]).getByText('小计 ¥599')).toBeInTheDocument()

    expect(within(rows[1]).getByText('赛季队服')).toBeInTheDocument()
    expect(within(rows[1]).getByText('黑色 M 码')).toBeInTheDocument()
    expect(within(rows[1]).getByText('× 2')).toBeInTheDocument()
    expect(within(rows[1]).getByText('单价 ¥199')).toBeInTheDocument()
    expect(within(rows[1]).getByText('小计 ¥398')).toBeInTheDocument()

    expect(within(detail).getByText('商品金额')).toBeInTheDocument()
    expect(within(detail).getByText('¥997')).toBeInTheDocument()
    expect(within(detail).getByText('运费')).toBeInTheDocument()
    expect(within(detail).getByText('¥12')).toBeInTheDocument()
    expect(within(detail).getByText('创建时间')).toBeInTheDocument()
    expect(within(detail).getByText('2026-12-01 16:00')).toBeInTheDocument()
  })

  it('待支付订单以服务端时间校准并每秒递减剩余支付时间', async () => {
    let clientNow = Date.parse('2026-12-05T10:01:00.000Z')
    vi.spyOn(Date, 'now').mockImplementation(() => clientNow)
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })

    server.use(
      http.get('/api/orders/:orderNo', () =>
        HttpResponse.json({
          orderNo: 'SO-UNPAID-1',
          status: 'PENDING_PAYMENT',
          amount: 28700,
          freight: 0,
          payDeadline: '2026-12-05T10:15:00.000Z',
          secondsLeft: 900,
          serverTime: '2026-12-05T10:00:00.000Z',
          closeReason: null,
          createdAt: '2026-12-04T08:00:00.000Z',
          items: [
            {
              productId: 5,
              productName: '疾风行动 战术冲锋枪',
              skuId: 50,
              skuName: '默认',
              kind: 'VIRTUAL',
              quantity: 1,
              unitPrice: 28700,
              collectibleNumber: null,
            },
          ],
        }),
      ),
    )

    renderDetail()

    expect(await screen.findByText('剩余支付时间 15:00')).toBeInTheDocument()

    await act(async () => {
      clientNow += 1000
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('剩余支付时间 14:59')).toBeInTheDocument()

    await act(async () => {
      clientNow += 5000
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByText('剩余支付时间 14:54')).toBeInTheDocument()
  })

  it('支付成功后状态变为已支付、按钮不再触发，并给出道具库与履约单入口', async () => {
    renderDetail()

    const payButton = await screen.findByRole('button', { name: '立即支付' })
    fireEvent.click(payButton)
    fireEvent.click(payButton)

    const detail = await screen.findByRole('region', { name: '订单详情' })
    await waitFor(() => expect(within(detail).getByText('已支付')).toBeInTheDocument())

    expect(payRequests).toEqual(['/api/orders/SO-UNPAID-1/pay'])
    expect(within(detail).getByRole('button', { name: '立即支付' })).toBeDisabled()

    expect(within(detail).getByRole('link', { name: '去道具库' })).toHaveAttribute(
      'href',
      '/items',
    )
    expect(within(detail).getByRole('link', { name: '去履约单' })).toHaveAttribute(
      'href',
      '/fulfillments',
    )
  })

  it('取消未支付订单成功后状态变为已关闭，操作按钮不可用并说明原因', async () => {
    renderDetail()

    const cancelButton = await screen.findByRole('button', { name: '取消订单' })
    fireEvent.click(cancelButton)

    const detail = await screen.findByRole('region', { name: '订单详情' })
    await waitFor(() => expect(within(detail).getByText('已关闭')).toBeInTheDocument())

    expect(cancelRequests).toEqual(['/api/orders/SO-UNPAID-1/cancel'])
    expect(within(detail).getByRole('button', { name: '取消订单' })).toBeDisabled()
    expect(within(detail).getByRole('button', { name: '立即支付' })).toBeDisabled()
    expect(within(detail).getByText('订单已关闭，无法支付或取消。')).toBeInTheDocument()
  })

  it('已支付订单的支付与取消按钮不可用，并说明原因', async () => {
    renderDetail('SO-PAID-1')

    const detail = await screen.findByRole('region', { name: '订单详情' })
    expect(within(detail).getByText('已支付')).toBeInTheDocument()
    expect(within(detail).getByRole('button', { name: '立即支付' })).toBeDisabled()
    expect(within(detail).getByRole('button', { name: '取消订单' })).toBeDisabled()
    expect(within(detail).getByText('订单已支付，不可重复支付，也不可取消。')).toBeInTheDocument()
  })

  it('取消时后端返回 409，页面给出可理解原因并保留订单状态', async () => {
    server.use(
      http.post('/api/orders/:orderNo/cancel', () =>
        HttpResponse.json(
          { code: 'ORDER_NOT_CANCELLABLE', message: '订单已支付或已关闭' },
          { status: 409 },
        ),
      ),
    )
    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: '取消订单' }))

    const detail = await screen.findByRole('region', { name: '订单详情' })
    expect(await within(detail).findByRole('alert')).toHaveTextContent('订单已支付或已关闭，无法取消')
    expect(within(detail).getByText('待支付')).toBeInTheDocument()
  })

  it('支付时后端返回 409，页面给出关闭原因', async () => {
    server.use(
      http.post('/api/orders/:orderNo/pay', () =>
        HttpResponse.json(
          { code: 'ORDER_NOT_PAYABLE', message: '订单已关闭' },
          { status: 409 },
        ),
      ),
    )
    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: '立即支付' }))

    const detail = await screen.findByRole('region', { name: '订单详情' })
    expect(await within(detail).findByRole('alert')).toHaveTextContent('订单已关闭，无法支付')
  })

  it('订单不存在时显示可理解的提示', async () => {
    renderDetail('SO-MISSING')

    expect(await screen.findByText('订单不存在')).toBeInTheDocument()
    expect(
      screen.getByText('这笔订单可能已被删除，或不属于当前账号。'),
    ).toBeInTheDocument()
  })

  it('加载失败展示错误文案，重试后重新请求并恢复详情', async () => {
    server.use(
      http.get('/api/orders/:orderNo', () =>
        HttpResponse.json(
          { code: 'INTERNAL_ERROR', message: '订单暂时不可用' },
          { status: 500 },
        ),
      ),
    )
    renderDetail()

    expect(await screen.findByText('订单暂时不可用')).toBeInTheDocument()

    const before = detailRequests.length
    server.resetHandlers(...createHandlers())
    fireEvent.click(screen.getByRole('button', { name: '重试' }))

    expect(await screen.findByRole('region', { name: '订单详情' })).toBeInTheDocument()
    expect(detailRequests.length).toBeGreaterThan(before)
  })
})
