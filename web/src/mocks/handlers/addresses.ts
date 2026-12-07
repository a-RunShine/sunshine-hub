import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import type { MockContext } from './context'
import { jsonError } from './http'
import { failureResponse, resolveScenario } from './scenario'
import type { AddressInput, SeedAddress } from './types'

export function addressHandlers(ctx: MockContext): HttpHandler[] {
  return [
    http.get('/api/addresses', () => {
      const items = [...ctx.addresses.values()].sort((a, b) => a.createdAt - b.createdAt)
      return HttpResponse.json({ items: items.map(ctx.toAddress) })
    }),

    http.post('/api/addresses', async ({ request }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'addressCreateFailure')
      if (failure) return failure
      const body = (await request.json()) as AddressInput
      if (ctx.addresses.size >= 10) {
        return jsonError(400, 'ADDRESS_LIMIT_EXCEEDED', '最多保存 10 条收货地址')
      }
      const id = ctx.nextAddressId++
      const created: SeedAddress = {
        ...body,
        id,
        isDefault: ctx.addresses.size === 0,
        createdAt: Date.now(),
      }
      ctx.addresses.set(id, created)
      return HttpResponse.json(ctx.toAddress(created), { status: 201 })
    }),

    http.put('/api/addresses/:addressId', async ({ request, params }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'addressUpdateFailure')
      if (failure) return failure
      const id = Number(params.addressId)
      const existing = ctx.addresses.get(id)
      if (!existing) {
        return jsonError(404, 'ADDRESS_NOT_FOUND', '地址不存在，或不属于当前账号')
      }
      const body = (await request.json()) as AddressInput
      const updated: SeedAddress = {
        ...existing,
        receiver: body.receiver,
        phone: body.phone,
        province: body.province,
        city: body.city,
        district: body.district,
        detail: body.detail,
      }
      ctx.addresses.set(id, updated)
      return HttpResponse.json(ctx.toAddress(updated), { status: 200 })
    }),

    http.delete('/api/addresses/:addressId', ({ request, params }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'addressDeleteFailure')
      if (failure) return failure
      const id = Number(params.addressId)
      const existing = ctx.addresses.get(id)
      if (!existing) {
        return jsonError(404, 'ADDRESS_NOT_FOUND', '地址不存在，或不属于当前账号')
      }
      const referencedByPendingOrder = [...ctx.orders.values()].some(
        (order) => order.addressId === id && order.status === 'PENDING_PAYMENT',
      )
      if (referencedByPendingOrder) {
        return jsonError(409, 'ADDRESS_IN_USE', '这个地址还被未支付订单使用，先取消订单或换地址')
      }
      const wasDefault = existing.isDefault
      ctx.addresses.delete(id)
      if (wasDefault && ctx.addresses.size > 0) {
        const earliest = [...ctx.addresses.values()].sort((a, b) => a.createdAt - b.createdAt)[0]
        earliest.isDefault = true
      }
      return new HttpResponse(null, { status: 204 })
    }),

    http.put('/api/addresses/:addressId/default', ({ request, params }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'addressDefaultFailure')
      if (failure) return failure
      const id = Number(params.addressId)
      const existing = ctx.addresses.get(id)
      if (!existing) {
        return jsonError(404, 'ADDRESS_NOT_FOUND', '地址不存在，或不属于当前账号')
      }
      for (const item of ctx.addresses.values()) {
        item.isDefault = item.id === id
      }
      return HttpResponse.json(ctx.toAddress(existing), { status: 200 })
    }),
  ]
}
