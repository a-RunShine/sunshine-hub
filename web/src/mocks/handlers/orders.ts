import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import { now } from './clock'
import type { MockContext } from './context'
import { jsonError } from './http'
import { calculateFreight } from './pricing'
import { failureResponse, resolveScenario } from './scenario'
import type { Order, OrderCreateInput, SeedOrder } from './types'

export function orderHandlers(ctx: MockContext): HttpHandler[] {
  return [
    http.get('/api/orders', () => {
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const items = [...ctx.orders.values()]
        .filter((order) => order.owner === active.username)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(ctx.toOrder)
      return HttpResponse.json({ items })
    }),

    http.get('/api/orders/:orderNo', ({ params }) => {
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const order = ctx.orders.get(String(params.orderNo))
      if (!order || order.owner !== active.username) {
        return jsonError(404, 'ORDER_NOT_FOUND', '订单不存在')
      }
      return HttpResponse.json(ctx.toOrder(order))
    }),

    http.post('/api/orders', async ({ request }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'orderFailure')
      if (failure) return failure
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }

      const body = (await request.json().catch(() => null)) as Partial<OrderCreateInput> | null
      const requestedItems = body?.items
      if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }

      const items: Order['items'] = []
      const quantityBySku = new Map<number, number>()
      for (const line of requestedItems) {
        if (
          typeof line !== 'object' ||
          line === null ||
          !Number.isInteger(line.skuId) ||
          !Number.isInteger(line.quantity) ||
          line.quantity < 1
        ) {
          return jsonError(400, 'BAD_REQUEST', '参数不合法')
        }
        const found = ctx.resolveSku(line.skuId)
        if (!found) {
          return jsonError(400, 'BAD_REQUEST', '参数不合法')
        }
        quantityBySku.set(line.skuId, (quantityBySku.get(line.skuId) ?? 0) + line.quantity)
        items.push({
          productId: found.product.id,
          productName: found.product.name,
          skuId: found.sku.id,
          skuName: found.sku.name,
          kind: found.product.kind,
          quantity: line.quantity,
          unitPrice: found.sku.price,
          collectibleNumber: found.product.limited ? '0427' : null,
        })
      }

      for (const [skuId, quantity] of quantityBySku) {
        const available = ctx.resolveSku(skuId)?.sku.stock ?? 0
        if (quantity > available) {
          return jsonError(409, 'STOCK_INSUFFICIENT', '库存不足')
        }
      }

      const hasPhysical = items.some((item) => item.kind === 'PHYSICAL')
      const addressId = body?.addressId
      if (hasPhysical && (addressId === undefined || addressId === null)) {
        return jsonError(400, 'ADDRESS_REQUIRED', '包含实体商品时必须选择收货地址')
      }
      if (hasPhysical && (typeof addressId !== 'number' || !ctx.addresses.has(addressId))) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }

      const amount = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
      const created: SeedOrder = {
        orderNo: ctx.nextOrderNo(),
        owner: active.username,
        status: 'PENDING_PAYMENT',
        amount,
        freight: calculateFreight(items),
        payDeadline: new Date(Date.now() + 900_000).toISOString(),
        secondsLeft: 900,
        serverTime: now(),
        closeReason: null,
        createdAt: now(),
        addressId: hasPhysical ? (addressId as number) : undefined,
        items,
      }
      ctx.orders.set(created.orderNo, created)
      return HttpResponse.json(ctx.toOrder(created), { status: 201 })
    }),

    http.post('/api/orders/:orderNo/cancel', ({ params }) => {
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const order = ctx.orders.get(String(params.orderNo))
      if (!order || order.owner !== active.username) {
        return jsonError(404, 'ORDER_NOT_FOUND', '订单不存在')
      }
      if (order.status !== 'PENDING_PAYMENT') {
        return jsonError(409, 'ORDER_NOT_CANCELLABLE', '订单已支付或已关闭')
      }
      order.status = 'CLOSED'
      order.closeReason = 'CANCELLED'
      order.secondsLeft = null
      order.payDeadline = null
      order.serverTime = now()
      return HttpResponse.json(ctx.toOrder(order))
    }),

    http.post('/api/orders/:orderNo/pay', ({ params }) => {
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const order = ctx.orders.get(String(params.orderNo))
      if (!order || order.owner !== active.username) {
        return jsonError(404, 'ORDER_NOT_FOUND', '订单不存在')
      }
      if (order.status === 'CLOSED') {
        return jsonError(409, 'ORDER_NOT_PAYABLE', '订单已关闭，无法支付')
      }
      const firstPayment = order.status !== 'PAID'
      order.status = 'PAID'
      order.secondsLeft = null
      order.payDeadline = null
      order.closeReason = null
      order.serverTime = now()
      if (firstPayment) {
        const library = ctx.ownedItemsByAccount.get(active.username) ?? []
        for (const item of order.items) {
          if (item.kind !== 'VIRTUAL') continue
          library.push({
            productId: item.productId,
            productName: item.productName,
            kind: item.kind,
            coverUrl: ctx.catalogProducts.get(item.productId)?.coverUrl,
            collectibleNumber: item.collectibleNumber ?? null,
            acquiredAt: now(),
          })
        }
        ctx.ownedItemsByAccount.set(active.username, library)
      }
      return HttpResponse.json(
        {
          tradeNo: `T${order.orderNo}`,
          amount: order.amount,
          payUrl: `/payment/pay?tradeNo=T${order.orderNo}`,
        },
        { status: 200 },
      )
    }),
  ]
}
