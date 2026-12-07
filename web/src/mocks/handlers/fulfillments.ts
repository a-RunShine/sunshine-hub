import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import { now } from './clock'
import type { MockContext } from './context'
import { jsonError } from './http'
import { failureResponse, resolveScenario } from './scenario'

export function fulfillmentHandlers(ctx: MockContext): HttpHandler[] {
  return [
    http.get('/api/fulfillments', ({ request }) => {
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const url = new URL(request.url, 'http://localhost:3000')
      const status = url.searchParams.get('status')
      let items = [...ctx.fulfillments.values()].filter(
        (fulfillment) => ctx.fulfillmentOwners.get(fulfillment.id) === active.username,
      )
      if (status !== null) items = items.filter((f) => f.status === status)
      return HttpResponse.json({ items })
    }),

    http.post('/api/fulfillments/:fulfillmentId/sign', ({ request, params }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'signFailure')
      if (failure) return failure
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const id = Number(params.fulfillmentId)
      const fulfillment = ctx.fulfillments.get(id)
      if (!fulfillment || ctx.fulfillmentOwners.get(id) !== active.username) {
        return jsonError(404, 'FULFILLMENT_NOT_FOUND', '履约单不存在，或不属于当前账号')
      }
      const signable = fulfillment.kind === 'PHYSICAL' &&
        (fulfillment.status === 'SHIPPED' || fulfillment.status === 'SIGNED')
      if (!signable) {
        return jsonError(409, 'FULFILLMENT_NOT_SIGNABLE', '这个履约单现在不能签收')
      }
      if (fulfillment.status !== 'SIGNED') {
        fulfillment.status = 'SIGNED'
        fulfillment.signedAt = now()
        ctx.fulfillments.set(id, fulfillment)
      }
      return HttpResponse.json(fulfillment, { status: 200 })
    }),
  ]
}
