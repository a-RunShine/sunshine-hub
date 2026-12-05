import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHandlers } from './handlers'

const ORIGIN = 'http://localhost:3000'

const server = setupServer(...createHandlers())

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => server.resetHandlers(...createHandlers()))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

interface OrderBody {
  orderNo: string
  status: string
  createdAt: string
  amount: number
  freight: number
  items: Array<{ quantity: number }>
}

async function listOrders(): Promise<OrderBody[]> {
  const res = await fetch(`${ORIGIN}/api/orders`)
  expect(res.status).toBe(200)
  const body = await res.json()
  expect(Array.isArray(body.items)).toBe(true)
  return body.items
}

async function postOrder(): Promise<Response> {
  return fetch(`${ORIGIN}/api/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ items: [{ skuId: 10, quantity: 1 }] }),
  })
}

async function register(username: string): Promise<Response> {
  return fetch(`${ORIGIN}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password: 'password1' }),
  })
}

describe('GET /orders 种子订单', () => {
  it('返回当前账号四张订单，按创建时间倒序，状态覆盖待支付/已支付/已关闭/已退款', async () => {
    const items = await listOrders()

    expect(items.map((order) => order.orderNo)).toEqual([
      'SO-UNPAID-1',
      'SO-PAID-1',
      'SO-CLOSED-1',
      'SO-REFUNDED-1',
    ])
    expect(items.map((order) => order.status)).toEqual([
      'PENDING_PAYMENT',
      'PAID',
      'CLOSED',
      'REFUNDED',
    ])
    for (const order of items) {
      expect(typeof order.amount).toBe('number')
      expect(typeof order.freight).toBe('number')
      expect(Array.isArray(order.items)).toBe(true)
      expect(Number.isNaN(Date.parse(order.createdAt))).toBe(false)
    }
  })

  it('未登录回 401 UNAUTHORIZED', async () => {
    server.resetHandlers(...createHandlers(undefined, { initialUsername: null }))

    const res = await fetch(`${ORIGIN}/api/orders`)
    expect(res.status).toBe(401)
    expect((await res.json()).code).toBe('UNAUTHORIZED')
  })
})

describe('GET /orders 归属与新增订单', () => {
  it('本轮创建的订单排在最前，切换账号后看不到', async () => {
    const created = await postOrder()
    expect(created.status).toBe(201)
    const createdOrder = (await created.json()) as OrderBody

    const demoOrders = await listOrders()
    expect(demoOrders[0].orderNo).toBe(createdOrder.orderNo)
    expect(demoOrders).toHaveLength(5)

    const registered = await register('alice_01')
    expect(registered.status).toBe(201)

    const aliceOrders = await listOrders()
    expect(aliceOrders).toEqual([])
  })
})
