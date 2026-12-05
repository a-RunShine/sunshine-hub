import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHandlers } from './handlers'

const ORIGIN = 'http://localhost:3000'

const server = setupServer(...createHandlers())

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => server.resetHandlers(...createHandlers()))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

async function register(username: string): Promise<Response> {
  return fetch(`${ORIGIN}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username, password: 'password1' }),
  })
}

async function signFulfillment(fulfillmentId: number): Promise<Response> {
  return fetch(`${ORIGIN}/api/fulfillments/${fulfillmentId}/sign`, { method: 'POST' })
}

async function requestRefund(fulfillmentId: number): Promise<Response> {
  return fetch(`${ORIGIN}/api/refunds`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fulfillmentId, reason: '尺码不合适' }),
  })
}

describe('履约单与退款账号隔离', () => {
  it('未登录访问履约单与退款接口都回 401', async () => {
    server.resetHandlers(...createHandlers(undefined, { initialUsername: null }))

    const list = await fetch(`${ORIGIN}/api/fulfillments`)
    expect(list.status).toBe(401)
    expect((await list.json()).code).toBe('UNAUTHORIZED')

    const sign = await signFulfillment(1)
    expect(sign.status).toBe(401)
    expect((await sign.json()).code).toBe('UNAUTHORIZED')

    const refund = await requestRefund(6)
    expect(refund.status).toBe(401)
    expect((await refund.json()).code).toBe('UNAUTHORIZED')

    const detail = await fetch(`${ORIGIN}/api/refunds/RF-SEED-REQUESTED`)
    expect(detail.status).toBe(401)
    expect((await detail.json()).code).toBe('UNAUTHORIZED')
  })

  it('新注册账号看不到 demo 的履约单与退款单', async () => {
    expect((await register('alice_01')).status).toBe(201)

    const list = await fetch(`${ORIGIN}/api/fulfillments`)
    expect(list.status).toBe(200)
    expect(await list.json()).toEqual({ items: [] })

    const detail = await fetch(`${ORIGIN}/api/refunds/RF-SEED-REQUESTED`)
    expect(detail.status).toBe(404)
    expect((await detail.json()).code).toBe('REFUND_NOT_FOUND')
  })

  it('其他账号签收 demo 履约单、申请 demo 履约单退款都回 404', async () => {
    expect((await register('alice_01')).status).toBe(201)

    const sign = await signFulfillment(1)
    expect(sign.status).toBe(404)
    expect((await sign.json()).code).toBe('FULFILLMENT_NOT_FOUND')

    const refund = await requestRefund(6)
    expect(refund.status).toBe(404)
    expect((await refund.json()).code).toBe('FULFILLMENT_NOT_FOUND')
  })

  it('履约单与退款响应不泄漏归属字段', async () => {
    const fulfillments = await fetch(`${ORIGIN}/api/fulfillments`)
    const fulfillmentBody = await fulfillments.json()
    for (const fulfillment of fulfillmentBody.items) {
      expect(fulfillment).not.toHaveProperty('owner')
    }

    const refund = await fetch(`${ORIGIN}/api/refunds/RF-SEED-REQUESTED`)
    const refundBody = await refund.json()
    expect(refundBody).not.toHaveProperty('owner')
  })
})
