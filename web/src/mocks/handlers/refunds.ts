import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import { now } from './clock'
import type { MockContext } from './context'
import { jsonError } from './http'
import { failureResponse, resolveScenario } from './scenario'
import type { Refund, RefundCreateInput } from './types'

export function refundHandlers(ctx: MockContext): HttpHandler[] {
  return [
    http.post('/api/refunds', async ({ request }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'refundFailure')
      if (failure) return failure
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const body = (await request.json().catch(() => null)) as Partial<RefundCreateInput> | null
      if (body === null || typeof body.fulfillmentId !== 'number') {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }
      const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
      if (reason === '' || reason.length > 200) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }
      const fulfillment = ctx.fulfillments.get(body.fulfillmentId)
      if (!fulfillment || ctx.fulfillmentOwners.get(fulfillment.id) !== active.username) {
        return jsonError(404, 'FULFILLMENT_NOT_FOUND', '履约单不存在，或不属于当前账号')
      }
      if (fulfillment.kind !== 'PHYSICAL') {
        return jsonError(409, 'REFUND_NOT_ALLOWED', '虚拟道具不支持退款申请')
      }
      if (ctx.hasOpenRefund(fulfillment.id)) {
        return jsonError(409, 'REFUND_ALREADY_OPEN', '这个履约单已有进行中的退款申请')
      }
      const amount = (fulfillment.items ?? []).reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0,
      )
      const created: Refund = {
        refundNo: ctx.nextRefundNo(),
        orderNo: fulfillment.orderNo,
        fulfillmentId: fulfillment.id,
        type: 'USER_REQUEST',
        status: 'REQUESTED',
        amount,
        reason,
        rejectReason: null,
        createdAt: now(),
        approvedAt: null,
        receivedAt: null,
        refundedAt: null,
      }
      ctx.refunds.set(created.refundNo, created)
      ctx.refundOwners.set(created.refundNo, active.username)
      return HttpResponse.json(created, { status: 201 })
    }),

    http.get('/api/refunds/:refundNo', ({ params }) => {
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const refundNo = String(params.refundNo)
      const refund = ctx.refunds.get(refundNo)
      if (!refund || ctx.refundOwners.get(refundNo) !== active.username) {
        return jsonError(404, 'REFUND_NOT_FOUND', '退款单不存在')
      }
      return HttpResponse.json(refund)
    }),
  ]
}
