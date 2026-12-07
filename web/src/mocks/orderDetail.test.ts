import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHandlers } from './handlers'

const ORIGIN = 'http://localhost:3000'

const server = setupServer(...createHandlers())

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => server.resetHandlers(...createHandlers()))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

async function getOrder(orderNo: string): Promise<Response> {
  return fetch(`${ORIGIN}/api/orders/${orderNo}`)
}

async function postAction(orderNo: string, action: 'pay' | 'cancel'): Promise<Response> {
  return fetch(`${ORIGIN}/api/orders/${orderNo}/${action}`, { method: 'POST' })
}

async function register(username: string): Promise<Response> {
  return fetch(`${ORIGIN}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password: 'password1' }),
  })
}

describe('GET /orders/{orderNo}', () => {
  it('返回当前账号的订单详情，秒数与服务端时间成对出现', async () => {
    const res = await getOrder('SO-UNPAID-1')
    expect(res.status).toBe(200)

    const order = await res.json()
    expect(order.orderNo).toBe('SO-UNPAID-1')
    expect(order.status).toBe('PENDING_PAYMENT')
    expect(order.secondsLeft).toBe(900)
    expect(Number.isNaN(Date.parse(order.serverTime))).toBe(false)
    expect(order.items).toHaveLength(2)
  })

  it('订单不存在回 404 ORDER_NOT_FOUND', async () => {
    const res = await getOrder('SO-MISSING')
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe('ORDER_NOT_FOUND')
  })

  it('未登录回 401，切换账号后看不到别人的订单', async () => {
    server.resetHandlers(...createHandlers(undefined, { initialUsername: null }))
    const anonymous = await getOrder('SO-UNPAID-1')
    expect(anonymous.status).toBe(401)

    server.resetHandlers(...createHandlers())
    const registered = await register('alice_01')
    expect(registered.status).toBe(201)

    const other = await getOrder('SO-UNPAID-1')
    expect(other.status).toBe(404)
    expect((await other.json()).code).toBe('ORDER_NOT_FOUND')
  })
})

describe('抢购成功后的订单', () => {
  it('抢购返回的订单号可在订单详情打开，归当前账号所有', async () => {
    const claimed = await fetch(`${ORIGIN}/api/campaigns/1/claim`, { method: 'POST' })
    expect(claimed.status).toBe(201)
    const { orderNo } = await claimed.json()

    const res = await getOrder(orderNo)
    expect(res.status).toBe(200)
    const order = await res.json()
    expect(order.orderNo).toBe(orderNo)
    expect(order.status).toBe('PENDING_PAYMENT')
    expect(order.items[0].collectibleNumber).toBe('0427')
  })
})

describe('POST /orders/{orderNo}/pay', () => {
  it('支付未支付订单后状态变为已支付，待支付秒数清空', async () => {
    const paid = await postAction('SO-UNPAID-1', 'pay')
    expect(paid.status).toBe(200)

    const res = await getOrder('SO-UNPAID-1')
    const order = await res.json()
    expect(order.status).toBe('PAID')
    expect(order.secondsLeft).toBeNull()
    expect(order.payDeadline).toBeNull()
  })

  it('已关闭订单支付回 409 ORDER_NOT_PAYABLE', async () => {
    const res = await postAction('SO-CLOSED-1', 'pay')
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('ORDER_NOT_PAYABLE')
  })

  it('不能支付其他账号的订单', async () => {
    const registered = await register('alice_01')
    expect(registered.status).toBe(201)

    const res = await postAction('SO-UNPAID-1', 'pay')
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe('ORDER_NOT_FOUND')
  })
})

describe('POST /orders/{orderNo}/cancel', () => {
  it('取消未支付订单后状态变为已关闭，关闭原因为取消', async () => {
    const cancelled = await postAction('SO-UNPAID-1', 'cancel')
    expect(cancelled.status).toBe(200)

    const res = await getOrder('SO-UNPAID-1')
    const order = await res.json()
    expect(order.status).toBe('CLOSED')
    expect(order.closeReason).toBe('CANCELLED')
    expect(order.secondsLeft).toBeNull()
  })

  it('已支付与已关闭订单取消回 409 ORDER_NOT_CANCELLABLE', async () => {
    for (const orderNo of ['SO-PAID-1', 'SO-CLOSED-1']) {
      const res = await postAction(orderNo, 'cancel')
      expect(res.status).toBe(409)
      expect((await res.json()).code).toBe('ORDER_NOT_CANCELLABLE')
    }
  })

  it('不能取消其他账号的订单', async () => {
    const registered = await register('alice_01')
    expect(registered.status).toBe(201)

    const res = await postAction('SO-UNPAID-1', 'cancel')
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe('ORDER_NOT_FOUND')
  })
})
