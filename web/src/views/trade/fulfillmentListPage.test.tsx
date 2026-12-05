import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHandlers } from '@/mocks/handlers'
import { renderWithDataRouter } from '@/test/dataRouter'
import FulfillmentListPage from './FulfillmentListPage'
import RefundDetailPage from './RefundDetailPage'

const server = setupServer(...createHandlers())

const ORIGIN = 'http://localhost:3000'
const fulfillmentRequests: string[] = []
const refundRequests: string[] = []

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/fulfillments')) {
      fulfillmentRequests.push(`${url.pathname}${url.search}`)
    }
    if (url.pathname === '/api/refunds' && request.method === 'POST') {
      refundRequests.push(url.pathname)
    }
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  fulfillmentRequests.length = 0
  refundRequests.length = 0
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

function renderFulfillments(initialEntry = '/fulfillments') {
  return renderWithDataRouter(
    [
      { path: '/fulfillments', element: <FulfillmentListPage /> },
      { path: '/refunds/:refundNo', element: <RefundDetailPage /> },
    ],
    { initialEntries: [initialEntry] },
  )
}

function findItem(orderNo: string) {
  return screen.findByRole('listitem', { name: `履约单 ${orderNo}` })
}

describe('履约单列表', () => {
  it('展示订单号、形态、状态、物流单号与收货快照', async () => {
    renderFulfillments()

    expect(screen.getByText('正在加载…')).toBeInTheDocument()

    const list = await screen.findByRole('list', { name: '履约单列表' })
    const shipped = await findItem('SO-SEED-1')

    expect(within(list).getAllByRole('listitem')).toHaveLength(6)
    expect(within(shipped).getByText('SO-SEED-1')).toBeInTheDocument()
    expect(within(shipped).getByText('实体周边')).toBeInTheDocument()
    expect(within(shipped).getByText('已发货')).toBeInTheDocument()
    expect(within(shipped).getByText('SF1000000001')).toBeInTheDocument()
    expect(within(shipped).getByText(/林晚/)).toBeInTheDocument()
    expect(within(shipped).getByText(/13800000001/)).toBeInTheDocument()
    expect(within(shipped).getByText(/四川省成都市武侯区天府三街 1 号/)).toBeInTheDocument()
    expect(fulfillmentRequests[0]).toBe('/api/fulfillments')
  })

  it('按履约状态筛选，请求带上 status 参数', async () => {
    renderFulfillments()
    await screen.findByRole('list', { name: '履约单列表' })

    const filters = screen.getByRole('group', { name: '履约状态筛选' })
    fireEvent.click(within(filters).getByRole('button', { name: '已发货' }))

    await waitFor(() =>
      expect(fulfillmentRequests).toContain('/api/fulfillments?status=SHIPPED'),
    )
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: '履约单列表' })).getAllByRole('listitem'),
      ).toHaveLength(1),
    )
    const list = screen.getByRole('list', { name: '履约单列表' })
    expect(within(list).getByText('SO-SEED-1')).toBeInTheDocument()
    expect(within(list).queryByText('SO-SEED-2')).not.toBeInTheDocument()

    fireEvent.click(within(filters).getByRole('button', { name: '已签收' }))
    await waitFor(() =>
      expect(fulfillmentRequests).toContain('/api/fulfillments?status=SIGNED'),
    )
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: '履约单列表' })).getByText('SO-SEED-5'),
      ).toBeInTheDocument(),
    )
  })

  it('没有履约单时显示空态', async () => {
    server.use(http.get('/api/fulfillments', () => HttpResponse.json({ items: [] })))
    renderFulfillments()

    expect(await screen.findByText('暂时没有内容，稍后再来看看')).toBeInTheDocument()
  })

  it('只有实体且已发货的履约单出现签收按钮', async () => {
    renderFulfillments()

    const list = await screen.findByRole('list', { name: '履约单列表' })
    expect(within(list).getAllByRole('button', { name: '确认签收' })).toHaveLength(1)

    const shipped = await findItem('SO-SEED-1')
    expect(within(shipped).getByRole('button', { name: '确认签收' })).toBeInTheDocument()

    for (const orderNo of ['SO-SEED-2', 'SO-SEED-3', 'SO-SEED-4', 'SO-SEED-5']) {
      const item = await findItem(orderNo)
      expect(within(item).queryByRole('button', { name: /签收/ })).not.toBeInTheDocument()
    }

    const signed = await findItem('SO-SEED-5')
    expect(within(signed).getByText(/签收时间/)).toBeInTheDocument()
  })

  it('签收成功后状态与签收时间更新，签收按钮消失', async () => {
    renderFulfillments()

    const item = await findItem('SO-SEED-1')
    expect(within(item).queryByText(/签收时间/)).not.toBeInTheDocument()

    fireEvent.click(within(item).getByRole('button', { name: '确认签收' }))

    await waitFor(() => {
      const updated = screen.getByRole('listitem', { name: '履约单 SO-SEED-1' })
      expect(within(updated).getByText('已签收')).toBeInTheDocument()
    })

    const updated = screen.getByRole('listitem', { name: '履约单 SO-SEED-1' })
    expect(
      within(updated).getByText(/签收时间 \d{4}-\d{2}-\d{2} \d{2}:\d{2}/),
    ).toBeInTheDocument()
    expect(within(updated).queryByRole('button', { name: /签收/ })).not.toBeInTheDocument()
  })

  it('重复签收保持成功且首次签收时间不变，种子状态不串到下一次', async () => {
    const first = await fetch(`${ORIGIN}/api/fulfillments/1/sign`, { method: 'POST' })
    expect(first.status).toBe(200)
    const firstBody = (await first.json()) as {
      status: string
      signedAt: string | null
    }
    expect(firstBody.status).toBe('SIGNED')
    expect(firstBody.signedAt).not.toBeNull()

    const second = await fetch(`${ORIGIN}/api/fulfillments/1/sign`, { method: 'POST' })
    expect(second.status).toBe(200)
    const secondBody = (await second.json()) as {
      status: string
      signedAt: string | null
    }
    expect(secondBody.status).toBe('SIGNED')
    expect(secondBody.signedAt).toBe(firstBody.signedAt)

    server.resetHandlers(...createHandlers())
    const listResponse = await fetch(`${ORIGIN}/api/fulfillments`)
    const listBody = (await listResponse.json()) as {
      items: Array<{ orderNo: string; status: string; signedAt: string | null }>
    }
    const seeded = listBody.items.find((item) => item.orderNo === 'SO-SEED-1')
    expect(seeded?.status).toBe('SHIPPED')
    expect(seeded?.signedAt).toBeNull()
  })

  it('地址删除后历史履约单仍显示下单时收货快照', async () => {
    const first = renderFulfillments()
    const item = await findItem('SO-SEED-1')
    expect(within(item).getByText(/林晚/)).toBeInTheDocument()
    expect(within(item).getByText(/天府三街 1 号/)).toBeInTheDocument()

    const updatedAddress = await fetch(`${ORIGIN}/api/addresses/1`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        receiver: '林晚',
        phone: '13900000009',
        province: '四川省',
        city: '成都市',
        district: '武侯区',
        detail: '新地址 99 号',
      }),
    })
    expect(updatedAddress.status).toBe(200)

    const deleted = await fetch(`${ORIGIN}/api/addresses/1`, { method: 'DELETE' })
    expect(deleted.status).toBe(204)

    first.unmount()
    renderFulfillments('/fulfillments?status=SHIPPED')

    const refreshed = await findItem('SO-SEED-1')
    expect(within(refreshed).getByText(/林晚/)).toBeInTheDocument()
    expect(within(refreshed).getByText(/13800000001/)).toBeInTheDocument()
    expect(within(refreshed).getByText(/天府三街 1 号/)).toBeInTheDocument()
    expect(within(refreshed).queryByText(/13900000009/)).not.toBeInTheDocument()
    expect(within(refreshed).queryByText(/新地址 99 号/)).not.toBeInTheDocument()
  })

  it('只有实体履约单出现退款申请入口', async () => {
    renderFulfillments()
    await screen.findByRole('list', { name: '履约单列表' })

    for (const orderNo of ['SO-SEED-1', 'SO-SEED-3', 'SO-SEED-4', 'SO-SEED-5', 'SO-SEED-6']) {
      const item = await findItem(orderNo)
      expect(within(item).getByRole('button', { name: '申请退款' })).toBeInTheDocument()
    }

    const virtual = await findItem('SO-SEED-2')
    expect(within(virtual).queryByRole('button', { name: '申请退款' })).not.toBeInTheDocument()
  })

  it('退款申请要求填写原因，原因最多 200 字', async () => {
    renderFulfillments()
    const item = await findItem('SO-SEED-6')

    fireEvent.click(within(item).getByRole('button', { name: '申请退款' }))
    const reason = screen.getByLabelText('退款原因')
    expect(reason).toHaveAttribute('maxLength', '200')

    fireEvent.click(screen.getByRole('button', { name: '提交申请' }))
    expect(await screen.findByText('请填写退款原因')).toBeInTheDocument()
    expect(refundRequests).toHaveLength(0)
  })

  it('实体履约单填写原因提交成功后进入退款详情', async () => {
    renderFulfillments()
    const item = await findItem('SO-SEED-6')

    fireEvent.click(within(item).getByRole('button', { name: '申请退款' }))
    fireEvent.change(screen.getByLabelText('退款原因'), {
      target: { value: '尺码不合适，想退货退款' },
    })
    fireEvent.click(screen.getByRole('button', { name: '提交申请' }))

    expect(await screen.findByRole('heading', { name: '退款详情' })).toBeInTheDocument()
    expect(await screen.findByText('待审核')).toBeInTheDocument()
    expect(screen.getByText(/^RF\d/)).toBeInTheDocument()
    expect(screen.getByText('¥199')).toBeInTheDocument()
    expect(refundRequests).toHaveLength(1)
    expect(fulfillmentRequests).toContain('/api/fulfillments')
  })

  it('提交中按钮禁用，重复点击只提交一次', async () => {
    let release: (() => void) | undefined
    server.use(
      http.post('/api/refunds', async () => {
        await new Promise<void>((resolve) => {
          release = resolve
        })
        return HttpResponse.json(
          {
            refundNo: 'RF-SEED-REQUESTED',
            orderNo: 'SO-SEED-1',
            fulfillmentId: 1,
            type: 'USER_REQUEST',
            status: 'REQUESTED',
            amount: 59900,
            reason: '尺码不合适',
            rejectReason: null,
            createdAt: '2026-12-01T08:00:00.000Z',
            approvedAt: null,
            receivedAt: null,
            refundedAt: null,
          },
          { status: 201 },
        )
      }),
    )
    renderFulfillments()
    const item = await findItem('SO-SEED-6')

    fireEvent.click(within(item).getByRole('button', { name: '申请退款' }))
    fireEvent.change(screen.getByLabelText('退款原因'), { target: { value: '尺码不合适' } })
    fireEvent.click(screen.getByRole('button', { name: '提交申请' }))

    await waitFor(() => expect(release).toBeTypeOf('function'))
    const submitting = screen.getByRole('button', { name: '提交中…' })
    expect(submitting).toBeDisabled()
    fireEvent.click(submitting)
    expect(refundRequests).toHaveLength(1)

    release?.()
    expect(await screen.findByRole('heading', { name: '退款详情' })).toBeInTheDocument()
  })

  it('已有进行中的退款申请时显示可理解提示', async () => {
    renderFulfillments()
    const item = await findItem('SO-SEED-1')

    fireEvent.click(within(item).getByRole('button', { name: '申请退款' }))
    fireEvent.change(screen.getByLabelText('退款原因'), { target: { value: '手办底座有划痕' } })
    fireEvent.click(screen.getByRole('button', { name: '提交申请' }))

    expect(
      await screen.findByText('这个履约单已有进行中的退款申请，请勿重复提交'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '退款详情' })).not.toBeInTheDocument()
    expect(refundRequests).toHaveLength(1)
  })

  it('履约单不可退时显示可理解提示', async () => {
    server.use(
      http.post('/api/refunds', () =>
        HttpResponse.json(
          { code: 'REFUND_NOT_ALLOWED', message: '这个履约单不能退款' },
          { status: 409 },
        ),
      ),
    )
    renderFulfillments()
    const item = await findItem('SO-SEED-6')

    fireEvent.click(within(item).getByRole('button', { name: '申请退款' }))
    fireEvent.change(screen.getByLabelText('退款原因'), { target: { value: '不想要了' } })
    fireEvent.click(screen.getByRole('button', { name: '提交申请' }))

    expect(await screen.findByText('这个履约单当前不支持退款')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '退款详情' })).not.toBeInTheDocument()
  })

  it('加载失败显示错误态，重试后恢复列表', async () => {
    server.use(
      http.get('/api/fulfillments', () =>
        HttpResponse.json(
          { code: 'INTERNAL_ERROR', message: '履约单暂时不可用' },
          { status: 500 },
        ),
      ),
    )
    renderFulfillments()

    expect(await screen.findByText('履约单暂时不可用')).toBeInTheDocument()

    server.resetHandlers(...createHandlers())
    fireEvent.click(screen.getByRole('button', { name: '重试' }))

    expect(await screen.findByRole('list', { name: '履约单列表' })).toBeInTheDocument()
  })
})
