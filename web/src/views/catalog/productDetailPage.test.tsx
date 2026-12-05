import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { useLocation } from 'react-router-dom'
import { createHandlers } from '@/mocks/handlers'
import { renderWithDataRouter } from '@/test/dataRouter'
import ProductDetailPage from './ProductDetailPage'

const server = setupServer(...createHandlers())
const orderBodies: Record<string, unknown>[] = []

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'POST' && new URL(request.url).pathname === '/api/orders') {
      orderBodies.push((await request.clone().json()) as Record<string, unknown>)
    }
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  orderBodies.length = 0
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

function renderDetail(productId: string) {
  return renderWithDataRouter(
    [
      { path: '/products/:productId', element: <ProductDetailPage /> },
      { path: '/orders/:orderNo', element: <ProbeLocation /> },
      { path: '/campaigns/:campaignId', element: <ProbeLocation /> },
      { path: '/addresses', element: <ProbeLocation /> },
    ],
    { initialEntries: [`/products/${productId}`] },
  )
}

describe('S1 商品详情展示', () => {
  it('展示名称、描述、形态、价格、规格、库存与限量信息', async () => {
    renderDetail('1')

    expect(
      await screen.findByRole('heading', { name: '暗夜猎手 限定皮肤' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/黑曜定制涂装/)).toBeInTheDocument()
    expect(screen.getByText('虚拟道具')).toBeInTheDocument()
    const current = screen.getByRole('group', { name: '当前规格' })
    expect(within(current).getByText('¥128')).toBeInTheDocument()
    expect(within(current).getByText('库存 100')).toBeInTheDocument()
    expect(within(current).getByText('限量 5000 件')).toBeInTheDocument()
    expect(within(current).getByText('每账号限购 1 件')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /默认/ })).toBeChecked()
  })
})

describe('S2 规格切换', () => {
  it('切换规格后价格与库存随之更新，无库存规格不可下单', async () => {
    renderDetail('3')

    await screen.findByRole('heading', { name: '赛季队服' })
    const current = screen.getByRole('group', { name: '当前规格' })
    expect(within(current).getByText('¥199')).toBeInTheDocument()
    expect(within(current).getByText('库存 5')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('radio', { name: /白色 M 码/ }))

    expect(within(current).getByText('¥209')).toBeInTheDocument()
    expect(within(current).getByText('无库存')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '立即下单' })).toBeDisabled()
  })
})

describe('S3 实体商品收货地址', () => {
  it('没有收货地址时给出新增入口，且不能直接下单', async () => {
    server.use(
      http.get('/api/addresses', () =>
        HttpResponse.json({ items: [] }),
      ),
    )
    renderDetail('2')

    await screen.findByRole('heading', { name: '破晓之环 典藏手办' })
    expect(await screen.findByText('还没有收货地址')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '立即下单' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: '新增收货地址' }))
    expect(await screen.findByTestId('probe')).toHaveTextContent('/addresses')
  })
})

describe('S4 常规售卖直接下单', () => {
  it('虚拟商品下单请求不带地址，成功后进入订单详情', async () => {
    renderDetail('1')

    await screen.findByRole('heading', { name: '暗夜猎手 限定皮肤' })
    fireEvent.click(screen.getByRole('button', { name: '立即下单' }))

    expect(await screen.findByTestId('probe')).toHaveTextContent(/^\/orders\/SO/)
    expect(orderBodies).toHaveLength(1)
    expect(orderBodies[0]).toEqual({ items: [{ skuId: 10, quantity: 1 }] })
  })

  it('实体商品默认选中收货地址，下单请求带上 addressId', async () => {
    renderDetail('2')

    await screen.findByRole('heading', { name: '破晓之环 典藏手办' })
    const submit = screen.getByRole('button', { name: '立即下单' })
    await waitFor(() => expect(submit).toBeEnabled())
    fireEvent.click(submit)

    expect(await screen.findByTestId('probe')).toHaveTextContent(/^\/orders\/SO/)
    expect(orderBodies).toHaveLength(1)
    expect(orderBodies[0]).toEqual({ items: [{ skuId: 20, quantity: 1 }], addressId: 1 })
  })

  it('提交中按钮不可重复触发', async () => {
    let resolvePost: (() => void) | undefined
    server.use(
      http.post('/api/orders', () =>
        new Promise<Response>((resolve) => {
          resolvePost = () =>
            resolve(
              HttpResponse.json(
                {
                  orderNo: 'SO-SUBMITTING',
                  status: 'PENDING_PAYMENT',
                  amount: 12800,
                  freight: 0,
                  items: [],
                  createdAt: new Date().toISOString(),
                  serverTime: new Date().toISOString(),
                },
                { status: 201 },
              ),
            )
        }),
      ),
    )
    renderDetail('1')

    await screen.findByRole('heading', { name: '暗夜猎手 限定皮肤' })
    const submit = screen.getByRole('button', { name: '立即下单' })
    fireEvent.click(submit)
    fireEvent.click(submit)

    await waitFor(() => expect(orderBodies).toHaveLength(1))
    const pending = screen.getByRole('button', { name: '提交中…' })
    expect(pending).toBeDisabled()
    fireEvent.click(pending)
    expect(orderBodies).toHaveLength(1)

    resolvePost?.()
    expect(await screen.findByTestId('probe')).toHaveTextContent('/orders/SO-SUBMITTING')
  })
})

describe('S5 加载失败', () => {
  it('商品不存在时给出提示与返回首页入口', async () => {
    renderDetail('999')

    expect(await screen.findByRole('heading', { name: '商品不存在' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '返回首页' })).toHaveAttribute('href', '/')
  })

  it('网络错误时显示错误信息与重试，重试后恢复', async () => {
    server.use(
      http.get('/api/products/:productId', () =>
        HttpResponse.json(
          { code: 'INTERNAL_ERROR', message: '服务暂时不可用' },
          { status: 500 },
        ),
      ),
    )
    renderDetail('1')

    expect(await screen.findByText('服务暂时不可用')).toBeInTheDocument()
    server.resetHandlers(...createHandlers())
    fireEvent.click(screen.getByRole('button', { name: '重试' }))

    expect(
      await screen.findByRole('heading', { name: '暗夜猎手 限定皮肤' }),
    ).toBeInTheDocument()
  })
})

describe('S6 下单失败提示', () => {
  it('库存不足时给出可理解提示', async () => {
    server.use(
      http.post('/api/orders', () =>
        HttpResponse.json(
          { code: 'STOCK_INSUFFICIENT', message: '库存不足' },
          { status: 409 },
        ),
      ),
    )
    renderDetail('1')

    await screen.findByRole('heading', { name: '暗夜猎手 限定皮肤' })
    fireEvent.click(screen.getByRole('button', { name: '立即下单' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('库存不足，暂时无法下单')
  })
})

describe('S7 即将开售场次', () => {
  it('有匹配场次时显示去抢购入口并进入场次页', async () => {
    renderDetail('1')

    await screen.findByRole('heading', { name: '暗夜猎手 限定皮肤' })
    const entry = await screen.findByRole('link', { name: '去抢购' })
    expect(entry).toHaveAttribute('href', '/campaigns/1')

    fireEvent.click(entry)
    expect(await screen.findByTestId('probe')).toHaveTextContent('/campaigns/1')
  })
})
