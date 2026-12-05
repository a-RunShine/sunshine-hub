import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHandlers } from '@/mocks/handlers'
import { renderWithDataRouter } from '@/test/dataRouter'
import FulfillmentListPage from './FulfillmentListPage'

const server = setupServer(...createHandlers())

const ORIGIN = 'http://localhost:3000'
const fulfillmentRequests: string[] = []

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', ({ request }) => {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/fulfillments')) {
      fulfillmentRequests.push(`${url.pathname}${url.search}`)
    }
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  fulfillmentRequests.length = 0
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

function renderFulfillments(initialEntry = '/fulfillments') {
  return renderWithDataRouter(
    [{ path: '/fulfillments', element: <FulfillmentListPage /> }],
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

    expect(within(list).getAllByRole('listitem')).toHaveLength(5)
    expect(within(shipped).getByText('SO-SEED-1')).toBeInTheDocument()
    expect(within(shipped).getByText('实体周边')).toBeInTheDocument()
    expect(within(shipped).getByText('已发货')).toBeInTheDocument()
    expect(within(shipped).getByText('SF1000000001')).toBeInTheDocument()
    expect(within(shipped).getByText(/林晚/)).toBeInTheDocument()
    expect(within(shipped).getByText(/13800000001/)).toBeInTheDocument()
    expect(within(shipped).getByText(/天府三街 1 号/)).toBeInTheDocument()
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
