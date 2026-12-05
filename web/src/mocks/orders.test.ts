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

async function postOrder(body: Record<string, unknown> = {
  items: [{ skuId: 10, quantity: 1 }],
}): Promise<Response> {
  return fetch(`${ORIGIN}/api/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function getOrderDetail(orderNo: string): Promise<Response> {
  return fetch(`${ORIGIN}/api/orders/${orderNo}`)
}

async function payOrder(orderNo: string): Promise<Response> {
  return fetch(`${ORIGIN}/api/orders/${orderNo}/pay`, { method: 'POST' })
}

async function listOwnedItems(): Promise<Array<{ productId: number; productName: string }>> {
  const res = await fetch(`${ORIGIN}/api/me/items`)
  expect(res.status).toBe(200)
  const body = await res.json()
  return body.items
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

describe('POST /orders 按请求生成订单', () => {
  it('虚拟商品下单按规格计价，不计运费，订单详情保留所选商品', async () => {
    const created = await postOrder({ items: [{ skuId: 10, quantity: 1 }] })
    expect(created.status).toBe(201)
    const order = await created.json()

    expect(order).toMatchObject({
      status: 'PENDING_PAYMENT',
      amount: 12800,
      freight: 0,
    })
    expect(order.items).toEqual([
      {
        productId: 1,
        productName: '暗夜猎手 限定皮肤',
        skuId: 10,
        skuName: '默认',
        kind: 'VIRTUAL',
        quantity: 1,
        unitPrice: 12800,
        collectibleNumber: '0427',
      },
    ])

    const detail = await getOrderDetail(order.orderNo)
    expect(detail.status).toBe(200)
    const detailBody = await detail.json()
    expect(detailBody.items[0]).toMatchObject({
      productId: 1,
      kind: 'VIRTUAL',
      quantity: 1,
      unitPrice: 12800,
    })
    expect(detailBody.amount).toBe(12800)
    expect(detailBody.freight).toBe(0)
  })

  it('实体商品下单必须带有效地址，金额与运费按实体部分计算', async () => {
    const created = await postOrder({
      items: [{ skuId: 20, quantity: 1 }],
      addressId: 2,
    })
    expect(created.status).toBe(201)
    const order = await created.json()

    expect(order).toMatchObject({ amount: 59900, freight: 600 })
    expect(order.items[0]).toMatchObject({
      productId: 2,
      productName: '破晓之环 典藏手办',
      skuId: 20,
      kind: 'PHYSICAL',
      quantity: 1,
      unitPrice: 59900,
    })

    const detail = await getOrderDetail(order.orderNo)
    const detailBody = await detail.json()
    expect(detailBody.items[0].kind).toBe('PHYSICAL')

    const blocked = await fetch(`${ORIGIN}/api/addresses/2`, { method: 'DELETE' })
    expect(blocked.status).toBe(409)
    expect((await blocked.json()).code).toBe('ADDRESS_IN_USE')
  })

  it('实体商品缺 addressId 回 400 ADDRESS_REQUIRED', async () => {
    const res = await postOrder({ items: [{ skuId: 20, quantity: 1 }] })
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('ADDRESS_REQUIRED')
  })

  it('运费首件 6 元、续件 3 元，实体总额满 1000 元包邮，虚拟部分不计入门槛', async () => {
    const threePhysical = await postOrder({
      items: [{ skuId: 31, quantity: 3 }],
      addressId: 1,
    })
    expect(threePhysical.status).toBe(201)
    expect(await threePhysical.json()).toMatchObject({ amount: 59700, freight: 1200 })

    const mixed = await postOrder({
      items: [
        { skuId: 10, quantity: 1 },
        { skuId: 31, quantity: 1 },
      ],
      addressId: 1,
    })
    expect(mixed.status).toBe(201)
    expect(await mixed.json()).toMatchObject({ amount: 32700, freight: 600 })

    const freeShipping = await postOrder({
      items: [{ skuId: 20, quantity: 2 }],
      addressId: 1,
    })
    expect(freeShipping.status).toBe(201)
    expect(await freeShipping.json()).toMatchObject({ amount: 119800, freight: 0 })
  })

  it('库存不足回 409 STOCK_INSUFFICIENT', async () => {
    const soldOut = await postOrder({ items: [{ skuId: 32, quantity: 1 }], addressId: 1 })
    expect(soldOut.status).toBe(409)
    expect((await soldOut.json()).code).toBe('STOCK_INSUFFICIENT')

    const overStock = await postOrder({ items: [{ skuId: 31, quantity: 6 }], addressId: 1 })
    expect(overStock.status).toBe(409)
    expect((await overStock.json()).code).toBe('STOCK_INSUFFICIENT')
  })

  it('未知规格回 400 BAD_REQUEST', async () => {
    const res = await postOrder({ items: [{ skuId: 9999, quantity: 1 }] })
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('BAD_REQUEST')
  })

  it('支付新建虚拟订单后，道具库出现用户实际购买的商品', async () => {
    const created = await postOrder({ items: [{ skuId: 60, quantity: 1 }] })
    expect(created.status).toBe(201)
    const order = await created.json()

    const paid = await payOrder(order.orderNo)
    expect(paid.status).toBe(200)

    const items = await listOwnedItems()
    expect(items.some((item) => item.productId === 6)).toBe(true)
  })
})

describe('订单响应只含契约字段', () => {
  it('列表、详情与新建订单都不泄漏 owner、addressId 等内部字段', async () => {
    const created = await postOrder({
      items: [{ skuId: 20, quantity: 1 }],
      addressId: 1,
    })
    expect(created.status).toBe(201)
    const createdBody = await created.json()

    const detail = await getOrderDetail(createdBody.orderNo)
    expect(detail.status).toBe(200)
    const detailBody = await detail.json()

    const list = await fetch(`${ORIGIN}/api/orders`)
    expect(list.status).toBe(200)
    const listBody = await list.json()
    const listed = listBody.items.find(
      (order: { orderNo: string }) => order.orderNo === createdBody.orderNo,
    )

    for (const order of [createdBody, detailBody, listed]) {
      expect(order).not.toHaveProperty('owner')
      expect(order).not.toHaveProperty('addressId')
      expect(Object.keys(order).sort()).toEqual(
        [
          'amount',
          'closeReason',
          'createdAt',
          'freight',
          'items',
          'orderNo',
          'payDeadline',
          'secondsLeft',
          'serverTime',
          'status',
        ].sort(),
      )
    }
  })
})
