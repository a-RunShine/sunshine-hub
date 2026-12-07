import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHandlers } from './handlers'

const ORIGIN = 'http://localhost:3000'

const server = setupServer(...createHandlers())

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => server.resetHandlers(...createHandlers()))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

async function postRefund(fulfillmentId: number, reason = '尺码不合适'): Promise<Response> {
  return fetch(`${ORIGIN}/api/refunds`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fulfillmentId, reason }),
  })
}

describe('退款种子与接口', () => {
  it('种子覆盖待审核、已同意、已退款、已驳回四种状态', async () => {
    const expected = {
      'RF-SEED-REQUESTED': 'REQUESTED',
      'RF-SEED-APPROVED': 'APPROVED',
      'RF-SEED-REFUNDED': 'REFUNDED',
      'RF-SEED-REJECTED': 'REJECTED',
    }

    for (const [refundNo, status] of Object.entries(expected)) {
      const res = await fetch(`${ORIGIN}/api/refunds/${refundNo}`)
      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body.refundNo).toBe(refundNo)
      expect(body.status).toBe(status)
    }
  })

  it('申请成功后生成待审核退款单，退款金额只含商品金额', async () => {
    const res = await postRefund(6, '尺码不合适')

    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body).toMatchObject({
      fulfillmentId: 6,
      orderNo: 'SO-SEED-6',
      type: 'USER_REQUEST',
      status: 'REQUESTED',
      amount: 19900,
      reason: '尺码不合适',
      rejectReason: null,
      approvedAt: null,
      receivedAt: null,
      refundedAt: null,
    })
    expect(body.refundNo).toMatch(/^RF\d/)

    const detail = await fetch(`${ORIGIN}/api/refunds/${body.refundNo}`)
    expect(detail.status).toBe(200)
  })

  it('同一履约单已有未结退款时拒绝重复申请', async () => {
    const first = await postRefund(6)
    expect(first.status).toBe(201)

    const second = await postRefund(6)
    expect(second.status).toBe(409)
    expect(await second.json()).toMatchObject({ code: 'REFUND_ALREADY_OPEN' })
  })

  it('虚拟履约单不接受退款申请', async () => {
    const res = await postRefund(2)

    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ code: 'REFUND_NOT_ALLOWED' })
  })

  it('退款单不存在时返回 404 REFUND_NOT_FOUND', async () => {
    const res = await fetch(`${ORIGIN}/api/refunds/RF-NOT-EXIST`)

    expect(res.status).toBe(404)
    expect(await res.json()).toMatchObject({ code: 'REFUND_NOT_FOUND' })
  })
})
